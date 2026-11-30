/**
 * Contrato do aniversário, da frequência por pessoa, de "Quem está sumido" e do "Resumo do mês"
 * (F23). Tipos, caminhos e números da regra num lugar só: se a API mudar um nome, o ajuste é aqui.
 * A API é a fonte da verdade (quem pode ver, quem conta como sumido); o app só mostra.
 */

// ------------------------------------------------------------------ aniversário

/** Só o dia e o mês, nunca o ano: ninguém vê a idade. */
export interface AniversarioDaConta {
  dia: number
  mes: number
  /** "Mostrar para as minhas comunidades". */
  mostrar: boolean
}

/**
 * O campo em `GET /api/v1/eu` (dentro de `conta`). `null`: a pessoa não preencheu. Ausente
 * (`undefined`): API anterior ao aniversário; o app não oferece nada.
 */
export type CampoDoAniversario = AniversarioDaConta | null | undefined

/** O corpo do `PATCH /api/v1/eu`: `null` apaga. */
export interface AlteracaoDoAniversario {
  aniversario: AniversarioDaConta | null
}

export interface Aniversariante {
  vinculoId: string
  nome: string
  dia: number
  mes: number
  ehHoje: boolean
  /** 0 hoje, 1 amanhã... até `dias - 1` (contado no relógio do servidor, na hora da consulta). */
  emDias: number
  /**
   * AAAA-MM-DD: a próxima vez que o aniversário cai (28/02 para quem nasceu em 29/02 num ano que
   * não é bissexto). O "Hoje", "Amanhã" e o dia da semana saem dela, comparada com a data local de
   * hoje. Ausente: API anterior; o app usa `emDias`.
   */
  data?: string
}

export interface RespostaDosAniversariantes {
  aniversariantes: Aniversariante[]
}

// ------------------------------------------------------------------ frequência

export interface FrequenciaNaLista {
  vinculoId: string
  nome: string
  presencas: number
  /**
   * Encontros que contam para esta pessoa: os do Geral e os dos ministérios dela, publicados e já
   * encerrados (quem entrou há pouco tem menos). A API decide; o app só mostra.
   */
  encontros: number
  ultimaPresenca: string | null
  /** Faltou aos últimos `ENCONTROS_PARA_SUMIR` encontros (a API decide). */
  sumida: boolean
}

export interface RespostaDaFrequencia {
  encontrosConsiderados: number
  pessoas: FrequenciaNaLista[]
}

export interface EncontroDaFrequencia {
  eventoId: string
  titulo: string
  inicio: string
  presente: boolean
}

export interface FrequenciaDaPessoa {
  encontros: EncontroDaFrequencia[]
  presencas: number
  /** O tamanho da lista dela (quem entrou há pouco tem menos encontros). */
  encontrosConsiderados: number
  ultimaPresenca: string | null
  sumida?: boolean
}

// ------------------------------------------------------------------ resumo do mês

export interface ResumoPorMinisterio {
  /** `null` é o Geral (encontros sem ministério), que vem por último. */
  ministerioId: string | null
  nome: string
  encontros: number
  presencas: number
}

export interface ResumoDoMes {
  /** AAAA-MM: o mês destes números (o mostrado na tela). */
  mes: string
  encontrosRealizados: number
  encontrosCancelados: number
  presencasRegistradas: number
  pessoasPresentes: number
  pessoasQueServiram: number
  convocacoes: {
    total: number
    confirmadas: number
    recusadas: number
    semResposta: number
    /** Pediram troca: com esta linha, as partes somam o total. Ausente: API anterior. */
    pediramTroca?: number
  }
  pessoasNovas: number
  /**
   * Quantas estão sumidas HOJE: só no mês atual. `null` num mês que já passou (a API não sabe quem
   * estava sumido naquele mês): a linha não aparece, nem no texto de compartilhar.
   */
  sumidas: number | null
  aniversariantesDoMes: number
  /** O Geral só vem quando teve encontro no mês; o app esconde também se vier com 0. */
  porMinisterio: ResumoPorMinisterio[]
  /** AAAA-MM: o primeiro mês com dados da comunidade ("Mês anterior" para nele). Ausente: API anterior. */
  primeiroMes?: string
}

// ------------------------------------------------------------------ regra e caminhos

/** Quantos encontros a frequência olha para trás. */
export const ENCONTROS_DA_FREQUENCIA = 8
/** Faltar a tantos encontros seguidos é estar "sumido" (a API calcula; o texto da tela usa). */
export const ENCONTROS_PARA_SUMIR = 3
/** A janela dos aniversariantes do Início. */
export const DIAS_DOS_ANIVERSARIANTES = 7

const daComunidade = (comunidadeId: string) => `/api/v1/c/${comunidadeId}`

export const CAMINHOS = {
  eu: '/api/v1/eu',
  aniversariantes: (comunidadeId: string, dias = DIAS_DOS_ANIVERSARIANTES) =>
    `${daComunidade(comunidadeId)}/aniversariantes?dias=${dias}`,
  frequencia: (comunidadeId: string, encontros = ENCONTROS_DA_FREQUENCIA) =>
    `${daComunidade(comunidadeId)}/frequencia?encontros=${encontros}`,
  frequenciaDaPessoa: (
    comunidadeId: string,
    vinculoId: string,
    encontros = ENCONTROS_DA_FREQUENCIA,
  ) =>
    `${daComunidade(comunidadeId)}/membros/${encodeURIComponent(vinculoId)}/frequencia?encontros=${encontros}`,
  /**
   * Sem `mes`, a API escolhe: o mês anterior, ou o atual para a comunidade criada neste mês. O
   * mês mostrado é sempre o `mes` da resposta. Erros 400: `mes_futuro`, `mes_antes_da_comunidade`.
   */
  resumo: (comunidadeId: string, mes: string | null) =>
    mes === null
      ? `${daComunidade(comunidadeId)}/resumo`
      : `${daComunidade(comunidadeId)}/resumo?mes=${encodeURIComponent(mes)}`,
} as const

/**
 * As ações da matriz (`@uj/dominio`, D94) e, se o pacote não as tiver (app num ramo sem a matriz
 * nova), a ação de hoje com a mesma regra. O ajuste de nome de ação é aqui; quem decide é
 * `funcionalidades/frequencia/permissoes.ts`.
 */
export const ACOES_DA_MATRIZ = {
  /** Qualquer membro ativo. */
  aniversario: { nova: ['aniversario', 'ver'], igual: ['comunidade', 'ler'] },
  /** A organização, o líder do ministério da pessoa e a própria pessoa. */
  frequencia: { nova: ['frequencia', 'ver'], igual: ['presenca', 'ler'] },
  /** Só a organização (nível 20 ou mais). */
  resumo: { nova: ['resumo', 'ver'], igual: ['relatorio', 'ler'] },
} as const
