import { screen, userEvent } from '@testing-library/react-native'
import { router } from 'expo-router'

import { BASE, renderizarTela } from '@/testes/telas'

import { TelaAjustesDaComunidade } from '../TelaAjustesDaComunidade'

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

const mural = (pedidosDeEntrada: number) => () => ({
  status: 200,
  corpo: {
    avisos: { total: 0, destaque: null },
    oracao: { novos: 0 },
    pessoas: { total: 3 },
    organizacao: { pedidosDeEntrada },
  },
})

beforeEach(() => jest.clearAllMocks())

describe('Ajustes da comunidade (D133: era a "Organização" da aba Comunidade)', () => {
  test('o organizador: Relatórios, Locais, Modelos e Limpar; nada da administração', async () => {
    await renderizarTela(<TelaAjustesDaComunidade />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/mural`]: mural(0) },
    })
    const usuario = userEvent.setup()
    for (const [nome, rota] of [
      ['Relatórios', '/relatorios'],
      ['Locais', '/locais'],
      ['Modelos', '/modelos'],
      ['Limpar próximos encontros', '/limpar-proximos-encontros'],
    ] as const) {
      await usuario.press(await screen.findByRole('button', { name: new RegExp(`^${nome}[.]`) }))
      expect(router.push).toHaveBeenLastCalledWith(rota)
    }
    expect(screen.queryByRole('button', { name: /^Denúncias[.]/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Configurações[.]/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Código da comunidade[.]/ })).toBeNull()
  })

  test('o administrador: Configurações, código, denúncias e pedidos com o número esperando', async () => {
    await renderizarTela(<TelaAjustesDaComunidade />, {
      papel: 'admin',
      rotas: { [`GET ${BASE}/mural`]: mural(1) },
    })
    const usuario = userEvent.setup()
    expect(await screen.findByRole('header', { name: /^Ajustes de / })).toBeOnTheScreen()
    await usuario.press(await screen.findByRole('button', { name: /^Configurações[.]/ }))
    expect(router.push).toHaveBeenLastCalledWith('/configurar-comunidade')
    await usuario.press(screen.getByRole('button', { name: /^Código da comunidade[.]/ }))
    expect(router.push).toHaveBeenLastCalledWith('/codigo-da-comunidade')
    await usuario.press(screen.getByRole('button', { name: /^Denúncias[.]/ }))
    expect(router.push).toHaveBeenLastCalledWith('/denuncias')
    await usuario.press(
      await screen.findByRole('button', {
        name: 'Pedidos de entrada e convites. 1 pedido esperando',
      }),
    )
    expect(router.push).toHaveBeenLastCalledWith('/pedidos-de-entrada')
  })

  test('o membro, aberto por link: diz que é da liderança e oferece voltar', async () => {
    await renderizarTela(<TelaAjustesDaComunidade />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/mural`]: mural(0) },
    })
    expect(await screen.findByText('Só a liderança mexe nos ajustes')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Relatórios[.]/ })).toBeNull()
  })
})
