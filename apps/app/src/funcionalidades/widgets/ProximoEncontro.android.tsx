/* eslint-disable no-restricted-syntax -- o widget roda fora do app, num ambiente à parte: os tokens de @uj/tokens não existem lá dentro, então as medidas do protótipo ficam escritas aqui */
import { Box, Column, Row, Text } from '@expo/ui/jetpack-compose'
import {
  background,
  cornerRadius,
  fillMaxHeight,
  fillMaxSize,
  fillMaxWidth,
  height,
  openURL,
  padding,
  paddingAll,
  size,
  width,
} from '@expo/ui/jetpack-compose/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'

import type { QuadroDoEncontro } from './conteudo'
import { QUADRO_INICIAL } from './inicial'

/**
 * "Próximo encontro" na tela de início do Android (D144): o mesmo desenho do iPhone, no formato
 * largo do protótipo (a sua parte à esquerda; à direita, quem confirmou ou as músicas). O Glance não
 * tem degradê nem posição negativa: o céu é a cor do meio do degradê e o sol fica inteiro no canto,
 * mais baixo quanto mais longe o encontro. Nada de fora da função existe no widget: as cores do
 * Amanhecer estão repetidas aqui.
 */
const ProximoEncontro = (p: QuadroDoEncontro, env: WidgetEnvironment) => {
  'widget'
  const escuro = env.colorScheme !== 'light'
  const cor = escuro
    ? {
        ceu: '#17123F',
        texto: '#F7F4FF',
        suave: '#C8C2EA',
        rotulo: '#FFD3C4',
        verde: '#86E5B8',
        coral: '#FFB59E',
        botao: '#FF9272',
        sobreBotao: '#2A0E08',
        trilho: '#2C2659',
        cheio: '#FF8A66',
        sol: '#FFB27C',
        halo: '#3A2350',
      }
    : {
        ceu: '#E9E3FF',
        texto: '#1C1740',
        suave: '#544D7C',
        rotulo: '#A93312',
        verde: '#116B42',
        coral: '#A93312',
        botao: '#C9431F',
        sobreBotao: '#FFFFFF',
        trilho: '#D6CEF7',
        cheio: '#FF7B5E',
        sol: '#FFAE78',
        halo: '#F6D2D0',
      }
  const toque = p.url ? [openURL(p.url)] : []
  const descida = Math.round((1 - p.sol) * 24)
  const sol = (
    <Box contentAlignment="topEnd" modifiers={[fillMaxSize(), padding(0, 8 + descida, 8, 0)]}>
      <Box
        contentAlignment="center"
        modifiers={[size(60, 60), cornerRadius(30), background(cor.halo)]}
      >
        <Box modifiers={[size(40, 40), cornerRadius(20), background(cor.sol)]} />
      </Box>
    </Box>
  )
  const fundo = [fillMaxSize(), cornerRadius(22), background(cor.ceu)].concat(toque)

  if (p.tipo !== 'encontro') {
    return (
      <Box modifiers={fundo}>
        {sol}
        <Column verticalArrangement="bottom" modifiers={[fillMaxSize(), paddingAll(14)]}>
          <Text color={cor.texto} maxLines={1} style={{ fontSize: 17, fontWeight: '700' }}>
            {p.vazioTitulo}
          </Text>
          <Text color={cor.suave} maxLines={3} style={{ fontSize: 13 }}>
            {p.vazioTexto}
          </Text>
        </Column>
      </Box>
    )
  }

  const largura = 120
  const cheia = Math.round(Math.max(0, Math.min(1, p.fracao)) * largura)
  return (
    <Box modifiers={fundo}>
      {sol}
      <Row modifiers={[fillMaxSize(), paddingAll(14)]}>
        <Column verticalArrangement="spaceBetween" modifiers={[fillMaxHeight(), fillMaxWidth(0.5)]}>
          <Column>
            <Text color={cor.rotulo} maxLines={1} style={{ fontSize: 13, fontWeight: '600' }}>
              {p.rotulo}
            </Text>
            <Text color={cor.texto} maxLines={1} style={{ fontSize: 27, fontWeight: '700' }}>
              {p.hora}
            </Text>
          </Column>
          <Column>
            <Text color={cor.texto} maxLines={2} style={{ fontSize: 14, fontWeight: '600' }}>
              {p.titulo}
            </Text>
            {p.parte ? (
              <Text
                color={p.parteConfirmada ? cor.verde : cor.coral}
                maxLines={1}
                style={{ fontSize: 12, fontWeight: '600' }}
              >
                {p.parte}
              </Text>
            ) : null}
          </Column>
        </Column>
        <Column
          verticalArrangement="spaceBetween"
          modifiers={[fillMaxHeight(), padding(10, 30, 0, 0)]}
        >
          <Column>
            {p.ladoTitulo ? (
              <Text color={cor.texto} maxLines={2} style={{ fontSize: 14, fontWeight: '600' }}>
                {p.ladoTitulo}
              </Text>
            ) : null}
            {p.fracao >= 0 ? (
              <Box modifiers={[padding(0, 8, 0, 6)]}>
                <Box
                  modifiers={[width(largura), height(6), cornerRadius(3), background(cor.trilho)]}
                >
                  <Box
                    modifiers={[
                      width(Math.max(cheia, 1)),
                      height(6),
                      cornerRadius(3),
                      background(cor.cheio),
                    ]}
                  />
                </Box>
              </Box>
            ) : null}
            {p.ladoTexto ? (
              <Text color={cor.suave} maxLines={1} style={{ fontSize: 12.5 }}>
                {p.ladoTexto}
              </Text>
            ) : null}
          </Column>
          {p.acao ? (
            <Box modifiers={[cornerRadius(15), background(cor.botao), padding(13, 7, 13, 7)]}>
              <Text color={cor.sobreBotao} maxLines={1} style={{ fontSize: 13, fontWeight: '600' }}>
                {p.acao}
              </Text>
            </Box>
          ) : null}
        </Column>
      </Row>
    </Box>
  )
}

export default createWidget('ProximoEncontro', ProximoEncontro, QUADRO_INICIAL)
