/**
 * Convites de ministério (link pelo WhatsApp): quem vê "Convidar para o ministério", quem pode
 * convidar como líder, criar e compartilhar com a mensagem certa, e os "Convites abertos" com
 * "Cancelar convite" (pergunta, some na hora e ainda dá para desfazer).
 */
import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import type { Papel } from '@uj/dominio'
import { router, useLocalSearchParams } from 'expo-router'

import type { DetalheDoMinisterio, PessoaDoMinisterio } from '@/servicos/contratoDosMinisterios'
import {
  BASE,
  PESSOAS,
  pedidosPara,
  renderizarTela,
  type MinisteriosDaPessoa,
} from '@/testes/telas'
import { HospedeiroDeToast } from '@/ui/Toast'
import { confirmarAgora, desfazerAgora, reiniciarDesfazer } from '@/ui/ToastComDesfazer'
import { compartilharTexto } from '@/utilidades/compartilhar'
import { confirmar } from '@/utilidades/confirmar'

import {
  mensagemDoConviteDoMinisterio,
  quemConvidaNoMinisterio,
  quemEntraDireto,
  resumoDoConviteDoMinisterio,
  usosDoConvite,
} from '../convites'
import { TelaConvidarParaOMinisterio } from '../TelaConvidarParaOMinisterio'
import { TelaMinisterio } from '../TelaMinisterio'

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
  compartilharTexto: jest.fn(async () => 'compartilhado'),
  copiarTexto: jest.fn(async () => true),
}))

const MUSICA = '55555555-5555-4555-8555-000000000001'
const CONVITES = `${BASE}/ministerios/${MUSICA}/convites`
const LINK = `https://app.exemplo/convite#t=${'m'.repeat(43)}`
const [, BRUNO, CARLA] = PESSOAS as [(typeof PESSOAS)[0], (typeof PESSOAS)[0], (typeof PESSOAS)[0]]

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
    membros: [pessoa(CARLA, 'membro')],
    proximosEncontros: [],
    minhaFuncao: null,
    possoGerenciar: true,
    possoNomearLider: true,
    possoGerenciarMembros: true,
    possoCriarEncontro: true,
    ...parcial,
  }
}

/** Ana como líder (papel membro): só o dela, e o `GET /eu` diz que ela lidera a Música. */
const ANA_LIDERA: MinisteriosDaPessoa = [{ id: MUSICA, nome: 'Música', funcao: 'lider' }]
const DETALHE_DO_LIDER = detalhe({
  minhaFuncao: 'lider',
  possoGerenciar: false,
  possoNomearLider: false,
})

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarDesfazer()
  jest.mocked(useLocalSearchParams).mockReturnValue({ ministerioId: MUSICA })
})
afterEach(async () => {
  await act(async () => desfazerAgora())
  reiniciarDesfazer()
})

/** Na página do ministério, a linha que leva aos convites (D135). */
const CONVIDAR = { name: /^Convidar para Música/ }

