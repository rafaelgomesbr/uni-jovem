/**
 * O convite em inglês e em espanhol (D102, F25-E02): quem recebe o link com o celular em outro
 * idioma vê a prévia, o consentimento sobre a fé e o convite vencido no idioma dele. Os nomes
 * (a comunidade) ficam como foram escritos.
 */
import { screen } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'

import { definirIdiomaAtivo } from '@/i18n'
import { renderizarTela } from '@/testes/telas'

import { TelaConvite } from '../TelaConvite'

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
  },
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
}))

const parametros = useLocalSearchParams as jest.Mock
const localizacao = jest.requireMock('expo-localization') as {
  __definirLocais: (locais: { languageTag: string }[]) => void
}

const TOKEN = 'c'.repeat(43)

function conviteValido() {
  return {
    'POST /api/auth/convite/consultar': () => ({
      status: 200,
      corpo: {
        situacao: 'valido',
        comunidade: { nome: 'Jovens Norte', cor: '#C2410C' },
        papel: 'membro',
      },
    }),
  }
}

function conviteVencido() {
  return {
    'POST /api/auth/convite/consultar': () => ({ status: 200, corpo: { situacao: 'expirado' } }),
  }
}

beforeEach(() => {
  parametros.mockReturnValue({ '#': `t=${TOKEN}` })
})

afterEach(() => {
  localizacao.__definirLocais([])
  definirIdiomaAtivo('pt-BR')
})

describe('convite com o celular em inglês', () => {
  beforeEach(() => localizacao.__definirLocais([{ languageTag: 'en-US' }]))

  test('a prévia, o botão de entrar e o bloco da fé em inglês; o nome da comunidade igual', async () => {
    await renderizarTela(<TelaConvite />, { rotas: conviteValido() })

    expect(await screen.findByText('You got an invitation')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Join Jovens Norte as Member' })).toBeOnTheScreen()
    expect(screen.getByText('About your faith')).toBeOnTheScreen()
    expect(screen.queryByText('Você recebeu um convite')).toBeNull()
  })

  test('o convite vencido explica em inglês o que fazer', async () => {
    await renderizarTela(<TelaConvite />, { rotas: conviteVencido() })

    expect(await screen.findByText('This invitation expired')).toBeOnTheScreen()
    expect(
      screen.getByText('Ask the community administrator for a new invitation.'),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Go to Home' })).toBeOnTheScreen()
  })
})

describe('convite com o celular em espanhol', () => {
  beforeEach(() => localizacao.__definirLocais([{ languageTag: 'es-MX' }]))

  test('a prévia, o botão de entrar e o bloco da fé em espanhol, tratando por tú', async () => {
    await renderizarTela(<TelaConvite />, { rotas: conviteValido() })

    expect(await screen.findByText('Recibiste una invitación')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Entrar a Jovens Norte como Miembro' }),
    ).toBeOnTheScreen()
    expect(screen.getByText('Sobre tu fe')).toBeOnTheScreen()
  })

  test('o convite vencido explica em espanhol o que fazer', async () => {
    await renderizarTela(<TelaConvite />, { rotas: conviteVencido() })

    expect(await screen.findByText('Esta invitación venció')).toBeOnTheScreen()
    expect(
      screen.getByText('Pide una invitación nueva a quien administra la comunidad.'),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Ir a Inicio' })).toBeOnTheScreen()
  })
})
