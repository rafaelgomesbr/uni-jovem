/**
 * O Início no idioma de cada pessoa (D102): com o celular em inglês ou em espanhol e a conta sem
 * escolha, o cartão do momento, a convocação e a semana já abrem no idioma, com a data no jeito
 * dele. O nome do encontro e a parte (dados da comunidade) ficam como foram escritos.
 */
import { screen } from '@testing-library/react-native'

import { definirIdiomaAtivo } from '@/i18n'
import { inicioComMomento, momentoDeTeste, parteDoMomento } from '@/testes/momento'
import { BASE, renderizarTela } from '@/testes/telas'
import { reiniciarAcordeoesDaSessao } from '@/ui/Acordeao'

import { reiniciarRespostas } from '../../escalas/respostasOtimistas'
import { reiniciarEncantosParaTestes } from '../encantos'
import { TelaInicio } from '../TelaInicio'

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

const localizacao = jest.requireMock('expo-localization') as {
  __definirLocais: (locais: { languageTag: string }[]) => void
}
const cofre = (jest.requireMock('expo-secure-store') as { __cofre: Map<string, string> }).__cofre

function abrirInicio() {
  return renderizarTela(<TelaInicio />, {
    papel: 'membro',
    rotas: {
      [`GET ${BASE}/inicio`]: () => ({
        status: 200,
        corpo: inicioComMomento(momentoDeTeste({ suaParte: [parteDoMomento()] })),
      }),
    },
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  cofre.clear()
  reiniciarEncantosParaTestes()
  reiniciarAcordeoesDaSessao()
  reiniciarRespostas()
})

afterEach(() => {
  localizacao.__definirLocais([])
  definirIdiomaAtivo('pt-BR')
})

describe('Início no idioma do celular', () => {
  test('em inglês: etiqueta, convocação, botões e a data no formato inglês', async () => {
    localizacao.__definirLocais([{ languageTag: 'en-US' }])
    await abrirInicio()

    expect(await screen.findByText('In 5 days, at 16:00')).toBeOnTheScreen()
    // A parte da pessoa vira frase no idioma (D119); o nome da etapa segue no rótulo do botão.
    expect(screen.getByText('You sing in worship')).toBeOnTheScreen()
    expect(screen.getByText('Waiting for your answer')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', {
        name: 'Accept the call to serve at Sábado Jovem, Louvor · Vocals',
      }),
    ).toBeOnTheScreen()
    // "Saturday 19 Dec · Salão da igreja": dia e mês em inglês, na ordem britânica; o nome do
    // encontro e o lugar não mudam.
    expect(
      screen.getByText(/^[A-Z][a-z]+day \d+ [A-Z][a-z]{2} · Salão da igreja$/),
    ).toBeOnTheScreen()
    expect(screen.getByText('Sábado Jovem')).toBeOnTheScreen()
    expect(screen.queryByText('Em 5 dias, às 16:00')).toBeNull()
  })

  test('em espanhol: etiqueta, convocação e botões, tratando por "tú"', async () => {
    localizacao.__definirLocais([{ languageTag: 'es-AR' }])
    await abrirInicio()

    expect(await screen.findByText('En 5 días, a las 16:00')).toBeOnTheScreen()
    expect(screen.getByText('Cantas en la alabanza')).toBeOnTheScreen()
    expect(screen.getByText('Esperando tu respuesta')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: /^No puedo ir: avisar a los líderes/ }),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Aguardando sua resposta')).toBeNull()
  })
})
