import type { FastifyInstance, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import {
  calcularHorarios,
  dataValida,
  ehModeloEmbutido,
  instanteNoFuso,
  MAXIMO_DE_ENCONTROS_EM_LOTE,
  MODELOS_EMBUTIDOS,
  podeMudarStatus,
  STATUS_DO_EVENTO,
  tituloPadraoDoEncontro,
  type StatusDoEvento,
} from '@uj/dominio'
import { ErroHttp, NAO_ENCONTRADO, traduzirErroDoBanco, validar } from '../http.ts'
import {
  auditar,
  exigir,
  exigirEmAlgumMinisterio,
  exigirNoEncontro,
  exigirNoMinisterio,
  idDoCaminho,
  naComunidade,
  podeEmTodos,
} from './contexto.ts'

/**
 * Eventos e programação (F7). Toda rota está sob /api/v1/c/:comunidadeId,
 * passa pela matriz de permissões (exigir) e, de novo, pela RLS do banco.
 * Concorrência: edições de evento e etapa levam a `versao` lida; se outra
 * pessoa salvou antes, a resposta é 409 com a versão atual, e o app mostra o
 * conflito em vez de sobrescrever (ADR 0005).
 */

const uuid = z.uuid()
const dataHora = z.iso.datetime({ offset: true, message: 'Data e hora inválidas.' })
const texto = (max: number) => z.string().trim().max(max)

const campoEvento = {
  titulo: z.string().trim().min(2, 'Dê um título ao evento.').max(120),
  descricao: texto(5000).nullish(),
  categoria: z.string().trim().min(2).max(60),
  inicio: dataHora,
  duracaoMin: z.number().int().min(5).max(1440),
  localId: uuid.nullish(),
  capacidade: z.number().int().min(1).max(100000).nullish(),
  inscricaoAte: dataHora.nullish(),
  listaDeEspera: z.boolean().optional(),
  informacoesUteis: texto(5000).nullish(),
  visibilidade: z.enum(['interna', 'publica']).optional(),
  /** ADR 0014: só o ministério do encontro (e quem foi convocado) vê. Pede um ministério. */
  soMinisterio: z.boolean().optional(),
  /** D118: as pessoas precisam se inscrever? Sem isso, o encontro não fala de inscrição. */
  comInscricao: z.boolean().optional(),
}

/**
 * O app que ainda não conhece a pergunta não manda a resposta. Para ele, encontro aberto ao público
 * continua com o formulário de inscrição, como sempre foi (vagas e prazo o banco já resolve).
 */
export function comInscricaoAoCriar(e: {
  comInscricao?: boolean | undefined
  visibilidade?: string | undefined
}): boolean {
  return e.comInscricao ?? e.visibilidade === 'publica'
}

/** "Não precisa se inscrever" apaga vagas, prazo e espera: sem inscrição eles não querem dizer nada. */
export function semVagasSeNaoHaInscricao<
  T extends { comInscricao?: boolean | undefined; capacidade?: number | null | undefined },
>(e: T): T {
  if (e.comInscricao !== false) return e
  return { ...e, capacidade: null, inscricaoAte: null, listaDeEspera: false }
}

/**
 * ADR 0014: "só o ministério" precisa de um ministério e não combina com a página aberta. O banco
 * desliga a marca nesses casos; aqui a pessoa fica sabendo, em vez de o encontro ir para todos calado.
 */
export const SO_MINISTERIO_IMPOSSIVEL = () =>
  new ErroHttp(
    'ministerio_necessario',
    400,
    'Para só o ministério ver, escolha de qual ministério é o encontro e não o deixe aberto ao público.',
  )

/** Confere o pedido de criar (encontro, vários dias ou repetição) antes de gravar. */
export function conferirSoMinisterio(
  e: { soMinisterio?: boolean | undefined; visibilidade?: string | undefined },
  ministerioId: string | null,
): void {
  if (e.soMinisterio && (ministerioId === null || e.visibilidade === 'publica')) {
    throw SO_MINISTERIO_IMPOSSIVEL()
  }
}

const etapaNova = z.object({
  titulo: z.string().trim().min(1).max(120),
  duracaoMin: z.number().int().min(1).max(600),
  descricao: texto(2000).nullish(),
  /** Quem conduz a etapa sem ter conta no app (D122): "Pr. Sérgio", "Equipe de Louvor". */
  responsavelDeFora: texto(80)
    .transform((v) => v || null)
    .nullish(),
})

/** A chave de um modelo do app (ex.: `sabado_padrao`) ou o id de um modelo da comunidade. */
export const chaveDeModelo = z.union([
  z.string().refine(ehModeloEmbutido, 'Modelo desconhecido.'),
  uuid,
])

const itemDeChecklist = z.object({
  tipo: z.enum(['preparacao', 'encerramento']),
  texto: z.string().trim().min(1).max(300),
})

/**
 * O ministério do encontro em listas e no detalhe (ADR 0010): `{ id, nome, arquivado }` ou
 * nulo (Geral). `e` é o encontro e `mi` o `left join` de `uj.ministerios`.
 */
export const MINISTERIO_DO_ENCONTRO = `case when mi.id is null then null else json_build_object(
    'id', mi.id, 'nome', mi.nome, 'arquivado', mi.arquivado_em is not null) end`

/**
 * O ministério de um encontro novo. Sem o campo, quem só lidera um ministério (e não organiza)
 * cria já marcado com ele; quem lidera vários escolhe. A permissão é conferida depois, com o
 * ministério escolhido (Geral só para a organização).
 */
export function ministerioDoEncontroNovo(
  pedido: FastifyRequest,
  informado: string | null | undefined,
): string | null {
  if (informado !== undefined) return informado
  if (podeEmTodos(pedido, 'evento', 'criar')) return null
  const meus = pedido.comunidade!.ministeriosQueLidera
  if (meus.length === 1) return meus[0]!
  throw new ErroHttp('escolha_o_ministerio', 400, 'Escolha o ministério do encontro.')
}

function conflito(atual: unknown): ErroHttp & { atual?: unknown } {
  const e = new ErroHttp(
    'conflito',
    409,
    'Outra pessoa alterou isto enquanto você editava. Confira a versão atual antes de salvar de novo.',
  ) as ErroHttp & { atual?: unknown }
  e.atual = atual
  return e
}

async function tx<T>(
  api: pg.Pool,
  pedido: FastifyRequest,
  trabalho: (c: pg.PoolClient) => Promise<T>,
) {
  return naComunidade(api, pedido, async (c) => {
    try {
      return await trabalho(c)
    } catch (e) {
      if (e instanceof ErroHttp) throw e
      traduzirErroDoBanco(e)
    }
  })
}

/** Mexer no conteúdo de uma ocorrência a separa da série ("esta ocorrência"). */
async function marcarEditado(c: pg.PoolClient, comunidadeId: string, eventoId: string) {
  await c.query(
    'update uj.eventos set editado_individualmente = true where id = $1 and comunidade_id = $2 and serie_id is not null',
    [eventoId, comunidadeId],
  )
}

/** Ministério citado no corpo: de outra comunidade ou inexistente dá 404, como um id no caminho. */
export async function exigirMinisterioDaComunidade(
  c: pg.PoolClient,
  comunidadeId: string,
  ministerioId: string | null,
) {
  if (ministerioId === null) return
  const { rowCount } = await c.query(
    'select 1 from uj.ministerios where id = $1 and comunidade_id = $2',
    [ministerioId, comunidadeId],
  )
  if (!rowCount) throw NAO_ENCONTRADO()
}

/**
 * A4: o ministério do encontro, quando está arquivado (`{ nome }`); senão `null`. Usado por
 * duplicar e copiar: a cópia de encontro de ministério arquivado nasce no Geral.
 */
export async function ministerioArquivadoDoEncontro(
  c: pg.PoolClient,
  comunidadeId: string,
  eventoId: string,
): Promise<{ nome: string } | null> {
  const { rows } = await c.query<{ nome: string }>(
    `select m.nome from uj.eventos e join uj.ministerios m on m.id = e.ministerio_id
      where e.id = $1 and e.comunidade_id = $2 and m.arquivado_em is not null`,
    [eventoId, comunidadeId],
  )
  return rows[0] ? { nome: rows[0].nome } : null
}

/**
 * A pessoa pode mexer na repetição deste encontro ("Esta e as próximas", "Toda a repetição")?
 * A organização, em qualquer repetição; quem lidera um ministério, só na repetição do ministério
 * dele. Uma data passada avulsa para o ministério do líder continua presa a uma repetição Geral (ou
 * de outro ministério), que a RLS esconde dele: aí é falso, e o app só oferece "Só esta data".
 */
export async function podeGerenciarSerie(
  c: pg.PoolClient,
  pedido: FastifyRequest,
  serieId: string | null,
): Promise<boolean> {
  if (serieId === null || pedido.comunidade!.estado !== 'ativa') return false
  if (podeEmTodos(pedido, 'evento', 'editar')) return true
  const meus = pedido.comunidade!.ministeriosQueLidera
  if (meus.length === 0) return false
  const { rows } = await c.query<{ ministerio_id: string | null }>(
    'select ministerio_id from uj.series where id = $1 and comunidade_id = $2',
    [serieId, pedido.comunidade!.id],
  )
  const ministerio = rows[0]?.ministerio_id ?? null
  return ministerio !== null && meus.includes(ministerio)
}

async function exigirEvento(c: pg.PoolClient, comunidadeId: string, eventoId: string) {
  const { rows } = await c.query<{
    id: string
    status: StatusDoEvento
    inicio: Date
    versao: number
    fuso: string
  }>(
    'select id, status, inicio, versao, fuso from uj.eventos where id = $1 and comunidade_id = $2',
    [eventoId, comunidadeId],
  )
  if (!rows[0]) throw NAO_ENCONTRADO()
  return rows[0]
}

export function registrarRotasDeEventos(app: FastifyInstance, api: pg.Pool): void {
  const naCom = { preHandler: app.comComunidade }
  const base = '/api/v1/c/:comunidadeId'
  const ev = `${base}/eventos/:eventoId`

  // ================================================================ locais

  app.get(`${base}/locais`, naCom, async (pedido) => {
    exigir(pedido, 'evento', 'ler')
    return tx(api, pedido, async (c) => ({
      locais: (
        await c.query(
          `select id, nome, tipo, endereco, latitude, longitude, referencia, arquivado, versao
             from uj.locais where comunidade_id = $1 order by arquivado, nome`,
          [pedido.comunidade!.id],
        )
      ).rows,
    }))
  })

  const corpoLocal = z
    .object({
      nome: z.string().trim().min(2).max(120),
      tipo: z.enum(['interno', 'externo']),
      endereco: texto(300).nullish(),
      latitude: z.number().min(-90).max(90).nullish(),
      longitude: z.number().min(-180).max(180).nullish(),
      referencia: texto(300).nullish(),
    })
    .refine((l) => l.tipo === 'interno' || !!l.endereco, 'Informe o endereço do local externo.')
    .refine(
      (l) =>
        (l.latitude === null || l.latitude === undefined) ===
        (l.longitude === null || l.longitude === undefined),
      'Informe latitude e longitude juntas.',
    )

  app.post(`${base}/locais`, naCom, async (pedido) => {
    exigir(pedido, 'evento', 'criar')
    const l = validar(corpoLocal, pedido.body)
    return tx(api, pedido, async (c) => {
      const { rows } = await c.query(
        `insert into uj.locais (comunidade_id, nome, tipo, endereco, latitude, longitude, referencia)
         values ($1, $2, $3, $4, $5, $6, $7) returning id, versao`,
        [
          pedido.comunidade!.id,
          l.nome,
          l.tipo,
          l.endereco ?? null,
          l.latitude ?? null,
          l.longitude ?? null,
          l.referencia ?? null,
        ],
      )
      return rows[0]
    })
  })

  app.patch(`${base}/locais/:localId`, naCom, async (pedido) => {
    exigir(pedido, 'evento', 'editar')
    const localId = idDoCaminho(pedido, 'localId')
    const l = validar(
      z.object({
        nome: z.string().trim().min(2).max(120).optional(),
        endereco: texto(300).nullish(),
        referencia: texto(300).nullish(),
        arquivado: z.boolean().optional(),
      }),
      pedido.body,
    )
    return tx(api, pedido, async (c) => {
      const { rows } = await c.query(
        `update uj.locais set nome = coalesce($3, nome),
                endereco = case when $4::boolean then $5 else endereco end,
                referencia = case when $6::boolean then $7 else referencia end,
                arquivado = coalesce($8, arquivado)
          where id = $1 and comunidade_id = $2 returning id, versao`,
        [
          localId,
          pedido.comunidade!.id,
          l.nome ?? null,
          l.endereco !== undefined,
          l.endereco ?? null,
          l.referencia !== undefined,
          l.referencia ?? null,
          l.arquivado ?? null,
        ],
      )
      if (!rows[0]) throw NAO_ENCONTRADO()
      return rows[0]
    })
  })

  // ================================================================ modelos

  app.get(`${base}/modelos`, naCom, async (pedido) => {
    // B9 (D89): quem lidera algum ministério usa os modelos para montar o encontro dele.
    exigirEmAlgumMinisterio(pedido, 'modelo', 'ler')
    return tx(api, pedido, async (c) => ({
      embutidos: MODELOS_EMBUTIDOS,
      daComunidade: (
        await c.query(
          `select id, nome, categoria, descricao, etapas, checklist from uj.modelos
            where comunidade_id = $1 order by nome`,
          [pedido.comunidade!.id],
        )
      ).rows,
    }))
  })

  app.post(`${base}/modelos`, naCom, async (pedido) => {
    exigir(pedido, 'modelo', 'gerenciar')
    const m = validar(
      z.union([
        z.object({ aPartirDoEvento: uuid, nome: z.string().trim().min(2).max(80) }),
        z.object({
          nome: z.string().trim().min(2).max(80),
          categoria: z.string().trim().min(2).max(60),
          descricao: texto(2000).nullish(),
          etapas: z.array(etapaNova).max(50),
          checklist: z.array(itemDeChecklist).max(100).default([]),
        }),
      ]),
      pedido.body,
    )
    return tx(api, pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      let dados: {
        nome: string
        categoria: string
        descricao: string | null
        etapas: unknown
        checklist: unknown
      }
      if ('aPartirDoEvento' in m) {
        const evento = (
          await c.query<{ categoria: string; descricao: string | null }>(
            'select categoria, descricao from uj.eventos where id = $1 and comunidade_id = $2',
            [m.aPartirDoEvento, comunidadeId],
          )
        ).rows[0]
        if (!evento) throw NAO_ENCONTRADO()
        const etapas = (
          await c.query(
            `select titulo, duracao_min as "duracaoMin", descricao from uj.etapas
              where evento_id = $1 order by ordem`,
            [m.aPartirDoEvento],
          )
        ).rows
        const checklist = (
          await c.query(
            'select tipo, texto from uj.checklist_itens where evento_id = $1 order by tipo, ordem',
            [m.aPartirDoEvento],
          )
        ).rows
        dados = {
          nome: m.nome,
          categoria: evento.categoria,
          descricao: evento.descricao,
          etapas,
          checklist,
        }
      } else {
        dados = {
          nome: m.nome,
          categoria: m.categoria,
          descricao: m.descricao ?? null,
          etapas: m.etapas,
          checklist: m.checklist,
        }
      }
      const { rows } = await c.query(
        `insert into uj.modelos (comunidade_id, nome, categoria, descricao, etapas, checklist)
         values ($1, $2, $3, $4, $5, $6) returning id`,
        [
          comunidadeId,
          dados.nome,
          dados.categoria,
          dados.descricao,
          JSON.stringify(dados.etapas),
          JSON.stringify(dados.checklist),
        ],
      )
      return rows[0]
    })
  })

  app.delete(`${base}/modelos/:modeloId`, naCom, async (pedido) => {
    exigir(pedido, 'modelo', 'gerenciar')
    const modeloId = idDoCaminho(pedido, 'modeloId')
    return tx(api, pedido, async (c) => {
      const r = await c.query('delete from uj.modelos where id = $1 and comunidade_id = $2', [
        modeloId,
        pedido.comunidade!.id,
      ])
      if (!r.rowCount) throw NAO_ENCONTRADO()
      return { ok: true }
    })
  })

  // ================================================================ eventos

  app.get(`${base}/eventos`, naCom, async (pedido) => {
    exigir(pedido, 'evento', 'ler')
    const q = validar(
      z.object({
        de: dataHora.optional(),
        ate: dataHora.optional(),
        limite: z.coerce.number().int().min(1).max(500).default(200),
        // Filtro da Agenda (ADR 0010): um ministério ou "geral" (os encontros sem ministério).
        ministerio: z.union([uuid, z.literal('geral')]).optional(),
      }),
      pedido.query,
    )
    return tx(api, pedido, async (c) => {
      // Filtro com o ministério de outra comunidade: 404, como um id trocado no caminho (CLAUDE.md, 8).
      if (q.ministerio && q.ministerio !== 'geral') {
        await exigirMinisterioDaComunidade(c, pedido.comunidade!.id, q.ministerio)
      }
      return {
        eventos: (
          await c.query(
            `select e.id, e.titulo, e.categoria, e.inicio, e.duracao_min as "duracaoMin", e.fuso,
                  e.status, e.visibilidade, e.serie_id as "serieId", e.versao,
                  l.nome as "localNome", l.tipo as "localTipo",
                  (select count(*)::int from uj.etapas t where t.evento_id = e.id) as "quantidadeDeEtapas",
                  -- Como está a escala (D126): a Agenda da liderança mostra "8 de 9 confirmaram" ou
                  -- "Falta montar a escala" sem abrir cada encontro. Só contagens, nunca nomes.
                  (select count(*)::int from uj.atribuicoes a
                    where a.evento_id = e.id and a.estado <> 'recusada') as convocados,
                  (select count(*)::int from uj.atribuicoes a
                    where a.evento_id = e.id and a.estado = 'confirmada') as confirmados,
                  ${MINISTERIO_DO_ENCONTRO} as ministerio
             from uj.eventos e left join uj.locais l on l.id = e.local_id
             left join uj.ministerios mi on mi.id = e.ministerio_id
            where e.comunidade_id = $1
              and ($2::timestamptz is null or e.inicio >= $2)
              and ($3::timestamptz is null or e.inicio < $3)
              and ($5::text is null
                   or ($5 = 'geral' and e.ministerio_id is null)
                   or e.ministerio_id::text = $5)
            order by e.inicio limit $4`,
            [pedido.comunidade!.id, q.de ?? null, q.ate ?? null, q.limite, q.ministerio ?? null],
          )
        ).rows,
      }
    })
  })

  // ---------------------------------------------------------------- limpar os próximos encontros (D77)

  /** Os números da tela de confirmação (a função do banco confere o papel de novo). */
  async function resumoDosProximos(c: pg.PoolClient) {
    const { rows } = await c.query<{
      rascunhos: number
      publicados: number
      adiados: number
      cancelados: number
      encerrados: number
      pessoas_a_avisar: number
      repeticoes_ativas: number
    }>('select * from uj.resumo_dos_proximos_encontros()')
    const r = rows[0]
    if (!r) throw NAO_ENCONTRADO()
    return {
      total: r.rascunhos + r.publicados + r.adiados + r.cancelados + r.encerrados,
      rascunhos: r.rascunhos,
      publicados: r.publicados,
      adiados: r.adiados,
      cancelados: r.cancelados,
      encerrados: r.encerrados,
      // Quem receberia o aviso se os encontros publicados fossem cancelados (sem contar a própria pessoa).
      pessoasAAvisar: r.pessoas_a_avisar,
      repeticoesAtivas: r.repeticoes_ativas,
    }
  }

  app.get(`${base}/eventos/limpar-proximos`, naCom, async (pedido) => {
    exigir(pedido, 'evento', 'limpar_proximos')
    return tx(api, pedido, resumoDosProximos)
  })

  /**
   * Limpa de uma vez TODOS os encontros que ainda não começaram (rascunhos, publicados,
   * adiados e cancelados), útil para tirar dados de teste. Dois modos:
   * - `apagar`: apaga tudo e não avisa ninguém (o aviso nasce da MUDANÇA de status, no
   *   banco; apagar não muda status). É irreversível: some até o que as pessoas já viam;
   * - `cancelar_e_avisar`: rascunhos são apagados; publicados e adiados viram cancelados
   *   (quem participa é avisado pelo gatilho de sempre) e ficam na agenda como cancelados.
   * Reusa as regras que já existem (apagar rascunho, cancelar com motivo). `totalEsperado`
   * é o número que a pessoa viu: se a agenda mudou no meio do caminho, 409 e a tela
   * mostra os números novos. Sem nada a limpar, responde 200 com zeros (repetir é seguro).
   * A auditoria leva só o modo e as contagens, nunca títulos.
   */
  app.post(`${base}/eventos/limpar-proximos`, naCom, async (pedido) => {
    exigir(pedido, 'evento', 'limpar_proximos')
    const corpo = validar(
      z.object({
        modo: z.enum(['apagar', 'cancelar_e_avisar'], { error: 'Escolha o que fazer.' }),
        confirmo: z.literal(true, { error: 'Confirme a limpeza.' }),
        totalEsperado: z.number().int().min(0).max(100000),
        motivo: texto(500).optional(),
      }),
      pedido.body,
    )
    return tx(api, pedido, async (c) => {
      const antes = await resumoDosProximos(c)
      if (antes.total === 0) {
        return { ok: true, modo: corpo.modo, apagados: 0, cancelados: 0, pessoasAvisadas: 0 }
      }
      if (antes.total !== corpo.totalEsperado) {
        throw new ErroHttp(
          'agenda_mudou',
          409,
          'A agenda mudou enquanto você decidia. Confira os números de novo.',
        )
      }
      const comunidadeId = pedido.comunidade!.id
      let apagados: number
      let cancelados = 0
      if (corpo.modo === 'apagar') {
        apagados =
          (
            await c.query('delete from uj.eventos where comunidade_id = $1 and inicio > now()', [
              comunidadeId,
            ])
          ).rowCount ?? 0
      } else {
        apagados =
          (
            await c.query(
              "delete from uj.eventos where comunidade_id = $1 and inicio > now() and status = 'rascunho'",
              [comunidadeId],
            )
          ).rowCount ?? 0
        cancelados =
          (
            await c.query(
              `update uj.eventos set status = 'cancelado', motivo_status = $2
                where comunidade_id = $1 and inicio > now() and status in ('publicado', 'adiado')`,
              [comunidadeId, corpo.motivo?.trim() || 'Agenda reorganizada pela liderança.'],
            )
          ).rowCount ?? 0
      }
      const pessoasAvisadas = corpo.modo === 'cancelar_e_avisar' ? antes.pessoasAAvisar : 0
      await auditar(
        c,
        pedido,
        'evento.proximos_limpos',
        { tipo: 'comunidade', id: comunidadeId },
        { modo: corpo.modo, apagados, cancelados, pessoasAvisadas },
      )
      return { ok: true, modo: corpo.modo, apagados, cancelados, pessoasAvisadas }
    })
  })

  interface EtapasEChecklist {
    etapas: { titulo: string; duracaoMin: number; descricao?: string | null }[]
    checklist: { tipo: string; texto: string }[]
  }

  /** As etapas e o checklist do modelo (embutido ou da comunidade); sem modelo, nada. */
  async function lerModelo(
    c: pg.PoolClient,
    comunidadeId: string,
    modelo: string | undefined,
  ): Promise<EtapasEChecklist> {
    if (!modelo) return { etapas: [], checklist: [] }
    const embutido = MODELOS_EMBUTIDOS.find((m) => m.chave === modelo)
    if (embutido) return { etapas: [...embutido.etapas], checklist: [...embutido.checklist] }
    const m = (
      await c.query<EtapasEChecklist>(
        'select etapas, checklist from uj.modelos where id = $1 and comunidade_id = $2',
        [modelo, comunidadeId],
      )
    ).rows[0]
    if (!m) throw NAO_ENCONTRADO()
    return m
  }

  async function fusoDaComunidade(c: pg.PoolClient, comunidadeId: string): Promise<string> {
    return (
      await c.query<{ fuso: string }>('select fuso from uj.comunidades where id = $1', [
        comunidadeId,
      ])
    ).rows[0]!.fuso
  }

  interface DadosDoEncontro {
    titulo: string
    descricao?: string | null | undefined
    categoria: string
    inicio: string | Date
    localId?: string | null | undefined
    capacidade?: number | null | undefined
    inscricaoAte?: string | null | undefined
    listaDeEspera?: boolean | undefined
    informacoesUteis?: string | null | undefined
    visibilidade?: 'interna' | 'publica' | undefined
    soMinisterio?: boolean | undefined
    comInscricao?: boolean | undefined
    ministerioId: string | null
  }

  /** Grava um encontro com as etapas e o checklist do modelo. */
  async function inserirEncontro(
    c: pg.PoolClient,
    comunidadeId: string,
    fuso: string,
    dados: DadosDoEncontro,
    duracao: number,
    modelo: EtapasEChecklist,
    status: 'rascunho' | 'publicado',
  ) {
    const e = semVagasSeNaoHaInscricao(dados)
    const { rows } = await c.query<{ id: string; versao: number }>(
      `insert into uj.eventos (comunidade_id, titulo, descricao, categoria, inicio, duracao_min, fuso,
         local_id, capacidade, inscricao_ate, lista_de_espera, informacoes_uteis, visibilidade, status,
         ministerio_id, so_ministerio, com_inscricao)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,coalesce($11,false),$12,coalesce($13,'interna'),$14,$15,$16,
         $17)
       returning id, versao`,
      [
        comunidadeId,
        e.titulo,
        e.descricao ?? null,
        e.categoria,
        e.inicio,
        duracao,
        fuso,
        e.localId ?? null,
        e.capacidade ?? null,
        e.inscricaoAte ?? null,
        e.listaDeEspera ?? null,
        e.informacoesUteis ?? null,
        e.visibilidade ?? null,
        status,
        e.ministerioId,
        e.soMinisterio ?? false,
        comInscricaoAoCriar(e),
      ],
    )
    const id = rows[0]!.id
    for (const [i, etapa] of modelo.etapas.entries()) {
      await c.query(
        `insert into uj.etapas (comunidade_id, evento_id, ordem, titulo, duracao_min, descricao)
         values ($1, $2, $3, $4, $5, $6)`,
        [comunidadeId, id, i, etapa.titulo, etapa.duracaoMin, etapa.descricao ?? null],
      )
    }
    for (const [i, item] of modelo.checklist.entries()) {
      await c.query(
        `insert into uj.checklist_itens (comunidade_id, evento_id, tipo, texto, ordem)
         values ($1, $2, $3, $4, $5)`,
        [comunidadeId, id, item.tipo, item.texto, i],
      )
    }
    return rows[0]!
  }

  const duracaoDoModelo = (duracaoMin: number | undefined, m: EtapasEChecklist) =>
    duracaoMin ?? (m.etapas.reduce((s, x) => s + x.duracaoMin, 0) || 60)

  app.post(`${base}/eventos`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'evento', 'criar')
    const e = validar(
      z.object({
        ...campoEvento,
        duracaoMin: campoEvento.duracaoMin.optional(),
        modelo: chaveDeModelo.optional(),
        ministerioId: uuid.nullish(),
      }),
      pedido.body,
    )
    const ministerioId = ministerioDoEncontroNovo(pedido, e.ministerioId)
    conferirSoMinisterio(e, ministerioId)
    return tx(api, pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      // S5: ministério de outra igreja dá 404 antes de qualquer 403, como um id no caminho.
      await exigirMinisterioDaComunidade(c, comunidadeId, ministerioId)
      exigirNoMinisterio(pedido, 'evento', 'criar', ministerioId)
      const modelo = await lerModelo(c, comunidadeId, e.modelo)
      const fuso = await fusoDaComunidade(c, comunidadeId)
      const criado = await inserirEncontro(
        c,
        comunidadeId,
        fuso,
        { ...e, ministerioId },
        duracaoDoModelo(e.duracaoMin, modelo),
        modelo,
        'rascunho',
      )
      await auditar(c, pedido, 'evento.criado', { tipo: 'evento', id: criado.id })
      return criado
    })
  })

  /**
   * Vários dias de uma vez (D78): um encontro por dia escolhido no calendário, todos com os mesmos
   * dados e cada um na própria data e hora. Tudo ou nada: se qualquer dia falhar, nenhum nasce
   * (uma transação). Sem `titulo`, cada encontro leva o nome do próprio dia ("Sexta", "Sábado").
   * Com `publicar`, os encontros já nascem publicados (a mesma permissão de publicar). A
   * repetição (série) é outra rota e segue como era.
   */
  app.post(`${base}/eventos/em-lote`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'evento', 'criar')
    const corpo = validar(
      z.object({
        titulo: z.string().trim().min(2, 'Dê um título ao evento.').max(120).nullish(),
        descricao: campoEvento.descricao,
        categoria: campoEvento.categoria,
        duracaoMin: campoEvento.duracaoMin.optional(),
        localId: campoEvento.localId,
        capacidade: campoEvento.capacidade,
        informacoesUteis: campoEvento.informacoesUteis,
        visibilidade: campoEvento.visibilidade,
        soMinisterio: campoEvento.soMinisterio,
        comInscricao: campoEvento.comInscricao,
        modelo: chaveDeModelo.optional(),
        publicar: z.boolean().default(false),
        ministerioId: uuid.nullish(),
        dias: z
          .array(
            z.object({
              data: z.string().refine(dataValida, 'Data no formato AAAA-MM-DD.'),
              hora: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora no formato HH:MM.'),
            }),
          )
          .min(1, 'Escolha pelo menos um dia.')
          .max(MAXIMO_DE_ENCONTROS_EM_LOTE, `Escolha até ${MAXIMO_DE_ENCONTROS_EM_LOTE} dias.`)
          .refine((d) => new Set(d.map((x) => x.data)).size === d.length, 'Há um dia repetido.'),
      }),
      pedido.body,
    )
    const ministerioId = ministerioDoEncontroNovo(pedido, corpo.ministerioId)
    conferirSoMinisterio(corpo, ministerioId)
    return tx(api, pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      await exigirMinisterioDaComunidade(c, comunidadeId, ministerioId)
      exigirNoMinisterio(pedido, 'evento', 'criar', ministerioId)
      if (corpo.publicar) exigirNoMinisterio(pedido, 'evento', 'publicar', ministerioId)
      const modelo = await lerModelo(c, comunidadeId, corpo.modelo)
      const fuso = await fusoDaComunidade(c, comunidadeId)
      const duracao = duracaoDoModelo(corpo.duracaoMin, modelo)
      const status = corpo.publicar ? 'publicado' : 'rascunho'
      const eventos: { id: string; titulo: string; inicio: Date; status: string }[] = []
      // Na ordem das datas, para a resposta e a auditoria contarem a mesma história.
      for (const dia of [...corpo.dias].sort((a, b) => a.data.localeCompare(b.data))) {
        const inicio = instanteNoFuso(dia.data, dia.hora, fuso)
        const titulo = corpo.titulo ?? tituloPadraoDoEncontro(dia.data)
        const criado = await inserirEncontro(
          c,
          comunidadeId,
          fuso,
          { ...corpo, titulo, inicio, ministerioId },
          duracao,
          modelo,
          status,
        )
        await auditar(c, pedido, 'evento.criado', { tipo: 'evento', id: criado.id })
        if (corpo.publicar) {
          await auditar(
            c,
            pedido,
            'evento.publicado',
            { tipo: 'evento', id: criado.id },
            { de: 'rascunho' },
          )
        }
        eventos.push({ id: criado.id, titulo, inicio, status })
      }
      return { eventos }
    })
  })

  app.get(ev, naCom, async (pedido) => {
    exigir(pedido, 'evento', 'ler')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    return tx(api, pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      const evento = (
        await c.query(
          `select e.id, e.titulo, e.descricao, e.categoria, e.inicio, e.duracao_min as "duracaoMin", e.fuso,
                  e.status, e.motivo_status as "motivoStatus", e.visibilidade,
                  e.so_ministerio as "soMinisterio",
                  e.com_inscricao as "comInscricao", e.capacidade,
                  e.aviso_da_vez_min as "avisoDaVezMin",
                  e.inscricao_ate as "inscricaoAte", e.lista_de_espera as "listaDeEspera",
                  e.informacoes_uteis as "informacoesUteis", e.serie_id as "serieId", e.versao,
                  e.id_publico as "idPublico",
                  case when l.id is null then null else json_build_object('id', l.id, 'nome', l.nome,
                    'tipo', l.tipo, 'endereco', l.endereco, 'latitude', l.latitude, 'longitude', l.longitude,
                    'referencia', l.referencia) end as local,
                  ${MINISTERIO_DO_ENCONTRO} as ministerio, e.ministerio_id
             from uj.eventos e left join uj.locais l on l.id = e.local_id
             left join uj.ministerios mi on mi.id = e.ministerio_id
            where e.id = $1 and e.comunidade_id = $2`,
          [eventoId, comunidadeId],
        )
      ).rows[0] as
        { inicio: Date; ministerio_id: string | null; serieId: string | null } | undefined
      if (!evento) throw NAO_ENCONTRADO()
      const { ministerio_id: ministerioDoEncontro, ...dadosDoEncontro } = evento
      // Quem organiza este encontro (a organização ou o líder do ministério dele, ADR 0010):
      // o app usa para mostrar os botões, e as notas internas só vão para essas pessoas.
      const organizaEste =
        podeEmTodos(pedido, 'evento', 'editar') ||
        pedido.comunidade!.ministeriosQueLidera.includes(ministerioDoEncontro ?? '')
      const possoGerenciarSerie = await podeGerenciarSerie(c, pedido, evento.serieId)
      const nomes = new Map(
        (
          await c.query<{ vinculo_id: string; nome: string }>(
            'select vinculo_id, nome from uj.pessoas_da_comunidade()',
          )
        ).rows.map((p) => [p.vinculo_id, p.nome]),
      )
      const etapas = (
        await c.query<{ id: string; duracaoMin: number }>(
          `select id, ordem, titulo, descricao, duracao_min as "duracaoMin",
                  responsavel_de_fora as "responsavelDeFora", versao
             from uj.etapas where evento_id = $1 order by ordem`,
          [eventoId],
        )
      ).rows
      const horarios = calcularHorarios(new Date(evento.inicio), etapas)
      const atribuicoes = (
        await c.query<{ vinculoId: string }>(
          `select id, etapa_id as "etapaId", vinculo_id as "vinculoId", funcao, estado
             from uj.atribuicoes where evento_id = $1 order by criado_em`,
          [eventoId],
        )
      ).rows.map((a) => ({ ...a, nome: nomes.get(a.vinculoId) ?? 'Pessoa removida' }))
      const comNome = <T extends { responsavelVinculoId: string | null }>(l: T[]) =>
        l.map((x) => ({
          ...x,
          responsavelNome: x.responsavelVinculoId
            ? (nomes.get(x.responsavelVinculoId) ?? null)
            : null,
        }))
      const tarefas = comNome(
        (
          await c.query(
            `select id, titulo, descricao, responsavel_vinculo_id as "responsavelVinculoId", prazo,
                    concluida_em as "concluidaEm", versao
               from uj.tarefas where evento_id = $1 order by prazo nulls last, criado_em`,
            [eventoId],
          )
        ).rows,
      )
      const materiais = comNome(
        (
          await c.query(
            `select id, nome, quantidade, responsavel_vinculo_id as "responsavelVinculoId",
                    providenciado_em as "providenciadoEm", versao
               from uj.materiais where evento_id = $1 order by criado_em`,
            [eventoId],
          )
        ).rows,
      )
      const checklist = comNome(
        (
          await c.query(
            `select id, tipo, texto, ordem, responsavel_vinculo_id as "responsavelVinculoId",
                    marcado_em as "marcadoEm", versao
               from uj.checklist_itens where evento_id = $1 order by tipo, ordem`,
            [eventoId],
          )
        ).rows,
      )
      const anexos = (
        await c.query(
          'select id, tipo, titulo, url, criado_em as "criadoEm" from uj.anexos where evento_id = $1 order by criado_em',
          [eventoId],
        )
      ).rows
      const notas = organizaEste
        ? (
            await c.query(
              `select n.id, n.texto, n.criado_em as "criadoEm", n.autor_conta_id as "autorContaId"
                 from uj.notas_internas n where n.evento_id = $1 order by n.criado_em`,
              [eventoId],
            )
          ).rows
        : []
      return {
        ...dadosDoEncontro,
        possoOrganizar: organizaEste,
        possoGerenciarSerie,
        etapas: etapas.map((e, i) => ({
          ...e,
          inicioPrevisto: horarios[i]!.inicio,
          fimPrevisto: horarios[i]!.fim,
        })),
        atribuicoes,
        tarefas,
        materiais,
        checklist,
        anexos,
        notas,
      }
    })
  })

  app.patch(ev, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'evento', 'editar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const recebido = validar(
      z
        .object({
          versao: z.number().int().min(1),
          titulo: campoEvento.titulo.optional(),
          descricao: campoEvento.descricao,
          categoria: campoEvento.categoria.optional(),
          inicio: campoEvento.inicio.optional(),
          duracaoMin: campoEvento.duracaoMin.optional(),
          localId: campoEvento.localId,
          capacidade: campoEvento.capacidade,
          inscricaoAte: campoEvento.inscricaoAte,
          listaDeEspera: campoEvento.listaDeEspera,
          informacoesUteis: campoEvento.informacoesUteis,
          visibilidade: campoEvento.visibilidade,
          soMinisterio: campoEvento.soMinisterio,
          comInscricao: campoEvento.comInscricao,
          // Quantos minutos antes quem conduz a próxima etapa recebe o aviso da vez (D131).
          avisoDaVezMin: z.union([z.literal(1), z.literal(2), z.literal(5)]).optional(),
          // Trocar o ministério (ADR 0010): o líder só entre os que lidera; Geral (null), só a
          // organização. A RLS confere a linha antiga e a nova.
          ministerioId: uuid.nullable().optional(),
        })
        .strict(),
      pedido.body,
    )
    const m = semVagasSeNaoHaInscricao(recebido)
    return tx(api, pedido, async (c) => {
      // Primeiro o encontro do caminho (404 se não existe aqui ou a pessoa não o vê), depois a
      // permissão nele e no ministério de destino (403): o 403 nunca confirma um id de fora.
      await exigirNoEncontro(c, pedido, 'evento', 'editar', eventoId)
      const atual = await exigirEvento(c, pedido.comunidade!.id, eventoId)
      if (m.ministerioId !== undefined) {
        await exigirMinisterioDaComunidade(c, pedido.comunidade!.id, m.ministerioId)
        exigirNoMinisterio(pedido, 'evento', 'editar', m.ministerioId)
      }
      if (atual.versao !== m.versao) throw conflito({ versao: atual.versao })
      if (m.comInscricao === false) {
        // Desligar com gente inscrita esconderia a lista de quem já avisou que vem.
        const { rows: inscritos } = await c.query(
          "select 1 from uj.inscricoes where evento_id = $1 and estado <> 'cancelada' limit 1",
          [eventoId],
        )
        if (inscritos[0]) {
          throw new ErroHttp(
            'ha_inscritos',
            409,
            'Já tem gente inscrita neste encontro. Para tirar a inscrição, cancele antes as que existem.',
          )
        }
      }
      const enviado = (k: keyof typeof m) => (m[k] !== undefined ? 'true' : 'false')
      const { rows } = await c.query<{ id: string; versao: number; soMinisterio: boolean }>(
        `update uj.eventos set
            titulo = coalesce($3, titulo), categoria = coalesce($4, categoria),
            inicio = coalesce($5, inicio), duracao_min = coalesce($6, duracao_min),
            descricao = case when $7::boolean then $8 else descricao end,
            local_id = case when $9::boolean then $10::uuid else local_id end,
            capacidade = case when $11::boolean then $12::int else capacidade end,
            inscricao_ate = case when $13::boolean then $14::timestamptz else inscricao_ate end,
            lista_de_espera = coalesce($15, lista_de_espera),
            informacoes_uteis = case when $16::boolean then $17 else informacoes_uteis end,
            visibilidade = coalesce($18, visibilidade),
            so_ministerio = coalesce($22, so_ministerio),
            com_inscricao = coalesce($23, com_inscricao),
            aviso_da_vez_min = coalesce($24, aviso_da_vez_min),
            ministerio_id = case when $20::boolean then $21::uuid else ministerio_id end,
            editado_individualmente = editado_individualmente or serie_id is not null
          where id = $1 and comunidade_id = $2 and versao = $19
          returning id, versao, so_ministerio as "soMinisterio"`,
        [
          eventoId,
          pedido.comunidade!.id,
          m.titulo ?? null,
          m.categoria ?? null,
          m.inicio ?? null,
          m.duracaoMin ?? null,
          enviado('descricao'),
          m.descricao ?? null,
          enviado('localId'),
          m.localId ?? null,
          enviado('capacidade'),
          m.capacidade ?? null,
          enviado('inscricaoAte'),
          m.inscricaoAte ?? null,
          m.listaDeEspera ?? null,
          enviado('informacoesUteis'),
          m.informacoesUteis ?? null,
          m.visibilidade ?? null,
          m.versao,
          enviado('ministerioId'),
          m.ministerioId ?? null,
          m.soMinisterio ?? null,
          m.comInscricao ?? (m.visibilidade === 'publica' ? true : null),
          m.avisoDaVezMin ?? null,
        ],
      )
      if (!rows[0]) throw conflito({ versao: atual.versao })
      // Pediu "só o ministério" num encontro sem ministério ou público: a transação volta inteira.
      if (m.soMinisterio && !rows[0].soMinisterio) throw SO_MINISTERIO_IMPOSSIVEL()
      await auditar(
        c,
        pedido,
        'evento.editado',
        { tipo: 'evento', id: eventoId },
        {
          campos: Object.keys(recebido).filter((k) => k !== 'versao'),
        },
      )
      return rows[0]
    })
  })

  app.post(`${ev}/status`, naCom, async (pedido) => {
    const corpo = validar(
      z.object({
        status: z.enum(STATUS_DO_EVENTO),
        motivo: texto(500).nullish(),
        novoInicio: dataHora.nullish(),
      }),
      pedido.body,
    )
    const acao = corpo.status === 'publicado' ? 'publicar' : 'cancelar_ou_adiar'
    exigirEmAlgumMinisterio(pedido, 'evento', acao)
    const eventoId = idDoCaminho(pedido, 'eventoId')
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'evento', acao, eventoId)
      const atual = await exigirEvento(c, pedido.comunidade!.id, eventoId)
      if (!podeMudarStatus(atual.status, corpo.status)) {
        throw new ErroHttp(
          'transicao_invalida',
          409,
          `Um evento "${atual.status}" não pode passar para "${corpo.status}".`,
        )
      }
      if ((corpo.status === 'cancelado' || corpo.status === 'adiado') && !corpo.motivo) {
        throw new ErroHttp(
          'motivo_necessario',
          400,
          'Explique o motivo: ele vai para quem participa.',
        )
      }
      const { rows } = await c.query(
        `update uj.eventos set status = $3, motivo_status = $4, inicio = coalesce($5, inicio)
          where id = $1 and comunidade_id = $2 returning id, status, inicio, versao`,
        [
          eventoId,
          pedido.comunidade!.id,
          corpo.status,
          corpo.motivo ?? null,
          corpo.novoInicio ?? null,
        ],
      )
      // Aviso aos escalados e inscritos: F14 (notificações) lê esta auditoria.
      await auditar(
        c,
        pedido,
        `evento.${corpo.status}`,
        { tipo: 'evento', id: eventoId },
        {
          de: atual.status,
          ...(corpo.novoInicio ? { novoInicio: corpo.novoInicio } : {}),
        },
      )
      return rows[0]
    })
  })

  app.delete(ev, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'evento', 'excluir')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'evento', 'excluir', eventoId)
      const atual = await exigirEvento(c, pedido.comunidade!.id, eventoId)
      if (atual.status !== 'rascunho') {
        throw new ErroHttp(
          'so_rascunho',
          409,
          'Só rascunhos podem ser excluídos. Um evento publicado deve ser cancelado, para avisar quem participa.',
        )
      }
      await c.query('delete from uj.eventos where id = $1 and comunidade_id = $2', [
        eventoId,
        pedido.comunidade!.id,
      ])
      await auditar(c, pedido, 'evento.excluido', { tipo: 'evento', id: eventoId })
      return { ok: true }
    })
  })

  app.post(`${ev}/duplicar`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'evento', 'criar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const corpo = validar(z.object({ inicio: dataHora }), pedido.body)
    return tx(api, pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      // A cópia nasce no mesmo ministério do original: o líder só duplica os encontros dele.
      await exigirNoEncontro(c, pedido, 'evento', 'criar', eventoId)
      await exigirEvento(c, comunidadeId, eventoId)
      // A4: ministério arquivado não recebe encontro novo; a cópia nasce no Geral e a resposta
      // diz qual era, para o app avisar. Só a organização chega aqui com ele (o líder não lidera
      // ministério arquivado).
      const arquivado = await ministerioArquivadoDoEncontro(c, comunidadeId, eventoId)
      const { rows } = await c.query<{ id: string }>(
        `insert into uj.eventos (comunidade_id, titulo, descricao, categoria, inicio, duracao_min, fuso,
           local_id, capacidade, lista_de_espera, informacoes_uteis, visibilidade, so_ministerio,
           com_inscricao, ministerio_id)
         select comunidade_id, titulo, descricao, categoria, $3, duracao_min, fuso, local_id, capacidade,
                lista_de_espera, informacoes_uteis, visibilidade, so_ministerio, com_inscricao,
                case when $4::boolean then null else ministerio_id end
           from uj.eventos where id = $1 and comunidade_id = $2
         returning id`,
        [eventoId, comunidadeId, corpo.inicio, arquivado !== null],
      )
      const novo = rows[0]!.id
      await c.query(
        `insert into uj.etapas (comunidade_id, evento_id, ordem, titulo, descricao, duracao_min,
                                responsavel_de_fora)
         select comunidade_id, $2, ordem, titulo, descricao, duracao_min, responsavel_de_fora
           from uj.etapas where evento_id = $1`,
        [eventoId, novo],
      )
      await c.query(
        `insert into uj.checklist_itens (comunidade_id, evento_id, tipo, texto, ordem, responsavel_vinculo_id)
         select comunidade_id, $2, tipo, texto, ordem, responsavel_vinculo_id from uj.checklist_itens where evento_id = $1`,
        [eventoId, novo],
      )
      await c.query(
        `insert into uj.tarefas (comunidade_id, evento_id, titulo, descricao, responsavel_vinculo_id)
         select comunidade_id, $2, titulo, descricao, responsavel_vinculo_id from uj.tarefas where evento_id = $1`,
        [eventoId, novo],
      )
      await c.query(
        `insert into uj.materiais (comunidade_id, evento_id, nome, quantidade, responsavel_vinculo_id)
         select comunidade_id, $2, nome, quantidade, responsavel_vinculo_id from uj.materiais where evento_id = $1`,
        [eventoId, novo],
      )
      await auditar(
        c,
        pedido,
        'evento.duplicado',
        { tipo: 'evento', id: novo },
        { origem: eventoId },
      )
      return arquivado ? { id: novo, ministerioArquivado: arquivado } : { id: novo }
    })
  })

  // ================================================================ etapas

  app.post(`${ev}/etapas`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'etapa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const e = validar(etapaNova, pedido.body)
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'etapa', 'gerenciar', eventoId)
      await marcarEditado(c, pedido.comunidade!.id, eventoId)
      await exigirEvento(c, pedido.comunidade!.id, eventoId)
      const { rows } = await c.query(
        `insert into uj.etapas (comunidade_id, evento_id, ordem, titulo, duracao_min, descricao,
                                responsavel_de_fora)
         values ($1, $2, (select coalesce(max(ordem) + 1, 0) from uj.etapas where evento_id = $2), $3, $4, $5, $6)
         returning id, ordem, versao`,
        [
          pedido.comunidade!.id,
          eventoId,
          e.titulo,
          e.duracaoMin,
          e.descricao ?? null,
          e.responsavelDeFora ?? null,
        ],
      )
      return rows[0]
    })
  })

  /**
   * "Usar um modelo" (D81): o roteiro nasce vazio e a pessoa escolhe partir de um modelo do app ou
   * da comunidade. Só vale com o roteiro vazio (dois toques não dobram as etapas: o segundo é 409).
   * O checklist do modelo só entra se o encontro ainda não tem o dele. A duração do encontro não muda.
   */
  app.post(`${ev}/etapas/modelo`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'etapa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const { modelo: chave } = validar(z.object({ modelo: chaveDeModelo }), pedido.body)
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'etapa', 'gerenciar', eventoId)
      const comunidadeId = pedido.comunidade!.id
      await exigirEvento(c, comunidadeId, eventoId)
      const modelo = await lerModelo(c, comunidadeId, chave)
      const existentes = (
        await c.query<{ n: number }>(
          'select count(*)::int as n from uj.etapas where evento_id = $1 and comunidade_id = $2',
          [eventoId, comunidadeId],
        )
      ).rows[0]!.n
      if (existentes > 0) {
        throw new ErroHttp('roteiro_ja_montado', 409, 'Este encontro já tem etapas no roteiro.')
      }
      await marcarEditado(c, comunidadeId, eventoId)
      for (const [i, etapa] of modelo.etapas.entries()) {
        await c.query(
          `insert into uj.etapas (comunidade_id, evento_id, ordem, titulo, duracao_min, descricao)
           values ($1, $2, $3, $4, $5, $6)`,
          [comunidadeId, eventoId, i, etapa.titulo, etapa.duracaoMin, etapa.descricao ?? null],
        )
      }
      const temChecklist =
        (
          await c.query(
            'select 1 from uj.checklist_itens where evento_id = $1 and comunidade_id = $2 limit 1',
            [eventoId, comunidadeId],
          )
        ).rowCount ?? 0
      if (!temChecklist) {
        for (const [i, item] of modelo.checklist.entries()) {
          await c.query(
            `insert into uj.checklist_itens (comunidade_id, evento_id, tipo, texto, ordem)
             values ($1, $2, $3, $4, $5)`,
            [comunidadeId, eventoId, item.tipo, item.texto, i],
          )
        }
      }
      return { etapas: modelo.etapas.length }
    })
  })

  app.patch(`${ev}/etapas/:etapaId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'etapa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const etapaId = idDoCaminho(pedido, 'etapaId')
    const e = validar(
      z.object({
        versao: z.number().int().min(1).optional(),
        titulo: etapaNova.shape.titulo.optional(),
        duracaoMin: etapaNova.shape.duracaoMin.optional(),
        descricao: etapaNova.shape.descricao,
        responsavelDeFora: etapaNova.shape.responsavelDeFora,
      }),
      pedido.body,
    )
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'etapa', 'gerenciar', eventoId)
      await marcarEditado(c, pedido.comunidade!.id, eventoId)
      const { rows } = await c.query(
        `update uj.etapas set titulo = coalesce($4, titulo), duracao_min = coalesce($5, duracao_min),
                descricao = case when $6::boolean then $7 else descricao end,
                responsavel_de_fora = case when $9::boolean then $10 else responsavel_de_fora end
          where id = $1 and evento_id = $2 and comunidade_id = $3 and ($8::int is null or versao = $8)
          returning id, versao`,
        [
          etapaId,
          eventoId,
          pedido.comunidade!.id,
          e.titulo ?? null,
          e.duracaoMin ?? null,
          e.descricao !== undefined,
          e.descricao ?? null,
          e.versao ?? null,
          e.responsavelDeFora !== undefined,
          e.responsavelDeFora ?? null,
        ],
      )
      if (!rows[0]) {
        const existe = await c.query(
          'select versao from uj.etapas where id = $1 and evento_id = $2',
          [etapaId, eventoId],
        )
        if (existe.rows[0]) throw conflito(existe.rows[0])
        throw NAO_ENCONTRADO()
      }
      return rows[0]
    })
  })

  app.delete(`${ev}/etapas/:etapaId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'etapa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const etapaId = idDoCaminho(pedido, 'etapaId')
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'etapa', 'gerenciar', eventoId)
      await marcarEditado(c, pedido.comunidade!.id, eventoId)
      const r = await c.query(
        'delete from uj.etapas where id = $1 and evento_id = $2 and comunidade_id = $3 returning ordem',
        [etapaId, eventoId, pedido.comunidade!.id],
      )
      if (!r.rowCount) throw NAO_ENCONTRADO()
      // Fecha o buraco na ordem.
      await c.query('update uj.etapas set ordem = ordem - 1 where evento_id = $1 and ordem > $2', [
        eventoId,
        r.rows[0].ordem,
      ])
      return { ok: true }
    })
  })

  /**
   * "Apagar o roteiro inteiro" (D115): todas as etapas de uma vez. Quem foi convocado para uma
   * etapa continua convocado, agora na equipe do encontro (apagar a etapa levaria a convocação
   * junto e a pessoa nem saberia); a mesma função em duas etapas vira uma só, a mais adiantada.
   * Quem conduzia uma ETAPA vira "integrante": "responsável" sem etapa é quem conduz o encontro.
   * As músicas perdem a etapa pela chave estrangeira. Roteiro já vazio: nada a fazer, 200.
   */
  app.delete(`${ev}/etapas`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'etapa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    return tx(api, pedido, async (c) => {
      const comunidadeId = pedido.comunidade!.id
      await exigirNoEncontro(c, pedido, 'etapa', 'gerenciar', eventoId)
      await marcarEditado(c, comunidadeId, eventoId)
      await exigirEvento(c, comunidadeId, eventoId)
      const funcaoNova = `case when etapa_id is not null and funcao = 'responsável'
                               then 'integrante' else funcao end`
      await c.query(
        `delete from uj.atribuicoes where id in (
           select id from (
             select id, row_number() over (
                      partition by vinculo_id, ${funcaoNova}
                      order by case estado when 'confirmada' then 0 when 'substituicao_pedida' then 1
                                           when 'pendente' then 2 else 3 end, criado_em, id) as n
               from uj.atribuicoes where evento_id = $1 and comunidade_id = $2) repetidas
            where n > 1)`,
        [eventoId, comunidadeId],
      )
      await c.query(
        `update uj.atribuicoes set funcao = ${funcaoNova}, etapa_id = null
          where evento_id = $1 and comunidade_id = $2 and etapa_id is not null`,
        [eventoId, comunidadeId],
      )
      const r = await c.query('delete from uj.etapas where evento_id = $1 and comunidade_id = $2', [
        eventoId,
        comunidadeId,
      ])
      return { apagadas: r.rowCount ?? 0 }
    })
  })

  /** Reordenar: a lista nova precisa ter exatamente as etapas atuais. */
  app.put(`${ev}/etapas/ordem`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'etapa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const { ids } = validar(z.object({ ids: z.array(uuid).min(1).max(100) }), pedido.body)
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'etapa', 'gerenciar', eventoId)
      await marcarEditado(c, pedido.comunidade!.id, eventoId)
      await exigirEvento(c, pedido.comunidade!.id, eventoId)
      const atuais = (
        await c.query<{ id: string }>('select id from uj.etapas where evento_id = $1 for update', [
          eventoId,
        ])
      ).rows.map((r) => r.id)
      if (
        atuais.length !== ids.length ||
        new Set(ids).size !== ids.length ||
        !ids.every((i) => atuais.includes(i))
      ) {
        throw conflito({ etapas: atuais })
      }
      for (const [ordem, id] of ids.entries()) {
        await c.query('update uj.etapas set ordem = $3 where id = $1 and evento_id = $2', [
          id,
          eventoId,
          ordem,
        ])
      }
      return { ok: true }
    })
  })

  // ================================================================ atribuições (responsáveis e integrantes)

  app.post(`${ev}/atribuicoes`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'escala', 'atribuir')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const a = validar(
      z.object({
        vinculoId: uuid,
        etapaId: uuid.nullish(),
        funcao: z.string().trim().min(2).max(60).default('integrante'),
      }),
      pedido.body,
    )
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'escala', 'atribuir', eventoId)
      await exigirEvento(c, pedido.comunidade!.id, eventoId)
      const { rows } = await c.query(
        `insert into uj.atribuicoes (comunidade_id, evento_id, etapa_id, vinculo_id, funcao)
         values ($1, $2, $3, $4, $5) returning id, estado`,
        [pedido.comunidade!.id, eventoId, a.etapaId ?? null, a.vinculoId, a.funcao],
      )
      return rows[0]
    })
  })

  app.delete(`${ev}/atribuicoes/:atribuicaoId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'escala', 'atribuir')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const atribuicaoId = idDoCaminho(pedido, 'atribuicaoId')
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'escala', 'atribuir', eventoId)
      const r = await c.query(
        'delete from uj.atribuicoes where id = $1 and evento_id = $2 and comunidade_id = $3',
        [atribuicaoId, eventoId, pedido.comunidade!.id],
      )
      if (!r.rowCount) throw NAO_ENCONTRADO()
      return { ok: true }
    })
  })

  // ================================================================ tarefas, materiais, checklist

  app.post(`${ev}/tarefas`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'tarefa', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const t = validar(
      z.object({
        titulo: z.string().trim().min(2).max(200),
        descricao: texto(2000).nullish(),
        responsavelVinculoId: uuid.nullish(),
        prazo: dataHora.nullish(),
      }),
      pedido.body,
    )
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'tarefa', 'gerenciar', eventoId)
      await exigirEvento(c, pedido.comunidade!.id, eventoId)
      const { rows } = await c.query(
        `insert into uj.tarefas (comunidade_id, evento_id, titulo, descricao, responsavel_vinculo_id, prazo)
         values ($1, $2, $3, $4, $5, $6) returning id, versao`,
        [
          pedido.comunidade!.id,
          eventoId,
          t.titulo,
          t.descricao ?? null,
          t.responsavelVinculoId ?? null,
          t.prazo ?? null,
        ],
      )
      return rows[0]
    })
  })

  app.patch(`${ev}/tarefas/:tarefaId`, naCom, async (pedido) => {
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const tarefaId = idDoCaminho(pedido, 'tarefaId')
    const t = validar(
      z.object({
        titulo: z.string().trim().min(2).max(200).optional(),
        descricao: texto(2000).nullish(),
        responsavelVinculoId: uuid.nullish(),
        prazo: dataHora.nullish(),
        concluida: z.boolean().optional(),
      }),
      pedido.body,
    )
    const soConcluir = Object.keys(t).every((k) => k === 'concluida')
    // Concluir a própria tarefa é ação de membro; o banco confere que é dele.
    if (soConcluir) exigir(pedido, 'tarefa', 'concluir', { proprio: true })
    else exigirEmAlgumMinisterio(pedido, 'tarefa', 'gerenciar')
    return tx(api, pedido, async (c) => {
      if (!soConcluir) await exigirNoEncontro(c, pedido, 'tarefa', 'gerenciar', eventoId)
      const { rows } = await c.query(
        `update uj.tarefas set
            titulo = coalesce($4, titulo),
            descricao = case when $5::boolean then $6 else descricao end,
            responsavel_vinculo_id = case when $7::boolean then $8::uuid else responsavel_vinculo_id end,
            prazo = case when $9::boolean then $10::timestamptz else prazo end,
            concluida_em = case when $11::boolean is null then concluida_em
                                when $11 then coalesce(concluida_em, now()) else null end
          where id = $1 and evento_id = $2 and comunidade_id = $3 returning id, concluida_em as "concluidaEm", versao`,
        [
          tarefaId,
          eventoId,
          pedido.comunidade!.id,
          t.titulo ?? null,
          t.descricao !== undefined,
          t.descricao ?? null,
          t.responsavelVinculoId !== undefined,
          t.responsavelVinculoId ?? null,
          t.prazo !== undefined,
          t.prazo ?? null,
          t.concluida ?? null,
        ],
      )
      if (!rows[0]) throw NAO_ENCONTRADO()
      return rows[0]
    })
  })

  app.delete(`${ev}/tarefas/:tarefaId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'tarefa', 'gerenciar')
    return apagarFilho(api, pedido, 'tarefas', 'tarefaId', 'tarefa')
  })

  app.post(`${ev}/materiais`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'material', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const m = validar(
      z.object({
        nome: z.string().trim().min(1).max(200),
        quantidade: texto(60).nullish(),
        responsavelVinculoId: uuid.nullish(),
      }),
      pedido.body,
    )
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'material', 'gerenciar', eventoId)
      await exigirEvento(c, pedido.comunidade!.id, eventoId)
      const { rows } = await c.query(
        `insert into uj.materiais (comunidade_id, evento_id, nome, quantidade, responsavel_vinculo_id)
         values ($1, $2, $3, $4, $5) returning id, versao`,
        [
          pedido.comunidade!.id,
          eventoId,
          m.nome,
          m.quantidade ?? null,
          m.responsavelVinculoId ?? null,
        ],
      )
      return rows[0]
    })
  })

  app.patch(`${ev}/materiais/:materialId`, naCom, async (pedido) => {
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const materialId = idDoCaminho(pedido, 'materialId')
    const m = validar(
      z.object({
        nome: z.string().trim().min(1).max(200).optional(),
        quantidade: texto(60).nullish(),
        responsavelVinculoId: uuid.nullish(),
        providenciado: z.boolean().optional(),
      }),
      pedido.body,
    )
    const soMarcar = Object.keys(m).every((k) => k === 'providenciado')
    if (soMarcar) exigir(pedido, 'material', 'ler')
    else exigirEmAlgumMinisterio(pedido, 'material', 'gerenciar')
    return tx(api, pedido, async (c) => {
      if (!soMarcar) await exigirNoEncontro(c, pedido, 'material', 'gerenciar', eventoId)
      const { rows } = await c.query(
        `update uj.materiais set nome = coalesce($4, nome),
            quantidade = case when $5::boolean then $6 else quantidade end,
            responsavel_vinculo_id = case when $7::boolean then $8::uuid else responsavel_vinculo_id end,
            providenciado_em = case when $9::boolean is null then providenciado_em
                                    when $9 then coalesce(providenciado_em, now()) else null end
          where id = $1 and evento_id = $2 and comunidade_id = $3 returning id, versao`,
        [
          materialId,
          eventoId,
          pedido.comunidade!.id,
          m.nome ?? null,
          m.quantidade !== undefined,
          m.quantidade ?? null,
          m.responsavelVinculoId !== undefined,
          m.responsavelVinculoId ?? null,
          m.providenciado ?? null,
        ],
      )
      if (!rows[0]) throw NAO_ENCONTRADO()
      return rows[0]
    })
  })

  app.delete(`${ev}/materiais/:materialId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'material', 'gerenciar')
    return apagarFilho(api, pedido, 'materiais', 'materialId', 'material')
  })

  app.post(`${ev}/checklist`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'checklist', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const i = validar(itemDeChecklist.extend({ responsavelVinculoId: uuid.nullish() }), pedido.body)
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'checklist', 'gerenciar', eventoId)
      await exigirEvento(c, pedido.comunidade!.id, eventoId)
      const { rows } = await c.query(
        `insert into uj.checklist_itens (comunidade_id, evento_id, tipo, texto, ordem, responsavel_vinculo_id)
         values ($1, $2, $3, $4,
                 (select coalesce(max(ordem) + 1, 0) from uj.checklist_itens where evento_id = $2 and tipo = $3), $5)
         returning id, versao`,
        [pedido.comunidade!.id, eventoId, i.tipo, i.texto, i.responsavelVinculoId ?? null],
      )
      return rows[0]
    })
  })

  app.patch(`${ev}/checklist/:itemId`, naCom, async (pedido) => {
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const itemId = idDoCaminho(pedido, 'itemId')
    const i = validar(
      z.object({
        texto: z.string().trim().min(1).max(300).optional(),
        marcado: z.boolean().optional(),
      }),
      pedido.body,
    )
    const soMarcar = Object.keys(i).every((k) => k === 'marcado')
    if (soMarcar) exigir(pedido, 'checklist', 'marcar', { proprio: true })
    else exigirEmAlgumMinisterio(pedido, 'checklist', 'gerenciar')
    return tx(api, pedido, async (c) => {
      if (!soMarcar) await exigirNoEncontro(c, pedido, 'checklist', 'gerenciar', eventoId)
      const { rows } = await c.query(
        `update uj.checklist_itens set texto = coalesce($4, texto),
            marcado_em = case when $5::boolean is null then marcado_em
                              when $5 then coalesce(marcado_em, now()) else null end
          where id = $1 and evento_id = $2 and comunidade_id = $3 returning id, marcado_em as "marcadoEm", versao`,
        [itemId, eventoId, pedido.comunidade!.id, i.texto ?? null, i.marcado ?? null],
      )
      if (!rows[0]) throw NAO_ENCONTRADO()
      return rows[0]
    })
  })

  app.delete(`${ev}/checklist/:itemId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'checklist', 'gerenciar')
    return apagarFilho(api, pedido, 'checklist_itens', 'itemId', 'checklist')
  })

  // ================================================================ notas e anexos

  app.post(`${ev}/notas`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'nota_interna', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const n = validar(z.object({ texto: z.string().trim().min(1).max(5000) }), pedido.body)
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'nota_interna', 'gerenciar', eventoId)
      await exigirEvento(c, pedido.comunidade!.id, eventoId)
      const { rows } = await c.query(
        'insert into uj.notas_internas (comunidade_id, evento_id, texto) values ($1, $2, $3) returning id',
        [pedido.comunidade!.id, eventoId, n.texto],
      )
      return rows[0]
    })
  })

  app.delete(`${ev}/notas/:notaId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'nota_interna', 'gerenciar')
    return apagarFilho(api, pedido, 'notas_internas', 'notaId', 'nota_interna')
  })

  app.post(`${ev}/anexos`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'anexo', 'gerenciar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const a = validar(
      z.object({
        titulo: z.string().trim().min(1).max(120),
        url: z
          .url({ protocol: /^https$/, message: 'Use um link que comece com https://.' })
          .max(2000),
      }),
      pedido.body,
    )
    return tx(api, pedido, async (c) => {
      await exigirNoEncontro(c, pedido, 'anexo', 'gerenciar', eventoId)
      await exigirEvento(c, pedido.comunidade!.id, eventoId)
      const { rows } = await c.query(
        `insert into uj.anexos (comunidade_id, evento_id, tipo, titulo, url)
         values ($1, $2, 'link', $3, $4) returning id`,
        [pedido.comunidade!.id, eventoId, a.titulo, a.url],
      )
      return rows[0]
    })
  })

  app.delete(`${ev}/anexos/:anexoId`, naCom, async (pedido) => {
    exigirEmAlgumMinisterio(pedido, 'anexo', 'gerenciar')
    return apagarFilho(api, pedido, 'anexos', 'anexoId', 'anexo')
  })
}

const TABELAS_FILHAS = new Set([
  'tarefas',
  'materiais',
  'checklist_itens',
  'notas_internas',
  'anexos',
])

async function apagarFilho(
  api: pg.Pool,
  pedido: FastifyRequest,
  tabela: string,
  parametro: string,
  recurso: 'tarefa' | 'material' | 'checklist' | 'nota_interna' | 'anexo',
) {
  if (!TABELAS_FILHAS.has(tabela)) throw new Error('tabela não permitida')
  const eventoId = idDoCaminho(pedido, 'eventoId')
  const id = idDoCaminho(pedido, parametro)
  return tx(api, pedido, async (c) => {
    await exigirNoEncontro(c, pedido, recurso, 'gerenciar', eventoId)
    const r = await c.query(
      `delete from uj.${tabela} where id = $1 and evento_id = $2 and comunidade_id = $3`,
      [id, eventoId, pedido.comunidade!.id],
    )
    if (!r.rowCount) throw NAO_ENCONTRADO()
    return { ok: true }
  })
}
