import { Capsule, Circle, HStack, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui'
import {
  accessibilityElement,
  accessibilityLabel,
  background,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  offset,
  opacity,
  padding,
  shapes,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'

import type { QuadroDoEncontro } from './conteudo'
import { QUADRO_INICIAL } from './inicial'

/**
 * "Próximo encontro" na tela de início do iPhone (D144, protótipo `amanhecer-c`, "Fora do app"):
 * o mesmo céu e o mesmo sol do cartão do Início. Pequeno: quando, a hora, o encontro e a sua parte.
 * Médio: a coluna da direita com quem confirmou (quem lidera) ou as músicas. Na tela bloqueada, uma
 * linha só. O toque abre o encontro.
 *
 * A função marcada com 'widget' roda fora do app, num ambiente à parte: nada de fora dela existe
 * lá dentro (nem constantes deste arquivo, nem tokens). Por isso as cores do Amanhecer estão
 * repetidas aqui, com os mesmos valores de `@uj/tokens` (céu, sol, aurora, texto, coral).
 */
const ProximoEncontro = (p: QuadroDoEncontro, env: WidgetEnvironment) => {
  'widget'
  const escuro = env.colorScheme !== 'light'
  const cor = escuro
    ? {
        ceuTopo: '#1D1650',
        ceuBase: '#0F0C26',
        texto: '#F7F4FF',
        suave: '#C8C2EA',
        rotulo: '#FFD3C4',
        verde: '#86E5B8',
        coral: '#FFB59E',
        botao: '#FF9272',
        sobreBotao: '#2A0E08',
        trilho: 'rgba(255,255,255,0.14)',
        sol: ['#FFE7B8', '#FFB27C', '#FF8A66'],
        aurora: '#FF705C',
      }
    : {
        ceuTopo: '#DCD4FF',
        ceuBase: '#F7F4FF',
        texto: '#1C1740',
        suave: '#544D7C',
        rotulo: '#A93312',
        verde: '#116B42',
        coral: '#A93312',
        botao: '#C9431F',
        sobreBotao: '#FFFFFF',
        trilho: 'rgba(92,74,190,0.14)',
        sol: ['#FFE2A6', '#FFAE78', '#FF7B5E'],
        aurora: '#FF9270',
      }
  const familia = env.widgetFamily ?? 'systemSmall'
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

  // Tela bloqueada: o sistema pinta; só texto.
  if (familia === 'accessoryInline') {
    return <Text modifiers={link.concat([ceu])}>{p.linha}</Text>
  }
  if (familia === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={1} modifiers={link.concat([ceu])}>
        {p.tipo === 'encontro' ? (
          <>
            <Text modifiers={[font({ size: 15, weight: 'semibold' }), lineLimit(1)]}>
              {p.titulo}
            </Text>
            <Text modifiers={[font({ size: 13 }), lineLimit(1)]}>{`${p.rotulo}, ${p.hora}`}</Text>
            {p.parte ? <Text modifiers={[font({ size: 13 }), lineLimit(1)]}>{p.parte}</Text> : null}
          </>
        ) : (
          <Text modifiers={[font({ size: 13 }), lineLimit(3)]}>{p.linha}</Text>
        )}
      </VStack>
    )
  }

  // O sol: sobe conforme o encontro chega (0,12 longe, 1 na hora). Um disco com dois halos.
  const descida = Math.round((1 - p.sol) * 30)
  const sol = (
    <ZStack modifiers={[frame({ width: 110, height: 110 }), offset({ x: 40, y: -42 + descida })]}>
      <Circle
        modifiers={[foregroundStyle(cor.aurora), opacity(0.1), frame({ width: 106, height: 106 })]}
      />
      <Circle
        modifiers={[foregroundStyle(cor.aurora), opacity(0.22), frame({ width: 80, height: 80 })]}
      />
      <Circle
        modifiers={[
          foregroundStyle({
            type: 'linearGradient',
            colors: cor.sol,
            startPoint: { x: 0.5, y: 0 },
            endPoint: { x: 0.5, y: 1 },
          }),
          frame({ width: 58, height: 58 }),
        ]}
      />
    </ZStack>
  )

  if (p.tipo !== 'encontro') {
    return (
      <ZStack alignment="topTrailing" modifiers={link.concat([ceu])}>
        {sol}
        <VStack
          alignment="leading"
          spacing={4}
          modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'bottomLeading' })]}
        >
          <Text
            modifiers={[
              font({ size: 17, weight: 'bold' }),
              foregroundStyle(cor.texto),
              lineLimit(1),
              minimumScaleFactor(0.8),
            ]}
          >
            {p.vazioTitulo}
          </Text>
          <Text
            modifiers={[
              font({ size: 13 }),
              foregroundStyle(cor.suave),
              lineLimit(3),
              minimumScaleFactor(0.8),
            ]}
          >
            {p.vazioTexto}
          </Text>
        </VStack>
      </ZStack>
    )
  }

  const parte = p.parte ? (
    <Text
      modifiers={[
        font({ size: 12, weight: 'semibold' }),
        foregroundStyle(p.parteConfirmada ? cor.verde : cor.coral),
        lineLimit(1),
        minimumScaleFactor(0.8),
      ]}
    >
      {p.parte}
    </Text>
  ) : null

  const esquerda = (
    <VStack
      alignment="leading"
      spacing={0}
      modifiers={[frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' })]}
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
          font({ size: 27, weight: 'bold' }),
          foregroundStyle(cor.texto),
          lineLimit(1),
          minimumScaleFactor(0.7),
        ]}
      >
        {p.hora}
      </Text>
      <Spacer />
      <Text
        modifiers={[
          font({ size: 14, weight: 'semibold' }),
          foregroundStyle(cor.texto),
          lineLimit(2),
          minimumScaleFactor(0.8),
        ]}
      >
        {p.titulo}
      </Text>
      {parte}
    </VStack>
  )

  if (familia !== 'systemMedium' && familia !== 'systemLarge') {
    return (
      <ZStack
        alignment="topTrailing"
        modifiers={link.concat([ceu, accessibilityElement('combine')])}
      >
        {sol}
        {esquerda}
      </ZStack>
    )
  }

  // Médio: a coluna da direita. A barra é decoração: o texto "8 de 9 confirmaram" já diz tudo.
  const largura = 120
  const cheia = Math.max(0, Math.min(1, p.fracao)) * largura
  return (
    <ZStack alignment="topTrailing" modifiers={link.concat([ceu])}>
      {sol}
      <HStack alignment="top" spacing={14}>
        {esquerda}
        <VStack
          alignment="leading"
          spacing={6}
          modifiers={[
            frame({ maxWidth: 10000, maxHeight: 10000, alignment: 'topLeading' }),
            padding({ top: 30 }),
          ]}
        >
          {p.ladoTitulo ? (
            <Text
              modifiers={[
                font({ size: 14, weight: 'semibold' }),
                foregroundStyle(cor.texto),
                lineLimit(2),
                minimumScaleFactor(0.8),
              ]}
            >
              {p.ladoTitulo}
            </Text>
          ) : null}
          {p.fracao >= 0 ? (
            <ZStack
              alignment="leading"
              modifiers={[
                frame({ width: largura, height: 6, alignment: 'leading' }),
                accessibilityLabel(p.ladoTitulo),
              ]}
            >
              <Capsule
                modifiers={[foregroundStyle(cor.trilho), frame({ width: largura, height: 6 })]}
              />
              <Capsule
                modifiers={[
                  foregroundStyle({
                    type: 'linearGradient',
                    colors: [cor.sol[2] ?? cor.botao, cor.sol[1] ?? cor.botao],
                    startPoint: { x: 0, y: 0.5 },
                    endPoint: { x: 1, y: 0.5 },
                  }),
                  frame({ width: cheia, height: 6 }),
                ]}
              />
            </ZStack>
          ) : null}
          {p.ladoTexto ? (
            <Text
              modifiers={[
                font({ size: 12.5 }),
                foregroundStyle(cor.suave),
                lineLimit(1),
                minimumScaleFactor(0.8),
              ]}
            >
              {p.ladoTexto}
            </Text>
          ) : null}
          <Spacer />
          {p.acao ? (
            <Text
              modifiers={[
                font({ size: 13, weight: 'semibold' }),
                foregroundStyle(cor.sobreBotao),
                lineLimit(1),
                minimumScaleFactor(0.8),
                padding({ horizontal: 13, vertical: 7 }),
                background(cor.botao, shapes.capsule()),
              ]}
            >
              {p.acao}
            </Text>
          ) : null}
        </VStack>
      </HStack>
    </ZStack>
  )
}

export default createWidget('ProximoEncontro', ProximoEncontro, QUADRO_INICIAL)
