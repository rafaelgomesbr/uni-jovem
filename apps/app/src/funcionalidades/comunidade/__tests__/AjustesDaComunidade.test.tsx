import { screen, userEvent, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import { mostrarToast } from '@/ui/Toast'
import { BASE, COMUNIDADE, FUSO, pedidosPara, renderizarTela } from '@/testes/telas'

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

jest.mock('@/ui/Toast', () => ({
  ...jest.requireActual('@/ui/Toast'),
  mostrarToast: jest.fn(),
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

describe('Ajustes da comunidade (D133 e D136, versão C)', () => {
  test('o organizador: Lugares, Modelos de roteiro, Relatórios e Limpar; nada da administração', async () => {
    await renderizarTela(<TelaAjustesDaComunidade />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/mural`]: mural(0),
        [`GET ${BASE}/locais`]: () => ({
          status: 200,
          corpo: {
            locais: [
              { id: 'l1', nome: 'Salão', tipo: 'presencial', endereco: null },
              { id: 'l2', nome: 'Antigo', tipo: 'presencial', endereco: null, arquivado: true },
            ],
          },
        }),
        [`GET ${BASE}/modelos`]: () => ({
          status: 200,
          corpo: { embutidos: [], daComunidade: [{ id: 'm1' }, { id: 'm2' }] },
        }),
      },
    })
    const usuario = userEvent.setup()
    expect(await screen.findByRole('button', { name: 'Lugares. 1 lugar' })).toBeOnTheScreen()
    expect(
      await screen.findByRole('button', { name: 'Modelos de roteiro. 2 modelos' }),
    ).toBeOnTheScreen()
    for (const [nome, rota] of [
      ['Lugares', '/locais'],
      ['Modelos de roteiro', '/modelos'],
      ['Relatórios', '/relatorios'],
      ['Limpar próximos encontros', '/limpar-proximos-encontros'],
    ] as const) {
      await usuario.press(await screen.findByRole('button', { name: new RegExp(`^${nome}[.]`) }))
      expect(router.push).toHaveBeenLastCalledWith(rota)
    }
    expect(screen.queryByLabelText('Nome da comunidade')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Denúncias[.]/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Configurações[.]/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Convidar pessoas[.]/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Excluir a comunidade[.]/ })).toBeNull()
  })

  test('o administrador: nome, chave da aprovação e o resto da organização, sem repetir destino', async () => {
    await renderizarTela(<TelaAjustesDaComunidade />, {
      papel: 'admin',
      rotas: { [`GET ${BASE}/mural`]: mural(1) },
    })
    const usuario = userEvent.setup()
    expect(await screen.findByRole('header', { name: /^Ajustes de / })).toBeOnTheScreen()
    await usuario.press(await screen.findByRole('button', { name: /^Configurações[.]/ }))
    expect(router.push).toHaveBeenLastCalledWith('/configurar-comunidade')
    await usuario.press(screen.getByRole('button', { name: /^Convidar pessoas[.]/ }))
    expect(router.push).toHaveBeenLastCalledWith('/codigo-da-comunidade')
    await usuario.press(screen.getByRole('button', { name: /^Denúncias[.]/ }))
    expect(router.push).toHaveBeenLastCalledWith('/denuncias')
    await usuario.press(
      screen.getByRole('button', { name: /^Pedidos de entrada[.] 1 pessoa esperando/ }),
    )
    expect(router.push).toHaveBeenLastCalledWith('/pedidos-de-entrada')
    await usuario.press(screen.getByRole('button', { name: /^Excluir a comunidade[.]/ }))
    expect(router.push).toHaveBeenLastCalledWith('/excluir-comunidade')
    // Cada destino uma vez só (D98).
    const destinos = (router.push as jest.Mock).mock.calls.map((c) => String(c[0]))
    expect(new Set(destinos).size).toBe(destinos.length)
    expect(await screen.findByLabelText('Nome da comunidade')).toBeOnTheScreen()
  })

  test('o nome só ganha "Salvar o nome" quando muda, e salva só o nome', async () => {
    const { servidor } = await renderizarTela(<TelaAjustesDaComunidade />, {
      papel: 'admin',
      rotas: {
        [`GET ${BASE}/mural`]: mural(0),
        [`PATCH ${BASE}`]: () => ({ status: 200, corpo: {} }),
      },
    })
    const usuario = userEvent.setup()
    const campo = await screen.findByLabelText('Nome da comunidade')
    expect(screen.queryByRole('button', { name: 'Salvar o nome' })).toBeNull()
    await usuario.clear(campo)
    await usuario.type(campo, 'Jovens Esperança Centro')
    await usuario.press(screen.getByRole('button', { name: 'Salvar o nome' }))
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith({ texto: 'Nome salvo.' }))
    expect(pedidosPara(servidor, 'PATCH', BASE).map((p) => p.corpo)).toEqual([
      { nome: 'Jovens Esperança Centro' },
    ])
  })

  test('a chave "Quem entra espera aprovação" muda o modo de entrada na hora', async () => {
    const { servidor } = await renderizarTela(<TelaAjustesDaComunidade />, {
      papel: 'admin',
      rotas: {
        [`GET ${BASE}/mural`]: mural(0),
        [`GET ${BASE}`]: () => ({
          status: 200,
          corpo: {
            id: COMUNIDADE,
            nome: 'Jovens Centro',
            cor: '#5B4BDB',
            fuso: FUSO,
            estado: 'ativa',
            versao: 1,
            meuPapel: 'admin',
            modoEntrada: 'codigo_com_aprovacao',
          },
        }),
        [`PATCH ${BASE}`]: () => ({ status: 200, corpo: {} }),
      },
    })
    const usuario = userEvent.setup()
    const chave = await screen.findByRole('switch', { name: /^Quem entra espera aprovação/ })
    expect(chave).toBeChecked()
    await usuario.press(chave)
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({
        texto: 'Pronto. Quem entrar pelo código já fica na comunidade.',
      }),
    )
    expect(pedidosPara(servidor, 'PATCH', BASE).map((p) => p.corpo)).toEqual([
      { modoEntrada: 'codigo_direto' },
    ])
  })

  test('no modo "Só por convite", a chave não aparece (o terceiro modo mora nas Configurações)', async () => {
    await renderizarTela(<TelaAjustesDaComunidade />, {
      papel: 'admin',
      rotas: {
        [`GET ${BASE}/mural`]: mural(0),
        [`GET ${BASE}`]: () => ({
          status: 200,
          corpo: {
            id: COMUNIDADE,
            nome: 'Jovens Centro',
            cor: '#5B4BDB',
            fuso: FUSO,
            estado: 'ativa',
            versao: 1,
            meuPapel: 'admin',
            modoEntrada: 'convite',
          },
        }),
      },
    })
    expect(await screen.findByLabelText('Nome da comunidade')).toBeOnTheScreen()
    expect(screen.queryByRole('switch', { name: /^Quem entra espera aprovação/ })).toBeNull()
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
