/* eslint-disable no-restricted-syntax -- opacidade aqui é o fundo da linha que está no ar, animação e não estado */
import { ESPACO, RAIO } from '@uj/tokens'
import { useLayoutEffect, useRef } from 'react'
import { Platform, View, type ViewStyle } from 'react-native'
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler'
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { BotoesDeOrdem } from './BotoesDeOrdem'
import { ALVO } from './medidas'
import { destinoDoArrasto, folgaDaVizinha } from './ordemDoArrasto'
import { Texto } from './Texto'
import { useTema } from './tema'

export interface ItemParaOrdenar {
  id: string
  titulo: string
  /** Uma linha curta embaixo do nome ("15 min"). */
  apoio?: string
}

interface PropsDaListaParaOrdenar {
  itens: readonly ItemParaOrdenar[]
  aoMover: (de: number, para: number) => void
}

/** A página não rola quando o dedo está na alça (na web, o navegador decide pelo `touch-action`). */
const SEM_ROLAGEM =
  Platform.OS === 'web' ? ({ touchAction: 'none', cursor: 'grab' } as unknown as ViewStyle) : null

/**
 * A caixa do gesto tem a altura das linhas. `flex: 0` na web vira base zero, e o que vem depois da
 * lista subia para cima da primeira linha (visto no navegador, 11/12/2026).
 */
const ALTURA_DAS_LINHAS: ViewStyle = { flexGrow: 0, flexShrink: 0, flexBasis: 'auto' }

/** Nenhuma linha no ar. */
const PARADA = -1

/**
 * Lista curta para mudar a ordem (pedido do dono, 11/12/2026): uma linha por item, com a alça de
 * arrastar à esquerda e os botões Subir e Descer SEMPRE à vista à direita. Arrastar é atalho:
 * quem não arrasta (leitor de tela, teclado, mão trêmula) faz tudo pelos botões. O gesto só
 * começa na alça, para a tela continuar rolando com o dedo em qualquer outro ponto.
 */
export function ListaParaOrdenar({ itens, aoMover }: PropsDaListaParaOrdenar) {
  const arrastada = useSharedValue(PARADA)
  const deslocamento = useSharedValue(0)
  const destino = useSharedValue(PARADA)
  const alturas = useSharedValue<number[]>([])
  const medidas = useRef<number[]>([])
  function aoMedir(indice: number, altura: number) {
    medidas.current[indice] = altura
    alturas.set([...medidas.current])
  }

  // A ordem nova chegou: as linhas já estão no lugar certo e o gesto volta ao zero no mesmo quadro.
  const ordem = itens.map((i) => i.id).join(',')
  useLayoutEffect(() => {
    arrastada.set(PARADA)
    destino.set(PARADA)
    deslocamento.set(0)
  }, [ordem, arrastada, destino, deslocamento])

  return (
    <GestureHandlerRootView testID="lista-para-ordenar" style={ALTURA_DAS_LINHAS}>
      {itens.map((item, i) => (
        <LinhaParaOrdenar
          key={item.id}
          item={item}
          indice={i}
          total={itens.length}
          arrastada={arrastada}
          deslocamento={deslocamento}
          destino={destino}
          alturas={alturas}
          aoMedir={aoMedir}
          aoMover={aoMover}
        />
      ))}
    </GestureHandlerRootView>
  )
}

function LinhaParaOrdenar({
  item,
  indice,
  total,
  arrastada,
  deslocamento,
  destino,
  alturas,
  aoMedir,
  aoMover,
}: {
  item: ItemParaOrdenar
  indice: number
  total: number
  arrastada: SharedValue<number>
  deslocamento: SharedValue<number>
  destino: SharedValue<number>
  alturas: SharedValue<number[]>
  aoMedir: (indice: number, altura: number) => void
  aoMover: (de: number, para: number) => void
}) {
  const { cores } = useTema()
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const duracao = reduzirMovimento ? 0 : 160

  const pan = usePanGesture({
    testID: `arrastar-${item.id}`,
    onActivate: () => {
      'worklet'
      arrastada.set(indice)
      destino.set(indice)
      deslocamento.set(0)
    },
    onUpdate: (e) => {
      'worklet'
      if (arrastada.value !== indice) return
      deslocamento.set(e.translationY)
      destino.set(destinoDoArrasto(indice, e.translationY, alturas.value))
    },
    onDeactivate: () => {
      'worklet'
      if (arrastada.value !== indice) return
      const para = destino.value
      if (para === indice) {
        arrastada.set(PARADA)
        destino.set(PARADA)
        deslocamento.set(0)
        return
      }
      scheduleOnRN(aoMover, indice, para)
    },
  })

  const estilo = useAnimatedStyle(() => {
    const noAr = arrastada.value === indice
    const folga =
      arrastada.value === PARADA
        ? 0
        : folgaDaVizinha(
            indice,
            arrastada.value,
            destino.value,
            alturas.value[arrastada.value] ?? 0,
          )
    return {
      zIndex: noAr ? 1 : 0,
      transform: [
        {
          translateY: noAr
            ? deslocamento.value
            : arrastada.value === PARADA
              ? 0
              : withTiming(folga, { duration: duracao, reduceMotion: ReduceMotion.Never }),
        },
      ],
    }
  })
  const estiloDoFundo = useAnimatedStyle(() => ({ opacity: arrastada.value === indice ? 1 : 0 }))

  return (
    <Animated.View
      testID={`linha-para-ordenar-${item.id}`}
      onLayout={(e) => aoMedir(indice, e.nativeEvent.layout.height)}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: ESPACO.e8,
          paddingRight: ESPACO.e16,
          paddingVertical: ESPACO.e12,
        },
        estilo,
      ]}
    >
      {/* O fundo só aparece na linha que está no ar, para ela passar por cima das outras. */}
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: ESPACO.e4,
            right: ESPACO.e4,
            borderRadius: RAIO.medio,
            borderWidth: 1,
            borderColor: cores.primaria,
            backgroundColor: cores.superficieElevada,
          },
          estiloDoFundo,
        ]}
      />
      {/* A alça é só do dedo e do mouse: o leitor de tela tem Subir e Descer. */}
      <GestureDetector gesture={pan}>
        <View
          testID={`alca-${item.id}`}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          aria-hidden
          style={[
            { width: ALVO, minHeight: ALVO, alignItems: 'center', justifyContent: 'center' },
            SEM_ROLAGEM,
          ]}
        >
          <Pontos cor={cores.textoSuave} />
        </View>
      </GestureDetector>
      <View style={{ flex: 1, gap: ESPACO.e2 }}>
        <Texto variante="tituloItem">{item.titulo}</Texto>
        {item.apoio ? <Texto variante="apoio">{item.apoio}</Texto> : null}
      </View>
      <BotoesDeOrdem
        nome={item.titulo}
        posicao={indice}
        total={total}
        aoSubir={() => aoMover(indice, indice - 1)}
        aoDescer={() => aoMover(indice, indice + 1)}
      />
    </Animated.View>
  )
}

/** A alça: seis pontos, o sinal de "segure e arraste" que os outros aplicativos usam. */
function Pontos({ cor }: { cor: string }) {
  return (
    <View style={{ gap: ESPACO.e4 }}>
      {[0, 1, 2].map((l) => (
        <View key={l} style={{ flexDirection: 'row', gap: ESPACO.e4 }}>
          {[0, 1].map((c) => (
            <View key={c} style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: cor }} />
          ))}
        </View>
      ))}
    </View>
  )
}
