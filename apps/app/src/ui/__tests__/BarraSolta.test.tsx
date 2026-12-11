/**
 * D119: a barra de ação é de vidro, presa no fim da tela. Com a barra de abas embaixo, os botões
 * ficam 12 acima dela (sem somar a área segura), e a tela reserva o espaço no fim da rolagem.
 */
import { ESPACO, RITMO } from '@uj/tokens'
import { render, screen } from '@testing-library/react-native'
import { StyleSheet, Text } from 'react-native'

import { alturaDaBarraDeAcao, BarraDeAcao, ContextoDaBarraFlutuanteEmbaixo } from '../BarraDeAcao'
import { Botao } from '../Botao'
import { ContextoDaBarraDeAbas, Tela } from '../Tela'

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  usePreventRemove: jest.fn(() => jest.fn()),
}))

/** Espaço da barra flutuante num iPhone com Face ID: 24 do fim e 66 de barra. */
const BARRA = 90

type No = ReturnType<typeof screen.getByText>

/** Os estilos de todos os ancestrais de um nó, do mais perto ao mais longe. */
function estilosAcima(no: No): Record<string, unknown>[] {
  const lista: Record<string, unknown>[] = []
  let atual: No | null = no.parent
  while (atual) {
    lista.push((StyleSheet.flatten(atual.props.style) as Record<string, unknown> | undefined) ?? {})
    atual = atual.parent
  }
  return lista
}

describe('barra de ação (D119)', () => {
  test('fica 12 acima da barra de abas, na margem do conteúdo', async () => {
    await render(
      <ContextoDaBarraFlutuanteEmbaixo.Provider value={BARRA}>
        <BarraDeAcao>
          <Botao titulo="Publicar" aoPressionar={() => undefined} />
        </BarraDeAcao>
      </ContextoDaBarraFlutuanteEmbaixo.Provider>,
    )
    const botao = screen.getByText('Publicar')
    const contenedor = estilosAcima(botao).find((e) => e.paddingBottom !== undefined)!
    expect(contenedor.paddingBottom).toBe(BARRA + ESPACO.e12)
    expect(contenedor.paddingHorizontal).toBe(RITMO.margemDaTela)
  })

  test('na Tela, o fim da rolagem reserva a barra solta e o conteúdo nunca fica coberto', async () => {
    await render(
      <ContextoDaBarraDeAbas.Provider value={BARRA}>
        <Tela
          pilha
          titulo="Encontro"
          barraDeAcao={
            <BarraDeAcao>
              <Botao titulo="Publicar" aoPressionar={() => undefined} />
            </BarraDeAcao>
          }
        >
          <Text>Último bloco</Text>
        </Tela>
      </ContextoDaBarraDeAbas.Provider>,
    )
    let atual: No | null = screen.getByText('Último bloco').parent
    let fim: number | undefined
    while (atual) {
      if (atual.props.contentContainerStyle !== undefined) {
        fim = (StyleSheet.flatten(atual.props.contentContainerStyle) as { paddingBottom?: number })
          .paddingBottom
        break
      }
      atual = atual.parent
    }
    // No mínimo, o botão grande, o respiro e a barra de abas (o fim real vem da altura medida).
    expect(fim).toBeGreaterThanOrEqual(alturaDaBarraDeAcao(BARRA) - ESPACO.e12 * 2)
  })
})
