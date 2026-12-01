/**
 * O aceite do convite de ministério: a prévia diz o ministério (e se é de líder); quem já é da
 * igreja entra direto, sem o consentimento de novo; os três resultados (entrou, pedido enviado,
 * já participava) e os erros em linguagem humana, sempre com saída.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import * as comunidadeAtivaSalva from '@/estado/comunidadeAtivaSalva'
import { BoasVindas } from '@/funcionalidades/entrada/TelaBoasVindas'
import { COMUNIDADE, pedidosPara, renderizarTela } from '@/testes/telas'
import { mostrarToast } from '@/ui/Toast'

import { AceitarComConta } from '../AceitarComConta'
import { CadastroPorConvite } from '../CadastroPorConvite'
import { descartarConviteEmEspera } from '../conviteEmEspera'
import { TelaConvite, textosDaSituacao } from '../TelaConvite'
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

const TOKEN = 'm'.repeat(43)
const MUSICA = '55555555-5555-4555-8555-000000000001'
const ACEITAR = 'POST /api/auth/convite/aceitar'

beforeEach(async () => {
  jest.clearAllMocks()
  await apagarTravaDeIdade()
  descartarConviteEmEspera()
  jest.mocked(useLocalSearchParams).mockReturnValue({ '#': `t=${TOKEN}` })
})

function previa(
  comunidade: { nome: string; cor: string },
  ministerio: { nome: string; funcao: 'lider' | 'membro' } | null,
  situacao = 'valido',
) {
  return {
    'POST /api/auth/convite/consultar': () => ({
      status: 200,
      corpo: { situacao, comunidade, papel: 'membro', ministerio },
    }),
  }
}

// A comunidade da sessão de teste é a Jovens Centro (#5B4BDB).
const DA_SESSAO = { nome: 'Jovens Centro', cor: '#5B4BDB' }
const OUTRA = { nome: 'Jovens Norte', cor: '#C2410C' }

describe('a prévia do convite de ministério', () => {
  test('diz o ministério e a igreja; de líder, avisa que a pessoa vai ser líder', async () => {
    await renderizarTela(<TelaConvite />, {
      rotas: previa(OUTRA, { nome: 'Música', funcao: 'lider' }),
    })
    expect(
      await screen.findByText('Convite para o ministério Música da Jovens Norte'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Você vai ser líder do ministério Música.')).toBeOnTheScreen()
    expect(screen.getByText('Líder do ministério')).toBeOnTheScreen()
    // Ainda não é da igreja: o consentimento sobre a fé continua.
    expect(screen.getByText('Sobre a sua fé')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Entrar no ministério Música da Jovens Norte' }),
    ).toBeOnTheScreen()
  })

  test('de membro: sem a frase de líder', async () => {
    await renderizarTela(<TelaConvite />, {
      rotas: previa(OUTRA, { nome: 'Recepção', funcao: 'membro' }),
    })
    expect(
      await screen.findByText('Convite para o ministério Recepção da Jovens Norte'),
    ).toBeOnTheScreen()
    expect(screen.queryByText(/Você vai ser líder/)).toBeNull()
  })

  test('quem já é da igreja não vê "Você já faz parte": entra no ministério sem repetir o consentimento', async () => {
    const { servidor } = await renderizarTela(<TelaConvite />, {
      rotas: {
        ...previa(DA_SESSAO, { nome: 'Música', funcao: 'membro' }),
        [ACEITAR]: () => ({
          status: 200,
          corpo: { resultado: 'entrou', comunidadeId: COMUNIDADE, ministerioId: MUSICA },
        }),
      },
    })
    expect(
      await screen.findByText('Convite para o ministério Música da Jovens Centro'),
    ).toBeOnTheScreen()
    expect(screen.queryByText(/Você já faz parte de/)).toBeNull()
    expect(screen.queryByText('Sobre a sua fé')).toBeNull()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Entrar no ministério Música da Jovens Centro' }),
    )
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/ministerios/[ministerioId]',
        params: { ministerioId: MUSICA },
      }),
    )
    expect(mostrarToast).toHaveBeenCalledWith({ texto: 'Você entrou no ministério Música.' })
    expect(pedidosPara(servidor, 'POST', '/api/auth/convite/aceitar')[0]!.corpo).toEqual({
      token: TOKEN,
      entendeMinisterio: true,
      entendeConvocacao: true,
      consentimentoFe: false,
      responsavelCiente: false,
    })
    // A prévia também diz que este app entende convite de ministério.
    expect(pedidosPara(servidor, 'POST', '/api/auth/convite/consultar')[0]!.corpo).toEqual({
      token: TOKEN,
      entendeMinisterio: true,
      entendeConvocacao: true,
    })
  })

  test('quem já é da igreja e precisa dizer a idade: "Antes de continuar", não "entrar na comunidade"', async () => {
    await renderizarTela(<TelaConvite />, {
      rotas: {
        ...previa(DA_SESSAO, { nome: 'Música', funcao: 'membro' }),
        [ACEITAR]: () => ({
          status: 422,
          corpo: { erro: 'faixa_etaria_necessaria', mensagem: 'Texto da API.' },
        }),
      },
    })
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Entrar no ministério Música da Jovens Centro' }),
    )
    expect(
      await screen.findByText('Antes de continuar, informe a sua faixa de idade.'),
    ).toBeOnTheScreen()
    expect(screen.queryByText(/Antes de entrar na comunidade/)).toBeNull()
  })

  test('prévia com os nomes nulos (convite que não vale): não quebra, diz que o convite não vale', async () => {
    await renderizarTela(<TelaConvite />, {
      rotas: {
        'POST /api/auth/convite/consultar': () => ({
          status: 200,
          corpo: {
            situacao: 'indisponivel',
            comunidade: { nome: null, cor: '#5B4BDB' },
            ministerio: { nome: null, funcao: 'lider' },
          },
        }),
      },
    })
    expect(await screen.findByText('Este convite não vale mais')).toBeOnTheScreen()
    expect(screen.getByText('Peça um novo a quem mandou o link.')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Ir para o Início' })).toBeOnTheScreen()
  })

  test('a API pede para atualizar o app na prévia: tela humana com saída', async () => {
    await renderizarTela(<TelaConvite />, {
      rotas: {
        'POST /api/auth/convite/consultar': () => ({
          status: 409,
          corpo: {
            erro: 'atualize_o_app',
            mensagem: 'Atualize o Uni Jovem para entrar no ministério.',
          },
        }),
      },
    })
    expect(await screen.findByText('Atualize o Uni Jovem')).toBeOnTheScreen()
    expect(screen.getByText(/atualize o Uni Jovem na loja de aplicativos/)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Ir para o Início' }))
    expect(router.replace).toHaveBeenCalledWith('/')
  })
})

describe('os resultados do aceite', () => {
  async function aceitarDeOutraIgreja(corpo: object) {
    await renderizarTela(
      <AceitarComConta
        token={TOKEN}
        comunidade="Jovens Norte"
        papel="Membro"
        ministerio={{ nome: 'Música', funcao: 'membro' }}
      />,
      { rotas: { [ACEITAR]: () => ({ status: 200, corpo }) } },
    )
    await fireEvent.press(
      await screen.findByRole('checkbox', { name: /^Concordo que a Jovens Norte/ }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Entrar no ministério Música da Jovens Norte' }),
    )
  }

  test('entrou: vai à página do ministério com "Você entrou no ministério"', async () => {
    await aceitarDeOutraIgreja({
      resultado: 'entrou',
      comunidadeId: COMUNIDADE,
      ministerioId: MUSICA,
    })
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({ texto: 'Você entrou no ministério Música.' }),
    )
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/ministerios/[ministerioId]',
      params: { ministerioId: MUSICA },
    })
  })

  test('entrou: a sessão e os ministérios da igreja relêem na hora (lista e detalhe)', async () => {
    const { consultas } = await renderizarTela(
      <AceitarComConta
        token={TOKEN}
        comunidade="Jovens Norte"
        papel="Membro"
        ministerio={{ nome: 'Música', funcao: 'membro' }}
      />,
      {
        rotas: {
          [ACEITAR]: () => ({
            status: 200,
            corpo: { resultado: 'entrou', comunidadeId: COMUNIDADE, ministerioId: MUSICA },
          }),
        },
      },
    )
    const invalidar = jest.spyOn(consultas, 'invalidateQueries')
    await fireEvent.press(
      await screen.findByRole('checkbox', { name: /^Concordo que a Jovens Norte/ }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Entrar no ministério Música da Jovens Norte' }),
    )
    await waitFor(() => expect(router.replace).toHaveBeenCalled())
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ['eu'] })
    // O prefixo dos ministérios cobre a lista e o detalhe.
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ['c', COMUNIDADE, 'ministerios'] })
  })

  test('pedido enviado: a tela diz que a liderança aprova e a pessoa já cai no ministério', async () => {
    await aceitarDeOutraIgreja({
      resultado: 'pedido_enviado',
      comunidadeId: null,
      ministerioId: MUSICA,
    })
    expect(
      await screen.findByText(
        'Seu pedido foi enviado. A liderança da Jovens Norte vai avaliar o seu pedido. Se aprovar, você já entra no ministério Música.',
      ),
    ).toBeOnTheScreen()
    expect(router.replace).not.toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/ministerios/[ministerioId]' }),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Ir para o Início' }))
    expect(router.replace).toHaveBeenCalledWith('/')
  })

  test('já participava: vai ao ministério com "Você já faz parte do ministério"', async () => {
    await aceitarDeOutraIgreja({
      resultado: 'ja_participava',
      comunidadeId: COMUNIDADE,
      ministerioId: MUSICA,
    })
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({
        texto: 'Você já faz parte do ministério Música.',
      }),
    )
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/ministerios/[ministerioId]',
      params: { ministerioId: MUSICA },
    })
  })

  test.each([
    ['ministerio_arquivado', 'Este ministério não recebe pessoas agora', /foi arquivado/],
    [
      'vinculo_desativado',
      'Sua participação nesta igreja está pausada',
      /desativou sua participação/,
    ],
    ['limite_de_pedidos', 'Você já tem muitos pedidos esperando', /Espere a liderança responder/],
    ['pedido_recusado_recentemente', 'Seu pedido foi recusado há pouco', /recusou um pedido seu/],
    ['proprio_convite_de_lider', 'Este convite é para outra pessoa', /não pode usá-lo em si mesmo/],
    ['atualize_o_app', 'Atualize o Uni Jovem', /na loja de aplicativos do seu celular/],
  ] as const)(
    '%s: tela inteira em palavras comuns, com a saída para o Início',
    async (erro, titulo, texto) => {
      await renderizarTela(
        <AceitarComConta
          token={TOKEN}
          comunidade="Jovens Norte"
          papel="Membro"
          ministerio={{ nome: 'Música', funcao: 'lider' }}
        />,
        {
          rotas: {
            [ACEITAR]: () => ({
              status: erro === 'proprio_convite_de_lider' ? 403 : 409,
              corpo: { erro, mensagem: 'Texto técnico da API.' },
            }),
          },
        },
      )
      await fireEvent.press(
        await screen.findByRole('checkbox', { name: /^Concordo que a Jovens Norte/ }),
      )
      await fireEvent.press(
        screen.getByRole('button', { name: 'Entrar no ministério Música da Jovens Norte' }),
      )
      expect(await screen.findByText(titulo)).toBeOnTheScreen()
      expect(screen.getByText(texto)).toBeOnTheScreen()
      expect(screen.queryByText('Texto técnico da API.')).toBeNull()
      expect(screen.getByRole('button', { name: 'Ir para o Início' })).toBeOnTheScreen()
    },
  )
})
describe('conta nova pelo convite de ministério', () => {
  async function criarConta(corpo: object, aoPedidoEnviado = jest.fn()) {
    await renderizarTela(
      <CadastroPorConvite
        token={TOKEN}
        comunidade="Jovens Norte"
        ministerio={{ nome: 'Música', funcao: 'membro' }}
        aoPedidoEnviado={aoPedidoEnviado}
      />,
      {
        rotas: {
          'POST /api/auth/convite/criar': () => ({
            status: 200,
            corpo: {
              segundoFator: false,
              acesso: 'acesso-1',
              refresh: 'refresh-1',
              convite: corpo,
            },
          }),
        },
      },
    )
    await preencherCadastro()
    return aoPedidoEnviado
  }

  async function preencherCadastro() {
    await fireEvent.press(await screen.findByRole('button', { name: 'Criar conta com e-mail' }))
    await fireEvent.changeText(await screen.findByLabelText('E-mail'), 'lia@exemplo.com')
    await fireEvent.changeText(screen.getByLabelText('Crie uma senha'), 'umaSenhaBemLonga#2026')
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }))
    await fireEvent.changeText(await screen.findByLabelText('Como você se chama?'), 'Lia Rocha')
    await fireEvent.press(screen.getByRole('radio', { name: /^Tenho 18 anos ou mais/ }))
    await fireEvent.press(
      screen.getByRole('checkbox', {
        name: 'Li e concordo com os Termos de Uso e a Política de Privacidade.',
      }),
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }))
    await fireEvent.press(
      await screen.findByRole('checkbox', { name: /^Concordo que a Jovens Norte/ }),
    )
    await fireEvent.press(
      screen.getByRole('button', { name: 'Criar conta e participar da Jovens Norte' }),
    )
  }

  test('entrou: a conta nova passa pelas boas-vindas (Ligar os avisos) antes do ministério', async () => {
    await criarConta({ resultado: 'entrou', comunidadeId: COMUNIDADE, ministerioId: MUSICA })
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/boas-vindas',
        params: { comunidade: 'Jovens Norte', ministerioId: MUSICA, ministerio: 'Música' },
      }),
    )
    expect(router.replace).not.toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/ministerios/[ministerioId]' }),
    )
  })

  test('o corpo do cadastro diz que o app entende convite de ministério', async () => {
    const { servidor } = await renderizarTela(
      <CadastroPorConvite
        token={TOKEN}
        comunidade="Jovens Norte"
        ministerio={{ nome: 'Música', funcao: 'membro' }}
      />,
      {
        rotas: {
          'POST /api/auth/convite/criar': () => ({
            status: 409,
            corpo: { erro: 'atualize_o_app', mensagem: 'Atualize o Uni Jovem.' },
          }),
        },
      },
    )
    await preencherCadastro()
    expect(await screen.findByText('Atualize o Uni Jovem')).toBeOnTheScreen()
    // O 409 de atualizar não vira "Este e-mail já tem conta".
    expect(screen.queryByText('Este e-mail já tem conta.')).toBeNull()
    expect(
      pedidosPara(servidor, 'POST', '/api/auth/convite/criar')[0]!.corpo as object,
    ).toMatchObject({ token: TOKEN, entendeMinisterio: true })
    await fireEvent.press(screen.getByRole('button', { name: 'Ir para entrar' }))
    expect(router.replace).toHaveBeenCalledWith('/entrar')
  })

  test('pedido enviado: não troca de igreja (a pessoa ainda não está nela)', async () => {
    const trocar = jest.spyOn(comunidadeAtivaSalva, 'gravarComunidadeAtiva')
    const { servidor } = await renderizarTela(
      <CadastroPorConvite
        token={TOKEN}
        comunidade="Jovens Norte"
        ministerio={{ nome: 'Música', funcao: 'membro' }}
      />,
      {
        rotas: {
          'POST /api/auth/convite/criar': () => ({
            status: 200,
            corpo: {
              segundoFator: false,
              acesso: 'acesso-1',
              refresh: 'refresh-1',
              convite: {
                resultado: 'pedido_enviado',
                comunidadeId: COMUNIDADE,
                ministerioId: MUSICA,
              },
            },
          }),
        },
      },
    )
    await preencherCadastro()
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', '/api/auth/convite/criar')).toHaveLength(1),
    )
    expect(router.replace).not.toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/boas-vindas' }),
    )
    expect(trocar).not.toHaveBeenCalled()
    trocar.mockRestore()
  })

  test('entrou: a igreja do convite vira a ativa', async () => {
    const trocar = jest.spyOn(comunidadeAtivaSalva, 'gravarComunidadeAtiva')
    await criarConta({ resultado: 'entrou', comunidadeId: COMUNIDADE, ministerioId: MUSICA })
    await waitFor(() => expect(trocar).toHaveBeenCalledWith('conta-eu', COMUNIDADE))
    trocar.mockRestore()
  })

  test('pedido enviado: avisa a tela do convite, sem ir às boas-vindas', async () => {
    const aoPedidoEnviado = await criarConta({
      resultado: 'pedido_enviado',
      comunidadeId: null,
      ministerioId: MUSICA,
    })
    await waitFor(() => expect(aoPedidoEnviado).toHaveBeenCalledTimes(1))
    expect(router.replace).not.toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/boas-vindas' }),
    )
  })
})

describe('convite de ministério que não serve', () => {
  test.each([
    ['usado', 'Este convite já foi usado'],
    ['indisponivel', 'Este convite não vale mais'],
    ['revogado', 'Este convite foi cancelado'],
    ['expirado', 'Este convite venceu'],
  ] as const)('%s: título humano e saída para o Início', async (situacao, titulo) => {
    await renderizarTela(<TelaConvite />, {
      rotas: previa(OUTRA, { nome: 'Música', funcao: 'membro' }, situacao),
    })
    expect(await screen.findByText(titulo)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Ir para o Início' }))
    expect(router.replace).toHaveBeenCalledWith('/')
  })

  test('no convite de ministério, o novo se pede a quem mandou (não só à administração)', () => {
    expect(textosDaSituacao('expirado', true)).toEqual([
      'Este convite venceu',
      'Peça um convite novo a quem mandou o link.',
    ])
    expect(textosDaSituacao('expirado', false)[1]).toBe(
      'Peça um convite novo a quem administra a comunidade.',
    )
    // "Indisponível" junta motivos que a API não detalha: a frase é genérica e verdadeira, nos dois.
    expect(textosDaSituacao('indisponivel', true)).toEqual([
      'Este convite não vale mais',
      'Peça um novo a quem mandou o link.',
    ])
    expect(textosDaSituacao('indisponivel', false)).toEqual([
      'Este convite não vale mais',
      'Peça um novo a quem mandou o link.',
    ])
    // O link de várias pessoas cheio chega como "usado".
    expect(textosDaSituacao('usado', true)[1]).toBe(
      'O link já recebeu todas as pessoas que podia. Peça um convite novo a quem mandou.',
    )
  })
})

describe('as boas-vindas da conta nova que entrou pelo convite de ministério', () => {
  test('dizem a igreja e o ministério, e a saída leva à página do ministério', async () => {
    await renderizarTela(
      <BoasVindas comunidade="Jovens Norte" ministerio={{ id: MUSICA, nome: 'Música' }} />,
    )
    expect(
      await screen.findByText('Você entrou em Jovens Norte e no ministério Música.'),
    ).toBeOnTheScreen()
    const agoraNao = screen.queryByRole('button', { name: 'Agora não' })
    const principal = screen.getByRole('button', {
      name: /Ligar os avisos|Abrir o ministério Música|Abrir os ajustes/,
    })
    await fireEvent.press(agoraNao ?? principal)
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/ministerios/[ministerioId]',
        params: { ministerioId: MUSICA },
      }),
    )
  })
})
