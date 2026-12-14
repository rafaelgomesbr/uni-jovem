import type { Widget } from 'expo-widgets'

import type { QuadroParaResponder } from './conteudo'

/** Web: sem tela de início de celular (o quadro de verdade está nos arquivos `.ios` e `.android`). */
const semWidget: Pick<Widget<QuadroParaResponder>, 'updateSnapshot' | 'updateTimeline'> = {
  updateSnapshot: () => undefined,
  updateTimeline: () => undefined,
}

export default semWidget
