import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { BASE, pedidosPara, renderizarTela } from '@/testes/telas'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'

import { TelaCodigoDaComunidade } from '../TelaCodigoDaComunidade'
import { TelaPedidosEConvites } from '../TelaPedidosEConvites'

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
jest.mock('@/utilidades/confirmar', () => ({ confirmar: jest.fn(async () => true) }))
jest.mock('@/ui/Toast', () => ({
  ...jest.requireActual('@/ui/Toast'),
  mostrarToast: jest.fn(),
}))

const PEDIDOS = {
  pedidos: [
    {
      id: 'pe1',
      nome: 'Pedro Alves',
      mensagem: 'Sou do grupo de sábado',
      origem: 'busca',
      estado: 'pendente',
      criadoEm: '2026-11-15T12:00:00.000Z',
      decididoEm: null,
    },
  ],
}

beforeEach(() => {
  jest.mocked(mostrarToast).mockClear()
  jest.mocked(confirmar).mockReset()
  jest.mocked(useLocalSearchParams).mockReturnValue({})
})

describe('N pessoas querem entrar (organização, D70 e D136)', () => {
  test('organizador vê o pedido, aceita e a API é chamada; convites não moram aqui', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ segmento: 'pedidos' })
    const { servidor } = await renderizarTela(<TelaPedidosEConvites />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/pedidos`]: () => ({ status: 200, corpo: PEDIDOS }),
        [`POST ${BASE}/pedidos/pe1/aceitar`]: () => ({ status: 200, corpo: { estado: 'aceito' } }),
      },
    })
    expect(await screen.findByText('“Sou do grupo de sábado”')).toBeOnTheScreen()
    expect(screen.getByRole('header', { name: '1 pessoa quer entrar' })).toBeOnTheScreen()
    expect(screen.getByText('Achou a comunidade pela busca.')).toBeOnTheScreen()
    expect(screen.getByText('Pela busca')).toBeOnTheScreen()
    expect(screen.getByText('15/11/2026, às 09:00')).toBeOnTheScreen()
    expect(screen.queryByRole('radio')).toBeNull()
    expect(pedidosPara(servidor, 'GET', `${BASE}/convites`)).toHaveLength(0)
    await fireEvent.press(screen.getByRole('button', { name: 'Aceitar o pedido de Pedro Alves' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${BASE}/pedidos/pe1/aceitar`)).toHaveLength(1),
    )
  })

  test('"Agora não" pergunta antes, com os 30 dias ("Cancelar" não manda nada)', async () => {
    jest.mocked(confirmar).mockResolvedValueOnce(false)
    const { servidor } = await renderizarTela(<TelaPedidosEConvites />, {
      papel: 'admin',
      rotas: {
        [`GET ${BASE}/pedidos`]: () => ({
          status: 200,
          corpo: {
            pedidos: [
              PEDIDOS.pedidos[0],
              { ...PEDIDOS.pedidos[0], id: 'pe2', nome: 'Lia Ramos', mensagem: null },
            ],
          },
        }),
      },
    })
    expect(await screen.findByRole('header', { name: '2 pessoas querem entrar' })).toBeOnTheScreen()
    expect(screen.getByText('Todas acharam a comunidade pela busca.')).toBeOnTheScreen()
    await fireEvent.press(await screen.findByRole('button', { name: 'Agora não para Pedro Alves' }))
    await waitFor(() => expect(confirmar).toHaveBeenCalledTimes(1))
    expect(jest.mocked(confirmar).mock.calls[0]?.[0]).toMatchObject({
      mensagem: 'A pessoa vê "Não aprovado" e só pode pedir de novo daqui a 30 dias.',
    })
    expect(pedidosPara(servidor, 'POST', `${BASE}/pedidos/pe1/recusar`)).toHaveLength(0)
    expect(pedidosPara(servidor, 'GET', `${BASE}/convites`)).toHaveLength(0)
  })

  test('ninguém esperando: o vazio leva ao Convidar', async () => {
    await renderizarTela(<TelaPedidosEConvites />, {
      papel: 'admin',
      rotas: { [`GET ${BASE}/pedidos`]: () => ({ status: 200, corpo: { pedidos: [] } }) },
    })
    expect(await screen.findByText('Ninguém esperando para entrar')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Convidar pessoas' }))
    expect(router.push).toHaveBeenLastCalledWith('/codigo-da-comunidade')
  })

  test('membro: a tela diz que é da organização e a API não é chamada', async () => {
    const { servidor } = await renderizarTela(<TelaPedidosEConvites />, { papel: 'membro' })
    expect(await screen.findByText('Pedidos de entrada são da organização')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'GET', `${BASE}/pedidos`)).toHaveLength(0)
  })
})

