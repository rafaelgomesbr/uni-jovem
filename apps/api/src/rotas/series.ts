import type { FastifyInstance, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import {
  dataNoFuso,
  dataValida,
  gerarDatas,
  instanteNoFuso,
  JANELA_DE_MATERIALIZACAO_DIAS,
  MODELOS_EMBUTIDOS,
  type RegraDeRecorrencia,
} from '@uj/dominio'
import { ErroHttp, NAO_ENCONTRADO, SERIE_ENCERRADA, traduzirErroDoBanco, validar } from '../http.ts'
import {
  auditar,
  exigirEmAlgumMinisterio,
  exigirNoMinisterio,
  idDoCaminho,
  naComunidade,
  podeEmTodos,
} from './contexto.ts'
import {
  chaveDeModelo,
  comInscricaoAoCriar,
  conferirSoMinisterio,
  exigirMinisterioDaComunidade,
  ministerioDoEncontroNovo,
  semVagasSeNaoHaInscricao,
  SO_MINISTERIO_IMPOSSIVEL,
} from './eventos.ts'

/**
 * Séries recorrentes (F8). Escopos de edição, sempre explícitos:
 *  - "esta ocorrência": PATCH do próprio evento (marca editado_individualmente);
 *  - "esta e as futuras": `escopo: 'a_partir_de'` divide a série na data;
 *  - "toda a série": `escopo: 'serie'`, aplicado às ocorrências futuras não
 *    editadas individualmente.
 * Mudar regra ou horário RECRIA as ocorrências futuras não editadas; se alguma
 * delas tiver escala, a API pede confirmação (`confirmarRecriacao`).
 */

const dataLocal = z.string().refine(dataValida, 'Data no formato AAAA-MM-DD.')
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora no formato HH:MM.')
const dia = z.number().int().min(0).max(6)

export const regraDeRecorrencia: z.ZodType<RegraDeRecorrencia> = z.union([
  z.object({
    frequencia: z.literal('semanal'),
    intervaloSemanas: z.number().int().min(1).max(4),
    diasDaSemana: z.array(dia).min(1).max(7),
  }),
  z.object({
    frequencia: z.literal('mensal'),
    modo: z.literal('dia_do_mes'),
    dia: z.number().int().min(1).max(31),
  }),
  z.object({
    frequencia: z.literal('mensal'),
    modo: z.literal('semana_do_mes'),
    semana: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(-1)]),
    diaDaSemana: dia,
  }),
]) as z.ZodType<RegraDeRecorrencia>

interface Serie {
  id: string
  comunidade_id: string
  regra: RegraDeRecorrencia
  hora_local: string
  fuso: string
  duracao_min: number
  inicio_em: string
  fim_em: string | null
  materializado_ate: string | null
  titulo: string
  descricao: string | null
  categoria: string
  local_id: string | null
  visibilidade: string
  /** ADR 0014: só o ministério vê; cada ocorrência nova nasce assim. */
  so_ministerio: boolean
  /** D118: as pessoas precisam se inscrever nas datas desta repetição. */
  com_inscricao: boolean
  capacidade: number | null
  informacoes_uteis: string | null
  status_das_ocorrencias: string
  etapas: { titulo: string; duracaoMin: number; descricao?: string | null }[]
  checklist: { tipo: string; texto: string }[]
  versao: number
  estado: 'ativa' | 'encerrada'
  encerrada_em: Date | null
  /** ADR 0010 (D92): nulo é o Geral; cada ocorrência nova nasce com ele. */
  ministerio_id: string | null
}

const COLUNAS_DA_SERIE = `id, comunidade_id, regra, hora_local, fuso, duracao_min,
  to_char(inicio_em, 'YYYY-MM-DD') as inicio_em, to_char(fim_em, 'YYYY-MM-DD') as fim_em,
  to_char(materializado_ate, 'YYYY-MM-DD') as materializado_ate, titulo, descricao, categoria,
  local_id, visibilidade, capacidade, informacoes_uteis, status_das_ocorrencias, etapas, checklist, versao,
  estado, encerrada_em, ministerio_id, so_ministerio, com_inscricao`

