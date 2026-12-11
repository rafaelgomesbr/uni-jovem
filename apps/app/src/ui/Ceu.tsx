/* eslint-disable no-restricted-syntax -- opacidade aqui é a luz da aurora, animação e não estado (D119) */
import { CEU, MOVIMENTO_DAS_TELAS } from '@uj/tokens'
import { createContext, useContext, useEffect } from 'react'
import { StyleSheet, useWindowDimensions, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { LARGURA_MAXIMA_DO_CONTEUDO } from '@/constantes'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { comOpacidade } from './cor'
import { useTema } from './tema'

/**
 * A tela está à frente? As quatro abas ficam montadas ao mesmo tempo: só a que está à frente move o
 * sol. Quem sabe é o `EmbrulhoDaAba`; fora das abas, sempre está.
 */
export const ContextoDaTelaEmFoco = createContext(true)

/** O que a tela conta ao céu dela: onde o cartão do encontro começou (o sol nasce atrás dele). */
export const ContextoDoCeu = createContext<{ ancorar: (topo: number) => void } | null>(null)

export interface PropsDoCeu {
  /** Altura do sol, de 0 a 1; `null` quando a tela não tem sol (só a luz da aurora no alto). */
  sol: number | null
  /** Topo do cartão do encontro na tela, sem rolagem; `null` enquanto não foi medido. */
  ancora?: number | null
  /** Boas-vindas e fim do passeio: o sol grande, no centro. */
  palco?: boolean
  /** Quanto a tela rolou: o céu acompanha de leve. */
  rolagem?: SharedValue<number>
  /** Cada número novo faz o sol crescer e voltar uma vez (aceitou, concluiu). */
  pulso?: number
  /** Largura da coluna do conteúdo, quando não é a das telas (a entrada é mais estreita). */
  coluna?: number
}

interface Posicao {
  solX: number
  solY: number
  solEscala: number
  auroraY: number
  auroraEscala: number
  auroraOpacidade: number
}

/**
 * Onde o céu parou por último. Cada tela tem o seu céu (a transição leva a tela inteira), mas todos
 * partem daqui: ao trocar de aba o sol sai por cima e, ao voltar ao Início, nasce de novo, como se
 * fosse um céu só.
 */
let ultima: Posicao | null = null

/** Só para teste: o próximo céu nasce como no primeiro uso. */
export function esquecerOCeu() {
  ultima = null
}

export function posicaoDoCeu({
  sol,
  ancora,
  palco,
  largura,
  topoSeguro,
  coluna: larguraDaColuna = LARGURA_MAXIMA_DO_CONTEUDO + 40,
}: {
  sol: number | null
  ancora: number | null
  palco: boolean
  largura: number
  topoSeguro: number
  coluna?: number
}): Posicao {
  const { sol: s, aurora, fora, palco: p } = CEU
  // Na web larga o sol acompanha a coluna do conteúdo, e não a borda da janela.
  const coluna = Math.min(largura, larguraDaColuna)
  const direitaDaColuna = (largura + coluna) / 2
  const solX = direitaDaColuna - s.direita - s.lado
  const altura = sol ?? 1
  if (palco) {
    return {
      solX: largura / 2 - s.lado / 2,
      solY: topoSeguro + p.topo + (1 - altura) * p.descida,
      solEscala: p.escala,
      auroraY: p.aurora,
      auroraEscala: p.escalaDaAurora,
      auroraOpacidade: 0.95,
    }
  }
  const topo = ancora !== null ? ancora - s.acimaDoCartao : topoSeguro + s.topoPadrao
  if (sol === null) {
    return {
      solX,
      solY: topoSeguro + s.topoPadrao + fora.sol,
      solEscala: 1,
      auroraY: fora.aurora,
      auroraEscala: 1,
      auroraOpacidade: fora.opacidade,
    }
  }
  return {
    solX,
    solY: topo + (1 - altura) * s.descida,
    solEscala: 1,
    auroraY: (1 - altura) * aurora.descida,
    auroraEscala: 1,
    auroraOpacidade: aurora.opacidadeMinima + altura * (1 - aurora.opacidadeMinima),
  }
}

/** A mesma posição com o sol ainda atrás do horizonte: de onde ele parte na abertura do app. */
function antesDeNascer(alvo: Posicao): Posicao {
  return {
    ...alvo,
    solY: alvo.solY + CEU.sol.descida,
    auroraY: alvo.auroraY + CEU.aurora.descida,
    auroraOpacidade: CEU.aurora.opacidadeMinima,
  }
}

/**
 * O céu do "Amanhecer" (D119): noite ou manhã em degradê, luz violeta, aurora e o sol, que sobe
 * conforme o encontro chega. Decorativo e fora do leitor de tela: o "Amanhã, às 16:00" do cartão
 * diz o mesmo em palavras. Com "Reduzir transparência" ou "Aumentar contraste", some e fica a cor
 * lisa do fundo; com "Reduzir movimento", aparece já no lugar.
 */
export function Ceu({ sol, ancora = null, palco = false, rolagem, pulso = 0, coluna }: PropsDoCeu) {
  const { cores } = useTema()
  const { reduzirMovimento, reduzirTransparencia, aumentarContraste } =
    usePreferenciasDeAcessibilidade()
  const emFoco = useContext(ContextoDaTelaEmFoco)
  const { width } = useWindowDimensions()
  const { top } = useSafeAreaInsets()
  const alvo = posicaoDoCeu({
    sol,
    ancora,
    palco,
    largura: width,
    topoSeguro: top,
    ...(coluna ? { coluna } : {}),
  })
  const { solX, solY, solEscala, auroraY, auroraEscala, auroraOpacidade } = alvo
  const partida = reduzirMovimento ? alvo : (ultima ?? antesDeNascer(alvo))

  const x = useSharedValue(partida.solX)
  const y = useSharedValue(partida.solY)
  const escala = useSharedValue(partida.solEscala)
  const aY = useSharedValue(partida.auroraY)
  const aEscala = useSharedValue(partida.auroraEscala)
  const aOpacidade = useSharedValue(partida.auroraOpacidade)
  const bate = useSharedValue(1)

  // O motor de animação é um sistema externo: leva o céu à posição da tela que está à frente.
  useEffect(() => {
    if (!emFoco) return
    const de = ultima
    const para: Posicao = { solX, solY, solEscala, auroraY, auroraEscala, auroraOpacidade }
    if (reduzirMovimento) {
      x.set(solX)
      y.set(solY)
      escala.set(solEscala)
      aY.set(auroraY)
      aEscala.set(auroraEscala)
      aOpacidade.set(
        withTiming(auroraOpacidade, {
          duration: MOVIMENTO_DAS_TELAS.dissolver,
          reduceMotion: ReduceMotion.Never,
        }),
      )
    } else {
      // A tela que chega à frente retoma o céu de onde a anterior o deixou.
      if (de) {
        x.set(de.solX)
        y.set(de.solY)
        escala.set(de.solEscala)
        aY.set(de.auroraY)
        aEscala.set(de.auroraEscala)
        aOpacidade.set(de.auroraOpacidade)
      }
      const doSol = {
        duration: sol === null ? CEU.duracao.foraDaTela : CEU.duracao.sol,
        easing: Easing.bezier(...CEU.curvas.sol),
        reduceMotion: ReduceMotion.Never,
      }
      const daAurora = {
        duration: CEU.duracao.aurora,
        easing: Easing.bezier(...CEU.curvas.aurora),
        reduceMotion: ReduceMotion.Never,
      }
      x.set(withTiming(solX, doSol))
      y.set(withTiming(solY, doSol))
      escala.set(withTiming(solEscala, doSol))
      aY.set(withTiming(auroraY, daAurora))
      aEscala.set(withTiming(auroraEscala, daAurora))
      aOpacidade.set(withTiming(auroraOpacidade, daAurora))
    }
    ultima = para
    return () => {
      for (const valor of [x, y, escala, aY, aEscala, aOpacidade]) cancelAnimation(valor)
    }
  }, [
    emFoco,
    sol,
    solX,
    solY,
    solEscala,
    auroraY,
    auroraEscala,
    auroraOpacidade,
    reduzirMovimento,
    x,
    y,
    escala,
    aY,
    aEscala,
    aOpacidade,
  ])

  useEffect(() => {
    if (pulso === 0 || reduzirMovimento) return
    const parte = (ate: number, fracao: number) =>
      withTiming(ate, {
        duration: CEU.duracao.pulso * fracao,
        easing: Easing.out(Easing.quad),
        reduceMotion: ReduceMotion.Never,
      })
    bate.set(withSequence(parte(1.16, 0.35), parte(0.97, 0.35), parte(1, 0.3)))
    return () => cancelAnimation(bate)
  }, [pulso, reduzirMovimento, bate])

  const estiloDaCamada = useAnimatedStyle(() => ({
    transform: [
      {
        translateY: rolagem
          ? -Math.max(0, Math.min(rolagem.value * CEU.rolagem.fator, CEU.rolagem.maximo))
          : 0,
      },
    ],
  }))
  const estiloDoSol = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { translateY: y.value }, { scale: escala.value }],
  }))
  const estiloDoDisco = useAnimatedStyle(() => ({ transform: [{ scale: bate.value }] }))
  const estiloDaAurora = useAnimatedStyle(() => ({
    opacity: aOpacidade.value,
    transform: [{ translateY: aY.value }, { scale: aEscala.value }],
  }))

  if (reduzirTransparencia || aumentarContraste) return null
  const { paradas, aurora, lua, sol: s } = CEU
  // A aurora fica sobre a coluna do conteúdo, como no protótipo: o centro dela a 70% da largura.
  const larguraDaAurora = Math.max(aurora.largura, width * 1.4)
  const esquerdaDaAurora =
    (width * (aurora.esquerda + aurora.largura / 2)) / CEU.larguraDeReferencia - larguraDaAurora / 2
  return (
    <View
      testID="ceu"
      pointerEvents="none"
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            bottom: -CEU.sangriaInferior,
            backgroundColor: cores.fundo,
            backgroundImage: `linear-gradient(180deg, ${cores.ceuTopo}, ${cores.ceuMeio} ${paradas.meio * 100}%, ${cores.fundo} ${paradas.base * 100}%)`,
          },
          estiloDaCamada,
        ]}
      >
        <View
          style={{
            position: 'absolute',
            left: lua.esquerda,
            top: lua.topo,
            width: lua.lado,
            height: lua.lado,
            backgroundImage: `radial-gradient(circle closest-side, ${cores.brilhoVioleta}, ${comOpacidade(cores.brilhoVioleta, 0)})`,
          }}
        />
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: Math.round(esquerdaDaAurora),
              top: aurora.topo,
              width: Math.round(larguraDaAurora),
              height: aurora.altura,
              backgroundImage: `radial-gradient(ellipse closest-side, ${cores.brilhoAurora}, ${cores.brilhoRosa} ${aurora.paradaDaRosa * 100}%, ${comOpacidade(cores.brilhoRosa, 0)})`,
            },
            estiloDaAurora,
          ]}
        />
        <Animated.View
          testID="sol-do-ceu"
          style={[
            {
              position: 'absolute',
              left: 0,
              top: 0,
              width: s.lado,
              height: s.lado,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundImage:
                'radial-gradient(circle closest-side, rgba(255,196,140,0.5), rgba(255,140,104,0.2) 55%, rgba(255,140,104,0))',
            },
            estiloDoSol,
          ]}
        >
          <Animated.View
            style={[
              {
                width: s.lado - 2 * s.recuoDoDisco,
                height: s.lado - 2 * s.recuoDoDisco,
                borderRadius: (s.lado - 2 * s.recuoDoDisco) / 2,
                backgroundColor: cores.solMeio,
                backgroundImage: `linear-gradient(180deg, ${cores.solTopo}, ${cores.solMeio} 48%, ${cores.solBase})`,
              },
              estiloDoDisco,
            ]}
          />
        </Animated.View>
      </Animated.View>
    </View>
  )
}
