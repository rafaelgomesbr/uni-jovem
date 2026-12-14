/**
 * ADR 0010 e D89, etapa B: os ministérios nos encontros. "De qual ministério?" no Novo encontro
 * (organização, líder de um, líder de vários), a etiqueta e o filtro da Agenda, "Do ministério"
 * primeiro no Convocar e o líder que é membro da igreja vendo os controles de organizar só no
 * encontro do ministério dele.
 */
import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'
import { Dimensions } from 'react-native'

import type { ResumoDoEvento } from '@/servicos/contratoDosEventos'
import { escolherNaLista, escolhidaEm, opcoesDe, seletorDe } from '@/testes/escolha'
import { DIA_DO_INICIO, EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import {
  BASE,
  COMUNIDADE,
  FUSO,
  PESSOAS,
  pedidosPara,
  renderizarTela,
  type MinisteriosDaPessoa,
} from '@/testes/telas'
import { HospedeiroDeToast } from '@/ui/Toast'
import { desfazerAgora, reiniciarDesfazer } from '@/ui/ToastComDesfazer'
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
import { EscalaDoEncontro } from '../../eventos/TelasDoEncontro'
import { TelaNovoEvento } from '../../eventos/TelaNovoEvento'
import { FolhaOQueFazer } from '../../navegacao/OQueFazer'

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
const [, BRUNO, CARLA] = PESSOAS as [(typeof PESSOAS)[0], (typeof PESSOAS)[0], (typeof PESSOAS)[0]]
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
const LIDER_DOS_DOIS: MinisteriosDaPessoa = [
  { id: MUSICA, nome: 'Música', funcao: 'lider' },
  { id: RECEPCAO, nome: 'Recepção', funcao: 'lider' },
]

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
})
afterEach(async () => {
  await act(async () => desfazerAgora())
  reiniciarDesfazer()
})

// ------------------------------------------------------------------ Novo encontro

/** Marca o dia no calendário de vários dias (vira o mês até achar). */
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
  [`POST ${BASE}/eventos`]: ok({ id: 'novo', versao: 1 }),
}

async function preencherOEssencial() {
  await fireEvent.changeText(await screen.findByLabelText('Título'), 'Ensaio')
  await marcarDia(DIA_DO_INICIO)
  await escolherHora()
}

describe('"De qual ministério?" no Novo encontro', () => {
  beforeEach(() => usarFonte(1))

  test('organização: "Geral (toda a igreja)" e todos os ministérios; escolhe um e ele vai no corpo', async () => {
    const { servidor } = await renderizarTela(<TelaNovoEvento />, {
      papel: 'organizador',
      rotas: ROTAS_DO_NOVO,
    })
    const usuario = userEvent.setup()
    await waitFor(() => expect(escolhidaEm('De qual ministério?')).toBe('Geral (toda a igreja)'))
    expect(opcoesDe('De qual ministério?')).toContain('Recepção')
    await escolherNaLista('De qual ministério?', 'Música')
    await preencherOEssencial()
    await usuario.press(screen.getByRole('button', { name: 'Salvar rascunho' }))
    await waitFor(() => expect(pedidosPara(servidor, 'POST', `${BASE}/eventos`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'POST', `${BASE}/eventos`)[0]?.corpo).toMatchObject({
      titulo: 'Ensaio',
      ministerioId: MUSICA,
    })
    // Repetição e local novo continuam com a organização.
    expect(screen.getByRole('button', { name: 'Cadastrar outro local' })).toBeOnTheScreen()
  })

  test('líder de um ministério (membro da igreja): ele já vem marcado, sem o Geral, sem repetição nem local novo', async () => {
    const { servidor } = await renderizarTela(<TelaNovoEvento />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: ROTAS_DO_NOVO,
    })
    const usuario = userEvent.setup()
    await waitFor(() => expect(escolhidaEm('De qual ministério?')).toBe('Música'))
    expect(opcoesDe('De qual ministério?')).toEqual(['Música'])
    expect(screen.queryByRole('button', { name: 'Cadastrar outro local' })).toBeNull()
    expect(screen.queryByText('Repetição')).toBeNull()
    await preencherOEssencial()
    await usuario.press(screen.getByRole('button', { name: 'Salvar rascunho' }))
    await waitFor(() => expect(pedidosPara(servidor, 'POST', `${BASE}/eventos`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'POST', `${BASE}/eventos`)[0]?.corpo).toMatchObject({
      ministerioId: MUSICA,
    })
  })

  test('líder de vários: precisa escolher; sem escolha, a frase diz o que falta e nada sai', async () => {
    const { servidor } = await renderizarTela(<TelaNovoEvento />, {
      papel: 'membro',
      ministerios: LIDER_DOS_DOIS,
      rotas: ROTAS_DO_NOVO,
    })
    const usuario = userEvent.setup()
    // Nada marcado: o menu começa em "Escolha...".
    await waitFor(() => expect(escolhidaEm('De qual ministério?')).toBe('Escolha...'))
    expect(opcoesDe('De qual ministério?')).toEqual(['Escolha...', 'Música', 'Recepção'])
    await preencherOEssencial()
    await usuario.press(screen.getByRole('button', { name: 'Salvar rascunho' }))
    expect(await screen.findByText('Escolha o ministério do encontro.')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', `${BASE}/eventos`)).toHaveLength(0)
    await escolherNaLista('De qual ministério?', 'Recepção')
    expect(screen.queryByText('Escolha o ministério do encontro.')).toBeNull()
    await usuario.press(screen.getByRole('button', { name: 'Salvar rascunho' }))
    await waitFor(() => expect(pedidosPara(servidor, 'POST', `${BASE}/eventos`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'POST', `${BASE}/eventos`)[0]?.corpo).toMatchObject({
      ministerioId: RECEPCAO,
    })
  })

  test('aberto pela página do ministério (`?ministerio=`): já vem nele', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ ministerio: RECEPCAO })
    await renderizarTela(<TelaNovoEvento />, { papel: 'organizador', rotas: ROTAS_DO_NOVO })
    await waitFor(() => expect(escolhidaEm('De qual ministério?')).toBe('Recepção'))
  })

  test('membro que não lidera nada continua sem criar', async () => {
    await renderizarTela(<TelaNovoEvento />, { papel: 'membro', rotas: ROTAS_DO_NOVO })
    expect(
      await screen.findByText('Só a organização e os líderes de ministério criam encontros'),
    ).toBeOnTheScreen()
  })
})

