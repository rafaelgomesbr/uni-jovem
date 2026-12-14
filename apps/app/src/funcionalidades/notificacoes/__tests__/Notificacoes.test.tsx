import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import * as Notifications from 'expo-notifications'
import { router } from 'expo-router'

import { BASE, pedidosPara, renderizarTela } from '@/testes/telas'

import { reiniciarPermissaoParaTestes } from '../permissao'
import { TelaAvisosUmPorUm, TelaNotificacoes } from '../TelaNotificacoes'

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

const CONTA = { versiculo: { ativo: true, hora: '07:00' }, aparelhoAtual: { registrado: false } }

function preferencias(todas: boolean) {
  return {
    todas,
    tipos: [
      { tipo: 'eventos', ativo: true },
      { tipo: 'escalas', ativo: false },
    ],
  }
}

/** Permissão do sistema já concedida (o caso comum depois do primeiro uso). */
function permitido() {
  ;(Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({
    granted: true,
    canAskAgain: true,
    status: 'granted',
    expires: 'never',
    ios: { status: 2 },
  })
}

describe('notificações, "Escolher um por um" (D68, D139)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    reiniciarPermissaoParaTestes()
    permitido()
  })

  test('interruptor por tipo manda só aquele tipo', async () => {
    const { servidor } = await renderizarTela(<TelaAvisosUmPorUm />, {
      papel: 'membro',
      rotas: {
        'GET /api/v1/eu/notificacoes': () => ({ status: 200, corpo: CONTA }),
        [`GET ${BASE}/notificacoes/preferencias`]: () => ({
          status: 200,
          corpo: preferencias(true),
        }),
        [`PUT ${BASE}/notificacoes/preferencias`]: () => ({
          status: 200,
          corpo: {
            todas: true,
            tipos: [
              { tipo: 'eventos', ativo: true },
              { tipo: 'escalas', ativo: true },
            ],
          },
        }),
      },
    })

    expect(await screen.findByRole('switch', { name: 'Receber de Jovens Centro' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Encontros' })).toBeChecked()
    // A palavra "escala" saiu da interface (D68): o tipo da API é `escalas`, a pessoa lê "Convocações".
    const convocacoes = screen.getByRole('switch', { name: 'Convocações' })
    expect(convocacoes).not.toBeChecked()
    expect(screen.queryByRole('switch', { name: 'Escalas' })).toBeNull()

    await fireEvent.press(convocacoes)
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PUT', `${BASE}/notificacoes/preferencias`)[0]?.corpo).toEqual({
        tipos: { escalas: true },
      }),
    )
  })

  test('com o principal desligado, os tipos ficam desabilitados e dizem por quê', async () => {
    await renderizarTela(<TelaAvisosUmPorUm />, {
      papel: 'membro',
      rotas: {
        'GET /api/v1/eu/notificacoes': () => ({ status: 200, corpo: CONTA }),
        [`GET ${BASE}/notificacoes/preferencias`]: () => ({
          status: 200,
          corpo: preferencias(false),
        }),
      },
    })

    expect(
      await screen.findByRole('switch', { name: 'Receber de Jovens Centro' }),
    ).not.toBeChecked()
    const eventos = screen.getByRole('switch', { name: 'Encontros' })
    expect(eventos).toBeDisabled()
    expect(eventos).not.toBeChecked()
    expect(screen.getAllByText('Ligue "Receber de Jovens Centro" para escolher.')).toHaveLength(2)
  })

  test('os nomes dos tipos são os da pessoa: Encontros, Convocações, Pedidos de ajuda', async () => {
    await renderizarTela(<TelaAvisosUmPorUm />, {
      papel: 'membro',
      rotas: {
        'GET /api/v1/eu/notificacoes': () => ({ status: 200, corpo: CONTA }),
        [`GET ${BASE}/notificacoes/preferencias`]: () => ({
          status: 200,
          corpo: {
            todas: true,
            tipos: [
              { tipo: 'eventos', ativo: true },
              { tipo: 'escalas', ativo: true },
              { tipo: 'substituicoes', ativo: true },
            ],
          },
        }),
      },
    })
    expect(await screen.findByRole('switch', { name: 'Encontros' })).toBeOnTheScreen()
    expect(screen.getByRole('switch', { name: 'Convocações' })).toBeOnTheScreen()
    expect(screen.getByRole('switch', { name: 'Pedidos de ajuda' })).toBeOnTheScreen()
    expect(screen.queryByText(/substituição|escala/i)).toBeNull()
  })
})

