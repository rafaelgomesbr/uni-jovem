import { act, fireEvent, userEvent, waitFor } from '@testing-library/react-native'
import * as LocalAuthentication from 'expo-local-authentication'
import * as SecureStore from 'expo-secure-store'

import { trancarCofre } from '@/servicos/armazenamentoDoRefresh'
import { pedidosPara, renderizarTela, respostaEu, screen } from '@/testes/telas'

import { TelaPlataforma } from '../../plataforma/TelaPlataforma'
import { TelaSeguranca } from '../TelaSeguranca'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  Redirect: () => null,
  usePreventRemove: jest.fn(() => jest.fn()),
}))
jest.mock('@/utilidades/confirmar', () => ({ confirmar: jest.fn(async () => true) }))

const cofre = (SecureStore as unknown as { __cofre: Map<string, string> }).__cofre
const autenticar = LocalAuthentication.authenticateAsync as jest.Mock
const google = jest.requireMock('@react-native-google-signin/google-signin') as {
  __responder: (r: unknown) => void
}

const SEM_CONTAS = { provedores: [], disponiveis: ['google', 'apple'] }

beforeEach(() => {
  jest.clearAllMocks()
  cofre.clear()
  trancarCofre()
  autenticar.mockResolvedValue({ success: true })
  delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
})

