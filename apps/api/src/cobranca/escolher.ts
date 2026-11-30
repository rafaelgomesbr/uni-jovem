import type { Config } from '../config.ts'
import { gatewayAsaas } from './asaas.ts'
import type { GatewayDePagamento, NomeDoGateway } from './gateway.ts'
import { gatewaySimulado } from './simulado.ts'

/** O gateway pelo nome gravado em `uj.configuracao_da_cobranca.gateway`. */
export function escolherGateway(
  nome: NomeDoGateway,
  config: Pick<Config, 'URL_PUBLICA' | 'GATEWAY_AVISO_SEGREDO' | 'UJ_AMBIENTE'>,
): GatewayDePagamento {
  return nome === 'asaas'
    ? gatewayAsaas()
    : gatewaySimulado({
        urlPublica: config.URL_PUBLICA,
        segredoDoAviso: config.GATEWAY_AVISO_SEGREDO,
        ambiente: config.UJ_AMBIENTE,
      })
}
