import { render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { Dimensions, StyleSheet } from 'react-native'

import { ParDeBotoes } from '../Botao'
import { BotaoComInfo } from '../BotaoDeInfo'

/**
 * O "Por quê?" no lugar da linha com cadeado embaixo do botão desligado (pedido do dono,
 * 01/12/2026). O campo de escolha tem o próprio teste (`CampoDeEscolha.test.tsx`).
 */

function usarFonte(fontScale: number) {
  const janela = { width: 390, height: 844, scale: 3, fontScale }
  Dimensions.set({ window: janela, screen: janela })
}

/** O estilo achatado do contêiner do botão com o "Por quê?". */
function estiloDoConjunto() {
  return StyleSheet.flatten(screen.getByTestId('botao-com-info').props.style) as {
    flexDirection?: string
  }
}

const MOTIVO = 'Este é o mês atual. O próximo ainda não começou.'

describe('BotaoComInfo', () => {
  beforeEach(() => usarFonte(1))

  test('ligado: só o botão, sem "Por quê?"', async () => {
    await render(<BotaoComInfo titulo="Próximo mês" motivo={MOTIVO} aoPressionar={() => {}} />)
    expect(screen.getByRole('button', { name: 'Próximo mês' })).toBeEnabled()
    expect(screen.queryByRole('button', { name: /^Por quê/ })).toBeNull()
  })

  test('desligado: sem a linha embaixo; o motivo vai como dica e abre no "Por quê?"', async () => {
    await render(
      <ParDeBotoes larguraMinima={200}>
        <BotaoComInfo
          titulo="Mês anterior"
          variante="secundario"
          motivo="Não há números antes disso."
          aoPressionar={() => {}}
        />
        <BotaoComInfo
          titulo="Próximo mês"
          variante="secundario"
          desabilitado
          motivo={MOTIVO}
          aoPressionar={() => {}}
        />
      </ParDeBotoes>,
    )
    const botao = screen.getByRole('button', { name: 'Próximo mês' })
    expect(botao).toBeDisabled()
    expect(botao.props.accessibilityHint).toBe(MOTIVO)
    expect(screen.queryByText(MOTIVO)).toBeNull()
    // Só o desligado tem "Por quê?", com o nome do botão no rótulo (dois não se confundem). O
    // texto visível vem escrito (o "i" sozinho nem todo idoso reconhece) e abre o nome acessível.
    expect(screen.queryByRole('button', { name: /Mês anterior não funciona/ })).toBeNull()
    const porQue = screen.getByRole('button', { name: 'Por quê? Próximo mês não funciona agora' })
    expect(porQue).toHaveTextContent('Por quê?')
    const usuario = userEvent.setup()
    await usuario.press(porQue)
    expect(await screen.findByText(MOTIVO)).toBeOnTheScreen()
    expect(screen.getByText('Por que "Próximo mês" não funciona agora?')).toBeOnTheScreen()
    // Uma saída só, com palavras: sem o "Fechar" do topo repetindo o "Entendi" (D98).
    expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull()
    await usuario.press(screen.getByRole('button', { name: 'Entendi' }))
    await waitFor(() => expect(screen.queryByText(MOTIVO)).toBeNull())
  })

  test('carregando não mostra o "i" (não está desligado por um motivo)', async () => {
    await render(
      <BotaoComInfo
        titulo="Próximo mês"
        desabilitado
        carregando
        motivo={MOTIVO}
        aoPressionar={() => {}}
      />,
    )
    expect(screen.queryByRole('button', { name: /^Por quê/ })).toBeNull()
  })

  test('na fonte padrão o "Por quê?" fica ao lado; com fonte grande, desce para baixo', async () => {
    const botao = (
      <BotaoComInfo titulo="Próximo mês" desabilitado motivo={MOTIVO} aoPressionar={() => {}} />
    )
    const { rerender } = await render(botao)
    expect(estiloDoConjunto().flexDirection).toBe('row')
    usarFonte(2)
    await rerender(botao)
    expect(estiloDoConjunto().flexDirection).toBe('column')
    // Os dois continuam lá, cada um com o seu texto inteiro.
    expect(screen.getByRole('button', { name: 'Próximo mês' })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /^Por quê\?/ })).toHaveTextContent('Por quê?')
  })
})
