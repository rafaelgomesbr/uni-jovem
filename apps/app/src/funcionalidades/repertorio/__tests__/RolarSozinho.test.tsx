import { act, fireEvent, render, screen, within } from '@testing-library/react-native'
import { AppState, Dimensions, ScrollView } from 'react-native'

import { ModoPalco } from '../ModoPalco'
import {
  alturaDoParDeLinhas,
  chaveDoRitmo,
  intervaloDoSalto,
  proximoRitmo,
  RITMO_PADRAO,
  ritmoDosToques,
  velocidadeDaRolagem,
} from '../rolagem'
import { useAjustesDaCifra } from '../useAjustesDaCifra'

jest.mock('@/ui/acessibilidade', () => ({
  ...jest.requireActual('@/ui/acessibilidade'),
  usePreferenciasDeAcessibilidade: jest.fn(),
}))

const { usePreferenciasDeAcessibilidade } = jest.requireMock('@/ui/acessibilidade') as {
  usePreferenciasDeAcessibilidade: jest.Mock
}
const { __cofre: cofre } = jest.requireMock('expo-secure-store') as {
  __cofre: Map<string, string>
}
/** O `scrollTo` do dublê do `ScrollView` (um só para todas as instâncias). */
const scrollTo = (ScrollView.prototype as unknown as { scrollTo: jest.Mock }).scrollTo

const MUSICA = '99999999-9999-4999-8999-000000000042'
const CIFRA = '{key: G}\n[G]Firme [D]em ti\n[Em]Sobre a [C]rocha'

function preferencias(reduzirMovimento = false) {
  usePreferenciasDeAcessibilidade.mockReturnValue({
    reduzirMovimento,
    reduzirTransparencia: false,
    aumentarContraste: false,
  })
}

/** O preset do Jest simula fonte grande (2x): cada teste diz a escala que quer. */
function usarFonte(fontScale: number) {
  const janela = { width: 375, height: 667, scale: 2, fontScale }
  Dimensions.set({ window: janela, screen: janela })
}

function Palco({
  andamentoBpm = null,
  naLista = false,
}: {
  andamentoBpm?: number | null
  /** Aberto pelo repertório (2 de 3): com Anterior e Próxima. */
  naLista?: boolean
}) {
  const ajustes = useAjustesDaCifra({ lembrar: false })
  return (
    <ModoPalco
      titulo="Firmes"
      cifra={CIFRA}
      tomOriginal="G"
      tomDoDia={null}
      posicao={naLista ? 2 : 1}
      total={naLista ? 3 : 1}
      ajustes={ajustes}
      aoSair={jest.fn()}
      aoAnterior={naLista ? jest.fn() : null}
      aoProxima={naLista ? jest.fn() : null}
      musicaId={MUSICA}
      andamentoBpm={andamentoBpm}
    />
  )
}

/** A rolagem do palco: o primeiro `RCTScrollView` acima da cifra. */
function rolagemDoPalco() {
  let no = screen.getByLabelText('Cifra').parent
  while (no && no.type !== 'RCTScrollView') no = no.parent
  if (!no) throw new Error('a cifra deveria estar dentro da rolagem')
  return no
}

/** A janela e o conteúdo da rolagem do palco, como o aparelho mediria. */
async function medir(janela = 500, conteudo = 3000) {
  const rolagem = rolagemDoPalco()
  await fireEvent(rolagem, 'layout', { nativeEvent: { layout: { height: janela } } })
  await fireEvent(rolagem, 'contentSizeChange', 320, conteudo)
}

/** Os pontos para onde a rolagem foi mandada, na ordem. */
const pontos = () => scrollTo.mock.calls.map((c) => (c[0] as { y: number }).y)

beforeEach(() => {
  jest.useFakeTimers()
  scrollTo.mockClear()
  cofre.clear()
  preferencias()
  usarFonte(1)
})

/** Os nomes dos botões do painel fixo de baixo, de cima para baixo. */
function botoesDoPainel() {
  return within(screen.getByTestId('painel-do-palco'))
    .getAllByRole('button')
    .map((b) => b.props.accessibilityLabel as string)
}

afterEach(() => {
  jest.useRealTimers()
})

