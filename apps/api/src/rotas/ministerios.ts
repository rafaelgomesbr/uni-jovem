import { randomBytes } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import {
  areasEmOrdem,
  IDS_DAS_AREAS_DE_INTERESSE,
  LIMITE_DA_DESCRICAO_DO_MINISTERIO,
  LIMITE_DO_NOME_DO_MINISTERIO,
  normalizarNomeDoMinisterio,
  permite,
  type FuncaoNoMinisterio,
} from '@uj/dominio'
import type { Config } from '../config.ts'
import { ErroHttp, NAO_ENCONTRADO, SEM_PERMISSAO, traduzirErroDoBanco, validar } from '../http.ts'
import {
  avatarDaLinha,
  criarConvite,
  linkDoConvite,
  VALIDADE_MAXIMA_CONVITE_DIAS,
} from './comunidades.ts'
import {
  atorDoPedido,
  auditar,
  exigir,
  exigirEmAlgumMinisterio,
  exigirNoMinisterio,
  idDoCaminho,
  naComunidade,
  podeEmTodos,
} from './contexto.ts'

/**
 * Ministérios (ADR 0010, D89): todo membro vê os ministérios, quem está em cada um e os
 * próximos encontros deles; admin e organizador criam, renomeiam, arquivam e nomeiam líderes;
 * o líder acrescenta e tira MEMBROS do próprio ministério (inclusive "Trazer para o
 * ministério" a partir de "Quem quer ajudar", que é a mesma rota de acrescentar membro).
 *
 * A RLS de 0034 é a segunda camada: o líder não grava linha de líder nem mexe em ministério
 * que não lidera. A auditoria leva só ids, nunca nome de pessoa ou de ministério.
 */

const nome = z
  .string()
  .trim()
  .min(2, 'Dê um nome ao ministério.')
  .max(LIMITE_DO_NOME_DO_MINISTERIO, 'Use um nome de até 60 letras.')
  .transform(normalizarNomeDoMinisterio)
const descricao = z.string().trim().max(LIMITE_DA_DESCRICAO_DO_MINISTERIO)
const areas = z.array(z.enum(IDS_DAS_AREAS_DE_INTERESSE)).max(IDS_DAS_AREAS_DE_INTERESSE.length)

const NOME_REPETIDO = () =>
  new ErroHttp('nome_repetido', 409, 'Já existe um ministério com este nome. Escolha outro.')

interface Ministerio {
  id: string
  nome: string
  descricao: string | null
  areas: string[]
  arquivado_em: Date | null
  versao: number
}

interface Pessoa {
  vinculo_id: string
  nome: string
  papel: string
  funcao: FuncaoNoMinisterio
  desde: Date
  avatar_icone: string | null
  avatar_cor: string | null
  foto_versao: string | null
  /** O que a pessoa mais fez nos encontros deste ministério no último ano (D135). */
  funcao_mais_feita?: string | null
}

const pessoa = (p: Pessoa) => ({
  vinculoId: p.vinculo_id,
  nome: p.nome,
  papel: p.papel,
  funcao: p.funcao,
  desde: p.desde,
  avatar: avatarDaLinha(p),
  temFoto: p.foto_versao !== null,
  fotoVersao: p.foto_versao,
  funcaoMaisFeita: p.funcao_mais_feita ?? null,
})

/** Teto de usos de um link de convite (o mesmo CHECK de `uj.convites`). */
const USOS_MAXIMOS_DO_CONVITE = 50
/**
 * Validade padrão do link (dias). O de líder é mais curto: liderança é para uma pessoa só, e o
 * link que vaza vale menos tempo. O corpo ainda pode pedir de 1 a 7.
 */
const VALIDADE_PADRAO_DO_CONVITE = { membro: 7, lider: 2 } as const

const MINISTERIO_ARQUIVADO = () =>
  new ErroHttp(
    'ministerio_arquivado',
    409,
    'Este ministério está arquivado. Reative-o antes de convidar pessoas.',
  )

