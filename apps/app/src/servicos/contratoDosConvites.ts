/**
 * Convites de ministério e o aceite que leva ao ministério: o PONTO ÚNICO do contrato com a API
 * neste app. Se a API mudar um nome de campo, de rota ou de resultado, muda aqui e só aqui. Os
 * campos novos são opcionais: com a API anterior, o app continua como antes (convite só da
 * comunidade, aceite sem resultado).
 */
import { NOME_DO_APP, type FuncaoNoMinisterio } from '@uj/dominio'

import { paraTraduzir, type Traduzir } from '@/i18n/traduzir'

import type { ConsultaDeConvite, SituacaoDoConvite } from './contrato'

/**
 * Vai no corpo da prévia, do aceite e dos cadastros por convite: diz à API que este app sabe levar
 * a pessoa ao ministério (D97) e ao encontro para o qual foi convocada (ADR 0012). Sem eles (app
 * antigo), a API recusa esses convites com 409 `atualize_o_app` em vez de deixar a pessoa entrar
 * só na igreja sem saber.
 */
export const ENTENDE_MINISTERIO = { entendeMinisterio: true, entendeConvocacao: true } as const

/** Quantas pessoas cada escolha de "Para quantas pessoas" deixa entrar pelo mesmo link. */
export const USOS_DE_UMA_PESSOA = 1
export const USOS_DE_VARIAS_PESSOAS = 30
/** O máximo que a API aceita: a escolha "Várias pessoas" fica abaixo disso. */
export const USOS_MAXIMOS_DA_API = 50
export const VALIDADE_MAXIMA_DIAS = 7
/**
 * Validade que a tela sugere por função: o convite de líder dá poder, então vence logo (2 dias, o
 * mesmo padrão da API); o de membro, a semana toda.
 */
export const VALIDADE_PADRAO_DIAS: Readonly<Record<FuncaoNoMinisterio, number>> = {
  membro: 7,
  lider: 2,
}

const doMinisterio = (comunidadeId: string, ministerioId: string) =>
  `/api/v1/c/${comunidadeId}/ministerios/${ministerioId}/convites`

/** As rotas da API dos convites de ministério. */
export const ROTAS_DOS_CONVITES_DO_MINISTERIO = {
  /** `POST` cria, `GET` lista os abertos. */
  lista: doMinisterio,
  /** `DELETE` cancela (revoga). */
  um: (comunidadeId: string, ministerioId: string, conviteId: string) =>
    `${doMinisterio(comunidadeId, ministerioId)}/${conviteId}`,
}

/**
 * Corpo de `POST .../ministerios/:ministerioId/convites`. A API tem padrões (membro, 7 dias, 1
 * uso; líder, 2 dias), mas o app manda sempre os três: o que está na tela é o que vale. O convite
 * de líder vale para uma pessoa (a API recusa líder com mais de 1 uso). Erros: 403 (sem
 * permissão, líder de outro ministério, líder pedindo convite de líder), 404 e 409
 * `ministerio_arquivado`.
 */
export interface PedidoDeConviteDoMinisterio {
  funcao: FuncaoNoMinisterio
  /** 1 a 7. */
  validadeDias: number
  /** 1 a 50. */
  usosMaximos: number
}

/** Resposta do `POST`: o link só aparece aqui, uma vez (a API guarda só o HMAC do token). */
export interface ConviteDoMinisterioCriado {
  id: string
  link: string
  expiraEm: string
  usosMaximos: number
}

/** Um convite aberto do ministério, já no formato que a tela usa. */
export interface ConviteAbertoDoMinisterio {
  id: string
  funcao: FuncaoNoMinisterio
  expiraEm: string
  usos: number
  usosMaximos: number
  /** A API não manda o nome de quem criou, só se foi a própria pessoa. */
  criadoPorMim: boolean
}

/** Cada item de `GET .../convites` (só os abertos; a organização vê todos, o líder só os dele). */
interface ConviteAbertoNaApi {
  id: string
  funcao: FuncaoNoMinisterio
  criadoEm?: string
  expiraEm: string
  usos?: number
  usosMaximos?: number
  criadoPorMim?: boolean
}

