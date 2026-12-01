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

    expect(await screen.findByText('IN 5 DAYS')).toBeOnTheScreen()
    // A função padrão da banda sai em inglês; o título da etapa ("Louvor") é da comunidade.
    expect(screen.getByText('Your part: Louvor · Vocals')).toBeOnTheScreen()
    expect(screen.getByText('Waiting for your answer')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', {
        name: 'Accept the call to serve at Sábado Jovem, Louvor · Vocals',
      }),
    ).toBeOnTheScreen()
    // "Sat 28 Nov · 16:00": dia da semana e mês em inglês, na ordem britânica; o nome do encontro
    // não muda.
    expect(screen.getByText(/^[A-Z][a-z]{2} \d+ [A-Z][a-z]{2} · 16:00$/)).toBeOnTheScreen()
    expect(screen.getByText('Sábado Jovem')).toBeOnTheScreen()
    expect(screen.queryByText('EM 5 DIAS')).toBeNull()
  })

  test('em espanhol: etiqueta, convocação e botões, tratando por "tú"', async () => {
    localizacao.__definirLocais([{ languageTag: 'es-AR' }])
    await abrirInicio()

    expect(await screen.findByText('EN 5 DÍAS')).toBeOnTheScreen()
    expect(screen.getByText('Tu parte: Louvor · Voz')).toBeOnTheScreen()
    expect(screen.getByText('Esperando tu respuesta')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: /^No puedo ir: avisar a los líderes/ }),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Aguardando sua resposta')).toBeNull()
  })
})