describe('notificações, "Quando o app me avisa" (D139)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    reiniciarPermissaoParaTestes()
    permitido()
  })

  test('quanto avisar e os dois silêncios valem no toque, para a conta toda', async () => {
    const { servidor } = await renderizarTela(<TelaNotificacoes />, {
      papel: 'membro',
      rotas: {
        'GET /api/v1/eu/notificacoes': () => ({ status: 200, corpo: CONTA }),
        'PUT /api/v1/eu/notificacoes': (p) => ({
          status: 200,
          corpo: {
            versiculo: CONTA.versiculo,
            nivel: 'tudo',
            silencioNoturno: true,
            silencioNoEncontro: true,
            ...(p.corpo as object),
          },
        }),
      },
    })
    expect(await screen.findByText('Permitidas no sistema')).toBeOnTheScreen()
    // Sem a escolha (API anterior), vale "Tudo" e os silêncios ligados.
    expect(await screen.findByRole('radio', { name: /^Tudo/ })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Silêncio à noite' })).toBeChecked()
    expect(screen.getByRole('switch', { name: 'Durante o encontro' })).toBeChecked()
    expect(
      screen.getByText('Encontro cancelado ou adiado sempre avisa, em qualquer escolha.'),
    ).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('radio', { name: /^Só o que pede a minha resposta/ }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PUT', '/api/v1/eu/notificacoes')[0]?.corpo).toEqual({
        nivel: 'resposta',
      }),
    )
    expect(screen.getByRole('radio', { name: /^Só o que pede a minha resposta/ })).toBeChecked()

    await fireEvent.press(screen.getByRole('switch', { name: 'Silêncio à noite' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PUT', '/api/v1/eu/notificacoes')[1]?.corpo).toEqual({
        silencioNoturno: false,
      }),
    )
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: 'Silêncio à noite' })).not.toBeChecked(),
    )
  })

  test('o versículo liga e desliga aqui; o horário e "um por um" abrem as telas deles', async () => {
    const { servidor } = await renderizarTela(<TelaNotificacoes />, {
      papel: 'membro',
      rotas: {
        'GET /api/v1/eu/notificacoes': () => ({ status: 200, corpo: CONTA }),
        'PUT /api/v1/eu/notificacoes': () => ({
          status: 200,
          corpo: { versiculo: { ativo: false, hora: '07:00' } },
        }),
      },
    })
    expect(await screen.findByText('Às 07:00')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Mudar o horário do versículo' }))
    expect(router.push).toHaveBeenCalledWith('/versiculo')
    await fireEvent.press(screen.getByRole('button', { name: /^Escolher um por um/ }))
    expect(router.push).toHaveBeenCalledWith('/notificacoes/um-por-um')

    await fireEvent.press(screen.getByRole('switch', { name: 'Versículo do dia' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PUT', '/api/v1/eu/notificacoes')[0]?.corpo).toEqual({
        versiculoAtivo: false,
      }),
    )
    expect(await screen.findByText('Desligado')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Mudar o horário do versículo' })).toBeNull()
  })

  test('"Na tela do celular" leva à folha que ensina a pôr o widget (D144)', async () => {
    await renderizarTela(<TelaNotificacoes />, {
      papel: 'membro',
      rotas: { 'GET /api/v1/eu/notificacoes': () => ({ status: 200, corpo: CONTA }) },
    })
    expect(await screen.findByText('Na tela do celular')).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: /^Pôr o próximo encontro na tela de início/ }),
    )
    expect(router.push).toHaveBeenCalledWith('/na-tela-de-inicio')
  })
})
