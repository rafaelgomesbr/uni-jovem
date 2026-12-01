import { QueryClient } from '@tanstack/react-query'
import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Text } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { relerLideranca } from '@/estado/relerLideranca'
import type { Membro } from '@/servicos/contrato'
import type {
  FrequenciaDaPessoa,
  RespostaDaFrequencia,
  ResumoDoMes,
} from '@/servicos/contratoDaFrequencia'
import type { DetalheDoMinisterio, PessoaDoMinisterio } from '@/servicos/contratoDosMinisterios'
import { BASE, COMUNIDADE, FUSO, PESSOAS, pedidosPara, renderizarTela } from '@/testes/telas'
import { compartilharTexto } from '@/utilidades/compartilhar'
import { hojeNoFuso } from '@/utilidades/datas'

import { useAtalhosDoMural } from '../../comunidade/atalhosDoMural'
import { TelaMembro } from '../../comunidade/TelaMembro'
import { TelaMinisterio } from '../../ministerios/TelaMinisterio'
import { useGruposDoMais } from '../../navegacao/mais'
import { TelaRelatorios } from '../../relatorios/TelaRelatorios'
import {
  esquecerAoSerRecusado,
  invalidarAniversariantesDeTodas,
  invalidarFrequencia,
} from '../consultas'
import { mesDaData, mesDoResumoPronto, nomeDoMes, somarMes, textoParaCompartilhar } from '../resumo'
import { TelaQuemEstaSumido } from '../TelaQuemEstaSumido'
import { TelaResumoDoMes } from '../TelaResumoDoMes'
import { textoDaFrequencia, textoDoSumido } from '../textos'

/**
 * F23: a frequência na ficha da pessoa, "Quem está sumido" e o "Resumo do mês", com quem pode e
 * quem não pode ver, os vazios e os erros em palavras.
 */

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
jest.mock('@/ui/Toast', () => ({ ...jest.requireActual('@/ui/Toast'), mostrarToast: jest.fn() }))
jest.mock('@/utilidades/compartilhar', () => ({
  ...jest.requireActual('@/utilidades/compartilhar'),
  compartilharTexto: jest.fn(async () => 'compartilhado'),
}))

const ok = (corpo: unknown) => () => ({ status: 200, corpo })
const proibido = () => ({ status: 403, corpo: { erro: 'proibido', mensagem: 'Sem permissão.' } })
const BRUNO = PESSOAS[1]!
const LOUVOR = { id: 'm1', nome: 'Louvor' }

function pessoaDoMinisterio(
  p: (typeof PESSOAS)[number],
  funcao: 'lider' | 'membro',
): PessoaDoMinisterio {
  return {
    vinculoId: p.vinculoId,
    nome: p.nome,
    papel: 'membro',
    funcao,
    desde: '2026-11-01T18:00:00.000Z',
    avatar: null,
    temFoto: false,
    fotoVersao: null,
  }
}

function detalheDoLouvor(parcial: Partial<DetalheDoMinisterio> = {}): DetalheDoMinisterio {
  return {
    id: LOUVOR.id,
    nome: LOUVOR.nome,
    descricao: null,
    areas: [],
    arquivado: false,
    arquivadoEm: null,
    versao: 1,
    lideres: [pessoaDoMinisterio(PESSOAS[0]!, 'lider')],
    membros: [],
    proximosEncontros: [],
    minhaFuncao: 'lider',
    possoGerenciar: false,
    possoNomearLider: false,
    possoGerenciarMembros: true,
    possoCriarEncontro: true,
    ...parcial,
  }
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
const rotasDosMembros = (lista: Membro[]) => ({
  [`GET ${BASE}/membros`]: ok({ membros: lista }),
})

const FREQUENCIA_DO_BRUNO: FrequenciaDaPessoa = {
  presencas: 5,
  encontrosConsiderados: 8,
  ultimaPresenca: '2026-11-12T22:00:00.000Z',
  encontros: [
    { eventoId: 'e1', titulo: 'Sábado Jovem', inicio: '2026-11-22T19:00:00.000Z', presente: false },
    {
      eventoId: 'e2',
      titulo: 'Culto de quarta',
      inicio: '2026-11-12T22:00:00.000Z',
      presente: true,
    },
  ],
}
const CAMINHO_DO_BRUNO = `${BASE}/membros/${BRUNO.vinculoId}/frequencia`

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useLocalSearchParams).mockReturnValue({})
})

