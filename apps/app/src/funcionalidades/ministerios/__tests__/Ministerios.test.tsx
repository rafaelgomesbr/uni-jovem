/**
 * ADR 0010 e D89, etapa B: as telas dos Ministérios. A lista e o vazio por papel, a página com as
 * ações conforme os `posso*` da API, criar com uma sugestão do catálogo, "Quem quer ajudar" com
 * "Trazer para o ministério" e o toque no sino que abre a página do ministério.
 */
import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import type {
  DetalheDoMinisterio,
  ListaDeMinisterios,
  PessoaDoMinisterio,
} from '@/servicos/contratoDosMinisterios'
import { escolherNaLista, opcoesDe, seletorDe } from '@/testes/escolha'
import { BASE, COMUNIDADE, PESSOAS, pedidosPara, renderizarTela } from '@/testes/telas'
import { confirmar } from '@/utilidades/confirmar'
import { HospedeiroDeToast } from '@/ui/Toast'
import { confirmarAgora, desfazerAgora, reiniciarDesfazer } from '@/ui/ToastComDesfazer'

import { rotaDoDestino, type NotificacaoDaCaixa } from '../../notificacoes/caixa'
import { TelaCaixaDeNotificacoes } from '../../notificacoes/TelaCaixaDeNotificacoes'
import { TelaQuemQuerAjudar } from '../../interesses/TelaQuemQuerAjudar'
import { TelaNovoMinisterio } from '../TelaFormularioDoMinisterio'
import { TelaMinisterio } from '../TelaMinisterio'
import { TelaMinisterios } from '../TelaMinisterios'
import {
  escolhaDoMinisterio,
  filtrarPorMinisterio,
  GERAL,
  seloDaMinhaFuncao,
  textoDasPessoas,
  textoDosLideres,
} from '../textos'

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

const MUSICA = '55555555-5555-4555-8555-000000000001'
const RECEPCAO = '55555555-5555-4555-8555-000000000002'
const [ANA, BRUNO, CARLA] = PESSOAS as [
  (typeof PESSOAS)[0],
  (typeof PESSOAS)[0],
  (typeof PESSOAS)[0],
]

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

const LISTA: ListaDeMinisterios = {
  ministerios: [
    {
      id: MUSICA,
      nome: 'Música',
      descricao: 'Louvor dos sábados.',
      areas: ['musica_cantar', 'musica_tocar'],
      arquivado: false,
      versao: 3,
      pessoas: 4,
      lideres: [{ vinculoId: BRUNO.vinculoId, nome: BRUNO.nome }],
      minhaFuncao: 'membro',
    },
    {
      id: RECEPCAO,
      nome: 'Recepção',
      descricao: null,
      areas: ['recepcao'],
      arquivado: false,
      versao: 1,
      pessoas: 2,
      lideres: [{ vinculoId: ANA.vinculoId, nome: ANA.nome }],
      minhaFuncao: 'lider',
    },
  ],
  euLidero: [RECEPCAO],
  euParticipo: [MUSICA, RECEPCAO],
}

function detalhe(parcial: Partial<DetalheDoMinisterio> = {}): DetalheDoMinisterio {
  return {
    id: MUSICA,
    nome: 'Música',
    descricao: 'Louvor dos sábados.',
    areas: ['musica_cantar', 'musica_tocar'],
    arquivado: false,
    arquivadoEm: null,
    versao: 3,
    lideres: [pessoa(BRUNO, 'lider')],
    membros: [pessoa(CARLA, 'membro')],
    proximosEncontros: [
      {
        id: 'ev-1',
        titulo: 'Noite de Louvor',
        inicio: '2026-12-05T22:00:00.000Z',
        duracaoMin: 120,
        status: 'publicado',
      },
    ],
    minhaFuncao: null,
    possoGerenciar: true,
    possoNomearLider: true,
    possoGerenciarMembros: true,
    possoCriarEncontro: true,
    ...parcial,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarDesfazer()
  jest.mocked(useLocalSearchParams).mockReturnValue({})
})
afterEach(async () => {
  await act(async () => desfazerAgora())
  reiniciarDesfazer()
})