/** `GET .../convites` responde `{ convites }` (a lista pura também serve): a tela recebe a lista. */
export function lerConvitesAbertos(
  resposta: ConviteAbertoNaApi[] | { convites?: ConviteAbertoNaApi[] } | null | undefined,
): ConviteAbertoDoMinisterio[] {
  const lista = Array.isArray(resposta) ? resposta : (resposta?.convites ?? [])
  return lista.map((c) => ({
    id: c.id,
    funcao: c.funcao,
    expiraEm: c.expiraEm,
    usos: c.usos ?? 0,
    usosMaximos: c.usosMaximos ?? 1,
    criadoPorMim: c.criadoPorMim === true,
  }))
}

/**
 * Situações da prévia do convite: as mesmas do convite da comunidade. O ministério arquivado
 * aparece como `indisponivel`; o link de várias pessoas que já recebeu todas, como `usado`.
 */
export type SituacaoDaPrevia = SituacaoDoConvite

/** O ministério do convite, na prévia; `null` (ou ausente) é o convite só da comunidade. */
export interface MinisterioDoConvite {
  nome: string
  funcao: FuncaoNoMinisterio
}

/**
 * `POST /api/auth/convite/consultar`, com o ministério quando o convite é de um. Quando o convite
 * não vale, a API pode mandar os nomes da igreja e do ministério nulos (não revela o que o link
 * não abre): a tela não depende deles fora do convite válido.
 */
export interface PreviaDoConvite extends Omit<ConsultaDeConvite, 'comunidade'> {
  comunidade?: { nome: string | null; cor: string } | null
  ministerio?: { nome: string | null; funcao: FuncaoNoMinisterio } | null
  /** ADR 0012: convite de convocação (o título só quando o convite vale). */
  convocacao?: ConvocacaoNaPrevia | null
}

/** O encontro e a função do convite de convocação, como a prévia manda. */
export interface ConvocacaoNaPrevia {
  eventoId: string
  titulo: string | null
  /** Instante ISO do começo do encontro. */
  inicio: string
  /** Fuso do encontro (a data e a hora aparecem no relógio dele). */
  fuso: string
  funcao: string
}

/** A convocação já pronta para a tela (com título). */
export interface ConvocacaoDoConvite {
  eventoId: string
  titulo: string
  inicio: string
  fuso: string
  funcao: string
}

/** As rotas da API do convite de convocação (quem ainda não tem o app). */
export const ROTAS_DA_CONVOCACAO_SEM_APP = {
  /** `POST` com `{ funcao }`: cria o link (uma pessoa, até 7 dias ou o fim do encontro). */
  criar: (comunidadeId: string, eventoId: string) =>
    `/api/v1/c/${comunidadeId}/eventos/${eventoId}/convites-de-convocacao`,
  /** `DELETE` cancela o link (quem criou, ou a organização). 404 se já não está aberto. */
  um: (comunidadeId: string, eventoId: string, conviteId: string) =>
    `/api/v1/c/${comunidadeId}/eventos/${eventoId}/convites-de-convocacao/${conviteId}`,
}

/** Resposta do `POST`: o link aparece só aqui (a API guarda só o HMAC do token). */
export interface ConviteDeConvocacaoCriado {
  id: string
  link: string
  expiraEm: string
}

/**
 * `GET /api/v1/c/:id/pedidos`: o pedido que veio de um convite de ministério diz qual (e se é como
 * líder); a organização aprova e a pessoa já entra nele. `origem` pode ser `'convite'`.
 */
export interface CamposDoMinisterioNoPedido {
  ministerio?: { id: string; nome: string; funcao: FuncaoNoMinisterio } | null
  /** Quem criou o convite que virou este pedido; ausente (API anterior) ou `null` sem convite. */
  convidadoPor?: { nome: string } | null
}

/**
 * `POST .../pedidos/:id/aceitar`: `ministerio` diz em qual a pessoa entrou de fato (e com que
 * função); `null` quando entrou só na igreja. Ausente (API anterior), a tela usa o do pedido.
 */
export interface RespostaDaAprovacao {
  ministerio?: { id: string; nome: string; funcao: FuncaoNoMinisterio } | null
}

export type ResultadoDoAceite = 'entrou' | 'pedido_enviado' | 'ja_participava'

/**
 * O que o aceite (`/api/auth/convite/aceitar`) responde. Sem `resultado` (API anterior), vale o
 * caminho de sempre (boas-vindas). `vinculoId` é `null` no pedido enviado.
 */
