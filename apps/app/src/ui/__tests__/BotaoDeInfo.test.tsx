import { fireEvent, render, screen, userEvent, waitFor } from '@testing-library/react-native'
import { useState } from 'react'
import { Dimensions, Platform, StyleSheet } from 'react-native'

import { ParDeBotoes } from '../Botao'
import { BotaoComInfo } from '../BotaoDeInfo'
import { CampoDeEscolha } from '../CampoDeEscolha'

/**
 * O "Por quê?" no lugar da linha com cadeado embaixo do botão desligado, e o campo de escolha que
 * abre a lista numa folha (pedidos do dono, 01/12/2026).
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

function Escolha() {
  const [valor, setValor] = useState<'a' | 'b' | null>(null)
  return (
    <CampoDeEscolha
      rotulo="Ministério"
      tituloDaFolha="Mostrar encontros de"
      rotuloDaLista="Ministério"
      valor={valor}
      aoMudar={setValor}
      opcoes={[
        { valor: 'a', rotulo: 'Todos os ministérios' },
        { valor: 'b', rotulo: 'Geral', descricao: 'Só os encontros de toda a igreja' },
      ]}
    />
  )
}

describe('CampoDeEscolha', () => {
  test('mostra a escolha, abre a lista numa folha e escolher fecha a folha', async () => {
    await render(<Escolha />)
    const campo = screen.getByRole('button', { name: 'Ministério: nada escolhido' })
    expect(screen.getByText('Escolher')).toBeOnTheScreen()
    const usuario = userEvent.setup()
    await usuario.press(campo)
    expect(await screen.findByText('Mostrar encontros de')).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: 'Geral' }).props.accessibilityHint).toBe(
      'Só os encontros de toda a igreja',
    )
    await usuario.press(screen.getByRole('radio', { name: 'Geral' }))
    await waitFor(() => expect(screen.queryByRole('radio', { name: 'Geral' })).toBeNull())
    expect(screen.getByRole('button', { name: 'Ministério: Geral' })).toBeOnTheScreen()
  })
})

describe('CampoDeEscolha na web', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web')
  })

  test('tocar ou clicar numa opção escolhe e fecha a lista', async () => {
    await render(<Escolha />)
    await fireEvent.press(screen.getByRole('button', { name: 'Ministério: nada escolhido' }))
    expect(await screen.findByText('Mostrar encontros de')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('radio', { name: 'Geral' }))
    await waitFor(() => expect(screen.queryByRole('radio', { name: 'Geral' })).toBeNull())
    expect(screen.getByRole('button', { name: 'Ministério: Geral' })).toBeOnTheScreen()
  })

  test('as setas do teclado mudam a escolha e a lista continua aberta', async () => {
    await render(<Escolha />)
    await fireEvent.press(screen.getByRole('button', { name: 'Ministério: nada escolhido' }))
    const primeira = await screen.findByRole('radio', { name: 'Todos os ministérios' })
    await fireEvent(primeira, 'keyDown', { key: 'ArrowDown', preventDefault: () => {} })
    expect(screen.getByRole('radio', { name: 'Geral' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Todos os ministérios' })).toBeOnTheScreen()
  })
})