describe('rolar sozinho: as contas (D100)', () => {
  test('uma linha da cifra a cada 8 batidas: a 72, letra 28, anda 11 pt por segundo', () => {
    expect(alturaDoParDeLinhas(28)).toBe(29 + 34 + 11)
    expect(velocidadeDaRolagem(72, 28)).toBeCloseTo(74 / (480 / 72))
    // Mais ritmo, mais rápido; letra maior, mais rápido (a linha é mais alta).
    expect(velocidadeDaRolagem(120, 28)).toBeGreaterThan(velocidadeDaRolagem(72, 28))
    expect(velocidadeDaRolagem(72, 42)).toBeGreaterThan(velocidadeDaRolagem(72, 28))
  })

  test('marcar o ritmo: a média dos intervalos dos 4 toques', () => {
    expect(ritmoDosToques([0, 833, 1667])).toBeNull()
    expect(ritmoDosToques([0, 833, 1667, 2500])).toBe(72)
    expect(ritmoDosToques([0, 500, 1000, 1500])).toBe(120)
    // Fora da faixa do cadastro (30 a 300), fica na borda.
    expect(ritmoDosToques([0, 100, 200, 300])).toBe(300)
  })

  test('mais devagar e mais rápido andam 10%, dentro da faixa', () => {
    expect(proximoRitmo(72, 'rapido')).toBe(79)
    expect(proximoRitmo(72, 'devagar')).toBe(65)
    expect(proximoRitmo(30, 'devagar')).toBe(30)
    expect(proximoRitmo(300, 'rapido')).toBe(300)
  })

  test('com Reduzir movimento, um salto de página no tempo que a rolagem levaria', () => {
    expect(intervaloDoSalto(500, 20)).toBe(20000)
    expect(intervaloDoSalto(500, 10_000)).toBe(1000)
  })
})

