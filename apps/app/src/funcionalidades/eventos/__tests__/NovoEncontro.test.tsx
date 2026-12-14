/**
 * Versão C (D126, D130): o Novo encontro em três perguntas. "O que vai ser?" (igual ao último, um
 * modelo ou em branco), "Quando?" (pílulas de dia e hora, "Repetir toda semana") e "Quem serve?"
 * (a equipe do rascunho, tocar em quem não vai, "Chamar mais alguém"). Publicar avisa quem ficou e
 * termina em "Marcado".
 */
import { act, screen, userEvent } from '@testing-library/react-native'
import { MODELOS_EMBUTIDOS } from '@uj/dominio'
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router'

import { eventoDeTeste } from '@/testes/fixturas'
import { BASE, FUSO, PESSOAS, pedidosPara, renderizarTela } from '@/testes/telas'
import { HospedeiroDeToast } from '@/ui/Toast'

import { diasParaEscolher, horasParaEscolher, TelaNovoEncontro } from '../TelaNovoEncontro'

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

const ORIGEM = '77777777-7777-4777-8777-000000000000'
const NOVO = '77777777-7777-4777-8777-000000000001'
const [ANA, BRUNO, CARLA] = PESSOAS as [
  (typeof PESSOAS)[0],
  (typeof PESSOAS)[0],
  (typeof PESSOAS)[0],
]
/** Um sábado bem à frente: os testes não dependem do dia em que rodam. */
const SUGERIDA = '2027-03-06'

const OPCAO = {
  eventoId: ORIGEM,
  titulo: 'Sábado Jovem',
  inicio: '2027-02-27T19:00:00.000Z',
  fuso: FUSO,
  duracaoMin: 60,
  etapas: 7,
  convocados: 3,
  musicas: 0,
  ministerio: null,
  dataSugerida: SUGERIDA,
  horaSugerida: '16:00',
  inicioSugerido: '2027-03-06T19:00:00.000Z',
}

const LOCAL = {
  id: '55555555-5555-4555-8555-000000000001',
  nome: 'Salão da igreja',
  tipo: 'interno' as const,
  endereco: null,
  latitude: null,
  longitude: null,
  referencia: null,
}

const atribuicao = (n: number, p: (typeof PESSOAS)[0], funcao: string) => ({
  id: `atr-${n}`,
  etapaId: null,
  vinculoId: p.vinculoId,
  funcao,
  estado: 'pendente' as const,
  nome: p.nome,
})

function rotas(
  atribuicoes = [
    atribuicao(1, ANA, 'Vocal'),
    atribuicao(2, BRUNO, 'Violão'),
    atribuicao(3, CARLA, 'Recepção'),
  ],
) {
  return {
    [`GET ${BASE}/eventos/anteriores-para-copiar`]: () => ({
      status: 200,
      corpo: { opcoes: [OPCAO] },
    }),
    [`GET ${BASE}/modelos`]: () => ({
      status: 200,
      corpo: { embutidos: MODELOS_EMBUTIDOS, daComunidade: [] },
    }),
    [`GET ${BASE}/eventos/${ORIGEM}`]: () => ({
      status: 200,
      corpo: eventoDeTeste({ id: ORIGEM, local: LOCAL }),
    }),
    [`POST ${BASE}/eventos/${ORIGEM}/copiar`]: () => ({
      status: 200,
      corpo: {
        id: NOVO,
        versao: 1,
        status: 'rascunho',
        inicio: '2027-03-06T19:00:00.000Z',
        fuso: FUSO,
        resumo: {
          origem: { id: ORIGEM, titulo: 'Sábado Jovem', inicio: OPCAO.inicio },
          etapas: 7,
          duracaoTotalMin: 60,
          checklist: 0,
          tarefas: 0,
          materiais: 0,
          convocados: { pessoas: 3, itens: [] },
          naoCopiados: 0,
          indisponiveis: [],
          musicas: { copiadas: 0, naOrigem: 0 },
          avisariaAoPublicar: 3,
        },
      },
    }),
    [`POST ${BASE}/eventos`]: () => ({ status: 200, corpo: { id: NOVO, versao: 1 } }),
    [`GET ${BASE}/eventos/${NOVO}`]: () => ({
      status: 200,
      corpo: eventoDeTeste({
        id: NOVO,
        titulo: 'Sábado Jovem',
        status: 'rascunho',
        inicio: '2027-03-06T19:00:00.000Z',
        atribuicoes,
        local: LOCAL,
      }),
    }),
    [`DELETE ${BASE}/eventos/${NOVO}/atribuicoes/atr-2`]: () => ({
      status: 200,
      corpo: { ok: true },
    }),
    [`POST ${BASE}/eventos/${NOVO}/status`]: () => ({ status: 200, corpo: { ok: true } }),
    [`POST ${BASE}/series`]: () => ({ status: 200, corpo: { id: 'serie-1', ocorrencias: 8 } }),
    [`DELETE ${BASE}/eventos/${NOVO}`]: () => ({ status: 200, corpo: { ok: true } }),
  }
}

