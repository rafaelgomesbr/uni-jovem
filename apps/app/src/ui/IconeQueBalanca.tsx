import { MOVIMENTO_DAS_TELAS } from '@uj/tokens'
import { useEffect } from 'react'
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { Icone, type NomeDoIcone } from './Icone'

/**
 * O sino que balança uma vez quando o lembrete sai (D119). Decorativo: o botão diz o mesmo em
 * palavras. Com "Reduzir movimento", o ícone fica parado.
 */
export function IconeQueBalanca({
  nome,
  cor,
  tamanho,
}: {
  nome: NomeDoIcone
  cor: string
  tamanho: number
}) {
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const giro = useSharedValue(0)
  // O motor de animação é um sistema externo: começa ao montar e para ao sair.
  useEffect(() => {
    if (reduzirMovimento) return
    const { passo, angulos } = MOVIMENTO_DAS_TELAS.sinoBalanca
    giro.set(
      withSequence(
        ...angulos.map((graus) =>
          withTiming(graus, {
            duration: passo,
            easing: Easing.inOut(Easing.quad),
            reduceMotion: ReduceMotion.Never,
          }),
        ),
      ),
    )
    return () => cancelAnimation(giro)
  }, [reduzirMovimento, giro])
  const estilo = useAnimatedStyle(() => ({ transform: [{ rotate: `${giro.value}deg` }] }))
  return (
    <Animated.View style={estilo}>
      <Icone nome={nome} cor={cor} tamanho={tamanho} />
    </Animated.View>
  )
}