describe('as regras dos ministérios (puras)', () => {
  test('pessoas, líderes e o selo da própria função, sempre em palavras', () => {
    expect(textoDasPessoas(0)).toBe('Ninguém ainda')
    expect(textoDasPessoas(1)).toBe('1 pessoa')
    expect(textoDasPessoas(4)).toBe('4 pessoas')
    expect(textoDosLideres([])).toBe('Sem líder ainda')
    expect(textoDosLideres([{ nome: 'Júlia Ramos' }])).toBe('Líder: Júlia Ramos')
    expect(textoDosLideres([{ nome: 'Júlia' }, { nome: 'Paulo' }, { nome: 'Rui' }])).toBe(
      'Líderes: Júlia, Paulo e Rui',
    )
    expect(seloDaMinhaFuncao('lider')).toMatchObject({ texto: 'Você lidera', icone: 'missao' })
    expect(seloDaMinhaFuncao('membro')).toMatchObject({ texto: 'Você participa', icone: 'check' })
    expect(seloDaMinhaFuncao(null)).toBeNull()
  })

  const MINISTERIOS = [
    { id: MUSICA, nome: 'Música' },
    { id: RECEPCAO, nome: 'Recepção' },
  ]

  test('"De qual ministério?": a organização vê o Geral e todos, e começa no Geral', () => {
    const e = escolhaDoMinisterio({ organiza: true, ministerios: MINISTERIOS, lidero: [] })
    expect(e.mostrar).toBe(true)
    expect(e.opcoes.map((o) => o.rotulo)).toEqual(['Geral (toda a igreja)', 'Música', 'Recepção'])
    expect(e.padrao).toBe(GERAL)
    // Sem ministério na igreja, a pergunta não aparece.
    expect(escolhaDoMinisterio({ organiza: true, ministerios: [], lidero: [] }).mostrar).toBe(false)
  })

  test('quem lidera um só já vem nele; quem lidera vários escolhe; nunca o Geral', () => {
    const um = escolhaDoMinisterio({ organiza: false, ministerios: MINISTERIOS, lidero: [MUSICA] })
    expect(um.opcoes.map((o) => o.rotulo)).toEqual(['Música'])
    expect(um.padrao).toBe(MUSICA)
    const dois = escolhaDoMinisterio({
      organiza: false,
      ministerios: MINISTERIOS,
      lidero: [MUSICA, RECEPCAO],
    })
    expect(dois.opcoes.map((o) => o.rotulo)).toEqual(['Música', 'Recepção'])
    expect(dois.padrao).toBeNull()
    // Editando um encontro que já é do ministério, ele vem marcado.
    const editando = escolhaDoMinisterio({
      organiza: false,
      ministerios: MINISTERIOS,
      lidero: [MUSICA, RECEPCAO],
      atual: { id: RECEPCAO, nome: 'Recepção' },
    })
    expect(editando.padrao).toBe(RECEPCAO)
  })

  test('filtro da Agenda: todos, os meus e um ministério (o Geral só aparece em "todos")', () => {
    const eventos = [
      { id: 'a', ministerio: { id: MUSICA, nome: 'Música' } },
      { id: 'b', ministerio: { id: RECEPCAO, nome: 'Recepção' } },
      { id: 'c', ministerio: null },
    ]
    expect(filtrarPorMinisterio(eventos, 'todos', [MUSICA]).map((e) => e.id)).toEqual([
      'a',
      'b',
      'c',
    ])
    expect(filtrarPorMinisterio(eventos, 'meus', [MUSICA]).map((e) => e.id)).toEqual(['a'])
    expect(filtrarPorMinisterio(eventos, `ministerio:${RECEPCAO}`, []).map((e) => e.id)).toEqual([
      'b',
    ])
  })

  test('o destino "ministerio" do sino abre a página do ministério', () => {
    expect(
      rotaDoDestino({ tela: 'ministerio', comunidadeId: COMUNIDADE, ministerioId: MUSICA }),
    ).toEqual({ pathname: '/ministerios/[ministerioId]', params: { ministerioId: MUSICA } })
  })
})

