/**
 * A revisão independente do commit e88eb8b (ministérios, 30/11/2026): ninguém se oferece para se
 * nomear líder (1), o PDF da música do líder (2, C1), a repetição que o líder não cuida (3, C2), a
 * troca de ministério da repetição (4), "Quero participar" sem área nova (5, C4), quem vê o
 * WhatsApp (6), a participação guardada de quem está desativado (7, C3), o Novo encontro já no
 * ministério (8), a igreja sem ministérios (9), o último líder que sai (10) e o check-in sem
 * internet (11).
 *
 * Contratos novos da API, simulados aqui (nomes em `servicos/contratoDasPontas.ts`): a música traz
 * `possoAnexarPdf`; o encontro, `possoGerenciarSerie`; a lista de pessoas marca `guardada: true` e
 * o detalhe do ministério traz `guardados`; `POST /interesses/lembrar` responde `{ avisados }`.
 */
import { onlineManager } from '@tanstack/react-query'
import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import type { Membro } from '@/servicos/contrato'
import {
  participacoesAtivas,
  podeAnexarPdf,
  podeGerenciarSerie,
} from '@/servicos/contratoDasPontas'
import type { DetalheDoMinisterio, PessoaDoMinisterio } from '@/servicos/contratoDosMinisterios'
import { escolherNaLista, opcoesDe, seletorDe } from '@/testes/escolha'
import { EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import { pacoteDeTeste } from '@/testes/offline'
import { bytesDe } from '@/testes/repertorio'
import {
  BASE,
  COMUNIDADE,
  MEU_VINCULO,
  PESSOAS,
  pedidosPara,
  renderizarTela,
  respostaEu,
} from '@/testes/telas'
import { Texto } from '@/ui/Texto'
import { HospedeiroDeToast } from '@/ui/Toast'
import { desfazerAgora, reiniciarDesfazer } from '@/ui/ToastComDesfazer'
import { confirmar } from '@/utilidades/confirmar'

import {
  lideraSozinha,
  mensagemDaRemocao,
  resumoDosMinisterios,
  textoDaLiderancaQueFica,
  textoDaVoltaAosMinisterios,
} from '../../comunidade/ministeriosDaPessoa'
import { ministeriosQueLidera } from '../../comunidade/permissoes'
import { TelaMembro } from '../../comunidade/TelaMembro'
import { TelaPessoas } from '../../comunidade/TelaPessoas'
import { textoDoPdfQueNaoFoi } from '../../conteudos/CampoDePdf'
import { TelaConteudo } from '../../conteudos/TelaConteudo'
import { TEXTO_DA_CONFIRMACAO_DE_DIREITOS } from '../../conteudos/tipos'
import { DetalheDoEvento } from '../../eventos/DetalheDoEvento'
import { TelaEditarEvento } from '../../eventos/TelaEditarEvento'
import { TelaSerie } from '../../eventos/TelaSerie'
import { ProximoDoMinisterio } from '../../inicio/ProximoDoMinisterio'
import { SoQuemPodeNoEncontro } from '../../inscricoes/SoQuemPodeNoEncontro'
import { textoDeQuemVe, TelaTenhoInteresse } from '../../interesses/TelaTenhoInteresse'
import { criarDeposito } from '../../offline/deposito'
import { ProvedorOffline } from '../../offline/ProvedorOffline'
import { guardarPacote } from '../../offline/sincronizador'
import { trocarSeletorDePdf } from '../../pdf/seletorDePdf'
import { MeusMinisterios } from '../MeusMinisterios'
import { TelaMinisterio } from '../TelaMinisterio'
import { fraseDasDatasDaTroca, mensagemDeSairDoMinisterio } from '../textos'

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
const MUSICA_ID = '99999999-9999-4999-8999-000000000001'
const [ANA, BRUNO, CARLA] = PESSOAS as [
  (typeof PESSOAS)[0],
  (typeof PESSOAS)[0],
  (typeof PESSOAS)[0],
]
const ok = (corpo: unknown) => () => ({ status: 200, corpo })
const LIDER_DA_MUSICA = [{ id: MUSICA, nome: 'Música', funcao: 'lider' as const }]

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
    areas: ['musica_cantar'],
    arquivado: false,
    arquivadoEm: null,
    versao: 3,
    lideres: [pessoa(BRUNO, 'lider')],
    membros: [pessoa(CARLA, 'membro')],
    proximosEncontros: [],
    encontrosFuturos: 0,
    minhaFuncao: null,
    possoGerenciar: true,
    possoNomearLider: true,
    possoGerenciarMembros: true,
    possoCriarEncontro: true,
    ...parcial,
  }
}