function montar(extras: object = {}, atribuicoes?: Parameters<typeof rotas>[0]) {
  return renderizarTela(
    <>
      <TelaNovoEncontro />
      <HospedeiroDeToast />
    </>,
    { papel: 'organizador', rotas: { ...rotas(atribuicoes), ...extras } },
  )
}

describe('Novo encontro em três perguntas (versão C)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(useLocalSearchParams).mockReturnValue({})
  })

  test('"O que vai ser?": igual ao último primeiro, depois Culto, Ensaio, Ação social e Em branco', async () => {
    await montar()
    const igual = await screen.findByRole('radio', { name: /^Igual ao último Sábado Jovem/ })
    expect(igual).toBeChecked()
    expect(screen.getByText('O mesmo roteiro e as mesmas 3 pessoas')).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: /^Culto/ })).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: /^Ensaio/ })).toBeOnTheScreen()
    expect(screen.getByText('Sem roteiro, só a banda')).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: /^Ação social/ })).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: /^Em branco/ })).toBeOnTheScreen()
    expect(screen.getByText('Passo 1 de 3')).toBeOnTheScreen()
  })

  test('igual ao último: o dia sugerido, a cópia, tocar em quem não vai e publicar avisando quem ficou', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar()
    await usuario.press(await screen.findByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('header', { name: 'Quando?' })).toBeOnTheScreen()
    // A cópia é a repetição: a chave de repetir é dos modelos.
    expect(screen.queryByText('Repetir toda semana')).toBeNull()
    await usuario.press(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('header', { name: 'Quem serve?' })).toBeOnTheScreen()
    const copia = pedidosPara(servidor, 'POST', `${BASE}/eventos/${ORIGEM}/copiar`)
    expect(copia).toHaveLength(1)
    expect(copia[0]!.corpo).toMatchObject({ data: SUGERIDA, hora: '16:00' })

    expect(await screen.findByText(/^As mesmas pessoas do último Sábado Jovem/)).toBeOnTheScreen()
    const bruno = await screen.findByRole('checkbox', { name: new RegExp(`^${BRUNO.nome}`) })
    expect(bruno).toBeChecked()
    await usuario.press(bruno)
    expect(screen.getByText('Não vai desta vez')).toBeOnTheScreen()

    await usuario.press(screen.getByRole('button', { name: 'Publicar e avisar 2 pessoas' }))
    expect(await screen.findByRole('header', { name: 'Marcado' })).toBeOnTheScreen()
    expect(
      pedidosPara(servidor, 'DELETE', `${BASE}/eventos/${NOVO}/atribuicoes/atr-2`),
    ).toHaveLength(1)
    expect(pedidosPara(servidor, 'POST', `${BASE}/eventos/${NOVO}/status`)[0]!.corpo).toEqual({
      status: 'publicado',
    })
    expect(pedidosPara(servidor, 'POST', `${BASE}/series`)).toHaveLength(0)
    expect(
      screen.getByText('2 pessoas foram avisadas. Quem aceitar aparece na escala.'),
    ).toBeOnTheScreen()

    await usuario.press(screen.getByRole('button', { name: 'Ver na Agenda' }))
    expect(router.replace).toHaveBeenCalledWith('/agenda')
  })

  test('ensaio que se repete: nasce do modelo no lugar de sempre, e as próximas semanas viram série', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar({}, [])
    await usuario.press(await screen.findByRole('radio', { name: /^Ensaio/ }))
    await usuario.press(screen.getByRole('button', { name: 'Continuar' }))

    await usuario.press(await screen.findByRole('switch', { name: /^Repetir toda semana/ }))
    await usuario.press(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByRole('header', { name: 'Quem serve?' })).toBeOnTheScreen()
    const criado = pedidosPara(servidor, 'POST', `${BASE}/eventos`)
    expect(criado).toHaveLength(1)
    expect(criado[0]!.corpo).toMatchObject({
      titulo: 'Ensaio',
      categoria: 'Ensaio',
      modelo: 'ensaio',
      localId: LOCAL.id,
      comInscricao: false,
    })
    expect(
      await screen.findByText(/^Ninguém chamado ainda\. Chame quem vai servir/),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Chamar mais alguém' })).toBeOnTheScreen()

    await usuario.press(screen.getByRole('button', { name: 'Publicar' }))
    expect(await screen.findByRole('header', { name: 'Marcado' })).toBeOnTheScreen()
    const serie = pedidosPara(servidor, 'POST', `${BASE}/series`)
    expect(serie).toHaveLength(1)
    expect(serie[0]!.corpo).toMatchObject({
      regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [6] },
      horaLocal: '16:00',
      inicioEm: '2027-03-13',
      modelo: 'ensaio',
      publicar: true,
    })
    expect(screen.getByText('As próximas semanas também estão na Agenda.')).toBeOnTheScreen()
  })

  test('"Chamar mais alguém" escolhe gente do app no próprio Novo: avisada só ao publicar', async () => {
    const usuario = userEvent.setup()
    await montar({}, [])
    await usuario.press(await screen.findByRole('radio', { name: /^Em branco/ }))
    await usuario.press(screen.getByRole('button', { name: 'Continuar' }))
    await usuario.press(await screen.findByRole('button', { name: 'Continuar' }))
    await usuario.press(await screen.findByRole('button', { name: 'Chamar mais alguém' }))
    expect(await screen.findByRole('radio', { name: 'Quem ajuda' })).toBeChecked()
    expect(
      screen.getAllByText('Rascunho: ninguém recebe a convocação até você publicar.').length,
    ).toBeGreaterThan(0)
  })

  test('ação social: aberta a quem quiser ajudar (com inscrição)', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montar({}, [])
    await usuario.press(await screen.findByRole('radio', { name: /^Ação social/ }))
    await usuario.press(screen.getByRole('button', { name: 'Continuar' }))
    await usuario.press(await screen.findByRole('button', { name: 'Continuar' }))
    await screen.findByRole('header', { name: 'Quem serve?' })
    expect(pedidosPara(servidor, 'POST', `${BASE}/eventos`)[0]!.corpo).toMatchObject({
      modelo: 'acao_social',
      comInscricao: true,
    })
  })

  test('o voltar do cabeçalho no passo 2 volta para "O que vai ser?" sem perder a escolha', async () => {
    const usuario = userEvent.setup()
    await montar()
    await usuario.press(await screen.findByRole('radio', { name: /^Culto/ }))
    await usuario.press(screen.getByRole('button', { name: 'Continuar' }))
    await screen.findByRole('header', { name: 'Quando?' })
    // O voltar (cabeçalho, gesto, navegador) passa pelo usePreventRemove: ligado nos passos 2 e 3.
    const chamadas = jest.mocked(usePreventRemove).mock.calls
    const [ligado, aoVoltar] = chamadas[chamadas.length - 1]!
    expect(ligado).toBe(true)
    await act(async () => aoVoltar!({ data: { action: { type: 'GO_BACK' } } } as never))
    expect(await screen.findByRole('radio', { name: /^Culto/ })).toBeChecked()
    expect(jest.mocked(usePreventRemove).mock.calls.at(-1)![0]).toBe(false)
  })

  test('com um modelo ou "Mais opções" chega o formulário inteiro', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ completo: '1' })
    await montar()
    expect(await screen.findByLabelText(/^Título/)).toBeOnTheScreen()
    expect(screen.queryByRole('header', { name: 'O que vai ser?' })).toBeNull()
  })
})

describe('as pílulas do "Quando?"', () => {
  test('o dia sugerido, o seguinte, os de outros encontros e a semana depois, sem passado', () => {
    expect(diasParaEscolher('2027-03-01', '2027-03-06', ['2027-03-07', '2027-03-03'])).toEqual([
      '2027-03-03',
      '2027-03-06',
      '2027-03-07',
      '2027-03-13',
    ])
    expect(diasParaEscolher('2027-03-10', '2027-03-06', [])).toEqual(['2027-03-13'])
  })

  test('a hora da cópia primeiro; sem encontros, as de sempre', () => {
    expect(horasParaEscolher('16:00', ['19:30', '16:00'])).toEqual(['16:00', '19:30'])
    expect(horasParaEscolher(null, [])).toEqual(['16:00', '19:30'])
  })
})
