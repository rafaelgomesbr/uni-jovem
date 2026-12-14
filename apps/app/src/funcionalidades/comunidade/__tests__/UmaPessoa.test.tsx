import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import type { Membro } from '@/servicos/contrato'
import { BASE, PESSOAS, pedidosPara, renderizarTela } from '@/testes/telas'
import { confirmar } from '@/utilidades/confirmar'

import { diasPorMes, fraseDaPessoa } from '../ServeESabe'
import { TelaMembro } from '../TelaMembro'

/**
 * "Uma pessoa" da versão C (D135): a frase do papel, "Chamar para servir", "Serve em", "Sabe
 * fazer", "Dias em que não pode" (só para quem monta escalas), o papel que muda ao tocar e o
 * bloqueio para quem não gerencia pessoas.
 */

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

const BRUNO = PESSOAS[1]!

const PERFIL = {
  serve: [
    {
      eventoId: 'e1',
      titulo: 'Sábado Jovem',
      inicio: '2026-12-19T19:00:00.000Z',
      funcoes: ['Encerramento'],
      confirmou: true,
    },
  ],
  sabeFazer: ['Vocal', 'Encerramento'],
  naoPode: [
    { data: '2026-12-20', observacao: null, avisouEm: '2026-12-05T12:00:00.000Z' },
    { data: '2026-12-21', observacao: null, avisouEm: '2026-12-05T12:00:00.000Z' },
  ],
}

const BRUNO_MEMBRO: Membro = {
  ...BRUNO,
  papel: 'membro',
  estado: 'ativo',
  designacoes: [],
  email: null,
  whatsapp: null,
  criador: false,
  desde: '2026-01-01T00:00:00.000Z',
  ministerios: [],
} as Membro

const rotas = (perfil: object = PERFIL) => ({
  [`GET ${BASE}/membros`]: () => ({ status: 200, corpo: { membros: [BRUNO_MEMBRO] } }),
  [`POST ${BASE}/bloqueios`]: () => ({
    status: 201,
    corpo: { id: 'b1', mensagem: 'Bruno Lima foi bloqueado.' },
  }),
  [`GET ${BASE}/membros/${BRUNO.vinculoId}/perfil`]: () => ({ status: 200, corpo: perfil }),
  [`PATCH ${BASE}/membros/${BRUNO.vinculoId}`]: () => ({ status: 200, corpo: { ok: true } }),
})

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(confirmar).mockResolvedValue(true)
  jest.mocked(useLocalSearchParams).mockReturnValue({ vinculoId: BRUNO.vinculoId })
})

describe('uma pessoa (D135)', () => {
  test('quem administra: serve em, sabe fazer, dias em que não pode e "Chamar para servir"', async () => {
    await renderizarTela(<TelaMembro />, { papel: 'admin', rotas: rotas() })
    expect(await screen.findByText('Sábado Jovem')).toBeOnTheScreen()
    expect(screen.getByText(/^Serve em/)).toBeOnTheScreen()
    expect(screen.getByText('Sabe fazer')).toBeOnTheScreen()
    expect(screen.getByText('Vocal')).toBeOnTheScreen()
    expect(screen.getByText('Dias em que não pode')).toBeOnTheScreen()
    expect(screen.getByText('20 e 21 de dezembro')).toBeOnTheScreen()
    expect(screen.getByText(/^Avisou em/)).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Chamar para servir' }))
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/chamar',
      params: { pessoa: BRUNO.vinculoId },
    })
    // Quem administra não vê "Bloquear": tem as ações da situação.
    expect(screen.queryByRole('button', { name: 'Bloquear esta pessoa' })).toBeNull()
  })

  test('o papel muda ao tocar, depois de confirmar', async () => {
    const { servidor } = await renderizarTela(<TelaMembro />, { papel: 'admin', rotas: rotas() })
    expect(await screen.findByText(/^O que Bruno.* pode fazer no app$/)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('radio', { name: 'Organizador' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Mudar o papel de Bruno Lima?' }),
    )
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', `${BASE}/membros/${BRUNO.vinculoId}`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'PATCH', `${BASE}/membros/${BRUNO.vinculoId}`)[0]!.corpo).toEqual({
      papel: 'organizador',
    })
  })

  test('membro vê onde a pessoa serve, sem os dias nem mudanças, e pode bloquear', async () => {
    const { servidor } = await renderizarTela(<TelaMembro />, {
      papel: 'membro',
      rotas: rotas({ ...PERFIL, naoPode: [] }),
    })
    expect(await screen.findByText('Sábado Jovem')).toBeOnTheScreen()
    expect(screen.queryByText('Dias em que não pode')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Chamar para servir' })).toBeNull()
    expect(screen.queryByRole('radio', { name: 'Organizador' })).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Bloquear esta pessoa' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Bloquear Bruno Lima?', confirmar: 'Bloquear' }),
    )
    await waitFor(() => expect(pedidosPara(servidor, 'POST', `${BASE}/bloqueios`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'POST', `${BASE}/bloqueios`)[0]!.corpo).toEqual({
      vinculoId: BRUNO.vinculoId,
    })
  })

  test('sem encontros: a frase diz que não há nada nos próximos dois meses', async () => {
    await renderizarTela(<TelaMembro />, {
      papel: 'admin',
      rotas: rotas({ serve: [], sabeFazer: [], naoPode: [] }),
    })
    expect(await screen.findByText('Nenhum encontro nos próximos dois meses.')).toBeOnTheScreen()
    expect(screen.queryByText('Sabe fazer')).toBeNull()
    expect(screen.getByText('Bruno não avisou nenhum dia.')).toBeOnTheScreen()
  })

  test('a regra da semana (D141) aparece nos dias em que não pode', async () => {
    await renderizarTela(<TelaMembro />, {
      papel: 'admin',
      rotas: rotas({
        serve: [],
        sabeFazer: [],
        naoPode: [],
        naoPodeNaSemana: [{ diaSemana: 0, periodo: 'manha' }],
      }),
    })
    expect(await screen.findByText('Todo domingo de manhã')).toBeOnTheScreen()
    expect(screen.queryByText('Bruno não avisou nenhum dia.')).toBeNull()
  })

  test('frases puras', () => {
    expect(
      fraseDaPessoa({
        papel: 'organizador',
        ministerios: [{ id: 'm1', nome: 'Música', funcao: 'lider' }],
      } as never),
    ).toBe('Organizador. Lidera Música.')
    expect(
      fraseDaPessoa({
        papel: 'membro',
        ministerios: [
          { id: 'm1', nome: 'Música', funcao: 'membro' },
          { id: 'm2', nome: 'Recepção', funcao: 'membro' },
        ],
      } as never),
    ).toBe('Membro. Serve em Música e Recepção.')
    expect(fraseDaPessoa({ papel: 'membro', ministerios: [] } as never)).toBe('Membro.')
    expect(diasPorMes(['2026-12-20', '2026-12-21', '2027-01-03'])).toEqual([
      '20 e 21 de dezembro',
      '3 de janeiro',
    ])
  })
})