function abrirMinisterio(
  papel: 'organizador' | 'membro',
  m: DetalheDoMinisterio,
  extras = {},
  ministerios: { id: string; nome: string; funcao: 'lider' | 'membro' }[] = [],
) {
  jest.mocked(useLocalSearchParams).mockReturnValue({ ministerioId: m.id })
  return renderizarTela(
    <>
      <TelaMinisterio />
      <HospedeiroDeToast />
    </>,
    {
      papel,
      ministerios,
      rotas: {
        [`GET ${BASE}/ministerios/${m.id}`]: ok(m),
        [`GET ${BASE}/interesses`]: ok({ pessoas: [], foraDaLista: 0 }),
        ...extras,
      },
    },
  )
}

function membro(p: (typeof PESSOAS)[number], extra: Partial<Membro> = {}): Membro {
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

/** Bruno desativado: líder da Música e membro da Recepção, tudo guardado (C3). */
const brunoDesativado = () =>
  membro(BRUNO, {
    estado: 'desativado',
    ministerios: [
      { id: MUSICA, nome: 'Música', funcao: 'lider', guardada: true },
      { id: RECEPCAO, nome: 'Recepção', funcao: 'membro', guardada: true },
    ],
  })

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarDesfazer()
  onlineManager.setOnline(true)
  jest.mocked(useLocalSearchParams).mockReturnValue({})
  jest.mocked(confirmar).mockResolvedValue(true)
})
afterEach(async () => {
  await act(async () => desfazerAgora())
  reiniciarDesfazer()
  trocarSeletorDePdf()
})
afterAll(() => onlineManager.setOnline(true))

// ------------------------------------------------------------------ os contratos, sem tela

describe('contratos novos: a falta do campo é o caminho seguro', () => {
  test('C1: sem `possoAnexarPdf`, ninguém além de quem gerencia anexa', () => {
    expect(podeAnexarPdf({ possoAnexarPdf: true })).toBe(true)
    expect(podeAnexarPdf({ possoAnexarPdf: false })).toBe(false)
    expect(podeAnexarPdf({})).toBe(false)
    expect(podeAnexarPdf(null)).toBe(false)
  })

  test('C2: sem `possoGerenciarSerie`, vale o papel (a organização); com ele, vale a API', () => {
    expect(podeGerenciarSerie({}, true)).toBe(true)
    expect(podeGerenciarSerie({}, false)).toBe(false)
    expect(podeGerenciarSerie({ possoGerenciarSerie: false }, true)).toBe(false)
    expect(podeGerenciarSerie({ possoGerenciarSerie: true }, false)).toBe(true)
  })

  test('C3: guardada não é participação ativa em lugar nenhum', () => {
    const lista = [
      { id: MUSICA, nome: 'Música', funcao: 'lider' as const, guardada: true },
      { id: RECEPCAO, nome: 'Recepção', funcao: 'membro' as const },
    ]
    expect(participacoesAtivas(lista).map((m) => m.id)).toEqual([RECEPCAO])
    expect(resumoDosMinisterios(lista)).toBe('Recepção')
    expect(textoDaLiderancaQueFica(membro(BRUNO, { ministerios: lista }))).toBeNull()
    expect(
      ministeriosQueLidera({
        id: COMUNIDADE,
        nome: 'Jovens Centro',
        cor: '#5B4BDB',
        estado: 'ativa',
        papel: 'membro',
        designacoes: [],
        ministerios: lista,
      }),
    ).toEqual([])
  })
})

// ------------------------------------------------------------------ 1. ninguém se nomeia líder

