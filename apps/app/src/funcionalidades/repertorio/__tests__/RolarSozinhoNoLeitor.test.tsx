import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { ScrollView } from 'react-native'

import { Tela } from '@/ui/Tela'

import { LeitorDeCifra } from '../LeitorDeCifra'
import { FRASE_ROLANDO } from '../rotulosDaCifra'

const scrollTo = (ScrollView.prototype as unknown as { scrollTo: jest.Mock }).scrollTo
const CIFRA = '{key: G}\n[G]Firme [D]em ti\n[Em]Sobre a [C]rocha'
const MUSICA = '99999999-9999-4999-8999-000000000043'

function Leitor({ andamentoBpm = 72 }: { andamentoBpm?: number | null }) {
  return (
    <Tela pilha titulo="Firmes">
      <LeitorDeCifra cifra={CIFRA} tomOriginal="G" musicaId={MUSICA} andamentoBpm={andamentoBpm} />
    </Tela>
  )
}

/** A rolagem da `Tela`: o `RCTScrollView` acima do cartão da cifra. */
function rolagemDaTela() {
  let no = screen.getByLabelText('Cifra para tocar').parent
  while (no && no.type !== 'RCTScrollView') no = no.parent
  if (!no) throw new Error('o leitor deveria estar dentro da rolagem da tela')
  return no
}

beforeEach(() => {
  jest.useFakeTimers()
  scrollTo.mockClear()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('rolar sozinho no leitor da música (D100)', () => {
  test('o cartão diz o ritmo e de onde ele veio', async () => {
    await render(<Leitor andamentoBpm={84} />)
    expect(screen.getByText('Ritmo: 84 batidas por minuto')).toBeOnTheScreen()
    expect(screen.getByText('Vem do andamento da música.')).toBeOnTheScreen()
  })

  test('rolando, "Parar" e a velocidade vão para o rodapé, uma vez só; a tela desce', async () => {
    await render(<Leitor />)
    const rolagem = rolagemDaTela()
    await fireEvent(rolagem, 'layout', { nativeEvent: { layout: { height: 600 } } })
    await fireEvent(rolagem, 'contentSizeChange', 320, 4000)

    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    expect(screen.getByText(FRASE_ROLANDO)).toBeOnTheScreen()
    expect(screen.getAllByRole('button', { name: 'Parar' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Mais devagar' })).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: 'Mais rápido' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Rolar sozinho' })).toBeNull()

    await act(async () => {
      jest.advanceTimersByTime(1000)
    })
    const ys = scrollTo.mock.calls.map((c) => (c[0] as { y: number }).y)
    expect(ys.length).toBeGreaterThan(10)
    expect(ys.at(-1)).toBeGreaterThan(ys[0]!)

    // Tocar na cifra (um toque na tela) para a rolagem e devolve os controles ao cartão.
    await fireEvent(screen.getByLabelText('Cifra para tocar'), 'touchStart')
    expect(screen.getByRole('button', { name: 'Rolar sozinho' })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Parar' })).toBeNull()
    scrollTo.mockClear()
    await act(async () => {
      jest.advanceTimersByTime(1000)
    })
    expect(scrollTo).not.toHaveBeenCalled()
  })

  test('rolando, "Marcar o ritmo" sai do cartão: tocar nele pararia a rolagem', async () => {
    await render(<Leitor />)
    expect(screen.getByRole('button', { name: 'Marcar o ritmo' })).toBeOnTheScreen()
    expect(screen.getByText(/^Toque 4 vezes no botão/)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    // O cartão está dentro da rolagem da tela, e qualquer toque nela para a cifra.
    expect(screen.queryByRole('button', { name: 'Marcar o ritmo' })).toBeNull()
    expect(screen.queryByText(/^Toque 4 vezes no botão/)).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Parar' }))
    expect(screen.getByRole('button', { name: 'Marcar o ritmo' })).toBeOnTheScreen()
  })

  test('tocar na velocidade do rodapé não para a rolagem (a barra fica fora da rolagem)', async () => {
    await render(<Leitor />)
    const rolagem = rolagemDaTela()
    await fireEvent(rolagem, 'layout', { nativeEvent: { layout: { height: 600 } } })
    await fireEvent(rolagem, 'contentSizeChange', 320, 4000)
    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    const maisRapido = screen.getByRole('button', { name: 'Mais rápido' })
    // O toque sobe pela árvore como no aparelho: se a barra estivesse dentro da rolagem, o
    // `onTouchStart` dela pararia a cifra aqui.
    await fireEvent(maisRapido, 'touchStart')
    await fireEvent.press(maisRapido)
    await fireEvent(screen.getByRole('button', { name: 'Mais devagar' }), 'touchStart')
    expect(screen.getByRole('button', { name: 'Parar' })).toBeOnTheScreen()
    scrollTo.mockClear()
    await act(async () => {
      jest.advanceTimersByTime(1000)
    })
    expect(scrollTo).toHaveBeenCalled()
  })

  test('"Parar" no rodapé para a rolagem', async () => {
    await render(<Leitor />)
    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Parar' }))
    expect(screen.getByRole('button', { name: 'Rolar sozinho' })).toBeOnTheScreen()
  })

  test('fora de uma tela que rola, o botão fica desligado e diz por quê', async () => {
    await render(<LeitorDeCifra cifra={CIFRA} tomOriginal="G" />)
    expect(screen.getByRole('button', { name: 'Rolar sozinho' })).toBeDisabled()
  })
})
