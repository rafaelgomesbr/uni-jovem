import { useEffect, useRef } from 'react'
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import { usePreferenciasDeAcessibilidade } from '@/ui/acessibilidade'
import { comOpacidade } from '@/ui/cor'
import { useTema } from '@/ui/tema'

import type { Retangulo } from './regras'

/** A sombra que escurece o resto: grande o bastante para cobrir qualquer tela a partir do alvo. */
const VEU = 4000
/** A luz escorre de um alvo ao outro, passa um pouco do ponto e volta. */
const CAMINHO = { duracao: 550, curva: [0.3, 1.15, 0.4, 1] } as const

/**
 * A luz em volta do alvo: o véu é a própria sombra dela, espalhada, então um retângulo só escurece
 * tudo e deixa o buraco com os cantos certos. Decorativa: o balão diz em palavras o que ela mostra.
 */
export function LuzDoPasseio({ luz, raio }: { luz: Retangulo; raio: number }) {
  const { cores } = useTema()
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const x = useSharedValue(luz.x)
  const y = useSharedValue(luz.y)
  const largura = useSharedValue(luz.largura)
  const altura = useSharedValue(luz.altura)
  const primeira = useRef(true)

  // O motor de animação é um sistema externo: leva a luz ao alvo da parada.
  useEffect(() => {
    const parado = reduzirMovimento || primeira.current
    primeira.current = false
    const ir = (v: number) =>
      parado
        ? v
        : withTiming(v, {
            duration: CAMINHO.duracao,
            easing: Easing.bezier(...CAMINHO.curva),
            reduceMotion: ReduceMotion.Never,
          })
    x.set(ir(luz.x))
    y.set(ir(luz.y))
    largura.set(ir(luz.largura))
    altura.set(ir(luz.altura))
  }, [luz.x, luz.y, luz.largura, luz.altura, reduzirMovimento, x, y, largura, altura])

  const estilo = useAnimatedStyle(() => ({
    left: x.value,
    top: y.value,
    width: largura.value,
    height: altura.value,
  }))
  return (
    <Animated.View
      testID="luz-do-passeio"
      pointerEvents="none"
      aria-hidden
      style={[
        {
          position: 'absolute',
          borderRadius: raio,
          boxShadow: [
            `0px 0px 0px ${VEU}px ${cores.veuDoPasseio}`,
            '0px 0px 0px 2px rgba(255,255,255,0.85)',
            `0px 0px 34px 6px ${comOpacidade(cores.solBase, 0.55)}`,
          ].join(', '),
        },
        estilo,
      ]}
    />
  )
}