// ------------------------------------------------------------------ Agenda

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
const RECEBER = resumo({
  id: 'e-recepcao',
  titulo: 'Treino da recepção',
  inicio: instanteDeDataEHora(SABADO, '15:00', FUSO),
  ministerio: { id: RECEPCAO, nome: 'Recepção', arquivado: false },
})

function rotasDaAgenda(extras = {}) {
  return {
    [`GET ${BASE}/eventos`]: ok({ eventos: [resumo({}), RECEBER, NOITE] }),
    [`GET ${BASE}/eventos?de=${encodeURIComponent(instanteDeDataEHora(HOJE, '00:00', FUSO))}&ministerio=${RECEPCAO}`]:
      ok({ eventos: [RECEBER] }),
    [`GET ${BASE}/minhas-escalas`]: ok({ escalas: [] }),
    [`GET ${BASE}/inscricoes/eu`]: ok({ inscricoes: [] }),
    [`GET ${BASE}/substituicoes`]: ok({ substituicoes: [] }),
    [`GET ${BASE}/disponibilidade`]: ok({ disponibilidade: [] }),
    [`GET ${BASE}/eventos/anteriores-para-copiar`]: ok({ opcoes: [] }),
    [`GET ${BASE}/ministerios`]: ok(LISTA),
    ...extras,
  }
}

async function filtrarAgenda(opcao: string) {
  await fireEvent.press(screen.getByRole('button', { name: /^Filtrar: / }))
  await fireEvent.press(await screen.findByRole('button', { name: opcao }))
}

describe('Agenda com ministérios', () => {
  test('a etiqueta escrita do ministério na linha; o padrão mostra tudo', async () => {
    await renderizarTela(<TelaAgenda />, { papel: 'membro', rotas: rotasDaAgenda() })
    expect(
      await screen.findByRole('button', { name: /^Noite de Louvor\..*Ministério Música/ }),
    ).toBeOnTheScreen()
    expect(screen.getByText('Culto')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Filtrar: Todos os encontros' })).toBeOnTheScreen()
  })

  test('um ministério pede à API só os dele (`?ministerio=`); "Meus ministérios" mostra os meus', async () => {
    const { servidor } = await renderizarTela(<TelaAgenda />, {
      papel: 'membro',
      rotas: rotasDaAgenda(),
    })
    await screen.findByText('Noite de Louvor')
    // O filtro é um botão que abre o menu "Quais encontros?" (D119).
    await filtrarAgenda('Só Recepção')
    expect(await screen.findByRole('button', { name: 'Filtrar: Só Recepção' })).toBeOnTheScreen()
    await waitFor(() =>
      expect(
        pedidosPara(servidor, 'GET', `${BASE}/eventos`).some((p) =>
          p.url.includes(`ministerio=${RECEPCAO}`),
        ),
      ).toBe(true),
    )
    expect(await screen.findByText('Treino da recepção')).toBeOnTheScreen()
    expect(screen.queryByText('Noite de Louvor')).toBeNull()

    await filtrarAgenda('Só dos meus ministérios')
    expect(await screen.findByText('Noite de Louvor')).toBeOnTheScreen()
    expect(screen.queryByText('Treino da recepção')).toBeNull()
    expect(screen.queryByText('Culto')).toBeNull()
  })

  test('o líder de um ministério (membro da igreja) marca encontros pelo Novo da barra (D126)', async () => {
    await renderizarTela(<FolhaOQueFazer aberta aoFechar={() => undefined} />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: rotasDaAgenda(),
    })
    expect(await screen.findByRole('button', { name: /^Marcar um encontro/ })).toBeOnTheScreen()
  })
})