describe('lista de ministérios', () => {
  test('cada um com quem lidera, quantas pessoas e o selo "Você lidera" ou "Você participa"', async () => {
    await renderizarTela(<TelaMinisterios />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/ministerios`]: ok(LISTA) },
    })
    expect(
      await screen.findByRole('button', {
        name: 'Música. Você participa. Líder: Bruno Lima. 4 pessoas.',
      }),
    ).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Recepção. Você lidera. Líder: Ana Souza. 2 pessoas.' }),
    ).toBeOnTheScreen()
    // Membro não cria nem vê os arquivados.
    expect(screen.queryByRole('button', { name: 'Novo ministério' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ver os arquivados' })).toBeNull()
    await userEvent.setup().press(screen.getByRole('button', { name: /^Música\./ }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/ministerios/[ministerioId]',
      params: { ministerioId: MUSICA },
    })
  })

  test('vazio, para quem organiza: "Criar o primeiro ministério"', async () => {
    await renderizarTela(<TelaMinisterios />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/ministerios`]: ok({ ministerios: [], euLidero: [], euParticipo: [] }),
      },
    })
    expect(await screen.findByText('Nenhum ministério ainda.')).toBeOnTheScreen()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Criar o primeiro ministério' }))
    expect(router.push).toHaveBeenCalledWith('/ministerios/novo')
  })

  test('vazio, para o membro: quem cria, sem botão de criar, e a volta ao Início', async () => {
    await renderizarTela(<TelaMinisterios />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/ministerios`]: ok({ ministerios: [], euLidero: [], euParticipo: [] }),
      },
    })
    expect(
      await screen.findByText(/Quem cria os ministérios, como Música e Recepção, é a organização/),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Criar o primeiro ministério' })).toBeNull()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Voltar ao início' }))
    expect(router.replace).toHaveBeenCalledWith('/')
  })

  test('erro ao carregar: frase humana e "Tentar de novo"', async () => {
    await renderizarTela(<TelaMinisterios />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/ministerios`]: () => ({
          status: 500,
          corpo: { erro: 'interno', mensagem: 'Algo deu errado.' },
        }),
      },
    })
    expect(await screen.findByText('Não deu para abrir os ministérios.')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeOnTheScreen()
  })
})

describe('criar ministério', () => {
  test('uma sugestão do catálogo preenche o nome e liga a área; "Criar" no cabeçalho', async () => {
    const { servidor } = await renderizarTela(<TelaNovoMinisterio />, {
      papel: 'organizador',
      rotas: {
        [`POST ${BASE}/ministerios`]: ok({ id: 'novo', versao: 1 }),
      },
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('radio', { name: 'Desbravadores' }))
    expect(screen.getByLabelText('Nome do ministério')).toHaveDisplayValue('Desbravadores')
    expect(screen.getByText('Áreas do Tenho interesse: 1 área ligada')).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Criar' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${BASE}/ministerios`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'POST', `${BASE}/ministerios`)[0]?.corpo).toEqual({
      nome: 'Desbravadores',
      descricao: null,
      areas: ['desbravadores'],
    })
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/ministerios/[ministerioId]',
        params: { ministerioId: 'novo' },
      }),
    )
  })

  test('nome repetido: a frase da API aparece junto do campo', async () => {
    await renderizarTela(<TelaNovoMinisterio />, {
      papel: 'organizador',
      rotas: {
        [`POST ${BASE}/ministerios`]: () => ({
          status: 409,
          corpo: { erro: 'nome_repetido', mensagem: 'Já existe um ministério com esse nome.' },
        }),
      },
    })
    await fireEvent.changeText(await screen.findByLabelText('Nome do ministério'), 'Música')
    await userEvent.setup().press(screen.getByRole('button', { name: 'Criar' }))
    expect(await screen.findByText('Já existe um ministério com esse nome.')).toBeOnTheScreen()
  })

  test('membro não cria: a tela explica', async () => {
    await renderizarTela(<TelaNovoMinisterio />, { papel: 'membro' })
    expect(await screen.findByText('Só a organização cria ministérios')).toBeOnTheScreen()
  })
})