describe('textos da frequência', () => {
  test('"Veio a 5 dos últimos 8 encontros. Última vez: 12/11."', () => {
    expect(textoDaFrequencia(FREQUENCIA_DO_BRUNO, FUSO)).toBe(
      'Veio a 5 dos últimos 8 encontros. Última vez: 12/11.',
    )
    expect(
      textoDaFrequencia({ ...FREQUENCIA_DO_BRUNO, presencas: 0, ultimaPresenca: null }, FUSO),
    ).toBe('Faltou aos últimos 8 encontros.')
  })

  test('a última vez de outro ano leva o ano junto ("12/11/2025")', () => {
    const agora = new Date('2026-11-30T15:00:00.000Z')
    expect(
      textoDaFrequencia(
        { ...FREQUENCIA_DO_BRUNO, ultimaPresenca: '2025-11-12T22:00:00.000Z' },
        FUSO,
        agora,
      ),
    ).toBe('Veio a 5 dos últimos 8 encontros. Última vez: 12/11/2025.')
    expect(
      textoDoSumido({ ultimaPresenca: '2025-12-20T19:00:00.000Z', encontros: 8 }, FUSO, agora),
    ).toBe('Faltou aos últimos 3 encontros. A última vez foi em 20/12/2025.')
    expect(
      textoDoSumido({ ultimaPresenca: '2026-11-01T19:00:00.000Z', encontros: 8 }, FUSO, agora),
    ).toBe('Faltou aos últimos 3 encontros. A última vez foi em 01/11.')
  })

  test('o sumido diz a última vez, ou que não veio a nenhum', () => {
    expect(textoDoSumido({ ultimaPresenca: '2026-11-01T19:00:00.000Z', encontros: 8 }, FUSO)).toBe(
      'Faltou aos últimos 3 encontros. A última vez foi em 01/11.',
    )
    expect(textoDoSumido({ ultimaPresenca: null, encontros: 8 }, FUSO)).toBe(
      'Faltou aos últimos 3 encontros. Não veio a nenhum dos últimos 8.',
    )
  })
})