// ------------------------------------------------------------------ o encontro

const CAMINHO = `${BASE}/eventos/${EVENTO_ID}`

function abrirEncontro(
  ministerios: MinisteriosDaPessoa,
  evento: ReturnType<typeof eventoDeTeste>,
  extras = {},
  abaInicial?: 'convocados',
) {
  return renderizarTela(
    <>
      {abaInicial ? (
        <EscalaDoEncontro eventoId={EVENTO_ID} />
      ) : (
        <DetalheDoEvento comunidadeId={COMUNIDADE} eventoId={EVENTO_ID} />
      )}
      <HospedeiroDeToast />
    </>,
    {
      papel: 'membro',
      ministerios,
      rotas: {
        [`GET ${CAMINHO}`]: ok(evento),
        [`GET ${CAMINHO}/inscricoes`]: ok({
          contagem: { confirmadas: 0, espera: 0, presentes: 0 },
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

describe('o líder do ministério que é membro da igreja', () => {
  test('no encontro do ministério dele: o preparo, o roteiro para mudar, a barra e a etiqueta', async () => {
    await abrirEncontro(
      LIDER_DA_MUSICA,
      eventoDeTeste({
        ministerio: { id: MUSICA, nome: 'Música', arquivado: false },
        possoOrganizar: true,
      }),
    )
    expect(
      await screen.findByRole('button', { name: /^(Mudar|Montar) o roteiro$/ }),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /^Escala\. / })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /^Copiar este encontro/ })).toBeOnTheScreen()
    expect(screen.getByLabelText('Ministério Música')).toBeOnTheScreen()
  })

  test('no encontro de outro ministério e no Geral: a página do membro (as abas são de todos, D119), sem controles', async () => {
    await abrirEncontro(
      LIDER_DA_MUSICA,
      eventoDeTeste({
        ministerio: { id: RECEPCAO, nome: 'Recepção', arquivado: false },
        possoOrganizar: false,
      }),
    )
    expect(await screen.findByLabelText('Ministério Recepção')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Copiar este encontro/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Publicar/ })).toBeNull()
  })

  test('o Geral (sem ministério) continua só da organização', async () => {
    await abrirEncontro(LIDER_DA_MUSICA, eventoDeTeste({ ministerio: null, possoOrganizar: false }))
    expect(await screen.findByText('Sábado com a juventude')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Copiar este encontro/ })).toBeNull()
  })

  test('a palavra da API vale: ministério que ele lidera mas arquivado (`possoOrganizar: false`) não mostra controles', async () => {
    await abrirEncontro(
      LIDER_DA_MUSICA,
      eventoDeTeste({
        ministerio: { id: MUSICA, nome: 'Música', arquivado: true },
        possoOrganizar: false,
      }),
    )
    expect(await screen.findByText('Sábado com a juventude')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Copiar este encontro/ })).toBeNull()
  })

  test('Convocar no encontro do ministério: "Do ministério Música" vem primeiro, depois "Outras pessoas"', async () => {
    await abrirEncontro(
      LIDER_DA_MUSICA,
      eventoDeTeste({
        atribuicoes: [],
        ministerio: { id: MUSICA, nome: 'Música', arquivado: false },
        possoOrganizar: true,
      }),
      {
        [`GET ${CAMINHO}/sugestoes-de-convocacao`]: ok({
          funcao: 'Bateria',
          data: DIA_DO_INICIO,
          sugeridas: [],
          indisponiveis: [],
          jaConvocadas: [],
          ministerio: { id: MUSICA, nome: 'Música' },
          doMinisterio: [CARLA.vinculoId, BRUNO.vinculoId],
        }),
      },
      'convocados',
    )
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: 'Convocar pessoas' }))
    await waitFor(() => seletorDe('Na banda'))
    await escolherNaLista('Na banda', 'Bateria')
    await waitFor(() => expect(screen.getByText('Do ministério Música (2)')).toBeOnTheScreen())
    // Sem busca, só o ministério (e as sugeridas): quem é de fora se acha digitando o nome.
    expect(screen.queryByText(/^Outras pessoas/)).toBeNull()
    expect(await screen.findByTestId('dica-da-busca')).toHaveTextContent(
      /Há mais 1 pessoa na comunidade\.$/,
    )
    await usuario.type(screen.getByLabelText('Buscar pelo nome'), 'a')
    expect(await screen.findByText('Outras pessoas (1)')).toBeOnTheScreen()
    const arvore = JSON.stringify(screen.toJSON())
    expect(arvore.indexOf('Do ministério Música (2)')).toBeLessThan(
      arvore.indexOf('Outras pessoas (1)'),
    )
    // Carla e Bruno estão no ministério; a Ana (que convoca) fica em "Outras pessoas".
    expect(arvore.indexOf('Carla Dias')).toBeLessThan(arvore.indexOf('Outras pessoas (1)'))
    expect(arvore.indexOf('Ana Souza')).toBeGreaterThan(arvore.indexOf('Outras pessoas (1)'))
  })
})
