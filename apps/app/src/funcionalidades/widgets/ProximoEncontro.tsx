import type { Widget } from 'expo-widgets'

import type { QuadroDoEncontro } from './conteudo'

/**
 * Web: não há tela de início de celular. O app chama as mesmas funções e nada acontece; o quadro
 * de verdade está em `ProximoEncontro.ios.tsx` e `ProximoEncontro.android.tsx`.
 */
const semWidget: Pick<Widget<QuadroDoEncontro>, 'updateSnapshot' | 'updateTimeline'> = {
  updateSnapshot: () => undefined,
  updateTimeline: () => undefined,
}

export default semWidget
