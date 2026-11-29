/**
 * A ação que conclui a tela mora no cabeçalho, na linha do "Voltar" (pedido do dono, 29/11/2026):
 * verbo curto, motivo de travado para o leitor de tela, gerúndio enquanto salva e a mesma ação no
 * cabeçalho compacto, para quem rolou o formulário.
 */
import { fireEvent, render, screen } from '@testing-library/react-native'
import { Text } from 'react-native'

import { BotaoDoCabecalho, gerundioDoBotao } from '../BotaoDoCabecalho'
import { CabecalhoDeTela } from '../CabecalhoDeTela'
import { Tela } from '../Tela'

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  usePreventRemove: jest.fn(() => jest.fn()),
}))

/** Quantos cadeados estão desenhados (pela haste do traço do ícone `cadeado`). */
const cadeados = () =>
  JSON.stringify(screen.toJSON()).split('M8 10.5V8a4 4 0 0 1 8 0v2.5').length - 1

describe('botão do cabeçalho', () => {
  test('gerúndio do verbo: "Salvar" vira "Salvando..."', () => {
    expect(gerundioDoBotao('Salvar')).toBe('Salvando...')
    expect(gerundioDoBotao('Publicar')).toBe('Publicando...')
    expect(gerundioDoBotao('Enviar')).toBe('Enviando...')
    expect(gerundioDoBotao('Criar')).toBe('Criando...')
    expect(gerundioDoBotao('Editar')).toBe('Editando...')
  })

  test('travado: desabilitado, com o cadeado e o motivo na dica do leitor de tela', async () => {
    const salvar = jest.fn()
    await render(
      <BotaoDoCabecalho
        titulo="Salvar"
        desabilitado
        motivo="Nada foi alterado ainda."
        dica="Guarda as mudanças."
        aoPressionar={salvar}
      />,
    )
    const botao = screen.getByRole('button', { name: 'Salvar' })
    expect(botao).toBeDisabled()
    expect(botao.props.accessibilityHint).toBe('Nada foi alterado ainda.')
    // A cor apagada nunca é o único sinal: o cadeado aparece ao lado do verbo.
    expect(cadeados()).toBe(1)
    // O motivo não ocupa a tela embaixo do botão (é isso que a barra de baixo fazia).
    expect(screen.queryByText('Nada foi alterado ainda.')).toBeNull()
    await fireEvent.press(botao)
    expect(salvar).not.toHaveBeenCalled()
  })

  test('liberado: sem cadeado, com a dica e o toque', async () => {
    const salvar = jest.fn()
    await render(
      <BotaoDoCabecalho
        titulo="Salvar"
        motivo="Nada foi alterado ainda."
        dica="Guarda as mudanças."
        aoPressionar={salvar}
      />,
    )
    const botao = screen.getByRole('button', { name: 'Salvar' })
    expect(botao.props.accessibilityHint).toBe('Guarda as mudanças.')
    expect(cadeados()).toBe(0)
    await fireEvent.press(botao)
    expect(salvar).toHaveBeenCalledTimes(1)
  })

  test('salvando: "Salvando...", ocupado, e o nome acessível continua "Salvar"', async () => {
    await render(<BotaoDoCabecalho titulo="Salvar" carregando aoPressionar={jest.fn()} />)
    const botao = screen.getByRole('button', { name: 'Salvar' })
    expect(botao).toBeDisabled()
    expect(botao).toBeBusy()
    expect(screen.getByText('Salvando...')).toBeOnTheScreen()
    // Carregando não é travado: nada de cadeado.
    expect(cadeados()).toBe(0)
  })

  test('no cabeçalho de pilha: na mesma linha do "Voltar", à direita, e quebra para baixo se não couber', async () => {
    await render(
      <CabecalhoDeTela
        tipo="pilha"
        titulo="Tenho interesse"
        acao={<BotaoDoCabecalho titulo="Salvar" aoPressionar={jest.fn()} />}
      />,
    )
    const voltar = screen.getByRole('button', { name: 'Voltar' })
    const salvar = screen.getByRole('button', { name: 'Salvar' })
    let linha = voltar.parent
    while (linha && !(linha.props.style && linha.props.style.flexWrap === 'wrap')) {
      linha = linha.parent
    }
    expect(linha).toBeTruthy()
    // As duas ações estão na mesma linha (a que quebra com fonte grande), antes do título.
    let ancestral = salvar.parent
    let naMesmaLinha = false
    while (ancestral) {
      if (ancestral === linha) naMesmaLinha = true
      ancestral = ancestral.parent
    }
    expect(naMesmaLinha).toBe(true)
    expect(linha!.props.style).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' })
  })

  test('a tela repete a ação no cabeçalho compacto, ao rolar', async () => {
    const salvar = jest.fn()
    await render(
      <Tela
        pilha
        titulo="Tenho interesse"
        acao={<BotaoDoCabecalho titulo="Salvar" aoPressionar={salvar} />}
      >
        <Text>Conteúdo</Text>
      </Tela>,
    )
    expect(screen.getAllByRole('button', { name: 'Salvar' })).toHaveLength(1)
    let bloco = screen.getByText('Tenho interesse').parent
    while (bloco && !bloco.props.onLayout) bloco = bloco.parent
    await fireEvent(bloco!, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 120 } },
    })
    let rolagem = screen.getByText('Conteúdo').parent
    while (rolagem && !rolagem.props.onScroll) rolagem = rolagem.parent
    await fireEvent(rolagem!, 'scroll', { nativeEvent: { contentOffset: { x: 0, y: 600 } } })
    const botoes = screen.getAllByRole('button', { name: 'Salvar' })
    expect(botoes).toHaveLength(2)
    await fireEvent.press(botoes[1]!)
    expect(salvar).toHaveBeenCalledTimes(1)
  })

  test('tela raiz (sem "Voltar") não ganha a ação no cabeçalho', async () => {
    await render(
      <Tela titulo="Início" acao={<BotaoDoCabecalho titulo="Salvar" aoPressionar={jest.fn()} />}>
        <Text>Conteúdo</Text>
      </Tela>,
    )
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull()
  })
})
