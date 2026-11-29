import { View } from 'react-native'

import type { MinisterioDoEncontro } from '@/servicos/contratoDosMinisterios'
import { Chip } from '@/ui/Chip'

/**
 * A etiqueta do ministério num encontro (ADR 0010): o nome escrito e o ícone de grupo, nunca só a
 * cor. O leitor de tela ouve "Ministério Música". Encontro Geral (sem ministério) não leva etiqueta:
 * é o comum, e mais um chip em toda linha só pesaria.
 */
export function EtiquetaDoMinisterio({
  ministerio,
}: {
  ministerio: MinisterioDoEncontro | null | undefined
}) {
  if (!ministerio) return null
  return (
    <View
      accessible
      accessibilityLabel={`Ministério ${ministerio.nome}${ministerio.arquivado ? ', arquivado' : ''}`}
      testID="etiqueta-do-ministerio"
    >
      <Chip texto={ministerio.nome} tom="neutro" icone="comunidade" />
    </View>
  )
}

/** "Ministério Música" para compor o rótulo falado de uma linha inteira. */
export function falaDoMinisterio(ministerio: MinisterioDoEncontro | null | undefined) {
  return ministerio ? `Ministério ${ministerio.nome}` : null
}
