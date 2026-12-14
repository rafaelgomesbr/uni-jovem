/**
 * Os ministérios nos encontros (ADR 0010, D92, revisão de 29/11/2026): a repetição com ministério
 * (item 1), a cópia de um ministério arquivado (A4), o filtro da Agenda (A6, B6), o próximo
 * encontro no mesmo ministério (M1), a lista de inscritos do líder (M8), trocar o ministério de um
 * encontro com gente convocada (M10) e os modelos de roteiro do líder (B9).
 *
 * Contratos novos da API, simulados aqui: `POST /series` aceita `ministerioId`; `GET /series/:id`
 * devolve `ministerio_id`; `PATCH /series/:id` aceita `mudancas.ministerioId`; a cópia de um
 * encontro de ministério arquivado responde `ministerioArquivado: { nome }`; a Agenda aceita
 * `?ministerio=geral`. A matriz dá ao líder `modelo.ler`, `inscricao.ler_lista` e `presenca.*` no
 * encontro do ministério dele.
 */
import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { MODELOS_EMBUTIDOS } from '@uj/dominio'
import { Dimensions } from 'react-native'

import type { ResumoDoEvento } from '@/servicos/contratoDosEventos'
import { escolherNaLista, seletorDe } from '@/testes/escolha'
import { DIA_DO_INICIO, EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import {
  BASE,
  COMUNIDADE,
  FUSO,
  pedidosPara,
  renderizarTela,
  type MinisteriosDaPessoa,
} from '@/testes/telas'
import { HospedeiroDeToast } from '@/ui/Toast'
import { desfazerAgora, reiniciarDesfazer } from '@/ui/ToastComDesfazer'
import { confirmar } from '@/utilidades/confirmar'
import {
  formatarDataPorExtenso,
  hojeNoFuso,
  inicioDaSemana,
  instanteDeDataEHora,
  somarDias,
} from '@/utilidades/datas'

import { TelaAgenda } from '../../agenda/TelaAgenda'
import { reiniciarRespostas } from '../../escalas/respostasOtimistas'
import { reiniciarConvocadosEmEspera } from '../../eventos/convocadosOtimistas'
import { DetalheDoEvento } from '../../eventos/DetalheDoEvento'
import { noMinisterio } from '../../eventos/noMinisterio'
import { TelaEditarEvento } from '../../eventos/TelaEditarEvento'
import { TelaIgualAoUltimo } from '../../eventos/TelaIgualAoUltimo'
import { TelaNovoEncontro } from '../../eventos/TelaNovoEncontro'
import { TelaNovoEvento } from '../../eventos/TelaNovoEvento'
import { TelaSerie } from '../../eventos/TelaSerie'
import { TelaInscricoes } from '../../inscricoes/TelaInscricoes'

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
const SERIE = '66666666-6666-4666-8666-000000000001'
const ok = (corpo: unknown) => () => ({ status: 200, corpo })

const LISTA = {
  ministerios: [
    {
      id: MUSICA,
      nome: 'Música',
      descricao: null,
      areas: [],
      arquivado: false,
      versao: 1,
      pessoas: 3,
      lideres: [],
      minhaFuncao: 'membro',
    },
    {
      id: RECEPCAO,
      nome: 'Recepção',
      descricao: null,
      areas: [],
      arquivado: false,
      versao: 1,
      pessoas: 2,
      lideres: [],
      minhaFuncao: null,
    },
  ],
  euLidero: [],
  euParticipo: [MUSICA],
}

const LIDER_DA_MUSICA: MinisteriosDaPessoa = [{ id: MUSICA, nome: 'Música', funcao: 'lider' }]

function usarFonte(fontScale: number) {
  const janela = { width: 390, height: 844, scale: 3, fontScale }
  Dimensions.set({ window: janela, screen: janela })
}

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarDesfazer()
  reiniciarRespostas()
  reiniciarConvocadosEmEspera()
  jest.mocked(useLocalSearchParams).mockReturnValue({})
  jest.mocked(confirmar).mockResolvedValue(true)
  usarFonte(1)
})
afterEach(async () => {
  await act(async () => desfazerAgora())
  reiniciarDesfazer()
})

// ------------------------------------------------------------------ 1. repetição com ministério