describe('1. a própria pessoa não aparece para ser nomeada líder', () => {
  test('a folha "Nomear líder" não lista o próprio nome e diz por quê', async () => {
    await abrirMinisterio('organizador', detalhe({ lideres: [] }))
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: 'Nomear líder' }))
    await waitFor(() => seletorDe('Quem vai liderar'))
    expect(opcoesDe('Quem vai liderar')).toContain('Bruno Lima')
    expect(opcoesDe('Quem vai liderar')).not.toContain('Ana Souza')
    expect(
      screen.getByText(
        /Seu nome não aparece aqui: outra pessoa da organização precisa nomear você\./,
      ),
    ).toBeOnTheScreen()
  })

  test('na própria linha não há "Nomear líder"; na de outra pessoa, há', async () => {
    await abrirMinisterio(
      'organizador',
      detalhe({ membros: [pessoa(ANA, 'membro'), pessoa(CARLA, 'membro')] }),
    )
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: 'Ana Souza. Membro' }))
    expect(
      await screen.findByText(
        'Para você ser líder do ministério Música: outra pessoa da organização precisa nomear você.',
      ),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Nomear Ana líder/ })).toBeNull()
    // Sair da folha e abrir a da Carla: lá o botão continua.
    await usuario.press(screen.getByRole('button', { name: 'Ver a ficha na comunidade' }))
    await usuario.press(await screen.findByRole('button', { name: 'Carla Dias. Membro' }))
    expect(
      await screen.findByRole('button', { name: /^Nomear Carla líder do ministério/ }),
    ).toBeOnTheScreen()
  })
})

// ------------------------------------------------------------------ 2. PDF da música do líder

const MUSICA_DO_LIDER = {
  id: MUSICA_ID,
  titulo: 'Grande é o Senhor',
  artista: null,
  tom: 'G',
  link: null,
  cifra: null,
  andamentoBpm: null,
  duracaoSeg: null,
  temCifra: false,
  temPdf: false,
  pdf: null,
  observacoes: null,
  arquivada: false,
  musicos: [],
  versao: 3,
  criadoEm: '2026-11-01T12:00:00.000Z',
  atualizadoEm: '2026-11-01T12:00:00.000Z',
}

describe('2. o líder anexa o PDF da música que cadastrou (C1)', () => {
  function abrirMusica(musica: object, extras = {}) {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tipo: 'musicas', itemId: MUSICA_ID })
    return renderizarTela(<TelaConteudo />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: {
        [`GET ${BASE}/conteudos/musicas/${MUSICA_ID}`]: ok(musica),
        ...extras,
      },
    })
  }

  test('com `possoAnexarPdf`, "Anexar PDF" com o aceite de direitos, sem "Remover"', async () => {
    const caminho = `${BASE}/conteudos/musicas/${MUSICA_ID}/pdf`
    trocarSeletorDePdf({
      escolher: jest.fn(async () => {
        const bytes = bytesDe('%PDF-1.4\n% teste\n%%EOF\n')
        return {
          nome: 'cifra.pdf',
          tamanho: bytes.length,
          tipo: 'application/pdf',
          ler: jest.fn(async () => bytes),
        }
      }),
    })
    const { servidor } = await abrirMusica(
      { ...MUSICA_DO_LIDER, possoAnexarPdf: true },
      {
        [`PUT ${caminho}`]: ok({
          temPdf: true,
          pdf: { nome: 'cifra.pdf', tamanho: 30, versao: 'a'.repeat(64) },
        }),
      },
    )
    const usuario = userEvent.setup()
    expect(await screen.findByText('PDF da música')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Editar a música' })).toBeNull()
    await usuario.press(screen.getByRole('button', { name: 'Anexar PDF' }))
    await usuario.press(
      await screen.findByRole('checkbox', { name: TEXTO_DA_CONFIRMACAO_DE_DIREITOS }),
    )
    await usuario.press(screen.getByRole('button', { name: 'Anexar PDF' }))
    await waitFor(() => expect(pedidosPara(servidor, 'PUT', caminho)).toHaveLength(1))
    expect(screen.queryByRole('button', { name: 'Remover o PDF' })).toBeNull()
  })

  test('sem `possoAnexarPdf` (música de outra pessoa ou API antiga), nada de anexar', async () => {
    await abrirMusica(MUSICA_DO_LIDER)
    expect(await screen.findByText('Grande é o Senhor')).toBeOnTheScreen()
    expect(screen.queryByText('PDF da música')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Anexar PDF' })).toBeNull()
  })

  test('o PDF que não foi junto: o caminho certo para a organização e para o líder', () => {
    expect(textoDoPdfQueNaoFoi({ gerencia: true, jaNaMusica: true })).toBe(
      'A música foi salva, mas o PDF não foi anexado. Toque em Editar e depois em Anexar PDF.',
    )
    expect(textoDoPdfQueNaoFoi({ gerencia: false, jaNaMusica: true })).toBe(
      'A música foi salva, mas o PDF não foi anexado. Toque em Anexar PDF.',
    )
    expect(textoDoPdfQueNaoFoi({ gerencia: false, titulo: 'Oceanos' })).toBe(
      '“Oceanos” entrou no repertório, mas o PDF não foi anexado. Abra a música na Biblioteca e toque em Anexar PDF.',
    )
  })
})

