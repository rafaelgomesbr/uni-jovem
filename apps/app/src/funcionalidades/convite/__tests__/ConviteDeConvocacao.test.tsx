/**
 * ADR 0012: o convite de convocação. A prévia diz o encontro, o dia, a hora (no fuso do encontro)
 * e a função; quem é da igreja aceita sem repetir o consentimento; quem não é passa pelo TC-03;
 * "Não posso ir" não cria nada nem chama o servidor; sem sessão, a decisão vem antes da conta.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import * as comunidadeAtivaSalva from '@/estado/comunidadeAtivaSalva'
import * as sessao from '@/estado/sessao'
import { COMUNIDADE, pedidosPara, renderizarTela } from '@/testes/telas'
import { mostrarToast } from '@/ui/Toast'
import { compartilharTexto } from '@/utilidades/compartilhar'

import {
  descartarConviteEmEspera,
  guardarConviteEmEspera,
  lerConviteEmEspera,
} from '../conviteEmEspera'
import {
  comoNaFuncao,
  diaDaConvocacao,
  fraseDaConvocacao,
  horaDaConvocacao,
  mensagemDaConvocacaoSemApp,
} from '../convocacao'
import { mensagemDeNaoPossoIr } from '../ResultadoDoMinisterio'
import { TelaConvite, tokenDaConsulta } from '../TelaConvite'
import { apagarTravaDeIdade } from '../travaDeIdade'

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
jest.mock('@/ui/Toast', () => ({
  ...jest.requireActual('@/ui/Toast'),
  mostrarToast: jest.fn(),
}))
jest.mock('@/utilidades/compartilhar', () => ({
  ...jest.requireActual('@/utilidades/compartilhar'),
  compartilharTexto: jest.fn(async () => 'compartilhado'),
}))

const TOKEN = 'v'.repeat(43)
const EVENTO = '66666666-6666-4666-8666-000000000001'
const CONSULTAR = 'POST /api/auth/convite/consultar'
const ACEITAR = 'POST /api/auth/convite/aceitar'
// Sábado, 5/12/2026, 19h em São Paulo (22h UTC).
const INICIO = '2026-12-05T22:00:00.000Z'
const FUSO = 'America/Sao_Paulo'

beforeEach(async () => {
  jest.clearAllMocks()
  await apagarTravaDeIdade()
  descartarConviteEmEspera()
  jest.mocked(useLocalSearchParams).mockReturnValue({ '#': `t=${TOKEN}` })
})

const DA_SESSAO = { nome: 'Jovens Centro', cor: '#5B4BDB' }
const OUTRA = { nome: 'Jovens Norte', cor: '#C2410C' }

function previa(comunidade: { nome: string; cor: string }, situacao = 'valido') {
  return {
    [CONSULTAR]: () => ({
      status: 200,
      corpo: {
        situacao,
        comunidade: { ...comunidade, nome: situacao === 'valido' ? comunidade.nome : null },
        papel: 'membro',
        ministerio: null,
        convocacao: {
          eventoId: EVENTO,
          titulo: situacao === 'valido' ? 'Sábado Jovem' : null,
          inicio: INICIO,
          fuso: FUSO,
          funcao: 'Violão',
        },
      },
    }),
  }
}

describe('as frases da convocação', () => {
  test('dia, hora e função no fuso do encontro, em palavras de todo dia', () => {
    expect(diaDaConvocacao(INICIO, FUSO)).toBe('sábado, 5/12')
    expect(horaDaConvocacao(INICIO, FUSO)).toBe('19h')
    expect(horaDaConvocacao('2026-12-05T22:30:00.000Z', FUSO)).toBe('19h30')
    expect(comoNaFuncao('Violão')).toBe('como Violão')
    expect(comoNaFuncao('integrante')).toBe('para ajudar')
    expect(comoNaFuncao('responsável')).toBe('para conduzir')
    const c = { titulo: 'Sábado Jovem', inicio: INICIO, fuso: FUSO, funcao: 'Violão' }
    expect(fraseDaConvocacao(c)).toBe(
      'Você foi convocado para Sábado Jovem, sábado, 5/12, às 19h, como Violão',
    )
    expect(mensagemDaConvocacaoSemApp(c, 'Ana Souza')).toBe(
      'Ana Souza convocou você para Sábado Jovem (sábado, 5/12, 19h) como Violão. Toque no link para baixar o app e responder:',
    )
    expect(mensagemDaConvocacaoSemApp(c, null)).toMatch(/^Você foi convocado para Sábado Jovem/)
  })
})

describe('convite de convocação com sessão', () => {
  test('quem é da igreja: o cartão diz tudo, sem consentimento; Aceitar abre o encontro na igreja dele', async () => {
    const trocar = jest.spyOn(comunidadeAtivaSalva, 'gravarComunidadeAtiva')
    const { servidor } = await renderizarTela(<TelaConvite />, {
      rotas: {
        ...previa(DA_SESSAO),
        [ACEITAR]: () => ({
          status: 200,
          corpo: { resultado: 'entrou', comunidadeId: COMUNIDADE, eventoId: EVENTO },
        }),
      },
    })
    expect(await screen.findByText('Sábado Jovem')).toBeOnTheScreen()
    expect(
      screen.getByLabelText('sábado, 5/12, às 19h, como Violão, na Jovens Centro.'),
    ).toBeOnTheScreen()
    // A função aparece uma vez só, na frase: o chip repetido saiu.
    expect(screen.getByText('sábado, 5/12, às 19h, como Violão')).toBeOnTheScreen()
    expect(screen.queryByText('Violão')).toBeNull()
    expect(screen.queryByText('Sobre a sua fé')).toBeNull()
    expect(screen.queryByText(/Você já faz parte de/)).toBeNull()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Aceitar a convocação para Sábado Jovem' }),
    )
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/evento/[eventoId]',
        params: { eventoId: EVENTO },
      }),
    )
    expect(trocar).toHaveBeenCalledWith('conta-eu', COMUNIDADE)
    expect(mostrarToast).toHaveBeenCalledWith({
      texto: 'Pronto. Você está confirmado em Sábado Jovem.',
    })
    expect(pedidosPara(servidor, 'POST', '/api/auth/convite/aceitar')[0]!.corpo).toEqual({
      token: TOKEN,
      entendeMinisterio: true,
      entendeConvocacao: true,
      consentimentoFe: false,
      responsavelCiente: false,
    })
    // A prévia também diz que este app entende a convocação.
    expect(pedidosPara(servidor, 'POST', '/api/auth/convite/consultar')[0]!.corpo).toEqual({
      token: TOKEN,
      entendeMinisterio: true,
      entendeConvocacao: true,
    })
  })

  test('quem não é da igreja: o consentimento sobre a fé vem antes de aceitar', async () => {
    const { servidor } = await renderizarTela(<TelaConvite />, {
      rotas: {
        ...previa(OUTRA),
        [ACEITAR]: () => ({
          status: 200,
          corpo: { resultado: 'entrou', comunidadeId: 'outra', eventoId: EVENTO },
        }),
      },
    })
    expect(await screen.findByText('Sobre a sua fé')).toBeOnTheScreen()
    const aceitar = screen.getByRole('button', { name: 'Aceitar a convocação para Sábado Jovem' })
    await fireEvent.press(aceitar)
    // Sem marcar, nada vai ao servidor.
    expect(pedidosPara(servidor, 'POST', '/api/auth/convite/aceitar')).toHaveLength(0)
    await fireEvent.press(screen.getByRole('checkbox', { name: /Concordo/ }))
    await fireEvent.press(aceitar)
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', '/api/auth/convite/aceitar')[0]!.corpo).toMatchObject({
        consentimentoFe: true,
      }),
    )
  })

  test('"Não posso ir": uma ação só, avisar quem convidou com a mensagem pronta; nada vai ao servidor', async () => {
    guardarConviteEmEspera(TOKEN)
    const { servidor } = await renderizarTela(<TelaConvite />, { rotas: previa(DA_SESSAO) })
    await fireEvent.press(await screen.findByRole('button', { name: 'Não posso ir' }))
    expect(await screen.findByText('Avise quem convidou')).toBeOnTheScreen()
    // O convite sai do aparelho ao chegar aqui (o link continua valendo, se mudar de ideia).
    expect(lerConviteEmEspera()).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ir para o Início' })).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Avisar pelo WhatsApp' }))
    expect(compartilharTexto).toHaveBeenCalledWith(
      'Não vou poder ir a Sábado Jovem (sábado, 5/12). Obrigado pelo convite!',
    )
    expect(pedidosPara(servidor, 'POST', '/api/auth/convite/aceitar')).toHaveLength(0)
  })

  test('a mensagem de quem não pode ir leva o encontro e o dia, no fuso do encontro', () => {
    expect(mensagemDeNaoPossoIr({ titulo: 'Vigília', inicio: INICIO, fuso: FUSO })).toBe(
      'Não vou poder ir a Vigília (sábado, 5/12). Obrigado pelo convite!',
    )
  })

  test('encontro cancelado ou que já passou: a frase humana, com saída', async () => {
    await renderizarTela(<TelaConvite />, {
      rotas: {
        ...previa(DA_SESSAO),
        [ACEITAR]: () => ({
          status: 409,
          corpo: { erro: 'encontro_indisponivel', mensagem: 'Este encontro não recebe mais.' },
        }),
      },
    })
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Aceitar a convocação para Sábado Jovem' }),
    )
    expect(await screen.findByText('Este encontro não recebe mais respostas')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Ir para o Início' })).toBeOnTheScreen()
  })

  test('convite que não vale: sem o nome do encontro, pede um novo a quem mandou', async () => {
    await renderizarTela(<TelaConvite />, { rotas: previa(DA_SESSAO, 'usado') })
    expect(await screen.findByText('Este convite já foi usado')).toBeOnTheScreen()
    expect(screen.queryByText(/Sábado Jovem/)).toBeNull()
  })

  test('a API nova não manda a convocação do convite que não vale: a tela segue sem ela', async () => {
    await renderizarTela(<TelaConvite />, {
      rotas: {
        [CONSULTAR]: () => ({
          status: 200,
          corpo: {
            situacao: 'revogado',
            comunidade: { nome: null, cor: DA_SESSAO.cor },
            papel: 'membro',
            ministerio: null,
            convocacao: null,
          },
        }),
      },
    })
    expect(await screen.findByText('Este convite foi cancelado')).toBeOnTheScreen()
    expect(screen.queryByText(/Violão|Sábado/)).toBeNull()
  })

  test('Android: o token chega na consulta (intent com o pacote do app) e abre o convite', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ t: TOKEN })
    const { servidor } = await renderizarTela(<TelaConvite />, { rotas: previa(DA_SESSAO) })
    expect(await screen.findByText('Sábado Jovem')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', '/api/auth/convite/consultar')[0]!.corpo).toMatchObject({
      token: TOKEN,
    })
  })

  test('na web, o token da consulta não vale (iria ao servidor e ao log); fora do formato, também não', () => {
    expect(tokenDaConsulta(TOKEN, 'android')).toBe(TOKEN)
    expect(tokenDaConsulta(TOKEN, 'web')).toBeNull()
    expect(tokenDaConsulta('curto', 'android')).toBeNull()
    expect(tokenDaConsulta('<script>alert(1)</script>xxxxxxxxxxxxx', 'ios')).toBeNull()
    expect(tokenDaConsulta([TOKEN, TOKEN], 'ios')).toBeNull()
    expect(tokenDaConsulta(undefined, 'ios')).toBeNull()
  })
})

describe('convite de convocação sem sessão', () => {
  function semSessao() {
    const original = sessao.useSessao
    jest.spyOn(sessao, 'useSessao').mockImplementation(() => ({
      ...original(),
      estado: 'anonimo',
      conta: null,
      comunidades: [],
      comunidadeAtiva: null,
    }))
  }
  afterEach(() => jest.restoreAllMocks())

  test('decide primeiro: Aceitar leva à conta nova; nada é criado antes disso', async () => {
    semSessao()
    const { servidor } = await renderizarTela(<TelaConvite />, { rotas: previa(OUTRA) })
    expect(await screen.findByRole('header', { name: 'Você foi convocado' })).toBeOnTheScreen()
    expect(screen.getByText('Sábado Jovem')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Aceitar' }))
    expect(
      await screen.findByText('Crie sua conta para responder à convocação da Jovens Norte.'),
    ).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', '/api/auth/convite/criar')).toHaveLength(0)
  })

  test('tocou em Aceitar sem querer: o voltar da conta nova devolve a decisão', async () => {
    semSessao()
    await renderizarTela(<TelaConvite />, { rotas: previa(OUTRA) })
    await fireEvent.press(await screen.findByRole('button', { name: 'Aceitar' }))
    expect(
      await screen.findByText('Crie sua conta para responder à convocação da Jovens Norte.'),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Voltar' }))
    expect(await screen.findByRole('header', { name: 'Você foi convocado' })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Não posso ir' })).toBeOnTheScreen()
    expect(router.back).not.toHaveBeenCalled()
  })

  test('"Não posso ir" sem conta: nenhuma conta, nenhum pedido, e sem "Ir para entrar"', async () => {
    semSessao()
    guardarConviteEmEspera(TOKEN)
    const { servidor } = await renderizarTela(<TelaConvite />, { rotas: previa(OUTRA) })
    await fireEvent.press(await screen.findByRole('button', { name: 'Não posso ir' }))
    expect(await screen.findByText('Avise quem convidou')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Ir para entrar' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Avisar pelo WhatsApp' })).toBeOnTheScreen()
    expect(lerConviteEmEspera()).toBeNull()
    expect(
      servidor.pedidos.filter((p) => p.metodo === 'POST' && !p.url.endsWith('/consultar')),
    ).toHaveLength(0)
  })
})
