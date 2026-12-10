import type { Ciclo } from './precos.ts'

/**
 * O gateway de pagamento fica atrás desta interface (ADR 0011): o simulado (`simulado.ts`) para
 * o protótipo e os testes, e o Asaas (`asaas.ts`) para cobrar de verdade (D107).
 * Qual está em uso é a coluna `gateway` de `uj.configuracao_da_cobranca` (uma fonte só).
 */

export interface PedidoDeCobranca {
  comunidadeId: string
  /** Nome da igreja, para a descrição da cobrança no gateway. */
  nomeDaComunidade: string
  valorEmCentavos: number
  ciclo: Ciclo
  vencimento: Date
  /** Mesmo valor = o gateway não cria duas cobranças (a tarefa pode rodar de novo). */
  chaveDeIdempotencia: string
}

export interface CobrancaCriada {
  idExterno: string
  /** O link que vai no e-mail ao admin (fora do app). */
  link: string
  /** SHA-256 do token do link, quando o link é nosso (gateway simulado); senão null. */
  tokenHash: Buffer | null
}

/** O que a página de assinatura manda ao gateway quando a igreja confirma quem paga. */
export interface PedidoDePagamento {
  /** Id da nossa cobrança: é a referência externa, para abrir duas vezes não criar dois. */
  cobrancaId: string
  comunidadeId: string
  descricao: string
  valorEmCentavos: number
  vencimento: Date
  pagador: {
    nome: string
    /** CPF ou CNPJ sem pontuação. Só existe a caminho do gateway: nunca é gravado aqui. */
    documento?: string
    /** O cliente que o gateway já conhece (quem pagou a cobrança anterior). */
    clienteExterno?: string
  }
}

export interface PagamentoAberto {
  /** Identificador do pagamento no gateway: passa a ser o `id_externo` da cobrança. */
  idExterno: string
  /** A página do gateway onde a igreja paga (Pix, boleto ou cartão). */
  link: string
  clienteExterno: string
}

/** O que importa de um aviso já conferido. O corpo bruto nunca sai daqui nem vai ao banco. */
export interface AvisoConferido {
  /** Identificador do aviso no gateway: a idempotência (o mesmo aviso não paga duas vezes). */
  idExterno: string
  /** `pagamento_confirmado` paga; os demais ficam registrados e ignorados. */
  tipo: string
  /** Identificador externo da cobrança a que o aviso se refere. */
  cobrancaIdExterno: string
  /** Quanto o gateway diz ter recebido; null ou ausente = não informou (o simulado). */
  valorEmCentavos?: number | null
  /**
   * Id da NOSSA cobrança que o gateway devolve como referência externa: acha a cobrança quando o
   * identificador do pagamento ainda não foi gravado aqui. Null ou ausente = sem referência.
   */
  referencia?: string | null
}

export interface GatewayDePagamento {
  readonly nome: 'simulado' | 'asaas'
  criarCobranca(pedido: PedidoDeCobranca): Promise<CobrancaCriada>
  /**
   * Só o gateway real: cria (ou reaproveita) o cliente e o pagamento quando a igreja confirma
   * quem paga na página `/assinatura/:token`.
   */
  abrirPagamento?(pedido: PedidoDePagamento): Promise<PagamentoAberto>
  /** Só o gateway real: cancela lá o pagamento de uma cobrança cancelada aqui. */
  cancelarCobranca?(idExterno: string): Promise<void>
  /**
   * Confere a autenticidade do aviso (segredo em tempo constante) e extrai os campos. Null =
   * recusado (a rota responde 401 sem dizer por quê).
   */
  conferirAviso(
    cabecalhos: Record<string, string | string[] | undefined>,
    corpo: unknown,
  ): AvisoConferido | null
}

export type NomeDoGateway = GatewayDePagamento['nome']