// ------------------------------------------------------------------ 3 e 4. a repetição

const LISTA = {
  ministerios: [MUSICA, RECEPCAO].map((id, i) => ({
    id,
    nome: i === 0 ? 'Música' : 'Recepção',
    descricao: null,
    areas: [],
    arquivado: false,
    versao: 1,
    pessoas: 2,
    lideres: [],
    minhaFuncao: null,
  })),
  euLidero: [],
  euParticipo: [],
}

function serie(ministerio_id: string | null) {
  return {
    id: SERIE,
    regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [6] },
    hora_local: '16:00:00',
    fuso: 'America/Sao_Paulo',
    duracao_min: 60,
    inicio_em: '2026-12-05',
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

describe('3. a repetição que o líder não cuida (C2)', () => {
  const daMusica = { id: MUSICA, nome: 'Música', arquivado: false }

  function editar(
    papel: 'organizador' | 'membro',
    evento: ReturnType<typeof eventoDeTeste>,
    extras = {},
  ) {
    jest.mocked(useLocalSearchParams).mockReturnValue({ eventoId: EVENTO_ID })
    return renderizarTela(<TelaEditarEvento />, {
      papel,
      ministerios: papel === 'membro' ? LIDER_DA_MUSICA : [],
      rotas: {
        [`GET ${BASE}/eventos/${EVENTO_ID}`]: ok(evento),
        [`GET ${BASE}/locais`]: ok({ locais: [] }),
        [`GET ${BASE}/modelos`]: ok({ embutidos: [], daComunidade: [] }),
        [`GET ${BASE}/ministerios`]: ok(LISTA),
        ...extras,
      },
    })
  }

  test('o líder edita só esta data: sem "Esta e as próximas" nem "Toda a repetição"', async () => {
    await editar(
      'membro',
      eventoDeTeste({
        serieId: SERIE,
        ministerio: daMusica,
        possoOrganizar: true,
        possoGerenciarSerie: false,
      }),
    )
    expect(
      await screen.findByText(
        'Este encontro faz parte de uma repetição. O que você mudar aqui vale só para esta data.',
      ),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('radio', { name: 'Toda a repetição' })).toBeNull()
    expect(screen.queryByRole('radio', { name: 'Esta e as próximas' })).toBeNull()
    // "Salvar alterações" não fica preso esperando uma escolha que não aparece.
    expect(screen.getByRole('button', { name: 'Salvar alterações' })).toBeEnabled()
  })

  test('API antiga (sem o campo): a organização continua escolhendo o alcance', async () => {
    await editar('organizador', eventoDeTeste({ serieId: SERIE, ministerio: daMusica }))
    expect(await screen.findByRole('radio', { name: 'Toda a repetição' })).toBeOnTheScreen()
  })

  test('"Repetição" some do encontro de quem não cuida dela; aparece para quem cuida', async () => {
    const montar = (possoGerenciarSerie: boolean) =>
      renderizarTela(<DetalheDoEvento comunidadeId={COMUNIDADE} eventoId={EVENTO_ID} />, {
        papel: 'membro',
        ministerios: LIDER_DA_MUSICA,
        rotas: {
          [`GET ${BASE}/eventos/${EVENTO_ID}`]: ok(
            eventoDeTeste({
              serieId: SERIE,
              ministerio: daMusica,
              possoOrganizar: true,
              possoGerenciarSerie,
            }),
          ),
          [`GET ${BASE}/eventos/${EVENTO_ID}/inscricoes`]: ok({
            contagem: { confirmadas: 0, espera: 0, presentes: 0 },
            inscricoes: [],
          }),
          [`GET ${BASE}/minhas-escalas`]: ok({ escalas: [] }),
        },
      })
    const { unmount } = await montar(false)
    expect(await screen.findByRole('button', { name: /^Copiar este encontro/ })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Repetição/ })).toBeNull()
    await unmount()
    await montar(true)
    expect(await screen.findByRole('button', { name: /^Repetição/ })).toBeOnTheScreen()
  })

  test('a repetição que responde 404: "Só quem cuida", com saída, sem "Tentar de novo"', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ serieId: SERIE })
    await renderizarTela(<TelaSerie />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: {
        [`GET ${BASE}/series/${SERIE}`]: () => ({
          status: 404,
          corpo: { erro: 'nao_encontrado', mensagem: 'Não encontrado.' },
        }),
      },
    })
    expect(await screen.findByText('Só quem cuida desta repetição pode ver')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Ir para a Agenda' }))
    expect(router.replace).toHaveBeenCalledWith('/agenda')
  })
})

