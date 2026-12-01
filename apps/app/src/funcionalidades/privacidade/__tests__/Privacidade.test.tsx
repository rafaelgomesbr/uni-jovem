import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'
import { Alert } from 'react-native'

import { COMUNIDADE, pedidosPara, renderizarTela } from '@/testes/telas'

import { TelaExcluirConta } from '../TelaExcluirConta'
import { TelaPrivacidade } from '../TelaPrivacidade'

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

describe('privacidade', () => {
  afterEach(() => jest.restoreAllMocks())

  test('exportar meus dados entrega o arquivo da API para compartilhar', async () => {
    const { shareAsync } = jest.requireMock('expo-sharing') as { shareAsync: jest.Mock }
    const { servidor } = await renderizarTela(<TelaPrivacidade />, {
      rotas: { 'GET /api/v1/eu/exportar': () => ({ status: 200, corpo: { conta: {} } }) },
    })
    await fireEvent.press(await screen.findByRole('button', { name: 'Gerar arquivo' }))
    await waitFor(() => expect(shareAsync).toHaveBeenCalled())
    expect(shareAsync.mock.calls.at(-1)![1]).toMatchObject({ mimeType: 'application/json' })
    expect(pedidosPara(servidor, 'GET', '/api/v1/eu/exportar')).toHaveLength(1)
  })

  test('excluir conta: único admin recebe o caminho para nomear outra pessoa', async () => {
    const dialogo = jest.spyOn(Alert, 'alert')
    const { servidor } = await renderizarTela(<TelaExcluirConta />, {
      papel: 'admin',
      rotas: {
        'POST /api/v1/eu/excluir-conta': () => ({
          status: 409,
          corpo: {
            erro: 'unico_admin',
            mensagem: 'Você é a única pessoa administradora de Jovens Centro.',
            acao: 'nomear_admin',
            comunidades: [{ id: COMUNIDADE, nome: 'Jovens Centro' }],
          },
        }),
      },
    })
    await fireEvent.changeText(await screen.findByLabelText('Senha'), 'minha senha')
    await fireEvent.press(screen.getByRole('button', { name: 'Excluir minha conta' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', '/api/v1/eu/excluir-conta')[0]?.corpo).toEqual({
        senha: 'minha senha',
      }),
    )
    // A senha e o botão vermelho já confirmam: sem diálogo repetindo a tela (pedido do dono, 30/11/2026).
    expect(dialogo).not.toHaveBeenCalled()
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Abrir os membros de Jovens Centro' }),
    )
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/comunidade'))
  })

  test('excluir conta pelo Google: o botão não diz "excluir", então uma pergunta curta antes', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'ios-123.apps.googleusercontent.com'
    const google = jest.requireMock('@react-native-google-signin/google-signin') as {
      __responder: (r: unknown) => void
    }
    const dialogo = jest
      .spyOn(Alert, 'alert')
      .mockImplementationOnce((_t, _m, b) => b?.[0]?.onPress?.())
      .mockImplementationOnce((_t, _m, b) => b?.at(-1)?.onPress?.())
    try {
      const { servidor } = await renderizarTela(<TelaExcluirConta />, {
        rotas: { 'POST /api/v1/eu/excluir-conta': () => ({ status: 200, corpo: { ok: true } }) },
      })
      const botao = await screen.findByRole('button', { name: 'Confirmar com o Google' })

      // "Cancelar" no diálogo: nada vai para a API.
      await fireEvent.press(botao)
      await act(async () => google.__responder({ type: 'success', data: { idToken: 't1' } }))
      await waitFor(() => expect(dialogo).toHaveBeenCalledTimes(1))
      expect(dialogo.mock.calls[0]?.[0]).toBe('Excluir sua conta?')
      expect(dialogo.mock.calls[0]?.[1]).toBe('Isso não pode ser desfeito.')
      expect(pedidosPara(servidor, 'POST', '/api/v1/eu/excluir-conta')).toHaveLength(0)

      // "Excluir minha conta" no diálogo: o token novo do Google vai como prova.
      await fireEvent.press(botao)
      await act(async () => google.__responder({ type: 'success', data: { idToken: 't2' } }))
      await waitFor(() =>
        expect(pedidosPara(servidor, 'POST', '/api/v1/eu/excluir-conta')[0]?.corpo).toEqual({
          provedor: 'google',
          idToken: 't2',
        }),
      )
      expect(dialogo).toHaveBeenCalledTimes(2)
    } finally {
      delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
    }
  })
})
