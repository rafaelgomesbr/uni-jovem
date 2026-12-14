import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { pedidosPara, renderizarTela, respostaEu } from '@/testes/telas'
import { compartilharTexto } from '@/utilidades/compartilhar'
import { confirmar } from '@/utilidades/confirmar'

import { TelaPedidoDeAcesso } from '../TelaPedidoDeAcesso'
import { TelaPedidosDeAcesso } from '../TelaPedidosDeAcesso'
import { TelaPlataforma } from '../TelaPlataforma'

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

jest.mock('@/utilidades/confirmar', () => ({ confirmar: jest.fn(async () => true) }))
jest.mock('@/utilidades/compartilhar', () => ({
  ...jest.requireActual('@/utilidades/compartilhar'),
  compartilharTexto: jest.fn(async () => 'compartilhado'),
}))

const FILA = '/api/v1/plataforma/pedidos-de-acesso'
const ID = '88888888-8888-4888-8888-000000000001'
const LINK = `https://app.exemplo/convite#t=${'c'.repeat(43)}`

const NOVO = {
  id: ID,
  origem: 'site',
  nome: 'Marta Lima',
  email: 'marta@exemplo.com',
  igreja: 'Igreja da Vila',
  cidade: 'Campinas, SP',
  whatsapp: '+5519912345678',
  recado: 'Somos 120 membros e 8 ministérios.',
  idioma: 'pt-BR',
  estado: 'novo',
  anotacao: null,
  comunidade: null,
  temConta: false,
  criadoEm: '2026-12-01T12:00:00.000Z',
  decididoEm: null,
}
const ENCERRADO = {
  ...NOVO,
  id: '88888888-8888-4888-8888-000000000002',
  igreja: 'Comunidade do Centro',
  estado: 'recusado',
  decididoEm: '2026-12-02T12:00:00.000Z',
}

function eu(criador: boolean) {
  const base = respostaEu('membro')
  return () => ({
    status: 200,
    corpo: { conta: { ...base.conta, criador, doisFatores: criador }, comunidades: [] },
  })
}

const fila = (pedidos: unknown[]) => () => ({ status: 200, corpo: { pedidos } })

beforeEach(() => {
  jest.mocked(router.push).mockClear()
  jest.mocked(confirmar).mockClear()
  jest.mocked(compartilharTexto).mockClear()
  jest.mocked(useLocalSearchParams).mockReturnValue({})
})

describe('Fila de pedidos de acesso (ADR 0013)', () => {
  test('a Plataforma leva à fila', async () => {
    await renderizarTela(<TelaPlataforma />, {
      rotas: {
        'GET /api/v1/eu': eu(true),
        'GET /api/v1/plataforma/comunidades': () => ({ status: 200, corpo: { comunidades: [] } }),
      },
    })
    await fireEvent.press(
      await screen.findByRole('button', { name: /^Todos os pedidos de acesso/ }),
    )
    expect(router.push).toHaveBeenCalledWith('/plataforma/pedidos-de-acesso')
  })

  test('os pedidos abertos aparecem no alto da Plataforma; tocar abre o pedido (D142)', async () => {
    await renderizarTela(<TelaPlataforma />, {
      rotas: {
        'GET /api/v1/eu': eu(true),
        'GET /api/v1/plataforma/comunidades': () => ({ status: 200, corpo: { comunidades: [] } }),
        [`GET ${FILA}`]: fila([NOVO, ENCERRADO]),
      },
    })
    const linha = await screen.findByRole('button', {
      name: new RegExp(`^${NOVO.igreja} pediu acesso`),
    })
    expect(screen.queryByText(`${ENCERRADO.igreja} pediu acesso`)).toBeNull()
    await fireEvent.press(linha)
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/plataforma/pedido-de-acesso/[pedidoId]',
      params: { pedidoId: NOVO.id },
    })
  })

  test('mostra os pedidos em aberto; o filtro troca para os encerrados; tocar abre', async () => {
    await renderizarTela(<TelaPedidosDeAcesso />, {
      rotas: { 'GET /api/v1/eu': eu(true), [`GET ${FILA}`]: fila([NOVO, ENCERRADO]) },
    })
    const linha = await screen.findByRole('button', { name: /^Igreja da Vila\. / })
    // A situação vem em texto, não só na cor.
    expect(screen.getByText('Novo')).toBeOnTheScreen()
    expect(screen.queryByText('Comunidade do Centro')).toBeNull()

    await fireEvent.press(linha)
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/plataforma/pedido-de-acesso/[pedidoId]',
      params: { pedidoId: ID },
    })

    await fireEvent.press(screen.getByRole('radio', { name: 'Encerrados' }))
    expect(await screen.findByText('Comunidade do Centro')).toBeOnTheScreen()
    expect(screen.queryByText('Igreja da Vila')).toBeNull()
  })

  test('fila vazia tem estado vazio que explica de onde os pedidos vêm', async () => {
    await renderizarTela(<TelaPedidosDeAcesso />, {
      rotas: { 'GET /api/v1/eu': eu(true), [`GET ${FILA}`]: fila([]) },
    })
    expect(await screen.findByText('Nenhum pedido esperando')).toBeOnTheScreen()
  })

  test('quem não é o Criador não lê a fila (nem pede ao servidor)', async () => {
    const { servidor } = await renderizarTela(<TelaPedidosDeAcesso />, {
      rotas: { 'GET /api/v1/eu': eu(false), [`GET ${FILA}`]: fila([NOVO]) },
    })
    expect(await screen.findByText('Área do Criador')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'GET', FILA)).toHaveLength(0)
  })
})

