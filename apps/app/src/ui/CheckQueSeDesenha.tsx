import { CURVAS, MOVIMENTO_DAS_TELAS } from '@uj/tokens'
import { useEffect } from 'react'
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'

const PathAnimado = Animated.createAnimatedComponent(Path)

/** O comprimento do traço do check, com folga: o tracejado começa escondido e se revela. */
const COMPRIMENTO = 30

/**
 * O check que se desenha quando a ação dá certo ("Davi foi lembrado", "Aceito", "Orando"). Roda uma
 * vez, ao aparecer. Decorativo: quem diz o que aconteceu é a palavra ao lado. Com "Reduzir
 * movimento", já nasce inteiro.
 */
export function CheckQueSeDesenha({ cor, tamanho = 20 }: { cor: string; tamanho?: number }) {
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const falta = useSharedValue(reduzirMovimento ? 0 : COMPRIMENTO)
  // O motor de animação é um sistema externo: começa ao montar e para ao sair.
  useEffect(() => {
    if (reduzirMovimento) return
    falta.set(
      withDelay(
        MOVIMENTO_DAS_TELAS.checkDesenhado.espera,
        withTiming(0, {
          duration: MOVIMENTO_DAS_TELAS.checkDesenhado.duracao,
          easing: Easing.bezier(...CURVAS.saida),
          reduceMotion: ReduceMotion.Never,
        }),
      ),
    )
    return () => cancelAnimation(falta)
  }, [reduzirMovimento, falta])
  const propsDoTraco = useAnimatedProps(() => ({ strokeDashoffset: falta.value }))
  return (
    <Svg
      testID="check-que-se-desenha"
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <PathAnimado
        d="M5 12.5l4.5 4.5L19 7"
        stroke={cor}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={COMPRIMENTO}
        animatedProps={propsDoTraco}
      />
    </Svg>
  )
}