describe('frequência na ficha da pessoa', () => {
  test('a organização vê o resumo e cada encontro com Veio ou Faltou; tocar abre o encontro', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ vinculoId: BRUNO.vinculoId })
    await renderizarTela(<TelaMembro />, {
      papel: 'organizador',
      rotas: {
        ...rotasDosMembros([membro(PESSOAS[0]!, { papel: 'organizador' }), membro(BRUNO)]),
        [`GET ${CAMINHO_DO_BRUNO}`]: ok(FREQUENCIA_DO_BRUNO),
      },
    })
    expect(
      await screen.findByText('Veio a 5 dos últimos 8 encontros. Última vez: 12/11.'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Frequência')).toBeOnTheScreen()
    // Texto e ícone no selo: cor nunca é o único sinal.
    expect(screen.getByText('Veio')).toBeOnTheScreen()
    expect(screen.getByText('Faltou')).toBeOnTheScreen()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: /^Culto de quarta, qui, 12\/11\. Veio$/ }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/evento/[eventoId]',
      params: { eventoId: 'e2' },
    })
  })

  test('sem encontros considerados: explica e leva à Agenda', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ vinculoId: BRUNO.vinculoId })
    await renderizarTela(<TelaMembro />, {
      papel: 'admin',
      rotas: {
        ...rotasDosMembros([membro(BRUNO)]),
        [`GET ${CAMINHO_DO_BRUNO}`]: ok({
          encontros: [],
          presencas: 0,
          encontrosConsiderados: 0,
          ultimaPresenca: null,
        }),
      },
    })
    expect(
      await screen.findByText(
        'A frequência aparece aqui quando a presença é marcada nos encontros.',
      ),
    ).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Abrir a Agenda' }))
    expect(router.push).toHaveBeenCalledWith('/agenda')
  })

  test('membro comum vendo outra pessoa: nem pede, nem mostra', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ vinculoId: BRUNO.vinculoId })
    const { servidor } = await renderizarTela(<TelaMembro />, {
      papel: 'membro',
      rotas: {
        ...rotasDosMembros([membro(BRUNO)]),
        [`GET ${CAMINHO_DO_BRUNO}`]: ok(FREQUENCIA_DO_BRUNO),
      },
    })
    expect(await screen.findByText('Bruno Lima')).toBeOnTheScreen()
    expect(screen.queryByText('Frequência')).toBeNull()
    expect(pedidosPara(servidor, 'GET', CAMINHO_DO_BRUNO)).toHaveLength(0)
  })

  test('o líder vê a frequência de quem é do ministério dele', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ vinculoId: BRUNO.vinculoId })
    await renderizarTela(<TelaMembro />, {
      papel: 'membro',
      ministerios: [{ ...LOUVOR, funcao: 'lider' }],
      rotas: {
        ...rotasDosMembros([membro(BRUNO, { ministerios: [{ ...LOUVOR, funcao: 'membro' }] })]),
        [`GET ${CAMINHO_DO_BRUNO}`]: ok(FREQUENCIA_DO_BRUNO),
      },
    })
    expect(
      await screen.findByText('Veio a 5 dos últimos 8 encontros. Última vez: 12/11.'),
    ).toBeOnTheScreen()
  })

  test('a própria pessoa vê a sua frequência; se a API recusar, a seção some sem erro', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ vinculoId: PESSOAS[0]!.vinculoId })
    const caminho = `${BASE}/membros/${PESSOAS[0]!.vinculoId}/frequencia`
    await renderizarTela(<TelaMembro />, {
      papel: 'membro',
      rotas: {
        ...rotasDosMembros([membro(PESSOAS[0]!)]),
        [`GET ${caminho}`]: ok({ ...FREQUENCIA_DO_BRUNO, presencas: 2 }),
      },
    })
    expect(await screen.findByText('Sua frequência')).toBeOnTheScreen()
    expect(
      screen.getByText('Veio a 2 dos últimos 8 encontros. Última vez: 12/11.'),
    ).toBeOnTheScreen()
  })

  test('recusa da API (403) esconde a seção', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ vinculoId: BRUNO.vinculoId })
    const { servidor } = await renderizarTela(<TelaMembro />, {
      papel: 'organizador',
      rotas: { ...rotasDosMembros([membro(BRUNO)]), [`GET ${CAMINHO_DO_BRUNO}`]: proibido },
    })
    await waitFor(() => expect(pedidosPara(servidor, 'GET', CAMINHO_DO_BRUNO)).toHaveLength(1))
    await waitFor(() => expect(screen.queryByLabelText('Carregando a frequência')).toBeNull())
    expect(screen.queryByText('Frequência')).toBeNull()
    expect(screen.queryByText(/Não deu para carregar a frequência/)).toBeNull()
  })
})

const LISTA: RespostaDaFrequencia = {
  encontrosConsiderados: 8,
  pessoas: [
    {
      vinculoId: BRUNO.vinculoId,
      nome: 'Bruno Lima',
      presencas: 2,
      encontros: 8,
      ultimaPresenca: '2026-11-01T19:00:00.000Z',
      sumida: true,
    },
    {
      vinculoId: PESSOAS[2]!.vinculoId,
      nome: 'Carla Dias',
      presencas: 7,
      encontros: 8,
      ultimaPresenca: '2026-11-22T19:00:00.000Z',
      sumida: false,
    },
  ],
}

