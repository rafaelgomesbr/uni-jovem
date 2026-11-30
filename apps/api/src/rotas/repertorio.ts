import { createHash } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import { ehConvocacaoDeLouvor, ehEtapaDeLouvor, nomeDoTom } from '@uj/dominio'
import { ErroHttp, NAO_ENCONTRADO, traduzirErroDoBanco, validar } from '../http.ts'
import { inserirConteudo, LINK_FORA_DA_REGRA, TIPO_MUSICAS } from './conteudos.ts'
import {
  auditar,
  exigir,
  exigirEmAlgumMinisterio,
  exigirNoEncontro,
  idDoCaminho,
  naComunidade,
  podeEmTodos,
} from './contexto.ts'
import { RESUMO_DO_PDF, TEM_PDF } from './musica-pdf.ts'

/**
 * Repertório do encontro e "Meu repertório" (D61, fatia 1 do modo músico).
 *
 * Permissões da matriz que já existiam: ler o repertório é `etapa.ler`
 * (membro), montar e ordenar é `etapa.gerenciar` (organizador), avisar a banda
 * é `escala.atribuir` (quem convoca) e o Meu repertório é `escala.ler`, mas
 * só devolve o que é da própria pessoa convocada. A RLS do banco é a segunda
 * camada: rascunho só para organizador, tudo da comunidade do contexto.
 *
 * A letra e a cifra nunca vão para log, para auditoria nem para o texto de
 * notificação: a auditoria leva só ids e contagens.
 */

const tomDoDia = z
  .string()
  .trim()
  .max(12)
  .refine((v) => v === '' || nomeDoTom(v) !== null, 'Use um tom como G, Am ou F#m.')
  .transform((v) => (v === '' ? null : nomeDoTom(v)))

const nota = z
  .string()
  .trim()
  .max(300, 'Encurte a observação: até 300 letras.')
  .transform((v) => (v === '' ? null : v))

function conflito(atual: unknown): ErroHttp & { atual?: unknown } {
  const e = new ErroHttp(
    'conflito',
    409,
    'Outra pessoa alterou o repertório enquanto você editava. Confira a lista atual antes de salvar de novo.',
  ) as ErroHttp & { atual?: unknown }
  e.atual = atual
  return e
}

const ERROS_DO_BANCO: Record<string, [string, number, string]> = {
  UJ101: ['nao_encontrado', 404, 'Não encontramos este encontro.'],
  UJ102: [
    'encontro_fora_do_ar',
    409,
    'Só dá para avisar a banda de um encontro publicado que ainda não terminou. Publique o encontro antes.',
  ],
}

function traduzir(e: unknown): never {
  if (e instanceof ErroHttp) throw e
  const codigo = (e as { code?: string }).code
  const t = codigo ? ERROS_DO_BANCO[codigo] : undefined
  if (t) throw new ErroHttp(t[0], t[1], t[2])
  if (codigo === 'UJ103') throw LINK_FORA_DA_REGRA()
  if (codigo === '23505') {
    throw new ErroHttp('ja_no_repertorio', 409, 'Esta música já está no repertório deste encontro.')
  }
  traduzirErroDoBanco(e)
}

/** Itens do repertório de um encontro, com o que a lista precisa da música (sem a cifra). */
const SELECAO_DO_ITEM = `r.id, r.ordem, r.musica_id as "musicaId", r.etapa_id as "etapaId",
       r.tom_do_dia as "tomDoDia", r.nota, r.versao,
       m.titulo, m.artista, m.tom as "tomOriginal", m.andamento_bpm as "andamentoBpm",
       m.duracao_seg as "duracaoSeg", m.arquivada, m.links,
       (m.cifra is not null and btrim(m.cifra) <> '') as "temCifra",
       ${TEM_PDF('m.id')}, ${RESUMO_DO_PDF('m.id')}`

