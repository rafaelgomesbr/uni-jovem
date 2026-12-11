/**
 * Modelos de roteiro (pedido do dono, 11/12/2026, D116): ver as etapas antes de escolher e criar um
 * modelo sem precisar de um encontro pronto.
 */
import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { MODELOS_EMBUTIDOS } from '@uj/dominio'
import { router } from 'expo-router'

import { escolherNaLista } from '@/testes/escolha'
import { BASE, pedidosPara, renderizarTela } from '@/testes/telas'
import { confirmar } from '@/utilidades/confirmar'

import { TelaModelos } from '../TelaModelos'
import { TelaNovoModelo } from '../TelaNovoModelo'

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
}))
jest.mock('@/utilidades/confirmar', () => ({ confirmar: jest.fn(async () => true) }))

const PROPRIO = {
  id: 'modelo-1',
  nome: 'Luau',
  categoria: 'Luau musical',
  descricao: null,
  etapas: [
    { titulo: 'Fogueira', duracaoMin: 10 },
    { titulo: 'Cantos', duracaoMin: 50 },
  ],
  checklist: [],
}
const ROTAS = {
  [`GET ${BASE}/modelos`]: () => ({
    status: 200,
    corpo: { embutidos: MODELOS_EMBUTIDOS, daComunidade: [PROPRIO] },
  }),
}

beforeEach(() => jest.clearAllMocks())

describe('Modelos', () => {
  test('tocar num modelo mostra as etapas; só "Usar este modelo" abre o novo encontro', async () => {
    await renderizarTela(<TelaModelos />, { papel: 'organizador', rotas: ROTAS })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: /^Culto/ }))
    expect(await screen.findByText('Sermão')).toBeOnTheScreen()
    expect(screen.getByText('18 min')).toBeOnTheScreen()
    expect(router.push).not.toHaveBeenCalled()
    // Os modelos do app não se apagam.
    expect(screen.queryByRole('button', { name: 'Apagar modelo' })).toBeNull()
    await usuario.press(screen.getByRole('button', { name: 'Usar este modelo' }))
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/evento/novo',
        params: { modelo: 'culto' },
      }),
    )
  })

  test('o da comunidade também tem prévia, e "Apagar modelo" pergunta antes', async () => {
    const { servidor } = await renderizarTela(<TelaModelos />, {
      papel: 'organizador',
      rotas: {
        ...ROTAS,
        [`DELETE ${BASE}/modelos/modelo-1`]: () => ({ status: 200, corpo: { ok: true } }),
      },
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: /^Luau/ }))
    expect(await screen.findByText('Fogueira')).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Apagar modelo' }))
    await waitFor(() => expect(confirmar).toHaveBeenCalled())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'DELETE', `${BASE}/modelos/modelo-1`)).toHaveLength(1),
    )
  })

  test('"Criar um modelo" está na tela, para quem organiza', async () => {
    await renderizarTela(<TelaModelos />, { papel: 'organizador', rotas: ROTAS })
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Criar um modelo' }))
    expect(router.push).toHaveBeenCalledWith('/modelos/novo')
  })
})

describe('Novo modelo', () => {
  const montar = () =>
    renderizarTela(<TelaNovoModelo />, {
      papel: 'organizador',
      rotas: { [`POST ${BASE}/modelos`]: () => ({ status: 200, corpo: { id: 'novo' } }) },
    })

  test('nome, etapas com duração da lista e a ordem trocada pelos botões', async () => {
    const { servidor } = await montar()
    const usuario = userEvent.setup()
    await fireEvent.changeText(await screen.findByLabelText('Nome do modelo'), 'Culto jovem')
    await fireEvent.changeText(screen.getByLabelText('Nome da etapa 1'), 'Louvor')
    await escolherNaLista('Duração da etapa 1', '20 min')
    await usuario.press(screen.getByRole('button', { name: 'Adicionar etapa' }))
    await fireEvent.changeText(screen.getByLabelText('Nome da etapa 2'), 'Boas-vindas')
    await escolherNaLista('Duração da etapa 2', '5 min')
    expect(screen.getByText('Total: 2 etapas, 25 min')).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Subir Boas-vindas' }))
    await usuario.press(screen.getByRole('button', { name: 'Criar' }))
    await waitFor(() => expect(pedidosPara(servidor, 'POST', `${BASE}/modelos`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'POST', `${BASE}/modelos`)[0]?.corpo).toEqual({
      nome: 'Culto jovem',
      categoria: 'Programação semanal',
      etapas: [
        { titulo: 'Boas-vindas', duracaoMin: 5 },
        { titulo: 'Louvor', duracaoMin: 20 },
      ],
    })
    await waitFor(() => expect(router.back).toHaveBeenCalled())
  })

  test('sem nome, diz o que falta e não envia', async () => {
    const { servidor } = await montar()
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Criar' }))
    expect(await screen.findByText('Escreva o nome do modelo.')).toBeOnTheScreen()
    expect(screen.getByText('Dê um nome à etapa.')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', `${BASE}/modelos`)).toHaveLength(0)
  })

  test('quem não organiza não cria modelo', async () => {
    await renderizarTela(<TelaNovoModelo />, { papel: 'membro' })
    expect(await screen.findByText('Só a organização cria modelos')).toBeOnTheScreen()
  })
})
