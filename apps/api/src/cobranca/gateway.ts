import type { Ciclo } from './precos.ts'

/**
 * O gateway de pagamento fica atrás desta interface (ADR 0011): o protótipo usa o simulado
 * (`simulado.ts`); o Asaas (`asaas.ts`) só entra quando existir a conta, depois do piloto.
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

/** O que importa de um aviso já conferido. O corpo bruto nunca sai daqui nem vai ao banco. */
export interface AvisoConferido {
  /** Identificador do aviso no gateway: a idempotência (o mesmo aviso não paga duas vezes). */
  idExterno: string
  /** `pagamento_confirmado` paga; os demais ficam registrados e ignorados. */
  tipo: string
  /** Identificador externo da cobrança a que o aviso se refere. */
  cobrancaIdExterno: string
}

export interface GatewayDePagamento {
  readonly nome: 'simulado' | 'asaas'
  criarCobranca(pedido: PedidoDeCobranca): Promise<CobrancaCriada>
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