export interface RespostaDoAceite {
  resultado?: ResultadoDoAceite
  comunidadeId?: string | null
  ministerioId?: string | null
  vinculoId?: string | null
  /** ADR 0012: o encontro da convocação aceita (a pessoa já fica confirmada nele). */
  eventoId?: string | null
}

/** A conta nova por convite (`/convite/criar`, e `/convite/concluir`): a sessão traz `convite`. */
export interface SessaoComConvite {
  convite?: RespostaDoAceite | null
}

/**
 * Erros do aceite que encerram o convite para esta conta: título e texto humanos, sem depender da
 * mensagem da API. Os outros erros seguem com a mensagem da API acima dos botões. Em português,
 * chaves do catálogo (D102); o nome do app entra como `{{app}}` (D5).
 */
const CHAVES_DO_FIM_DO_CONVITE: Readonly<Record<string, readonly [string, string]>> = {
  ministerio_arquivado: [
    paraTraduzir('Este ministério não recebe pessoas agora'),
    paraTraduzir('O ministério deste convite foi arquivado. Fale com quem mandou o link.'),
  ],
  vinculo_desativado: [
    paraTraduzir('Sua participação nesta igreja está pausada'),
    paraTraduzir(
      'A liderança desativou sua participação nesta igreja. Fale com ela para voltar; depois, o convite pode ser usado.',
    ),
  ],
  limite_de_pedidos: [
    paraTraduzir('Você já tem muitos pedidos esperando'),
    paraTraduzir(
      'Espere a liderança responder aos pedidos que você já mandou antes de mandar outro.',
    ),
  ],
  pedido_recusado_recentemente: [
    paraTraduzir('Seu pedido foi recusado há pouco'),
    paraTraduzir(
      'A liderança desta igreja recusou um pedido seu há pouco tempo. Fale com quem mandou o link antes de tentar de novo.',
    ),
  ],
  // 409 do app que não manda `entendeMinisterio`: este app manda sempre, mas a saída fica pronta.
  atualize_o_app: [
    paraTraduzir('Atualize o {{app}}'),
    paraTraduzir(
      'Para entrar no ministério, atualize o {{app}} na loja de aplicativos do seu celular. Depois, toque no link do convite de novo.',
    ),
  ],
  // Revisão de 01/12/2026: quem saiu ou foi removido só volta por link de um admin.
  vinculo_removido: [
    paraTraduzir('Você não pode entrar por este link'),
    paraTraduzir('Você não pode entrar nesta comunidade por este link. Fale com a liderança.'),
  ],
  // ADR 0012: o encontro da convocação foi cancelado, encerrado ou já aconteceu.
  encontro_indisponivel: [
    paraTraduzir('Este encontro não recebe mais respostas'),
    paraTraduzir(
      'O encontro deste convite foi cancelado ou já aconteceu. Fale com quem mandou o link.',
    ),
  ],
  proprio_convite_de_lider: [
    paraTraduzir('Este convite é para outra pessoa'),
    paraTraduzir(
      'Quem cria um convite de líder não pode usá-lo em si mesmo. Mande o link para quem vai liderar o ministério.',
    ),
  ],
}

/**
 * Os mesmos textos em português, com o nome do app no lugar. Para mostrar em outro idioma, use
 * `fimDoConviteTraduzido` (que põe o `{{app}}` em qualquer idioma).
 */
export const ERROS_QUE_ENCERRAM_O_CONVITE: Readonly<Record<string, readonly [string, string]>> =
  Object.fromEntries(
    Object.entries(CHAVES_DO_FIM_DO_CONVITE).map(([codigo, [titulo, texto]]) => [
      codigo,
      [titulo.replaceAll('{{app}}', NOME_DO_APP), texto.replaceAll('{{app}}', NOME_DO_APP)],
    ]),
  )

/** O título e o texto do fim do convite no idioma do `t`, ou `null` se o código não encerra. */
export function fimDoConviteTraduzido(codigo: string, t: Traduzir): [string, string] | null {
  const par = CHAVES_DO_FIM_DO_CONVITE[codigo]
  return par ? [t(par[0], { app: NOME_DO_APP }), t(par[1], { app: NOME_DO_APP })] : null
}

/**
 * Campo opcional do detalhe do ministério: quando a API mandar, ela decide quem vê "Convidar para
 * o ministério"; sem ele, o app deduz pelo papel e pela liderança (ver `convites.ts`).
 */
export interface CamposDeConviteNoMinisterio {
  possoConvidar?: boolean
}
