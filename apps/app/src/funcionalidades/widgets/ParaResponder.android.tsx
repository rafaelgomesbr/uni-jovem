/* eslint-disable no-restricted-syntax -- o widget roda fora do app, num ambiente à parte: os tokens de @uj/tokens não existem lá dentro, então as medidas do protótipo ficam escritas aqui */
import { Box, Column, Text } from '@expo/ui/jetpack-compose'
import {
  background,
  cornerRadius,
  fillMaxSize,
  openURL,
  padding,
  paddingAll,
} from '@expo/ui/jetpack-compose/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'

import type { QuadroParaResponder } from './conteudo'
import { RESPONDER_INICIAL } from './inicial'

/**
 * "Para responder" na tela de início do Android (D144): a convocação mais próxima que espera
 * resposta. O toque abre o encontro, onde estão Aceitar e Não posso. Cores do Amanhecer repetidas
 * aqui porque nada de fora da função existe no widget.
 */
const ParaResponder = (p: QuadroParaResponder, env: WidgetEnvironment) => {
  'widget'
  const escuro = env.colorScheme !== 'light'
  const cor = escuro
    ? {
        ceu: '#17123F',
        texto: '#F7F4FF',
        suave: '#C8C2EA',
        rotulo: '#FFD3C4',
        botao: '#FF9272',
        sobreBotao: '#2A0E08',
      }
    : {
        ceu: '#E9E3FF',
        texto: '#1C1740',
        suave: '#544D7C',
        rotulo: '#A93312',
        botao: '#C9431F',
        sobreBotao: '#FFFFFF',
      }
  const fundo = [fillMaxSize(), cornerRadius(22), background(cor.ceu), paddingAll(14)].concat(
    p.url ? [openURL(p.url)] : [],
  )

  if (p.tipo !== 'pendente') {
    return (
      <Column verticalArrangement="spaceBetween" modifiers={fundo}>
        <Text color={cor.rotulo} maxLines={1} style={{ fontSize: 13, fontWeight: '600' }}>
          {p.rotulo}
        </Text>
        <Column>
          <Text color={cor.texto} maxLines={2} style={{ fontSize: 16, fontWeight: '700' }}>
            {p.vazioTitulo}
          </Text>
          <Text color={cor.suave} maxLines={3} style={{ fontSize: 12.5 }}>
            {p.vazioTexto}
          </Text>
        </Column>
      </Column>
    )
  }

  return (
    <Column verticalArrangement="spaceBetween" modifiers={fundo}>
      <Column>
        <Text color={cor.rotulo} maxLines={1} style={{ fontSize: 13, fontWeight: '600' }}>
          {p.rotulo}
        </Text>
        <Text color={cor.texto} maxLines={2} style={{ fontSize: 19, fontWeight: '700' }}>
          {p.titulo}
        </Text>
        <Text color={cor.texto} maxLines={1} style={{ fontSize: 13, fontWeight: '500' }}>
          {p.quando}
        </Text>
        <Text color={cor.suave} maxLines={1} style={{ fontSize: 12.5 }}>
          {p.mais ? `${p.parte} · ${p.mais}` : p.parte}
        </Text>
      </Column>
      <Box modifiers={[cornerRadius(15), background(cor.botao), padding(13, 7, 13, 7)]}>
        <Text color={cor.sobreBotao} maxLines={1} style={{ fontSize: 13, fontWeight: '600' }}>
          {p.acao}
        </Text>
      </Box>
    </Column>
  )
}

export default createWidget('ParaResponder', ParaResponder, RESPONDER_INICIAL)
