import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import type { Membro } from '@/servicos/contrato'
import { BASE, PESSOAS, pedidosPara, renderizarTela } from '@/testes/telas'
import { confirmar } from '@/utilidades/confirmar'

import {
  lideraSozinha,
  mensagemDaDesativacao,
  mensagemDaRemocao,
  resumoDosMinisterios,
  textoDaLiderancaQueFica,
} from '../ministeriosDaPessoa'
import { TelaMembro } from '../TelaMembro'
import { TelaPessoas } from '../TelaPessoas'

/**
 * Os ministérios na ficha e na lista de pessoas (ADR 0010, A3, B8, E4): a seção com "Líder", o toque
 * que leva ao ministério, a confirmação de remover que diz de onde a pessoa sai e o que fica sem
 * líder, desativar e reativar que guardam os ministérios, e o rebaixamento que oferece tirar as
 * lideranças.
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

const MUSICA = { id: 'm1', nome: 'Música' }
const RECEPCAO = { id: 'm2', nome: 'Recepção' }
const BRUNO = PESSOAS[1]!

function membro(
  p: (typeof PESSOAS)[number],
  extra: Partial<Membro> = {},
): Membro & Record<string, unknown> {
  return {
    ...p,
    papel: 'membro',
    estado: 'ativo',
    designacoes: [],
    email: null,
    whatsapp: null,
    criador: false,
    desde: '2026-01-01T00:00:00.000Z',
    ministerios: [],
    ...extra,
  }
}

const brunoLider = (extra: Partial<Membro> = {}) =>
  membro(BRUNO, {
    ministerios: [
      { ...RECEPCAO, funcao: 'membro' },
      { ...MUSICA, funcao: 'lider' },
    ],
    ...extra,
  })

function rotasDosMembros(lista: Membro[]) {
  return { [`GET ${BASE}/membros`]: () => ({ status: 200, corpo: { membros: lista } }) }
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(confirmar).mockReset()
  jest.mocked(useLocalSearchParams).mockReturnValue({ vinculoId: BRUNO.vinculoId })
})

describe('textos dos ministérios da pessoa', () => {
  test('resumo curto, o que ela lidera primeiro', () => {
    expect(resumoDosMinisterios([])).toBe('')
    expect(resumoDosMinisterios(brunoLider().ministerios)).toBe('Música (líder) e Recepção')
    expect(
      resumoDosMinisterios([
        { id: 'a', nome: 'Diaconia', funcao: 'membro' },
        { id: 'b', nome: 'Café', funcao: 'membro' },
        { ...MUSICA, funcao: 'lider' },
      ]),
    ).toBe('Música (líder), Café e mais 1')
  })

  test('remover diz de onde sai e o que fica sem líder; outra líder ativa evita o aviso', () => {
    const bruno = brunoLider()
    expect(mensagemDaRemocao(bruno, [bruno])).toBe(
      'A pessoa perde o acesso. Para voltar, vai precisar de um convite novo. Bruno Lima sai dos ministérios Recepção e Música. Música fica sem líder.',
    )
    const carla = membro(PESSOAS[2]!, { ministerios: [{ ...MUSICA, funcao: 'lider' }] })
    expect(lideraSozinha(bruno, [bruno, carla])).toEqual([])
    // Líder desativada não conta como líder que fica.
    expect(lideraSozinha(bruno, [bruno, { ...carla, estado: 'desativado' }])).toHaveLength(1)
    expect(mensagemDaRemocao(membro(BRUNO), [])).toBe(
      'A pessoa perde o acesso. Para voltar, vai precisar de um convite novo.',
    )
  })

  test('desativar guarda os ministérios e a liderança para a volta', () => {
    expect(mensagemDaDesativacao(brunoLider(), 'Jovens Centro')).toBe(
      'Bruno Lima perde o acesso a Jovens Centro até ser reativado. Os ministérios ficam guardados: ao reativar, volta aos ministérios Recepção e Música, com a mesma liderança.',
    )
    expect(textoDaLiderancaQueFica(brunoLider())).toBe(
      'Bruno Lima continua líder do ministério Música e organiza os encontros dele.',
    )
    expect(textoDaLiderancaQueFica(membro(BRUNO))).toBeNull()
  })
})

describe('ficha da pessoa com os ministérios', () => {
  test('mostra os ministérios, "Líder" escrito, e o toque abre o ministério', async () => {
    await renderizarTela(<TelaMembro />, {
      papel: 'admin',
      rotas: rotasDosMembros([brunoLider()]),
    })
    expect(await screen.findByText('Ministérios')).toBeOnTheScreen()
    expect(screen.getByText('Líder')).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: /^Música\. Líder/ }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/ministerios/[ministerioId]',
      params: { ministerioId: 'm1' },
    })
    expect(screen.getByRole('button', { name: /^Recepção\. Membro/ })).toBeOnTheScreen()
  })

  test('remover: a confirmação diz os ministérios e o que fica sem líder', async () => {
    jest.mocked(confirmar).mockResolvedValue(false)
    await renderizarTela(<TelaMembro />, {
      papel: 'admin',
      rotas: rotasDosMembros([brunoLider()]),
    })
    await fireEvent.press(await screen.findByRole('button', { name: /Remover da comunidade/ }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({
        mensagem: expect.stringContaining(
          'Bruno Lima sai dos ministérios Recepção e Música. Música fica sem líder.',
        ),
      }),
    )
  })

  test('desativar e reativar falam dos ministérios guardados', async () => {
    jest.mocked(confirmar).mockResolvedValue(false)
    await renderizarTela(<TelaMembro />, {
      papel: 'admin',
      rotas: rotasDosMembros([brunoLider()]),
    })
    await fireEvent.press(await screen.findByRole('button', { name: /Desativar Bruno Lima/ }))
    expect(confirmar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mensagem: expect.stringContaining('ao reativar, volta aos ministérios Recepção e Música'),
      }),
    )
  })

  test('reativar avisa que volta aos mesmos ministérios', async () => {
    jest.mocked(confirmar).mockResolvedValue(false)
    await renderizarTela(<TelaMembro />, {
      papel: 'admin',
      rotas: rotasDosMembros([brunoLider({ estado: 'desativado' })]),
    })
    expect(
      await screen.findByText('Devolve o acesso com o mesmo papel e os mesmos ministérios'),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: /Reativar Bruno Lima/ }))
    expect(confirmar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mensagem: expect.stringContaining(
          'Volta aos ministérios Música e Recepção. Em Música, volta como líder.',
        ),
      }),
    )
  })

  test('organizador que volta a membro: avisa a liderança e oferece tirar (E4)', async () => {
    jest.mocked(confirmar).mockResolvedValue(true)
    const { servidor } = await renderizarTela(<TelaMembro />, {
      papel: 'admin',
      rotas: {
        ...rotasDosMembros([brunoLider({ papel: 'organizador' })]),
        [`PATCH ${BASE}/membros/${BRUNO.vinculoId}`]: () => ({ status: 200, corpo: {} }),
        [`DELETE ${BASE}/ministerios/m1/lideres/${BRUNO.vinculoId}`]: () => ({
          status: 200,
          corpo: { vinculoId: BRUNO.vinculoId, funcao: 'membro' },
        }),
      },
    })
    await fireEvent.press(await screen.findByRole('radio', { name: 'Membro' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar papel' }))
    await waitFor(() => expect(confirmar).toHaveBeenCalledTimes(2))
    expect(jest.mocked(confirmar).mock.calls[0]![0].mensagem).toContain(
      'Bruno Lima continua líder do ministério Música',
    )
    expect(jest.mocked(confirmar).mock.calls[1]![0]).toEqual(
      expect.objectContaining({
        titulo: 'Tirar também as lideranças?',
        confirmar: 'Tirar a liderança',
        cancelar: 'Manter líder',
      }),
    )
    await waitFor(() =>
      expect(
        pedidosPara(servidor, 'DELETE', `${BASE}/ministerios/m1/lideres/${BRUNO.vinculoId}`),
      ).toHaveLength(1),
    )
    // Só a liderança: a Recepção, em que ele é membro, não é tocada.
    expect(
      pedidosPara(servidor, 'DELETE', `${BASE}/ministerios/m2/lideres/${BRUNO.vinculoId}`),
    ).toHaveLength(0)
  })

  test('mudar para membro quem não lidera nada não pergunta das lideranças', async () => {
    jest.mocked(confirmar).mockResolvedValue(true)
    await renderizarTela(<TelaMembro />, {
      papel: 'admin',
      rotas: {
        ...rotasDosMembros([membro(BRUNO, { papel: 'organizador' })]),
        [`PATCH ${BASE}/membros/${BRUNO.vinculoId}`]: () => ({ status: 200, corpo: {} }),
      },
    })
    await fireEvent.press(await screen.findByRole('radio', { name: 'Membro' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar papel' }))
    await waitFor(() => expect(confirmar).toHaveBeenCalledTimes(1))
    await new Promise((r) => setTimeout(r, 50))
    expect(confirmar).toHaveBeenCalledTimes(1)
  })
})

describe('lista de pessoas com os ministérios (B8)', () => {
  test('cada pessoa mostra os ministérios em curto', async () => {
    await renderizarTela(<TelaPessoas />, {
      papel: 'membro',
      rotas: rotasDosMembros([membro(PESSOAS[0]!), brunoLider()]),
    })
    expect(await screen.findByText('Música (líder) e Recepção')).toBeOnTheScreen()
  })
})