function somarDias(data: string, dias: number): string {
  const [a, m, d] = data.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10)
}

async function lerSerie(
  c: pg.PoolClient,
  comunidadeId: string,
  serieId: string,
  o: { travar?: boolean } = {},
): Promise<Serie> {
  const { rows } = await c.query<Serie>(
    `select ${COLUNAS_DA_SERIE} from uj.series where id = $1 and comunidade_id = $2
       ${o.travar ? 'for update' : ''}`,
    [serieId, comunidadeId],
  )
  if (!rows[0]) throw NAO_ENCONTRADO()
  return rows[0]
}

/**
 * Cria as ocorrências que faltam até `ate` (exclusive). Nunca duplica (índice
 * único por série + data original) e nunca recria ocorrência cancelada.
 */
export async function materializar(c: pg.PoolClient, serie: Serie, ate: string): Promise<number> {
  if (serie.estado === 'encerrada') return 0
  const desde = serie.materializado_ate ? somarDias(serie.materializado_ate, 1) : serie.inicio_em
  const datas = gerarDatas(
    serie.regra,
    desde < serie.inicio_em ? serie.inicio_em : desde,
    ate,
    serie.fim_em,
  )
  let criadas = 0
  for (const data of datas) {
    const inicio = instanteNoFuso(data, serie.hora_local, serie.fuso)
    const { rows } = await c.query<{ id: string }>(
      `insert into uj.eventos (comunidade_id, serie_id, ocorrencia_original, titulo, descricao, categoria,
         inicio, duracao_min, fuso, status, visibilidade, local_id, capacidade, informacoes_uteis,
         ministerio_id, so_ministerio, com_inscricao)
       values ($1, $2, $3, $4, $5, $6, $3, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       on conflict (serie_id, ocorrencia_original) where serie_id is not null do nothing
       returning id`,
      [
        serie.comunidade_id,
        serie.id,
        inicio,
        serie.titulo,
        serie.descricao,
        serie.categoria,
        serie.duracao_min,
        serie.fuso,
        serie.status_das_ocorrencias,
        serie.visibilidade,
        serie.local_id,
        serie.capacidade,
        serie.informacoes_uteis,
        serie.ministerio_id,
        serie.so_ministerio,
        serie.com_inscricao,
      ],
    )
    const id = rows[0]?.id
    if (!id) continue
    criadas++
    for (const [i, e] of serie.etapas.entries()) {
      await c.query(
        `insert into uj.etapas (comunidade_id, evento_id, ordem, titulo, duracao_min, descricao)
         values ($1, $2, $3, $4, $5, $6)`,
        [serie.comunidade_id, id, i, e.titulo, e.duracaoMin, e.descricao ?? null],
      )
    }
    for (const [i, item] of serie.checklist.entries()) {
      await c.query(
        `insert into uj.checklist_itens (comunidade_id, evento_id, tipo, texto, ordem)
         values ($1, $2, $3, $4, $5)`,
        [serie.comunidade_id, id, item.tipo, item.texto, i],
      )
    }
  }
  await c.query('update uj.series set materializado_ate = $2 where id = $1', [
    serie.id,
    somarDias(ate, -1),
  ])
  return criadas
}

function limiteDaJanela(fuso: string): string {
  const hoje = dataNoFuso(new Date(), fuso)
  return somarDias(hoje, JANELA_DE_MATERIALIZACAO_DIAS)
}