describe('página do ministério', () => {
  function abrir(papel: 'organizador' | 'membro', m: DetalheDoMinisterio, extras = {}) {
    jest.mocked(useLocalSearchParams).mockReturnValue({ ministerioId: m.id })
    return renderizarTela(
      <>
        <TelaMinisterio />
        <HospedeiroDeToast />
      </>,
      {
        papel,
        rotas: {
          [`GET ${BASE}/ministerios/${m.id}`]: ok(m),
          [`GET ${BASE}/interesses`]: ok({ pessoas: [], foraDaLista: 0 }),
          ...extras,
        },
      },
    )
  }

  test('quem organiza: editar, acrescentar, nomear e tirar líder (com pergunta antes) e arquivar', async () => {
    const { servidor } = await abrir('organizador', detalhe(), {
      [`DELETE ${BASE}/ministerios/${MUSICA}/lideres/${BRUNO.vinculoId}`]: ok({
        vinculoId: BRUNO.vinculoId,
        funcao: 'membro',
      }),
    })
    const usuario = userEvent.setup()
    expect(await screen.findByText('Noite de Louvor')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Editar o ministério' })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Acrescentar pessoa' })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Arquivar o ministério' })).toBeOnTheScreen()

    await usuario.press(screen.getByRole('button', { name: 'Bruno Lima. Lidera' }))
    await usuario.press(await screen.findByRole('button', { name: 'Tirar a liderança' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Tirar a liderança de Bruno?', destrutivo: true }),
    )
    await waitFor(() =>
      expect(
        pedidosPara(servidor, 'DELETE', `${BASE}/ministerios/${MUSICA}/lideres/${BRUNO.vinculoId}`),
      ).toHaveLength(1),
    )
  })

  test('nomear líder tem Desfazer: a API só é chamada depois da contagem', async () => {
    const caminho = `${BASE}/ministerios/${MUSICA}/lideres/${CARLA.vinculoId}`
    const { servidor } = await abrir('organizador', detalhe(), {
      [`PUT ${caminho}`]: ok({ vinculoId: CARLA.vinculoId, funcao: 'lider' }),
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: 'Carla Dias. Membro' }))
    await usuario.press(
      await screen.findByRole('button', { name: 'Nomear Carla líder do ministério' }),
    )
    expect(await screen.findByText(/Carla vai ser líder do ministério Música/)).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'PUT', caminho)).toHaveLength(0)
    await act(async () => confirmarAgora())
    await waitFor(() => expect(pedidosPara(servidor, 'PUT', caminho)).toHaveLength(1))
  })

  test('o líder do ministério (membro da igreja): acrescenta e tira membros, mas não edita, não arquiva nem nomeia', async () => {
    const caminho = `${BASE}/ministerios/${MUSICA}/membros/${CARLA.vinculoId}`
    const { servidor } = await abrir(
      'membro',
      detalhe({
        minhaFuncao: 'lider',
        possoGerenciar: false,
        possoNomearLider: false,
        possoGerenciarMembros: true,
      }),
      { [`DELETE ${caminho}`]: ok({ ok: true }) },
    )
    const usuario = userEvent.setup()
    // A linha embaixo do nome diz quem lidera e quantas pessoas (D135).
    expect(await screen.findByText('Bruno Lima lidera 1 pessoa.')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Editar o ministério' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Arquivar o ministério' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Acrescentar pessoa' })).toBeOnTheScreen()

    // Num líder, nada para fazer além de ver a ficha.
    await usuario.press(screen.getByRole('button', { name: 'Bruno Lima. Lidera' }))
    expect(
      await screen.findByRole('button', { name: 'Ver a ficha na comunidade' }),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Tirar a liderança' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tirar do ministério' })).toBeNull()
    await usuario.press(screen.getByRole('button', { name: 'Fechar' }))

    // Num membro: "Tirar do ministério" some da lista na hora e só chama a API depois da contagem.
    await usuario.press(screen.getByRole('button', { name: 'Carla Dias. Membro' }))
    expect(screen.queryByRole('button', { name: 'Nomear Carla líder do ministério' })).toBeNull()
    await usuario.press(await screen.findByRole('button', { name: 'Tirar do ministério' }))
    expect(await screen.findByText('Tirando Carla do ministério Música.')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'DELETE', caminho)).toHaveLength(0)
    await act(async () => confirmarAgora())
    await waitFor(() => expect(pedidosPara(servidor, 'DELETE', caminho)).toHaveLength(1))
  })

  test('membro comum: só vê (nenhum botão de mexer)', async () => {
    await abrir(
      'membro',
      detalhe({
        possoGerenciar: false,
        possoNomearLider: false,
        possoGerenciarMembros: false,
        possoCriarEncontro: false,
      }),
    )
    expect(await screen.findByText('Noite de Louvor')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Acrescentar pessoa' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Novo encontro' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Editar o ministério' })).toBeNull()
  })

  test('acrescentar pessoa: a lista da igreja sem quem já está, e o botão diz quem entra', async () => {
    const caminho = `${BASE}/ministerios/${MUSICA}/membros`
    const { servidor } = await abrir('organizador', detalhe(), {
      [`POST ${caminho}`]: ok({ vinculoId: ANA.vinculoId, funcao: 'membro', jaParticipava: false }),
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: 'Acrescentar pessoa' }))
    // Bruno (líder) e Carla (membro) já estão: só a Ana aparece para escolher.
    await waitFor(() => seletorDe('Quem vai entrar'))
    expect(opcoesDe('Quem vai entrar')).toEqual(['Escolha a pessoa', 'Ana Souza'])
    await escolherNaLista('Quem vai entrar', 'Ana Souza')
    await usuario.press(screen.getByRole('button', { name: 'Acrescentar Ana' }))
    expect(await screen.findByText('Entrando no ministério')).toBeOnTheScreen()
    await act(async () => confirmarAgora())
    await waitFor(() => expect(pedidosPara(servidor, 'POST', caminho)).toHaveLength(1))
    expect(pedidosPara(servidor, 'POST', caminho)[0]?.corpo).toEqual({ vinculoId: ANA.vinculoId })
  })

  test('"Quem quer ajudar" das áreas do ministério, com "Trazer" só para quem ainda não participa', async () => {
    const caminho = `${BASE}/ministerios/${MUSICA}/membros`
    const interessado = (vinculoId: string, nome: string, jaParticipa: boolean) => ({
      vinculoId,
      nome,
      areas: ['musica_tocar'],
      observacao: null,
      atualizadoEm: '2026-11-29T12:00:00.000Z',
      avatar: null,
      temFoto: false,
      fotoVersao: null,
      papel: 'membro',
      desde: null,
      whatsapp: null,
      areasNovas: [],
      acompanhamento: { estado: 'novo', porNome: null, porMim: false, em: null },
      ministerios: [{ id: MUSICA, nome: 'Música', jaParticipa }],
    })
    const { servidor } = await abrir('organizador', detalhe(), {
      [`GET ${BASE}/interesses`]: ok({
        pessoas: [
          interessado('v-dani', 'Dani Rocha', false),
          interessado(CARLA.vinculoId, CARLA.nome, true),
        ],
        foraDaLista: 0,
      }),
      [`POST ${caminho}`]: ok({ vinculoId: 'v-dani', funcao: 'membro', jaParticipava: false }),
    })
    const usuario = userEvent.setup()
    await usuario.press(
      await screen.findByRole('button', { name: 'Trazer Dani Rocha para o ministério' }),
    )
    expect(screen.queryByRole('button', { name: 'Trazer Carla Dias para o ministério' })).toBeNull()
    expect(await screen.findByText(/Acrescentando Dani ao ministério Música/)).toBeOnTheScreen()
    await act(async () => confirmarAgora())
    await waitFor(() => expect(pedidosPara(servidor, 'POST', caminho)).toHaveLength(1))
    expect(pedidosPara(servidor, 'POST', caminho)[0]?.corpo).toEqual({ vinculoId: 'v-dani' })
  })

  test('o cartão do próximo encontro diz onde é e quem falta responder, e abre o encontro (D135)', async () => {
    const [noite] = detalhe().proximosEncontros
    await abrir(
      'organizador',
      detalhe({
        proximosEncontros: [
          { ...noite!, localNome: 'Salão da igreja', escalados: 4, semResposta: 2 },
        ],
      }),
    )
    expect(
      await screen.findByText('Salão da igreja. 2 pessoas ainda não responderam.'),
    ).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: /Noite de Louvor/ }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/evento/[eventoId]',
      params: { eventoId: 'ev-1' },
    })
  })

  test('sem encontro marcado: "Novo encontro do ministério" abre o formulário já nele', async () => {
    await abrir('organizador', detalhe({ proximosEncontros: [] }))
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Novo encontro do ministério' }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/evento/novo',
      params: { ministerio: MUSICA },
    })
  })

  test('cada pessoa com o que costuma fazer; músicas e convidar no fim (D135)', async () => {
    await abrir(
      'organizador',
      detalhe({
        membros: [{ ...pessoa(CARLA, 'membro'), funcaoMaisFeita: 'vocal' }],
        musicas: 24,
        possoConvidar: true,
      } as Partial<DetalheDoMinisterio>),
    )
    expect(await screen.findByRole('button', { name: 'Carla Dias. Vocal' })).toBeOnTheScreen()
    expect(screen.getByText('Ministério')).toBeOnTheScreen()
    const usuario = userEvent.setup()
    await usuario.press(screen.getByRole('button', { name: /^Músicas/ }))
    expect(router.push).toHaveBeenCalledWith('/louvor')
    await usuario.press(screen.getByRole('button', { name: /^Convidar para Música/ }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/ministerios/[ministerioId]/convidar',
      params: { ministerioId: MUSICA },
    })
  })

  test('arquivado: diz que está arquivado e quem organiza pode reativar', async () => {
    const { servidor } = await abrir('organizador', detalhe({ arquivado: true }), {
      [`PATCH ${BASE}/ministerios/${MUSICA}`]: ok({ id: MUSICA, versao: 4 }),
    })
    expect(await screen.findByText('Ministério arquivado')).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Reativar o ministério' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', `${BASE}/ministerios/${MUSICA}`)[0]?.corpo).toEqual({
        versao: 3,
        arquivado: false,
      }),
    )
  })
})