export function registrarRotasDeRepertorio(app: FastifyInstance, api: pg.Pool): void {
  const naCom = { preHandler: app.comComunidade }
  const base = '/api/v1/c/:comunidadeId'
  const ev = `${base}/eventos/:eventoId`
  const tx = <T>(pedido: FastifyRequest, trabalho: (c: pg.PoolClient) => Promise<T>) =>
    naComunidade(api, pedido, async (c) => {
      try {
        return await trabalho(c)
      } catch (e) {
        traduzir(e)
      }
    })

  /** O encontro existe nesta comunidade (e a pessoa o vê, pela RLS)? Senão, 404. */
  async function exigirEvento(c: pg.PoolClient, comunidadeId: string, eventoId: string) {
    const { rows } = await c.query<{ id: string }>(
      'select id from uj.eventos where id = $1 and comunidade_id = $2',
      [eventoId, comunidadeId],
    )
    if (!rows[0]) throw NAO_ENCONTRADO()
  }

  /** Serializa as mudanças do repertório de um encontro (ordem não colide em corrida). */
  async function travar(c: pg.PoolClient, eventoId: string) {
    await c.query('select pg_advisory_xact_lock(hashtextextended($1, 27))', [eventoId])
  }

  /**
   * Põe uma música da comunidade no fim do repertório do encontro. Música ou etapa de outra
   * comunidade (ou de outro encontro): 404, nunca 400. Sem etapa escolhida, vai para a etapa do
   * Louvor, se o encontro tiver uma.
   */
  async function colocarNoRepertorio(
    c: pg.PoolClient,
    pedido: FastifyRequest,
    eventoId: string,
    corpo: {
      musicaId: string
      etapaId?: string | null | undefined
      tomDoDia?: string | null | undefined
      nota?: string | null | undefined
    },
  ) {
    const comunidadeId = pedido.comunidade!.id
    const musica = await c.query('select 1 from uj.musicas where id = $1 and comunidade_id = $2', [
      corpo.musicaId,
      comunidadeId,
    ])
    if (!musica.rowCount) throw NAO_ENCONTRADO()
    const etapas = (
      await c.query<{ id: string; titulo: string }>(
        'select id, titulo from uj.etapas where evento_id = $1 and comunidade_id = $2 order by ordem',
        [eventoId, comunidadeId],
      )
    ).rows
    if (corpo.etapaId && !etapas.some((e) => e.id === corpo.etapaId)) throw NAO_ENCONTRADO()
    const etapaId = corpo.etapaId ?? etapas.find((e) => ehEtapaDeLouvor(e.titulo))?.id ?? null
    await travar(c, eventoId)
    const { rows } = await c.query<{ id: string; ordem: number; versao: number }>(
      `insert into uj.repertorio_itens (comunidade_id, evento_id, etapa_id, musica_id, ordem, tom_do_dia, nota)
       values ($1, $2, $3, $4,
               (select coalesce(max(ordem) + 1, 0) from uj.repertorio_itens where evento_id = $2),
               $5, $6)
       returning id, ordem, versao`,
      [comunidadeId, eventoId, etapaId, corpo.musicaId, corpo.tomDoDia ?? null, corpo.nota ?? null],
    )
    await auditar(c, pedido, 'repertorio.item_adicionado', { tipo: 'evento', id: eventoId })
    return rows[0]!
  }

  // ---------------------------------------------------------------- repertório do encontro

  app.get(`${ev}/repertorio`, naCom, async (pedido) => {
    exigir(pedido, 'etapa', 'ler')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    return tx(pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      await exigirEvento(c, comunidadeId, eventoId)
      const { rows } = await c.query(
        `select ${SELECAO_DO_ITEM}
           from uj.repertorio_itens r join uj.musicas m on m.id = r.musica_id
          where r.evento_id = $1 and r.comunidade_id = $2
          order by r.ordem`,
        [eventoId, comunidadeId],
      )
      return { itens: rows }
    })
  })

  app.post(`${ev}/repertorio`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'etapa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const corpo = validar(
      z.object({
        musicaId: z.uuid(),
        etapaId: z.uuid().nullish(),
        tomDoDia: tomDoDia.nullish(),
        nota: nota.nullish(),
      }),
      pedido.body,
    )
    return tx(pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'etapa', 'gerenciar', eventoId)
      await exigirEvento(c, pedido.comunidade!.id, eventoId)
      return colocarNoRepertorio(c, pedido, eventoId, corpo)
    })
  })

  /**
   * "Cadastrar direto" (D80): cria a música na biblioteca E a coloca no fim do repertório deste
   * encontro, numa transação só (as duas coisas entram ou nenhuma). Os dados e as regras da música
   * são os de `POST .../conteudos/musicas` (título, tom, cifra com o aceite de direitos, links do
   * Drive e do YouTube). Pede as duas permissões: cadastrar conteúdo e montar o repertório. O PDF,
   * que vai como corpo bruto, é enviado depois, pela rota de sempre.
   */
  app.post(`${ev}/repertorio/nova-musica`, naCom, async (pedido) => {
    // A1: quem lidera o ministério do encontro também cadastra a música (só cadastra: editar e
    // apagar as da biblioteca continua da organização).
    exigirEmAlgumMinisterio(pedido, 'conteudo', 'cadastrar')
    exigirEmAlgumMinisterio(pedido, 'etapa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const musicas = TIPO_MUSICAS()
    const corpo = validar(
      musicas.criar.extend({ etapaId: z.uuid().nullish() }),
      pedido.body,
    ) as Record<string, unknown>
    const { etapaId, ...dadosDaMusica } = corpo
    return tx(pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'etapa', 'gerenciar', eventoId)
      await exigirEvento(c, pedido.comunidade!.id, eventoId)

      const musica = await inserirConteudo(c, pedido, musicas, dadosDaMusica)
      const item = await colocarNoRepertorio(c, pedido, eventoId, {
        musicaId: musica.id,
        etapaId: (etapaId as string | null | undefined) ?? null,
      })
      return { musicaId: musica.id, musicaVersao: musica.versao, ...item }
    })
  })

  app.patch(`${ev}/repertorio/:repertorioItemId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'etapa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const itemId = idDoCaminho(pedido, 'repertorioItemId')
    const corpo = validar(
      z.object({
        versao: z.number().int().min(1).optional(),
        tomDoDia: tomDoDia.nullish(),
        nota: nota.nullish(),
      }),
      pedido.body,
    )
    return tx(pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'etapa', 'gerenciar', eventoId)
      const comunidadeId = pedido.comunidade!.id
      const { rows } = await c.query<{ id: string; versao: number }>(
        `update uj.repertorio_itens
            set tom_do_dia = case when $4::boolean then $5 else tom_do_dia end,
                nota = case when $6::boolean then $7 else nota end
          where id = $1 and evento_id = $2 and comunidade_id = $3 and ($8::int is null or versao = $8)
          returning id, versao`,
        [
          itemId,
          eventoId,
          comunidadeId,
          corpo.tomDoDia !== undefined,
          corpo.tomDoDia ?? null,
          corpo.nota !== undefined,
          corpo.nota ?? null,
          corpo.versao ?? null,
        ],
      )
      if (!rows[0]) {
        const existe = await c.query(
          'select versao from uj.repertorio_itens where id = $1 and evento_id = $2 and comunidade_id = $3',
          [itemId, eventoId, comunidadeId],
        )
        if (existe.rows[0]) throw conflito(existe.rows[0])
        throw NAO_ENCONTRADO()
      }
      await auditar(c, pedido, 'repertorio.item_alterado', { tipo: 'evento', id: eventoId })
      return rows[0]
    })
  })

  app.delete(`${ev}/repertorio/:repertorioItemId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'etapa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const itemId = idDoCaminho(pedido, 'repertorioItemId')
    return tx(pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'etapa', 'gerenciar', eventoId)
      const comunidadeId = pedido.comunidade!.id
      await travar(c, eventoId)
      const r = await c.query<{ ordem: number }>(
        `delete from uj.repertorio_itens where id = $1 and evento_id = $2 and comunidade_id = $3
         returning ordem`,
        [itemId, eventoId, comunidadeId],
      )
      if (!r.rowCount) throw NAO_ENCONTRADO()
      // Fecha o buraco na ordem.
      await c.query(
        'update uj.repertorio_itens set ordem = ordem - 1 where evento_id = $1 and ordem > $2',
        [eventoId, r.rows[0]!.ordem],
      )
      await auditar(c, pedido, 'repertorio.item_removido', { tipo: 'evento', id: eventoId })
      return { ok: true }
    })
  })

  /** Reordenar: a lista nova precisa ter exatamente os itens atuais (senão 409, como nas etapas). */
  app.put(`${ev}/repertorio/ordem`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'etapa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const { ids } = validar(z.object({ ids: z.array(z.uuid()).min(1).max(100) }), pedido.body)
    return tx(pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'etapa', 'gerenciar', eventoId)
      const comunidadeId = pedido.comunidade!.id
      await exigirEvento(c, comunidadeId, eventoId)
      await travar(c, eventoId)
      const atuais = (
        await c.query<{ id: string }>(
          'select id from uj.repertorio_itens where evento_id = $1 and comunidade_id = $2 for update',
          [eventoId, comunidadeId],
        )
      ).rows.map((r) => r.id)
      if (
        atuais.length !== ids.length ||
        new Set(ids).size !== ids.length ||
        !ids.every((i) => atuais.includes(i))
      ) {
        throw conflito({ itens: atuais })
      }
      for (const [ordem, id] of ids.entries()) {
        await c.query(
          'update uj.repertorio_itens set ordem = $3 where id = $1 and evento_id = $2',
          [id, eventoId, ordem],
        )
      }
      await auditar(c, pedido, 'repertorio.reordenado', { tipo: 'evento', id: eventoId })
      return { ok: true }
    })
  })

  // ---------------------------------------------------------------- avisar a banda

  /**
   * "Avisar a banda": uma notificação genérica ("Repertório atualizado", sem
   * nome de música) às pessoas convocadas ao louvor, pela fila de 0011 (que
   * respeita a preferência "Escalas" de cada uma). Quem recusou não recebe, e
   * quem avisa não se avisa. A resposta diz a quantas pessoas o aviso saiu.
   */
  app.post(`${ev}/repertorio/avisar`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'escala', 'atribuir')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    return tx(pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'escala', 'atribuir', eventoId)
      const comunidadeId = pedido.comunidade!.id
      await exigirEvento(c, comunidadeId, eventoId)
      const { rows } = await c.query<{
        id: string
        vinculoId: string
        funcao: string
        etapaTitulo: string | null
        etapaComRepertorio: boolean
      }>(
        `select a.id, a.vinculo_id as "vinculoId", a.funcao, t.titulo as "etapaTitulo",
                (a.etapa_id is not null and exists (
                   select 1 from uj.repertorio_itens r
                    where r.evento_id = a.evento_id and r.etapa_id = a.etapa_id)) as "etapaComRepertorio"
           from uj.atribuicoes a left join uj.etapas t on t.id = a.etapa_id
          where a.evento_id = $1 and a.comunidade_id = $2 and a.estado <> 'recusada'`,
        [eventoId, comunidadeId],
      )
      const daBanda = rows.filter((a) => ehConvocacaoDeLouvor(a))
      const convocadas = new Set(daBanda.map((a) => a.vinculoId)).size
      if (daBanda.length === 0) return { convocadas: 0, avisadas: 0 }
      const { rows: r } = await c.query<{ n: number }>(
        'select uj.avisar_banda($1, $2::uuid[]) as n',
        [eventoId, daBanda.map((a) => a.id)],
      )
      const avisadas = r[0]!.n
      await auditar(
        c,
        pedido,
        'repertorio.banda_avisada',
        { tipo: 'evento', id: eventoId },
        {
          convocadas,
          avisadas,
        },
      )
      return { convocadas, avisadas }
    })
  })

  // ---------------------------------------------------------------- pacote para usar sem internet

  /**
   * Fatia 2 do modo músico (D66): o repertório do encontro INTEIRO de uma vez,
   * com tom do dia, cifra e link de cada música, para o aparelho guardar no
   * cofre cifrado e abrir sem internet (Modo palco).
   *
   * - Quem recebe: organizador e administrador, e quem tem convocação de louvor
   *   neste encontro (aceita, pendente ou com troca pedida; recusada não). Outro
   *   membro leva 403: a lista (sem cifra) continua em `GET .../repertorio`.
   *   Encontro de outra comunidade ou que a pessoa não vê: 404, como nas demais.
   * - `versao`: impressão digital do conteúdo (também no cabeçalho `ETag`). O app
   *   manda `If-None-Match` e, se nada mudou, recebe 304 sem corpo (e sem cifra
   *   trafegando de novo). `?versao=<a que o aparelho já tem>` faz o mesmo sem cabeçalho:
   *   200 com `{ versao, inalterado: true }`. Troca de tom, de ordem, de cifra ou de
   *   música muda a versão.
   * - Direitos autorais: só dentro da comunidade, `Cache-Control: no-store`, nada
   *   de cifra em log nem em auditoria (a leitura nem é auditada).
   */
  app.get(`${ev}/repertorio/pacote`, naCom, async (pedido, resposta) => {
    exigir(pedido, 'evento', 'ler_pacote_offline')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const pacote = await tx(pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      const evento = (
        await c.query<{
          id: string
          titulo: string
          inicio: Date
          fuso: string
          status: string
          ministerio_id: string | null
        }>(
          `select id, titulo, inicio, fuso, status, ministerio_id from uj.eventos
            where id = $1 and comunidade_id = $2`,
          [eventoId, comunidadeId],
        )
      ).rows[0]
      if (!evento) throw NAO_ENCONTRADO()
      // Quem organiza este encontro: a organização e o líder do ministério dele (ADR 0010).
      const organizador =
        podeEmTodos(pedido, 'etapa', 'gerenciar') ||
        (evento.ministerio_id !== null &&
          pedido.comunidade!.ministeriosQueLidera.includes(evento.ministerio_id))
      const convocacoes = (
        await c.query<{
          funcao: string
          estado: string
          etapaTitulo: string | null
          etapaComRepertorio: boolean
        }>(
          `select a.funcao, a.estado, t.titulo as "etapaTitulo",
                  (a.etapa_id is not null and exists (
                     select 1 from uj.repertorio_itens r
                      where r.evento_id = a.evento_id and r.etapa_id = a.etapa_id)) as "etapaComRepertorio"
             from uj.atribuicoes a left join uj.etapas t on t.id = a.etapa_id
            where a.evento_id = $1 and a.comunidade_id = $2
              and a.vinculo_id = (select uj.vinculo_da_conta_no_contexto())
              and a.estado <> 'recusada'
            order by a.criado_em`,
          [eventoId, comunidadeId],
        )
      ).rows.filter((a) => ehConvocacaoDeLouvor(a))
      if (!organizador && convocacoes.length === 0) {
        throw new ErroHttp(
          'fora_do_louvor',
          403,
          'O repertório para usar sem internet é de quem toca neste encontro.',
        )
      }
      const itens = (
        await c.query(
          `select r.id, r.ordem, r.musica_id as "musicaId", r.tom_do_dia as "tomDoDia", r.nota,
                  m.titulo, m.artista, m.tom as "tomOriginal", m.andamento_bpm as "andamentoBpm",
                  m.duracao_seg as "duracaoSeg", m.link, m.links, m.cifra,
                  ${TEM_PDF('m.id')}, ${RESUMO_DO_PDF('m.id')}
             from uj.repertorio_itens r join uj.musicas m on m.id = r.musica_id
            where r.evento_id = $1 and r.comunidade_id = $2
            order by r.ordem`,
          [eventoId, comunidadeId],
        )
      ).rows
      const validadeDias = (
        await c.query<{ dias: number }>(
          'select validade_offline_dias as dias from uj.comunidades where id = $1',
          [comunidadeId],
        )
      ).rows[0]!.dias
      return {
        evento: {
          id: evento.id,
          titulo: evento.titulo,
          inicio: evento.inicio,
          fuso: evento.fuso,
          status: evento.status,
        },
        minhaParte: convocacoes.map((a) => ({ funcao: a.funcao, estado: a.estado })),
        validadeDias,
        itens,
      }
    })
    const versao = createHash('sha256').update(JSON.stringify(pacote)).digest('hex').slice(0, 32)
    const etag = `"${versao}"`
    resposta.header('ETag', etag)
    if (pedido.headers['if-none-match'] === etag) return resposta.code(304).send()
    // Para o cliente que não manda cabeçalho condicional: `?versao=` com a versão que já tem.
    const conhecida = (pedido.query as { versao?: unknown } | undefined)?.versao
    if (conhecida === versao) return { versao, inalterado: true as const }
    const agora = new Date()
    return {
      versao,
      geradoEm: agora.toISOString(),
      validoAte: new Date(agora.getTime() + pacote.validadeDias * 24 * 3600_000).toISOString(),
      ...pacote,
    }
  })

  // ---------------------------------------------------------------- meu repertório

  /**
   * Os próximos encontros publicados em que a pessoa tem convocação de louvor
   * (aceita, pendente ou com troca pedida; recusada não conta), com o
   * repertório na ordem, o tom do dia e a cifra. Quem não foi convocado ao
   * louvor recebe a lista vazia. A cifra vai inteira para a pessoa transpor e
   * ler no aparelho: a transposição usa a mesma função de `@uj/dominio`.
   */
  app.get(`${base}/meu-repertorio`, naCom, async (pedido) => {
    exigir(pedido, 'escala', 'ler')
    return tx(pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      const minhas = (
        await c.query<{
          atribuicaoId: string
          funcao: string
          estado: string
          etapaTitulo: string | null
          etapaComRepertorio: boolean
          eventoId: string
          eventoTitulo: string
          inicio: Date
          fuso: string
        }>(
          `select a.id as "atribuicaoId", a.funcao, a.estado, t.titulo as "etapaTitulo",
                  (a.etapa_id is not null and exists (
                     select 1 from uj.repertorio_itens r
                      where r.evento_id = a.evento_id and r.etapa_id = a.etapa_id)) as "etapaComRepertorio",
                  e.id as "eventoId", e.titulo as "eventoTitulo", e.inicio, e.fuso
             from uj.atribuicoes a
             join uj.eventos e on e.id = a.evento_id
             left join uj.etapas t on t.id = a.etapa_id
            where a.comunidade_id = $1
              and a.vinculo_id = (select uj.vinculo_da_conta_no_contexto())
              and a.estado <> 'recusada'
              and e.status = 'publicado'
              and e.inicio + make_interval(mins => e.duracao_min) > now()
            order by e.inicio, a.criado_em
            limit 60`,
          [comunidadeId],
        )
      ).rows.filter((a) => ehConvocacaoDeLouvor(a))

      const porEvento = new Map<string, typeof minhas>()
      for (const a of minhas) porEvento.set(a.eventoId, [...(porEvento.get(a.eventoId) ?? []), a])
      const eventos = [...porEvento.entries()].slice(0, 3)
      if (eventos.length === 0) return { encontros: [] }

      const itens = (
        await c.query<{ eventoId: string }>(
          `select r.evento_id as "eventoId", r.id, r.ordem, r.musica_id as "musicaId",
                  r.tom_do_dia as "tomDoDia", r.nota,
                  m.titulo, m.artista, m.tom as "tomOriginal", m.andamento_bpm as "andamentoBpm",
                  m.duracao_seg as "duracaoSeg", m.link, m.links, m.cifra,
                  ${TEM_PDF('m.id')}, ${RESUMO_DO_PDF('m.id')}
             from uj.repertorio_itens r join uj.musicas m on m.id = r.musica_id
            where r.comunidade_id = $1 and r.evento_id = any ($2::uuid[])
            order by r.evento_id, r.ordem`,
          [comunidadeId, eventos.map(([id]) => id)],
        )
      ).rows

      return {
        encontros: eventos.map(([eventoId, convocacoes]) => {
          const primeira = convocacoes[0]!
          return {
            evento: {
              id: eventoId,
              titulo: primeira.eventoTitulo,
              inicio: primeira.inicio,
              fuso: primeira.fuso,
            },
            convocacoes: convocacoes.map((a) => ({
              atribuicaoId: a.atribuicaoId,
              funcao: a.funcao,
              estado: a.estado,
            })),
            itens: itens
              .filter((i) => i.eventoId === eventoId)
              .map(({ eventoId: _evento, ...resto }) => resto),
          }
        }),
      }
    })
  })
}