describe('Perfil, Segurança', () => {
  test('liga o Face ID com a biometria simulada e mostra "Ligado" além da chave', async () => {
    cofre.set('uj.refresh', 'refresh-desta-sessao')
    await renderizarTela(<TelaSeguranca />, {
      rotas: { 'GET /api/v1/eu/provedores': () => ({ status: 200, corpo: SEM_CONTAS }) },
    })

    const chave = await screen.findByRole('switch', { name: 'Entrar com Face ID' })
    expect(screen.getByText('Desligado')).toBeOnTheScreen()
    await act(async () => {
      // Interruptor (2.12.8): a linha inteira é o controle; tocar liga.
      await fireEvent.press(chave)
    })

    await waitFor(() => expect(screen.getByText('Ligado')).toBeOnTheScreen())
    expect(autenticar).toHaveBeenCalledWith(
      expect.objectContaining({ promptMessage: 'Confirme para usar o Face ID' }),
    )
    expect(cofre.has('uj.refresh')).toBe(false)
    expect(cofre.get('uj.biometria.ligada')).toBe('1')
  })

  test('Face ID recusado: a chave volta e a mensagem é humana', async () => {
    cofre.set('uj.refresh', 'refresh-desta-sessao')
    autenticar.mockResolvedValue({ success: false, error: 'user_cancel' })
    await renderizarTela(<TelaSeguranca />, {
      rotas: { 'GET /api/v1/eu/provedores': () => ({ status: 200, corpo: SEM_CONTAS }) },
    })
    const chave = await screen.findByRole('switch', { name: 'Entrar com Face ID' })
    await act(async () => {
      // Interruptor (2.12.8): a linha inteira é o controle; tocar liga.
      await fireEvent.press(chave)
    })
    expect(
      await screen.findByText(
        'Não deu para confirmar o Face ID. Tente de novo ou deixe para depois.',
      ),
    ).toBeOnTheScreen()
    expect(screen.getByText('Desligado')).toBeOnTheScreen()
  })

  test('conta Google conectada aparece com o e-mail e pode ser desconectada', async () => {
    const { servidor } = await renderizarTela(<TelaSeguranca />, {
      rotas: {
        'GET /api/v1/eu/provedores': () => ({
          status: 200,
          corpo: {
            provedores: [
              { provedor: 'google', email: 'ana@gmail.com', conectadaEm: '2026-11-14T10:00:00Z' },
            ],
            disponiveis: ['google', 'apple'],
          },
        }),
        'DELETE /api/v1/eu/provedores/google': () => ({ status: 200, corpo: { ok: true } }),
      },
    })
    expect(await screen.findByText('Conectada: ana@gmail.com')).toBeOnTheScreen()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Desconectar a conta Google' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'DELETE', '/api/v1/eu/provedores/google')).toHaveLength(1),
    )
  })

  test('conectar o Google: sem senha no começo, o botão já habilitado e só o token vai à API', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'ios-123.apps.googleusercontent.com'
    let conectada = false
    const { servidor } = await renderizarTela(<TelaSeguranca />, {
      rotas: {
        'GET /api/v1/eu/provedores': () => ({
          status: 200,
          corpo: conectada
            ? {
                provedores: [
                  { provedor: 'google', email: 'ana@gmail.com', conectadaEm: '2026-12-01' },
                ],
                disponiveis: ['google', 'apple'],
              }
            : SEM_CONTAS,
        }),
        'POST /api/v1/eu/provedores/google': () => {
          conectada = true
          return {
            status: 200,
            corpo: { provedor: 'google', email: 'ana@gmail.com', conectadaEm: '2026-12-01' },
          }
        },
      },
    })
    const conectar = await screen.findByRole('button', { name: 'Conectar com o Google' })
    expect(conectar).toBeEnabled()
    expect(screen.queryByLabelText('Sua senha do Uni Jovem')).toBeNull()
    // Nada aberto para fechar: sem "Cancelar" (D98).
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull()

    await userEvent.setup().press(conectar)
    await act(async () => {
      google.__responder({ type: 'success', data: { idToken: 'token-para-conectar' } })
    })
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', '/api/v1/eu/provedores/google')[0]?.corpo).toEqual({
        idToken: 'token-para-conectar',
      }),
    )
    expect(await screen.findByText('Conectada: ana@gmail.com')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Conectar com o Google' })).toBeNull()
  })

  test('Google com outro e-mail: a API pede a senha, o campo aparece e a nova tentativa a leva', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'ios-123.apps.googleusercontent.com'
    const { servidor } = await renderizarTela(<TelaSeguranca />, {
      rotas: {
        'GET /api/v1/eu/provedores': () => ({ status: 200, corpo: SEM_CONTAS }),
        'POST /api/v1/eu/provedores/google': (pedido) => {
          const corpo = pedido.corpo as { senhaAtual?: string }
          if (!corpo.senhaAtual) {
            return {
              status: 403,
              corpo: {
                erro: 'senha_necessaria',
                mensagem:
                  'Essa conta do Google tem outro e-mail. Para conectar, digite a senha que você usa no Uni Jovem.',
              },
            }
          }
          if (corpo.senhaAtual !== 'minha senha de sempre') {
            return {
              status: 401,
              corpo: { erro: 'senha_incorreta', mensagem: 'Senha atual incorreta.' },
            }
          }
          return {
            status: 200,
            corpo: { provedor: 'google', email: 'outro@gmail.com', conectadaEm: '2026-12-01' },
          }
        },
      },
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: 'Conectar com o Google' }))
    await act(async () => {
      google.__responder({ type: 'success', data: { idToken: 'primeiro-token' } })
    })
    // O aviso diz QUAL senha: a do app, não a do Google (revisão de 01/12/2026).
    expect(
      await screen.findByText(
        'Essa conta do Google tem outro e-mail. Para conectar, digite a senha que você usa no Uni Jovem.',
      ),
    ).toBeOnTheScreen()
    const senha = screen.getByLabelText('Sua senha do Uni Jovem')
    // Um botão só, com o mesmo nome de antes: "Conectar com o Google".
    expect(screen.getAllByRole('button', { name: 'Conectar com o Google' })).toHaveLength(1)
    const deNovo = screen.getByRole('button', { name: 'Conectar com o Google' })

    // Sem a senha, o botão espera por ela (e diz por quê); nada vai à API.
    expect(deNovo).toBeDisabled()
    expect(screen.getByText('Digite primeiro a sua senha do Uni Jovem.')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', '/api/v1/eu/provedores/google')).toHaveLength(1)

    // Senha errada: o erro fica no próprio campo.
    await fireEvent.changeText(senha, 'senha errada')
    await usuario.press(deNovo)
    await act(async () => {
      google.__responder({ type: 'success', data: { idToken: 'segundo-token' } })
    })
    expect(
      await screen.findByText('Senha incorreta. Digite a senha que você usa no Uni Jovem.'),
    ).toBeOnTheScreen()

    await fireEvent.changeText(
      screen.getByLabelText('Sua senha do Uni Jovem'),
      'minha senha de sempre',
    )
    await usuario.press(screen.getByRole('button', { name: 'Conectar com o Google' }))
    await act(async () => {
      google.__responder({ type: 'success', data: { idToken: 'terceiro-token' } })
    })
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', '/api/v1/eu/provedores/google').at(-1)?.corpo).toEqual({
        idToken: 'terceiro-token',
        senhaAtual: 'minha senha de sempre',
      }),
    )
    await waitFor(() => expect(screen.queryByLabelText('Sua senha do Uni Jovem')).toBeNull())
  })

  test('conta sem senha e Google com outro e-mail: a mensagem diz para usar o mesmo e-mail', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'ios-123.apps.googleusercontent.com'
    await renderizarTela(<TelaSeguranca />, {
      rotas: {
        'GET /api/v1/eu/provedores': () => ({ status: 200, corpo: SEM_CONTAS }),
        'POST /api/v1/eu/provedores/google': () => ({
          status: 403,
          corpo: {
            erro: 'use_o_mesmo_email',
            mensagem: 'Use uma conta Google com o mesmo e-mail da sua conta.',
          },
        }),
      },
    })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Conectar com o Google' }))
    await act(async () => {
      google.__responder({ type: 'success', data: { idToken: 'token-de-outro-email' } })
    })
    expect(
      await screen.findByText('Use uma conta Google com o mesmo e-mail da sua conta.'),
    ).toBeOnTheScreen()
    // Sem senha para pedir: o campo não aparece.
    expect(screen.queryByLabelText('Sua senha do Uni Jovem')).toBeNull()
    expect(screen.getByRole('button', { name: 'Conectar com o Google' })).toBeEnabled()
  })

  test('código extra ao entrar: o Criador lê que o código é pedido na plataforma', async () => {
    const eu = respostaEu('admin')
    await renderizarTela(<TelaSeguranca />, {
      rotas: {
        'GET /api/v1/eu': () => ({
          status: 200,
          corpo: { ...eu, conta: { ...eu.conta, criador: true, doisFatores: true } },
        }),
        'GET /api/v1/eu/provedores': () => ({ status: 200, corpo: SEM_CONTAS }),
      },
    })
    expect(
      await screen.findByText(
        'Como Criador, o código é pedido nas ações da plataforma, não ao entrar.',
      ),
    ).toBeOnTheScreen()
    // O estado fica só no chip: o texto não repete "Ligado" (pedido do dono, 30/11/2026).
    expect(screen.getAllByText('Ligado').length).toBeGreaterThan(0)
    expect(screen.queryByText(/^Ligado[.:]/)).toBeNull()
  })
})

