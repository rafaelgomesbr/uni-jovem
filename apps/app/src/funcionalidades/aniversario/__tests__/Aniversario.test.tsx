import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import type { Papel } from '@uj/dominio'
import { router } from 'expo-router'

import { CHAVES } from '@/estado/clienteDeConsulta'
import type { Rota } from '@/testes/dubles'
import { inicioComMomento, momentoDeTeste } from '@/testes/momento'
import {
  BASE,
  COMUNIDADE,
  FUSO,
  pedidosPara,
  renderizarTela,
  respostaEu,
  type MinisteriosDaPessoa,
} from '@/testes/telas'
import type { AniversarioDaConta } from '@/servicos/contratoDaFrequencia'
import { diaDaSemana, hojeNoFuso, NOMES_DOS_DIAS, somarDias } from '@/utilidades/datas'
import { reiniciarAcordeoesDaSessao } from '@/ui/Acordeao'
import { mostrarToast } from '@/ui/Toast'
import {
  confirmarAgora,
  desfazerAgora,
  haDesfazerPendente,
  mostrarDesfazer,
} from '@/ui/ToastComDesfazer'

import { reiniciarRespostas } from '../../escalas/respostasOtimistas'
import { reiniciarEncantosParaTestes } from '../../inicio/encantos'
import { TelaInicio } from '../../inicio/TelaInicio'
import { TelaEditarPerfil } from '../../perfil/TelaEditarPerfil'
import { deveLembrarDoAniversario, quandoFazAniversario } from '../aniversario'
import { ajusteDoDia } from '../SecaoDoAniversario'

/**
 * F23: o aniversário no perfil (salvar e tirar), os aniversariantes da semana no Início (com o selo
 * de hoje), o lembrete discreto e as entradas da liderança no Início (sumidos e resumo do mês)
 * só para quem pode.
 */

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
}))
jest.mock('@/ui/Toast', () => ({ ...jest.requireActual('@/ui/Toast'), mostrarToast: jest.fn() }))
// O Desfazer é de verdade (`confirmarAgora`, `desfazerAgora`); o espião só lê o pedido.
jest.mock('@/ui/ToastComDesfazer', () => {
  const real = jest.requireActual('@/ui/ToastComDesfazer')
  return { ...real, mostrarDesfazer: jest.fn(real.mostrarDesfazer) }
})

const ok = (corpo: unknown) => () => ({ status: 200, corpo })

/** Mês e Dia são campos que abrem a lista numa folha; escolher fecha a folha (pedido de 01/12/2026). */
async function escolher(
  usuario: ReturnType<typeof userEvent.setup>,
  campo: 'Mês' | 'Dia',
  opcao: string,
) {
  await usuario.press(await screen.findByRole('button', { name: new RegExp(`^${campo}: `) }))
  await usuario.press(await screen.findByRole('radio', { name: opcao }))
  await waitFor(() => expect(screen.queryByRole('radio', { name: opcao })).toBeNull())
}
const cofre = (jest.requireMock('expo-secure-store') as { __cofre: Map<string, string> }).__cofre

function eu(
  papel: Papel,
  aniversario: AniversarioDaConta | null | undefined,
  ministerios: MinisteriosDaPessoa = [],
) {
  const r = respostaEu(papel, ministerios)
  return {
    ...r,
    conta: { ...r.conta, ...(aniversario !== undefined ? { aniversario } : {}) },
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  cofre.clear()
  reiniciarEncantosParaTestes()
  reiniciarAcordeoesDaSessao()
  reiniciarRespostas()
})

afterEach(() => {
  // Nenhuma espera de Desfazer vaza de um teste para o outro.
  if (haDesfazerPendente()) desfazerAgora()
})