async function marcarDia(data: string) {
  const usuario = userEvent.setup()
  const nome = formatarDataPorExtenso(data)
  for (let i = 0; i < 18; i++) {
    const celula = screen.queryByRole('checkbox', { name: nome })
    if (celula) {
      await usuario.press(celula)
      return
    }
    await usuario.press(screen.getByRole('button', { name: 'Próximo mês' }))
  }
  throw new Error(`O dia ${data} não apareceu no calendário.`)
}

async function escolherHora() {
  const [ano, mes, dia] = DIA_DO_INICIO.split('-').map(Number) as [number, number, number]
  const usuario = userEvent.setup()
  await usuario.press(screen.getByRole('button', { name: /^Hora:/ }))
  const seletor = screen.getAllByTestId('seletor-de-data').at(-1)!
  await fireEvent(seletor, 'valueChange', {}, new Date(ano, mes - 1, dia, 16, 0))
  await usuario.press(screen.getByRole('button', { name: /^Hora:/ }))
}

const ROTAS_DO_NOVO = {
  [`GET ${BASE}/modelos`]: ok({ embutidos: [], daComunidade: [] }),
  [`GET ${BASE}/locais`]: ok({ locais: [] }),
  [`GET ${BASE}/ministerios`]: ok(LISTA),
  [`POST ${BASE}/series`]: ok({ id: SERIE, ocorrencias: 26 }),
}

function serie(ministerio_id: string | null) {
  return {
    id: SERIE,
    regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [6] },
    hora_local: '16:00:00',
    fuso: FUSO,
    duracao_min: 60,
    inicio_em: DIA_DO_INICIO,
    fim_em: null,
    titulo: 'Ensaio',
    descricao: null,
    categoria: 'Ensaio',
    local_id: null,
    versao: 2,
    estado: 'ativa',
    encerrada_em: null,
    ministerio_id,
    ocorrencias: [],
  }
}

describe('1. repetição com ministério', () => {
  test('o líder repete o encontro do ministério dele: o `POST /series` leva o ministério', async () => {
    const { servidor } = await renderizarTela(<TelaNovoEvento />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: ROTAS_DO_NOVO,
    })
    const usuario = userEvent.setup()
    await fireEvent.changeText(await screen.findByLabelText('Título'), 'Ensaio')
    await marcarDia(DIA_DO_INICIO)
    await escolherHora()
    await usuario.press(screen.getByRole('button', { name: 'Mais opções' }))
    await usuario.press(await screen.findByRole('radio', { name: 'Toda semana' }))
    expect(screen.queryByText('Repetição fica no Geral')).toBeNull()
    await usuario.press(screen.getByRole('button', { name: 'Salvar rascunho' }))
    await waitFor(() => expect(pedidosPara(servidor, 'POST', `${BASE}/series`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'POST', `${BASE}/series`)[0]?.corpo).toMatchObject({
      ministerioId: MUSICA,
      regra: { frequencia: 'semanal' },
      publicar: false,
    })
  })

  test('"Toda a repetição" com outro ministério: pergunta antes (há convocados) e manda `mudancas.ministerioId`', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ eventoId: EVENTO_ID })
    const CAMINHO_DA_SERIE = `${BASE}/series/${SERIE}`
    const { servidor } = await renderizarTela(<TelaEditarEvento />, {
      papel: 'organizador',
      rotas: {
        ...ROTAS_DO_NOVO,
        [`GET ${BASE}/eventos/${EVENTO_ID}`]: ok(
          eventoDeTeste({
            serieId: SERIE,
            ministerio: { id: MUSICA, nome: 'Música', arquivado: false },
          }),
        ),
        [`GET ${CAMINHO_DA_SERIE}`]: ok(serie(MUSICA)),
        [`PATCH ${CAMINHO_DA_SERIE}`]: ok({ afetadas: 3, recriadas: 0 }),
      },
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('radio', { name: 'Toda a repetição' }))
    // O "De qual ministério?" aparece também para a repetição inteira.
    await waitFor(() => seletorDe('De qual ministério?'))
    await escolherNaLista('De qual ministério?', 'Recepção')
    await usuario.press(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: 'Trocar o ministério da repetição?',
        mensagem: expect.stringContaining(
          'Os líderes de Música deixam de cuidar destes encontros e os de Recepção passam a cuidar.',
        ),
      }),
    )
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', CAMINHO_DA_SERIE)).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', CAMINHO_DA_SERIE)[0]?.corpo).toMatchObject({
      versao: 2,
      escopo: 'serie',
      mudancas: { ministerioId: RECEPCAO },
    })
  })

  test('a repetição do ministério que a pessoa lidera abre; a de outro ministério, não', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ serieId: SERIE })
    const { unmount } = await renderizarTela(<TelaSerie />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: { [`GET ${BASE}/series/${SERIE}`]: ok(serie(MUSICA)) },
    })
    expect((await screen.findAllByRole('button', { name: 'Editar regra' })).length).toBeGreaterThan(
      0,
    )
    expect(screen.queryByText(/Só quem cuida desta repetição/)).toBeNull()
    await unmount()

    await renderizarTela(<TelaSerie />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: { [`GET ${BASE}/series/${SERIE}`]: ok(serie(RECEPCAO)) },
    })
    expect(await screen.findByText('Só quem cuida desta repetição pode ver')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Editar regra' })).toBeNull()
  })
})

