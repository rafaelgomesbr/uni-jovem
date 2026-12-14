import { BARRA_DE_ABAS } from '@uj/tokens'
import { useEffect, useId } from 'react'
import { AppState, Pressable, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { useTema } from './tema'

/** Lado do disco do sol e quanto ele sobe acima da cápsula (D126, protótipo da versão C). */
const DISCO = 60
const SUBIDA = 18

/** Quanto tempo o sol fica parado entre uma tremidinha e outra (D145: "4 ou 5 segundos"). */
export const PAUSA_ENTRE_PULSOS = 4500

/**
 * A tremidinha de balão cheio de água: achata, estica, achata de novo cada vez menos e para.
 * Cada par é [deformação, duração em ms]; deformação positiva é o sol mais largo e mais baixo.
 */
const TREMIDA: readonly (readonly [number, number])[] = [
  [1, 150],
  [-0.7, 170],
  [0.4, 150],
  [-0.18, 140],
  [0, 140],
]
export const DURACAO_DO_PULSO = TREMIDA.reduce((soma, [, ms]) => soma + ms, 0)
const DEFORMACAO = 0.09

interface PropsDoBotaoNovo {
  /** O que o leitor de tela ouve: "Novo: o que você quer fazer?". */
  nomeAcessivel: string
  aoPressionar: () => void
}

/**
 * O botão do meio da barra (D126, D145): o sol nascendo, sem palavra escrita. O sinal de que ali
 * se toca é o próprio sol, que de tempo em tempo dá uma tremidinha, como um balão cheio de água
 * apoiado na barra, e fica uns 4,5 s parado. Só pulsa com o app aberto na frente; com "Reduzir
 * movimento", fica parado. Ocupa 68 de largura na cápsula e o disco sobe 18 acima dela; o toque
 * cobre o disco inteiro. Ao apertar, o disco encolhe um pouco.
 *
 * Desempenho: entre uma tremidinha e outra não roda nada. Um temporizador acorda a cada 5,3 s e
 * dispara 0,75 s de animação que mexe só a escala do disco na thread de interface, sem renderizar
 * de novo nem redesenhar o sol. Uma animação em laço com espera rodaria quadro a quadro também
 * na pausa, por isso não é usada aqui.
 */
export function BotaoNovo({ nomeAcessivel, aoPressionar }: PropsDoBotaoNovo) {
  const { cores } = useTema()
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const id = `sol-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const apertado = useSharedValue(0)
  const tremida = useSharedValue(0)

  useEffect(() => {
    if (reduzirMovimento) return
    let relogio: ReturnType<typeof setInterval> | undefined
    const tremer = () =>
      tremida.set(
        withSequence(
          ...TREMIDA.map(([valor, ms]) =>
            withTiming(valor, {
              duration: ms,
              easing: Easing.inOut(Easing.sin),
              reduceMotion: ReduceMotion.Never,
            }),
          ),
        ),
      )
    const parar = () => {
      if (relogio) clearInterval(relogio)
      relogio = undefined
      cancelAnimation(tremida)
      tremida.set(0)
    }
    // A pausa vem antes: o sol não se mexe no instante em que a tela abre.
    const comecar = () => {
      parar()
      relogio = setInterval(tremer, PAUSA_ENTRE_PULSOS + DURACAO_DO_PULSO)
    }
    if (AppState.currentState !== 'background') comecar()
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') comecar()
      else parar()
    })
    return () => {
      assinatura.remove()
      parar()
    }
  }, [tremida, reduzirMovimento])

  const mola = (v: number) =>
    reduzirMovimento
      ? v
      : withSpring(v, { damping: 14, stiffness: 320, reduceMotion: ReduceMotion.Never })
  // Apoiado pela base: alarga e baixa, depois afina e sobe, como água balançando dentro.
  const estiloDoDisco = useAnimatedStyle(() => {
    const aperto = 1 - 0.06 * apertado.value
    const d = DEFORMACAO * tremida.value
    return {
      transform: [{ scaleX: aperto * (1 + d) }, { scaleY: aperto * (1 - d) }],
    }
  })

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nomeAcessivel}
      onPress={aoPressionar}
      onPressIn={() => apertado.set(mola(1))}
      onPressOut={() => apertado.set(mola(0))}
      hitSlop={{ top: SUBIDA, bottom: 0, left: 0, right: 0 }}
      style={{
        width: BARRA_DE_ABAS.larguraDoNovo,
        alignSelf: 'stretch',
        alignItems: 'center',
      }}
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: -SUBIDA,
            width: DISCO,
            height: DISCO,
            borderRadius: DISCO / 2,
            transformOrigin: 'bottom',
            boxShadow: `0px 0px 0px 5px ${cores.brilhoAurora.replace(/[\d.]+\)$/, '0.2)')}, 0px 12px 22px -8px rgba(255,123,94,0.75)`,
          },
          estiloDoDisco,
        ]}
      >
        <View style={{ position: 'absolute', top: 0, left: 0 }} pointerEvents="none">
          <Svg width={DISCO} height={DISCO}>
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={cores.solTopo} />
                <Stop offset="0.48" stopColor={cores.solMeio} />
                <Stop offset="1" stopColor={cores.solBase} />
              </LinearGradient>
            </Defs>
            <Circle cx={DISCO / 2} cy={DISCO / 2} r={DISCO / 2} fill={`url(#${id})`} />
          </Svg>
        </View>
      </Animated.View>
    </Pressable>
  )
}