describe('4. trocar o ministério da repetição leva todas as próximas datas', () => {
  test('as frases dizem que as editadas à parte também mudam', () => {
    expect(fraseDasDatasDaTroca('serie', 'Recepção')).toBe(
      'Todas as próximas datas da repetição passam para o ministério Recepção, inclusive as que foram editadas à parte.',
    )
    expect(fraseDasDatasDaTroca('a_partir_de', null)).toBe(
      'Esta data e as próximas passam para o Geral (toda a igreja), inclusive as que foram editadas à parte.',
    )
  })

  test('pergunta mesmo sem convocados nesta data, e diz que as editadas também mudam', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ eventoId: EVENTO_ID })
    const caminho = `${BASE}/series/${SERIE}`
    const { servidor } = await renderizarTela(<TelaEditarEvento />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/eventos/${EVENTO_ID}`]: ok(
          eventoDeTeste({
            serieId: SERIE,
            atribuicoes: [],
            ministerio: { id: MUSICA, nome: 'Música', arquivado: false },
          }),
        ),
        [`GET ${BASE}/locais`]: ok({ locais: [] }),
        [`GET ${BASE}/modelos`]: ok({ embutidos: [], daComunidade: [] }),
        [`GET ${BASE}/ministerios`]: ok(LISTA),
        [`GET ${caminho}`]: ok(serie(MUSICA)),
        [`PATCH ${caminho}`]: ok({ afetadas: 3, recriadas: 0 }),
      },
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('radio', { name: 'Toda a repetição' }))
    await waitFor(() => seletorDe('De qual ministério?'))
    await escolherNaLista('De qual ministério?', 'Recepção')
    await usuario.press(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: 'Trocar o ministério da repetição?',
        mensagem: expect.stringContaining(
          'Todas as próximas datas da repetição passam para o ministério Recepção, inclusive as que foram editadas à parte.',
        ),
      }),
    )
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', caminho)).toHaveLength(1))
  })
})

// ------------------------------------------------------------------ 5 e 6. Tenho interesse

describe('5 e 6. Tenho interesse', () => {
  function abrirInteresse(
    areasDaRota: string | undefined,
    meus: string[],
    extras = {},
    whatsapp: string | null = null,
  ) {
    jest
      .mocked(useLocalSearchParams)
      .mockReturnValue(areasDaRota === undefined ? {} : { areas: areasDaRota })
    const eu = respostaEu('membro')
    return renderizarTela(
      <>
        <TelaTenhoInteresse />
        <HospedeiroDeToast />
      </>,
      {
        papel: 'membro',
        rotas: {
          'GET /api/v1/eu': ok({ ...eu, conta: { ...eu.conta, whatsapp } }),
          [`GET ${BASE}/interesses/meus`]: ok({
            areas: meus,
            observacao: null,
            atualizadoEm: '2026-11-29T12:00:00.000Z',
            acompanhamento: { estado: 'novo', quemVaiFalar: null },
          }),
          ...extras,
        },
      },
    )
  }

  test('5: tudo já marcado: diz isso e avisa os líderes de novo pela rota nova', async () => {
    const caminho = `${BASE}/interesses/lembrar`
    const { servidor } = await abrirInteresse('musica_cantar', ['musica_cantar'], {
      [`POST ${caminho}`]: ok({ avisados: true }),
    })
    expect(await screen.findByText('Você já marcou estas áreas.')).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Avisar os líderes de novo' }))
    expect(await screen.findByText('Pronto! Avisamos os líderes de novo.')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', caminho)[0]?.corpo).toEqual({ areas: ['musica_cantar'] })
    expect(screen.queryByRole('button', { name: 'Avisar os líderes de novo' })).toBeNull()
  })

  test('5: já avisados nas últimas 24 h: a tela diz, sem prometer outro aviso', async () => {
    await abrirInteresse('musica_cantar', ['musica_cantar'], {
      [`POST ${BASE}/interesses/lembrar`]: ok({ avisados: false }),
    })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Avisar os líderes de novo' }))
    expect(await screen.findByText('Já avisamos os líderes hoje.')).toBeOnTheScreen()
  })

  test('5: com área nova, o caminho de sempre (marcar e Salvar), sem "avisar de novo"', async () => {
    await abrirInteresse('musica_cantar,musica_tocar', ['musica_cantar'])
    expect(await screen.findByText('Já marcamos para você')).toBeOnTheScreen()
    expect(screen.queryByText('Você já marcou estas áreas.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Avisar os líderes de novo' })).toBeNull()
  })

  test('6: antes de salvar, diz que os líderes veem o nome e o WhatsApp', async () => {
    await abrirInteresse(undefined, ['musica_cantar'], {}, '+55 11 99999-0000')
    expect(await screen.findByText(textoDeQuemVe(true))).toBeOnTheScreen()
    expect(textoDeQuemVe(true)).toBe(
      'Os líderes dos ministérios destas áreas vão ver seu nome e seu WhatsApp para falar com você.',
    )
  })

  test('6: sem WhatsApp no perfil, só o nome; sem nada marcado, a frase some', async () => {
    const { unmount } = await abrirInteresse(undefined, ['musica_cantar'])
    expect(await screen.findByText(textoDeQuemVe(false))).toBeOnTheScreen()
    await unmount()
    await abrirInteresse(undefined, [])
    expect(await screen.findByText('Onde você quer servir?')).toBeOnTheScreen()
    expect(screen.queryByText(/vão ver seu nome/)).toBeNull()
  })
})

// ------------------------------------------------------------------ 7. guardados

describe('7. a participação guardada de quem está desativado (C3)', () => {
  test('textos: reativar diz onde volta como líder; remover diz que sai e o que fica sem líder', () => {
    const bruno = brunoDesativado()
    expect(textoDaVoltaAosMinisterios(bruno)).toBe(
      'Volta aos ministérios Música e Recepção. Em Música, volta como líder.',
    )
    expect(
      textoDaVoltaAosMinisterios(
        membro(BRUNO, {
          ministerios: [{ id: MUSICA, nome: 'Música', funcao: 'lider', guardada: true }],
        }),
      ),
    ).toBe('Volta ao ministério Música, como líder.')
    expect(textoDaVoltaAosMinisterios(membro(BRUNO))).toBeNull()
    expect(mensagemDaRemocao(bruno, [bruno])).toBe(
      'A pessoa perde o acesso. Para voltar, vai precisar de um convite novo. Bruno Lima sai de vez dos ministérios Música e Recepção, que estavam guardados para a volta. Música fica sem líder.',
    )
    // A liderança guardada de outra pessoa (também desativada) não conta como líder que fica.
    const carla = membro(CARLA, {
      estado: 'ativo',
      ministerios: [{ id: MUSICA, nome: 'Música', funcao: 'lider', guardada: true }],
    })
    expect(lideraSozinha(bruno, [bruno, carla])).toHaveLength(1)
  })

  test('ficha: os guardados à parte, nunca como "Ministérios"; reativar nomeia a volta', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ vinculoId: BRUNO.vinculoId })
    jest.mocked(confirmar).mockResolvedValue(false)
    await renderizarTela(<TelaMembro />, {
      papel: 'admin',
      rotas: { [`GET ${BASE}/membros`]: ok({ membros: [brunoDesativado()] }) },
    })
    expect(await screen.findByText('Ministérios guardados')).toBeOnTheScreen()
    expect(screen.queryByText('Ministérios')).toBeNull()
    expect(screen.queryByText('Líder')).toBeNull()
    expect(
      screen.getByRole('button', { name: /^Música\. Líder, guardado até a reativação/ }),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: /Reativar Bruno Lima/ }))
    expect(confirmar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mensagem: expect.stringContaining(
          'Volta aos ministérios Música e Recepção. Em Música, volta como líder.',
        ),
      }),
    )
    await fireEvent.press(screen.getByRole('button', { name: /Remover da comunidade/ }))
    expect(confirmar).toHaveBeenLastCalledWith(
      expect.objectContaining({
        mensagem: expect.stringContaining('Música fica sem líder.'),
      }),
    )
  })

  test('lista de pessoas: a desativada não mostra os guardados como participação', async () => {
    await renderizarTela(<TelaPessoas />, {
      papel: 'admin',
      rotas: { [`GET ${BASE}/membros`]: ok({ membros: [membro(ANA), brunoDesativado()] }) },
    })
    expect(await screen.findByText('Bruno Lima')).toBeOnTheScreen()
    expect(screen.queryByText(/Música \(líder\)/)).toBeNull()
  })

  test('página do ministério: "Desativados, guardados aqui" e tirar a liderança guardada', async () => {
    const caminho = `${BASE}/ministerios/${MUSICA}/lideres/${CARLA.vinculoId}`
    const { servidor } = await abrirMinisterio(
      'organizador',
      detalhe({
        membros: [],
        guardados: [{ vinculoId: CARLA.vinculoId, nome: 'Carla Dias', funcao: 'lider' }],
      }),
      { [`DELETE ${caminho}`]: ok({ vinculoId: CARLA.vinculoId, funcao: 'membro' }) },
    )
    expect(await screen.findByText('Desativados, guardados aqui')).toBeOnTheScreen()
    // Guardada não entra na contagem nem na lista de pessoas do ministério.
    expect(screen.getByText('1 pessoa')).toBeOnTheScreen()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Tirar a liderança de Carla Dias' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Tirar a liderança de Carla?', destrutivo: true }),
    )
    await waitFor(() => expect(pedidosPara(servidor, 'DELETE', caminho)).toHaveLength(1))
  })

  test('quem não nomeia líder não vê os guardados', async () => {
    await abrirMinisterio(
      'membro',
      detalhe({
        possoGerenciar: false,
        possoNomearLider: false,
        possoGerenciarMembros: false,
        possoCriarEncontro: false,
        guardados: [{ vinculoId: CARLA.vinculoId, nome: 'Carla Dias', funcao: 'lider' }],
      }),
    )
    expect(await screen.findByText('Bruno Lima')).toBeOnTheScreen()
    expect(screen.queryByText('Desativados, guardados aqui')).toBeNull()
  })
})

// ------------------------------------------------------------------ 8. Novo encontro no ministério

describe('8. "Marcar um encontro" do líder já vem no ministério', () => {
  async function montar(lidera: { id: string; nome: string; funcao: 'lider' }[]) {
    const rotas = Object.fromEntries(
      lidera.map((m) => [
        `GET ${BASE}/ministerios/${m.id}`,
        ok(detalhe({ id: m.id, nome: m.nome, proximosEncontros: [] })),
      ]),
    )
    await renderizarTela(
      <ProximoDoMinisterio
        comunidadeId={COMUNIDADE}
        lidera={lidera}
        semEste={null}
        fuso="America/Sao_Paulo"
        agora={new Date('2026-11-30T12:00:00.000Z')}
      />,
      { papel: 'membro', ministerios: lidera, rotas },
    )
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Marcar um encontro' }))
  }

  test('liderando um só: o Novo encontro abre nele', async () => {
    await montar(LIDER_DA_MUSICA)
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/evento/novo',
      params: { ministerio: MUSICA },
    })
  })

  test('liderando dois: a pessoa escolhe no Novo encontro', async () => {
    await montar([...LIDER_DA_MUSICA, { id: RECEPCAO, nome: 'Recepção', funcao: 'lider' }])
    expect(router.push).toHaveBeenCalledWith('/evento/novo')
  })
})

// ------------------------------------------------------------------ 9. igreja sem ministérios

describe('9. "Meus ministérios" numa igreja sem ministérios', () => {
  const vazia = { ministerios: [], euLidero: [], euParticipo: [] }

  test('para o membro, a seção não aparece (não leva a uma lista vazia)', async () => {
    await renderizarTela(<MeusMinisterios />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/ministerios`]: ok(vazia) },
    })
    await waitFor(() => expect(screen.queryByText('Meus ministérios')).toBeNull())
    expect(screen.queryByRole('button', { name: /^Ver os ministérios da igreja/ })).toBeNull()
  })

  test('para a organização, "Criar o primeiro ministério"', async () => {
    await renderizarTela(<MeusMinisterios />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/ministerios`]: ok(vazia) },
    })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: /^Criar o primeiro ministério/ }))
    expect(router.push).toHaveBeenCalledWith('/ministerios/novo')
  })

  test('com ministérios na igreja, o caminho para pedir para participar continua', async () => {
    await renderizarTela(<MeusMinisterios />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/ministerios`]: ok(LISTA) },
    })
    expect(
      await screen.findByRole('button', { name: /^Ver os ministérios da igreja/ }),
    ).toBeOnTheScreen()
  })
})