describe('Quem está sumido', () => {
  test('lista só quem sumiu, com a última vez, e abre a ficha', async () => {
    await renderizarTela(<TelaQuemEstaSumido />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/frequencia`]: ok(LISTA) },
    })
    expect(
      await screen.findByText('Faltou aos últimos 3 encontros. A última vez foi em 01/11.'),
    ).toBeOnTheScreen()
    expect(screen.queryByText('Carla Dias')).toBeNull()
    await userEvent.setup().press(screen.getByRole('button', { name: /^Bruno Lima\./ }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/membro/[vinculoId]',
      params: { vinculoId: BRUNO.vinculoId },
    })
  })

  test('vazio: "Ninguém deixou de vir nos últimos encontros." com a ação', async () => {
    await renderizarTela(<TelaQuemEstaSumido />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/frequencia`]: ok({
          ...LISTA,
          pessoas: LISTA.pessoas.map((p) => ({ ...p, sumida: false })),
        }),
      },
    })
    expect(
      await screen.findByText('Ninguém deixou de vir nos últimos encontros.'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Quem faltar a 3 encontros seguidos aparece aqui.')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /Ver as pessoas/ })).toBeOnTheScreen()
  })

  test('403: mostra o aviso da liderança, esquece os números e relê a sessão', async () => {
    const { servidor } = await renderizarTela(<TelaQuemEstaSumido />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/frequencia`]: proibido },
    })
    expect(await screen.findByText('Esta lista é da liderança')).toBeOnTheScreen()
    // A sessão (de onde a matriz lê o papel) volta do servidor depois da recusa.
    await waitFor(() =>
      expect(pedidosPara(servidor, 'GET', '/api/v1/eu').length).toBeGreaterThanOrEqual(2),
    )
    // Sem laço: depois de um tempo, nem a sessão nem a lista continuam sendo pedidas.
    const sessoes = pedidosPara(servidor, 'GET', '/api/v1/eu').length
    await act(async () => new Promise((r) => setTimeout(r, 300)))
    expect(pedidosPara(servidor, 'GET', '/api/v1/eu')).toHaveLength(sessoes)
    expect(pedidosPara(servidor, 'GET', `${BASE}/frequencia`)).toHaveLength(1)
  })

  test('do ministério (?ministerio=): só quem participa dele', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ ministerio: LOUVOR.id })
    await renderizarTela(<TelaQuemEstaSumido />, {
      papel: 'membro',
      ministerios: [{ ...LOUVOR, funcao: 'lider' }],
      rotas: {
        [`GET ${BASE}/frequencia`]: ok({
          ...LISTA,
          pessoas: LISTA.pessoas.map((p) => ({ ...p, sumida: true })),
        }),
        [`GET ${BASE}/ministerios/${LOUVOR.id}`]: ok(
          detalheDoLouvor({ membros: [pessoaDoMinisterio(BRUNO, 'membro')] }),
        ),
      },
    })
    expect(await screen.findByText('Bruno Lima')).toBeOnTheScreen()
    expect(screen.getByText('Quem está sumido no ministério')).toBeOnTheScreen()
    expect(screen.queryByText('Carla Dias')).toBeNull()
  })

  test('o líder-membro vê; o membro comum vê o aviso, sem pedir a lista', async () => {
    const { servidor } = await renderizarTela(<TelaQuemEstaSumido />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/frequencia`]: ok(LISTA) },
    })
    expect(await screen.findByText('Esta lista é da liderança')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'GET', `${BASE}/frequencia`)).toHaveLength(0)
  })

  test('erro de rede: frase humana e "Tentar de novo"', async () => {
    await renderizarTela(<TelaQuemEstaSumido />, {
      papel: 'membro',
      ministerios: [{ ...LOUVOR, funcao: 'lider' }],
      rotas: {
        [`GET ${BASE}/frequencia`]: () => ({
          status: 500,
          corpo: { erro: 'interno', mensagem: 'Algo deu errado. Tente de novo em instantes.' },
        }),
      },
    })
    expect(await screen.findByText('Não deu para carregar a lista')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /Tentar de novo/ })).toBeOnTheScreen()
  })
})

const RESUMO: ResumoDoMes = {
  mes: '2026-10',
  encontrosRealizados: 12,
  encontrosCancelados: 1,
  presencasRegistradas: 210,
  pessoasPresentes: 40,
  pessoasQueServiram: 34,
  convocacoes: { total: 50, confirmadas: 38, recusadas: 4, semResposta: 5, pediramTroca: 3 },
  pessoasNovas: 3,
  // Mês que já passou: a API não sabe quem estava sumido naquele mês.
  sumidas: null,
  aniversariantesDoMes: 4,
  porMinisterio: [
    { ministerioId: 'm1', nome: 'Louvor', encontros: 4, presencas: 38 },
    // O Geral (encontros sem ministério) vem por último, com `ministerioId: null`.
    { ministerioId: null, nome: 'Geral', encontros: 8, presencas: 172 },
  ],
}