export function registrarRotasDeMinisterios(
  app: FastifyInstance,
  api: pg.Pool,
  config: Config,
): void {
  const naCom = { preHandler: app.comComunidade }
  const base = '/api/v1/c/:comunidadeId/ministerios'
  const doMinisterio = `${base}/:ministerioId`

  const tx = <T>(pedido: FastifyRequest, trabalho: (c: pg.PoolClient) => Promise<T>) =>
    naComunidade(api, pedido, async (c) => {
      try {
        return await trabalho(c)
      } catch (e) {
        if (e instanceof ErroHttp) throw e
        const codigo = (e as { code?: string }).code
        if (codigo === '23505') throw NOME_REPETIDO()
        // Pessoa de outra comunidade, inexistente ou que saiu: 404, como em toda rota.
        if (codigo === '23503') throw NAO_ENCONTRADO()
        traduzirErroDoBanco(e)
      }
    })

  async function exigirMinisterio(c: pg.PoolClient, pedido: FastifyRequest, id: string) {
    const { rows } = await c.query<Ministerio>(
      `select id, nome, descricao, areas, arquivado_em, versao from uj.ministerios
        where id = $1 and comunidade_id = $2`,
      [id, pedido.comunidade!.id],
    )
    if (!rows[0]) throw NAO_ENCONTRADO()
    return rows[0]
  }

  const meuVinculo = async (c: pg.PoolClient) =>
    (await c.query<{ id: string | null }>('select uj.vinculo_da_conta_no_contexto() as id')).rows[0]
      ?.id ?? null

  async function exigirPessoaAtiva(c: pg.PoolClient, vinculoId: string) {
    const { rowCount } = await c.query(
      `select 1 from uj.pessoas_da_comunidade() where vinculo_id = $1 and estado = 'ativo'`,
      [vinculoId],
    )
    if (!rowCount) throw NAO_ENCONTRADO()
  }

  // ---------------------------------------------------------------- lista

  app.get(base, naCom, async (pedido) => {
    exigir(pedido, 'ministerio', 'ler')
    const q = validar(
      z.object({ arquivados: z.enum(['sim', 'nao']).default('nao') }),
      pedido.query ?? {},
    )
    // Os arquivados só interessam a quem pode reativar.
    if (q.arquivados === 'sim') exigir(pedido, 'ministerio', 'gerenciar')
    return tx(pedido, async (c) => {
      const { rows } = await c.query<
        Ministerio & {
          membros: number
          lideres: { vinculoId: string; nome: string }[]
          minha_funcao: FuncaoNoMinisterio | null
        }
      >(
        `with p as (select vinculo_id, nome from uj.pessoas_da_comunidade() where estado = 'ativo')
         select m.id, m.nome, m.descricao, m.areas, m.arquivado_em, m.versao,
                (select count(*)::int from uj.ministerio_participantes x
                   join p on p.vinculo_id = x.vinculo_id
                  where x.ministerio_id = m.id) as membros,
                coalesce((select json_agg(json_build_object('vinculoId', x.vinculo_id, 'nome', p.nome)
                                          order by p.nome)
                            from uj.ministerio_participantes x join p on p.vinculo_id = x.vinculo_id
                           where x.ministerio_id = m.id and x.funcao = 'lider'), '[]') as lideres,
                (select x.funcao from uj.ministerio_participantes x
                  where x.ministerio_id = m.id
                    and x.vinculo_id = (select uj.vinculo_da_conta_no_contexto())) as minha_funcao
           from uj.ministerios m
          where m.comunidade_id = $1 and (m.arquivado_em is null) <> $2
          order by lower(m.nome)`,
        [pedido.comunidade!.id, q.arquivados === 'sim'],
      )
      return {
        ministerios: rows.map((m) => ({
          id: m.id,
          nome: m.nome,
          descricao: m.descricao,
          areas: areasEmOrdem(m.areas),
          arquivado: m.arquivado_em !== null,
          versao: m.versao,
          // Quantas pessoas, contando os líderes.
          pessoas: m.membros,
          lideres: m.lideres,
          minhaFuncao: m.minha_funcao,
        })),
        // Os ids, para o app decidir os botões sem percorrer a lista.
        euLidero: rows.filter((m) => m.minha_funcao === 'lider').map((m) => m.id),
        euParticipo: rows.filter((m) => m.minha_funcao !== null).map((m) => m.id),
      }
    })
  })

  // ---------------------------------------------------------------- criar

  app.post(base, naCom, async (pedido) => {
    exigir(pedido, 'ministerio', 'gerenciar')
    const corpo = validar(
      z.object({ nome, descricao: descricao.nullish(), areas: areas.default([]) }),
      pedido.body,
    )
    return tx(pedido, async (c) => {
      const { rows } = await c.query<{ id: string; versao: number }>(
        `insert into uj.ministerios (comunidade_id, nome, descricao, areas)
         values ($1, $2, $3, $4) returning id, versao`,
        [pedido.comunidade!.id, corpo.nome, corpo.descricao || null, areasEmOrdem(corpo.areas)],
      )
      await auditar(c, pedido, 'ministerio.criado', { tipo: 'ministerio', id: rows[0]!.id })
      return rows[0]
    })
  })

  // ---------------------------------------------------------------- detalhe

  app.get(doMinisterio, naCom, async (pedido) => {
    exigir(pedido, 'ministerio', 'ler')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    return tx(pedido, async (c) => {
      const m = await exigirMinisterio(c, pedido, ministerioId)
      const pessoas = (
        await c.query<Pessoa>(
          // A versão C (D135) diz ao lado do nome o que a pessoa faz aqui: a função que ela mais
          // confirmou nos encontros deste ministério no último ano ("Vocal", "Violão").
          `select p.vinculo_id, p.nome, p.papel, x.funcao, x.desde, p.avatar_icone, p.avatar_cor,
                  p.foto_versao,
                  (select a.funcao
                     from uj.atribuicoes a
                     join uj.eventos e on e.id = a.evento_id
                    where a.vinculo_id = x.vinculo_id and e.ministerio_id = x.ministerio_id
                      and a.estado = 'confirmada' and a.funcao not in ('integrante', 'responsável')
                      and e.inicio > now() - interval '12 months'
                    group by a.funcao
                    order by count(*) desc, max(e.inicio) desc
                    limit 1) as funcao_mais_feita
             from uj.ministerio_participantes x
             join uj.pessoas_da_comunidade() p on p.vinculo_id = x.vinculo_id and p.estado = 'ativo'
            where x.ministerio_id = $1
            order by p.nome`,
          [ministerioId],
        )
      ).rows
      // Os encontros que ainda não terminaram (a RLS só mostra rascunho a quem pode).
      const proximos = (
        await c.query(
          // O cartão do próximo encontro (D135) diz onde é e se todos já responderam.
          `select e.id, e.titulo, e.inicio, e.duracao_min as "duracaoMin", e.status,
                  l.nome as "localNome",
                  (select count(*)::int from uj.atribuicoes a
                    where a.evento_id = e.id and a.estado <> 'recusada') as "escalados",
                  (select count(*)::int from uj.atribuicoes a
                    where a.evento_id = e.id and a.estado = 'pendente') as "semResposta"
             from uj.eventos e
             left join uj.locais l on l.id = e.local_id
            where e.comunidade_id = $1 and e.ministerio_id = $2
              and e.inicio + make_interval(mins => e.duracao_min) > now()
              and e.status <> 'cancelado'
            order by e.inicio limit 10`,
          [pedido.comunidade!.id, ministerioId],
        )
      ).rows
      // M2: quantos encontros ainda vão acontecer (rascunho, publicado ou adiado), para a tela de
      // arquivar perguntar se eles passam para o Geral. Rascunho só conta para quem o vê (RLS).
      const encontrosFuturos = (
        await c.query<{ n: number }>(
          `select count(*)::int as n from uj.eventos
            where comunidade_id = $1 and ministerio_id = $2
              and status in ('rascunho', 'publicado', 'adiado') and inicio > now()`,
          [pedido.comunidade!.id, ministerioId],
        )
      ).rows[0]!.n
      // D135: o ministério que toca e canta leva às músicas da comunidade, com quantas são.
      const tocaOuCanta = (m.areas as string[] | null)?.some((a) => a.startsWith('musica_'))
      const musicas = tocaOuCanta
        ? (
            await c.query<{ n: number }>(
              `select count(*)::int as n from uj.musicas
                where comunidade_id = $1 and not arquivada`,
              [pedido.comunidade!.id],
            )
          ).rows[0]!.n
        : null
      const eu = await meuVinculo(c)
      const lidero = pedido.comunidade!.ministeriosQueLidera.includes(ministerioId)
      // 0038: participações guardadas de quem está desativado (não valem até a reativação), para
      // a organização poder tirar a liderança antes. Só o que `pessoas_da_comunidade` já mostra a
      // quem pede: as pessoas desativadas aparecem para a administração.
      const possoNomearLider = podeEmTodos(pedido, 'ministerio', 'nomear_lider')
      const guardados = possoNomearLider
        ? (
            await c.query<{ vinculoId: string; nome: string; funcao: FuncaoNoMinisterio }>(
              `select p.vinculo_id as "vinculoId", p.nome, x.funcao
                 from uj.ministerio_participantes x
                 join uj.pessoas_da_comunidade() p
                   on p.vinculo_id = x.vinculo_id and p.estado <> 'ativo'
                where x.ministerio_id = $1
                order by x.funcao, p.nome`,
              [ministerioId],
            )
          ).rows
        : []
      const possoGerenciarMembros =
        m.arquivado_em === null &&
        (podeEmTodos(pedido, 'ministerio', 'gerenciar_membros') || lidero)
      // D123: quem pediu pelo QR da parede. A liderança vê a fila; a pessoa, só se o dela espera.
      const pedidos = (
        await c.query<{
          id: string
          vinculo_id: string
          nome: string
          criado_em: Date
          avatar_icone: string | null
          avatar_cor: string | null
          foto_versao: string | null
        }>(
          `select x.id, x.vinculo_id, p.nome, x.criado_em, p.avatar_icone, p.avatar_cor,
                  p.foto_versao
             from uj.pedidos_de_ministerio x
             join uj.pessoas_da_comunidade() p on p.vinculo_id = x.vinculo_id and p.estado = 'ativo'
            where x.ministerio_id = $1
            order by x.criado_em`,
          [ministerioId],
        )
      ).rows
      return {
        id: m.id,
        nome: m.nome,
        descricao: m.descricao,
        areas: areasEmOrdem(m.areas),
        arquivado: m.arquivado_em !== null,
        arquivadoEm: m.arquivado_em,
        versao: m.versao,
        lideres: pessoas.filter((p) => p.funcao === 'lider').map(pessoa),
        membros: pessoas.filter((p) => p.funcao === 'membro').map(pessoa),
        guardados,
        proximosEncontros: proximos,
        encontrosFuturos,
        musicas,
        minhaFuncao: pessoas.find((p) => p.vinculo_id === eu)?.funcao ?? null,
        // Para o app mostrar os botões (a API e o banco conferem de novo).
        possoGerenciar: podeEmTodos(pedido, 'ministerio', 'gerenciar'),
        possoNomearLider,
        possoGerenciarMembros,
        pedidosParaEntrar: possoGerenciarMembros
          ? pedidos.map((x) => ({
              id: x.id,
              vinculoId: x.vinculo_id,
              nome: x.nome,
              pediuEm: x.criado_em,
              avatar: avatarDaLinha(x),
              temFoto: x.foto_versao !== null,
              fotoVersao: x.foto_versao,
            }))
          : [],
        pediParaEntrar: pedidos.some((x) => x.vinculo_id === eu),
        possoCriarEncontro:
          m.arquivado_em === null && (podeEmTodos(pedido, 'evento', 'criar') || lidero),
        // D97: o botão "Convidar para o ministério". A organização convida para qualquer um; o
        // líder, só para o dele. Arquivado, igreja só para consulta ou suspensa: não.
        possoConvidar:
          m.arquivado_em === null &&
          !pedido.comunidade!.soLeitura &&
          pedido.comunidade!.estado === 'ativa' &&
          permite(atorDoPedido(pedido), 'ministerio', 'convidar', { proprio: false, ministerioId }),
      }
    })
  })

  // ---------------------------------------------------------------- renomear e arquivar

  app.patch(doMinisterio, naCom, async (pedido) => {
    exigir(pedido, 'ministerio', 'gerenciar')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    const corpo = validar(
      z
        .object({
          versao: z.number().int().min(1),
          nome: nome.optional(),
          descricao: descricao.nullish(),
          areas: areas.optional(),
          arquivado: z.boolean().optional(),
          // M2: ao arquivar, os encontros futuros e as repetições ativas passam para o Geral.
          futurosParaOGeral: z.boolean().optional(),
        })
        .strict()
        .refine(
          (o) => Object.keys(o).filter((k) => k !== 'futurosParaOGeral').length > 1,
          'Nada para alterar.',
        ),
      pedido.body,
    )
    return tx(pedido, async (c) => {
      const atual = await exigirMinisterio(c, pedido, ministerioId)
      const conflito = () =>
        Object.assign(
          new ErroHttp(
            'conflito',
            409,
            'Outra pessoa alterou este ministério enquanto você editava. Confira antes de salvar de novo.',
          ),
          { atual: { versao: atual.versao } },
        )
      if (atual.versao !== corpo.versao) throw conflito()
      const { rows } = await c.query<{ id: string; versao: number }>(
        `update uj.ministerios set
            nome = coalesce($3, nome),
            descricao = case when $4::boolean then $5 else descricao end,
            areas = coalesce($6, areas),
            arquivado_em = case when $7::boolean is null then arquivado_em
                                when $7 then coalesce(arquivado_em, now()) else null end
          where id = $1 and comunidade_id = $2 and versao = $8
          returning id, versao`,
        [
          ministerioId,
          pedido.comunidade!.id,
          corpo.nome ?? null,
          corpo.descricao !== undefined,
          corpo.descricao || null,
          corpo.areas ? areasEmOrdem(corpo.areas) : null,
          corpo.arquivado ?? null,
          corpo.versao,
        ],
      )
      if (!rows[0]) throw conflito()
      // Na mesma transação do arquivamento: ou tudo passa para o Geral, ou nada muda. Sem isso,
      // os encontros futuros ficariam num ministério que ninguém mais lidera.
      let movidos: { encontros: number; series: number } | null = null
      if (corpo.arquivado === true && corpo.futurosParaOGeral === true) {
        const encontros = await c.query(
          `update uj.eventos set ministerio_id = null
            where comunidade_id = $1 and ministerio_id = $2
              and status in ('rascunho', 'publicado', 'adiado') and inicio > now()`,
          [pedido.comunidade!.id, ministerioId],
        )
        const series = await c.query(
          `update uj.series set ministerio_id = null
            where comunidade_id = $1 and ministerio_id = $2 and estado = 'ativa'`,
          [pedido.comunidade!.id, ministerioId],
        )
        movidos = { encontros: encontros.rowCount ?? 0, series: series.rowCount ?? 0 }
      }
      await auditar(
        c,
        pedido,
        'ministerio.alterado',
        { tipo: 'ministerio', id: ministerioId },
        {
          campos: Object.keys(corpo).filter((k) => k !== 'versao' && k !== 'futurosParaOGeral'),
          ...(movidos ? { paraOGeral: movidos } : {}),
        },
      )
      return {
        ...rows[0],
        ...(movidos
          ? { encontrosParaOGeral: movidos.encontros, seriesParaOGeral: movidos.series }
          : {}),
      }
    })
  })

  // ---------------------------------------------------------------- membros

  /** Acrescentar membro (e "Trazer para o ministério"): a organização ou o líder deste ministério. */
  app.post(`${doMinisterio}/membros`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'ministerio', 'gerenciar_membros')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    const { vinculoId } = validar(z.object({ vinculoId: z.uuid() }), pedido.body)
    return tx(pedido, async (c) => {
      await exigirMinisterio(c, pedido, ministerioId)
      exigirNoMinisterio(pedido, 'ministerio', 'gerenciar_membros', ministerioId)
      await exigirPessoaAtiva(c, vinculoId)
      const ja = (
        await c.query<{ funcao: FuncaoNoMinisterio }>(
          'select funcao from uj.ministerio_participantes where ministerio_id = $1 and vinculo_id = $2',
          [ministerioId, vinculoId],
        )
      ).rows[0]
      if (ja) return { vinculoId, funcao: ja.funcao, jaParticipava: true }
      await c.query(
        `insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id, funcao)
         values ($1, $2, $3, 'membro')`,
        [pedido.comunidade!.id, ministerioId, vinculoId],
      )
      await auditar(
        c,
        pedido,
        'ministerio.membro_acrescentado',
        { tipo: 'ministerio', id: ministerioId },
        { vinculoId },
      )
      return { vinculoId, funcao: 'membro' as const, jaParticipava: false }
    })
  })

  /**
   * Tirar do ministério. Tirar um LÍDER é da organização (o líder tira só membros). A própria
   * pessoa (inclusive o líder) sai sozinha pela mesma rota, com o próprio `vinculoId` (M3).
   *
   * B3: o líder pode tirar do ministério dele um membro que é organizador ou admin da comunidade.
   * Participar de um ministério não é papel: sair do ministério não tira nada do que a pessoa faz
   * na comunidade (ela continua organizando tudo, inclusive esse ministério).
   */
  app.delete(`${doMinisterio}/membros/:vinculoId`, naCom, async (pedido) => {
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    const vinculoId = idDoCaminho(pedido, 'vinculoId')
    return tx(pedido, async (c) => {
      const sair = vinculoId === (await meuVinculo(c))
      if (sair) {
        exigir(pedido, 'ministerio', 'sair', { proprio: true })
        await exigirMinisterio(c, pedido, ministerioId)
      } else {
        exigirEmAlgumMinisterio(pedido, 'ministerio', 'gerenciar_membros')
        await exigirMinisterio(c, pedido, ministerioId)
        exigirNoMinisterio(pedido, 'ministerio', 'gerenciar_membros', ministerioId)
      }
      const atual = (
        await c.query<{ funcao: FuncaoNoMinisterio }>(
          'select funcao from uj.ministerio_participantes where ministerio_id = $1 and vinculo_id = $2',
          [ministerioId, vinculoId],
        )
      ).rows[0]
      if (!atual) throw NAO_ENCONTRADO()
      if (atual.funcao === 'lider' && !sair) exigir(pedido, 'ministerio', 'nomear_lider')
      await c.query(
        'delete from uj.ministerio_participantes where ministerio_id = $1 and vinculo_id = $2',
        [ministerioId, vinculoId],
      )
      await auditar(
        c,
        pedido,
        sair ? 'ministerio.saiu' : 'ministerio.membro_retirado',
        { tipo: 'ministerio', id: ministerioId },
        { vinculoId },
      )
      return { ok: true }
    })
  })

  // ---------------------------------------------------------------- líderes

  /** Nomear líder: só a organização. Quem já era membro vira líder; quem não era entra como líder. */
  app.put(`${doMinisterio}/lideres/:vinculoId`, naCom, async (pedido) => {
    exigir(pedido, 'ministerio', 'nomear_lider')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    const vinculoId = idDoCaminho(pedido, 'vinculoId')
    return tx(pedido, async (c) => {
      await exigirMinisterio(c, pedido, ministerioId)
      // S1: ninguém se torna líder sozinho (ADR 0010), nem quem organiza; senão a liderança
      // sobreviveria a um rebaixamento de papel. O banco recusa o mesmo (0037).
      if (vinculoId === (await meuVinculo(c))) throw SEM_PERMISSAO()
      await exigirPessoaAtiva(c, vinculoId)
      await c.query(
        `insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id, funcao)
         values ($1, $2, $3, 'lider')
         on conflict (ministerio_id, vinculo_id) do update set funcao = 'lider'
           where uj.ministerio_participantes.funcao <> 'lider'`,
        [pedido.comunidade!.id, ministerioId, vinculoId],
      )
      await auditar(
        c,
        pedido,
        'ministerio.lider_nomeado',
        { tipo: 'ministerio', id: ministerioId },
        { vinculoId },
      )
      return { vinculoId, funcao: 'lider' as const }
    })
  })

  /** Tirar a liderança: a pessoa continua no ministério, como membro. */
  app.delete(`${doMinisterio}/lideres/:vinculoId`, naCom, async (pedido) => {
    exigir(pedido, 'ministerio', 'nomear_lider')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    const vinculoId = idDoCaminho(pedido, 'vinculoId')
    return tx(pedido, async (c) => {
      await exigirMinisterio(c, pedido, ministerioId)
      const { rowCount } = await c.query(
        `update uj.ministerio_participantes set funcao = 'membro'
          where ministerio_id = $1 and vinculo_id = $2 and funcao = 'lider'`,
        [ministerioId, vinculoId],
      )
      if (!rowCount) throw NAO_ENCONTRADO()
      await auditar(
        c,
        pedido,
        'ministerio.lider_retirado',
        { tipo: 'ministerio', id: ministerioId },
        { vinculoId },
      )
      return { vinculoId, funcao: 'membro' as const }
    })
  })

  // ---------------------------------------------------------------- pedidos pelo QR (D123)

  /**
   * Aceitar o pedido de quem leu o QR da parede: a pessoa entra no ministério como membro (o
   * gatilho de 0054 apaga o pedido e o de 0034 avisa a pessoa). A organização ou o líder dele.
   */
  app.post(`${doMinisterio}/pedidos/:pedidoDeMinisterioId/aceitar`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'ministerio', 'gerenciar_membros')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    const pedidoId = idDoCaminho(pedido, 'pedidoDeMinisterioId')
    return tx(pedido, async (c) => {
      const m = await exigirMinisterio(c, pedido, ministerioId)
      exigirNoMinisterio(pedido, 'ministerio', 'gerenciar_membros', ministerioId)
      if (m.arquivado_em !== null) throw MINISTERIO_ARQUIVADO()
      const x = (
        await c.query<{ vinculo_id: string }>(
          `select vinculo_id from uj.pedidos_de_ministerio
            where id = $1 and ministerio_id = $2 and comunidade_id = $3`,
          [pedidoId, ministerioId, pedido.comunidade!.id],
        )
      ).rows[0]
      if (!x) throw NAO_ENCONTRADO()
      await exigirPessoaAtiva(c, x.vinculo_id)
      await c.query(
        `insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id, funcao)
         values ($1, $2, $3, 'membro') on conflict (ministerio_id, vinculo_id) do nothing`,
        [pedido.comunidade!.id, ministerioId, x.vinculo_id],
      )
      // Já estava no ministério (entrou por outro caminho): o pedido sai do mesmo jeito.
      await c.query('delete from uj.pedidos_de_ministerio where id = $1', [pedidoId])
      await auditar(
        c,
        pedido,
        'ministerio.pedido_aceito',
        { tipo: 'ministerio', id: ministerioId },
        { pedidoId, vinculoId: x.vinculo_id },
      )
      return { vinculoId: x.vinculo_id, funcao: 'membro' as const }
    })
  })

  /** Recusar: o pedido sai da fila. A pessoa pode pedir de novo pelo QR. */
  app.delete(`${doMinisterio}/pedidos/:pedidoDeMinisterioId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'ministerio', 'gerenciar_membros')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    const pedidoId = idDoCaminho(pedido, 'pedidoDeMinisterioId')
    return tx(pedido, async (c) => {
      await exigirMinisterio(c, pedido, ministerioId)
      exigirNoMinisterio(pedido, 'ministerio', 'gerenciar_membros', ministerioId)
      const { rows } = await c.query<{ vinculo_id: string }>(
        `delete from uj.pedidos_de_ministerio
          where id = $1 and ministerio_id = $2 and comunidade_id = $3
          returning vinculo_id`,
        [pedidoId, ministerioId, pedido.comunidade!.id],
      )
      if (!rows[0]) throw NAO_ENCONTRADO()
      await auditar(
        c,
        pedido,
        'ministerio.pedido_recusado',
        { tipo: 'ministerio', id: ministerioId },
        { pedidoId, vinculoId: rows[0].vinculo_id },
      )
      return { ok: true }
    })
  })

  // ---------------------------------------------------------------- QR da parede (D123)

  const linkDoQr = (codigo: string) => new URL(`/entrar/m/${codigo}`, config.URL_PUBLICA).toString()
  const respostaDoQr = (q: { codigo: string; criado_em: Date }) => ({
    codigo: q.codigo,
    link: linkDoQr(q.codigo),
    // A página do cartaz para imprimir (A4, o QR grande), a mesma no app e no computador.
    cartaz: `${linkDoQr(q.codigo)}/cartaz`,
    criadoEm: q.criado_em,
  })

  /** O QR do ministério, se existe. Quem convida para o ministério (organização e o líder dele). */
  app.get(`${doMinisterio}/qr-da-parede`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'ministerio', 'convidar')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    return tx(pedido, async (c) => {
      await exigirMinisterio(c, pedido, ministerioId)
      exigirNoMinisterio(pedido, 'ministerio', 'convidar', ministerioId)
      const q = (
        await c.query<{ codigo: string; criado_em: Date }>(
          'select codigo, criado_em from uj.qr_da_parede where ministerio_id = $1 and comunidade_id = $2',
          [ministerioId, pedido.comunidade!.id],
        )
      ).rows[0]
      return { qr: q ? respostaDoQr(q) : null }
    })
  })

  /**
   * Criar o QR ou trocar o código (o cartaz antigo para de valer). O código é aleatório (16
   * bytes) e fica guardado como está: vai impresso na parede e precisa ser reimpresso igual.
   */
  app.put(`${doMinisterio}/qr-da-parede`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'ministerio', 'convidar')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    return tx(pedido, async (c) => {
      const m = await exigirMinisterio(c, pedido, ministerioId)
      exigirNoMinisterio(pedido, 'ministerio', 'convidar', ministerioId)
      if (m.arquivado_em !== null) throw MINISTERIO_ARQUIVADO()
      const codigo = randomBytes(16).toString('base64url')
      const { rows } = await c.query<{ codigo: string; criado_em: Date; trocou: boolean }>(
        `insert into uj.qr_da_parede (ministerio_id, comunidade_id, codigo, criado_por)
         values ($1, $2, $3, $4)
         on conflict (ministerio_id) do update
           set codigo = excluded.codigo, criado_por = excluded.criado_por, criado_em = now()
         returning codigo, criado_em, (xmax <> 0) as trocou`,
        [ministerioId, pedido.comunidade!.id, codigo, pedido.sessao!.contaId],
      )
      const q = rows[0]!
      await auditar(
        c,
        pedido,
        q.trocou ? 'ministerio.qr_trocado' : 'ministerio.qr_criado',
        { tipo: 'ministerio', id: ministerioId },
        {},
      )
      return respostaDoQr(q)
    })
  })

  /** Desligar o QR: o cartaz para de valer. Os pedidos que já chegaram continuam na fila. */
  app.delete(`${doMinisterio}/qr-da-parede`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'ministerio', 'convidar')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    return tx(pedido, async (c) => {
      await exigirMinisterio(c, pedido, ministerioId)
      exigirNoMinisterio(pedido, 'ministerio', 'convidar', ministerioId)
      const { rowCount } = await c.query(
        'delete from uj.qr_da_parede where ministerio_id = $1 and comunidade_id = $2',
        [ministerioId, pedido.comunidade!.id],
      )
      if (!rowCount) throw NAO_ENCONTRADO()
      await auditar(
        c,
        pedido,
        'ministerio.qr_desligado',
        { tipo: 'ministerio', id: ministerioId },
        {},
      )
      return { ok: true }
    })
  })

  // ---------------------------------------------------------------- convites (D97)

  /**
   * Link de convite do ministério, para mandar pelo WhatsApp. A organização convida para
   * qualquer ministério ativo, como membro ou como líder; o líder, só para o dele e só como
   * membro. O token aparece só nesta resposta (o banco guarda o HMAC). Quem ainda não é da
   * comunidade entra direto só se quem convidou é admin; senão, o aceite vira pedido de entrada
   * (ADR 0004, seção de 30/11/2026). A RLS de 0041 confere o mesmo.
   */
  app.post(`${doMinisterio}/convites`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'ministerio', 'convidar')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    const corpo = validar(
      z
        .object({
          funcao: z.enum(['membro', 'lider']).default('membro'),
          validadeDias: z.number().int().min(1).max(VALIDADE_MAXIMA_CONVITE_DIAS).optional(),
          usosMaximos: z.number().int().min(1).max(USOS_MAXIMOS_DO_CONVITE).default(1),
        })
        .strict()
        // Liderança é para uma pessoa: o banco tem o mesmo CHECK (0041).
        .refine((o) => o.funcao !== 'lider' || o.usosMaximos === 1, {
          message: 'O convite para líder vale para uma pessoa só.',
          path: ['usosMaximos'],
        }),
      pedido.body ?? {},
    )
    const validadeDias = corpo.validadeDias ?? VALIDADE_PADRAO_DO_CONVITE[corpo.funcao]
    const convite = await tx(pedido, async (c) => {
      const m = await exigirMinisterio(c, pedido, ministerioId)
      exigirNoMinisterio(pedido, 'ministerio', 'convidar', ministerioId)
      // Prometer a liderança no link é nomear líder: só a organização (o líder convida membros).
      if (corpo.funcao === 'lider') exigir(pedido, 'ministerio', 'nomear_lider')
      if (m.arquivado_em !== null) throw MINISTERIO_ARQUIVADO()
      const novo = await criarConvite(c, config, {
        comunidadeId: pedido.comunidade!.id,
        papel: 'membro',
        email: null,
        validadeDias,
        criadoPor: pedido.sessao!.contaId,
        ministerio: { id: ministerioId, funcao: corpo.funcao },
        usosMaximos: corpo.usosMaximos,
      })
      await auditar(
        c,
        pedido,
        'convite.criado',
        { tipo: 'convite', id: novo.id },
        { ministerioId, funcao: corpo.funcao, usosMaximos: novo.usosMaximos },
      )
      return novo
    })
    return {
      id: convite.id,
      link: linkDoConvite(config, convite.token),
      expiraEm: convite.expiraEm,
      usosMaximos: convite.usosMaximos,
    }
  })

  /**
   * Os convites ABERTOS do ministério (no prazo, com uso, não revogados). A organização vê todos;
   * o líder, só os que ele mesmo criou (a RLS segura o mesmo).
   */
  app.get(`${doMinisterio}/convites`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'ministerio', 'convidar')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    return tx(pedido, async (c) => {
      await exigirMinisterio(c, pedido, ministerioId)
      exigirNoMinisterio(pedido, 'ministerio', 'convidar', ministerioId)
      const todos = podeEmTodos(pedido, 'ministerio', 'convidar')
      const { rows } = await c.query(
        `select id, funcao_no_ministerio as funcao, criado_em as "criadoEm",
                expira_em as "expiraEm", usos, usos_maximos as "usosMaximos",
                criado_por = $4 as "criadoPorMim"
           from uj.convites
          where comunidade_id = $1 and ministerio_id = $2
            and revogado_em is null and expira_em > now() and usos < usos_maximos
            and ($3 or criado_por = $4)
          order by criado_em desc limit 100`,
        [pedido.comunidade!.id, ministerioId, todos, pedido.sessao!.contaId],
      )
      return { convites: rows }
    })
  })

  /** Revogar: a organização, qualquer convite do ministério; o líder, só os que ele criou. */
  app.delete(`${doMinisterio}/convites/:conviteId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'ministerio', 'convidar')
    const ministerioId = idDoCaminho(pedido, 'ministerioId')
    const conviteId = idDoCaminho(pedido, 'conviteId')
    return tx(pedido, async (c) => {
      await exigirMinisterio(c, pedido, ministerioId)
      exigirNoMinisterio(pedido, 'ministerio', 'convidar', ministerioId)
      const { rowCount } = await c.query(
        `update uj.convites set revogado_em = now()
          where id = $1 and comunidade_id = $2 and ministerio_id = $3 and revogado_em is null
            and ($4 or criado_por = $5)`,
        [
          conviteId,
          pedido.comunidade!.id,
          ministerioId,
          podeEmTodos(pedido, 'ministerio', 'convidar'),
          pedido.sessao!.contaId,
        ],
      )
      if (!rowCount) throw NAO_ENCONTRADO()
      await auditar(
        c,
        pedido,
        'convite.revogado',
        { tipo: 'convite', id: conviteId },
        { ministerioId },
      )
      return { ok: true }
    })
  })
}