// ------------------------------------------------------------------ 10. o último líder sai

describe('10. o último líder que sai fica sabendo do que acontece', () => {
  test('frases: único líder, líder com outro líder, membro', () => {
    expect(mensagemDeSairDoMinisterio('Música', { lider: true, ultimoLider: true })).toBe(
      'Você deixa de ser líder e de organizar os encontros do ministério Música. Você é o único líder: o ministério fica sem líder, e a organização será avisada. Para voltar, fale com a organização.',
    )
    expect(mensagemDeSairDoMinisterio('Música', { lider: true, ultimoLider: false })).not.toMatch(
      /fica sem líder/,
    )
    expect(mensagemDeSairDoMinisterio('Música', { lider: false, ultimoLider: false })).toBe(
      'Você deixa de participar do ministério Música. Para voltar, toque em Quero participar.',
    )
  })

  test('na página: o único líder lê que o ministério fica sem líder', async () => {
    jest.mocked(confirmar).mockResolvedValue(false)
    await abrirMinisterio(
      'membro',
      detalhe({
        minhaFuncao: 'lider',
        lideres: [pessoa(ANA, 'lider')],
        possoGerenciar: false,
        possoNomearLider: false,
      }),
      {},
      LIDER_DA_MUSICA,
    )
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Sair do ministério' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({
        mensagem: expect.stringContaining(
          'o ministério fica sem líder, e a organização será avisada.',
        ),
      }),
    )
  })
})

