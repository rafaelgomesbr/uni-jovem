import { ESPACO, MARGEM_DA_FOLHA, MOVIMENTO_DAS_TELAS, RAIO } from '@uj/tokens'
import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { useFecharComEsc } from './fecharComEsc'
import { ProvedorDeSuperficie, useTema } from './tema'
import { Vidro } from './Vidro'

/**
 * Quantas folhas estão abertas. É um armazenamento fora da árvore: a folha vive num `Modal`, e quem
 * recua é a raiz do app (`AppQueRecua`).
 */
let abertas = 0
const ouvintes = new Set<() => void>()
function mudarAbertas(quanto: number) {
  abertas += quanto
  for (const ouvinte of ouvintes) ouvinte()
}
function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
  }
}
const haFolha = () => abertas > 0

/**
 * A alça da folha: 40 por 5, cápsula, a 12 do topo. É só um indício de que a folha cede: nada
 * depende dela (o "Fechar" e o véu fecham sempre).
 */
export function AlcaDaFolha() {
  const { cores } = useTema()
  return (
    <View
      testID="alca-da-folha"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 40,
        height: 5,
        borderRadius: RAIO.pilula,
        backgroundColor: cores.contorno,
        alignSelf: 'center',
        marginTop: ESPACO.e12,
      }}
    />
  )
}

/**
 * A folha de vidro (D119): flutua a 8 das bordas, com canto de 40, e sobe com mola enquanto o app
 * recua um pouco atrás do véu. O toque no véu, o voltar do Android e o Esc fecham; o botão de saída
 * é de quem desenha o conteúdo. Com "Reduzir movimento", só dissolve.
 */
export function MolduraDaFolha({
  aberta,
  aoFechar,
  children,
}: {
  aberta: boolean
  aoFechar: () => void
  children: ReactNode
}) {
  const { cores } = useTema()
  const margens = useSafeAreaInsets()
  // 90% da janela, em número: '90%' mede o contêiner, que cresce com o conteúdo, e a folha ficava
  // 10% menor que o conteúdo com uma fresta de página embaixo (capturas de 22/11/2026).
  const { height: alturaDaJanela } = useWindowDimensions()
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const subida = useSharedValue(0)
  useFecharComEsc(aberta, aoFechar)

  // A raiz do app e o motor de animação são externos: recua e sobe ao abrir, volta ao fechar.
  useEffect(() => {
    if (!aberta) return
    mudarAbertas(1)
    if (reduzirMovimento) {
      subida.set(1)
    } else {
      subida.set(0)
      subida.set(
        withSpring(1, {
          damping: 21,
          stiffness: 210,
          mass: 0.9,
          reduceMotion: ReduceMotion.Never,
        }),
      )
    }
    return () => {
      mudarAbertas(-1)
      cancelAnimation(subida)
    }
  }, [aberta, reduzirMovimento, subida])

  const estilo = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - subida.value) * alturaDaJanela }],
  }))

  return (
    <Modal
      visible={aberta}
      transparent
      animationType="fade"
      // Na web, o Esc é do `useFecharComEsc` (só a folha de cima fecha); o do Modal fecharia de novo.
      {...(Platform.OS === 'web' ? {} : { onRequestClose: aoFechar })}
      statusBarTranslucent
    >
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        {/* O véu fecha ao toque, mas não é um alvo para o leitor de tela: o botão de saída é. */}
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          onPress={aoFechar}
          style={[StyleSheet.absoluteFill, { backgroundColor: cores.veu }]}
        />
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <Animated.View
            style={[
              {
                width: '100%',
                maxWidth: 560,
                alignSelf: 'center',
                paddingHorizontal: MARGEM_DA_FOLHA,
                paddingBottom: Math.max(MARGEM_DA_FOLHA, margens.bottom - ESPACO.e16),
              },
              estilo,
            ]}
          >
            <Vidro
              tipo="folha"
              raio={RAIO.folha}
              style={{ maxHeight: Math.round(alturaDaJanela * 0.9) }}
            >
              <View
                accessibilityViewIsModal
                aria-modal
                // O "esfregar com dois dedos" do VoiceOver fecha a folha como o "Fechar" fecharia.
                onAccessibilityEscape={aoFechar}
                // O conteúdo que rola não pode passar pelo canto arredondado.
                style={{ flexShrink: 1, borderRadius: RAIO.folha, overflow: 'hidden' }}
              >
                <AlcaDaFolha />
                <ProvedorDeSuperficie superficie="cartao">{children}</ProvedorDeSuperficie>
              </View>
            </Vidro>
          </Animated.View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  )
}

/**
 * A raiz do app: com uma folha aberta, recua para 95% e arredonda os cantos, atrás do véu. Com
 * "Reduzir movimento", fica parada.
 */
export function AppQueRecua({ children }: { children: ReactNode }) {
  const { cores } = useTema()
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const recuada = useSyncExternalStore(assinar, haFolha, haFolha) && !reduzirMovimento
  const progresso = useSharedValue(0)
  // O motor de animação é um sistema externo: acompanha a folha que abre e fecha.
  useEffect(() => {
    progresso.set(
      withTiming(recuada ? 1 : 0, {
        duration: MOVIMENTO_DAS_TELAS.folhaIda,
        easing: Easing.bezier(0.2, 0.8, 0.2, 1),
        reduceMotion: ReduceMotion.Never,
      }),
    )
  }, [recuada, progresso])
  const estilo = useAnimatedStyle(() => ({
    borderRadius: progresso.value * RAIO.folha,
    transform: [{ translateY: -6 * progresso.value }, { scale: 1 - 0.05 * progresso.value }],
  }))
  return (
    <View style={{ flex: 1, backgroundColor: cores.palco }}>
      <Animated.View
        style={[{ flex: 1, overflow: 'hidden', backgroundColor: cores.fundo }, estilo]}
      >
        {children}
      </Animated.View>
    </View>
  )
}
