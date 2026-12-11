import { CURVAS, ESPACO, RAIO } from '@uj/tokens'
import { useEffect, useId, type Ref } from 'react'
import { View } from 'react-native'
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg'

import { useIdioma } from '@/i18n'
import { usePreferenciasDeAcessibilidade } from '@/ui/acessibilidade'
import { Botao } from '@/ui/Botao'
import type { NoDeTexto } from '@/ui/foco'
import { ProvedorDeSuperficie, useTema } from '@/ui/tema'
import { Texto } from '@/ui/Texto'
import { soNaWeb } from '@/ui/web'
import { Vidro } from '@/ui/Vidro'

const SOL = { largura: 20, altura: 10 } as const
/** Altura da faixa da linha: o sol fica meio para fora dela, como no horizonte. */
const FAIXA = 22
const LINHA = 2

/**
 * O balão do passeio: a linha do horizonte com o sol andando (e "1 de 4" ao lado, em texto), o
 * título, uma frase, "Pular" e "Próximo".
 */
export function Balao({
  parada,
  total,
  titulo,
  texto,
  aoPular,
  aoAvancar,
  refDoTitulo,
}: {
  parada: number
  total: number
  titulo: string
  texto: string
  aoPular: () => void
  aoAvancar: () => void
  refDoTitulo: Ref<NoDeTexto>
}) {
  const { t } = useIdioma()
  return (
    <ProvedorDeSuperficie superficie="cartao">
      <View
        {...soNaWeb({ role: 'dialog', 'aria-modal': true, 'aria-label': t('Passeio pelo app') })}
        accessibilityViewIsModal
      >
        <Vidro tipo="folha" raio={RAIO.vidro} style={{ padding: ESPACO.e20, gap: ESPACO.e16 }}>
          <View style={{ gap: ESPACO.e8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
              <HorizonteDoPasseio fracao={(parada + 1) / total} />
              <Texto variante="apoio" cor="textoSuave">
                {t('{{n}} de {{total}}', { n: parada + 1, total })}
              </Texto>
            </View>
            <View style={{ gap: ESPACO.e4 }}>
              <Texto
                variante="tituloCartao"
                nivel={1}
                ref={refDoTitulo}
                {...soNaWeb({ tabIndex: -1 })}
              >
                {titulo}
              </Texto>
              <Texto variante="corpo" cor="textoSuave">
                {texto}
              </Texto>
            </View>
          </View>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: ESPACO.e12,
            }}
          >
            <Botao titulo={t('Pular')} variante="terciario" alinhado aoPressionar={aoPular} />
            <Botao
              titulo={parada === total - 1 ? t('Concluir') : t('Próximo')}
              aoPressionar={aoAvancar}
            />
          </View>
        </Vidro>
      </View>
    </ProvedorDeSuperficie>
  )
}

/** A linha e o meio sol. Decorativa: "1 de 4" diz o mesmo em texto. */
function HorizonteDoPasseio({ fracao }: { fracao: number }) {
  const { cores } = useTema()
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const id = useId().replace(/:/g, '')
  const largura = useSharedValue(0)
  const progresso = useSharedValue(0)
  // O motor de animação é um sistema externo: leva o sol até a parada de agora.
  useEffect(() => {
    progresso.set(
      reduzirMovimento
        ? fracao
        : withTiming(fracao, {
            duration: 700,
            easing: Easing.bezier(...CURVAS.entra),
            reduceMotion: ReduceMotion.Never,
          }),
    )
  }, [fracao, progresso, reduzirMovimento])
  const daLinha = useAnimatedStyle(() => ({ width: largura.value * progresso.value }))
  const doSol = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: Math.min(
          largura.value - SOL.largura,
          largura.value * progresso.value - SOL.largura / 2,
        ),
      },
    ],
  }))
  return (
    <View
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => largura.set(e.nativeEvent.layout.width)}
      style={{ flex: 1, height: FAIXA }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: FAIXA - SOL.altura / 2 - LINHA,
          height: LINHA,
          borderRadius: LINHA,
          backgroundColor: cores.separador,
        }}
      />
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: 0,
            top: FAIXA - SOL.altura / 2 - LINHA,
            height: LINHA,
            borderRadius: LINHA,
            backgroundColor: cores.destaque,
          },
          daLinha,
        ]}
      />
      <Animated.View
        style={[{ position: 'absolute', left: 0, top: FAIXA - SOL.altura * 1.5 - LINHA }, doSol]}
      >
        <Svg width={SOL.largura} height={SOL.altura}>
          <Defs>
            <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={cores.solTopo} />
              <Stop offset="1" stopColor={cores.solBase} />
            </LinearGradient>
          </Defs>
          <Path
            d={`M0 ${SOL.altura} A${SOL.altura} ${SOL.altura} 0 0 1 ${SOL.largura} ${SOL.altura} Z`}
            fill={`url(#${id})`}
          />
        </Svg>
      </Animated.View>
    </View>
  )
}