describe('rolar sozinho no Modo palco (D100)', () => {
  test('o ritmo vem do andamento da música', async () => {
    await render(<Palco andamentoBpm={84} />)
    expect(screen.getByText('Ritmo: 84 batidas por minuto')).toBeOnTheScreen()
  })

  test('sem andamento cadastrado, começa em 72', async () => {
    await render(<Palco />)
    expect(screen.getByText(`Ritmo: ${RITMO_PADRAO} batidas por minuto`)).toBeOnTheScreen()
  })

  test('"Rolar sozinho" desce devagar, sem animação de cada passo, e "Parar" para', async () => {
    await render(<Palco andamentoBpm={72} />)
    await medir()
    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    // Rolando: Parar e a velocidade ficam; tom e letra saem do caminho (cada um uma vez, D98).
    expect(screen.getByRole('button', { name: 'Parar' })).toBeOnTheScreen()
    expect(screen.getAllByRole('button', { name: 'Mais rápido' })).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Subir tom' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Rolar sozinho' })).toBeNull()

    await act(async () => {
      jest.advanceTimersByTime(1000)
    })
    const depoisDeUmSegundo = pontos()
    expect(depoisDeUmSegundo.length).toBeGreaterThan(10)
    // Sempre para baixo, e em 1 s anda o que a conta diz (letra do palco: 28).
    expect(depoisDeUmSegundo.at(-1)).toBeCloseTo(velocidadeDaRolagem(72, 28), 0)
    expect(
      scrollTo.mock.calls.every((c) => (c[0] as { animated: boolean }).animated === false),
    ).toBe(true)

    await fireEvent.press(screen.getByRole('button', { name: 'Parar' }))
    const chamadas = scrollTo.mock.calls.length
    await act(async () => {
      jest.advanceTimersByTime(2000)
    })
    expect(scrollTo.mock.calls.length).toBe(chamadas)
    expect(screen.getByRole('button', { name: 'Subir tom' })).toBeOnTheScreen()
  })

  test('tocar na cifra para a rolagem', async () => {
    await render(<Palco />)
    await medir()
    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    await fireEvent(screen.getByLabelText('Cifra'), 'touchStart')
    expect(screen.getByRole('button', { name: 'Rolar sozinho' })).toBeOnTheScreen()
    scrollTo.mockClear()
    await act(async () => {
      jest.advanceTimersByTime(1000)
    })
    expect(scrollTo).not.toHaveBeenCalled()
  })

  test('com o app em segundo plano, a rolagem para', async () => {
    await render(<Palco />)
    await medir()
    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    const ouvinte = jest.mocked(AppState.addEventListener).mock.calls.at(-1)?.[1] as (
      estado: string,
    ) => void
    await act(async () => ouvinte('background'))
    expect(screen.getByRole('button', { name: 'Rolar sozinho' })).toBeOnTheScreen()
  })

  test('ao sair da tela, nada mais rola', async () => {
    const { unmount } = await render(<Palco />)
    await medir()
    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    await act(async () => unmount())
    scrollTo.mockClear()
    await act(async () => {
      jest.advanceTimersByTime(2000)
    })
    expect(scrollTo).not.toHaveBeenCalled()
  })

  test('com Reduzir movimento, pula uma página por vez em vez de deslizar', async () => {
    preferencias(true)
    await render(<Palco andamentoBpm={72} />)
    await medir(500, 3000)
    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    const intervalo = intervaloDoSalto(500, velocidadeDaRolagem(72, 28))
    await act(async () => {
      jest.advanceTimersByTime(intervalo - 100)
    })
    expect(scrollTo).not.toHaveBeenCalled()
    await act(async () => {
      jest.advanceTimersByTime(100)
    })
    expect(pontos()).toEqual([400])
  })

  test('no fim da cifra, para sozinha', async () => {
    await render(<Palco andamentoBpm={300} />)
    await medir(500, 520)
    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    await act(async () => {
      jest.advanceTimersByTime(3000)
    })
    expect(Math.max(...pontos())).toBe(20)
    expect(screen.getByRole('button', { name: 'Rolar sozinho' })).toBeOnTheScreen()
  })

  test('"Mais rápido" e "Mais devagar" mudam o ritmo e ele fica lembrado por música', async () => {
    await render(<Palco andamentoBpm={72} />)
    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Mais rápido' }))
    expect(screen.getByText('Ritmo: 79 batidas por minuto')).toBeOnTheScreen()
    expect(JSON.parse(cofre.get(chaveDoRitmo(MUSICA)) ?? 'null')).toBe(79)
    await fireEvent.press(screen.getByRole('button', { name: 'Mais devagar' }))
    expect(JSON.parse(cofre.get(chaveDoRitmo(MUSICA)) ?? 'null')).toBe(72)
  })

  test('reabrir a música: o ritmo escolhido volta, no lugar do andamento cadastrado', async () => {
    cofre.set(chaveDoRitmo(MUSICA), JSON.stringify(90))
    await render(<Palco andamentoBpm={72} />)
    expect(await screen.findByText('Ritmo: 90 batidas por minuto')).toBeOnTheScreen()
  })

  test('"Marcar o ritmo": quatro toques no ritmo e o andamento aparece calculado', async () => {
    const agora = jest.spyOn(Date, 'now')
    await render(<Palco />)
    for (const [i, instante] of [0, 833, 1667, 2500].entries()) {
      agora.mockReturnValue(10_000 + instante)
      const nome =
        i === 0 ? 'Marcar o ritmo' : `Toque mais ${4 - i} ${4 - i === 1 ? 'vez' : 'vezes'}`
      await fireEvent.press(screen.getByRole('button', { name: nome }))
    }
    expect(screen.getByText('Ritmo: 72 batidas por minuto')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Marcar o ritmo' })).toBeOnTheScreen()
    expect(JSON.parse(cofre.get(chaveDoRitmo(MUSICA)) ?? 'null')).toBe(72)
    agora.mockRestore()
  })

  test('aberto da Biblioteca (uma música só): sem "1 de 1" e sem Anterior e Próxima', async () => {
    await render(<Palco />)
    expect(screen.queryByText('1 de 1')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Música anterior' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Sair do palco' })).toBeOnTheScreen()
  })

  test('"Rolar sozinho" e "Parar" ficam no mesmo lugar: a última linha do painel, nos dois estados', async () => {
    await render(<Palco naLista />)
    await medir()
    // Parado: ritmo, tom e letra acima; o botão de rolar por último, na largura toda.
    expect(botoesDoPainel()).toEqual([
      'Música anterior',
      'Próxima música',
      'Marcar o ritmo',
      'Descer tom',
      'Subir tom',
      'Letra menor',
      'Letra maior',
      'Rolar sozinho',
    ])
    const rolar = screen.getByRole('button', { name: 'Rolar sozinho' })
    await fireEvent.press(rolar)
    // Rolando: a velocidade acima e "Parar" na mesma última linha. O painel fica preso embaixo,
    // então o segundo toque cai em "Parar", nunca em "Anterior".
    expect(botoesDoPainel()).toEqual([
      'Música anterior',
      'Próxima música',
      'Mais devagar',
      'Mais rápido',
      'Parar',
    ])
    await fireEvent.press(screen.getByRole('button', { name: 'Parar' }))
    expect(botoesDoPainel().at(-1)).toBe('Rolar sozinho')
  })

  test('com fonte grande, tom e letra vão para a folha "Tom e letra"; fixos, só o essencial', async () => {
    usarFonte(2)
    await render(<Palco naLista />)
    await medir()
    expect(botoesDoPainel()).toEqual([
      'Música anterior',
      'Próxima música',
      'Tom e letra',
      'Rolar sozinho',
    ])
    expect(screen.queryByRole('button', { name: 'Subir tom' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Letra maior' })).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: 'Tom e letra' }))
    expect(await screen.findByRole('header', { name: 'Tom e letra' })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Subir tom' }))
    // O resultado aparece na própria folha (ela cobre a cifra).
    expect(screen.getByText(/^Tom A♭.*Ritmo: 72 batidas por minuto$/)).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Letra maior' })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Marcar o ritmo' })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByRole('button', { name: 'Subir tom' })).toBeNull()

    // Rolando, com fonte grande: a velocidade e "Parar", ainda na última linha.
    await fireEvent.press(screen.getByRole('button', { name: 'Rolar sozinho' }))
    expect(botoesDoPainel().at(-1)).toBe('Parar')
    expect(screen.queryByRole('button', { name: 'Tom e letra' })).toBeNull()
  })
})
