import { traduzirAgora, type Traduzir } from '@/i18n'

import type { OperacaoNaFila } from './tipos'

const MAXIMO_NA_LISTA = 5

/**
 * Texto do diálogo antes de sair da conta ou da comunidade: mostra o que
 * ainda não foi enviado, porque sair apaga a partição deste aparelho.
 */
export function mensagemDePendencias(
  operacoes: readonly OperacaoNaFila[],
  t: Traduzir = traduzirAgora,
): string {
  const lista = operacoes
    .slice(0, MAXIMO_NA_LISTA)
    .map((o) => `• ${o.descricao}`)
    .join('\n')
  const mais =
    operacoes.length > MAXIMO_NA_LISTA
      ? `\n• ${t('e mais {{n}}', { n: operacoes.length - MAXIMO_NA_LISTA })}`
      : ''
  const cabeca = t('{{n}} alteração feita sem internet ainda não foi enviada', {
    n: operacoes.length,
    plural: '{{n}} alterações feitas sem internet ainda não foram enviadas',
  })
  const fim = t(
    'Se continuar, elas são apagadas deste aparelho. Para não perder, conecte-se e toque em Sincronizar agora, em Perfil, Mais opções, Uso sem internet, antes de sair.',
  )
  return `${cabeca}:\n${lista}${mais}\n\n${fim}`
}
