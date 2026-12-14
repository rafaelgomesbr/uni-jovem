import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import { BASE, COMUNIDADE, renderizarTela, respostaEu } from '@/testes/telas'
import { mostrarToast } from '@/ui/Toast'

import { TelaTrocarComunidade } from '../TelaTrocarComunidade'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  usePreventRemove: jest.fn(() => jest.fn()),
}))
jest.mock('@/ui/Toast', () => ({
  ...jest.requireActual('@/ui/Toast'),
  mostrarToast: jest.fn(),
}))

const OUTRA = '33333333-3333-4333-8333-000000000001'

function euComDuas() {
  const eu = respostaEu('membro')
  return {
    ...eu,
    comunidades: [
      ...eu.comunidades,
      { ...eu.comunidades[0]!, id: OUTRA, nome: 'Jovens Norte', papel: 'admin' },
    ],
  }
}

describe('trocar de comunidade (3.7.9)', () => {
  beforeEach(() => jest.clearAllMocks())

  test('a atual vem marcada; o toque troca, fecha a folha e confirma com toast', async () => {
    await renderizarTela(<TelaTrocarComunidade />, {
      rotas: { 'GET /api/v1/eu': () => ({ status: 200, corpo: euComDuas() }) },
    })
    const norte = await screen.findByRole('radio', {
      name: /^Jovens Norte\. Seu papel: Administrador/,
    })
    expect(norte).not.toBeChecked()
    await fireEvent.press(norte)
    await waitFor(() => expect(router.back).toHaveBeenCalled())
    expect(mostrarToast).toHaveBeenCalledWith({ texto: 'Agora em Jovens Norte' })
    expect(
      await screen.findByRole('radio', { name: /^Jovens Norte\..*Comunidade ativa agora\.$/ }),
    ).toBeChecked()
  })

  test('cada uma diz o que a pessoa é nela, em frase', async () => {
    await renderizarTela(<TelaTrocarComunidade />, {
      rotas: { 'GET /api/v1/eu': () => ({ status: 200, corpo: euComDuas() }) },
    })
    // A escolhida no teste anterior continua em uso (a sessão guarda): vale só a frase.
    expect(await screen.findByText(/^Você administra/)).toBeOnTheScreen()
    expect(screen.getByText(/^Você participa/)).toBeOnTheScreen()
  })

  test('"Entrar em outra", denunciar e sair da atual moram aqui; criar vai pela Plataforma (D140)', async () => {
    await renderizarTela(<TelaTrocarComunidade />, {
      rotas: {
        [`GET ${BASE}`]: () => ({
          status: 200,
          corpo: {
            id: COMUNIDADE,
            idPublico: 'publico-123',
            nome: 'Jovens Centro',
            cor: '#5B4BDB',
            fuso: 'America/Sao_Paulo',
            estado: 'ativa',
            validadeOfflineDias: 14,
            retencaoInscricoesDias: 90,
            versao: 1,
            meuPapel: 'membro',
          },
        }),
      },
    })
    await fireEvent.press(await screen.findByRole('button', { name: /^Entrar em outra/ }))
    expect(router.push).toHaveBeenLastCalledWith('/comece-por-aqui')
    expect(screen.queryByRole('button', { name: /^Criar comunidade/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Levar para a minha igreja/ })).toBeNull()
    await fireEvent.press(await screen.findByRole('button', { name: /^Denunciar Jovens Centro/ }))
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/denunciar-comunidade',
      params: { idPublico: 'publico-123', nome: 'Jovens Centro' },
    })
    expect(screen.getByRole('button', { name: /^Sair de Jovens Centro/ })).toBeOnTheScreen()
  })

  test('sem nenhuma comunidade: o vazio com ação aparece (nunca um corpo vazio)', async () => {
    await renderizarTela(<TelaTrocarComunidade />, {
      rotas: {
        'GET /api/v1/eu': () => ({
          status: 200,
          corpo: { ...respostaEu('membro'), comunidades: [] },
        }),
      },
    })
    expect(await screen.findByText('Nenhuma comunidade ainda')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Verificar de novo' })).toBeVisible()
  })
})