describe('"Quem quer ajudar" para o líder do ministério', () => {
  test('o líder (membro da igreja) vê a lista que a API filtrou e traz a pessoa para o ministério', async () => {
    const { servidor } = await renderizarTela(<TelaQuemQuerAjudar />, {
      papel: 'membro',
      ministerios: [{ id: MUSICA, nome: 'Música', funcao: 'lider' }],
      rotas: {
        [`GET ${BASE}/interesses`]: ok({
          pessoas: [
            {
              vinculoId: 'v-dani',
              nome: 'Dani Rocha',
              areas: ['musica_tocar'],
              observacao: null,
              atualizadoEm: '2026-11-29T12:00:00.000Z',
              avatar: null,
              temFoto: false,
              fotoVersao: null,
              papel: 'membro',
              desde: null,
              whatsapp: null,
              areasNovas: ['musica_tocar'],
              acompanhamento: { estado: 'novo', porNome: null, porMim: false, em: null },
              ministerios: [{ id: MUSICA, nome: 'Música', jaParticipa: false }],
            },
          ],
          foraDaLista: 0,
        }),
        [`POST ${BASE}/ministerios/${MUSICA}/membros`]: ok({
          vinculoId: 'v-dani',
          funcao: 'membro',
          jaParticipava: false,
        }),
      },
    })
    const usuario = userEvent.setup()
    expect(await screen.findByText('1 pessoa quer ajudar')).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: /^Dani Rocha\. Novo/ }))
    await usuario.press(
      await screen.findByRole('button', { name: 'Trazer para o ministério Música' }),
    )
    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${BASE}/ministerios/${MUSICA}/membros`)).toHaveLength(
        1,
      ),
    )
  })

  test('membro que não lidera nada continua sem a lista', async () => {
    await renderizarTela(<TelaQuemQuerAjudar />, { papel: 'membro' })
    expect(await screen.findByText('Só a liderança vê esta lista.')).toBeOnTheScreen()
  })
})

describe('sino', () => {
  test('tocar no aviso de ministério abre a página do ministério', async () => {
    const CAIXA = '/api/v1/eu/notificacoes/caixa'
    const item: NotificacaoDaCaixa = {
      id: 'n-1',
      tipo: 'ministerios',
      titulo: 'Ministérios',
      texto: 'Você agora faz parte do ministério Música.',
      comunidade: { id: COMUNIDADE, nome: 'Jovens Centro' },
      destino: { tela: 'ministerio', comunidadeId: COMUNIDADE, ministerioId: MUSICA },
      assunto: null,
      eventoId: null,
      lida: false,
      lidaEm: null,
      criadoEm: new Date().toISOString(),
    }
    await renderizarTela(<TelaCaixaDeNotificacoes />, {
      rotas: {
        [`GET ${CAIXA}/nao-lidas`]: ok({ naoLidas: 1 }),
        [`GET ${CAIXA}`]: ok({ notificacoes: [item], proximoCursor: null }),
        [`POST ${CAIXA}/n-1/lida`]: ok({ ok: true }),
      },
    })
    await fireEvent.press(
      await screen.findByRole('button', { name: /^Nova\. Novidade\. Ministérios\./ }),
    )
    await waitFor(() =>
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/ministerios/[ministerioId]',
        params: { ministerioId: MUSICA },
      }),
    )
  })
})
