/**
 * D145: o sol do meio da barra sem palavra escrita. Quem enxerga vê o sol tremer de tempo em
 * tempo; o leitor de tela ouve o nome. O tremor roda por um temporizador (nada entre um e outro),
 * desliga com "Reduzir movimento" e some quando o botão sai da tela.
 */
import { render, screen, userEvent } from '@testing-library/react-native'

import { BotaoNovo, DURACAO_DO_PULSO, PAUSA_ENTRE_PULSOS } from '../BotaoNovo'

jest.mock('../acessibilidade', () => ({
  ...jest.requireActual('../acessibilidade'),
  usePreferenciasDeAcessibilidade: jest.fn(),
}))

const { usePreferenciasDeAcessibilidade } = jest.requireMock('../acessibilidade') as {
  usePreferenciasDeAcessibilidade: jest.Mock
}

const NOME = 'Novo: o que você quer fazer?'
const INTERVALO = PAUSA_ENTRE_PULSOS + DURACAO_DO_PULSO

function preferir(reduzirMovimento: boolean) {
  usePreferenciasDeAcessibilidade.mockReturnValue({
    reduzirMovimento,
    reduzirTransparencia: false,
    aumentarContraste: false,
  })
}

function temporizadoresDoSol(espiao: jest.SpyInstance) {
  return espiao.mock.calls.filter(([, ms]) => ms === INTERVALO)
}

afterEach(() => jest.restoreAllMocks())

describe('BotaoNovo (D145)', () => {
  test('sem palavra no sol: só o nome para o leitor de tela, e tocar abre a folha', async () => {
    preferir(false)
    const aoPressionar = jest.fn()
    await render(<BotaoNovo nomeAcessivel={NOME} aoPressionar={aoPressionar} />)

    expect(screen.queryByText('Novo')).toBeNull()
    await userEvent.setup().press(screen.getByRole('button', { name: NOME }))
    expect(aoPressionar).toHaveBeenCalledTimes(1)
  })

  test('treme de 4 a 5 s em 4 a 5 s, por temporizador, e para ao sair da tela', async () => {
    preferir(false)
    const liga = jest.spyOn(globalThis, 'setInterval')
    const desliga = jest.spyOn(globalThis, 'clearInterval')
    const { unmount } = await render(<BotaoNovo nomeAcessivel={NOME} aoPressionar={jest.fn()} />)

    expect(PAUSA_ENTRE_PULSOS).toBeGreaterThanOrEqual(4000)
    expect(PAUSA_ENTRE_PULSOS).toBeLessThanOrEqual(5000)
    expect(DURACAO_DO_PULSO).toBeLessThan(1000)
    const ligados = temporizadoresDoSol(liga)
    expect(ligados).toHaveLength(1)

    const id = liga.mock.results[liga.mock.calls.indexOf(ligados[0]!)]!.value as unknown
    await unmount()
    expect(desliga).toHaveBeenCalledWith(id)
  })

  test('com "Reduzir movimento", o sol fica parado (nenhum temporizador)', async () => {
    preferir(true)
    const liga = jest.spyOn(globalThis, 'setInterval')
    await render(<BotaoNovo nomeAcessivel={NOME} aoPressionar={jest.fn()} />)

    expect(temporizadoresDoSol(liga)).toHaveLength(0)
    expect(screen.getByRole('button', { name: NOME })).toBeOnTheScreen()
  })
})
