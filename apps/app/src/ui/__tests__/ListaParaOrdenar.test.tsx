/**
 * Mudar a ordem (pedido do dono, 11/12/2026): arrastar é atalho, os botões Subir e Descer fazem
 * tudo. A conta de onde a linha cai é função pura.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { createGestureController } from 'react-native-gesture-handler/jest-utils'

import { opcoesDeDuracao, DURACOES_DA_ETAPA, DURACOES_DO_ENCONTRO } from '../duracoes'
import { ListaParaOrdenar } from '../ListaParaOrdenar'
import { destinoDoArrasto, folgaDaVizinha } from '../ordemDoArrasto'

const ITENS = [
  { id: 'a', titulo: 'Boas-vindas', apoio: '5 min' },
  { id: 'b', titulo: 'Louvor', apoio: '15 min' },
  { id: 'c', titulo: 'Palavra', apoio: '30 min' },
]

describe('onde a linha arrastada cai', () => {
  const ALTURAS = [60, 100, 60]

  test('troca com a vizinha quando passa da metade dela', () => {
    expect(destinoDoArrasto(0, 49, ALTURAS)).toBe(0)
    expect(destinoDoArrasto(0, 51, ALTURAS)).toBe(1)
    expect(destinoDoArrasto(0, 129, ALTURAS)).toBe(1)
    expect(destinoDoArrasto(0, 131, ALTURAS)).toBe(2)
    expect(destinoDoArrasto(2, -51, ALTURAS)).toBe(1)
    expect(destinoDoArrasto(2, -131, ALTURAS)).toBe(0)
  })

  test('nunca passa das pontas', () => {
    expect(destinoDoArrasto(0, -500, ALTURAS)).toBe(0)
    expect(destinoDoArrasto(1, 9999, ALTURAS)).toBe(2)
    expect(destinoDoArrasto(1, -9999, ALTURAS)).toBe(0)
  })

  test('só as linhas entre a saída e a chegada abrem espaço', () => {
    expect([0, 1, 2, 3].map((i) => folgaDaVizinha(i, 0, 2, 60))).toEqual([0, -60, -60, 0])
    expect([0, 1, 2, 3].map((i) => folgaDaVizinha(i, 3, 1, 60))).toEqual([0, 60, 60, 0])
  })
})

describe('ListaParaOrdenar', () => {
  test('os botões mudam a ordem sem gesto; nas pontas, ficam sem toque', async () => {
    const aoMover = jest.fn()
    await render(<ListaParaOrdenar itens={ITENS} aoMover={aoMover} />)
    expect(screen.getByRole('button', { name: 'Subir Boas-vindas' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Descer Palavra' })).toBeDisabled()
    await fireEvent.press(screen.getByRole('button', { name: 'Descer Boas-vindas' }))
    expect(aoMover).toHaveBeenLastCalledWith(0, 1)
    await fireEvent.press(screen.getByRole('button', { name: 'Subir Palavra' }))
    expect(aoMover).toHaveBeenLastCalledWith(2, 1)
  })

  test('a caixa do gesto tem a altura das linhas: nada que vem depois cobre a lista', async () => {
    await render(<ListaParaOrdenar itens={ITENS} aoMover={jest.fn()} />)
    expect(screen.getByTestId('lista-para-ordenar')).toHaveStyle({
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: 'auto',
    })
  })

  async function arrastar(id: string, ate: number) {
    for (const i of ITENS) {
      await fireEvent(screen.getByTestId(`linha-para-ordenar-${i.id}`), 'layout', {
        nativeEvent: { layout: { x: 0, y: 0, width: 350, height: 60 } },
      })
    }
    const gesto = createGestureController(`arrastar-${id}`)
    await act(async () => {
      gesto.begin()
      gesto.activate()
      gesto.update({ translationY: ate })
    })
    await act(async () => {
      gesto.end({ translationY: ate })
    })
  }

  test('arrastar a primeira até o fim pede a mudança uma vez', async () => {
    const aoMover = jest.fn()
    await render(<ListaParaOrdenar itens={ITENS} aoMover={aoMover} />)
    await arrastar('a', 110)
    expect(aoMover).toHaveBeenCalledTimes(1)
    expect(aoMover).toHaveBeenCalledWith(0, 2)
  })

  test('soltar perto do lugar de origem não muda nada', async () => {
    const aoMover = jest.fn()
    await render(<ListaParaOrdenar itens={ITENS} aoMover={aoMover} />)
    await arrastar('b', 12)
    expect(aoMover).not.toHaveBeenCalled()
  })
})

describe('durações do menu', () => {
  test('a duração que não está na lista entra no lugar certo, para nada mudar sozinho', () => {
    expect(opcoesDeDuracao(DURACOES_DA_ETAPA, '15')).toEqual([...DURACOES_DA_ETAPA])
    const com18 = opcoesDeDuracao(DURACOES_DA_ETAPA, '18')
    expect(com18.slice(com18.indexOf(15), com18.indexOf(20) + 1)).toEqual([15, 18, 20])
    expect(opcoesDeDuracao(DURACOES_DO_ENCONTRO, '')).toEqual([...DURACOES_DO_ENCONTRO])
  })
})