describe('Resumo do mês', () => {
  const hoje = hojeNoFuso(FUSO)
  const mesAtual = mesDaData(hoje)
  const anterior = somarMes(mesAtual, -1)
  const doisAtras = somarMes(mesAtual, -2)

  test('funções do mês: soma, nome e o cartão nos 7 primeiros dias', () => {
    expect(somarMes('2026-01', -1)).toBe('2025-12')
    expect(somarMes('2026-12', 1)).toBe('2027-01')
    expect(nomeDoMes('2026-11')).toBe('novembro de 2026')
    expect(mesDoResumoPronto('2026-12-03')).toBe('2026-11')
    expect(mesDoResumoPronto('2026-12-08')).toBeNull()
  })

  test('abre no mês anterior; os números em palavras, convocações e ministérios', async () => {
    const { servidor } = await renderizarTela(<TelaResumoDoMes />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/resumo`]: ok({ ...RESUMO, mes: anterior }) },
    })
    expect(await screen.findByText('encontros feitos')).toBeOnTheScreen()
    // Sem mês na rota, a API escolhe (e a tela mostra o `mes` da resposta).
    expect(pedidosPara(servidor, 'GET', `${BASE}/resumo`)[0]!.url).not.toContain('mes=')
    // Mês passado: sem a linha de sumidas e sem "Até hoje".
    expect(screen.queryByText(/sumida/)).toBeNull()
    expect(screen.queryByText('Até hoje')).toBeNull()
    // "Pediram troca" fecha a conta: 38 + 4 + 3 + 5 = 50.
    expect(screen.getByText('Pediram troca')).toBeOnTheScreen()
    expect(
      screen.getByText(nomeDoMes(anterior).replace(/^./, (c) => c.toUpperCase())),
    ).toBeOnTheScreen()
    expect(screen.getByLabelText('encontros feitos: 12')).toBeOnTheScreen()
    expect(screen.getByLabelText('pessoas serviram: 34')).toBeOnTheScreen()
    expect(screen.getByText('Recusadas')).toBeOnTheScreen()
    expect(screen.getByText('4 encontros, 38 presenças')).toBeOnTheScreen()
    expect(screen.getByText('Geral')).toBeOnTheScreen()
    expect(screen.getByText('8 encontros, 172 presenças')).toBeOnTheScreen()
  })

  test('navega de mês; no mês atual o "Próximo mês" fica travado com o motivo', async () => {
    const { servidor } = await renderizarTela(<TelaResumoDoMes />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/resumo`]: (p) => {
          const mes = new URL(p.url, 'http://teste').searchParams.get('mes') ?? anterior
          return { status: 200, corpo: { ...RESUMO, mes } }
        },
      },
    })
    await screen.findByText('encontros feitos')
    const usuario = userEvent.setup()
    await usuario.press(screen.getByRole('button', { name: /^Mês anterior/ }))
    await waitFor(() =>
      expect(servidor.pedidos.some((p) => p.url.includes(`mes=${doisAtras}`))).toBe(true),
    )
    await usuario.press(screen.getByRole('button', { name: /^Próximo mês/ }))
    await usuario.press(screen.getByRole('button', { name: /^Próximo mês/ }))
    await waitFor(() =>
      expect(servidor.pedidos.some((p) => p.url.includes(`mes=${mesAtual}`))).toBe(true),
    )
    const proximo = await screen.findByRole('button', { name: 'Próximo mês' })
    expect(proximo).toBeDisabled()
    const motivo = 'Este é o mês atual. O próximo ainda não começou.'
    // O motivo não fica mais escrito embaixo do botão: vai para o leitor de tela como dica e
    // aparece na folha do "Por quê?" ao lado (pedido do dono, 01/12/2026).
    expect(proximo.props.accessibilityHint).toBe(motivo)
    expect(screen.queryByText(motivo)).toBeNull()
    expect(screen.queryByRole('button', { name: /^Por quê\? Mês anterior/ })).toBeNull()
    await usuario.press(
      screen.getByRole('button', { name: 'Por quê? Próximo mês não funciona agora' }),
    )
    expect(await screen.findByText(motivo)).toBeOnTheScreen()
    expect(screen.getByText('Por que "Próximo mês" não funciona agora?')).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Entendi' }))
    await waitFor(() => expect(screen.queryByText(motivo)).toBeNull())
  })

  test('Compartilhar manda só números (nenhum nome de pessoa)', async () => {
    await renderizarTela(<TelaResumoDoMes />, {
      papel: 'admin',
      rotas: { [`GET ${BASE}/resumo`]: ok({ ...RESUMO, mes: anterior }) },
    })
    await screen.findByText('encontros feitos')
    await userEvent
      .setup()
      .press(
        screen.getByRole('button', { name: `Compartilhar o resumo de ${nomeDoMes(anterior)}` }),
      )
    expect(compartilharTexto).toHaveBeenCalledTimes(1)
    const texto = jest.mocked(compartilharTexto).mock.calls[0]![0]
    expect(texto).toContain('12 encontros feitos')
    expect(texto).toContain('34 pessoas serviram')
    expect(texto).toContain('38 confirmadas, 4 recusadas, 3 pediram troca, 5 sem resposta')
    expect(texto).not.toContain('sumida')
    expect(texto).not.toContain('até hoje')
    for (const p of PESSOAS) expect(texto).not.toContain(p.nome)
    expect(texto).not.toContain('Ana')
    // A última linha leva às lojas, para quem recebe e ainda não tem o app.
    expect(texto.split('\n').at(-1)).toMatch(/^Baixe o app: .*\/baixar$/)
  })

  test('o texto de compartilhar não tem nome de pessoa nem quando há ministérios', () => {
    const texto = textoParaCompartilhar(RESUMO, 'Jovens Centro', false)
    expect(texto.startsWith('Resumo de outubro de 2026: Jovens Centro')).toBe(true)
    expect(texto).toContain('Louvor: 4 encontros, 38 presenças')
    expect(texto).toContain('Geral: 8 encontros, 172 presenças')
  })

  test('o Geral sem encontros some do texto (e da tela)', async () => {
    const semGeral: ResumoDoMes = {
      ...RESUMO,
      mes: anterior,
      porMinisterio: [
        { ministerioId: 'm1', nome: 'Louvor', encontros: 4, presencas: 38 },
        { ministerioId: null, nome: 'Geral', encontros: 0, presencas: 0 },
      ],
    }
    expect(textoParaCompartilhar(semGeral, 'Jovens Centro', false)).not.toContain('Geral')
    await renderizarTela(<TelaResumoDoMes />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/resumo`]: ok(semGeral) },
    })
    expect(await screen.findByText('Louvor')).toBeOnTheScreen()
    expect(screen.queryByText('Geral')).toBeNull()
  })

  test('mês atual: "Até hoje", "pessoas sumidas hoje" e o texto diz "(até hoje)"', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ mes: mesAtual })
    await renderizarTela(<TelaResumoDoMes />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/resumo`]: ok({ ...RESUMO, mes: mesAtual, sumidas: 2 }) },
    })
    expect(await screen.findByText('Até hoje')).toBeOnTheScreen()
    expect(screen.getByLabelText('pessoas sumidas hoje: 2')).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: /^Compartilhar/ }))
    const texto = jest.mocked(compartilharTexto).mock.calls[0]![0]
    expect(texto).toContain(`Resumo de ${nomeDoMes(mesAtual)} (até hoje)`)
    expect(texto).toContain('2 pessoas sumidas hoje')
    expect(texto).toContain('3 pediram troca')
  })

  test('comunidade criada neste mês: a API manda o mês atual e a tela mostra ele', async () => {
    await renderizarTela(<TelaResumoDoMes />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/resumo`]: ok({
          ...RESUMO,
          mes: mesAtual,
          primeiroMes: mesAtual,
          sumidas: 0,
        }),
      },
    })
    expect(await screen.findByText('Até hoje')).toBeOnTheScreen()
    expect(
      screen.getByText(nomeDoMes(mesAtual).replace(/^./, (c) => c.toUpperCase())),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Mês anterior' })).toBeDisabled()
  })

  test('"Mês anterior" trava no primeiro mês, com o motivo para o leitor de tela', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ mes: anterior })
    await renderizarTela(<TelaResumoDoMes />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/resumo`]: ok({ ...RESUMO, mes: anterior, primeiroMes: anterior }),
      },
    })
    await screen.findByText('encontros feitos')
    const botao = screen.getByRole('button', { name: 'Mês anterior' })
    expect(botao).toBeDisabled()
    const motivo = `A comunidade começou a usar o app em ${nomeDoMes(anterior)}. Não há números antes disso.`
    expect(botao.props.accessibilityHint).toBe(motivo)
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Por quê? Mês anterior não funciona agora' }))
    expect(await screen.findByText(motivo)).toBeOnTheScreen()
  })

  test('mês fora do alcance (400): diz em palavras e oferece o mês mais recente', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ mes: doisAtras })
    const { servidor } = await renderizarTela(<TelaResumoDoMes />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/resumo`]: (p) =>
          p.url.includes('mes=')
            ? {
                status: 400,
                corpo: { erro: 'mes_antes_da_comunidade', mensagem: 'Mês antes da comunidade.' },
              }
            : { status: 200, corpo: { ...RESUMO, mes: anterior } },
      },
    })
    expect(await screen.findByText('Não há resumo deste mês')).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: /Ver o mês mais recente/ }))
    expect(await screen.findByText('encontros feitos')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'GET', `${BASE}/resumo`).at(-1)!.url).not.toContain('mes=')
  })

  test('rota do resumo ausente (404): "ainda não está disponível", não "é da organização"', async () => {
    await renderizarTela(<TelaResumoDoMes />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/resumo`]: () => ({
          status: 404,
          corpo: { erro: 'nao_encontrado', mensagem: 'Não encontrado.' },
        }),
      },
    })
    expect(await screen.findByText('O resumo ainda não está disponível')).toBeOnTheScreen()
    expect(screen.getByText('Tente mais tarde.')).toBeOnTheScreen()
    expect(screen.queryByText('O resumo do mês é da organização')).toBeNull()
  })

  test('mês sem encontros: "Nenhum encontro neste mês" e Compartilhar travado', async () => {
    await renderizarTela(<TelaResumoDoMes />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/resumo`]: ok({
          ...RESUMO,
          encontrosRealizados: 0,
          encontrosCancelados: 0,
          porMinisterio: [],
        }),
      },
    })
    expect(await screen.findByText('Nenhum encontro neste mês')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /^Compartilhar/ })).toBeDisabled()
  })

  test('erro: frase humana com "Tentar de novo"', async () => {
    await renderizarTela(<TelaResumoDoMes />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/resumo`]: () => ({
          status: 500,
          corpo: { erro: 'interno', mensagem: 'Algo deu errado. Tente de novo em instantes.' },
        }),
      },
    })
    expect(await screen.findByText('Não deu para montar o resumo')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /Tentar de novo/ })).toBeOnTheScreen()
  })

  test('membro não vê o resumo, nem pede', async () => {
    const { servidor } = await renderizarTela(<TelaResumoDoMes />, {
      papel: 'membro',
      ministerios: [{ ...LOUVOR, funcao: 'lider' }],
      rotas: { [`GET ${BASE}/resumo`]: ok(RESUMO) },
    })
    expect(await screen.findByText('O resumo do mês é da organização')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'GET', `${BASE}/resumo`)).toHaveLength(0)
  })

  test('mês na rota: abre nele', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ mes: doisAtras })
    const { servidor } = await renderizarTela(<TelaResumoDoMes />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/resumo`]: ok(RESUMO) },
    })
    await screen.findByText('encontros feitos')
    expect(pedidosPara(servidor, 'GET', `${BASE}/resumo`)[0]!.url).toContain(`mes=${doisAtras}`)
  })
})

describe('entradas em Relatórios', () => {
  test('a organização vê "Resumo do mês" e "Quem está sumido"', async () => {
    await renderizarTela(<TelaRelatorios />, { papel: 'organizador' })
    await userEvent.setup().press(await screen.findByRole('button', { name: /^Resumo do mês/ }))
    expect(router.push).toHaveBeenCalledWith('/resumo-do-mes')
    await userEvent.setup().press(screen.getByRole('button', { name: /^Quem está sumido/ }))
    expect(router.push).toHaveBeenCalledWith('/quem-esta-sumido')
  })
})

/** Os rótulos de "Mais" (aba Comunidade) e da barra lateral da web, para conferir o caminho fixo. */
function RotulosDoMais() {
  const { mais } = useAtalhosDoMural(true)
  const grupos = useGruposDoMais()
  const daWeb = grupos.flatMap((g) => g.itens.map((i) => i.rotulo))
  return (
    <>
      <Text>{`mais: ${mais.map((m) => m.rotulo).join(' | ')}`}</Text>
      <Text>{`web: ${daWeb.join(' | ')}`}</Text>
    </>
  )
}

describe('caminho fixo para "Quem está sumido"', () => {
  test('líder de ministério: a linha está em "Mais" (e na barra da web)', async () => {
    await renderizarTela(<RotulosDoMais />, {
      papel: 'membro',
      ministerios: [{ ...LOUVOR, funcao: 'lider' }],
    })
    expect(await screen.findByText(/^mais: .*Quem está sumido/)).toBeOnTheScreen()
    expect(screen.getByText(/^web: .*Quem está sumido/)).toBeOnTheScreen()
  })

  test('membro comum: a linha não aparece', async () => {
    await renderizarTela(<RotulosDoMais />, { papel: 'membro' })
    expect(await screen.findByText(/^mais: .*Louvor/)).toBeOnTheScreen()
    expect(screen.queryByText(/Quem está sumido/)).toBeNull()
  })

  test('na página do ministério, quem lidera abre a lista filtrada por ele', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ ministerioId: LOUVOR.id })
    await renderizarTela(<TelaMinisterio />, {
      papel: 'membro',
      ministerios: [{ ...LOUVOR, funcao: 'lider' }],
      rotas: { [`GET ${BASE}/ministerios/${LOUVOR.id}`]: ok(detalheDoLouvor()) },
    })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: /^Quem está sumido no ministério/ }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/quem-esta-sumido',
      params: { ministerio: LOUVOR.id },
    })
  })

  test('na página do ministério, quem só participa não vê a linha', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ ministerioId: LOUVOR.id })
    await renderizarTela(<TelaMinisterio />, {
      papel: 'membro',
      ministerios: [{ ...LOUVOR, funcao: 'membro' }],
      rotas: {
        [`GET ${BASE}/ministerios/${LOUVOR.id}`]: ok(
          detalheDoLouvor({ minhaFuncao: 'membro', possoGerenciarMembros: false }),
        ),
      },
    })
    expect(await screen.findByText('Pessoas do ministério')).toBeOnTheScreen()
    expect(screen.queryByText('Quem está sumido no ministério')).toBeNull()
  })
})

describe('o que volta do servidor', () => {
  const OUTRA = '99999999-9999-4999-8999-999999999999'
  function cacheCheio() {
    const consultas = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } })
    const chaves = {
      frequencia: CHAVES.frequencia(COMUNIDADE),
      daPessoa: CHAVES.frequenciaDaPessoa(COMUNIDADE, BRUNO.vinculoId),
      resumo: CHAVES.resumoDoMes(COMUNIDADE, '2026-10'),
      resumoPadrao: CHAVES.resumoDoMes(COMUNIDADE, 'padrao'),
      aniversariantes: CHAVES.aniversariantes(COMUNIDADE),
      aniversariantesDaOutra: CHAVES.aniversariantes(OUTRA),
      inicio: CHAVES.inicio(COMUNIDADE),
    }
    for (const chave of Object.values(chaves)) consultas.setQueryData(chave, { qualquer: 1 })
    const invalidada = (chave: readonly unknown[]) =>
      consultas.getQueryState(chave)?.isInvalidated ?? false
    return { consultas, chaves, invalidada }
  }

  test('presença marcada: a frequência (lista e ficha) e os resumos do mês', async () => {
    const { consultas, chaves, invalidada } = cacheCheio()
    await invalidarFrequencia(consultas, COMUNIDADE)
    expect(invalidada(chaves.frequencia)).toBe(true)
    expect(invalidada(chaves.daPessoa)).toBe(true)
    expect(invalidada(chaves.resumo)).toBe(true)
    expect(invalidada(chaves.resumoPadrao)).toBe(true)
    expect(invalidada(chaves.inicio)).toBe(false)
  })

  test('aniversário salvo ou tirado: os aniversariantes de TODAS as comunidades', async () => {
    const { consultas, chaves, invalidada } = cacheCheio()
    await invalidarAniversariantesDeTodas(consultas)
    expect(invalidada(chaves.aniversariantes)).toBe(true)
    expect(invalidada(chaves.aniversariantesDaOutra)).toBe(true)
    expect(invalidada(chaves.frequencia)).toBe(false)
  })

  test('liderança relida: a frequência e o resumo daquela comunidade também', async () => {
    const { consultas, chaves, invalidada } = cacheCheio()
    await relerLideranca(consultas, [COMUNIDADE])
    expect(invalidada(chaves.frequencia)).toBe(true)
    expect(invalidada(chaves.resumo)).toBe(true)
  })

  test('403: os números guardados saem e a sessão é marcada para reler', async () => {
    const { consultas, chaves, invalidada } = cacheCheio()
    consultas.setQueryData(CHAVES.eu, { qualquer: 1 })
    await esquecerAoSerRecusado(consultas, COMUNIDADE)
    // Sem ninguém olhando (inativas), saem do aparelho.
    expect(consultas.getQueryData(chaves.frequencia)).toBeUndefined()
    expect(consultas.getQueryData(chaves.resumo)).toBeUndefined()
    expect(invalidada(CHAVES.eu)).toBe(true)
    expect(consultas.getQueryData(chaves.aniversariantes)).toBeDefined()
  })
})
