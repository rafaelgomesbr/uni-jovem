/**
 * QR da parede do ministério (D123): a liderança cria, imprime, troca e desliga o QR; quem lê
 * pede para entrar (nunca entra direto); a liderança aceita ou recusa na tela do ministério.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import type { Papel } from '@uj/dominio'
import { router, useLocalSearchParams } from 'expo-router'

import type {
  DetalheDoMinisterio,
  PedidoParaEntrarNoMinisterio,
  PessoaDoMinisterio,
} from '@/servicos/contratoDosMinisterios'
import { BASE, PESSOAS, pedidosPara, renderizarTela, respostaEu } from '@/testes/telas'
import { HospedeiroDeToast } from '@/ui/Toast'
import { desfazerAgora, reiniciarDesfazer } from '@/ui/ToastComDesfazer'
import { abrirLink } from '@/utilidades/compartilhar'
import { confirmar } from '@/utilidades/confirmar'

import { TelaQrLido } from '../../entrada/TelaQrLido'
import { TelaConvidarParaOMinisterio } from '../TelaConvidarParaOMinisterio'
import { TelaMinisterio } from '../TelaMinisterio'
import { TelaQrDaParede } from '../TelaQrDaParede'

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
jest.mock('@/utilidades/compartilhar', () => ({
  ...jest.requireActual('@/utilidades/compartilhar'),
  abrirLink: jest.fn(async () => true),
  compartilharTexto: jest.fn(async () => 'compartilhado'),
}))

const MUSICA = '55555555-5555-4555-8555-000000000001'
const DO_MINISTERIO = `${BASE}/ministerios/${MUSICA}`
const CODIGO = 'AbCdEfGhIjKlMnOpQrStUv'
const LINK = `https://app.exemplo/entrar/m/${CODIGO}`
const QR = {
  codigo: CODIGO,
  link: LINK,
  cartaz: `${LINK}/cartaz`,
  criadoEm: '2026-12-12T15:00:00Z',
}
const [, BRUNO, CARLA] = PESSOAS as [(typeof PESSOAS)[0], (typeof PESSOAS)[0], (typeof PESSOAS)[0]]
const FE = /^Concordo que a /

const ok = (corpo: unknown) => () => ({ status: 200, corpo })

function pessoa(p: (typeof PESSOAS)[0], funcao: 'lider' | 'membro'): PessoaDoMinisterio {
  return {
    vinculoId: p.vinculoId,
    nome: p.nome,
    papel: 'membro',
    funcao,
    desde: '2026-11-29T18:00:00.000Z',
    avatar: null,
    temFoto: false,
    fotoVersao: null,
  }
}

const PEDIDO: PedidoParaEntrarNoMinisterio = {
  id: '77777777-7777-4777-8777-000000000001',
  vinculoId: CARLA.vinculoId,
  nome: CARLA.nome,
  pediuEm: '2026-12-12T15:30:00.000Z',
  avatar: null,
  temFoto: false,
  fotoVersao: null,
}

function detalhe(parcial: Partial<DetalheDoMinisterio> = {}): DetalheDoMinisterio {
  return {
    id: MUSICA,
    nome: 'Música',
    descricao: null,
    areas: [],
    arquivado: false,
    arquivadoEm: null,
    versao: 3,
    lideres: [pessoa(BRUNO, 'lider')],
    membros: [],
    proximosEncontros: [],
    minhaFuncao: null,
    possoGerenciar: true,
    possoNomearLider: true,
    possoGerenciarMembros: true,
    possoCriarEncontro: true,
    pedidosParaEntrar: [],
    pediParaEntrar: false,
    ...parcial,
  }
}

function abrirMinisterio(
  papel: Papel,
  m: DetalheDoMinisterio,
  extras: Record<string, () => { status: number; corpo: unknown }> = {},
) {
  return renderizarTela(
    <>
      <TelaMinisterio />
      <HospedeiroDeToast />
    </>,
    {
      papel,
      rotas: {
        [`GET ${DO_MINISTERIO}`]: ok(m),
        [`GET ${BASE}/interesses`]: ok({ pessoas: [], foraDaLista: 0 }),
        [`GET ${DO_MINISTERIO}/convites`]: ok([]),
        ...extras,
      },
    },
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarDesfazer()
  jest.mocked(useLocalSearchParams).mockReturnValue({ ministerioId: MUSICA })
})
afterEach(async () => {
  await act(async () => desfazerAgora())
  reiniciarDesfazer()
})

describe('na tela do ministério', () => {
  test('a liderança vê quem pediu pelo QR e aceita', async () => {
    const { servidor } = await abrirMinisterio(
      'organizador',
      detalhe({ pedidosParaEntrar: [PEDIDO] }),
      {
        [`POST ${DO_MINISTERIO}/pedidos/${PEDIDO.id}/aceitar`]: ok({
          vinculoId: CARLA.vinculoId,
          funcao: 'membro',
        }),
      },
    )
    expect(await screen.findByText('Pedidos para entrar')).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: `Aceitar ${CARLA.nome} no ministério Música` }),
    )
    await waitFor(() =>
      expect(
        pedidosPara(servidor, 'POST', `${DO_MINISTERIO}/pedidos/${PEDIDO.id}/aceitar`),
      ).toHaveLength(1),
    )
    expect(await screen.findByText(`${CARLA.nome} entrou no ministério.`)).toBeOnTheScreen()
  })

  test('recusar manda o DELETE do pedido', async () => {
    const { servidor } = await abrirMinisterio(
      'organizador',
      detalhe({ pedidosParaEntrar: [PEDIDO] }),
      {
        [`DELETE ${DO_MINISTERIO}/pedidos/${PEDIDO.id}`]: ok({ ok: true }),
      },
    )
    await fireEvent.press(
      await screen.findByRole('button', { name: `Recusar o pedido de ${CARLA.nome}` }),
    )
    await waitFor(() =>
      expect(pedidosPara(servidor, 'DELETE', `${DO_MINISTERIO}/pedidos/${PEDIDO.id}`)).toHaveLength(
        1,
      ),
    )
  })

  test('quem pediu vê que espera, no lugar de "Quero participar"', async () => {
    await abrirMinisterio(
      'membro',
      detalhe({
        pediParaEntrar: true,
        possoGerenciar: false,
        possoNomearLider: false,
        possoGerenciarMembros: false,
        possoCriarEncontro: false,
        possoConvidar: false,
      }),
    )
    expect(await screen.findByText('Você pediu para entrar')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /Quero participar/ })).toBeNull()
    expect(screen.queryByText('Pedidos para entrar')).toBeNull()
  })

  test('"Folha para a parede", na tela de convidar, abre a tela do QR (D135)', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ ministerioId: MUSICA })
    await renderizarTela(<TelaConvidarParaOMinisterio />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/ministerios/${MUSICA}`]: ok(detalhe()),
        [`GET ${BASE}/ministerios/${MUSICA}/convites`]: ok([]),
      },
    })
    await fireEvent.press(await screen.findByRole('button', { name: /^Folha para a parede/ }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/ministerios/[ministerioId]/qr-da-parede',
      params: { ministerioId: MUSICA },
    })
  })
})

describe('a tela do QR da parede', () => {
  function abrirQr(
    qr: typeof QR | null,
    extras: Record<string, () => { status: number; corpo: unknown }> = {},
  ) {
    return renderizarTela(
      <>
        <TelaQrDaParede />
        <HospedeiroDeToast />
      </>,
      {
        papel: 'organizador',
        rotas: {
          [`GET ${DO_MINISTERIO}`]: ok(detalhe()),
          [`GET ${DO_MINISTERIO}/qr-da-parede`]: ok({ qr }),
          ...extras,
        },
      },
    )
  }

  test('sem QR: explica e cria', async () => {
    const { servidor } = await abrirQr(null, { [`PUT ${DO_MINISTERIO}/qr-da-parede`]: ok(QR) })
    expect(await screen.findByText('Um QR para a parede do ministério Música')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: /Criar o QR/ }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PUT', `${DO_MINISTERIO}/qr-da-parede`)).toHaveLength(1),
    )
    expect(
      await screen.findByRole('image', { name: 'QR para pedir para entrar no ministério Música' }),
    ).toBeOnTheScreen()
  })

  test('com QR: abre o cartaz, troca (perguntando) e desliga', async () => {
    const { servidor } = await abrirQr(QR, {
      [`PUT ${DO_MINISTERIO}/qr-da-parede`]: ok({ ...QR, codigo: 'x'.repeat(22) }),
      [`DELETE ${DO_MINISTERIO}/qr-da-parede`]: ok({ ok: true }),
    })
    await fireEvent.press(
      await screen.findByRole('button', { name: /Abrir o cartaz para imprimir/ }),
    )
    expect(abrirLink).toHaveBeenCalledWith(`${LINK}/cartaz`)

    await fireEvent.press(screen.getByRole('button', { name: /^Trocar o QR/ }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Trocar o QR?', destrutivo: true }),
    )
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PUT', `${DO_MINISTERIO}/qr-da-parede`)).toHaveLength(1),
    )

    await fireEvent.press(screen.getByRole('button', { name: /^Desligar o QR/ }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'DELETE', `${DO_MINISTERIO}/qr-da-parede`)).toHaveLength(1),
    )
    expect(await screen.findByRole('button', { name: /Criar o QR/ })).toBeOnTheScreen()
  })
})

describe('quem lê o QR', () => {
  const PREVIA = {
    comunidade: { nome: 'Igreja Central', cor: '#5B4BDB', id: null },
    ministerio: { nome: 'Música', id: null },
  }

  function lerQr(
    relacao: string,
    extras: Record<string, () => { status: number; corpo: unknown }> = {},
  ) {
    jest.mocked(useLocalSearchParams).mockReturnValue({ codigo: CODIGO })
    return renderizarTela(<TelaQrLido />, {
      rotas: {
        'GET /api/v1/eu': () => {
          const base = respostaEu('membro')
          return {
            status: 200,
            corpo: { conta: { ...base.conta, faixaEtaria: '18_mais' }, comunidades: [] },
          }
        },
        'POST /api/v1/qr/previa': ok({ ...PREVIA, relacao }),
        ...extras,
      },
    })
  }

  test('de fora: o consentimento antes, e o pedido de entrada já leva o ministério', async () => {
    const { servidor } = await lerQr('fora', {
      'POST /api/v1/qr/pedir': ok({
        resultado: 'pedido_de_entrada',
        comunidade: { nome: 'Igreja Central', id: null },
        ministerio: { nome: 'Música', id: null },
      }),
    })
    const pedir = await screen.findByRole('button', {
      name: 'Pedir para entrar no ministério Música',
    })
    expect(pedir).toBeDisabled()
    await fireEvent.press(screen.getByRole('checkbox', { name: FE }))
    await fireEvent.press(pedir)
    expect(await screen.findByText('Aguardando a liderança')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', '/api/v1/qr/pedir')[0]?.corpo).toEqual({
      codigo: CODIGO,
      consentimentoFe: true,
      responsavelCiente: false,
    })
  })

  test('da igreja: pede ao ministério sem consentimento de novo', async () => {
    const { servidor } = await lerQr('membro', {
      'POST /api/v1/qr/pedir': ok({
        resultado: 'pedido_ao_ministerio',
        comunidade: { nome: 'Igreja Central', id: 'c' },
        ministerio: { nome: 'Música', id: MUSICA },
      }),
    })
    expect(screen.queryByRole('checkbox', { name: FE })).toBeNull()
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Pedir para entrar no ministério Música' }),
    )
    expect(await screen.findByText('Pedido enviado')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', '/api/v1/qr/pedir')[0]?.corpo).toEqual({ codigo: CODIGO })
  })

  test('já no ministério: só diz isso, sem botão de pedir', async () => {
    await lerQr('participa')
    expect(await screen.findByText('Você já está neste ministério')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /Pedir para entrar/ })).toBeNull()
  })

  test('QR trocado ou desligado: diz que não vale mais', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ codigo: CODIGO })
    await renderizarTela(<TelaQrLido />, {
      rotas: {
        'POST /api/v1/qr/previa': () => ({
          status: 404,
          corpo: { erro: 'nao_encontrado', mensagem: 'Não encontramos este QR.' },
        }),
      },
    })
    expect(await screen.findByText('Este QR não vale mais')).toBeOnTheScreen()
  })

  test('endereço que não é de QR do app: saída para o início', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ codigo: 'curto' })
    await renderizarTela(<TelaQrLido />)
    expect(await screen.findByText('Este QR não é de um ministério')).toBeOnTheScreen()
  })
})