// ------------------------------------------------------------------ A4 e M1: a cópia

const NOVO = '77777777-7777-4777-8777-000000000001'
const DO_GERAL = '77777777-7777-4777-8777-000000000010'
const DA_RECEPCAO = '77777777-7777-4777-8777-000000000011'

function opcao(eventoId: string, ministerio: { id: string; nome: string } | null) {
  return {
    eventoId,
    titulo: ministerio ? `Encontro da ${ministerio.nome}` : 'Sábado Jovem',
    inicio: '2026-11-21T19:00:00.000Z',
    fuso: FUSO,
    duracaoMin: 60,
    etapas: 3,
    convocados: 0,
    musicas: 0,
    ministerio,
  }
}

function copia(origem: string, parcial: object = {}) {
  return {
    id: NOVO,
    versao: 1,
    status: 'rascunho',
    inicio: '2026-11-28T19:00:00.000Z',
    fuso: FUSO,
    resumo: {
      origem: { id: origem, titulo: 'Sábado Jovem', inicio: '2026-11-21T19:00:00.000Z' },
      etapas: 3,
      duracaoTotalMin: 60,
      checklist: 0,
      tarefas: 0,
      materiais: 0,
      convocados: { pessoas: 0, itens: [] },
      naoCopiados: 0,
      indisponiveis: [],
      musicas: { copiadas: 0, naOrigem: 0 },
      avisariaAoPublicar: 0,
    },
    ...parcial,
  }
}

function rotasDaCopia(extras: object = {}) {
  return {
    [`GET ${BASE}/eventos/anteriores-para-copiar`]: ok({
      opcoes: [opcao(DO_GERAL, null), opcao(DA_RECEPCAO, { id: RECEPCAO, nome: 'Recepção' })],
    }),
    [`POST ${BASE}/eventos/${DO_GERAL}/copiar`]: ok(copia(DO_GERAL)),
    [`POST ${BASE}/eventos/${DA_RECEPCAO}/copiar`]: ok(copia(DA_RECEPCAO)),
    [`GET ${BASE}/eventos/${NOVO}`]: ok(
      eventoDeTeste({ id: NOVO, status: 'rascunho', atribuicoes: [], ministerio: null }),
    ),
    [`DELETE ${BASE}/eventos/${NOVO}`]: ok({ ok: true }),
    [`GET ${BASE}/ministerios`]: ok(LISTA),
    ...extras,
  }
}

describe('A4: cópia de um encontro de ministério arquivado', () => {
  test('a conferência avisa que a cópia ficou no Geral e dá o nome do ministério', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ origem: DO_GERAL })
    await renderizarTela(<TelaIgualAoUltimo />, {
      papel: 'organizador',
      rotas: rotasDaCopia({
        [`POST ${BASE}/eventos/${DO_GERAL}/copiar`]: ok(
          copia(DO_GERAL, { ministerioArquivado: { nome: 'Louvor antigo' } }),
        ),
      }),
    })
    expect(await screen.findByText('A cópia ficou no Geral')).toBeOnTheScreen()
    expect(
      screen.getByText(/O ministério Louvor antigo foi arquivado\. A cópia ficou no Geral/),
    ).toBeOnTheScreen()
  })

  test('sem ministério arquivado, nenhum aviso', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ origem: DO_GERAL })
    await renderizarTela(<TelaIgualAoUltimo />, { papel: 'organizador', rotas: rotasDaCopia() })
    expect(await screen.findByText(/^Roteiro: /)).toBeOnTheScreen()
    expect(screen.queryByText('A cópia ficou no Geral')).toBeNull()
  })
})