describe('Um pedido de acesso (ADR 0013)', () => {
  beforeEach(() => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ pedidoId: ID })
  })

  test('mostra quem pediu, o contato e o recado', async () => {
    await renderizarTela(<TelaPedidoDeAcesso />, {
      rotas: { 'GET /api/v1/eu': eu(true), [`GET ${FILA}`]: fila([NOVO]) },
    })
    expect(await screen.findByText('Marta Lima')).toBeOnTheScreen()
    expect(screen.getByText('marta@exemplo.com')).toBeOnTheScreen()
    expect(screen.getByText('+5519912345678')).toBeOnTheScreen()
    expect(screen.getByText('Somos 120 membros e 8 ministérios.')).toBeOnTheScreen()
    expect(screen.getByText('Pelo site')).toBeOnTheScreen()
    expect(screen.getByText(/ainda sem conta no app/)).toBeOnTheScreen()
  })

  test('atender cria a comunidade com o nome da igreja e oferece o convite', async () => {
    const { servidor } = await renderizarTela(<TelaPedidoDeAcesso />, {
      rotas: {
        'GET /api/v1/eu': eu(true),
        [`GET ${FILA}`]: fila([NOVO]),
        [`POST ${FILA}/${ID}/atender`]: () => ({
          status: 200,
          corpo: {
            comunidade: { id: '99999999-9999-4999-8999-000000000009' },
            convite: { link: LINK, expiraEm: '2026-12-17T12:00:00.000Z' },
            emailEnviado: false,
          },
        }),
      },
    })
    // O nome já vem com o da igreja, e o cartão diz de onde ele veio (campo editável).
    expect(await screen.findByLabelText('Nome da comunidade')).toHaveProp('value', 'Igreja da Vila')
    await fireEvent.changeText(screen.getByLabelText('Anotação (opcional)'), 'Falei com a Marta')
    await fireEvent.press(screen.getByRole('button', { name: 'Criar a comunidade e convidar' }))

    expect(await screen.findByText('Comunidade criada.')).toBeOnTheScreen()
    // Sem envio de e-mail, a tela não promete e-mail: manda entregar o link.
    expect(
      screen.getByText('Mande o link do convite de administrador para quem pediu.'),
    ).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', `${FILA}/${ID}/atender`)[0]?.corpo).toEqual({
      nome: 'Igreja da Vila',
      anotacao: 'Falei com a Marta',
    })

    await fireEvent.press(screen.getByRole('button', { name: 'Compartilhar o convite' }))
    await waitFor(() => expect(compartilharTexto).toHaveBeenCalledTimes(1))
    expect(jest.mocked(compartilharTexto).mock.calls[0]?.[0]).toContain(LINK)
  })

  test('com o e-mail enviado, a tela diz que o convite foi por e-mail', async () => {
    await renderizarTela(<TelaPedidoDeAcesso />, {
      rotas: {
        'GET /api/v1/eu': eu(true),
        [`GET ${FILA}`]: fila([NOVO]),
        [`POST ${FILA}/${ID}/atender`]: () => ({
          status: 200,
          corpo: {
            comunidade: { id: '99999999-9999-4999-8999-000000000009' },
            convite: { link: LINK, expiraEm: '2026-12-17T12:00:00.000Z' },
            emailEnviado: true,
          },
        }),
      },
    })
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Criar a comunidade e convidar' }),
    )
    expect(
      await screen.findByText(/O convite de administrador foi para o e-mail de quem pediu\./),
    ).toBeOnTheScreen()
  })

  test('"Marcar como em conversa" e "Não seguir" mandam o estado certo', async () => {
    const { servidor } = await renderizarTela(<TelaPedidoDeAcesso />, {
      rotas: {
        'GET /api/v1/eu': eu(true),
        [`GET ${FILA}`]: fila([NOVO]),
        [`PATCH ${FILA}/${ID}`]: () => ({ status: 200, corpo: { ok: true } }),
      },
    })
    await fireEvent.press(await screen.findByRole('button', { name: 'Marcar como em conversa' }))
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', `${FILA}/${ID}`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', `${FILA}/${ID}`)[0]?.corpo).toEqual({
      estado: 'em_conversa',
      anotacao: null,
    })

    await fireEvent.press(await screen.findByRole('button', { name: 'Não seguir com este pedido' }))
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', `${FILA}/${ID}`)).toHaveLength(2))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Não seguir com este pedido?', destrutivo: true }),
    )
    expect(pedidosPara(servidor, 'PATCH', `${FILA}/${ID}`)[1]?.corpo).toEqual({
      estado: 'recusado',
      anotacao: null,
    })
  })

  test('pedido que sumiu (cancelado por quem pediu) tem saída', async () => {
    await renderizarTela(<TelaPedidoDeAcesso />, {
      rotas: { 'GET /api/v1/eu': eu(true), [`GET ${FILA}`]: fila([]) },
    })
    expect(await screen.findByText('Pedido não encontrado')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Ver os pedidos' })).toBeOnTheScreen()
  })
})
