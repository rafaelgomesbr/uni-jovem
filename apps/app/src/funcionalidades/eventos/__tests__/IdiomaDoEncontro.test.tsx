/**
 * O encontro no idioma da pessoa (D102): com o celular em inglês ou em espanhol, a página do
 * encontro (abas, "Quando e onde", a linha das inscrições) sai traduzida; o título e os nomes, que
 * são dados da comunidade, ficam como foram escritos.
 */
import { screen } from '@testing-library/react-native'

import { definirIdiomaAtivo } from '@/i18n'
import { EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import { BASE, COMUNIDADE, renderizarTela } from '@/testes/telas'

import { DetalheDoEvento } from '../DetalheDoEvento'

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    setParams: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
}))

const localizacao = jest.requireMock('expo-localization') as {
  __definirLocais: (locais: { languageTag: string }[]) => void
}

const CAMINHO = `${BASE}/eventos/${EVENTO_ID}`

function montar() {
  const evento = eventoDeTeste()
  return renderizarTela(<DetalheDoEvento comunidadeId={COMUNIDADE} eventoId={EVENTO_ID} />, {
    papel: 'organizador',
    rotas: {
      [`GET ${CAMINHO}`]: () => ({ status: 200, corpo: evento }),
      [`GET ${CAMINHO}/inscricoes`]: () => ({
        status: 200,
        corpo: { contagem: { confirmadas: 12, espera: 0, presentes: 0 }, inscricoes: [] },
      }),
      [`GET ${BASE}/minhas-escalas`]: () => ({ status: 200, corpo: { escalas: [] } }),
    },
  })
}

afterEach(() => {
  localizacao.__definirLocais([])
  definirIdiomaAtivo('pt-BR')
})

describe('Encontro em outro idioma', () => {
  test('celular em inglês: as seções, os dados do encontro e inscrições em inglês; o título fica', async () => {
    localizacao.__definirLocais([{ languageTag: 'en-US' }])
    await montar()
    expect(await screen.findByRole('header', { name: 'When and where' })).toBeOnTheScreen()
    expect(screen.getByRole('header', { name: 'Program' })).toBeOnTheScreen()
    expect(await screen.findByText('Meeting details')).toBeOnTheScreen()
    expect(await screen.findByText('12 of 20 spots filled')).toBeOnTheScreen()
    expect(screen.getAllByText(eventoDeTeste().titulo).length).toBeGreaterThan(0)
    expect(screen.queryByText('Dados do encontro')).toBeNull()
  })

  test('celular em espanhol: as mesmas partes em espanhol', async () => {
    localizacao.__definirLocais([{ languageTag: 'es-AR' }])
    await montar()
    expect(await screen.findByRole('header', { name: 'Cuándo y dónde' })).toBeOnTheScreen()
    expect(screen.getByRole('header', { name: 'Programa' })).toBeOnTheScreen()
    expect(await screen.findByText('Datos del encuentro')).toBeOnTheScreen()
    expect(await screen.findByText(/^12 de 20 /)).toBeOnTheScreen()
    expect(screen.queryByText('Dados do encontro')).toBeNull()
  })
})