describe('M1: o próximo encontro no mesmo ministério', () => {
  test('a rota do novo encontro leva o ministério; sem ele, a rota pura de sempre', () => {
    expect(noMinisterio('/evento/novo', MUSICA)).toEqual({
      pathname: '/evento/novo',
      params: { ministerio: MUSICA },
    })
    expect(noMinisterio('/evento/novo', null)).toBe('/evento/novo')
  })

  test('"Copiar o último encontro" vindo da página do ministério não perde o `?ministerio=`', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ ministerio: RECEPCAO })
    await renderizarTela(<TelaNovoEvento />, {
      papel: 'organizador',
      rotas: { ...ROTAS_DO_NOVO, ...rotasDaCopia() },
    })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Copiar o último encontro' }))
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/evento/igual-ao-ultimo',
      params: { ministerio: RECEPCAO },
    })
  })

  test('a cópia pedida por um ministério parte do último encontro dele', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ ministerio: RECEPCAO })
    const { servidor } = await renderizarTela(<TelaIgualAoUltimo />, {
      papel: 'organizador',
      rotas: rotasDaCopia(),
    })
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${BASE}/eventos/${DA_RECEPCAO}/copiar`)).toHaveLength(
        1,
      ),
    )
    expect(pedidosPara(servidor, 'POST', `${BASE}/eventos/${DO_GERAL}/copiar`)).toHaveLength(0)
  })

  test('"Marcar o próximo encontro" de um encontro do ministério abre o novo já nele', async () => {
    const ontem = new Date(Date.now() - 86_400_000).toISOString()
    await abrirEncontro(
      eventoDeTeste({
        inicio: ontem,
        ministerio: { id: MUSICA, nome: 'Música', arquivado: false },
        possoOrganizar: true,
      }),
    )
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Marcar o próximo encontro' }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/evento/novo',
      params: { ministerio: MUSICA },
    })
  })
})

// ------------------------------------------------------------------ M8, M10 e B9: o líder

const CAMINHO = `${BASE}/eventos/${EVENTO_ID}`

function abrirEncontro(evento: ReturnType<typeof eventoDeTeste>, extras = {}) {
  return renderizarTela(
    <>
      <DetalheDoEvento comunidadeId={COMUNIDADE} eventoId={EVENTO_ID} />
      <HospedeiroDeToast />
    </>,
    {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: {
        [`GET ${CAMINHO}`]: ok(evento),
        [`GET ${CAMINHO}/inscricoes`]: ok({
          contagem: { confirmadas: 12, espera: 0, presentes: 0 },
          inscricoes: [],
        }),
        [`GET ${CAMINHO}/repertorio`]: ok({ itens: [] }),
        [`GET ${BASE}/meu-repertorio`]: ok({ encontros: [] }),
        [`GET ${BASE}/minhas-escalas`]: ok({ escalas: [] }),
        ...extras,
      },
    },
  )
}

describe('M8: inscritos e presença para o líder do ministério do encontro', () => {
  function abrirInscricoes(ministerio: { id: string; nome: string }) {
    jest.mocked(useLocalSearchParams).mockReturnValue({ eventoId: EVENTO_ID })
    return renderizarTela(<TelaInscricoes />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: {
        [`GET ${CAMINHO}`]: ok(
          eventoDeTeste({
            capacidade: 60,
            ministerio: { ...ministerio, arquivado: false },
            possoOrganizar: ministerio.id === MUSICA,
          }),
        ),
        [`GET ${CAMINHO}/inscricoes`]: ok({
          contagem: { confirmadas: 12, espera: 0, presentes: 0 },
          inscricoes: [],
        }),
      },
    })
  }

  test('no encontro do ministério dele, o líder vê a lista e o "Marcar quem chegou"', async () => {
    await abrirInscricoes({ id: MUSICA, nome: 'Música' })
    expect(await screen.findByLabelText('12 de 60 vagas preenchidas')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Marcar quem chegou' })).toBeOnTheScreen()
    expect(screen.queryByText('Só quem organiza o encontro vê a lista')).toBeNull()
  })

  test('no encontro de outro ministério, não', async () => {
    await abrirInscricoes({ id: RECEPCAO, nome: 'Recepção' })
    expect(await screen.findByText('Só quem organiza o encontro vê a lista')).toBeOnTheScreen()
  })

  test('no Resumo do encontro do ministério dele, a linha das inscrições aparece', async () => {
    await abrirEncontro(
      eventoDeTeste({
        ministerio: { id: MUSICA, nome: 'Música', arquivado: false },
        possoOrganizar: true,
      }),
    )
    expect(await screen.findByRole('button', { name: /^Inscrições/ })).toBeOnTheScreen()
  })
})

describe('M10: trocar o ministério de um encontro com convocados', () => {
  function editar(extras = {}) {
    jest.mocked(useLocalSearchParams).mockReturnValue({ eventoId: EVENTO_ID })
    return renderizarTela(<TelaEditarEvento />, {
      papel: 'organizador',
      rotas: {
        ...ROTAS_DO_NOVO,
        [`GET ${CAMINHO}`]: ok(
          eventoDeTeste({ ministerio: { id: MUSICA, nome: 'Música', arquivado: false } }),
        ),
        ...extras,
      },
    })
  }

  test('pergunta quem deixa de cuidar e quem passa a cuidar; desistir não salva nada', async () => {
    jest.mocked(confirmar).mockResolvedValue(false)
    const { servidor } = await editar({ [`PATCH ${CAMINHO}`]: ok({ id: EVENTO_ID, versao: 4 }) })
    const usuario = userEvent.setup()
    await waitFor(() => seletorDe('De qual ministério?'))
    await escolherNaLista('De qual ministério?', 'Recepção')
    await usuario.press(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({
        mensagem:
          'Os líderes de Música deixam de cuidar deste encontro e os de Recepção passam a cuidar. Quem já foi convocado continua convocado.',
      }),
    )
    expect(pedidosPara(servidor, 'PATCH', CAMINHO)).toHaveLength(0)
  })

  test('403 ao salvar: diz em palavras que o encontro não está mais com a pessoa e leva à Agenda', async () => {
    await editar({
      [`PATCH ${CAMINHO}`]: () => ({
        status: 403,
        corpo: { erro: 'proibido', mensagem: 'Sem permissão.' },
      }),
    })
    const usuario = userEvent.setup()
    await waitFor(() => seletorDe('De qual ministério?'))
    await escolherNaLista('De qual ministério?', 'Recepção')
    await usuario.press(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(await screen.findByText('Este encontro não está mais com você')).toBeOnTheScreen()
    expect(screen.queryByText('Sem permissão.')).toBeNull()
    await usuario.press(screen.getByRole('button', { name: 'Voltar para a Agenda' }))
    expect(router.replace).toHaveBeenCalledWith('/agenda')
  })
})

describe('B9: modelos de roteiro para o líder', () => {
  test('o Novo encontro do líder oferece os modelos (versão C, D130)', async () => {
    await renderizarTela(<TelaNovoEncontro />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: {
        ...ROTAS_DO_NOVO,
        [`GET ${BASE}/modelos`]: ok({ embutidos: MODELOS_EMBUTIDOS, daComunidade: [] }),
        [`GET ${BASE}/eventos/anteriores-para-copiar`]: ok({ opcoes: [] }),
      },
    })
    expect(await screen.findByRole('radio', { name: /^Culto/ })).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: /^Ensaio/ })).toBeOnTheScreen()
  })

  test('no Novo encontro, o líder tem "Usar um modelo de roteiro" e o texto do rascunho fala dos líderes', async () => {
    await renderizarTela(<TelaNovoEvento />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: {
        ...ROTAS_DO_NOVO,
        [`GET ${BASE}/eventos/anteriores-para-copiar`]: ok({ opcoes: [] }),
      },
    })
    expect(
      await screen.findByRole('button', { name: 'Usar um modelo de roteiro' }),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Salvar rascunho' })).toHaveProp(
      'accessibilityHint',
      'Só a organização e os líderes do ministério veem rascunhos.',
    )
  })
})

// ------------------------------------------------------------------ A6 e B6: a Agenda

const HOJE = hojeNoFuso(FUSO)
const SABADO = somarDias(inicioDaSemana(HOJE), 13)

function resumo(parcial: Partial<ResumoDoEvento>): ResumoDoEvento {
  return {
    id: 'e1',
    titulo: 'Culto',
    categoria: 'Culto',
    inicio: instanteDeDataEHora(SABADO, '09:00', FUSO),
    duracaoMin: 60,
    fuso: FUSO,
    status: 'publicado',
    visibilidade: 'interna',
    serieId: null,
    versao: 1,
    localNome: null,
    localTipo: null,
    quantidadeDeEtapas: 0,
    ministerio: null,
    ...parcial,
  }
}

const NOITE = resumo({
  id: 'e-musica',
  titulo: 'Noite de Louvor',
  inicio: instanteDeDataEHora(SABADO, '19:00', FUSO),
  ministerio: { id: MUSICA, nome: 'Música', arquivado: false },
})

function rotasDaAgenda(lista: () => typeof LISTA = () => LISTA) {
  return {
    // A Recepção não tem nenhum encontro: o filtro dela cai no vazio.
    [`GET ${BASE}/eventos`]: (pedido: { url: string }) =>
      ok({
        eventos: pedido.url.includes(`ministerio=${RECEPCAO}`) ? [] : [resumo({}), NOITE],
      })(),
    [`GET ${BASE}/minhas-escalas`]: ok({ escalas: [] }),
    [`GET ${BASE}/inscricoes/eu`]: ok({ inscricoes: [] }),
    [`GET ${BASE}/substituicoes`]: ok({ substituicoes: [] }),
    [`GET ${BASE}/disponibilidade`]: ok({ disponibilidade: [] }),
    [`GET ${BASE}/eventos/anteriores-para-copiar`]: ok({ opcoes: [] }),
    [`GET ${BASE}/ministerios`]: () => ok(lista())(),
  }
}

/** O filtro é um botão que abre o menu "Quais encontros?" (D119). */
async function filtrarAgenda(opcao: string) {
  await fireEvent.press(screen.getByRole('button', { name: /^Filtrar: / }))
  await fireEvent.press(await screen.findByRole('button', { name: opcao }))
}

describe('A6 e B6: o filtro da Agenda', () => {
  test('"Só os da igreja toda" pede à API `?ministerio=geral` e mostra só os encontros de toda a igreja', async () => {
    const { servidor } = await renderizarTela(<TelaAgenda />, {
      papel: 'membro',
      rotas: rotasDaAgenda(),
    })
    await screen.findByText('Noite de Louvor')
    await filtrarAgenda('Só os da igreja toda, sem ministério')
    // O rótulo se explica sozinho (D114): o dono não via a diferença entre "Geral" e "todos".
    expect(
      await screen.findByRole('button', {
        name: 'Filtrar: Só os da igreja toda, sem ministério',
      }),
    ).toBeOnTheScreen()
    await waitFor(() =>
      expect(
        pedidosPara(servidor, 'GET', `${BASE}/eventos`).some((p) =>
          p.url.includes('ministerio=geral'),
        ),
      ).toBe(true),
    )
    expect(await screen.findByText('Culto')).toBeOnTheScreen()
    expect(screen.queryByText('Noite de Louvor')).toBeNull()
  })

  test('vazio filtrado: quem pode criar no ministério ganha "Novo encontro do ministério"', async () => {
    await renderizarTela(<TelaAgenda />, { papel: 'organizador', rotas: rotasDaAgenda() })
    const usuario = userEvent.setup()
    await screen.findByText('Noite de Louvor')
    await filtrarAgenda('Só Recepção')
    expect(await screen.findByText('Nenhum encontro do ministério Recepção.')).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Novo encontro do ministério' }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/evento/novo',
      params: { ministerio: RECEPCAO },
    })
    expect(screen.getByRole('button', { name: 'Ver todos os encontros' })).toBeOnTheScreen()
  })

  test('vazio filtrado para quem não cria nele: só "Ver todos os encontros"', async () => {
    await renderizarTela(<TelaAgenda />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: rotasDaAgenda(),
    })
    await screen.findByText('Noite de Louvor')
    await filtrarAgenda('Só Recepção')
    expect(await screen.findByText('Nenhum encontro do ministério Recepção.')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Novo encontro do ministério' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Ver todos os encontros' })).toBeOnTheScreen()
  })

  test('o ministério filtrado é arquivado (sai da lista): a Agenda volta a mostrar todos', async () => {
    let lista = LISTA
    const { consultas } = await renderizarTela(<TelaAgenda />, {
      papel: 'membro',
      rotas: rotasDaAgenda(() => lista),
    })
    await screen.findByText('Noite de Louvor')
    await filtrarAgenda('Só Recepção')
    expect(await screen.findByText('Nenhum encontro do ministério Recepção.')).toBeOnTheScreen()
    lista = { ...LISTA, ministerios: LISTA.ministerios.filter((m) => m.id !== RECEPCAO) }
    await act(async () => consultas.invalidateQueries())
    expect(await screen.findByText('Noite de Louvor')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Filtrar: Todos os encontros' })).toBeOnTheScreen()
    expect(screen.queryByText(/Nenhum encontro do ministério/)).toBeNull()
  })
})
