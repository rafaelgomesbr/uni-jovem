/**
 * Contrato da assinatura por igreja (ADR 0011). Ponto ÚNICO do app para o que a API manda sobre
 * ela: os campos no contexto da comunidade, o código do erro de "só consultar" e as rotas do
 * painel do Criador. Se o prefixo ou um nome mudar na API, muda só aqui.
 *
 * Regra das lojas (Apple 3.1.3(c), Google só consumo): fora do painel do Criador, o app nunca
 * mostra preço, plano, valor, botão, link ou instrução de cobrança. Por isso nenhum valor em reais
 * é tipado aqui, nem o link do gateway: o que não chega ao tipo não chega à tela.
 *
 * Tudo é opcional: API anterior (ou o interruptor da cobrança desligado) não manda os campos, e
 * ausência vale `false`. Com `soLeitura` ausente ou `false`, o app fica exatamente como antes.
 */
import { traduzirAgora } from '@/i18n/idiomaAtivo'
import { paraTraduzir } from '@/i18n/traduzir'

/** Campos que a API acrescenta à comunidade do vínculo (`GET /api/v1/eu`, `comunidades[]`). */
export interface CamposDaAssinaturaNaComunidade {
  /** A comunidade está só para consulta por falta de pagamento (não é a suspensão por moderação). */
  soLeitura?: boolean
  /** Só para o admin: a assinatura pede atenção (o e-mail ao administrador explica). */
  assinaturaPrecisaDeAtencao?: boolean
}

/** O erro de qualquer gravação numa comunidade só para consulta. */
export const CODIGO_COMUNIDADE_SO_LEITURA = 'comunidade_so_leitura'

/** O que todos leem na faixa e no erro (o app usa a sua, mesmo que a API mande outra). */
export const MENSAGEM_SO_PARA_CONSULTA = paraTraduzir(
  'Esta comunidade está só para consulta. Fale com o administrador.',
)

/**
 * A faixa do ADMIN com a comunidade só para consulta: é ele quem recebe o e-mail, então "Fale com o
 * administrador" não serve. Sem preço, plano, link ou botão: só aponta para o e-mail (regra das lojas).
 */
export const MENSAGEM_SO_PARA_CONSULTA_DO_ADMIN = paraTraduzir(
  'Esta comunidade está só para consulta. Veja o e-mail enviado a você sobre a assinatura.',
)

/**
 * A frase da consulta para quem lê: o admin é apontado para o e-mail; os demais, para o admin. Em
 * português (a chave): quem mostra traduz com `t(...)`.
 */
export function mensagemDaConsulta(papel: string | null | undefined): string {
  return papel === 'admin' ? MENSAGEM_SO_PARA_CONSULTA_DO_ADMIN : MENSAGEM_SO_PARA_CONSULTA
}

/** O aviso do admin no Início: sem preço, sem link, sem botão de ação externa. */
export const MENSAGEM_ASSINATURA_PRECISA_DE_ATENCAO = paraTraduzir(
  'A assinatura da comunidade precisa de atenção. Veja o e-mail enviado ao administrador.',
)

// ------------------------------------------------------------ painel do Criador

export type SituacaoDaAssinatura = 'teste' | 'ativa' | 'em_atraso' | 'so_leitura' | 'isenta'
export type PlanoDaAssinatura = 'congregacao' | 'igreja'
export type CicloDaAssinatura = 'mensal' | 'anual'

/** A última cobrança, sem valor nem link: o painel só diz a situação e as datas. */
export interface UltimaCobranca {
  situacao: 'pendente' | 'paga' | 'vencida' | 'cancelada'
  vencimento: string | null
  pagaEm?: string | null
}

/** Os e-mails da cobrança, na ordem em que saem. */
export type TipoDeEnvio = 'criada' | 'atraso_1' | 'atraso_7' | 'atraso_14' | 'so_leitura'

/** Um e-mail da última cobrança: o primeiro envio e quantos administradores receberam. */
export interface EnvioDaCobranca {
  tipo: TipoDeEnvio
  enviadoEm: string
  administradores: number
}

/** Uma linha de `GET .../assinaturas`. Datas em ISO; `null` quando não se aplica. */
export interface AssinaturaDaComunidade {
  /**
   * A API já liga a cobrança igreja por igreja (D120)? Sem isso (API anterior), o painel não
   * mostra o controle por igreja nem a situação "Fora da cobrança".
   */
  controlePorIgreja: boolean
  /** Quando a cobrança desta igreja foi ligada; `null` = fora da cobrança. */
  cobrancaLigadaEm: string | null
  /** O nome de quem ligou (a conta pode ter sido apagada: `null`). */
  cobrancaLigadaPor: string | null
  /** Os e-mails da última cobrança. */
  envios: EnvioDaCobranca[]
  comunidadeId: string
  nome: string
  situacao: SituacaoDaAssinatura
  plano: PlanoDaAssinatura | null
  ciclo: CicloDaAssinatura | null
  piloto: boolean
  /**
   * A igreja é fundadora (preço travado por 24 meses)? `null` quando a API não manda o campo: o
   * interruptor nem aparece. O preço em si nunca chega ao app.
   */
  fundador: boolean | null
  /** A API diz que "Simular pagamento" vale para esta igreja (gateway simulado, fora da produção). */
  podeSimular: boolean
  testeAte: string | null
  pagoAte: string | null
  toleranciaAte: string | null
  ultimaCobranca: UltimaCobranca | null
}

