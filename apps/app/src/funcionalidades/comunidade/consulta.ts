import { valeEmSoConsulta, type Acao, type Recurso } from '@uj/dominio'

/**
 * ADR 0011: o que continua valendo numa comunidade só para consulta. Ponto ÚNICO do app para essa
 * regra: a matriz da interface (`permissoes.ts`), as telas e o teste de paridade leem daqui, e
 * daqui a pergunta vai à fonte de verdade, `valeEmSoConsulta` de `@uj/dominio` (a mesma que a API
 * usa para recusar com 409). Nenhuma lista de ações mora no app.
 *
 * A única coisa que o app soma é a regra do MÉTODO que a API aplica: pedido GET nunca é recusado
 * por só consulta, mesmo quando a porta da rota é uma ação `ver_*` (ver o código da comunidade,
 * ver o contato de alguém). No app não há método, então `ver_*` conta como leitura aqui.
 */

/** Ação que a API serve por GET (só mostra), mesmo sem estar entre as leituras da matriz. */
function servidaPorLeitura(acao: string): boolean {
  return acao.startsWith('ver_')
}

/** A ação continua valendo com a comunidade só para consulta? */
export function acaoContinuaNaConsulta(recurso: string, acao: string): boolean {
  return (
    servidaPorLeitura(acao) ||
    // A matriz da interface pergunta com pares soltos (texto); o domínio confere de verdade.
    valeEmSoConsulta(recurso as Recurso, acao as Acao<Recurso>)
  )
}
