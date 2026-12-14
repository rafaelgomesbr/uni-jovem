import type { FastifyInstance, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import { TIPOS_DE_NOTIFICACAO, VERSICULO_PADRAO, type Idioma } from '@uj/dominio'
import { emTransacao } from '../banco/contexto.ts'
import { idiomaDoPedido } from '../idiomas/traducao.ts'
import { assuntoDoInteresseNoIdioma } from '../notificacoes/textosDaCaixa.ts'
import { textoDaNotificacao } from '../notificacoes/textosDoPush.ts'
import { ErroHttp, NAO_ENCONTRADO, traduzirErroDoBanco, validar } from '../http.ts'
import { exigir, idDoCaminho, naComunidade } from './contexto.ts'

/**
 * Notificações (F14), lado das preferências e do aparelho. O envio em si é a
 * fila do banco + trabalhador (0011_notificacoes.sql, src/notificacoes/).
 *
 * - O aparelho é registrado para a SESSÃO do pedido (a família, isto é, o
 *   aparelho): sair da conta ou revogar a sessão apaga o token no banco.
 * - Preferência por tipo e por comunidade fica numa rota de comunidade (a
 *   comunidade vem do caminho, nunca do corpo). A do versículo é da conta.
 * - A caixa de entrada do sino (D42) é da conta: junta as comunidades com
 *   vínculo ativo, pagina por cursor opaco e marca como lida (0020).
 */

const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora no formato HH:MM.')

const tipo = z.enum(TIPOS_DE_NOTIFICACAO)

/** Tamanho da página da caixa de entrada. */
export const PAGINA_DA_CAIXA = 20

interface LinhaDaCaixa {
  id: string
  tipo: string
  recurso_tipo: string
  titulo: string
  corpo: string
  lida_em: Date | null
  criado_em: Date
  micros: string
  comunidade_id: string
  comunidade_nome: string
  alvo: string | null
  assunto: string | null
  evento_id: string | null
  /** Notificação de interesse (D86): lidos na hora por `uj.interesse_da_notificacao`. */
  interesse_nome: string | null
  interesse_areas: string[] | null
  interesse_para_mim: boolean | null
  interesse_quem: string | null
  /** A convocação da própria pessoa, para responder na caixa (D139). */
  convocacao_id: string | null
  convocacao_estado: string | null
}

/** Título gravado em 0033 para a notificação que vai à própria pessoa. */
const TITULO_DO_INTERESSE_DA_PESSOA = 'Sobre o seu interesse'

/** A tela que a notificação abre no app. Nulo quando o alvo não existe mais. */
export type DestinoDaNotificacao =
  | { tela: 'aviso'; avisoId: string }
  | { tela: 'avisos' }
  | { tela: 'evento'; eventoId: string }
  | { tela: 'escalas' }
  | { tela: 'pedidos_de_entrada'; comunidadeId: string }
  | { tela: 'meus_pedidos' }
  | { tela: 'quem_quer_ajudar'; comunidadeId: string }
  | { tela: 'tenho_interesse'; comunidadeId: string }
  | { tela: 'ministerio'; comunidadeId: string; ministerioId: string }
  | null

function destinoDe(l: LinhaDaCaixa): DestinoDaNotificacao {
  // Pedidos de entrada (ADR 0007): quem decide abre a fila da comunidade;
  // quem pediu (mesmo sem vínculo, se não foi aprovado) abre "Meus pedidos".
  if (l.tipo === 'pedido_de_entrada') {
    return { tela: 'pedidos_de_entrada', comunidadeId: l.comunidade_id }
  }
  if (l.tipo === 'pedido_decidido') return { tela: 'meus_pedidos' }
  // Quem quer ajudar (D86): a liderança abre a lista; a pessoa abre o próprio "Tenho interesse".
  if (l.tipo === 'interesses') {
    const paraMim = l.interesse_para_mim ?? l.titulo === TITULO_DO_INTERESSE_DA_PESSOA
    return paraMim
      ? { tela: 'tenho_interesse', comunidadeId: l.comunidade_id }
      : { tela: 'quem_quer_ajudar', comunidadeId: l.comunidade_id }
  }
  // ADR 0010: "Você agora faz parte do ministério X" abre o ministério (enquanto ele existir).
  // "Um encontro passou para o seu ministério" é de encontro: cai no `switch` abaixo.
  if (l.tipo === 'ministerios' && l.recurso_tipo !== 'evento') {
    return l.alvo
      ? { tela: 'ministerio', comunidadeId: l.comunidade_id, ministerioId: l.alvo }
      : null
  }
  const { recurso_tipo: recursoTipo, alvo } = l
  switch (recursoTipo) {
    case 'aviso':
      return alvo ? { tela: 'aviso', avisoId: alvo } : { tela: 'avisos' }
    case 'evento':
    case 'inscricao':
      return alvo ? { tela: 'evento', eventoId: alvo } : null
    case 'atribuicao':
    case 'substituicao':
      return { tela: 'escalas' }
    default:
      return null
  }
}

/**
 * O assunto da notificação de interesse, só dentro do app, no idioma do pedido (D102): "Ana quer
 * ajudar em Cozinha e Música: tocar" para a liderança; "Olga viu seu interesse em Cozinha e vai
 * falar com você" para a pessoa. Nulo quando a pessoa desmarcou tudo, saiu ou quem lê deixou a
 * liderança.
 */
function assuntoDoInteresse(l: LinhaDaCaixa, idioma: Idioma): string | null {
  if (!l.interesse_nome || !l.interesse_areas) return null
  return assuntoDoInteresseNoIdioma(idioma, {
    nome: l.interesse_nome,
    areas: l.interesse_areas,
    paraMim: l.interesse_para_mim === true,
    quem: l.interesse_quem,
  })
}

/**
 * Título e texto são os mesmos da notificação do aparelho, gravados pelos
 * gatilhos (0011): genéricos, sem título de evento ou aviso e nunca com
 * pedido de oração. A caixa só acrescenta o nome da comunidade. Saem no
 * idioma do app (`Accept-Language`, D102), pelo mesmo catálogo do push.
 */
function itemDaCaixa(l: LinhaDaCaixa, idioma: Idioma) {
  const { titulo, corpo } = textoDaNotificacao(idioma, l.titulo, l.corpo)
  return {
    id: l.id,
    tipo: l.tipo,
    titulo,
    texto: corpo,
    comunidade: { id: l.comunidade_id, nome: l.comunidade_nome },
    destino: destinoDe(l),
    // Título real do aviso ou do encontro (D66): só dentro do app, para quem já o vê.
    // O texto acima segue genérico (NOT-02); pedido de oração, música e pessoa nunca entram.
    assunto: l.tipo === 'interesses' ? assuntoDoInteresse(l, idioma) : l.assunto,
    eventoId: l.evento_id,
    // Só a convocação da própria pessoa, de encontro que ainda não acabou (D139).
    convocacao:
      l.convocacao_id && l.convocacao_estado
        ? { atribuicaoId: l.convocacao_id, estado: l.convocacao_estado }
        : null,
    lida: l.lida_em !== null,
    lidaEm: l.lida_em,
    criadoEm: l.criado_em,
  }
}

/**
 * Cursor opaco (D41, D42): o instante em microssegundos e o id da última
 * linha, em base64url. Microssegundos porque o `Date` do JavaScript corta em
 * milissegundos e duas notificações do mesmo gatilho caem no mesmo milésimo.
 */
function escreverCursor(micros: string, id: string): string {
  return Buffer.from(`${micros}:${id}`, 'utf8').toString('base64url')
}

function lerCursor(cursor: string): { micros: string; id: string } {
  const texto = Buffer.from(cursor, 'base64url').toString('utf8')
  const partes = /^(\d{1,19}):([0-9a-f-]{36})$/.exec(texto)
  if (!partes || !z.uuid().safeParse(partes[2]).success) {
    throw new ErroHttp('cursor_invalido', 400, 'A lista mudou. Abra as notificações de novo.')
  }
  return { micros: partes[1]!, id: partes[2]! }
}

/** Quanto o celular avisa (D139): a caixa recebe tudo; o nível vale só para o push. */
const NIVEIS_DO_CELULAR = ['resposta', 'essencial', 'tudo'] as const

const COLUNAS_DA_CONTA =
  'versiculo_ativo, versiculo_hora, push_nivel, silencio_noturno, silencio_no_encontro'

interface LinhaDePreferenciaDaConta {
  versiculo_ativo: boolean
  versiculo_hora: string
  push_nivel: (typeof NIVEIS_DO_CELULAR)[number]
  silencio_noturno: boolean
  silencio_no_encontro: boolean
}

/** Sem linha, valem os padrões da 0058: tudo, e os dois silêncios ligados. */
function preferenciaDaConta(pref: LinhaDePreferenciaDaConta | undefined) {
  return {
    versiculo: {
      ativo: pref?.versiculo_ativo ?? VERSICULO_PADRAO.ativo,
      hora: pref?.versiculo_hora ?? VERSICULO_PADRAO.hora,
    },
    nivel: pref?.push_nivel ?? 'tudo',
    silencioNoturno: pref?.silencio_noturno ?? true,
    silencioNoEncontro: pref?.silencio_no_encontro ?? true,
  }
}

export function registrarRotasDeNotificacoes(app: FastifyInstance, api: pg.Pool): void {
  const daConta = <T>(pedido: FastifyRequest, trabalho: (c: pg.PoolClient) => Promise<T>) =>
    emTransacao(api, { contaId: pedido.sessao!.contaId, comunidadeId: null }, trabalho)
  const sessao = { preHandler: app.exigirSessao }

  // ---------------------------------------------------------------- conta

  app.get('/api/v1/eu/notificacoes', sessao, async (pedido) =>
    daConta(pedido, async (c) => {
      const pref = (
        await c.query<LinhaDePreferenciaDaConta>(
          `select ${COLUNAS_DA_CONTA} from uj.preferencias_conta where conta_id = $1`,
          [pedido.sessao!.contaId],
        )
      ).rows[0]
      const aparelho = (
        await c.query<{ plataforma: string; criado_em: Date }>(
          `select a.plataforma, a.criado_em from uj.aparelhos_push a
            where a.familia = (select familia from uj.sessoes where id = $1)`,
          [pedido.sessao!.sessaoId],
        )
      ).rows[0]
      return {
        ...preferenciaDaConta(pref),
        aparelhoAtual: aparelho
          ? { registrado: true, plataforma: aparelho.plataforma, desde: aparelho.criado_em }
          : { registrado: false },
      }
    }),
  )

  app.put('/api/v1/eu/notificacoes', sessao, async (pedido) => {
    const corpo = validar(
      z
        .object({
          versiculoAtivo: z.boolean().optional(),
          versiculoHora: hora.optional(),
          nivel: z.enum(NIVEIS_DO_CELULAR).optional(),
          silencioNoturno: z.boolean().optional(),
          silencioNoEncontro: z.boolean().optional(),
        })
        .refine((o) => Object.keys(o).length > 0, 'Nada para alterar.'),
      pedido.body,
    )
    return daConta(pedido, async (c) => {
      const { rows } = await c.query<LinhaDePreferenciaDaConta>(
        `insert into uj.preferencias_conta (conta_id, versiculo_ativo, versiculo_hora, push_nivel,
                                            silencio_noturno, silencio_no_encontro)
         values ($1, coalesce($2, true), coalesce($3, '07:00'), coalesce($4, 'tudo'),
                 coalesce($5, true), coalesce($6, true))
         on conflict (conta_id) do update
           set versiculo_ativo = coalesce($2, uj.preferencias_conta.versiculo_ativo),
               versiculo_hora = coalesce($3, uj.preferencias_conta.versiculo_hora),
               push_nivel = coalesce($4, uj.preferencias_conta.push_nivel),
               silencio_noturno = coalesce($5, uj.preferencias_conta.silencio_noturno),
               silencio_no_encontro = coalesce($6, uj.preferencias_conta.silencio_no_encontro),
               atualizado_em = now()
         returning ${COLUNAS_DA_CONTA}`,
        [
          pedido.sessao!.contaId,
          corpo.versiculoAtivo ?? null,
          corpo.versiculoHora ?? null,
          corpo.nivel ?? null,
          corpo.silencioNoturno ?? null,
          corpo.silencioNoEncontro ?? null,
        ],
      )
      return preferenciaDaConta(rows[0])
    })
  })

  // Token nativo do aparelho (APNs ou FCM), sem serviço intermediário.
  app.put('/api/v1/eu/notificacoes/aparelho', sessao, async (pedido) => {
    const corpo = validar(
      z.discriminatedUnion('plataforma', [
        z.object({
          plataforma: z.literal('ios'),
          token: z
            .string()
            .trim()
            .regex(/^[0-9a-fA-F]{32,200}$/, 'Token do APNs inválido.'),
          ambienteApns: z.enum(['producao', 'sandbox']).default('producao'),
        }),
        z.object({
          plataforma: z.literal('android'),
          token: z
            .string()
            .trim()
            .regex(/^[A-Za-z0-9:_.-]{16,4096}$/, 'Token do FCM inválido.'),
        }),
      ]),
      pedido.body,
    )
    // O idioma do aparelho (D102, 0044): vale para o push quando a conta segue o celular. O app
    // manda o idioma ativo no `Accept-Language`; sem o cabeçalho, nada é gravado (português).
    const idioma = pedido.headers['accept-language'] ? idiomaDoPedido(pedido) : null
    return daConta(pedido, async (c) => {
      try {
        await c.query('select uj.registrar_aparelho_push($1, $2, $3, $4, $5)', [
          pedido.sessao!.sessaoId,
          corpo.token,
          corpo.plataforma,
          corpo.plataforma === 'ios' ? corpo.ambienteApns : null,
          idioma,
        ])
      } catch (e) {
        if ((e as { code?: string }).code === '42501') {
          throw new ErroHttp('sessao_invalida', 401, 'Sua sessão terminou. Entre de novo.')
        }
        traduzirErroDoBanco(e)
      }
      return { ok: true }
    })
  })

  app.delete('/api/v1/eu/notificacoes/aparelho', sessao, async (pedido) =>
    daConta(pedido, async (c) => {
      await c.query(
        'delete from uj.aparelhos_push where familia = (select familia from uj.sessoes where id = $1)',
        [pedido.sessao!.sessaoId],
      )
      return { ok: true }
    }),
  )

  // ---------------------------------------------------------------- caixa de entrada (D42)

  const caixa = '/api/v1/eu/notificacoes/caixa'

  // Todas as comunidades com vínculo ativo de uma vez: a RLS (0020) entrega só
  // as da conta, e só das comunidades em que ela continua.
  app.get(caixa, sessao, async (pedido) => {
    const { cursor } = validar(
      z.object({ cursor: z.string().max(120).optional() }),
      pedido.query ?? {},
    )
    const depois = cursor === undefined ? null : lerCursor(cursor)
    return daConta(pedido, async (c) => {
      const { rows } = await c.query<LinhaDaCaixa>(
        `select n.id, n.tipo, n.recurso_tipo, n.titulo, n.corpo, n.lida_em, n.criado_em,
                (extract(epoch from n.criado_em) * 1000000)::bigint::text as micros,
                n.comunidade_id,
                uj.nome_da_comunidade_da_notificacao(n.id) as comunidade_nome,
                uj.alvo_da_notificacao(n.id) as alvo,
                x.assunto, x.evento_id,
                ix.nome as interesse_nome, ix.areas as interesse_areas,
                ix.para_mim as interesse_para_mim, ix.quem_vai_falar as interesse_quem,
                cv.atribuicao_id as convocacao_id, cv.estado as convocacao_estado
           from uj.notificacoes n
           left join lateral uj.assunto_da_notificacao(n.id) x on true
           left join lateral uj.interesse_da_notificacao(n.id) ix on true
           left join lateral uj.convocacao_da_notificacao(n.id) cv on true
          where $1::bigint is null
             or (n.criado_em, n.id) < (timestamptz 'epoch' + $1::bigint * interval '1 microsecond',
                                       $2::uuid)
          order by n.criado_em desc, n.id desc
          limit $3`,
        [depois?.micros ?? null, depois?.id ?? null, PAGINA_DA_CAIXA + 1],
      )
      const pagina = rows.slice(0, PAGINA_DA_CAIXA)
      const ultima = pagina.at(-1)
      return {
        notificacoes: pagina.map((l) => itemDaCaixa(l, idiomaDoPedido(pedido))),
        proximoCursor:
          rows.length > PAGINA_DA_CAIXA && ultima ? escreverCursor(ultima.micros, ultima.id) : null,
      }
    })
  })

  // O selo do sino (`naoLidas`) e, para o texto "2 convocações, 1 aviso", a quebra por
  // assunto (D66). As quebras são contagens do mesmo conjunto: nenhuma soma mais que `naoLidas`.
  app.get(`${caixa}/nao-lidas`, sessao, async (pedido) =>
    daConta(pedido, async (c) => {
      const { rows } = await c.query<{
        n: number
        avisos: number
        convocacoes: number
        pedidos: number
      }>(
        `select count(*)::int as n,
                count(*) filter (where tipo = 'avisos')::int as avisos,
                count(*) filter (where tipo = 'escalas'
                                   and titulo in ('Nova convocação', 'Nova escala', 'Falta responder'))::int
                  as convocacoes,
                count(*) filter (where tipo = 'pedido_de_entrada')::int as pedidos
           from uj.notificacoes where lida_em is null`,
      )
      const r = rows[0]
      return {
        naoLidas: r?.n ?? 0,
        avisos: r?.avisos ?? 0,
        convocacoes: r?.convocacoes ?? 0,
        pedidosDeEntrada: r?.pedidos ?? 0,
      }
    }),
  )

  app.post(`${caixa}/:notificacaoId/lida`, sessao, async (pedido) => {
    const notificacaoId = idDoCaminho(pedido, 'notificacaoId')
    return daConta(pedido, async (c) => {
      // De outra conta, de comunidade que a pessoa deixou ou inexistente: 404, igual.
      const { rowCount } = await c.query(
        'update uj.notificacoes set lida_em = coalesce(lida_em, now()) where id = $1',
        [notificacaoId],
      )
      if (!rowCount) throw NAO_ENCONTRADO()
      return { ok: true }
    })
  })

  app.post(`${caixa}/lidas`, sessao, async (pedido) =>
    daConta(pedido, async (c) => {
      const { rowCount } = await c.query(
        'update uj.notificacoes set lida_em = now() where lida_em is null',
      )
      return { marcadas: rowCount ?? 0 }
    }),
  )

  // ---------------------------------------------------------------- comunidade

  const naCom = { preHandler: app.comComunidade }
  const base = '/api/v1/c/:comunidadeId/notificacoes'

  async function lerPreferencias(c: pg.PoolClient, comunidadeId: string, contaId: string) {
    const { rows } = await c.query<{ tipo: string; ativo: boolean }>(
      'select tipo, ativo from uj.preferencias_notificacao where comunidade_id = $1 and conta_id = $2',
      [comunidadeId, contaId],
    )
    const mapa = new Map(rows.map((r) => [r.tipo, r.ativo]))
    return {
      todas: mapa.get('todos') ?? true,
      tipos: TIPOS_DE_NOTIFICACAO.map((t) => ({ tipo: t, ativo: mapa.get(t) ?? true })),
    }
  }

  app.get(`${base}/preferencias`, naCom, async (pedido) => {
    exigir(pedido, 'notificacao', 'configurar_proprias')
    return naComunidade(api, pedido, (c) =>
      lerPreferencias(c, pedido.comunidade!.id, pedido.sessao!.contaId),
    )
  })

  app.put(`${base}/preferencias`, naCom, async (pedido) => {
    exigir(pedido, 'notificacao', 'configurar_proprias')
    const corpo = validar(
      z
        .object({
          todas: z.boolean().optional(),
          tipos: z.partialRecord(tipo, z.boolean()).optional(),
        })
        .refine((o) => o.todas !== undefined || o.tipos !== undefined, 'Nada para alterar.'),
      pedido.body,
    )
    const mudancas: [string, boolean][] = [
      ...(corpo.todas === undefined ? [] : [['todos', corpo.todas] as [string, boolean]]),
      ...Object.entries(corpo.tipos ?? {}).filter(
        (x): x is [string, boolean] => typeof x[1] === 'boolean',
      ),
    ]
    return naComunidade(api, pedido, async (c) => {
      for (const [t, ativo] of mudancas) {
        await c.query(
          `insert into uj.preferencias_notificacao (comunidade_id, conta_id, tipo, ativo)
           values ($1, $2, $3, $4)
           on conflict (comunidade_id, conta_id, tipo)
             do update set ativo = excluded.ativo, atualizado_em = now()`,
          [pedido.comunidade!.id, pedido.sessao!.contaId, t, ativo],
        )
      }
      return lerPreferencias(c, pedido.comunidade!.id, pedido.sessao!.contaId)
    })
  })

  /** As notificações recentes da própria pessoa nesta comunidade (central no app). */
  app.get(base, naCom, async (pedido) => {
    exigir(pedido, 'notificacao', 'configurar_proprias')
    return naComunidade(api, pedido, async (c) => {
      const { rows } = await c.query<{ titulo: string; corpo: string }>(
        `select id, tipo, recurso_tipo as "recursoTipo", recurso_id as "recursoId", titulo, corpo,
                criado_em as "criadoEm"
           from uj.notificacoes where comunidade_id = $1
          order by criado_em desc limit 50`,
        [pedido.comunidade!.id],
      )
      const idioma = idiomaDoPedido(pedido)
      return {
        notificacoes: rows.map((l) => ({ ...l, ...textoDaNotificacao(idioma, l.titulo, l.corpo) })),
      }
    })
  })
}
