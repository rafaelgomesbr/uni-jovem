import { screen, userEvent } from '@testing-library/react-native'
import { router } from 'expo-router'

import type { Rota } from '@/testes/dubles'
import { INICIO } from '@/testes/fixturas'
import {
  aDias,
  eventoDoMomento,
  inicioComMomento,
  liderDoMomento,
  momentoDeTeste,
} from '@/testes/momento'
import { BASE, pedidosPara, renderizarTela } from '@/testes/telas'

import { proximoDosMinisterios } from '../ProximoDoMinisterio'
import { reiniciarEncantosParaTestes } from '../encantos'
import { TelaInicio } from '../TelaInicio'

/**
 * O Início de quem lidera um ministério sem ser da organização (ADR 0010, B10, E1): o cartão de
 * quem organiza quando o encontro do cartão é do ministério dele; senão, o cartão de membro e, logo
 * abaixo, o próximo encontro do ministério com os atalhos. "N pessoas querem ajudar" das áreas dele.
 * Membro comum sem liderança: igual a antes.
 */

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

const ok = (corpo: unknown) => () => ({ status: 200, corpo })
const LIDER_DA_MUSICA = [{ id: 'm1', nome: 'Música', funcao: 'lider' as const }]

const DETALHE_DA_MUSICA = {
  id: 'm1',
  nome: 'Música',
  descricao: null,
  areas: ['musica_tocar'],
  arquivado: false,
  arquivadoEm: null,
  versao: 1,
  lideres: [],
  membros: [],
  proximosEncontros: [
    {
      id: 'e-musica',
      titulo: 'Noite de Louvor',
      inicio: aDias(2),
      duracaoMin: 120,
      status: 'rascunho',
    },
  ],
  minhaFuncao: 'lider',
  possoGerenciar: false,
  possoNomearLider: false,
  possoGerenciarMembros: true,
  possoCriarEncontro: true,
}

const INTERESSADA = {
  vinculoId: 'v9',
  nome: 'Rita Alves',
  areas: ['musica_tocar'],
  observacao: null,
  atualizadoEm: INICIO,
  avatar: null,
  temFoto: false,
  fotoVersao: null,
  papel: 'membro',
  desde: null,
  whatsapp: null,
  areasNovas: ['musica_tocar'],
  acompanhamento: { estado: 'novo', porNome: null, porMim: false, em: null },
  ministerios: [],
}