/** Ocorrências futuras, não editadas, não canceladas, de uma série (a partir de um instante). */
async function futurasNaoEditadas(c: pg.PoolClient, serieId: string, aPartirDe: Date) {
  return (
    await c.query<{ id: string; tem_escala: boolean }>(
      `select e.id, exists (select 1 from uj.atribuicoes a where a.evento_id = e.id) as tem_escala
         from uj.eventos e
        where e.serie_id = $1 and e.ocorrencia_original >= $2
          and not e.editado_individualmente and e.status in ('rascunho', 'publicado')`,
      [serieId, aPartirDe],
    )
  ).rows
}

export function registrarRotasDeSeries(app: FastifyInstance, api: pg.Pool): void {
  const naCom = { preHandler: app.comComunidade }
  const base = '/api/v1/c/:comunidadeId/series'

  const tx = <T>(pedido: FastifyRequest, trabalho: (c: pg.PoolClient) => Promise<T>) =>
    naComunidade(api, pedido, async (c) => {
      try {
        return await trabalho(c)
      } catch (e) {
        if (e instanceof ErroHttp) throw e
        traduzirErroDoBanco(e)
      }
    })

  /**
   * ADR 0010 (D92): a organização mexe em qualquer série; quem lidera um ministério, só nas
   * séries dele. A RLS já esconde as outras (404); o Geral e as de outro ministério dão 403.
   */
  const exigirNaSerie = async (
    c: pg.PoolClient,
    pedido: FastifyRequest,
    acao: 'editar' | 'cancelar_ou_adiar' | 'excluir',
    serieId: string,
  ) => {
    if (podeEmTodos(pedido, 'evento', acao)) return
    const serie = await lerSerie(c, pedido.comunidade!.id, serieId)
    exigirNoMinisterio(pedido, 'evento', acao, serie.ministerio_id)
  }

  app.post(base, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'evento', 'criar')
    const s = validar(
      z.object({
        regra: regraDeRecorrencia,
        horaLocal: hora,
        inicioEm: dataLocal,
        fimEm: dataLocal.nullish(),
        duracaoMin: z.number().int().min(5).max(1440).optional(),
        titulo: z.string().trim().min(2).max(120),
        categoria: z.string().trim().min(2).max(60),
        descricao: z.string().trim().max(5000).nullish(),
        localId: z.uuid().nullish(),
        visibilidade: z.enum(['interna', 'publica']).optional(),
        soMinisterio: z.boolean().optional(),
        comInscricao: z.boolean().optional(),
        capacidade: z.number().int().min(1).max(100000).nullish(),
        informacoesUteis: z.string().trim().max(5000).nullish(),
        modelo: chaveDeModelo.optional(),
        publicar: z.boolean().default(false),
        ministerioId: z.uuid().nullish(),
      }),
      pedido.body,
    )
    const ministerioId = ministerioDoEncontroNovo(pedido, s.ministerioId)
    conferirSoMinisterio(s, ministerioId)
    return tx(pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      // S5: ministério de outra igreja dá 404 antes de qualquer 403, como um id no caminho.
      await exigirMinisterioDaComunidade(c, comunidadeId, ministerioId)
      exigirNoMinisterio(pedido, 'evento', 'criar', ministerioId)
      if (s.publicar) exigirNoMinisterio(pedido, 'evento', 'publicar', ministerioId)
      let etapas: Serie['etapas'] = []
      let checklist: Serie['checklist'] = []
      if (s.modelo) {
        const embutido = MODELOS_EMBUTIDOS.find((m) => m.chave === s.modelo)
        if (embutido) {
          etapas = [...embutido.etapas]
          checklist = [...embutido.checklist]
        } else {
          const m = (
            await c.query<{ etapas: Serie['etapas']; checklist: Serie['checklist'] }>(
              'select etapas, checklist from uj.modelos where id = $1 and comunidade_id = $2',
              [s.modelo, comunidadeId],
            )
          ).rows[0]
          if (!m) throw NAO_ENCONTRADO()
          ;({ etapas, checklist } = m)
        }
      }
      const fuso = (
        await c.query<{ fuso: string }>('select fuso from uj.comunidades where id = $1', [
          comunidadeId,
        ])
      ).rows[0]!.fuso
      const duracao = s.duracaoMin ?? (etapas.reduce((t, e) => t + e.duracaoMin, 0) || 60)
      const { rows } = await c.query<{ id: string }>(
        `insert into uj.series (comunidade_id, regra, hora_local, fuso, duracao_min, inicio_em, fim_em,
           titulo, descricao, categoria, local_id, visibilidade, capacidade, informacoes_uteis,
           status_das_ocorrencias, etapas, checklist, ministerio_id, so_ministerio, com_inscricao)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,coalesce($12,'interna'),$13,$14,$15,$16,$17,$18,$19,$20)
         returning id`,
        [
          comunidadeId,
          JSON.stringify(s.regra),
          s.horaLocal,
          fuso,
          duracao,
          s.inicioEm,
          s.fimEm ?? null,
          s.titulo,
          s.descricao ?? null,
          s.categoria,
          s.localId ?? null,
          s.visibilidade ?? null,
          semVagasSeNaoHaInscricao(s).capacidade ?? null,
          s.informacoesUteis ?? null,
          s.publicar ? 'publicado' : 'rascunho',
          JSON.stringify(etapas),
          JSON.stringify(checklist),
          ministerioId,
          s.soMinisterio ?? false,
          comInscricaoAoCriar(s),
        ],
      )
      const serie = await lerSerie(c, comunidadeId, rows[0]!.id)
      const ocorrencias = await materializar(c, serie, limiteDaJanela(fuso))
      await auditar(c, pedido, 'serie.criada', { tipo: 'serie', id: serie.id }, { ocorrencias })
      return { id: serie.id, ocorrencias }
    })
  })

  app.get(`${base}/:serieId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'evento', 'editar')
    const serieId = idDoCaminho(pedido, 'serieId')
    return tx(pedido, async (c) => {
      await exigirNaSerie(c, pedido, 'editar', serieId)
      const serie = await lerSerie(c, pedido.comunidade!.id, serieId)
      const ocorrencias = (
        await c.query(
          `select id, inicio, status, editado_individualmente as "editadoIndividualmente"
             from uj.eventos where serie_id = $1 and inicio >= now() - interval '1 day'
            order by inicio limit 60`,
          [serieId],
        )
      ).rows
      return { ...serie, ocorrencias }
    })
  })

  app.patch(`${base}/:serieId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'evento', 'editar')
    const serieId = idDoCaminho(pedido, 'serieId')
    const p = validar(
      z.object({
        versao: z.number().int().min(1),
        escopo: z.enum(['serie', 'a_partir_de']),
        aPartirDoEvento: z.uuid().optional(),
        confirmarRecriacao: z.boolean().default(false),
        mudancas: z
          .object({
            titulo: z.string().trim().min(2).max(120).optional(),
            descricao: z.string().trim().max(5000).nullish(),
            categoria: z.string().trim().min(2).max(60).optional(),
            localId: z.uuid().nullish(),
            duracaoMin: z.number().int().min(5).max(1440).optional(),
            horaLocal: hora.optional(),
            regra: regraDeRecorrencia.optional(),
            fimEm: dataLocal.nullish(),
            ministerioId: z.uuid().nullable().optional(),
            visibilidade: z.enum(['interna', 'publica']).optional(),
            soMinisterio: z.boolean().optional(),
          })
          .refine((m) => Object.keys(m).length > 0, 'Nada para alterar.'),
      }),
      pedido.body,
    )
    if (p.escopo === 'a_partir_de' && !p.aPartirDoEvento) {
      throw new ErroHttp('dados_invalidos', 400, 'Escolha a ocorrência a partir da qual mudar.')
    }
    return tx(pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      // Primeiro a série do caminho (404 se não existe aqui ou a pessoa não a vê), depois a
      // permissão nela e no ministério de destino (403): o 403 nunca confirma um id de fora.
      await exigirNaSerie(c, pedido, 'editar', serieId)
      const atual = await lerSerie(c, comunidadeId, serieId)
      if (p.mudancas.ministerioId !== undefined) {
        await exigirMinisterioDaComunidade(c, comunidadeId, p.mudancas.ministerioId)
        exigirNoMinisterio(pedido, 'evento', 'editar', p.mudancas.ministerioId)
      }
      if (atual.estado === 'encerrada') throw SERIE_ENCERRADA()
      if (atual.versao !== p.versao) {
        const e = new ErroHttp(
          'conflito',
          409,
          'Outra pessoa alterou esta série. Confira antes de salvar.',
        ) as ErroHttp & { atual?: unknown }
        e.atual = { versao: atual.versao }
        throw e
      }
      const m = p.mudancas
      const recria = m.horaLocal !== undefined || m.regra !== undefined

      // Ponto de corte: agora (série toda) ou a ocorrência escolhida.
      let corte = new Date()
      let serieAlvo = atual
      if (p.escopo === 'a_partir_de') {
        const ocorrencia = (
          await c.query<{ ocorrencia_original: Date }>(
            'select ocorrencia_original from uj.eventos where id = $1 and serie_id = $2',
            [p.aPartirDoEvento, serieId],
          )
        ).rows[0]
        if (!ocorrencia) throw NAO_ENCONTRADO()
        corte = ocorrencia.ocorrencia_original
      }
      const afetadas = await futurasNaoEditadas(c, serieId, corte)
      if (recria && afetadas.some((a) => a.tem_escala) && !p.confirmarRecriacao) {
        throw new ErroHttp(
          'confirmar_recriacao',
          409,
          `Mudar dia ou horário recria ${afetadas.length} ocorrência(s), e algumas já têm escala, que será perdida. Confirme para continuar.`,
        )
      }

      if (p.escopo === 'a_partir_de') {
        // Divide: a série atual termina na véspera; uma nova começa na data da ocorrência.
        const dataDoCorte = dataNoFuso(corte, atual.fuso)
        // Primeiro a nova (com o fim ORIGINAL), depois encurta a antiga. A marca deixa a parte
        // nova ficar no ministério da série mesmo arquivado (guarda de 0036).
        await c.query("select set_config('app.serie_dividida', $1, true)", [serieId])
        const { rows } = await c.query<{ id: string }>(
          `insert into uj.series (comunidade_id, regra, hora_local, fuso, duracao_min, inicio_em, fim_em,
             titulo, descricao, categoria, local_id, visibilidade, capacidade, informacoes_uteis,
             status_das_ocorrencias, etapas, checklist, materializado_ate, ministerio_id, so_ministerio,
             com_inscricao)
           select comunidade_id, regra, hora_local, fuso, duracao_min, $2, $3::date, titulo, descricao,
                  categoria, local_id, visibilidade, capacidade, informacoes_uteis, status_das_ocorrencias,
                  etapas, checklist, materializado_ate, ministerio_id, so_ministerio, com_inscricao
             from uj.series where id = $1 returning id`,
          [serieId, dataDoCorte, atual.fim_em],
        )
        // A marca vale só para esta divisão: limpa já, para nenhuma gravação seguinte na mesma
        // transação herdar a exceção da guarda (defesa em profundidade, 0036).
        await c.query("select set_config('app.serie_dividida', '', true)")
        await c.query('update uj.series set fim_em = $2 where id = $1', [
          serieId,
          somarDias(dataDoCorte, -1),
        ])
        await c.query('update uj.eventos set serie_id = $2 where id = any($1::uuid[])', [
          afetadas.map((a) => a.id),
          rows[0]!.id,
        ])
        serieAlvo = await lerSerie(c, comunidadeId, rows[0]!.id)
      }

      await c.query(
        `update uj.series set titulo = coalesce($2, titulo), categoria = coalesce($3, categoria),
            descricao = case when $4::boolean then $5 else descricao end,
            local_id = case when $6::boolean then $7::uuid else local_id end,
            duracao_min = coalesce($8, duracao_min), hora_local = coalesce($9, hora_local),
            regra = coalesce($10::jsonb, regra),
            fim_em = case when $11::boolean then $12::date else fim_em end,
            ministerio_id = case when $13::boolean then $14::uuid else ministerio_id end,
            visibilidade = coalesce($15, visibilidade),
            so_ministerio = coalesce($16, so_ministerio)
          where id = $1`,
        [
          serieAlvo.id,
          m.titulo ?? null,
          m.categoria ?? null,
          m.descricao !== undefined,
          m.descricao ?? null,
          m.localId !== undefined,
          m.localId ?? null,
          m.duracaoMin ?? null,
          m.horaLocal ?? null,
          m.regra ? JSON.stringify(m.regra) : null,
          m.fimEm !== undefined,
          m.fimEm ?? null,
          m.ministerioId !== undefined,
          m.ministerioId ?? null,
          m.visibilidade ?? null,
          m.soMinisterio ?? null,
        ],
      )
      const nova = await lerSerie(c, comunidadeId, serieAlvo.id)
      if (m.soMinisterio && !nova.so_ministerio) throw SO_MINISTERIO_IMPOSSIVEL()

      // Troca de ministério: as datas mudam caladas (um aviso por data seria um por semana) e o
      // aviso único sai no fim, por `uj.avisar_troca_de_ministerio_da_serie` (0038).
      const trocaMinisterio = m.ministerioId !== undefined && m.ministerioId !== atual.ministerio_id
      if (trocaMinisterio) {
        await c.query("select set_config('app.serie_em_troca_de_ministerio', 'sim', true)")
      }
      const ids = (await futurasNaoEditadas(c, serieAlvo.id, corte)).map((a) => a.id)
      let recriadas = 0
      if (recria) {
        await c.query('delete from uj.eventos where id = any($1::uuid[])', [ids])
        const atualizada = await lerSerie(c, comunidadeId, serieAlvo.id)
        atualizada.materializado_ate = somarDias(dataNoFuso(corte, atualizada.fuso), -1)
        recriadas = await materializar(c, atualizada, limiteDaJanela(atualizada.fuso))
      } else {
        await c.query(
          `update uj.eventos set titulo = coalesce($2, titulo), categoria = coalesce($3, categoria),
              descricao = case when $4::boolean then $5 else descricao end,
              local_id = case when $6::boolean then $7::uuid else local_id end,
              duracao_min = coalesce($8, duracao_min),
              ministerio_id = case when $9::boolean then $10::uuid else ministerio_id end,
              visibilidade = coalesce($11, visibilidade),
              so_ministerio = coalesce($12, so_ministerio)
            where id = any($1::uuid[])`,
          [
            ids,
            m.titulo ?? null,
            m.categoria ?? null,
            m.descricao !== undefined,
            m.descricao ?? null,
            m.localId !== undefined,
            m.localId ?? null,
            m.duracaoMin ?? null,
            m.ministerioId !== undefined,
            m.ministerioId ?? null,
            m.visibilidade ?? null,
            m.soMinisterio ?? null,
          ],
        )
        // Fim antecipado: ocorrências depois do novo fim deixam de existir.
        if (m.fimEm) {
          await c.query(
            `delete from uj.eventos where id = any($1::uuid[]) and inicio >= ($2::date + 1)::timestamp at time zone $3`,
            [ids, m.fimEm, serieAlvo.fuso],
          )
        }
      }
      if (trocaMinisterio) {
        // As datas futuras editadas uma a uma também mudam: a edição protege o conteúdo da data,
        // não o ministério. Só as que ainda seguiam o ministério antigo da série: a data passada
        // avulsa para outro ministério foi uma escolha dela. Na divisão ("esta e as próximas"),
        // as editadas ficaram na série antiga (`serieId`). As passadas ficam como estão.
        await c.query(
          `update uj.eventos set ministerio_id = $3
            where serie_id = any ($1::uuid[]) and comunidade_id = $2
              and editado_individualmente and ocorrencia_original >= $4
              and status in ('rascunho', 'publicado', 'adiado')
              and ministerio_id is not distinct from $5::uuid`,
          [[serieId, serieAlvo.id], comunidadeId, m.ministerioId, corte, atual.ministerio_id],
        )
        await c.query("select set_config('app.serie_em_troca_de_ministerio', '', true)")
        await c.query('select uj.avisar_troca_de_ministerio_da_serie($1::uuid[], $2, $3)', [
          [serieId, serieAlvo.id],
          m.ministerioId,
          corte,
        ])
      }
      if (m.visibilidade !== undefined || m.soMinisterio !== undefined) {
        // Quem pode ver (ADR 0014) também vale para as datas editadas à parte: uma data esquecida à
        // vista de todos seria pior que uma edição refeita. A data que já tinha outra escolha (aberta
        // ao público, por exemplo) fica com a dela.
        await c.query(
          `update uj.eventos set visibilidade = $3, so_ministerio = $4
            where serie_id = any ($1::uuid[]) and comunidade_id = $2
              and editado_individualmente and ocorrencia_original >= $5
              and status in ('rascunho', 'publicado', 'adiado')
              and visibilidade = $6 and so_ministerio = $7`,
          [
            [serieId, serieAlvo.id],
            comunidadeId,
            nova.visibilidade,
            nova.so_ministerio,
            corte,
            atual.visibilidade,
            atual.so_ministerio,
          ],
        )
      }
      await auditar(
        c,
        pedido,
        'serie.alterada',
        { tipo: 'serie', id: serieAlvo.id },
        {
          escopo: p.escopo,
          campos: Object.keys(m),
          recriadas,
        },
      )
      return { serieId: serieAlvo.id, afetadas: ids.length, recriadas }
    })
  })

  /**
   * Encerra a série a partir de uma data: rascunhos somem, publicados são
   * cancelados com motivo (quem participa é avisado). A partir do primeiro dia
   * (ou antes), a série inteira fica `encerrada`: não cabe em `fim_em`, que
   * precisa ser igual ou posterior ao início. Ocorrência que já começou fica
   * como está: o histórico não é reescrito.
   */
  app.post(`${base}/:serieId/encerrar`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'evento', 'cancelar_ou_adiar')
    const serieId = idDoCaminho(pedido, 'serieId')
    const p = validar(
      z.object({ aPartirDe: dataLocal, motivo: z.string().trim().min(3).max(500) }),
      pedido.body,
    )
    return tx(pedido, async (c) => {
      await exigirNaSerie(c, pedido, 'cancelar_ou_adiar', serieId)
      const serie = await lerSerie(c, pedido.comunidade!.id, serieId, { travar: true })
      if (serie.estado === 'encerrada') throw SERIE_ENCERRADA()
      const inteira = p.aPartirDe <= serie.inicio_em
      const meiaNoite = instanteNoFuso(p.aPartirDe, '00:00', serie.fuso)
      const agora = new Date()
      const limite = meiaNoite > agora ? meiaNoite : agora
      const apagados = await c.query(
        "delete from uj.eventos where serie_id = $1 and inicio >= $2 and status = 'rascunho'",
        [serieId, limite],
      )
      const cancelados = await c.query(
        `update uj.eventos set status = 'cancelado', motivo_status = $3
          where serie_id = $1 and inicio >= $2 and status in ('publicado', 'adiado')`,
        [serieId, limite, p.motivo],
      )
      if (inteira) {
        await c.query(
          "update uj.series set estado = 'encerrada', encerrada_em = now() where id = $1",
          [serieId],
        )
      } else {
        // Só encurta: encerrar depois do fim já marcado não estende a série.
        await c.query(
          'update uj.series set fim_em = least(coalesce(fim_em, $2::date), $2::date) where id = $1',
          [serieId, somarDias(p.aPartirDe, -1)],
        )
      }
      await auditar(
        c,
        pedido,
        'serie.encerrada',
        { tipo: 'serie', id: serieId },
        {
          aPartirDe: p.aPartirDe,
          inteira,
          cancelados: cancelados.rowCount,
        },
      )
      return {
        apagados: apagados.rowCount,
        cancelados: cancelados.rowCount,
        estado: inteira ? 'encerrada' : 'ativa',
      }
    })
  })

  /**
   * Exclui a série que nunca teve ocorrência publicada (só rascunhos). Se
   * alguma já foi publicada, quem participa precisa ser avisado: o caminho é
   * encerrar, que cancela com motivo.
   */
  app.delete(`${base}/:serieId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'evento', 'excluir')
    const serieId = idDoCaminho(pedido, 'serieId')
    return tx(pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      await exigirNaSerie(c, pedido, 'excluir', serieId)
      await lerSerie(c, comunidadeId, serieId, { travar: true })
      const apagados = await c.query(
        `delete from uj.eventos
          where serie_id = $1 and comunidade_id = $2 and status = 'rascunho'`,
        [serieId, comunidadeId],
      )
      // Conferido DEPOIS de apagar: uma publicação concorrente aparece aqui e
      // desfaz tudo (a transação inteira volta). A contagem vem do banco, sem a RLS: a data
      // passada avulsa para um ministério que a pessoa não lidera também conta (0038).
      const restantes = (
        await c.query<{ publicadas: number; rascunhos: number }>(
          'select publicadas, rascunhos from uj.ocorrencias_restantes_da_serie($1)',
          [serieId],
        )
      ).rows[0] ?? { publicadas: 0, rascunhos: 0 }
      if (restantes.publicadas > 0) {
        throw new ErroHttp(
          'serie_com_publicadas',
          409,
          'Esta série já teve ocorrências publicadas. Encerre a série: quem participa recebe o aviso do cancelamento.',
        )
      }
      if (restantes.rascunhos > 0) {
        throw new ErroHttp(
          'serie_com_datas_de_outro_ministerio',
          409,
          'Algumas datas desta repetição passaram para outro ministério. Peça à organização para excluir a repetição.',
        )
      }
      await c.query('delete from uj.series where id = $1 and comunidade_id = $2', [
        serieId,
        comunidadeId,
      ])
      await auditar(
        c,
        pedido,
        'serie.excluida',
        { tipo: 'serie', id: serieId },
        { ocorrencias: apagados.rowCount },
      )
      return { ok: true, apagados: apagados.rowCount }
    })
  })
}

/**
 * Job diário: estende a janela de todas as séries ativas. Roda com a conexão
 * do DONO do banco (job do servidor, sem usuário), fora das rotas.
 */
export async function materializarTodas(dono: pg.Pool): Promise<number> {
  const c = await dono.connect()
  try {
    const { rows } = await c.query<Serie>(
      `select ${COLUNAS_DA_SERIE} from uj.series s
        where estado = 'ativa' and (fim_em is null or fim_em >= current_date)
          and exists (select 1 from uj.comunidades m where m.id = s.comunidade_id and m.estado = 'ativa')`,
    )
    let total = 0
    for (const serie of rows) {
      await c.query('begin')
      try {
        // Sem usuário no job: a autoria das ocorrências (criado_por, que vem do
        // contexto) é de quem criou a série.
        await c.query(
          "select set_config('app.conta_id', (select criado_por::text from uj.series where id = $1), true)",
          [serie.id],
        )
        total += await materializar(c, serie, limiteDaJanela(serie.fuso))
        await c.query('commit')
      } catch (e) {
        await c.query('rollback')
        throw e
      }
    }
    return total
  } finally {
    c.release()
  }
}
