/**
 * O pedido de entrada que veio de um convite de ministério: a liderança vê "Quer entrar no
 * ministério X (como líder)" e "por convite"; aceitar diz que a pessoa entrou na igreja e no
 * ministério.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'

import { BASE, COMUNIDADE, renderizarTela } from '@/testes/telas'
import { mostrarToast } from '@/ui/Toast'

import { fraseDaAprovacao, fraseDoMinisterioNoPedido } from '../SecaoPedidos'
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

const MUSICA = { id: '55555555-5555-4555-8555-000000000001', nome: 'Música' }

function pedido(funcao: 'lider' | 'membro', convidadoPor: { nome: string } | null = null) {
  return {
    pedidos: [
      {
        id: 'pe1',
        nome: 'Pedro Alves',
        mensagem: null,
        origem: 'convite',
        estado: 'pendente',
        criadoEm: '2026-11-30T12:00:00.000Z',
        decididoEm: null,
        ministerio: { ...MUSICA, funcao },
        convidadoPor,
      },
    ],
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useLocalSearchParams).mockReturnValue({ segmento: 'pedidos' })
})

test('a frase do ministério no pedido (como líder só quando for)', () => {
  expect(fraseDoMinisterioNoPedido({ ministerio: { ...MUSICA, funcao: 'lider' } })).toBe(
    'Quer entrar no ministério Música (como líder)',
  )
  expect(fraseDoMinisterioNoPedido({ ministerio: { ...MUSICA, funcao: 'membro' } })).toBe(
    'Quer entrar no ministério Música',
  )
  expect(fraseDoMinisterioNoPedido({ ministerio: null })).toBeNull()
})

test('o toast da aprovação segue o ministério da resposta (e o do pedido, com a API anterior)', () => {
  const doPedido = { ministerio: { ...MUSICA, funcao: 'membro' as const } }
  expect(fraseDaAprovacao('Pedro', doPedido, { ministerio: { ...MUSICA, funcao: 'lider' } })).toBe(
    'Pedro entrou na igreja e no ministério Música como líder.',
  )
  expect(fraseDaAprovacao('Pedro', doPedido, { ministerio: { ...MUSICA, funcao: 'membro' } })).toBe(
    'Pedro entrou na igreja e no ministério Música.',
  )
  // A API diz que não entrou no ministério (arquivado no meio do caminho): só a igreja.
  expect(fraseDaAprovacao('Pedro', doPedido, { ministerio: null })).toBe('Pedro entrou na igreja.')
  // API anterior (sem o campo): vale o ministério do pedido.
  expect(fraseDaAprovacao('Pedro', doPedido, { estado: 'aceito' } as object)).toBe(
    'Pedro entrou na igreja e no ministério Música.',
  )
  expect(fraseDaAprovacao('Pedro', { ministerio: null }, null)).toBe('Pedro entrou na igreja.')
})

test('a liderança vê o ministério e quem convidou; ao aceitar, o toast diz o que a API fez e os ministérios relêem', async () => {
  const { consultas } = await renderizarTela(<TelaPedidosEConvites />, {
    papel: 'organizador',
    rotas: {
      [`GET ${BASE}/pedidos`]: () => ({
        status: 200,
        corpo: pedido('lider', { nome: 'Bruno Lima' }),
      }),
      [`POST ${BASE}/pedidos/pe1/aceitar`]: () => ({
        status: 200,
        corpo: { estado: 'aceito', ministerio: { ...MUSICA, funcao: 'lider' } },
      }),
    },
  })
  const invalidar = jest.spyOn(consultas, 'invalidateQueries')
  expect(await screen.findByText('Quer entrar no ministério Música (como líder)')).toBeOnTheScreen()
  expect(screen.getByText(/por convite/)).toBeOnTheScreen()
  expect(screen.getByText('Convidado por Bruno Lima')).toBeOnTheScreen()
  await fireEvent.press(screen.getByRole('button', { name: 'Aceitar o pedido de Pedro Alves' }))
  await waitFor(() =>
    expect(mostrarToast).toHaveBeenCalledWith({
      texto: 'Pedro Alves entrou na igreja e no ministério Música como líder.',
    }),
  )
  expect(invalidar).toHaveBeenCalledWith({ queryKey: ['c', COMUNIDADE, 'ministerios'] })
})

test('sem quem convidou (pedido pelo código ou API anterior), o cartão não inventa', async () => {
  await renderizarTela(<TelaPedidosEConvites />, {
    papel: 'organizador',
    rotas: { [`GET ${BASE}/pedidos`]: () => ({ status: 200, corpo: pedido('membro') }) },
  })
  expect(await screen.findByText('Quer entrar no ministério Música')).toBeOnTheScreen()
  expect(screen.queryByText(/Convidado por/)).toBeNull()
})