/** "Convites abertos" mora na tela de convidar, junto da folha para a parede (D135). */
function abrirConvites(extras: Record<string, () => { status: number; corpo: unknown }> = {}) {
  return renderizarTela(
    <>
      <TelaConvidarParaOMinisterio />
      <HospedeiroDeToast />
    </>,
    {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/ministerios/${MUSICA}`]: ok(detalhe()),
        [`GET ${CONVITES}`]: ok([]),
        ...extras,
      },
    },
  )
}

function abrirPagina(
  papel: Papel,
  m: DetalheDoMinisterio,
  extras: Record<string, () => { status: number; corpo: unknown }> = {},
  ministerios: MinisteriosDaPessoa = [],
) {
  return renderizarTela(
    <>
      <TelaMinisterio />
      <HospedeiroDeToast />
    </>,
    {
      papel,
      ministerios,
      rotas: {
        [`GET ${BASE}/ministerios/${MUSICA}`]: ok(m),
        [`GET ${BASE}/interesses`]: ok({ pessoas: [], foraDaLista: 0 }),
        [`GET ${CONVITES}`]: ok([]),
        ...extras,
      },
    },
  )
}

describe('as regras do convite de ministério (puras)', () => {
  test('quem convida: organização com membro ou líder; o líder só membro; membro comum não', () => {
    const m = { id: MUSICA, arquivado: false, minhaFuncao: null }
    expect(quemConvidaNoMinisterio({ papel: 'admin', ministerio: m, soConsulta: false })).toEqual({
      pode: true,
      funcoes: ['membro', 'lider'],
    })
    expect(
      quemConvidaNoMinisterio({ papel: 'organizador', ministerio: m, soConsulta: false }).funcoes,
    ).toEqual(['membro', 'lider'])
    expect(
      quemConvidaNoMinisterio({
        papel: 'membro',
        ministerio: { ...m, minhaFuncao: 'lider' },
        soConsulta: false,
      }),
    ).toEqual({ pode: true, funcoes: ['membro'] })
    expect(
      quemConvidaNoMinisterio({
        papel: 'membro',
        ministerio: { ...m, minhaFuncao: 'membro' },
        soConsulta: false,
      }).pode,
    ).toBe(false)
    // Arquivado, só para consulta, ou a API dizendo não: ninguém vê.
    expect(
      quemConvidaNoMinisterio({
        papel: 'admin',
        ministerio: { ...m, arquivado: true },
        soConsulta: false,
      }).pode,
    ).toBe(false)
    expect(quemConvidaNoMinisterio({ papel: 'admin', ministerio: m, soConsulta: true }).pode).toBe(
      false,
    )
    expect(
      quemConvidaNoMinisterio({
        papel: 'admin',
        ministerio: { ...m, possoConvidar: false },
        soConsulta: false,
      }).pode,
    ).toBe(false)
  })

  test('frases: mensagem do WhatsApp, quem entra direto, resumo e quantas pessoas usaram', () => {
    expect(mensagemDoConviteDoMinisterio('membro', 'Música', 'Jovens Centro', 'Ana Souza')).toBe(
      'Ana Souza convidou você para o ministério Música, na igreja Jovens Centro, no app Blesseven. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
    )
    expect(mensagemDoConviteDoMinisterio('lider', 'Música', 'Jovens Centro', 'Ana Souza')).toBe(
      'Ana Souza convidou você para ser líder do ministério Música, na igreja Jovens Centro, no app Blesseven. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
    )
    // Sem o nome da conta: a forma que não erra o gênero.
    expect(mensagemDoConviteDoMinisterio('membro', 'Música', 'Jovens Centro', '  ')).toBe(
      'Você foi convidado ou convidada para o ministério Música, na igreja Jovens Centro, no app Blesseven. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
    )
    expect(mensagemDoConviteDoMinisterio('lider', 'Música', 'Jovens Centro')).toMatch(
      /^Você foi convidado ou convidada para ser líder do ministério Música, na igreja/,
    )
    expect(quemEntraDireto('admin', 'Jovens Centro')).toBe(
      'Quem abrir o link entra direto no ministério, mesmo quem ainda não é da Jovens Centro.',
    )
    expect(quemEntraDireto('membro', 'Jovens Centro')).toBe(
      'Quem já é da Jovens Centro entra direto no ministério. Quem ainda não é manda um pedido, e a organização aprova.',
    )
    expect(resumoDoConviteDoMinisterio('membro', 'uma', 7)).toBe(
      'Entra como membro do ministério. O link vale 7 dias, para uma pessoa.',
    )
    expect(resumoDoConviteDoMinisterio('lider', 'varias', 1)).toBe(
      'Entra como líder do ministério. O link vale 1 dia, para até 30 pessoas.',
    )
    expect(usosDoConvite({ usos: 0, usosMaximos: 1 })).toBe('Para uma pessoa. Ainda ninguém usou.')
    expect(usosDoConvite({ usos: 1, usosMaximos: 30 })).toBe('1 de 30 pessoas já usou.')
    expect(usosDoConvite({ usos: 3, usosMaximos: 30 })).toBe('3 de 30 pessoas já usaram.')
  })
})

describe('quem vê "Convidar para o ministério"', () => {
  test.each([
    ['admin', detalhe(), []],
    ['organizador', detalhe(), []],
    ['membro', DETALHE_DO_LIDER, ANA_LIDERA],
  ] as const)('%s vê o botão, que abre a tela de convidar', async (papel, m, ministerios) => {
    await abrirPagina(papel, m, {}, [...ministerios])
    const botao = await screen.findByRole('button', CONVIDAR)
    await userEvent.setup().press(botao)
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/ministerios/[ministerioId]/convidar',
      params: { ministerioId: MUSICA },
    })
  })

  test('membro comum do ministério não vê o botão nem os convites', async () => {
    const { servidor } = await abrirPagina(
      'membro',
      detalhe({
        minhaFuncao: 'membro',
        possoGerenciar: false,
        possoNomearLider: false,
        possoGerenciarMembros: false,
        possoCriarEncontro: false,
      }),
    )
    expect(await screen.findByText('Bruno Lima')).toBeOnTheScreen()
    expect(screen.queryByRole('button', CONVIDAR)).toBeNull()
    expect(pedidosPara(servidor, 'GET', CONVITES)).toHaveLength(0)
  })

  test('a API manda em quem convida (possoConvidar): sim para quem a matriz negaria', async () => {
    await abrirPagina(
      'membro',
      detalhe({
        minhaFuncao: 'membro',
        possoGerenciar: false,
        possoNomearLider: false,
        possoGerenciarMembros: false,
        possoCriarEncontro: false,
        possoConvidar: true,
      }),
    )
    expect(await screen.findByRole('button', CONVIDAR)).toBeOnTheScreen()
  })

  test('possoConvidar falso esconde o botão até do admin', async () => {
    await abrirPagina('admin', detalhe({ possoConvidar: false }))
    expect(await screen.findByText('Bruno Lima')).toBeOnTheScreen()
    expect(screen.queryByRole('button', CONVIDAR)).toBeNull()
  })

  test('ministério arquivado: ninguém convida', async () => {
    await abrirPagina('admin', detalhe({ arquivado: true }))
    expect(await screen.findByText('Ministério arquivado')).toBeOnTheScreen()
    expect(screen.queryByRole('button', CONVIDAR)).toBeNull()
  })
})

describe('Convidar para o ministério', () => {
  function abrirConvidar(
    papel: Papel,
    m: DetalheDoMinisterio,
    ministerios: MinisteriosDaPessoa = [],
  ) {
    return renderizarTela(<TelaConvidarParaOMinisterio />, {
      papel,
      ministerios,
      rotas: {
        [`GET ${BASE}/ministerios/${MUSICA}`]: ok(m),
        [`POST ${CONVITES}`]: (p) => ({
          status: 200,
          corpo: {
            link: LINK,
            expiraEm: '2026-12-07T12:00:00.000Z',
            usosMaximos: (p.corpo as { usosMaximos: number }).usosMaximos,
          },
        }),
      },
    })
  }

  test('o líder do ministério só convida como membro: a opção Líder não aparece', async () => {
    await abrirConvidar('membro', DETALHE_DO_LIDER, ANA_LIDERA)
    expect(
      await screen.findByRole('button', { name: 'Criar o convite para o ministério Música' }),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('radio', { name: 'Líder do ministério' })).toBeNull()
    expect(screen.getByRole('radio', { name: 'Uma pessoa' })).toBeChecked()
    expect(
      screen.getByText('Entra como membro do ministério. O link vale 7 dias, para uma pessoa.'),
    ).toBeOnTheScreen()
  })

  test('membro comum que abre a rota: a tela explica, sem formulário', async () => {
    await abrirConvidar('membro', detalhe({ minhaFuncao: 'membro' }))
    expect(await screen.findByText('Convites do ministério são da liderança')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Criar o convite/ })).toBeNull()
  })

  test('admin: membro para várias pessoas e 3 dias; o link para o grupo', async () => {
    const { servidor } = await abrirConvidar('admin', detalhe())
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Várias pessoas (para mandar num grupo)' }),
    )
    await fireEvent.press(screen.getByRole('button', { name: /^Mais opções: validade do link/ }))
    await fireEvent.press(await screen.findByRole('radio', { name: '3 dias' }))
    expect(
      screen.getByText('Entra como membro do ministério. O link vale 3 dias, para até 30 pessoas.'),
    ).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Criar o convite para o ministério Música' }),
    )
    expect(await screen.findByRole('button', { name: 'Compartilhar' })).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', CONVITES)[0]?.corpo).toEqual({
      funcao: 'membro',
      validadeDias: 3,
      usosMaximos: 30,
    })
    expect(screen.getByText(/Até 30 pessoas podem entrar por este link/)).toBeOnTheScreen()
  })

  test('líder escolhido: "Várias pessoas" some, volta "Uma pessoa" com a frase, e o padrão é 2 dias', async () => {
    await abrirConvidar('admin', detalhe())
    // Membro para várias pessoas primeiro: escolher Líder desfaz o grupo.
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Várias pessoas (para mandar num grupo)' }),
    )
    await fireEvent.press(screen.getByRole('radio', { name: 'Líder do ministério' }))
    expect(
      screen.queryByRole('radio', { name: 'Várias pessoas (para mandar num grupo)' }),
    ).toBeNull()
    expect(screen.getByRole('radio', { name: 'Uma pessoa' })).toBeChecked()
    expect(screen.getByText('O convite de líder vale para uma pessoa.')).toBeOnTheScreen()
    expect(
      screen.getByText('Entra como líder do ministério. O link vale 2 dias, para uma pessoa.'),
    ).toBeOnTheScreen()
    // De volta a Membro: o grupo volta a existir e a validade volta aos 7 dias.
    await fireEvent.press(screen.getByRole('radio', { name: 'Membro' }))
    expect(
      screen.getByRole('radio', { name: 'Várias pessoas (para mandar num grupo)' }),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('Entra como membro do ministério. O link vale 7 dias, para uma pessoa.'),
    ).toBeOnTheScreen()
  })

  test('admin: convite de líder (1 pessoa, 2 dias); o cartão diz a função e o ministério, com QR e a mensagem com o nome de quem convida', async () => {
    const { servidor } = await abrirConvidar('admin', detalhe())
    await fireEvent.press(await screen.findByRole('radio', { name: 'Líder do ministério' }))
    expect(
      screen.getByText('Quem entrar por este link vira líder do ministério.'),
    ).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Criar o convite para o ministério Música' }),
    )

    expect(await screen.findByRole('button', { name: 'Compartilhar' })).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', CONVITES)[0]?.corpo).toEqual({
      funcao: 'lider',
      validadeDias: 2,
      usosMaximos: 1,
    })
    expect(screen.getByText('Líder do ministério')).toBeOnTheScreen()
    expect(screen.getByText('Ministério Música')).toBeOnTheScreen()
    expect(
      screen.getByText('O link vale para uma pessoa. Mande só para quem você quer convidar.'),
    ).toBeOnTheScreen()
    // Convite do admin: quem ainda não é da igreja também entra direto.
    expect(
      screen.getByText(
        'Quem abrir o link entra direto no ministério, mesmo quem ainda não é da Jovens Centro.',
      ),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Mostrar o QR' }))
    expect(screen.getByLabelText('QR com o link do convite')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Compartilhar' }))
    await waitFor(() =>
      expect(compartilharTexto).toHaveBeenCalledWith(
        `Ana Souza convidou você para ser líder do ministério Música, na igreja Jovens Centro, no app Blesseven. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):\n${LINK}`,
      ),
    )
  })

  test('líder cria o padrão (membro, uma pessoa, 7 dias): explica que quem não é da igreja vira pedido', async () => {
    const { servidor } = await abrirConvidar('membro', DETALHE_DO_LIDER, ANA_LIDERA)
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Criar o convite para o ministério Música' }),
    )
    expect(await screen.findByRole('button', { name: 'Compartilhar' })).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', CONVITES)[0]?.corpo).toEqual({
      funcao: 'membro',
      validadeDias: 7,
      usosMaximos: 1,
    })
    expect(
      screen.getByText(
        'Quem já é da Jovens Centro entra direto no ministério. Quem ainda não é manda um pedido, e a organização aprova.',
      ),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Compartilhar' }))
    await waitFor(() =>
      expect(compartilharTexto).toHaveBeenCalledWith(
        `Ana Souza convidou você para o ministério Música, na igreja Jovens Centro, no app Blesseven. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):\n${LINK}`,
      ),
    )
  })
})

describe('Convites abertos', () => {
  const ABERTO = {
    id: 'cv-1',
    funcao: 'membro',
    expiraEm: '2026-12-07T12:00:00.000Z',
    usos: 3,
    usosMaximos: 30,
    criadoEm: '2026-11-30T12:00:00.000Z',
    criadoPorMim: true,
  }

  test('sem convite aberto, a seção não aparece', async () => {
    await abrirConvites()
    expect(await screen.findByRole('button', { name: /^Folha para a parede/ })).toBeOnTheScreen()
    expect(screen.queryByText('Convites abertos')).toBeNull()
  })

  test('cada convite diz a função, quantas pessoas usaram, até quando e se foi você quem criou', async () => {
    await abrirConvites({ [`GET ${CONVITES}`]: ok({ convites: [ABERTO] }) })
    expect(await screen.findByText('Convites abertos')).toBeOnTheScreen()
    expect(screen.getByText('Convite de membro')).toBeOnTheScreen()
    expect(
      screen.getByText(/^3 de 30 pessoas já usaram\. Vale até .+\. Criado por você\.$/),
    ).toBeOnTheScreen()
  })

  test('cancelar: pergunta, some na hora e só chama a API depois da contagem', async () => {
    const { servidor } = await abrirConvites({
      [`GET ${CONVITES}`]: ok([ABERTO]),
      [`DELETE ${CONVITES}/cv-1`]: ok({ ok: true }),
    })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Cancelar o convite de membro' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Cancelar este convite?', confirmar: 'Cancelar convite' }),
    )
    expect(await screen.findByText('Cancelando o convite.')).toBeOnTheScreen()
    expect(screen.queryByText('Convite de membro')).toBeNull()
    expect(pedidosPara(servidor, 'DELETE', `${CONVITES}/cv-1`)).toHaveLength(0)
    await act(async () => confirmarAgora())
    await waitFor(() => expect(pedidosPara(servidor, 'DELETE', `${CONVITES}/cv-1`)).toHaveLength(1))
  })

  test('cancelar e desfazer: o convite volta e nada é cancelado', async () => {
    const { servidor } = await abrirConvites({
      [`GET ${CONVITES}`]: ok([ABERTO]),
      [`DELETE ${CONVITES}/cv-1`]: ok({ ok: true }),
    })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Cancelar o convite de membro' }))
    expect(await screen.findByText('Cancelando o convite.')).toBeOnTheScreen()
    await act(async () => desfazerAgora())
    expect(await screen.findByText('Convite de membro')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'DELETE', `${CONVITES}/cv-1`)).toHaveLength(0)
  })

  test('"Cancelar convite" é alcançável pelo leitor de tela: nenhuma linha em volta junta tudo num rótulo só', async () => {
    await abrirConvites({ [`GET ${CONVITES}`]: ok([ABERTO]) })
    const botao = await screen.findByRole('button', { name: 'Cancelar o convite de membro' })
    // Um ancestral `accessible` vira um elemento só para o VoiceOver e o TalkBack: o botão sumiria.
    let pai = botao.parent
    while (pai) {
      expect(pai.props.accessible).not.toBe(true)
      pai = pai.parent
    }
    // A linha continua lida: o título e a legenda são elementos próprios.
    expect(screen.getByText('Convite de membro')).toBeOnTheScreen()
  })

  test('respondeu "não" à pergunta: nada muda', async () => {
    jest.mocked(confirmar).mockResolvedValueOnce(false)
    await abrirConvites({ [`GET ${CONVITES}`]: ok([ABERTO]) })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Cancelar o convite de membro' }))
    expect(screen.getByText('Convite de membro')).toBeOnTheScreen()
    expect(screen.queryByText('Cancelando o convite.')).toBeNull()
  })
})