/** "Sábado, 6/12" de uma data local, como a tela escreve. */
function diaComData(data: string): string {
  const nome = (NOMES_DOS_DIAS[diaDaSemana(data)] ?? '').replace('-feira', '')
  const [, m, d] = data.split('-').map(Number)
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}, ${d}/${m}`
}

describe('funções do aniversário', () => {
  test('com `data`, a conta é entre ela e a data local de hoje (o `emDias` não manda)', () => {
    // `emDias` de outra consulta, desatualizado: quem manda é a `data`.
    const a = { dia: 5, mes: 12, emDias: 4, ehHoje: false }
    expect(quandoFazAniversario({ ...a, data: '2026-12-05' }, '2026-12-05')).toBe('Hoje')
    expect(quandoFazAniversario({ ...a, data: '2026-12-05' }, '2026-12-04')).toBe('Amanhã')
    expect(quandoFazAniversario({ ...a, data: '2026-12-05' }, '2026-12-03')).toBe('Sábado, 5/12')
    // 29/02 num ano que não é bissexto: a API manda 28/02, e é isso que aparece.
    expect(
      quandoFazAniversario(
        { dia: 29, mes: 2, emDias: 3, ehHoje: false, data: '2027-02-28' },
        '2027-02-25',
      ),
    ).toBe('Domingo, 28/2')
  })

  test('"Hoje", "Amanhã" e o dia da semana com a data', () => {
    // 03/12/2026 é uma quinta-feira.
    expect(quandoFazAniversario({ dia: 3, mes: 12, emDias: 0, ehHoje: true }, '2026-12-03')).toBe(
      'Hoje',
    )
    expect(quandoFazAniversario({ dia: 4, mes: 12, emDias: 1, ehHoje: false }, '2026-12-03')).toBe(
      'Amanhã',
    )
    expect(quandoFazAniversario({ dia: 5, mes: 12, emDias: 2, ehHoje: false }, '2026-12-03')).toBe(
      'Sábado, 5/12',
    )
    expect(quandoFazAniversario({ dia: 7, mes: 12, emDias: 4, ehHoje: false }, '2026-12-03')).toBe(
      'Segunda, 7/12',
    )
  })

  test('o lembrete volta só depois de uma semana', () => {
    const agora = Date.parse('2026-12-03T12:00:00Z')
    expect(deveLembrarDoAniversario(null, agora)).toBe(true)
    expect(deveLembrarDoAniversario(agora - 6 * 86_400_000, agora)).toBe(false)
    expect(deveLembrarDoAniversario(agora - 7 * 86_400_000, agora)).toBe(true)
  })
})

describe('aniversário em Editar perfil', () => {
  test('escolher mês e dia (sem digitar): "Mostrar" nasce DESLIGADO e a pessoa liga', async () => {
    const { servidor, consultas } = await renderizarTela(<TelaEditarPerfil />, {
      rotas: {
        'GET /api/v1/eu': ok(eu('membro', null)),
        'PATCH /api/v1/eu': ok({}),
      },
    })
    expect(await screen.findByText('Só o dia e o mês. Ninguém vê sua idade.')).toBeOnTheScreen()
    // Nada escolhido ainda: o Salvar fica travado e não há "Tirar".
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Tirar meu aniversário' })).toBeNull()
    // Os aniversariantes de outra comunidade, já no aparelho: voltam do servidor depois de salvar.
    const outra = CHAVES.aniversariantes('outra-comunidade')
    consultas.setQueryData(outra, { aniversariantes: [] })

    const usuario = userEvent.setup()
    // Sem as pílulas: dois campos, e o Dia só depois do mês.
    expect(screen.queryByRole('button', { name: /^Dia: / })).toBeNull()
    expect(screen.getByRole('button', { name: 'Mês: nada escolhido' })).toBeOnTheScreen()
    await escolher(usuario, 'Mês', 'Dezembro')
    expect(screen.getByRole('button', { name: 'Mês: Dezembro' })).toBeOnTheScreen()
    await escolher(usuario, 'Dia', '6')
    expect(screen.getByRole('button', { name: 'Dia: 6' })).toBeOnTheScreen()
    expect(screen.getByText('Seu aniversário: 6 de dezembro.')).toBeOnTheScreen()
    const interruptor = screen.getByRole('switch', { name: /Mostrar para as minhas comunidades/ })
    expect(interruptor).not.toBeChecked()
    // O que ligar faz, escrito ao lado (não só na cor do interruptor).
    expect(
      screen.getByText(
        'Desligado, só você vê. Ligado, as pessoas das suas comunidades veem o dia e o mês.',
      ),
    ).toBeOnTheScreen()
    await usuario.press(interruptor)
    expect(
      screen.getByText(
        'Ligado, as pessoas das suas comunidades veem o dia e o mês. Aparece em Aniversariantes da semana, no Início.',
      ),
    ).toBeOnTheScreen()

    await usuario.press(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')[0]!.corpo).toEqual({
      aniversario: { dia: 6, mes: 12, mostrar: true },
    })
    expect(mostrarToast).toHaveBeenCalledWith({ texto: 'Dados salvos' })
    await waitFor(() => expect(consultas.getQueryState(outra)?.isInvalidated).toBe(true))
  })

  test('sem ligar o "Mostrar", salva só para a pessoa (mostrar: false)', async () => {
    const { servidor } = await renderizarTela(<TelaEditarPerfil />, {
      rotas: { 'GET /api/v1/eu': ok(eu('membro', null)), 'PATCH /api/v1/eu': ok({}) },
    })
    const usuario = userEvent.setup()
    await escolher(usuario, 'Mês', 'Dezembro')
    await escolher(usuario, 'Dia', '6')
    await usuario.press(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')[0]!.corpo).toEqual({
      aniversario: { dia: 6, mes: 12, mostrar: false },
    })
  })

  test('desligar "Mostrar" vai junto no Salvar', async () => {
    const { servidor } = await renderizarTela(<TelaEditarPerfil />, {
      rotas: {
        'GET /api/v1/eu': ok(eu('membro', { dia: 6, mes: 12, mostrar: true })),
        'PATCH /api/v1/eu': ok({}),
      },
    })
    const usuario = userEvent.setup()
    await usuario.press(
      await screen.findByRole('switch', { name: /Mostrar para as minhas comunidades/ }),
    )
    await usuario.press(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')[0]!.corpo).toEqual({
      aniversario: { dia: 6, mes: 12, mostrar: false },
    })
  })

  test('só o mês escolhido: Salvar pede o dia, sem mandar nada', async () => {
    const { servidor } = await renderizarTela(<TelaEditarPerfil />, {
      rotas: { 'GET /api/v1/eu': ok(eu('membro', null)), 'PATCH /api/v1/eu': ok({}) },
    })
    const usuario = userEvent.setup()
    await escolher(usuario, 'Mês', 'Março')
    await usuario.press(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Escolha também o dia do aniversário.')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')).toHaveLength(0)
  })

  test('trocar para um mês sem o dia escolhido leva ao último dia e avisa, escrito', async () => {
    const { servidor } = await renderizarTela(<TelaEditarPerfil />, {
      rotas: { 'GET /api/v1/eu': ok(eu('membro', null)), 'PATCH /api/v1/eu': ok({}) },
    })
    const usuario = userEvent.setup()
    await escolher(usuario, 'Mês', 'Março')
    await usuario.press(screen.getByRole('button', { name: /^Dia: / }))
    // Março tem 31 dias na lista; abril, 30; fevereiro, 29.
    expect(await screen.findByRole('radio', { name: '31' })).toBeOnTheScreen()
    await usuario.press(screen.getByRole('radio', { name: '31' }))
    await escolher(usuario, 'Mês', 'Abril')
    expect(screen.getByRole('button', { name: 'Dia: 30' })).toBeOnTheScreen()
    expect(screen.getByText('Abril não tem dia 31. O dia mudou para 30.')).toBeOnTheScreen()
    expect(screen.getByText('Seu aniversário: 30 de abril.')).toBeOnTheScreen()
    // Escolher o dia de novo tira o aviso.
    await escolher(usuario, 'Dia', '12')
    expect(screen.queryByText(/não tem dia/)).toBeNull()
    expect(screen.getByText('Seu aniversário: 12 de abril.')).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')[0]!.corpo).toEqual({
      aniversario: { dia: 12, mes: 4, mostrar: false },
    })
  })

  test('o ajuste do dia: cabe, não cabe e fevereiro com 29', () => {
    expect(ajusteDoDia(null, 4)).toEqual({ dia: null, aviso: null })
    expect(ajusteDoDia(30, 4)).toEqual({ dia: 30, aviso: null })
    expect(ajusteDoDia(31, 4)).toEqual({
      dia: 30,
      aviso: 'Abril não tem dia 31. O dia mudou para 30.',
    })
    expect(ajusteDoDia(29, 2)).toEqual({ dia: 29, aviso: null })
    expect(ajusteDoDia(30, 2)).toEqual({
      dia: 29,
      aviso: 'Fevereiro não tem dia 30. O dia mudou para 29.',
    })
  })

  test('"Tirar meu aniversário": some da tela, com Desfazer; o PATCH vai no fim da contagem', async () => {
    let salvo: AniversarioDaConta | null = { dia: 6, mes: 12, mostrar: true }
    const { servidor, consultas } = await renderizarTela(<TelaEditarPerfil />, {
      rotas: {
        'GET /api/v1/eu': () => ({ status: 200, corpo: eu('membro', salvo) }),
        'PATCH /api/v1/eu': () => {
          salvo = null
          return { status: 200, corpo: {} }
        },
      },
    })
    expect(await screen.findByText('Seu aniversário: 6 de dezembro.')).toBeOnTheScreen()
    const daComunidade = CHAVES.aniversariantes(COMUNIDADE)
    consultas.setQueryData(daComunidade, { aniversariantes: [] })
    await userEvent.setup().press(screen.getByRole('button', { name: 'Tirar meu aniversário' }))
    expect(mostrarDesfazer).toHaveBeenCalledWith(
      expect.objectContaining({ texto: 'Tirando seu aniversário. Ninguém mais vai ver.' }),
    )
    expect(screen.queryByText('Seu aniversário: 6 de dezembro.')).toBeNull()
    expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')).toHaveLength(0)
    await act(async () => confirmarAgora())
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')[0]!.corpo).toEqual({ aniversario: null })
    // A pessoa não se vê mais na lista de aniversariantes: a lista volta do servidor.
    await waitFor(() => expect(consultas.getQueryState(daComunidade)?.isInvalidated).toBe(true))
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Tirar meu aniversário' })).toBeNull(),
    )
  })

  test('"Desfazer" devolve o aniversário que havia, sem mandar nada', async () => {
    const { servidor } = await renderizarTela(<TelaEditarPerfil />, {
      rotas: {
        'GET /api/v1/eu': ok(eu('membro', { dia: 6, mes: 12, mostrar: false })),
        'PATCH /api/v1/eu': ok({}),
      },
    })
    expect(await screen.findByText('Seu aniversário: 6 de dezembro.')).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Tirar meu aniversário' }))
    expect(screen.queryByText('Seu aniversário: 6 de dezembro.')).toBeNull()
    await act(async () => desfazerAgora())
    expect(await screen.findByText('Seu aniversário: 6 de dezembro.')).toBeOnTheScreen()
    expect(
      screen.getByRole('switch', { name: /Mostrar para as minhas comunidades/ }),
    ).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Tirar meu aniversário' })).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu')).toHaveLength(0)
  })

  test('API que ainda não conhece o aniversário: a seção não aparece', async () => {
    await renderizarTela(<TelaEditarPerfil />, {
      rotas: { 'GET /api/v1/eu': ok(eu('membro', undefined)) },
    })
    expect(await screen.findByText('Nome')).toBeOnTheScreen()
    expect(screen.queryByText('Só o dia e o mês. Ninguém vê sua idade.')).toBeNull()
  })
})

// Quinta-feira, 03/12/2026, meio-dia em São Paulo: dentro dos 7 primeiros dias do mês.
const AGORA = '2026-12-03T15:00:00.000Z'

function inicio(
  papel: Papel,
  {
    aniversario = { dia: 1, mes: 1, mostrar: true },
    ministerios = [],
    agora = AGORA,
    rotas = {},
  }: {
    aniversario?: AniversarioDaConta | null | undefined
    ministerios?: MinisteriosDaPessoa
    agora?: string
    rotas?: Record<string, Rota>
  } = {},
) {
  return renderizarTela(<TelaInicio />, {
    papel,
    ministerios,
    rotas: {
      'GET /api/v1/eu': ok(eu(papel, aniversario, ministerios)),
      [`GET ${BASE}/inicio`]: ok(inicioComMomento(momentoDeTeste({ agora }))),
      ...rotas,
    },
  })
}

const ANIVERSARIANTES = {
  aniversariantes: [
    { vinculoId: 'v2', nome: 'Bruno Lima', dia: 5, mes: 12, ehHoje: false, emDias: 2 },
    { vinculoId: 'v3', nome: 'Carla Dias', dia: 3, mes: 12, ehHoje: true, emDias: 0 },
  ],
}

describe('Aniversariantes da semana no Início', () => {
  test('com `data`: "Hoje", "Amanhã" e o dia da semana pela data local de hoje', async () => {
    // O cartão do Início diz outro dia (03/12): a `data` é comparada com hoje, não com ele.
    const hoje = hojeNoFuso(FUSO)
    const daqui3 = somarDias(hoje, 3)
    await inicio('membro', {
      rotas: {
        [`GET ${BASE}/aniversariantes`]: ok({
          aniversariantes: [
            {
              vinculoId: 'v4',
              nome: 'Davi Reis',
              dia: 1,
              mes: 1,
              ehHoje: false,
              emDias: 3,
              data: daqui3,
            },
            {
              vinculoId: 'v2',
              nome: 'Bruno Lima',
              dia: 1,
              mes: 1,
              ehHoje: false,
              emDias: 0,
              data: somarDias(hoje, 1),
            },
            {
              vinculoId: 'v3',
              nome: 'Carla Dias',
              dia: 1,
              mes: 1,
              ehHoje: false,
              emDias: 5,
              data: hoje,
            },
            // Consulta guardada de ontem: quem já passou sai.
            {
              vinculoId: 'v5',
              nome: 'Eva Melo',
              dia: 1,
              mes: 1,
              ehHoje: true,
              emDias: 0,
              data: somarDias(hoje, -1),
            },
          ],
        }),
      },
    })
    expect(await screen.findByLabelText('Carla Dias faz aniversário hoje')).toBeOnTheScreen()
    expect(screen.getByLabelText('Bruno Lima faz aniversário: Amanhã')).toBeOnTheScreen()
    expect(screen.getByText(diaComData(daqui3))).toBeOnTheScreen()
    expect(screen.queryByText('Eva Melo')).toBeNull()
    const arvore = JSON.stringify(screen.toJSON())
    expect(arvore.indexOf('Carla Dias')).toBeLessThan(arvore.indexOf('Bruno Lima'))
    expect(arvore.indexOf('Bruno Lima')).toBeLessThan(arvore.indexOf('Davi Reis'))
  })

  test('sem `data` (API anterior): nome e quando, o de hoje com o selo "Hoje", sem WhatsApp', async () => {
    await inicio('membro', {
      rotas: { [`GET ${BASE}/aniversariantes`]: ok(ANIVERSARIANTES) },
    })
    expect(await screen.findByText('Aniversariantes da semana')).toBeOnTheScreen()
    expect(screen.getByLabelText('Carla Dias faz aniversário hoje')).toBeOnTheScreen()
    expect(screen.getByText('Hoje')).toBeOnTheScreen()
    expect(screen.getByText('Sábado, 5/12')).toBeOnTheScreen()
    // Hoje vem primeiro.
    const arvore = JSON.stringify(screen.toJSON())
    expect(arvore.indexOf('Carla Dias')).toBeLessThan(arvore.indexOf('Bruno Lima'))
    expect(screen.queryByText(/WhatsApp/)).toBeNull()
  })

  test('sem ninguém (ou sem a rota): o bloco não aparece', async () => {
    const { servidor } = await inicio('membro', {
      rotas: { [`GET ${BASE}/aniversariantes`]: ok({ aniversariantes: [] }) },
    })
    await screen.findByText('Sábado Jovem')
    await waitFor(() =>
      expect(pedidosPara(servidor, 'GET', `${BASE}/aniversariantes`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'GET', `${BASE}/aniversariantes`)[0]!.url).toContain('dias=7')
    expect(screen.queryByText('Aniversariantes da semana')).toBeNull()
  })

  test('quem não preencheu vê o lembrete com só dois botões e a dica de onde pôr depois', async () => {
    const primeira = await inicio('membro', { aniversario: null })
    expect(
      await screen.findByText('Quer que a comunidade lembre do seu aniversário?'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Se preferir, dá para pôr depois em Editar perfil.')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Pôr meu aniversário' })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Agora não' })).toBeOnTheScreen()
    expect(screen.queryByText('Não quero informar')).toBeNull()
    await primeira.unmount()

    // Ignorado (nenhum botão), ele não volta na mesma semana.
    await inicio('membro', { aniversario: null })
    await screen.findByText('Sábado Jovem')
    await waitFor(() => expect(cofre.size).toBeGreaterThan(0))
    expect(screen.queryByText('Quer que a comunidade lembre do seu aniversário?')).toBeNull()
  })

  test('"Agora não": o lembrete não volta mais neste aparelho para esta conta', async () => {
    const primeira = await inicio('membro', { aniversario: null })
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Agora não' }))
    expect(screen.queryByText('Quer que a comunidade lembre do seu aniversário?')).toBeNull()
    await primeira.unmount()

    const recusa = [...cofre.keys()].find((c) => c.startsWith('uj.aniversario.lembrete.recusado.'))
    expect(recusa).toBeDefined()
    // Mesmo passada a semana (a data da última vez apagada), ele não volta.
    for (const chave of [...cofre.keys()]) if (chave !== recusa) cofre.delete(chave)
    await inicio('membro', { aniversario: null })
    await screen.findByText('Sábado Jovem')
    await waitFor(() => expect(cofre.has(recusa!)).toBe(true))
    // A semana não foi recontada: a recusa encerra antes.
    expect([...cofre.keys()].filter((c) => c.startsWith('uj.aniversario.'))).toEqual([recusa])
    expect(screen.queryByText('Quer que a comunidade lembre do seu aniversário?')).toBeNull()
  })

  test('o lembrete leva a Editar perfil; quem já preencheu não o vê', async () => {
    await inicio('membro', { aniversario: null })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Pôr meu aniversário' }))
    expect(router.push).toHaveBeenCalledWith('/editar-perfil')
  })

  test('quem já tem aniversário não vê o lembrete', async () => {
    await inicio('membro', { aniversario: { dia: 6, mes: 12, mostrar: true } })
    await screen.findByText('Sábado Jovem')
    expect(screen.queryByText('Quer que a comunidade lembre do seu aniversário?')).toBeNull()
  })
})

const FREQUENCIA = {
  encontrosConsiderados: 8,
  pessoas: [
    {
      vinculoId: 'v2',
      nome: 'Bruno Lima',
      presencas: 1,
      encontros: 8,
      ultimaPresenca: null,
      sumida: true,
    },
    {
      vinculoId: 'v3',
      nome: 'Carla Dias',
      presencas: 1,
      encontros: 8,
      ultimaPresenca: null,
      sumida: true,
    },
    {
      vinculoId: 'v4',
      nome: 'Davi Reis',
      presencas: 1,
      encontros: 8,
      ultimaPresenca: null,
      sumida: true,
    },
    {
      vinculoId: 'v5',
      nome: 'Eva Melo',
      presencas: 7,
      encontros: 8,
      ultimaPresenca: null,
      sumida: false,
    },
  ],
}

describe('entradas da liderança no Início', () => {
  test('organização: "3 pessoas faltaram aos últimos encontros" leva a Quem está sumido', async () => {
    await inicio('organizador', { rotas: { [`GET ${BASE}/frequencia`]: ok(FREQUENCIA) } })
    await userEvent
      .setup()
      .press(
        await screen.findByRole('button', { name: '3 pessoas faltaram aos últimos encontros' }),
      )
    expect(router.push).toHaveBeenCalledWith('/quem-esta-sumido')
  })

  test('líder de ministério (papel membro) também vê o aviso de sumidos', async () => {
    await inicio('membro', {
      ministerios: [{ id: 'm1', nome: 'Louvor', funcao: 'lider' }],
      rotas: { [`GET ${BASE}/frequencia`]: ok(FREQUENCIA) },
    })
    expect(
      await screen.findByRole('button', { name: '3 pessoas faltaram aos últimos encontros' }),
    ).toBeOnTheScreen()
    // O resumo do mês continua só da organização.
    expect(screen.queryByText(/está pronto/)).toBeNull()
  })

  test('membro comum: nem aviso de sumidos, nem resumo, e a lista nem é pedida', async () => {
    const { servidor } = await inicio('membro', {
      rotas: { [`GET ${BASE}/frequencia`]: ok(FREQUENCIA) },
    })
    await screen.findByText('Sábado Jovem')
    expect(pedidosPara(servidor, 'GET', `${BASE}/frequencia`)).toHaveLength(0)
    expect(screen.queryByText(/faltaram aos últimos encontros/)).toBeNull()
    expect(screen.queryByText(/está pronto/)).toBeNull()
  })

  test('ninguém sumido: o aviso não aparece', async () => {
    await inicio('organizador', {
      rotas: {
        [`GET ${BASE}/frequencia`]: ok({
          ...FREQUENCIA,
          pessoas: FREQUENCIA.pessoas.map((p) => ({ ...p, sumida: false })),
        }),
      },
    })
    await screen.findByText('O resumo de novembro está pronto')
    expect(screen.queryByText(/faltaram aos últimos encontros/)).toBeNull()
  })

  test('organização, nos 7 primeiros dias: "O resumo de novembro está pronto", dispensável', async () => {
    await inicio('organizador')
    expect(await screen.findByText('O resumo de novembro está pronto')).toBeOnTheScreen()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: /^Agora não\. Esconde o aviso do resumo/ }))
    expect(screen.queryByText('O resumo de novembro está pronto')).toBeNull()
  })

  test('"Ver o resumo do mês" abre e também dispensa o cartão daquele mês', async () => {
    const primeira = await inicio('organizador')
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Ver o resumo do mês' }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/resumo-do-mes',
      params: { mes: '2026-11' },
    })
    expect(screen.queryByText('O resumo de novembro está pronto')).toBeNull()
    await primeira.unmount()

    // De volta ao Início, o cartão daquele mês não volta.
    await inicio('organizador')
    await screen.findByText('Sábado Jovem')
    await waitFor(() => expect(cofre.size).toBeGreaterThan(0))
    expect(screen.queryByText('O resumo de novembro está pronto')).toBeNull()
  })

  test('depois do dia 7, o cartão do resumo não aparece', async () => {
    await inicio('organizador', { agora: '2026-12-10T15:00:00.000Z' })
    await screen.findByText('Sábado Jovem')
    expect(screen.queryByText(/está pronto/)).toBeNull()
  })

  test('sem nada da liderança, os "Primeiros passos" aparecem', async () => {
    await inicio('organizador', { agora: '2026-12-10T15:00:00.000Z' })
    expect(await screen.findByText('Primeiros passos')).toBeOnTheScreen()
  })

  test('no máximo 2 cartões da liderança: sumidos e resumo; os "Primeiros passos" esperam', async () => {
    await inicio('organizador', { rotas: { [`GET ${BASE}/frequencia`]: ok(FREQUENCIA) } })
    expect(
      await screen.findByRole('button', { name: '3 pessoas faltaram aos últimos encontros' }),
    ).toBeOnTheScreen()
    expect(await screen.findByText('O resumo de novembro está pronto')).toBeOnTheScreen()
    expect(screen.queryByText('Primeiros passos')).toBeNull()
    // Na ordem: sumidos antes do resumo.
    const arvore = JSON.stringify(screen.toJSON())
    expect(arvore.indexOf('faltaram aos últimos encontros')).toBeLessThan(
      arvore.indexOf('O resumo de novembro está pronto'),
    )
  })
})