describe('step-up da plataforma', () => {
  test('sem prova recente, a tela pede o código; com ele, repete com o acesso novo', async () => {
    const eu = respostaEu('admin')
    let comProva = false
    const { servidor } = await renderizarTela(<TelaPlataforma />, {
      rotas: {
        'GET /api/v1/eu': () => ({
          status: 200,
          corpo: { ...eu, conta: { ...eu.conta, criador: true, doisFatores: true } },
        }),
        'GET /api/v1/plataforma/comunidades': () =>
          comProva
            ? {
                status: 200,
                corpo: {
                  comunidades: [
                    {
                      id: 'c1',
                      nome: 'Jovens Norte',
                      cor: '#5B4BDB',
                      estado: 'ativa',
                      membrosAtivos: 12,
                      adminsAtivos: 1,
                      exclusaoAgendadaPara: null,
                    },
                  ],
                },
              }
            : {
                status: 403,
                corpo: {
                  erro: 'segundo_fator_necessario',
                  mensagem: 'Confirme o código do seu autenticador para continuar.',
                },
              },
        'POST /api/auth/2fa/provar': () => {
          comProva = true
          return { status: 200, corpo: { acesso: 'acesso-com-prova' } }
        },
      },
    })

    const campo = await screen.findByLabelText('Código do app autenticador')
    await fireEvent.changeText(campo, '123456')
    await userEvent.setup().press(screen.getByRole('button', { name: 'Confirmar' }))

    expect(await screen.findByText('Jovens Norte')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', '/api/auth/2fa/provar')[0]?.corpo).toEqual({
      codigo: '123456',
    })
    const ultimo = pedidosPara(servidor, 'GET', '/api/v1/plataforma/comunidades').at(-1)
    expect(ultimo?.cabecalhos.authorization).toBe('Bearer acesso-com-prova')
  })
})
