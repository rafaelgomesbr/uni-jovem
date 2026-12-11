/* eslint-disable no-restricted-syntax -- opacidade aqui é o fundo revelado pelo gesto, animação e não estado (D65) */
import { DESLIZAR, ESPACO, RAIO, RITMO } from '@uj/tokens'
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { Pressable, StyleSheet, View, type LayoutChangeEvent } from 'react-native'
import {
  GestureDetector,
  GestureHandlerRootView,
  usePanGesture,
} from 'react-native-gesture-handler'
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import { useIdioma } from '@/i18n'
import { juntarFrases } from '@/utilidades/frases'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { Botao, ParDeBotoes } from './Botao'
import { decisaoDoDeslize, limitarArrasto, repousoDaDecisao } from './decisaoDoDeslize'
import type { NoDeView } from './foco'
import { Icone } from './Icone'
import { ALVO } from './medidas'
import { Texto } from './Texto'
import { ProvedorDeSuperficie, sombra, useTema } from './tema'

export interface PropsDoDeslizarParaResponder {
  /** O que se responde: "Louvor, sábado 28". */
  titulo: string
  /** Data, local, "Aguardando sua resposta" (em `meta` suave). */
  descricao?: string
  /** Um chip da situação, ao lado do texto (use `Chip situacao="aguardando"`). */
  extra?: ReactNode
  /**
   * Coluna à esquerda do conteúdo (a hora, na Agenda do dia, D79): a linha que pede resposta
   * tem o MESMO esqueleto da linha comum, e os botões ficam na coluna do título.
   */
  inicio?: ReactNode
  aoAceitar: () => void
  aoRecusar: () => void
  /** O texto do botão e do fundo que o gesto revela ("Aceitar"). */
  rotuloDeAceitar?: string
  /** "Não posso ir". */
  rotuloDeRecusar?: string
  /** Sem internet, por exemplo: nada responde. Diga o `motivo` em palavras. */
  desabilitado?: boolean
  motivo?: string
  /**
   * A resposta que já valeu: "aceita" troca o botão por "Aceito" com o check, até a linha recolher.
   * De volta a `null` (a pessoa desfez), a linha responde de novo.
   */
  resposta?: 'aceita' | 'recusada' | null
  /** Toque no título abre o detalhe. */
  aoPressionar?: () => void
  /** O par de respostas, para quem precisa saber onde ele está na tela (o passeio). */
  refDasRespostas?: Ref<NoDeView>
}

const semAcao = () => undefined

/**
 * A linha de uma convocação que se responde (direção A, D65; padrão 5.4 do UX): "Aceitar" e
 * "Não posso ir" SEMPRE visíveis como botões, e o deslizar como atalho de quem tem três
 * pendências. NUNCA é o único caminho.
 *
 * - Para a direita: o fundo `aceitarFundo` aparece com o ícone de check e a PALAVRA "Aceitar"
 *   (cor nunca é o único sinal). Soltando além de 40% da largura, aceita (`aoAceitar`), e a
 *   tela mostra o `mostrarDesfazer`.
 * - Para a esquerda: abre o fundo `recusarFundo` com o botão "Não posso ir". Só envia se a
 *   pessoa tocar nele: recusar custa mais caro de errar.
 * - Reduzir movimento: o gesto continua, a linha vai e volta sem transição.
 * - Leitor de tela: o título expõe as ações "Aceitar" e "Não posso ir" (VoiceOver e TalkBack),
 *   e os botões visíveis seguem focáveis.
 *
 * Usa `react-native-gesture-handler` e Reanimated. O componente traz o próprio
 * `GestureHandlerRootView`, então funciona em qualquer ponto da árvore.
 */
