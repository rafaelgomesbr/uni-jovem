import { CURVAS, MOVIMENTO_DAS_TELAS, RAIO } from '@uj/tokens'
import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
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
import { sombra, useTema } from './tema'

export interface Retangulo {
  x: number
  y: number
  largura: number
  altura: number
}

/** O caminho da gota: cobre a partida e a chegada, com uma folga de 6% de cada lado. */
export function gotaNoCaminho(de: Retangulo, para: Retangulo): { x: number; largura: number } {
  const inicio = Math.min(de.x, para.x)
  const total = Math.max(de.x + de.largura, para.x + para.largura) - inicio
  return { x: inicio + total * 0.06, largura: total * 0.88 }
}

/**
 * A gota (D119): a lente de vidro que marca o escolhido na barra de abas, nos segmentos e na
 * semana. Ao trocar, estica até cobrir os dois lugares, achatando um pouco, e assenta no novo com
 * um leve passar do ponto. Entre linhas diferentes (grade e pilha) ela troca de lugar sem esticar.
 * Decorativa: o estado de verdade está no item, com peso e cor de texto. Com "Reduzir movimento",
 * aparece direto no lugar.
 */
export function Gota({ alvo, raio = RAIO.lente }: { alvo: Retangulo; raio?: number }) {
  const { cores, elevacao } = useTema()
  const { reduzirMovimento, aumentarContraste, reduzirTransparencia } =
    usePreferenciasDeAcessibilidade()
  const anterior = useRef<Retangulo | null>(null)
  const x = useSharedValue(alvo.x)
  const largura = useSharedValue(alvo.largura)
  const escalaY = useSharedValue(1)
  const { x: alvoX, y: alvoY, largura: alvoLargura, altura: alvoAltura } = alvo

  // O motor de animação é um sistema externo: a gota parte de onde estava e vai ao item novo.
  useEffect(() => {
    const de = anterior.current
    const para: Retangulo = { x: alvoX, y: alvoY, largura: alvoLargura, altura: alvoAltura }
    anterior.current = para
    if (!de || reduzirMovimento || de.x === alvoX || de.y !== alvoY) {
      x.set(alvoX)
      largura.set(alvoLargura)
      escalaY.set(1)
      return
    }
    const { duracao, estica, assenta, achata, passa } = MOVIMENTO_DAS_TELAS.gota
    const meio = gotaNoCaminho(de, para)
    const passo = (valor: number, fracao: number) =>
      withTiming(valor, {
        duration: duracao * fracao,
        easing: Easing.bezier(...CURVAS.gota),
        reduceMotion: ReduceMotion.Never,
      })
    x.set(withSequence(passo(meio.x, estica), passo(alvoX, assenta - estica)))
    largura.set(withSequence(passo(meio.largura, estica), passo(alvoLargura, assenta - estica)))
    escalaY.set(
      withSequence(passo(achata, estica), passo(passa, assenta - estica), passo(1, 1 - assenta)),
    )
    return () => {
      cancelAnimation(x)
      cancelAnimation(largura)
      cancelAnimation(escalaY)
    }
  }, [alvoX, alvoY, alvoLargura, alvoAltura, reduzirMovimento, x, largura, escalaY])

  const estilo = useAnimatedStyle(() => ({
    left: x.value,
    width: largura.value,
    transform: [{ scaleY: escalaY.value }],
  }))
  return (
    <Animated.View
      testID="gota"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          position: 'absolute',
          top: alvoY,
          height: alvoAltura,
          borderRadius: raio,
          backgroundColor:
            reduzirTransparencia || aumentarContraste ? cores.botaoTonalOpaco : cores.lente,
          ...(aumentarContraste
            ? { borderWidth: 2, borderColor: cores.texto }
            : sombra(`inset 0px 1px 0px ${cores.vidroLuzFraca}, ${elevacao.lente}`)),
        },
        estilo,
      ]}
    />
  )
}

/** A mesma lente parada, enquanto a peça ainda não foi medida (primeiro quadro). */
export function LenteParada({ raio = RAIO.lente }: { raio?: number }) {
  const { cores } = useTema()
  const { aumentarContraste } = usePreferenciasDeAcessibilidade()
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFill,
        {
          borderRadius: raio,
          backgroundColor: cores.lente,
          ...(aumentarContraste ? { borderWidth: 2, borderColor: cores.texto } : {}),
        },
      ]}
    />
  )
}
