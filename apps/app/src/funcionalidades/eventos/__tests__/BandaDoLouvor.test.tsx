import { screen, userEvent, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import type { Atribuicao } from '@/servicos/contratoDosEventos'
import { escolherNaLista, escolhidaEm, opcoesDe, seletorDe } from '@/testes/escolha'
import { ETAPAS, EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import { BASE, COMUNIDADE, PESSOAS, renderizarTela } from '@/testes/telas'
import { desfazerAgora } from '@/ui/ToastComDesfazer'

import { DetalheDoEvento } from '../DetalheDoEvento'
import { EscalaDoEncontro } from '../TelasDoEncontro'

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
jest.mock('@/ui/Toast', () => ({
  ...jest.requireActual('@/ui/Toast'),
  mostrarToast: jest.fn(),
}))

const CAMINHO = `${BASE}/eventos/${EVENTO_ID}`

function pessoa(n: number, funcao: string, estado: Atribuicao['estado'], nome: string): Atribuicao {
  return {
    id: `atr-${n}`,
    etapaId: ETAPAS[1],
    vinculoId: PESSOAS[n % PESSOAS.length]!.vinculoId,
    funcao,
    estado,
    nome,
  }
}

function montar(
  papel: 'organizador' | 'membro',
  atribuicoes: Atribuicao[],
  rotas: object = {},
  evento = eventoDeTeste(),
  tela: 'escala' | 'encontro' = 'escala',
) {
  const conteudo =
    tela === 'escala' ? (
      <EscalaDoEncontro eventoId={EVENTO_ID} />
    ) : (
      <DetalheDoEvento comunidadeId={COMUNIDADE} eventoId={EVENTO_ID} />
    )
  return renderizarTela(conteudo, {
    papel,
    rotas: {
      [`GET ${CAMINHO}`]: () => ({ status: 200, corpo: { ...evento, atribuicoes } }),
      [`GET ${CAMINHO}/repertorio`]: () => ({ status: 200, corpo: { itens: [] } }),
      [`GET ${BASE}/meu-repertorio`]: () => ({ status: 200, corpo: { encontros: [] } }),
      ...rotas,
    },
  })
}

describe('banda do encontro na Escala (D61, D74, D119)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    desfazerAgora()
  })

  test('a Escala diz quem confirmou, a função de cada um e a que ficou sem ninguém', async () => {
    await montar('organizador', [
      pessoa(1, 'Vocal', 'confirmada', 'Bruno Lima'),
      pessoa(2, 'violao', 'confirmada', 'Carla Dias'),
      pessoa(3, 'Bateria', 'recusada', 'Ana Souza'),
    ])
    // D119: a banda é a própria Escala. O texto original ("violao") vira a função da lista
    // padrão ("Violão"); quem recusou deixa a função sem ninguém, com o seu "Convocar".
    expect(await screen.findByText('2 de 3 confirmaram')).toBeOnTheScreen()
    expect(screen.getByLabelText('Carla Dias. Violão. Confirmou')).toBeOnTheScreen()
    expect(screen.getByLabelText('Ana Souza. Bateria. Não pode ir')).toBeOnTheScreen()
    expect(screen.getByText('Ninguém ainda')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Convocar para Bateria' })).toBeOnTheScreen()
  })

  test('banda completa: nenhuma função sem ninguém', async () => {
    await montar('organizador', [
      pessoa(1, 'Vocal', 'confirmada', 'Bruno Lima'),
      pessoa(2, 'Bateria', 'confirmada', 'Carla Dias'),
    ])
    expect(await screen.findByText('2 de 2 confirmaram')).toBeOnTheScreen()
    expect(screen.queryByText('Ninguém ainda')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Convocar para / })).toBeNull()
  })

  test('quem ainda não respondeu tem a palavra no nome', async () => {
    await montar('organizador', [pessoa(1, 'Vocal', 'pendente', 'Bruno Lima')])
    expect(await screen.findByLabelText(/^Bruno Lima. Vocal. Aguardando/)).toBeOnTheScreen()
  })

  test('folha de convocar no Louvor: a função vem da lista da banda, num campo só, e é preciso escolher uma', async () => {
    await montar('organizador', [])
    const usuario = userEvent.setup()
    // Sem ninguém convocado, o vazio convida; a folha mostra a função da banda num campo de
    // escolha (as nove pílulas quebravam em três linhas), sem "Onde".
    await usuario.press(screen.getByRole('button', { name: 'Convocar pessoas' }))
    expect(screen.queryByRole('radio', { name: 'Louvor' })).toBeNull()
    await waitFor(() => seletorDe('Na banda'))
    expect(escolhidaEm('Na banda')).toBe('Escolha...')
    expect(opcoesDe('Na banda')).toEqual([
      'Escolha...',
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
    expect(screen.queryByRole('radio', { name: 'Violão' })).toBeNull()
    await escolherNaLista('Na banda', 'Outro')
    expect(await screen.findByLabelText(/^Nome da função/)).toBeOnTheScreen()
    expect(escolhidaEm('Na banda')).toBe('Outro')
  })
})

describe('repertório no encontro (D61, D119, D126)', () => {
  beforeEach(() => jest.clearAllMocks())

  const ITENS = [
    {
      id: 'i1',
      ordem: 0,
      musicaId: 'm1',
      etapaId: ETAPAS[1],
      tomDoDia: 'A',
      nota: null,
      versao: 1,
      titulo: 'Grande é o Senhor',
      artista: null,
      tomOriginal: 'G',
      andamentoBpm: null,
      duracaoSeg: 240,
      arquivada: false,
      temCifra: true,
    },
    {
      id: 'i2',
      ordem: 1,
      musicaId: 'm2',
      etapaId: ETAPAS[1],
      tomDoDia: null,
      nota: null,
      versao: 1,
      titulo: 'Aleluia',
      artista: null,
      tomOriginal: 'D',
      andamentoBpm: null,
      duracaoSeg: 300,
      arquivada: false,
      temCifra: false,
    },
  ]

  test('organizador: a linha "Repertório" do preparo conta as músicas e leva a elas', async () => {
    await montar(
      'organizador',
      [],
      { [`GET ${CAMINHO}/repertorio`]: () => ({ status: 200, corpo: { itens: ITENS } }) },
      eventoDeTeste(),
      'encontro',
    )
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: /^Repertório\. 2 músicas/ }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/evento/[eventoId]/repertorio',
      params: { eventoId: EVENTO_ID },
    })
  })

  test('organizador sem músicas ainda: o preparo diz que falta escolher', async () => {
    await montar('organizador', [], {}, eventoDeTeste(), 'encontro')
    expect(
      await screen.findByRole('button', {
        name: 'Repertório. Nenhuma música ainda. Falta escolher',
      }),
    ).toBeOnTheScreen()
  })

  test('membro: a linha "Repertório" em "Quando e onde" leva às músicas', async () => {
    await montar(
      'membro',
      [],
      { [`GET ${CAMINHO}/repertorio`]: () => ({ status: 200, corpo: { itens: ITENS } }) },
      eventoDeTeste(),
      'encontro',
    )
    expect(await screen.findByRole('button', { name: /^Repertório\. 2 músicas/ })).toBeOnTheScreen()
  })
})
