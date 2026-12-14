import { BARRA_DE_ABAS } from '@uj/tokens'
import { useId } from 'react'
import { Pressable, View } from 'react-native'
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { Texto } from './Texto'
import { useTema } from './tema'

/** Lado do disco do sol e quanto ele sobe acima da cápsula (D126, protótipo da versão C). */
const DISCO = 60
const SUBIDA = 18

interface PropsDoBotaoNovo {
  rotulo: string
  /** O que o leitor de tela ouve: "Novo: o que você quer fazer?". */
  nomeAcessivel: string
  aoPressionar: () => void
}

/**
 * O botão do meio da barra (D126): o sol nascendo, com a palavra "Novo" escrita nele. Diz o
 * propósito do app (marcar e chamar gente), não um "+" solto. Ocupa 68 de largura na cápsula e o
 * disco sobe 18 acima dela; o toque cobre o disco inteiro. Sem os raios por cima (pedido do dono,
 * 14/12/2026). Ao apertar, o disco encolhe um pouco (com "Reduzir movimento", nada se mexe).
 */
export function BotaoNovo({ rotulo, nomeAcessivel, aoPressionar }: PropsDoBotaoNovo) {
  const { cores } = useTema()
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const id = `sol-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const apertado = useSharedValue(0)
  const mola = (v: number) =>
    reduzirMovimento
      ? v
      : withSpring(v, { damping: 14, stiffness: 320, reduceMotion: ReduceMotion.Never })
  const estiloDoDisco = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.06 * apertado.value }],
  }))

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
            alignItems: 'center',
            justifyContent: 'center',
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
        <Texto
          variante="aba"
          peso="forte"
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
          style={{ color: cores.textoSobreOSol, fontSize: 15 }}
        >
          {rotulo}
        </Texto>
      </Animated.View>
    </Pressable>
  )
}