export function DeslizarParaResponder({
  titulo,
  descricao,
  extra,
  inicio,
  aoAceitar,
  aoRecusar,
  rotuloDeAceitar: aceitarPedido,
  rotuloDeRecusar: recusarPedido,
  desabilitado = false,
  motivo,
  resposta = null,
  aoPressionar,
  refDasRespostas,
}: PropsDoDeslizarParaResponder) {
  const { cores, elevacao } = useTema()
  const { t } = useIdioma()
  const rotuloDeAceitar = aceitarPedido ?? t('Aceitar')
  const rotuloDeRecusar = recusarPedido ?? t('Não posso ir')
  const { reduzirMovimento, aumentarContraste, reduzirTransparencia } =
    usePreferenciasDeAcessibilidade()
  const x = useSharedValue(0)
  const largura = useSharedValue(1)
  const aberta = useSharedValue(false)
  const [respondida, setRespondida] = useState(false)
  const respondidaRef = useRef(false)
  // Desfez: a linha que ainda está à vista volta a responder.
  const [respostaDeAntes, setRespostaDeAntes] = useState(resposta)
  if (resposta !== respostaDeAntes) {
    setRespostaDeAntes(resposta)
    if (resposta === null) setRespondida(false)
  }
  useEffect(() => {
    if (resposta === null) respondidaRef.current = false
  }, [resposta])

  function aceitar() {
    // Só uma resposta por linha: o gesto e o botão não se somam.
    if (respondidaRef.current) return
    respondidaRef.current = true
    setRespondida(true)
    aoAceitar()
  }
  function aceitarDepois() {
    setTimeout(aceitar, reduzirMovimento ? 0 : DESLIZAR.atrasoDoAceite)
  }
  function recusar() {
    if (respondidaRef.current) return
    respondidaRef.current = true
    setRespondida(true)
    aoRecusar()
  }

  const duracao = reduzirMovimento ? 0 : DESLIZAR.duracao
  const pan = usePanGesture({
    testID: 'deslizar-para-responder',
    enabled: !desabilitado && !respondida,
    // Quase na horizontal e mais de 8 pt para valer; subir ou descer logo cede à rolagem.
    activeOffsetX: [-DESLIZAR.inicio.distancia, DESLIZAR.inicio.distancia],
    failOffsetY: [-DESLIZAR.inicio.cancelaNaVertical, DESLIZAR.inicio.cancelaNaVertical],
    onUpdate: (e) => {
      'worklet'
      const base = aberta.value ? -largura.value * DESLIZAR.aberturaDaEsquerda : 0
      x.set(limitarArrasto(base + e.translationX, largura.value))
    },
    onDeactivate: () => {
      'worklet'
      const decisao = decisaoDoDeslize(x.value, largura.value)
      x.set(
        withTiming(repousoDaDecisao(decisao, largura.value), {
          duration: duracao,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
          reduceMotion: ReduceMotion.Never,
        }),
      )
      aberta.set(decisao === 'revelar')
      if (decisao === 'aceitar') scheduleOnRN(aceitarDepois)
    },
  })

  const estiloDaFrente = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }))
  const estiloDoFundoDeAceitar = useAnimatedStyle(() => ({ opacity: x.value > 4 ? 1 : 0 }))
  const estiloDoFundoDeRecusar = useAnimatedStyle(() => ({ opacity: x.value < -4 ? 1 : 0 }))

  // Parada, a linha é o mesmo tom quieto dos cartões; arrastada, fica opaca e cobre o fundo.
  const estiloDoFundoOpaco = useAnimatedStyle(() => ({ opacity: Math.abs(x.value) > 4 ? 1 : 0 }))

  function medir(e: LayoutChangeEvent) {
    largura.set(e.nativeEvent.layout.width)
  }
  function fechar() {
    x.set(withTiming(0, { duration: duracao, reduceMotion: ReduceMotion.Never }))
    aberta.set(false)
  }

  const acoesDeAcessibilidade = desabilitado
    ? []
    : [
        { name: 'aceitar', label: rotuloDeAceitar },
        { name: 'recusar', label: rotuloDeRecusar },
      ]

  return (
    <GestureHandlerRootView>
      <ProvedorDeSuperficie superficie="cartao">
        <View
          testID="linha-de-resposta"
          onLayout={medir}
          style={{
            borderRadius: RAIO.cartao,
            overflow: 'hidden',
            backgroundColor:
              aumentarContraste || reduzirTransparencia ? cores.superficie : cores.quieto,
            ...(aumentarContraste ? { borderWidth: 2, borderColor: cores.texto } : {}),
            ...sombra(elevacao.quieto),
          }}
        >
          {/* Os fundos revelados pelo gesto são enfeite do dedo: os botões visíveis e as ações do título cobrem tudo. */}
          <Animated.View
            testID="fundo-de-aceitar"
            pointerEvents="none"
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
            style={[
              {
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                backgroundColor: cores.aceitarFundo,
                flexDirection: 'row',
                alignItems: 'center',
                gap: ESPACO.e8,
                paddingHorizontal: ESPACO.e16,
              },
              estiloDoFundoDeAceitar,
            ]}
          >
            <Icone nome="check" cor={cores.sucesso} tamanho={20} peso="forte" />
            <Texto variante="rotulo">{rotuloDeAceitar}</Texto>
          </Animated.View>
          <Animated.View
            testID="fundo-de-recusar"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              {
                position: 'absolute',
                left: 0,
                right: 0,
                top: 0,
                bottom: 0,
                backgroundColor: cores.recusarFundo,
                alignItems: 'flex-end',
                justifyContent: 'center',
                paddingHorizontal: ESPACO.e16,
              },
              estiloDoFundoDeRecusar,
            ]}
          >
            <Pressable
              testID="revelado-recusar"
              accessible={false}
              importantForAccessibility="no-hide-descendants"
              disabled={desabilitado}
              onPress={() => {
                fechar()
                recusar()
              }}
              style={{ minHeight: ALVO, minWidth: ALVO, justifyContent: 'center' }}
            >
              <Texto variante="rotulo" cor="erro">
                {rotuloDeRecusar}
              </Texto>
            </Pressable>
          </Animated.View>

          <GestureDetector gesture={pan}>
            <Animated.View
              testID="frente-da-resposta"
              style={[
                {
                  padding: RITMO.recuoDoCartao,
                  gap: ESPACO.e8,
                },
                estiloDaFrente,
              ]}
            >
              <Animated.View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: cores.superficie },
                  estiloDoFundoOpaco,
                ]}
              />
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e12 }}>
                {inicio}
                <View style={{ flex: 1, gap: ESPACO.e16 }}>
                  {/* O `extra` (chip da situação, "Você: Louvor") fica FORA do botão do título: o rótulo
                  do botão esconde os filhos, e a situação é lida como o que ela é, um item à parte. */}
                  <View style={{ gap: ESPACO.e6 }}>
                    <Pressable
                      accessibilityRole={aoPressionar ? 'button' : 'text'}
                      accessibilityLabel={juntarFrases([titulo, descricao])}
                      accessibilityActions={acoesDeAcessibilidade}
                      onAccessibilityAction={(e) => {
                        if (e.nativeEvent.actionName === 'aceitar') aceitar()
                        if (e.nativeEvent.actionName === 'recusar') recusar()
                      }}
                      disabled={!aoPressionar}
                      onPress={aoPressionar}
                      style={{
                        minHeight: ALVO,
                        justifyContent: inicio ? 'flex-start' : 'center',
                        gap: ESPACO.e2,
                      }}
                    >
                      <Texto variante="secao">{titulo}</Texto>
                      {descricao ? (
                        <Texto variante="corpo" cor="textoSuave">
                          {descricao}
                        </Texto>
                      ) : null}
                    </Pressable>
                    {extra}
                  </View>
                  <View ref={refDasRespostas} collapsable={false}>
                    <ParDeBotoes larguraMinima={150}>
                      <Botao
                        titulo={rotuloDeRecusar}
                        variante="secundario"
                        tamanho="medio"
                        desabilitado={desabilitado || respondida}
                        {...(desabilitado && motivo ? { dica: motivo } : {})}
                        aoPressionar={recusar}
                      />
                      {resposta === 'aceita' ? (
                        <Botao titulo={t('Aceito')} variante="feito" aoPressionar={semAcao} />
                      ) : (
                        <Botao
                          titulo={rotuloDeAceitar}
                          variante="primario"
                          tamanho="medio"
                          desabilitado={desabilitado || respondida}
                          {...(desabilitado && motivo ? { dica: motivo } : {})}
                          aoPressionar={aceitar}
                        />
                      )}
                    </ParDeBotoes>
                  </View>
                  {desabilitado && motivo ? (
                    <View
                      style={{ flexDirection: 'row', gap: ESPACO.e6, alignItems: 'flex-start' }}
                    >
                      <Icone nome="cadeado" cor={cores.textoSuave} tamanho={14} />
                      <Texto variante="legenda" cor="textoSuave" style={{ flex: 1 }}>
                        {motivo}
                      </Texto>
                    </View>
                  ) : null}
                </View>
              </View>
            </Animated.View>
          </GestureDetector>
        </View>
      </ProvedorDeSuperficie>
    </GestureHandlerRootView>
  )
}