function comoLiderDaMusica(momento = momentoDeTeste(), resto: Record<string, Rota> = {}) {
  return renderizarTela(<TelaInicio />, {
    papel: 'membro',
    ministerios: LIDER_DA_MUSICA,
    rotas: {
      [`GET ${BASE}/inicio`]: ok(inicioComMomento(momento)),
      [`GET ${BASE}/ministerios/m1`]: ok(DETALHE_DA_MUSICA),
      [`GET ${BASE}/interesses/meus`]: ok({ areas: [], observacao: null, atualizadoEm: null }),
      [`GET ${BASE}/interesses`]: ok({ pessoas: [INTERESSADA], foraDaLista: 0 }),
      ...resto,
    },
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarEncantosParaTestes()
})

describe('Início do líder do ministério', () => {
  test('o encontro do cartão é do ministério dele: o cartão de quem organiza (E1)', async () => {
    await comoLiderDaMusica(
      momentoDeTeste({
        evento: eventoDoMomento({ possoOrganizar: true }),
        lider: liderDoMomento(),
      }),
    )
    // D119: o cartão de quem organiza conta quem confirmou e lembra quem falta pelo nome.
    expect(
      await screen.findByRole('button', { name: 'Lembrar Bruno e Camila de responder' }),
    ).toBeOnTheScreen()
    // O cartão já é o do ministério: o bloco "Próximo encontro de Música" não repete.
    expect(screen.queryByText('Noite de Louvor')).toBeNull()
  })

  test('o encontro do cartão é do Geral: cartão de membro e, abaixo, o próximo do ministério', async () => {
    await comoLiderDaMusica(momentoDeTeste({ evento: eventoDoMomento({ possoOrganizar: false }) }))
    expect(await screen.findByText('Noite de Louvor')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Lembrar/ })).toBeNull()
    // Rascunho, escrito (cor nunca é o único sinal).
    expect(screen.getByText('Rascunho: ainda não publicado')).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: /^Convocar pessoas para/ }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/evento/[eventoId]',
      params: { eventoId: 'e-musica', aba: 'convocados' },
    })
  })

  test('sem o campo da API, o ministério da lista dos próximos decide (sessão com a liderança)', async () => {
    const momento = momentoDeTeste({ lider: liderDoMomento() })
    await comoLiderDaMusica(momento, {
      [`GET ${BASE}/inicio`]: ok({
        ...inicioComMomento(momento),
        proximosEventos: [
          {
            id: 'e1',
            titulo: 'Sábado Jovem',
            categoria: 'Programação de sábado',
            inicio: INICIO,
            duracaoMin: 60,
            status: 'publicado',
            localNome: null,
            localTipo: null,
            ministerio: { id: 'm1', nome: 'Música' },
          },
        ],
      }),
    })
    expect(
      await screen.findByRole('button', { name: 'Lembrar Bruno e Camila de responder' }),
    ).toBeOnTheScreen()
  })

  test('"N pessoas querem ajudar" das áreas dele leva à lista', async () => {
    const { servidor } = await comoLiderDaMusica()
    expect(await screen.findByText('1 pessoa quer ajudar. 1 nova para ver')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'GET', `${BASE}/interesses`)).toHaveLength(1)
  })

  test('membro comum sem liderança: nada de quem organiza nem a lista de quem quer ajudar', async () => {
    const { servidor } = await renderizarTela(<TelaInicio />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/inicio`]: ok(inicioComMomento(momentoDeTeste())),
        [`GET ${BASE}/interesses/meus`]: ok({ areas: [], observacao: null, atualizadoEm: null }),
      },
    })
    expect(await screen.findByText('Sábado Jovem')).toBeOnTheScreen()
    expect(screen.queryByText(/Próximo encontro de/i)).toBeNull()
    expect(pedidosPara(servidor, 'GET', `${BASE}/interesses`)).toHaveLength(0)
    expect(pedidosPara(servidor, 'GET', `${BASE}/ministerios/m1`)).toHaveLength(0)
  })

  test('o cartão de membro nunca mostra rascunho como publicado', async () => {
    await renderizarTela(<TelaInicio />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/inicio`]: ok(
          inicioComMomento(momentoDeTeste({ evento: eventoDoMomento({ status: 'rascunho' }) })),
        ),
      },
    })
    expect(await screen.findByText('Rascunho: ainda não publicado')).toBeOnTheScreen()
  })
})

describe('proximoDosMinisterios', () => {
  const agora = new Date('2026-12-01T12:00:00.000Z')
  const encontro = (id: string, inicio: string, status = 'publicado' as const) => ({
    id,
    titulo: id,
    inicio,
    duracaoMin: 60,
    status,
  })

  test('o mais cedo entre os ministérios, sem o do cartão, sem os que já terminaram', () => {
    const r = proximoDosMinisterios(
      [
        {
          id: 'm1',
          nome: 'Música',
          proximosEncontros: [
            encontro('cartao', '2026-12-02T12:00:00.000Z'),
            encontro('passado', '2026-11-30T12:00:00.000Z'),
            encontro('tarde', '2026-12-09T12:00:00.000Z'),
          ],
        },
        {
          id: 'm2',
          nome: 'Recepção',
          proximosEncontros: [encontro('cedo', '2026-12-05T12:00:00.000Z')],
        },
        undefined,
      ],
      { semEste: 'cartao', agora },
    )
    expect(r?.encontro.id).toBe('cedo')
    expect(r?.ministerio).toEqual({ id: 'm2', nome: 'Recepção' })
  })

  test('sem nenhum à frente: nulo', () => {
    expect(proximoDosMinisterios([], { semEste: null, agora })).toBeNull()
  })
})