// ------------------------------------------------------------------ 11. check-in sem internet

describe('11. check-in sem internet: vale a cópia do aparelho', () => {
  function porta() {
    return (
      <SoQuemPodeNoEncontro
        comunidadeId={COMUNIDADE}
        eventoId={EVENTO_ID}
        recurso="presenca"
        acao="registrar"
        negado={<Texto>Só quem organiza este encontro</Texto>}
        carregando={<Texto>Carregando o encontro</Texto>}
      >
        <Texto>Marcar quem chegou</Texto>
      </SoQuemPodeNoEncontro>
    )
  }

  async function semRede(pacoteDoMinisterio: string | null | 'sem pacote') {
    const deposito = criarDeposito()
    const p = await deposito.criar({
      contaId: 'conta-eu',
      comunidadeId: COMUNIDADE,
      vinculoId: MEU_VINCULO,
      validadeDias: 7,
    })
    if (pacoteDoMinisterio !== 'sem pacote') {
      const base = pacoteDeTeste()
      await guardarPacote(p, {
        ...base,
        evento: { ...base.evento, status: 'publicado', ministerioId: pacoteDoMinisterio },
      })
    }
    onlineManager.setOnline(false)
    await renderizarTela(<ProvedorOffline deposito={deposito}>{porta()}</ProvedorOffline>, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
    })
  }

  test('a cópia do encontro do ministério dele: o líder entra', async () => {
    await semRede(MUSICA)
    expect(await screen.findByText('Marcar quem chegou')).toBeOnTheScreen()
  })

  test('a cópia de um encontro de outro ministério: não entra', async () => {
    await semRede(RECEPCAO)
    expect(await screen.findByText('Só quem organiza este encontro')).toBeOnTheScreen()
  })

  test('sem encontro e sem cópia: quem não organiza não entra', async () => {
    await semRede('sem pacote')
    expect(await screen.findByText('Só quem organiza este encontro')).toBeOnTheScreen()
    expect(screen.queryByText('Marcar quem chegou')).toBeNull()
  })

  test('com internet, o encontro que não abre (erro) também nega', async () => {
    await renderizarTela(porta(), {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: {
        [`GET ${BASE}/eventos/${EVENTO_ID}`]: () => ({
          status: 500,
          corpo: { erro: 'interno', mensagem: 'Falhou.' },
        }),
      },
    })
    expect(await screen.findByText('Só quem organiza este encontro')).toBeOnTheScreen()
  })
})
