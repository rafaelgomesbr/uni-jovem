/**
 * D69, D73 e D74: o "Escala" (uma lista só, com a banda como seção), a folha "Convocar" (o título
 * muda com o papel, cada pessoa aparece uma vez, a marcação não vaza entre papéis, a função cheia
 * explica), "Tirar" com texto na linha e Desfazer, e o resumo com "Lembrar os N". Tudo o que avisa
 * gente espera a contagem do Desfazer: a API só é chamada depois (ou antes, se a pessoa sair).
 */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'
import { AccessibilityInfo, Share } from 'react-native'

import type { Atribuicao } from '@/servicos/contratoDosEventos'
import { escolherNaLista, escolhidaEm, opcoesDe, seletorDe } from '@/testes/escolha'
import { ETAPAS, EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import { BASE, PESSOAS, pedidosPara, renderizarTela } from '@/testes/telas'
import { HospedeiroDeToast } from '@/ui/Toast'
import {
  aoMudarEstadoDoApp,
  confirmarAgora,
  desfazerAgora,
  reiniciarDesfazer,
} from '@/ui/ToastComDesfazer'

import { reiniciarRespostas } from '../../escalas/respostasOtimistas'
import { reiniciarConvocadosEmEspera } from '../convocadosOtimistas'
import { ondeJaEsta, pessoasDistintas, quantasPessoas, rotuloDaFuncao } from '../Convocacao'
import { EscalaDoEncontro } from '../TelasDoEncontro'
import { contarRespostas, juntarNomes } from '../respostas'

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

const CAMINHO = `${BASE}/eventos/${EVENTO_ID}`
const [ANA, BRUNO, CARLA] = PESSOAS as [
  (typeof PESSOAS)[0],
  (typeof PESSOAS)[0],
  (typeof PESSOAS)[0],
]

function convocacao(
  n: number,
  pessoa: (typeof PESSOAS)[0],
  funcao: string,
  estado: Atribuicao['estado'],
  etapaId: string | null = ETAPAS[1],
): Atribuicao {
  return {
    id: `atr-${n}`,
    etapaId,
    vinculoId: pessoa.vinculoId,
    funcao,
    estado,
    nome: pessoa.nome,
  }
}

const SUGESTOES = {
  funcao: 'Bateria',
  data: '2026-11-28',
  sugeridas: [
    {
      vinculoId: CARLA.vinculoId,
      nome: CARLA.nome,
      vezes: 3,
      ultimaVez: '2026-11-14',
      disponivelNoDia: null,
    },
    { vinculoId: ANA.vinculoId, nome: ANA.nome, vezes: 0, ultimaVez: null, disponivelNoDia: true },
  ],
  indisponiveis: [{ vinculoId: BRUNO.vinculoId, nome: BRUNO.nome }],
  jaConvocadas: [],
}

const ROTA_DO_LOTE = {
  [`POST ${CAMINHO}/atribuicoes/lote`]: () => ({
    status: 200,
    corpo: { criadas: [], jaConvocadas: [] },
  }),
}

function montar(
  atribuicoes: Atribuicao[],
  rotas: object = {},
  papel: 'organizador' | 'membro' = 'organizador',
  evento: Parameters<typeof eventoDeTeste>[0] = {},
) {
  return renderizarTela(
    <>
      <EscalaDoEncontro eventoId={EVENTO_ID} />
      <HospedeiroDeToast />
    </>,
    {
      papel,
      rotas: {
        [`GET ${CAMINHO}`]: () => ({
          status: 200,
          corpo: eventoDeTeste({ atribuicoes, ...evento }),
        }),
        [`GET ${CAMINHO}/repertorio`]: () => ({ status: 200, corpo: { itens: [] } }),
        [`GET ${BASE}/meu-repertorio`]: () => ({ status: 200, corpo: { encontros: [] } }),
        [`GET ${CAMINHO}/sugestoes-de-convocacao`]: () => ({ status: 200, corpo: SUGESTOES }),
        ...rotas,
      },
    },
  )
}

/** A função da banda é um campo de escolha (o seletor do sistema), não mais nove pílulas. */
async function escolherNaBanda(funcao: string) {
  await waitFor(() => seletorDe('Na banda'))
  await escolherNaLista('Na banda', funcao)
}

/** Digita na busca da folha (sem nada digitado, só as sugeridas e as do ministério aparecem). */
async function buscar(usuario: ReturnType<typeof userEvent.setup>, texto: string) {
  const campo = await screen.findByLabelText('Buscar pelo nome')
  await usuario.clear(campo)
  await usuario.type(campo, texto)
}

/** O botão de lembrar diz quem (D119): "Lembrar Bruno Lima e Carla Dias de responder". */
const LEMBRAR_OS_DOIS = { name: /^Lembrar Bruno Lima e Carla Dias/ }

/** Tirar alguém da escala (D119): tocar na pessoa abre o que dá para fazer com ela. */
async function tirar(usuario: ReturnType<typeof userEvent.setup>, nome: string, opcao: string) {
  await usuario.press(await screen.findByRole('button', { name: new RegExp(`^${nome}\\.`) }))
  await usuario.press(await screen.findByRole('button', { name: new RegExp(`^${opcao}`) }))
}

function limpar() {
  jest.clearAllMocks()
  reiniciarDesfazer()
  reiniciarRespostas()
  reiniciarConvocadosEmEspera()
}

describe('as contas do Quem vai (puras)', () => {
  test('"9 de 11 responderam": quem tem duas partes conta uma vez; quem recusou já respondeu', () => {
    const r = contarRespostas([
      { vinculoId: 'a', estado: 'confirmada', nome: 'Ana' },
      { vinculoId: 'a', estado: 'pendente', nome: 'Ana' },
      { vinculoId: 'b', estado: 'recusada', nome: 'Bruno' },
      { vinculoId: 'c', estado: 'confirmada', nome: 'Carla' },
    ])
    expect(r).toMatchObject({
      convocados: 3,
      pendentes: 1,
      responderam: 2,
      nomesPendentes: ['Ana'],
    })
    expect(
      pessoasDistintas([
        { vinculoId: 'a', estado: 'confirmada' },
        { vinculoId: 'a', estado: 'pendente' },
        { vinculoId: 'b', estado: 'recusada' },
      ]),
    ).toBe(1)
  })

  test('nomes e plural', () => {
    expect(juntarNomes(['Bruno'])).toBe('Bruno')
    expect(juntarNomes(['Bruno', 'Camila'])).toBe('Bruno e Camila')
    expect(juntarNomes(['Bruno', 'Camila', 'Davi'])).toBe('Bruno, Camila e Davi')
    expect(quantasPessoas(1)).toBe('1 pessoa')
    expect(quantasPessoas(2)).toBe('2 pessoas')
  })

  test('onde a pessoa já está: o bloco e a função, em palavras (D73)', () => {
    const etapas = [{ id: ETAPAS[1], titulo: 'Louvor' }]
    expect(rotuloDaFuncao('integrante')).toBe('quem ajuda')
    expect(rotuloDaFuncao('responsável')).toBe('quem conduz')
    expect(rotuloDaFuncao('Violão')).toBe('violão')
    expect(ondeJaEsta({ etapaId: null, funcao: 'integrante' }, etapas)).toBe(
      'Encontro inteiro (quem ajuda)',
    )
    expect(ondeJaEsta({ etapaId: ETAPAS[1], funcao: 'Violão' }, etapas)).toBe('Louvor (violão)')
  })
})

describe('resumo do Quem vai e "Lembrar os N"', () => {
  beforeEach(limpar)
  afterEach(async () => {
    await act(async () => desfazerAgora())
    reiniciarDesfazer()
  })

  const DOIS_PENDENTES = [
    convocacao(1, ANA, 'Violão', 'confirmada'),
    convocacao(2, BRUNO, 'Vocal', 'pendente'),
    convocacao(3, CARLA, 'Teclado', 'pendente'),
  ]

  test('"0 de 3 confirmaram" e quem falta, na tela da Escala', async () => {
    await montar([...DOIS_PENDENTES, convocacao(4, ANA, 'Bateria', 'pendente')])
    // Ana aceitou o violão mas ainda não respondeu a bateria: não respondeu a tudo, conta uma vez.
    expect(await screen.findByText('0 de 3 confirmaram')).toBeOnTheScreen()
    expect(screen.getByText('Faltam responder: Bruno, Carla e Ana.')).toBeOnTheScreen()
    expect(
      screen.getByLabelText('Ana Souza. Violão (aceitou), Bateria (aguardando). Aguardando'),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('radio')).toBeNull()
  })

  test('"Lembrar os 2": vira "Enviando em 5 s" com Desfazer e só então chama a API', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar(DOIS_PENDENTES, {
      [`POST ${CAMINHO}/lembrar-pendentes`]: () => ({
        status: 200,
        corpo: { pendentes: 2, lembradas: 2, jaLembradas: 0 },
      }),
    })
    await usuario.press(await screen.findByRole('button', LEMBRAR_OS_DOIS))
    expect(
      await screen.findByText('Lembrando 2 pessoas que ainda não responderam.'),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Lembrando quem falta' })).toBeDisabled()
    expect(screen.getByText('5 s')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', `${CAMINHO}/lembrar-pendentes`)).toHaveLength(0)
    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${CAMINHO}/lembrar-pendentes`)).toHaveLength(1),
    )
    // Depois: o botão é o texto "Lembrete enviado" e a linha diz quantas pessoas e a hora.
    expect((await screen.findAllByText('Lembrete enviado')).length).toBeGreaterThan(0)
    expect(screen.getByText(/^Você lembrou 2 pessoas, hoje às \d\d:\d\d\.$/)).toBeOnTheScreen()
  })

  test('Desfazer cancela o lembrete: o botão volta e nada é enviado', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar(DOIS_PENDENTES)
    await usuario.press(await screen.findByRole('button', LEMBRAR_OS_DOIS))
    await usuario.press(await screen.findByRole('button', { name: 'Desfazer' }))
    expect(await screen.findByRole('button', LEMBRAR_OS_DOIS)).toBeEnabled()
    expect(pedidosPara(servidor, 'POST', `${CAMINHO}/lembrar-pendentes`)).toHaveLength(0)
  })

  test('quem já foi lembrado nas últimas 24 h: a resposta diz que ninguém foi lembrado agora', async () => {
    const usuario = userEvent.setup()
    await montar(DOIS_PENDENTES, {
      [`POST ${CAMINHO}/lembrar-pendentes`]: () => ({
        status: 200,
        corpo: { pendentes: 2, lembradas: 0, jaLembradas: 2 },
      }),
    })
    await usuario.press(await screen.findByRole('button', LEMBRAR_OS_DOIS))
    await act(async () => confirmarAgora())
    expect(
      await screen.findByText(/^Ninguém para lembrar agora: quem falta já foi lembrado/),
    ).toBeOnTheScreen()
  })

  test('o servidor recusa: o botão volta, a faixa diz que ninguém foi lembrado e o motivo, sem repetir', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar(DOIS_PENDENTES, {
      [`POST ${CAMINHO}/lembrar-pendentes`]: () => ({
        status: 409,
        corpo: { erro: 'encontro_fora_do_ar', mensagem: 'O encontro não está no ar.' },
      }),
    })
    await usuario.press(await screen.findByRole('button', LEMBRAR_OS_DOIS))
    await act(async () => confirmarAgora())
    expect(
      await screen.findByText(
        'Não deu para lembrar agora. Ninguém foi lembrado. O encontro não está no ar.',
      ),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Entendi' })).toBeOnTheScreen()
    expect(await screen.findByRole('button', LEMBRAR_OS_DOIS)).toBeEnabled()
    expect(pedidosPara(servidor, 'POST', `${CAMINHO}/lembrar-pendentes`)).toHaveLength(1)
  })

  test('em rascunho não há lembrete (ninguém recebeu a convocação)', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({})
    await renderizarTela(<EscalaDoEncontro eventoId={EVENTO_ID} />, {
      rotas: {
        [`GET ${CAMINHO}`]: () => ({
          status: 200,
          corpo: eventoDeTeste({ status: 'rascunho', atribuicoes: DOIS_PENDENTES }),
        }),
        [`GET ${CAMINHO}/repertorio`]: () => ({ status: 200, corpo: { itens: [] } }),
      },
    })
    expect(await screen.findByText('1 de 3 confirmou')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Lembrar/ })).toBeNull()
    expect(
      screen.getByText('Rascunho: ninguém recebe a convocação até você publicar.'),
    ).toBeOnTheScreen()
  })

  test('com ninguém para lembrar e função sem ninguém: "Convocar para Bateria" na função', async () => {
    const usuario = userEvent.setup()
    await montar([
      convocacao(1, ANA, 'Violão', 'confirmada'),
      convocacao(2, BRUNO, 'Bateria', 'recusada'),
    ])
    expect(await screen.findByText('Ninguém ainda')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Lembrar/ })).toBeNull()
    await usuario.press(screen.getByRole('button', { name: 'Convocar para Bateria' }))
    expect(await screen.findByText('Convocar para Bateria')).toBeOnTheScreen()
  })

  test('para o membro, só quem convoca vê o botão de lembrar', async () => {
    await montar(DOIS_PENDENTES, {}, 'membro')
    await screen.findByText('1 de 3 confirmou')
    expect(screen.queryByRole('button', { name: /^Lembrar/ })).toBeNull()
  })
})

describe('Escala: uma lista, a mesma pessoa com vários papéis, "Tirar" na linha', () => {
  beforeEach(limpar)
  afterEach(async () => {
    await act(async () => desfazerAgora())
    reiniciarDesfazer()
  })

  const DUAS_NA_BANDA = [
    convocacao(1, ANA, 'Violão', 'confirmada'),
    convocacao(2, ANA, 'Vocal', 'confirmada'),
    convocacao(3, BRUNO, 'Bateria', 'pendente'),
    convocacao(4, CARLA, 'responsável', 'confirmada', null),
  ]

  test('uma lista só; a pessoa com dois papéis aparece UMA vez', async () => {
    await montar(DUAS_NA_BANDA)
    await screen.findByRole('button', { name: /^Ana Souza\./ })
    // Ana: uma linha só, com os dois papéis.
    expect(screen.getAllByText('Ana Souza')).toHaveLength(1)
    expect(screen.getByText('Violão, Vocal')).toBeOnTheScreen()
    // Bruno na bateria (aguardando); Carla conduz o encontro inteiro, na equipe.
    expect(screen.getByLabelText('Bruno Lima. Bateria. Aguardando')).toBeOnTheScreen()
    expect(screen.getByText('Quem conduz')).toBeOnTheScreen()
  })

  test('cada linha tem o botão "Tirar", com texto, e tirar um papel só não pede diálogo: some e dá Desfazer', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar(DUAS_NA_BANDA, {
      [`DELETE ${CAMINHO}/atribuicoes/atr-3`]: () => ({ status: 200, corpo: { ok: true } }),
    })
    await tirar(usuario, 'Bruno Lima', 'Tirar da escala')
    expect(await screen.findByText('Bruno saiu da convocação: Bateria.')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeOnTheScreen()
    // Some da lista na hora; o servidor só é chamado ao fim da contagem.
    expect(screen.queryByRole('button', { name: /^Bruno Lima\./ })).toBeNull()
    expect(pedidosPara(servidor, 'DELETE', `${CAMINHO}/atribuicoes/atr-3`)).toHaveLength(0)
    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'DELETE', `${CAMINHO}/atribuicoes/atr-3`)).toHaveLength(1),
    )
  })

  test('Desfazer devolve a pessoa à lista e nada é enviado', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar(DUAS_NA_BANDA)
    await tirar(usuario, 'Bruno Lima', 'Tirar da escala')
    await usuario.press(await screen.findByRole('button', { name: 'Desfazer' }))
    expect(await screen.findByRole('button', { name: /^Bruno Lima\./ })).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'DELETE', `${CAMINHO}/atribuicoes/atr-3`)).toHaveLength(0)
  })

  test('quem tem dois papéis: "Tirar" pergunta de qual (ou de tudo) e tira só o escolhido', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar(DUAS_NA_BANDA, {
      [`DELETE ${CAMINHO}/atribuicoes/atr-2`]: () => ({ status: 200, corpo: { ok: true } }),
    })
    await usuario.press(await screen.findByRole('button', { name: /^Ana Souza\./ }))
    expect(screen.getByRole('button', { name: /^Tirar de Violão/ })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /^Tirar de tudo \(2 papéis\)/ })).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: /^Tirar de Vocal/ }))
    expect(await screen.findByText('Ana saiu da convocação: Vocal.')).toBeOnTheScreen()
    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'DELETE', `${CAMINHO}/atribuicoes/atr-2`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'DELETE', `${CAMINHO}/atribuicoes/atr-1`)).toHaveLength(0)
  })

  test('versão C: a equipe em grupos com a contagem, e "Chamar mais alguém" no fim', async () => {
    await montar([
      convocacao(1, ANA, 'Vocal', 'pendente'),
      convocacao(2, BRUNO, 'Violão', 'confirmada'),
      convocacao(3, CARLA, 'Teclado', 'confirmada'),
    ])
    expect(await screen.findByText('Falta responder')).toBeOnTheScreen()
    expect(screen.getByText('Confirmaram')).toBeOnTheScreen()
    expect(screen.queryByText('Não podem ir')).toBeNull()
    expect(screen.getAllByText('2')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Chamar mais alguém' })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Convocar pessoas' })).toBeNull()
  })

  test('vazio: "Ninguém na escala ainda." com a ação "Convocar pessoas"', async () => {
    await montar([])
    expect(await screen.findByText('Ninguém na escala ainda.')).toBeOnTheScreen()
    expect(screen.getByText(/^Convoque quem vai ter uma função neste encontro\./)).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Convocar pessoas' })).toBeOnTheScreen()
  })
})

describe('"Chamar para servir" da tela da pessoa (D135)', () => {
  beforeEach(limpar)
  afterEach(async () => {
    await act(async () => desfazerAgora())
    reiniciarDesfazer()
  })

  test('a folha abre sozinha, com a pessoa já marcada', async () => {
    await renderizarTela(
      <EscalaDoEncontro
        eventoId={EVENTO_ID}
        convocarInicial={{ funcao: null, bloco: null, pessoa: ANA.vinculoId }}
      />,
      {
        papel: 'organizador',
        rotas: {
          [`GET ${CAMINHO}`]: () => ({ status: 200, corpo: eventoDeTeste({ atribuicoes: [] }) }),
          [`GET ${CAMINHO}/repertorio`]: () => ({ status: 200, corpo: { itens: [] } }),
          [`GET ${BASE}/meu-repertorio`]: () => ({ status: 200, corpo: { encontros: [] } }),
          [`GET ${CAMINHO}/sugestoes-de-convocacao`]: () => ({ status: 200, corpo: SUGESTOES }),
        },
      },
    )
    expect(
      await screen.findByRole('checkbox', { name: /^Ana Souza/ }, { timeout: 10_000 }),
    ).toBeChecked()
    expect(screen.getByRole('button', { name: /^Convocar 1 pessoa/ })).toBeEnabled()
  })
})

describe('a folha "Convocar" em lote', () => {
  beforeEach(limpar)
  afterEach(async () => {
    await act(async () => desfazerAgora())
    reiniciarDesfazer()
  })

  /** Louvor com Bruno (violão) já convocado: as outras funções estão sem ninguém. */
  const NO_LOUVOR = [convocacao(1, BRUNO, 'Violão', 'confirmada')]

  async function abrirParaBateria(rotas: object = {}, evento = {}) {
    const usuario = userEvent.setup()
    const montagem = await montar(NO_LOUVOR, { ...ROTA_DO_LOTE, ...rotas }, 'organizador', evento)
    // D119: a Escala só lista as funções de quem já foi convocado; as outras vêm pela folha.
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    await escolherNaBanda('Bateria')
    await screen.findByText('Convocar para Bateria')
    // Espera a lista de pessoas chegar: sob carga (suíte inteira) ela passa de 1 s e o primeiro
    // `findByRole` de uma pessoa desistia antes, dando falha intermitente.
    await screen.findByTestId('dica-da-busca', {}, { timeout: 10_000 })
    return { usuario, ...montagem }
  }

  test('o papel vem do toque; sem busca, só as "Sugeridas" (com o motivo) e a frase que leva à busca', async () => {
    await abrirParaBateria()
    expect(escolhidaEm('Na banda')).toBe('Bateria')
    expect(await screen.findByText('Sugeridas')).toBeOnTheScreen()
    expect(screen.getByText('serviu em bateria 3 vezes')).toBeOnTheScreen()
    expect(screen.getByText('disponível neste dia')).toBeOnTheScreen()
    // Sem nada digitado, "Outras pessoas" não aparece: no lugar, o caminho e quantas faltam.
    await waitFor(() =>
      expect(screen.getByTestId('dica-da-busca')).toHaveTextContent(
        'Para chamar outra pessoa, digite o nome acima. Há mais 1 pessoa na comunidade.',
      ),
    )
    expect(screen.queryByText(/^Outras pessoas/)).toBeNull()
    expect(screen.queryByText(/^Todas as pessoas/)).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /^Bruno Lima/ })).toBeNull()
    expect(screen.getAllByRole('checkbox', { name: /^Carla Dias/ })).toHaveLength(1)
    expect(screen.getAllByRole('checkbox', { name: /^Ana Souza/ })).toHaveLength(1)
  })

  test('a função da banda é um campo só, com as nove funções da lista padrão', async () => {
    await abrirParaBateria()
    expect(opcoesDe('Na banda')).toEqual([
      'Vocal',
      'Violão',
      'Guitarra',
      'Teclado',
      'Baixo',
      'Bateria',
      'Projeção',
      'Som',
      'Outro',
    ])
    // Nada de pílulas da banda: os rádios que sobram são os da equipe e as abas da tela.
    expect(screen.queryByRole('radio', { name: 'Violão' })).toBeNull()
  })

  test('o título muda com o papel escolhido: "Convocar para Violão"', async () => {
    const { usuario } = await abrirParaBateria()
    await escolherNaBanda('Violão')
    expect(await screen.findByText('Convocar para Violão')).toBeOnTheScreen()
    expect(screen.queryByText('Convocar para Bateria')).toBeNull()
    await usuario.press(screen.getByRole('radio', { name: 'Quem ajuda' }))
    expect(await screen.findByText('Convocar para ajudar')).toBeOnTheScreen()
  })

  test('a marcação não vaza entre papéis: trocar de função limpa quem estava marcado', async () => {
    const { usuario } = await abrirParaBateria()
    await usuario.press(await screen.findByRole('checkbox', { name: /^Carla Dias/ }))
    expect(
      await screen.findByRole('button', { name: 'Convocar 1 pessoa para o Louvor' }),
    ).toBeOnTheScreen()
    await escolherNaBanda('Violão')
    expect(await screen.findByRole('button', { name: 'Marque quem convocar' })).toBeDisabled()
    // A lista recarrega ao trocar de função: sob carga, a linha demora a voltar.
    expect(await screen.findByRole('checkbox', { name: /^Carla Dias/ })).not.toBeChecked()
  })

  test('função que já tem gente explica em vez de esconder o caminho: "Violão: já tem Bruno."', async () => {
    const { usuario } = await abrirParaBateria()
    await escolherNaBanda('Violão')
    expect(await screen.findByTestId('ja-tem-na-funcao')).toHaveTextContent('Violão: já tem Bruno.')
    // O resto da lista continua à vista: dá para convocar mais gente para o violão.
    expect(await screen.findByRole('checkbox', { name: /^Carla Dias/ })).toBeOnTheScreen()
    expect(screen.queryByText(/^Já convocado/)).toBeNull()
    await buscar(usuario, 'bru')
    const bruno = await screen.findByLabelText(/^Bruno Lima\. Já está como Violão/)
    expect(bruno).toBeDisabled()
  })

  test('quem já está em OUTRA função do mesmo bloco continua marcável, e diz onde já está (D73)', async () => {
    const usuario = userEvent.setup()
    await montar(NO_LOUVOR, {
      [`GET ${CAMINHO}/sugestoes-de-convocacao`]: () => ({
        status: 200,
        corpo: { ...SUGESTOES, sugeridas: [], indisponiveis: [] },
      }),
    })
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    await escolherNaBanda('Bateria')
    await buscar(usuario, 'bruno')
    // Bruno já toca violão no Louvor: para a bateria ele pode ser convocado também.
    const bruno = await screen.findByLabelText(/^Bruno Lima\. Já está em: Louvor \(violão\)/)
    expect(bruno).not.toBeDisabled()
  })

  test('quem avisou que não pode neste dia fica travado, com o motivo escrito', async () => {
    const usuario = userEvent.setup()
    await montar(NO_LOUVOR, {
      [`GET ${CAMINHO}/sugestoes-de-convocacao`]: () => ({
        status: 200,
        corpo: {
          ...SUGESTOES,
          sugeridas: [],
          indisponiveis: [{ vinculoId: CARLA.vinculoId, nome: CARLA.nome }],
        },
      }),
    })
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    await escolherNaBanda('Bateria')
    // Sem sugeridas e sem busca, nenhuma lista: a frase diz para digitar e quantas pessoas há.
    await waitFor(() =>
      expect(screen.getByTestId('dica-da-busca')).toHaveTextContent(
        'Para chamar alguém, digite o nome acima. Há 3 pessoas na comunidade.',
      ),
    )
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    await buscar(usuario, 'carla')
    const carla = await screen.findByLabelText(/^Carla Dias\. Avisou que não pode neste dia/)
    expect(carla).toBeDisabled()
    // Sem sugeridas, a seção "Sugeridas" nem aparece.
    expect(screen.queryByText('Sugeridas')).toBeNull()
  })

  test('sem ninguém marcado o botão diz "Marque quem convocar" e fica desabilitado', async () => {
    await abrirParaBateria()
    expect(await screen.findByRole('button', { name: 'Marque quem convocar' })).toBeDisabled()
  })

  test('marcar várias: o botão diz o que acontece e a quem; a folha fecha, a lista mostra "A enviar" e só depois a API é chamada', async () => {
    const { usuario, servidor } = await abrirParaBateria()
    await usuario.press(await screen.findByRole('checkbox', { name: /^Carla Dias/ }))
    await usuario.press(screen.getByRole('checkbox', { name: /^Ana Souza/ }))
    // O texto diz o que acontece e a quem, com o número de segundos que a faixa vai contar. Ana é
    // quem está convocando: quem organiza e se marca entra já confirmado (D86).
    expect(
      await screen.findByText(
        'Você entra já confirmado. Elas serão avisadas depois da contagem. Você tem 5 segundos para desfazer.',
      ),
    ).toBeOnTheScreen()
    await usuario.press(
      await screen.findByRole('button', { name: 'Convocar 2 pessoas para o Louvor' }),
    )

    // A folha fechou e a faixa diz o que está acontecendo, com Desfazer.
    expect(await screen.findByText('Convocando 2 pessoas para Bateria.')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeOnTheScreen()
    // As duas já estão na lista, mas marcadas "A enviar": o servidor ainda não sabe e ninguém foi avisado.
    expect(await screen.findAllByText('A enviar')).toHaveLength(2)
    expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)).toHaveLength(0)

    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)[0]?.corpo).toEqual({
        funcao: 'Bateria',
        etapaId: ETAPAS[1],
        vinculoIds: [CARLA.vinculoId, ANA.vinculoId],
      }),
    )
    // E a mensagem final diz o que houve, com quem e para quê (Ana, que convocou, já está confirmada).
    expect(
      await screen.findByText(
        'Pronto. Você já está confirmado em Bateria. Carla foi convocada para Bateria e recebeu o aviso.',
      ),
    ).toBeOnTheScreen()
  })

  test('em rascunho a folha avisa que ninguém recebe antes de publicar, e a mensagem final também', async () => {
    const { usuario, servidor } = await abrirParaBateria({}, { status: 'rascunho' })
    expect(
      screen.getAllByText('Rascunho: ninguém recebe a convocação até você publicar.').length,
    ).toBeGreaterThan(0)
    await usuario.press(await screen.findByRole('checkbox', { name: /^Carla Dias/ }))
    await usuario.press(
      await screen.findByRole('button', { name: 'Convocar 1 pessoa para o Louvor' }),
    )
    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)).toHaveLength(1),
    )
    expect(
      await screen.findByText(
        'Salvo. Ninguém foi avisado ainda: Carla recebe a convocação quando você publicar.',
      ),
    ).toBeOnTheScreen()
  })

  test('Desfazer tira as pessoas da lista e nada é enviado', async () => {
    const { usuario, servidor } = await abrirParaBateria()
    await usuario.press(await screen.findByRole('checkbox', { name: /^Carla Dias/ }))
    await usuario.press(
      await screen.findByRole('button', { name: 'Convocar 1 pessoa para o Louvor' }),
    )
    expect(await screen.findByText('Convocando 1 pessoa para Bateria.')).toBeOnTheScreen()
    expect(await screen.findAllByText('A enviar')).toHaveLength(1)
    await usuario.press(screen.getByRole('button', { name: 'Desfazer' }))
    await waitFor(() => expect(screen.queryByText('A enviar')).toBeNull())
    expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)).toHaveLength(0)
  })

  test('o app vai para segundo plano antes da contagem: a convocação sai na hora (a ação não se perde)', async () => {
    const { usuario, servidor } = await abrirParaBateria()
    await usuario.press(await screen.findByRole('checkbox', { name: /^Carla Dias/ }))
    await usuario.press(
      await screen.findByRole('button', { name: 'Convocar 1 pessoa para o Louvor' }),
    )
    expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)).toHaveLength(0)
    // O app vai para segundo plano: a vigia do Desfazer envia.
    await act(async () => aoMudarEstadoDoApp('background'))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)).toHaveLength(1),
    )
  })

  test('a busca pelo nome filtra as listas, acha qualquer pessoa (sem acento) e anuncia quantas', async () => {
    const anuncio = jest.spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    const { usuario } = await abrirParaBateria()
    await screen.findByText('Sugeridas')
    await buscar(usuario, 'carl')
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: /^Ana Souza/ })).toBeNull())
    expect(screen.getByRole('checkbox', { name: /^Carla Dias/ })).toBeOnTheScreen()
    await waitFor(() =>
      expect(anuncio).toHaveBeenCalledWith('1 pessoa encontrada', expect.anything()),
    )
    // Quem não é sugerida também se acha: Bruno (travado, porque avisou que não pode).
    await buscar(usuario, 'BRÚNO')
    expect(await screen.findByLabelText(/^Bruno Lima\. Avisou que não pode/)).toBeOnTheScreen()
    expect(screen.getByText('Com esse nome (1)')).toBeOnTheScreen()
    await buscar(usuario, 'zzz')
    expect(await screen.findByText('Ninguém com esse nome.')).toBeOnTheScreen()
    anuncio.mockRestore()
  })

  test('quem foi marcado numa busca continua à vista em "Escolhidas" depois de apagar a busca', async () => {
    const usuario = userEvent.setup()
    await montar(NO_LOUVOR, {
      [`GET ${CAMINHO}/sugestoes-de-convocacao`]: () => ({
        status: 200,
        corpo: { ...SUGESTOES, indisponiveis: [] },
      }),
    })
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    await escolherNaBanda('Bateria')
    await buscar(usuario, 'bruno')
    await usuario.press(await screen.findByRole('checkbox', { name: /^Bruno Lima/ }))
    await usuario.press(screen.getByRole('button', { name: 'Limpar a busca' }))
    expect(await screen.findByText('Escolhidas')).toBeOnTheScreen()
    expect(screen.getByRole('checkbox', { name: /^Bruno Lima/ })).toBeChecked()
    // Todo mundo está à vista (duas sugeridas e uma escolhida): nenhuma frase de "há mais".
    expect(screen.queryByTestId('dica-da-busca')).toBeNull()
    // E dá para desmarcar ali mesmo, sem buscar de novo.
    await usuario.press(screen.getByRole('checkbox', { name: /^Bruno Lima/ }))
    expect(await screen.findByRole('button', { name: 'Marque quem convocar' })).toBeDisabled()
  })

  test('o servidor recusa: ninguém foi avisado, a pessoa sai da lista e a faixa diz o motivo, sem repetir', async () => {
    const usuario = userEvent.setup()
    let tentativas = 0
    const { servidor } = await montar(NO_LOUVOR, {
      [`POST ${CAMINHO}/atribuicoes/lote`]: () => {
        tentativas++
        return tentativas === 1
          ? { status: 409, corpo: { erro: 'encontro_fora_do_ar', mensagem: 'Fora do ar.' } }
          : { status: 200, corpo: { criadas: [], jaConvocadas: [] } }
      },
    })
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    await escolherNaBanda('Bateria')
    await usuario.press(await screen.findByRole('checkbox', { name: /^Carla Dias/ }))
    await usuario.press(
      await screen.findByRole('button', { name: 'Convocar 1 pessoa para o Louvor' }),
    )
    await act(async () => confirmarAgora())
    expect(
      await screen.findByText(
        'Não deu para convocar para Bateria. Ninguém foi avisado. Fora do ar.',
      ),
    ).toBeOnTheScreen()
    expect(screen.queryByText('A enviar')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
    expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)).toHaveLength(1)
    expect(tentativas).toBe(1)
  })

  test('o toque geral abre em "Quem ajuda" e mostra a equipe e a banda; "Outra função" pede o nome', async () => {
    const usuario = userEvent.setup()
    await montar(NO_LOUVOR)
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    expect(await screen.findByRole('radio', { name: 'Quem ajuda' })).toBeChecked()
    expect(screen.getByRole('radio', { name: 'Quem conduz' })).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: 'Outra função' })).toBeOnTheScreen()
    // Não há mais "Onde": o app descobre pelo papel (a banda vai para o Louvor).
    expect(screen.queryByRole('radio', { name: 'Encontro inteiro' })).toBeNull()
    expect(escolhidaEm('Na banda')).toBe('Escolha...')
    await usuario.press(screen.getByRole('radio', { name: 'Outra função' }))
    expect(screen.getByLabelText(/^Nome da função/)).toBeOnTheScreen()
  })

  test('"Chamar mais alguém" abre em "Quem ajuda"; a banda fica por escolher', async () => {
    const usuario = userEvent.setup()
    await montar(NO_LOUVOR)
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    expect(await screen.findByText('Convocar para ajudar')).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: 'Quem ajuda' })).toBeChecked()
    expect(screen.getByRole('button', { name: 'Marque quem convocar' })).toBeDisabled()
    expect(escolhidaEm('Na banda')).toBe('Escolha...')
  })
})

describe('convocar quem já serve o encontro: o bloqueio é só da mesma combinação (D73)', () => {
  beforeEach(limpar)
  afterEach(async () => {
    await act(async () => desfazerAgora())
    reiniciarDesfazer()
  })

  /** Ana (quem convoca) já serve o encontro inteiro, como "quem ajuda". */
  const ANA_NO_ENCONTRO: Atribuicao = {
    id: 'atr-ana',
    etapaId: null,
    vinculoId: ANA.vinculoId,
    funcao: 'integrante',
    estado: 'confirmada',
    nome: ANA.nome,
  }

  /** Sem sugeridas: cada pessoa aparece uma vez só. */
  const ROTAS = {
    ...ROTA_DO_LOTE,
    [`GET ${CAMINHO}/sugestoes-de-convocacao`]: () => ({
      status: 200,
      corpo: { ...SUGESTOES, sugeridas: [], indisponiveis: [] },
    }),
  }

  test('no encontro inteiro como "quem ajuda": ela aparece travada, com o motivo', async () => {
    const usuario = userEvent.setup()
    await montar([ANA_NO_ENCONTRO], ROTAS)
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    await buscar(usuario, 'ana')
    const ana = await screen.findByLabelText(/^Ana Souza\. Já está como Quem ajuda/)
    expect(ana).toBeDisabled()
  })

  test('para o Louvor, violão: ela aparece marcável ("Já está em: Encontro inteiro") e o lote sai certo', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar([ANA_NO_ENCONTRO], ROTAS)
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    // O papel da banda está à vista, sem "Onde": o app leva a convocação para o Louvor sozinho.
    await escolherNaBanda('Violão')
    expect(await screen.findByText('Convocar para Violão')).toBeOnTheScreen()

    await buscar(usuario, 'ana')
    const ana = await screen.findByLabelText(
      /^Ana Souza\. Já está em: Encontro inteiro \(quem ajuda\)/,
    )
    expect(ana).not.toBeDisabled()
    await usuario.press(ana)
    await usuario.press(
      await screen.findByRole('button', { name: 'Convocar 1 pessoa para o Louvor' }),
    )
    // A lista já mostra a líder na banda, "A enviar", na espera do Desfazer. É ela mesma quem
    // convoca: entra já confirmada (D86).
    expect(await screen.findByText('Confirmando você em Violão.')).toBeOnTheScreen()
    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)[0]?.corpo).toEqual({
        funcao: 'Violão',
        etapaId: ETAPAS[1],
        vinculoIds: [ANA.vinculoId],
      }),
    )
    // A pergunta das sugestões leva o bloco: estar no encontro inteiro não conta como "já" no Louvor.
    expect(
      servidor.pedidos.some(
        (p) => p.url.includes('sugestoes-de-convocacao') && p.url.includes(`etapaId=${ETAPAS[1]}`),
      ),
    ).toBe(true)
  })

  test('a mesma pessoa pode ter duas funções na banda: violão e vocal', async () => {
    const usuario = userEvent.setup()
    const violao: Atribuicao = {
      id: 'atr-violao',
      etapaId: ETAPAS[1],
      vinculoId: ANA.vinculoId,
      funcao: 'Violão',
      estado: 'confirmada',
      nome: ANA.nome,
    }
    const { servidor } = await montar([ANA_NO_ENCONTRO, violao], ROTAS)
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    await escolherNaBanda('Vocal')
    await buscar(usuario, 'ana')
    const ana = await screen.findByLabelText(/^Ana Souza\. Já está em: /)
    expect(ana).not.toBeDisabled()
    await usuario.press(ana)
    await usuario.press(
      await screen.findByRole('button', { name: 'Convocar 1 pessoa para o Louvor' }),
    )
    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)[0]?.corpo).toEqual({
        funcao: 'Vocal',
        etapaId: ETAPAS[1],
        vinculoIds: [ANA.vinculoId],
      }),
    )
  })

  test('encontro sem etapa de Louvor: a banda vai para o encontro inteiro (etapaId nulo)', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar([ANA_NO_ENCONTRO], ROTAS, 'organizador', {
      etapas: eventoDeTeste().etapas.filter((e) => e.titulo !== 'Louvor'),
    })
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    await escolherNaBanda('Bateria')
    await buscar(usuario, 'carla')
    await usuario.press(await screen.findByRole('checkbox', { name: /^Carla Dias/ }))
    await usuario.press(
      await screen.findByRole('button', { name: 'Convocar 1 pessoa para o Louvor' }),
    )
    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)[0]?.corpo).toEqual({
        funcao: 'Bateria',
        etapaId: null,
        vinculoIds: [CARLA.vinculoId],
      }),
    )
  })

  test('o servidor também diz quem já está na função: "Já está nesta função" trava', async () => {
    const usuario = userEvent.setup()
    await montar([ANA_NO_ENCONTRO], {
      [`GET ${CAMINHO}/sugestoes-de-convocacao`]: () => ({
        status: 200,
        corpo: { ...SUGESTOES, sugeridas: [], indisponiveis: [], jaConvocadas: [CARLA.vinculoId] },
      }),
    })
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    await buscar(usuario, 'carla')
    const carla = await screen.findByLabelText(/^Carla Dias\. Já está nesta função/)
    expect(carla).toBeDisabled()
  })
})

describe('"Convidar quem ainda não tem o app" (ADR 0012)', () => {
  beforeEach(limpar)

  const LINK = 'https://unijovem.exemplo/convite#t=' + 'x'.repeat(43)
  const ROTA_DO_CONVITE = `POST ${CAMINHO}/convites-de-convocacao`

  test('cria o link da função escolhida e abre o cartão de compartilhar com a mensagem pronta', async () => {
    const compartilhar = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined })
    const usuario = userEvent.setup()
    const { servidor } = await montar([], {
      [ROTA_DO_CONVITE]: () => ({
        status: 200,
        corpo: { id: 'conv-1', link: LINK, expiraEm: '2026-12-05T22:00:00.000Z' },
      }),
    })
    await usuario.press(await screen.findByRole('button', { name: 'Convocar pessoas' }))
    await escolherNaBanda('Violão')
    await usuario.press(
      await screen.findByRole('button', { name: 'Convidar quem ainda não tem o app' }),
    )
    expect(await screen.findByText('Convite criado')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', `${CAMINHO}/convites-de-convocacao`)[0]!.corpo).toEqual({
      funcao: 'Violão',
    })
    // O "Compartilhar" do cartão do convite (o do topo é o do encontro).
    await usuario.press(screen.getAllByRole('button', { name: 'Compartilhar' }).at(-1)!)
    await waitFor(() => expect(compartilhar).toHaveBeenCalled())
    const mensagem = compartilhar.mock.calls[0]![0].message as string
    expect(mensagem).toMatch(
      /^Ana Souza convocou você para Sábado com a juventude \(sábado, \d{1,2}\/\d{1,2}, 16h\) como Violão\. Toque no link para baixar o app e responder:\n/,
    )
    expect(mensagem.endsWith(LINK)).toBe(true)
    // Quem pode usar, em palavras de quem recebe (revisão de 01/12/2026).
    expect(
      screen.getByText(
        'Vale para uma pessoa. Ela toca no link, diz se vai e, se aceitar, cria a conta e fica confirmada.',
      ),
    ).toBeOnTheScreen()
    compartilhar.mockRestore()
  })

  test('"Cancelar este link": quem criou cancela ali mesmo e o botão de criar volta', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar([], {
      [ROTA_DO_CONVITE]: () => ({
        status: 200,
        corpo: { id: 'conv-1', link: LINK, expiraEm: '2026-12-05T22:00:00.000Z' },
      }),
      [`DELETE ${CAMINHO}/convites-de-convocacao/conv-1`]: () => ({
        status: 200,
        corpo: { ok: true },
      }),
    })
    await usuario.press(await screen.findByRole('button', { name: 'Convocar pessoas' }))
    await escolherNaBanda('Violão')
    await usuario.press(
      await screen.findByRole('button', { name: 'Convidar quem ainda não tem o app' }),
    )
    // Um botão só para cancelar, visível junto do link.
    const cancelar = await screen.findByRole('button', { name: 'Cancelar este link' })
    expect(screen.getAllByRole('button', { name: /Cancelar este link/ })).toHaveLength(1)
    await usuario.press(cancelar)
    await waitFor(() =>
      expect(
        pedidosPara(servidor, 'DELETE', `${CAMINHO}/convites-de-convocacao/conv-1`),
      ).toHaveLength(1),
    )
    expect(
      await screen.findByRole('button', { name: 'Convidar quem ainda não tem o app' }),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Convite criado')).toBeNull()
  })

  test('cancelar falhou: o link continua e o erro diz o que houve', async () => {
    const usuario = userEvent.setup()
    await montar([], {
      [ROTA_DO_CONVITE]: () => ({
        status: 200,
        corpo: { id: 'conv-1', link: LINK, expiraEm: '2026-12-05T22:00:00.000Z' },
      }),
      [`DELETE ${CAMINHO}/convites-de-convocacao/conv-1`]: () => ({
        status: 403,
        corpo: { erro: 'sem_permissao', mensagem: 'Você não tem permissão para isso.' },
      }),
    })
    await usuario.press(await screen.findByRole('button', { name: 'Convocar pessoas' }))
    await escolherNaBanda('Violão')
    await usuario.press(
      await screen.findByRole('button', { name: 'Convidar quem ainda não tem o app' }),
    )
    await usuario.press(await screen.findByRole('button', { name: 'Cancelar este link' }))
    expect(await screen.findByText('Não deu para cancelar o link')).toBeOnTheScreen()
    expect(screen.getByText('Convite criado')).toBeOnTheScreen()
  })

  test('erro da API em linguagem humana; no rascunho o botão nem aparece', async () => {
    const usuario = userEvent.setup()
    await montar([], {
      [ROTA_DO_CONVITE]: () => ({
        status: 409,
        corpo: {
          erro: 'encontro_indisponivel',
          mensagem:
            'Este encontro já aconteceu. Crie o convite para um encontro que ainda vai acontecer.',
        },
      }),
    })
    await usuario.press(await screen.findByRole('button', { name: 'Convocar pessoas' }))
    await usuario.press(
      await screen.findByRole('button', { name: 'Convidar quem ainda não tem o app' }),
    )
    expect(await screen.findByText('Não deu para criar o convite')).toBeOnTheScreen()
    expect(screen.getByText(/Este encontro já aconteceu/)).toBeOnTheScreen()
  })

  test('encontro em rascunho: sem o botão (a pessoa não teria o que responder)', async () => {
    const usuario = userEvent.setup()
    await montar([], {}, 'organizador', { status: 'rascunho' })
    await usuario.press(await screen.findByRole('button', { name: 'Convocar pessoas' }))
    await screen.findByRole('radio', { name: 'Quem ajuda' })
    expect(screen.queryByRole('button', { name: 'Convidar quem ainda não tem o app' })).toBeNull()
  })
})

describe('comunidade de 100 pessoas: a folha não despeja todo mundo (pedido do dono, 01/12/2026)', () => {
  beforeEach(limpar)
  afterEach(async () => {
    await act(async () => desfazerAgora())
    reiniciarDesfazer()
  })

  /** Ana (quem convoca) e mais 99: "Pessoa 002" a "Pessoa 100". */
  const CEM = [
    ANA,
    ...Array.from({ length: 99 }, (_, i) => {
      const n = String(i + 2).padStart(3, '0')
      return {
        vinculoId: `33333333-3333-4333-8333-000000000${n}`,
        contaId: `conta-${n}`,
        nome: `Pessoa ${n}`,
      }
    }),
  ]
  const pessoa = (n: number) => CEM[n - 1]!
  const MUSICA = '44444444-4444-4444-8444-000000000001'
  /** 20 no ministério Música (050 a 069) e 10 sugeridas de fora dele (002 a 011). */
  const ROTAS_DOS_CEM = {
    ...ROTA_DO_LOTE,
    [`GET ${BASE}/membros`]: () => ({
      status: 200,
      corpo: {
        membros: CEM.map((p) => ({
          ...p,
          papel: p.contaId === 'conta-eu' ? 'organizador' : 'membro',
          estado: 'ativo',
          designacoes: [],
          email: null,
          whatsapp: null,
          criador: false,
          desde: '2026-01-01T00:00:00.000Z',
        })),
      },
    }),
    [`GET ${CAMINHO}/sugestoes-de-convocacao`]: () => ({
      status: 200,
      corpo: {
        ...SUGESTOES,
        indisponiveis: [],
        sugeridas: Array.from({ length: 10 }, (_, i) => ({
          vinculoId: pessoa(i + 2).vinculoId,
          nome: pessoa(i + 2).nome,
          vezes: 10 - i,
          ultimaVez: '2026-11-14',
          disponivelNoDia: null,
        })),
        ministerio: { id: MUSICA, nome: 'Música' },
        doMinisterio: Array.from({ length: 20 }, (_, i) => pessoa(i + 50).vinculoId),
      },
    }),
  }

  async function abrir() {
    const usuario = userEvent.setup()
    const montagem = await montar([], ROTAS_DOS_CEM)
    await usuario.press(await screen.findByRole('button', { name: 'Convocar pessoas' }))
    await screen.findByText('Sugeridas (8 de 10)')
    return { usuario, ...montagem }
  }

  test('sem busca: 8 do ministério e 8 sugeridas, não as 100, e quantas faltam', async () => {
    await abrir()
    expect(screen.getByText('Do ministério Música (8 de 20)')).toBeOnTheScreen()
    expect(screen.getAllByRole('checkbox')).toHaveLength(16)
    expect(screen.queryByText(/^Outras pessoas/)).toBeNull()
    expect(screen.getByTestId('dica-da-busca')).toHaveTextContent(
      'Para chamar outra pessoa, digite o nome acima. Há mais 84 pessoas na comunidade.',
    )
    // Quem está fora das duas listas não está na tela.
    expect(screen.queryByRole('checkbox', { name: /^Pessoa 100/ })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /^Ana Souza/ })).toBeNull()
  })

  test('busca larga: no máximo 30 linhas e o pedido de mais letras', async () => {
    const { usuario } = await abrir()
    await buscar(usuario, 'pessoa')
    expect(
      await screen.findByText('Mostrando 30 de 99 pessoas. Digite mais letras para ver as outras.'),
    ).toBeOnTheScreen()
    expect(screen.getAllByRole('checkbox')).toHaveLength(30)
    expect(screen.queryByTestId('dica-da-busca')).toBeNull()
  })

  test('busca estreita acha quem não é sugerida; a marcada fica em "Escolhidas" sem a busca', async () => {
    const { usuario } = await abrir()
    await buscar(usuario, 'pessoa 09')
    expect(await screen.findByText('Com esse nome (10)')).toBeOnTheScreen()
    expect(screen.getAllByRole('checkbox')).toHaveLength(10)
    await usuario.press(screen.getByRole('checkbox', { name: /^Pessoa 095/ }))
    await usuario.press(screen.getByRole('button', { name: 'Limpar a busca' }))
    expect(await screen.findByText('Escolhidas')).toBeOnTheScreen()
    expect(screen.getByRole('checkbox', { name: /^Pessoa 095/ })).toBeChecked()
    expect(screen.getAllByRole('checkbox')).toHaveLength(17)
    expect(screen.getByTestId('dica-da-busca')).toHaveTextContent(
      /Há mais 83 pessoas na comunidade\.$/,
    )
    expect(
      await screen.findByRole('button', { name: 'Convocar 1 pessoa para o encontro' }),
    ).toBeOnTheScreen()
  })
})
