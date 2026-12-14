import { Spacer, Text, VStack } from '@expo/ui/swift-ui'
import {
  accessibilityElement,
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  padding,
  shapes,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'

import type { QuadroParaResponder } from './conteudo'
import { RESPONDER_INICIAL } from './inicial'

/**
 * "Para responder" na tela de início do iPhone (D144): a convocação mais próxima que espera a
 * resposta da pessoa, com o encontro, o dia e a parte. O toque abre o encontro, onde estão Aceitar
 * e Não posso. As cores repetem as do Amanhecer porque nada de fora da função existe no widget.
 */
const ParaResponder = (p: QuadroParaResponder, env: WidgetEnvironment) => {
  'widget'
  const escuro = env.colorScheme !== 'light'
  const cor = escuro
    ? {
        ceuTopo: '#1D1650',
        ceuBase: '#0F0C26',
        texto: '#F7F4FF',
        suave: '#C8C2EA',
        rotulo: '#FFD3C4',
        botao: '#FF9272',
        sobreBotao: '#2A0E08',
      }
    : {
        ceuTopo: '#DCD4FF',
        ceuBase: '#F7F4FF',
        texto: '#1C1740',
        suave: '#544D7C',
        rotulo: '#A93312',
        botao: '#C9431F',
        sobreBotao: '#FFFFFF',
      }
  const ceu = containerBackground(
    {
      type: 'linearGradient',
      colors: [cor.ceuTopo, cor.ceuBase],
      startPoint: { x: 0.5, y: 0 },
      endPoint: { x: 0.5, y: 1 },
    },
    'widget',
  )
  const link = p.url ? [widgetURL(p.url)] : []
  const tudo = [frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]

  if (p.tipo !== 'pendente') {
    return (
      <VStack alignment="leading" spacing={4} modifiers={link.concat([ceu]).concat(tudo)}>
        <Text
          modifiers={[
            font({ size: 13, weight: 'semibold' }),
            foregroundStyle(cor.rotulo),
            lineLimit(1),
          ]}
        >
          {p.rotulo}
        </Text>
        <Spacer />
        <Text
          modifiers={[
            font({ size: 16, weight: 'bold' }),
            foregroundStyle(cor.texto),
            lineLimit(2),
            minimumScaleFactor(0.8),
          ]}
        >
          {p.vazioTitulo}
        </Text>
        <Text
          modifiers={[
            font({ size: 12.5 }),
            foregroundStyle(cor.suave),
            lineLimit(3),
            minimumScaleFactor(0.8),
          ]}
        >
          {p.vazioTexto}
        </Text>
      </VStack>
    )
  }

  return (
    <VStack
      alignment="leading"
      spacing={2}
      modifiers={link.concat([ceu, accessibilityElement('combine')]).concat(tudo)}
    >
      <Text
        modifiers={[
          font({ size: 13, weight: 'semibold' }),
          foregroundStyle(cor.rotulo),
          lineLimit(1),
        ]}
      >
        {p.rotulo}
      </Text>
      <Text
        modifiers={[
          font({ size: 19, weight: 'bold' }),
          foregroundStyle(cor.texto),
          lineLimit(2),
          minimumScaleFactor(0.75),
          padding({ top: 4 }),
        ]}
      >
        {p.titulo}
      </Text>
      <Text
        modifiers={[
          font({ size: 13, weight: 'medium' }),
          foregroundStyle(cor.texto),
          lineLimit(1),
          minimumScaleFactor(0.8),
        ]}
      >
        {p.quando}
      </Text>
      <Text
        modifiers={[
          font({ size: 12.5 }),
          foregroundStyle(cor.suave),
          lineLimit(1),
          minimumScaleFactor(0.8),
        ]}
      >
        {p.mais ? `${p.parte} · ${p.mais}` : p.parte}
      </Text>
      <Spacer />
      <Text
        modifiers={[
          font({ size: 13, weight: 'semibold' }),
          foregroundStyle(cor.sobreBotao),
          lineLimit(1),
          padding({ horizontal: 13, vertical: 7 }),
          background(cor.botao, shapes.capsule()),
        ]}
      >
        {p.acao}
      </Text>
    </VStack>
  )
}

export default createWidget('ParaResponder', ParaResponder, RESPONDER_INICIAL)