/** Corpo do `PATCH .../assinaturas/:comunidadeId`: só o que muda. */
export interface MudancaDaAssinatura {
  isenta?: boolean
  piloto?: boolean
  fundador?: boolean
  plano?: PlanoDaAssinatura
  ciclo?: CicloDaAssinatura
}

/** Prefixo das rotas de plataforma da assinatura. */
const PREFIXO = '/api/v1/plataforma/assinaturas'

export const ROTAS_DA_ASSINATURA = {
  lista: PREFIXO,
  uma: (comunidadeId: string) => `${PREFIXO}/${encodeURIComponent(comunidadeId)}`,
  /** Só existe fora da produção (gateway simulado), e só para o item com `podeSimular`. */
  simular: (comunidadeId: string) =>
    `${PREFIXO}/${encodeURIComponent(comunidadeId)}/simular-pagamento`,
  /** Liga ou tira a cobrança da igreja (`{ ligada: boolean }`, D120). */
  cobranca: (comunidadeId: string) => `${PREFIXO}/${encodeURIComponent(comunidadeId)}/cobranca`,
} as const

/** `GET .../assinaturas` já no formato do app. */
export interface ListaDeAssinaturas {
  assinaturas: AssinaturaDaComunidade[]
  /**
   * O interruptor geral da cobrança (`uj.configuracao_da_cobranca.ativa`). Desligado, nenhuma
   * igreja é cobrada e ninguém fica só para consulta. `null` quando a API não diz.
   */
  cobrancaAtiva: boolean | null
}

export function normalizarListaDeAssinaturas(resposta: unknown): ListaDeAssinaturas {
  const ativa =
    resposta && typeof resposta === 'object' && !Array.isArray(resposta)
      ? (resposta as Record<string, unknown>).cobrancaAtiva
      : undefined
  return {
    assinaturas: normalizarAssinaturas(resposta),
    cobrancaAtiva: typeof ativa === 'boolean' ? ativa : null,
  }
}

/**
 * A lista chega como `{ assinaturas: [...] }` ou como a lista crua; cada linha pode trazer o id
 * como `comunidadeId` ou `id`, e o nome solto ou dentro de `comunidade`. Aqui vira um formato só.
 */
export function normalizarAssinaturas(resposta: unknown): AssinaturaDaComunidade[] {
  const bruta = Array.isArray(resposta)
    ? resposta
    : resposta && typeof resposta === 'object'
      ? ((resposta as Record<string, unknown>).assinaturas ??
        (resposta as Record<string, unknown>).comunidades ??
        [])
      : []
  if (!Array.isArray(bruta)) return []
  return bruta.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return []
    const l = item as Record<string, unknown>
    const comunidade = (
      l.comunidade && typeof l.comunidade === 'object' ? l.comunidade : {}
    ) as Record<string, unknown>
    const id = texto(l.comunidadeId) ?? texto(comunidade.id) ?? texto(l.id)
    if (!id) return []
    return [
      {
        controlePorIgreja: 'cobrancaLigadaEm' in l,
        cobrancaLigadaEm: texto(l.cobrancaLigadaEm),
        cobrancaLigadaPor: texto(l.cobrancaLigadaPor),
        envios: envios(l.envios),
        comunidadeId: id,
        nome: texto(l.nome) ?? texto(comunidade.nome) ?? traduzirAgora('Comunidade sem nome'),
        situacao: SITUACOES.has(l.situacao as SituacaoDaAssinatura)
          ? (l.situacao as SituacaoDaAssinatura)
          : 'teste',
        plano: l.plano === 'congregacao' || l.plano === 'igreja' ? l.plano : null,
        ciclo: l.ciclo === 'mensal' || l.ciclo === 'anual' ? l.ciclo : null,
        piloto: l.piloto === true,
        fundador: typeof l.fundador === 'boolean' ? l.fundador : null,
        podeSimular: l.podeSimular === true,
        testeAte: texto(l.testeAte),
        pagoAte: texto(l.pagoAte),
        toleranciaAte: texto(l.toleranciaAte),
        ultimaCobranca: cobranca(l.ultimaCobranca),
      },
    ]
  })
}

const SITUACOES: ReadonlySet<SituacaoDaAssinatura> = new Set([
  'teste',
  'ativa',
  'em_atraso',
  'so_leitura',
  'isenta',
])

function texto(v: unknown): string | null {
  return typeof v === 'string' && v.length > 0 ? v : null
}

const TIPOS_DE_ENVIO: ReadonlySet<TipoDeEnvio> = new Set([
  'criada',
  'atraso_1',
  'atraso_7',
  'atraso_14',
  'so_leitura',
])

function envios(v: unknown): EnvioDaCobranca[] {
  if (!Array.isArray(v)) return []
  return v.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return []
    const e = item as Record<string, unknown>
    const enviadoEm = texto(e.enviadoEm)
    if (!TIPOS_DE_ENVIO.has(e.tipo as TipoDeEnvio) || !enviadoEm) return []
    const n = typeof e.administradores === 'number' ? e.administradores : 0
    return [{ tipo: e.tipo as TipoDeEnvio, enviadoEm, administradores: n }]
  })
}

function cobranca(v: unknown): UltimaCobranca | null {
  if (!v || typeof v !== 'object') return null
  const c = v as Record<string, unknown>
  const situacao = c.situacao
  if (
    situacao !== 'pendente' &&
    situacao !== 'paga' &&
    situacao !== 'vencida' &&
    situacao !== 'cancelada'
  ) {
    return null
  }
  // Só situação e datas: valor e link do gateway ficam de fora de propósito.
  return { situacao, vencimento: texto(c.vencimento), pagaEm: texto(c.pagaEm) }
}
