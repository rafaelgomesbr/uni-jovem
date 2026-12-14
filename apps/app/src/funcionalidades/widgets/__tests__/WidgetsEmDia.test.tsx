import { screen, waitFor } from '@testing-library/react-native'

import { aoEncerrarSessao } from '@/estado/aoEncerrarSessao'
import type { RespostaDoInicioComMomento } from '@/funcionalidades/inicio/consultas'
import { aHoras, inicioComMomento, momentoDeTeste, parteDoMomento } from '@/testes/momento'
import { BASE, FUSO, renderizarTela } from '@/testes/telas'

import ParaResponder from '../ParaResponder'
import ProximoEncontro from '../ProximoEncontro'
import { TelaNaTelaDeInicio } from '../TelaNaTelaDeInicio'
import { publicarNosWidgets, WidgetsEmDia } from '../WidgetsEmDia'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({})),
}))

const linha = ProximoEncontro.updateTimeline as jest.Mock
const responder = ParaResponder.updateSnapshot as jest.Mock

const comParte = () =>
  inicioComMomento(
    momentoDeTeste({ suaParte: [parteDoMomento({ estado: 'confirmada' })] }),
  ) as unknown as RespostaDoInicioComMomento

describe('widgets da tela de início (D144)', () => {
  beforeEach(() => jest.clearAllMocks())

  test('no iPhone, o próximo encontro vai como linha do tempo e o "Para responder" como quadro', () => {
    publicarNosWidgets(comParte(), 'pt-BR', FUSO, new Date(aHoras(-20)))
    const entradas = linha.mock.calls[0]?.[0] as { date: Date; props: { rotulo: string } }[]
    expect(entradas[0]?.props).toMatchObject({
      rotulo: 'Amanhã',
      titulo: 'Sábado Jovem',
      parte: 'Você: Vocal',
    })
    expect(entradas[0]?.date).toBeInstanceOf(Date)
    expect(responder).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'vazio' }))
  })

  test('ao sair da conta, os widgets voltam a "Abra o app", sem dado de quem saiu', async () => {
    await aoEncerrarSessao('conta-eu')
    const entradas = linha.mock.calls.at(-1)?.[0] as { props: Record<string, unknown> }[]
    expect(entradas).toHaveLength(1)
    expect(entradas[0]?.props).toMatchObject({ tipo: 'fora', titulo: '', parte: '' })
    expect(responder).toHaveBeenLastCalledWith(
      expect.objectContaining({ tipo: 'fora', titulo: '' }),
    )
  })

  test('com o app aberto, o que o Início leu chega aos widgets', async () => {
    await renderizarTela(<WidgetsEmDia />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/inicio`]: () => ({ status: 200, corpo: comParte() }) },
    })
    await waitFor(() => expect(linha).toHaveBeenCalled())
    const entradas = linha.mock.calls.at(-1)?.[0] as { props: { titulo: string } }[]
    expect(entradas[0]?.props.titulo).toBe('Sábado Jovem')
  })

  test('a folha mostra a prévia com o encontro de verdade e os passos do iPhone', async () => {
    await renderizarTela(<TelaNaTelaDeInicio />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/inicio`]: () => ({ status: 200, corpo: comParte() }) },
    })
    expect(
      await screen.findByLabelText(/^Prévia do quadro: .*Sábado Jovem\. Você: Vocal$/),
    ).toBeOnTheScreen()
    expect(screen.getByText('2. Toque em Editar e em Adicionar widget.')).toBeOnTheScreen()
    expect(
      screen.getByText('3. Procure Blesseven e escolha Próximo encontro ou Para responder.'),
    ).toBeOnTheScreen()
  })
})