const CODIGO = {
  [`GET ${BASE}/codigo`]: () => ({
    status: 200,
    corpo: {
      codigo: 'ABCD2345',
      link: 'https://x/entrar/ABCD2345',
      modoEntrada: 'codigo_com_aprovacao',
    },
  }),
}

describe('Convites abertos, no Convidar (administração, D136)', () => {
  test('só por convite: sem QR, link nem folha que não funcionam; o convite para uma pessoa fica', async () => {
    await renderizarTela(<TelaCodigoDaComunidade />, {
      papel: 'admin',
      rotas: {
        [`GET ${BASE}/codigo`]: () => ({
          status: 200,
          corpo: { codigo: 'ABCD2345', link: 'https://x/entrar/ABCD2345', modoEntrada: 'convite' },
        }),
        [`GET ${BASE}/convites`]: () => ({ status: 200, corpo: { convites: [] } }),
      },
    })
    expect(await screen.findByText('Hoje a entrada é só por convite')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /^Convite para uma pessoa só[.]/ })).toBeOnTheScreen()
    expect(screen.queryByLabelText('QR para entrar na comunidade')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Mandar o link/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Folha para a parede/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Trocar código' })).toBeNull()
  })

  test('sem convites: a seção some e "Convite para uma pessoa só" cria o primeiro (D98)', async () => {
    await renderizarTela(<TelaCodigoDaComunidade />, {
      papel: 'admin',
      rotas: {
        ...CODIGO,
        [`GET ${BASE}/convites`]: () => ({ status: 200, corpo: { convites: [] } }),
      },
    })
    expect(
      await screen.findByRole('button', { name: /^Convite para uma pessoa só[.]/ }),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Ainda não há convites')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Convidar a primeira pessoa' })).toBeNull()
  })

  test('cancelar o convite pede confirmação antes de chamar a API', async () => {
    const { servidor } = await renderizarTela(<TelaCodigoDaComunidade />, {
      papel: 'admin',
      rotas: {
        ...CODIGO,
        [`GET ${BASE}/convites`]: () => ({
          status: 200,
          corpo: {
            convites: [
              {
                id: 'c1',
                papel: 'organizador',
                emailDestino: 'lia@exemplo.com',
                criadoEm: '2026-11-14T12:00:00.000Z',
                expiraEm: '2026-11-21T12:00:00.000Z',
                situacao: 'valido',
              },
            ],
          },
        }),
        [`POST ${BASE}/convites/c1/revogar`]: () => ({ status: 200, corpo: { ok: true } }),
      },
    })
    const usuario = userEvent.setup()
    const convite = await screen.findByRole('button', {
      name: /^Convite de Organizador\. Válido\. Para lia@exemplo\.com/,
    })
    expect(screen.getByText('Válido')).toBeOnTheScreen()
    // Tocar no convite abre a folha; "Cancelar convite" pede a confirmação nativa.
    jest.mocked(confirmar).mockResolvedValueOnce(false)
    await usuario.press(convite)
    await usuario.press(await screen.findByRole('button', { name: /^Cancelar convite/ }))
    await waitFor(() => expect(confirmar).toHaveBeenCalledTimes(1))
    expect(jest.mocked(confirmar).mock.calls[0]?.[0]).toMatchObject({
      titulo: 'Cancelar este convite?',
      destrutivo: true,
    })
    expect(pedidosPara(servidor, 'POST', `${BASE}/convites/c1/revogar`)).toHaveLength(0)

    jest.mocked(confirmar).mockResolvedValueOnce(true)
    await usuario.press(convite)
    await usuario.press(await screen.findByRole('button', { name: /^Cancelar convite/ }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${BASE}/convites/c1/revogar`)).toHaveLength(1),
    )
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({
        texto: 'Convite cancelado. O link deixou de funcionar.',
      }),
    )
  })
})
