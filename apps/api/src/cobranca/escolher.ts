import type { Config } from '../config.ts'
import { gatewayAsaas, URL_DO_ASAAS } from './asaas.ts'
import type { GatewayDePagamento, NomeDoGateway } from './gateway.ts'
import { gatewaySimulado } from './simulado.ts'

export type ConfigDoGateway = Pick<
  Config,
  'URL_PUBLICA' | 'GATEWAY_AVISO_SEGREDO' | 'UJ_AMBIENTE' | 'ASAAS_CHAVE' | 'ASAAS_URL'
>

/** O endereço do Asaas em uso: o configurado ou, sem ele, o sandbox fora da produção. */
export function urlDoAsaas(config: Pick<Config, 'ASAAS_URL' | 'UJ_AMBIENTE'>): string {
  return (
    config.ASAAS_URL ??
    (config.UJ_AMBIENTE === 'producao' ? URL_DO_ASAAS.producao : URL_DO_ASAAS.sandbox)
  )
}

/** O gateway pelo nome gravado em `uj.configuracao_da_cobranca.gateway`. */
export function escolherGateway(
  nome: NomeDoGateway,
  config: ConfigDoGateway,
  /** Só testes: o `fetch` das chamadas ao gateway real. */
  opcoes: { buscar?: typeof fetch } = {},
): GatewayDePagamento {
  return nome === 'asaas'
    ? gatewayAsaas({
        chave: config.ASAAS_CHAVE,
        url: urlDoAsaas(config),
        urlPublica: config.URL_PUBLICA,
        segredoDoAviso: config.GATEWAY_AVISO_SEGREDO,
        ...(opcoes.buscar ? { buscar: opcoes.buscar } : {}),
      })
    : gatewaySimulado({
        urlPublica: config.URL_PUBLICA,
        segredoDoAviso: config.GATEWAY_AVISO_SEGREDO,
        ambiente: config.UJ_AMBIENTE,
      })
}
