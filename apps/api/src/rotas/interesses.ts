import type { FastifyInstance, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import {
  areasEmOrdem,
  ESTADOS_DO_ACOMPANHAMENTO,
  IDS_DAS_AREAS_DE_INTERESSE,
  LIMITE_DO_RECADO_DE_INTERESSE,
  ministeriosDasAreas,
  permite,
  type EstadoDoAcompanhamento,
} from '@uj/dominio'
import { NAO_ENCONTRADO, SEM_PERMISSAO, traduzirErroDoBanco, validar } from '../http.ts'
import { avatarDaLinha } from './comunidades.ts'
import {
  atorDoPedido,
  auditar,
  exigir,
  exigirEmAlgumMinisterio,
  idDoCaminho,
  naComunidade,
  podeEmTodos,
} from './contexto.ts'

/** Quantas pessoas cabem num "Limpar a lista" (a lista inteira de uma comunidade grande). */
const LIMITE_DA_LIMPEZA = 500

/**
 * "Tenho interesse" (D85): cada pessoa marca as áreas da igreja em que gostaria
 * de servir; organizador e admin veem quem quer ajudar em quê. A RLS de
 * `uj.interesses` (0032) é a segunda camada: membro lê e grava só a própria linha.
 *
 * Acompanhamento (D86, 0033): a liderança marca "Vou falar com a pessoa" (a pessoa recebe
 * uma notificação) e "Já conversamos", e tira da lista quem já foi atendido, sem apagar o que a
 * pessoa marcou. As mudanças passam por funções do banco que conferem o nível de novo.
 *
 * Ministérios (ADR 0010): o líder de um ministério vê e acompanha só quem marcou uma área ligada
 * a um ministério que ele lidera (a RLS de 0034 entrega só essas linhas), e cada pessoa vem com
 * os ministérios ligados às áreas dela, para o "Trazer para o ministério".
 */
export function registrarRotasDeInteresses(app: FastifyInstance, api: pg.Pool): void {
  const naCom = { preHandler: app.comComunidade }
  const base = '/api/v1/c/:comunidadeId'
  const tx = <T>(pedido: FastifyRequest, trabalho: (c: pg.PoolClient) => Promise<T>) =>
    naComunidade(api, pedido, async (c) => {
      try {
        return await trabalho(c)
      } catch (e) {
        // As funções do acompanhamento conferem o nível de novo (comunidade em exclusão, por exemplo).
        if ((e as { code?: string }).code === '42501') throw SEM_PERMISSAO()
        traduzirErroDoBanco(e)
      }
    })

  app.get(`${base}/interesses/meus`, naCom, async (pedido) => {
    exigir(pedido, 'interesse', 'ler', { proprio: true })
    return tx(pedido, async (c) => {
      const { rows } = await c.query<{
        areas: string[]
        observacao: string | null
        atualizado_em: Date
        acompanhamento: EstadoDoAcompanhamento
        quem: string | null
      }>(
        `select i.areas, i.observacao, i.atualizado_em, i.acompanhamento,
                case when i.acompanhamento = 'vou_falar' then q.nome end as quem
           from uj.interesses i
           left join uj.pessoas_da_comunidade() q
             on q.vinculo_id = i.acompanhado_por and q.estado = 'ativo'
          where i.comunidade_id = $1 and i.vinculo_id = (select uj.vinculo_da_conta_no_contexto())`,
        [pedido.comunidade!.id],
      )
      const linha = rows[0]
      return {
        areas: linha ? areasEmOrdem(linha.areas) : [],
        observacao: linha?.observacao ?? null,
        atualizadoEm: linha?.atualizado_em ?? null,
        // D86: a pessoa sabe que a liderança viu ("Olga vai falar com você").
        acompanhamento: linha ? { estado: linha.acompanhamento, quemVaiFalar: linha.quem } : null,
      }
    })
  })

  app.put(`${base}/interesses/meus`, naCom, async (pedido) => {
    exigir(pedido, 'interesse', 'informar', { proprio: true })
    const corpo = validar(
      z.object({
        areas: z.array(z.enum(IDS_DAS_AREAS_DE_INTERESSE)).max(IDS_DAS_AREAS_DE_INTERESSE.length),
        observacao: z.string().trim().max(LIMITE_DO_RECADO_DE_INTERESSE).nullish(),
      }),
      pedido.body,
    )
    const areas = areasEmOrdem(corpo.areas)
    const observacao = corpo.observacao ? corpo.observacao : null
    return tx(pedido, async (c) => {
      if (areas.length === 0 && !observacao) {
        // Nada marcado: a linha some, para a pessoa não aparecer na lista da liderança.
        await c.query(
          `delete from uj.interesses
            where comunidade_id = $1 and vinculo_id = (select uj.vinculo_da_conta_no_contexto())`,
          [pedido.comunidade!.id],
        )
      } else {
        await c.query(
          `insert into uj.interesses (comunidade_id, vinculo_id, areas, observacao)
           values ($1, (select uj.vinculo_da_conta_no_contexto()), $2, $3)
           on conflict (vinculo_id) do update set areas = excluded.areas,
              observacao = excluded.observacao`,
          [pedido.comunidade!.id, areas, observacao],
        )
      }
      return { areas, observacao }
    })
  })

  /**
   * "Quero participar" numa área que a pessoa já tinha marcado (0038): sem área nova, o PUT acima
   * não avisa ninguém. Aqui, para as áreas dela entre as enviadas, o acompanhamento volta a "Novo"
   * e a liderança recebe o mesmo aviso de área nova, no máximo uma vez a cada 24 h por área.
   * Área que ela não marcou é ignorada. `avisados: false` quando não havia o que avisar (nada
   * marcado, ou tudo avisado há menos de 24 h): o app mostra o mesmo "A liderança já sabe".
   */
  app.post(`${base}/interesses/lembrar`, naCom, async (pedido) => {
    exigir(pedido, 'interesse', 'informar', { proprio: true })
    const { areas } = validar(
      z.object({
        areas: z
          .array(z.enum(IDS_DAS_AREAS_DE_INTERESSE))
          .min(1, 'Escolha ao menos uma área.')
          .max(IDS_DAS_AREAS_DE_INTERESSE.length),
      }),
      pedido.body,
    )
    return tx(pedido, async (c) => {
      const { rows } = await c.query<{ avisados: boolean }>(
        'select uj.lembrar_interesse($1::text[]) as avisados',
        [[...new Set(areas)]],
      )
      const avisados = rows[0]?.avisados === true
      // Só o fato e quantas áreas: nada do recado nem das áreas vai para a auditoria.
      if (avisados) await auditar(c, pedido, 'interesse.lembrado', {}, { areas: areas.length })
      return { avisados }
    })
  })

  app.get(`${base}/interesses`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'interesse', 'ler')
    const todos = podeEmTodos(pedido, 'interesse', 'ler')
    // O WhatsApp vai com a mesma regra da ficha da pessoa (`vinculo.ver_contato`) e, M4, também
    // ao líder, mas só de quem está nesta lista dele (marcou área de um ministério que ele
    // lidera): a pessoa deixou o WhatsApp para a liderança falar com ela sobre servir, e o líder
    // é quem vai falar. Só o WhatsApp: e-mail e o resto do contato continuam da organização.
    const verContato = permite(atorDoPedido(pedido), 'vinculo', 'ver_contato')
    const meus = new Set(pedido.comunidade!.ministeriosQueLidera)
    return tx(pedido, async (c) => {
      // Os ministérios ativos com áreas ligadas: todos para a organização, os que lidera para o líder.
      const ministerios = (
        await c.query<{ id: string; nome: string; areas: string[]; participantes: string[] }>(
          `select m.id, m.nome, m.areas,
                  coalesce((select array_agg(p.vinculo_id::text) from uj.ministerio_participantes p
                             where p.ministerio_id = m.id), '{}') as participantes
             from uj.ministerios m
            where m.comunidade_id = $1 and m.arquivado_em is null and cardinality(m.areas) > 0
            order by m.nome`,
          [pedido.comunidade!.id],
        )
      ).rows.filter((m) => todos || meus.has(m.id))
      const areasVisiveis = new Set(ministerios.flatMap((m) => m.areas))
      // Só vínculos ativos aparecem (quem saiu já teve a linha apagada pelo gatilho de 0032), e só
      // quem não foi tirado da lista ("Limpar a lista", D86).
      const { rows } = await c.query<{
        vinculoId: string
        nome: string
        papel: string
        desde: Date
        whatsapp: string | null
        areas: string[]
        areas_novas: string[]
        observacao: string | null
        atualizadoEm: Date
        avatar_icone: string | null
        avatar_cor: string | null
        foto_versao: string | null
        acompanhamento: EstadoDoAcompanhamento
        acompanhado_em: Date | null
        acompanhado_por: string | null
        por_nome: string | null
      }>(
        `with p as (select * from uj.pessoas_da_comunidade())
         select p.vinculo_id as "vinculoId", p.nome, p.papel, p.desde, p.whatsapp, i.areas,
                i.areas_novas, i.observacao, i.atualizado_em as "atualizadoEm", p.avatar_icone,
                p.avatar_cor, p.foto_versao, i.acompanhamento, i.acompanhado_em, i.acompanhado_por,
                q.nome as por_nome
           from uj.interesses i
           join p on p.vinculo_id = i.vinculo_id
           left join p q on q.vinculo_id = i.acompanhado_por and q.estado = 'ativo'
          where i.comunidade_id = $1 and p.estado = 'ativo' and i.fora_da_lista_em is null
          order by p.nome`,
        [pedido.comunidade!.id],
      )
      const fora = await c.query<{ n: number }>(
        `select count(*)::int as n from uj.interesses
          where comunidade_id = $1 and fora_da_lista_em is not null`,
        [pedido.comunidade!.id],
      )
      const eu = (
        await c.query<{ id: string | null }>('select uj.vinculo_da_conta_no_contexto() as id')
      ).rows[0]?.id
      // M4: para o líder, o banco devolve o WhatsApp só de quem marcou área dos ministérios dele.
      const whatsappDoLider = new Map(
        verContato
          ? []
          : (
              await c.query<{ vinculo_id: string; whatsapp: string | null }>(
                'select vinculo_id, whatsapp from uj.whatsapp_para_o_lider()',
              )
            ).rows.map((l) => [l.vinculo_id, l.whatsapp]),
      )
      return {
        pessoas: rows.map(
          ({
            avatar_icone,
            avatar_cor,
            foto_versao,
            areas,
            areas_novas,
            whatsapp,
            acompanhamento,
            acompanhado_em,
            acompanhado_por,
            por_nome,
            ...pessoa
          }) => ({
            ...pessoa,
            // O líder vê só as áreas dos ministérios dele (o resto da lista não é da conta dele).
            areas: areasEmOrdem(todos ? areas : areas.filter((a) => areasVisiveis.has(a))),
            // O que ela acrescentou desde a última vez que a liderança mexeu (só enquanto "Novo").
            areasNovas:
              acompanhamento === 'novo'
                ? areasEmOrdem(
                    todos ? areas_novas : areas_novas.filter((a) => areasVisiveis.has(a)),
                  )
                : [],
            // ADR 0010: para onde a pessoa pode ser trazida, e onde ela já está.
            ministerios: ministeriosDasAreas(areas, ministerios).map((m) => ({
              id: m.id,
              nome: m.nome,
              jaParticipa: m.participantes.includes(pessoa.vinculoId),
            })),
            whatsapp: verContato ? whatsapp : (whatsappDoLider.get(pessoa.vinculoId) ?? null),

            avatar: avatarDaLinha({ avatar_icone, avatar_cor }),
            temFoto: foto_versao !== null,
            fotoVersao: foto_versao,
            acompanhamento: {
              estado: acompanhamento,
              // Quem saiu da liderança (ou da comunidade) vira "Alguém da liderança" no app.
              porNome: acompanhamento === 'novo' ? null : por_nome,
              porMim:
                acompanhamento !== 'novo' && acompanhado_por !== null && acompanhado_por === eu,
              em: acompanhado_em,
            },
          }),
        ),
        foraDaLista: fora.rows[0]?.n ?? 0,
      }
    })
  })

  app.put(`${base}/interesses/:vinculoId/acompanhamento`, naCom, async (pedido) => {
    // O líder só acompanha quem ele vê (a função do banco confere as áreas).
    exigirEmAlgumMinisterio(pedido, 'interesse', 'acompanhar_pessoas')
    const vinculoId = idDoCaminho(pedido, 'vinculoId')
    const { estado } = validar(z.object({ estado: z.enum(ESTADOS_DO_ACOMPANHAMENTO) }), pedido.body)
    return tx(pedido, async (c) => {
      const { rows } = await c.query<{ ok: boolean }>(
        'select uj.acompanhar_interesse($1, $2) as ok',
        [vinculoId, estado],
      )
      // Pessoa de outra comunidade, que saiu ou que não marcou nada: 404, igual.
      if (!rows[0]?.ok) throw NAO_ENCONTRADO()
      await auditar(
        c,
        pedido,
        'interesse.acompanhado',
        { tipo: 'vinculo', id: vinculoId },
        { estado },
      )
      return { vinculoId, estado }
    })
  })

  app.post(`${base}/interesses/limpar`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'interesse', 'acompanhar_pessoas')
    const { vinculoIds } = validar(
      z.object({ vinculoIds: z.array(z.uuid()).min(1).max(LIMITE_DA_LIMPEZA) }),
      pedido.body,
    )
    const ids = [...new Set(vinculoIds)]
    return tx(pedido, async (c) => {
      // Vínculo de outra comunidade (ou inexistente) no corpo: 404 para o pedido inteiro.
      const daqui = await c.query(
        'select 1 from uj.vinculos where comunidade_id = $1 and id = any ($2::uuid[])',
        [pedido.comunidade!.id, ids],
      )
      if (daqui.rowCount !== ids.length) throw NAO_ENCONTRADO()
      const { rows } = await c.query<{ id: string }>(
        'select uj.limpar_interesses_atendidos($1::uuid[]) as id',
        [ids],
      )
      await auditar(c, pedido, 'interesse.lista_limpa', {}, { pessoas: rows.length })
      return { tiradas: rows.map((r) => r.id) }
    })
  })
}
