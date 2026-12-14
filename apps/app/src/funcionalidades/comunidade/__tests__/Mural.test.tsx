import { act, fireEvent, screen, userEvent } from '@testing-library/react-native'
import { onlineManager } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'

import { BASE, pedidosPara, renderizarTela, respostaEu } from '@/testes/telas'

import { reiniciarLadoDaComunidade, TelaComunidade } from '../TelaComunidade'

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

const DOIS_DIAS = 2 * 24 * 60 * 60 * 1000

function mural(sobre: Record<string, unknown> = {}) {
  return () => ({
    status: 200,
    corpo: {
      avisos: {
        total: 4,
        destaque: {
          id: 'av1',
          titulo: 'Ensaio do louvor às 15h',
          fixado: true,
          publicadoEm: new Date(Date.now() - DOIS_DIAS).toISOString(),
        },
      },
      oracao: { novos: 3 },
      pessoas: { total: 15 },
      organizacao: null,
      ...sobre,
    },
  })
}

const NO_LOUVOR = () => ({
  status: 200,
  corpo: {
    escalas: [
      {
        id: 'a1',
        funcao: 'Violão',
        estado: 'confirmada',
        eventoId: 'e1',
        eventoTitulo: 'Sábado',
        eventoInicio: '2026-11-28T19:00:00.000Z',
        eventoStatus: 'publicado',
        etapaTitulo: 'Louvor',
        substituicaoAberta: null,
      },
    ],
  },
})

const PEDIDOS = () => ({
  status: 200,
  corpo: {
    pedidos: [
      { id: 'p1', nome: 'Marina Castro', mensagem: null, criadoEm: '2026-12-14T10:12:00.000Z' },
      { id: 'p2', nome: 'João Pedro Alves', mensagem: null, criadoEm: '2026-12-13T19:40:00.000Z' },
    ],
  },
})

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarLadoDaComunidade()
  jest.mocked(useLocalSearchParams).mockReturnValue({})
  onlineManager.setOnline(true)
})

async function abrirPessoas() {
  await userEvent.setup().press(await screen.findByRole('radio', { name: 'Pessoas' }))
}

describe('a aba Comunidade da versão C: Mural e Pessoas (D133)', () => {
  test('o Mural: o aviso à vista, "Vamos orar" e os avisos anteriores; o membro pede oração pelo Novo', async () => {
    await renderizarTela(<TelaComunidade />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/mural`]: mural() },
    })
    const usuario = userEvent.setup()

    expect(await screen.findByText('Ensaio do louvor às 15h')).toBeOnTheScreen()
    expect(screen.getByText('Aviso fixado')).toBeOnTheScreen()
    expect(screen.getByText('15 pessoas servindo juntas')).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: 'Mural' })).toBeChecked()

    // Pedir oração e agradecer são do Novo de quem serve: aqui não se repetem (D98).
    expect(screen.queryByRole('button', { name: 'Pedir oração' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pedir oração ou agradecer' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Novo aviso' })).toBeNull()

    await usuario.press(
      screen.getByRole('button', { name: 'Ver pedidos e agradecimentos. 3 novos' }),
    )
    expect(router.push).toHaveBeenLastCalledWith('/oracao')
    await usuario.press(screen.getByRole('button', { name: 'Ver avisos anteriores, 4 no todo' }))
    expect(router.push).toHaveBeenLastCalledWith('/avisos')
    await usuario.press(screen.getByRole('button', { name: /^Aviso fixado: Ensaio do louvor/ }))
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/avisos/[avisoId]',
      params: { avisoId: 'av1' },
    })
  })

  test('a liderança, cujo Novo não tem oração, pede oração ou agradece pelo Mural', async () => {
    await renderizarTela(<TelaComunidade />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/mural`]: mural({ organizacao: { pedidosDeEntrada: 0 } }) },
    })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Pedir oração ou agradecer' }))
    expect(router.push).toHaveBeenLastCalledWith('/oracao/novo')
  })

  test('Pessoas: procurar pelo nome, a organização, os membros e "Ver as pessoas"', async () => {
    await renderizarTela(<TelaComunidade />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/mural`]: mural() },
    })
    await abrirPessoas()
    const usuario = userEvent.setup()
    expect(await screen.findByRole('header', { name: /^Membros/ })).toBeOnTheScreen()
    expect(screen.getByText('Bruno Lima')).toBeOnTheScreen()
    // O membro não convida.
    expect(screen.queryByRole('button', { name: /^Convidar uma pessoa/ })).toBeNull()
    await usuario.type(screen.getByLabelText('Procurar pelo nome'), 'carla')
    expect(await screen.findByText('Carla Dias')).toBeOnTheScreen()
    expect(screen.queryByText('Bruno Lima')).toBeNull()
    await usuario.clear(screen.getByLabelText('Procurar pelo nome'))
    await usuario.type(screen.getByLabelText('Procurar pelo nome'), 'zzz')
    expect(await screen.findByText('Ninguém com esse nome')).toBeOnTheScreen()
  })

  test('voltar à aba mantém o lado escolhido', async () => {
    const tela = await renderizarTela(<TelaComunidade />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/mural`]: mural() },
    })
    await abrirPessoas()
    await tela.unmount()
    await renderizarTela(<TelaComunidade />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/mural`]: mural() },
    })
    expect(await screen.findByRole('radio', { name: 'Pessoas' })).toBeChecked()
  })

  test('"Mais", em Pessoas: Biblioteca e Sugestões, sem "Conteúdos"', async () => {
    await renderizarTela(<TelaComunidade />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/mural`]: mural() },
    })
    await abrirPessoas()
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: /^Biblioteca[.]/ }))
    expect(router.push).toHaveBeenLastCalledWith('/conteudos')
    await usuario.press(screen.getByRole('button', { name: /^Sugestões[.]/ }))
    expect(router.push).toHaveBeenLastCalledWith('/sugestoes')
    expect(screen.queryByText('Conteúdos')).toBeNull()
  })

  test('sem duplicações: cada destino aparece uma vez só, e os ajustes saíram da aba', async () => {
    await renderizarTela(<TelaComunidade />, {
      papel: 'admin',
      rotas: {
        [`GET ${BASE}/mural`]: mural({ organizacao: { pedidosDeEntrada: 2 } }),
        [`GET ${BASE}/pedidos?estado=pendente`]: PEDIDOS,
        'GET /api/v1/eu': () => {
          const base = respostaEu('admin')
          return { status: 200, corpo: { ...base, conta: { ...base.conta, criador: true } } }
        },
      },
    })
    await abrirPessoas()
    for (const nome of [/^Biblioteca[.]/, /^Sugestões[.]/, /^Convidar uma pessoa/]) {
      expect(await screen.findAllByRole('button', { name: nome })).toHaveLength(1)
    }
    // Relatórios, Configurações e o código moram em "Ajustes da comunidade" (Suas comunidades).
    for (const nome of [/^Relatórios[.]/, /^Configurações[.]/, /^Código da comunidade[.]/]) {
      expect(screen.queryByRole('button', { name: nome })).toBeNull()
    }
    expect(screen.queryByRole('button', { name: /^Plataforma/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Sair de/ })).toBeNull()
  })
})

describe('Pediram para entrar', () => {
  test('quem decide entradas vê quantos e quem, e o toque abre os pedidos', async () => {
    await renderizarTela(<TelaComunidade />, {
      papel: 'admin',
      rotas: {
        [`GET ${BASE}/mural`]: mural({ organizacao: { pedidosDeEntrada: 2 } }),
        [`GET ${BASE}/pedidos?estado=pendente`]: PEDIDOS,
      },
    })
    expect(await screen.findByText('Marina e João')).toBeOnTheScreen()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: '2 pessoas pediram para entrar: Marina e João' }))
    expect(router.push).toHaveBeenLastCalledWith('/pedidos-de-entrada')
  })

  test('sem pedidos esperando, e para o membro, o cartão não aparece', async () => {
    await renderizarTela(<TelaComunidade />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/mural`]: mural() },
    })
    await screen.findByText('Ensaio do louvor às 15h')
    expect(screen.queryByText('Pediram para entrar')).toBeNull()
  })
})

describe('Louvor é de toda a comunidade (D73: o repertório e a banda são de todos)', () => {
  test('o membro que toca vê, com a descrição do repertório e da banda', async () => {
    await renderizarTela(<TelaComunidade />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/mural`]: mural(),
        [`GET ${BASE}/minhas-escalas`]: NO_LOUVOR,
      },
    })
    await abrirPessoas()
    const louvor = await screen.findByRole('button', { name: /^Louvor[.]/ })
    expect(screen.getByText('Repertório do encontro e quem toca.')).toBeOnTheScreen()
    await userEvent.setup().press(louvor)
    expect(router.push).toHaveBeenLastCalledWith('/louvor')
  })

  test('membro sem nenhuma convocação vê, e a lista de convocações nem é pedida', async () => {
    const { servidor } = await renderizarTela(<TelaComunidade />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/mural`]: mural() },
    })
    await abrirPessoas()
    expect(await screen.findByRole('button', { name: /^Louvor[.]/ })).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'GET', `${BASE}/minhas-escalas`)).toHaveLength(0)
  })
})

describe('estados', () => {
  test('vazio de avisos: uma frase que diz o que vai acontecer, sem botão', async () => {
    await renderizarTela(<TelaComunidade />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/mural`]: mural({
          avisos: { total: 0, destaque: null },
          organizacao: { pedidosDeEntrada: 0 },
        }),
      },
    })
    expect(await screen.findByText('Nenhum aviso por enquanto.')).toBeOnTheScreen()
    expect(screen.getByText('Os avisos da liderança aparecem aqui.')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Novo aviso' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Ver avisos anteriores/ })).toBeNull()
  })

  test('erro: texto humano e "Tentar de novo" busca de novo; "Vamos orar" continua à mão', async () => {
    let chamadas = 0
    const { servidor } = await renderizarTela(<TelaComunidade />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/mural`]: () => {
          chamadas += 1
          return chamadas === 1
            ? { status: 500, corpo: { codigo: 'erro_interno', mensagem: 'falha' } }
            : mural()()
        },
      },
    })
    expect(await screen.findByText('Não deu para carregar a comunidade')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Ver pedidos e agradecimentos' })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findByText('Ensaio do louvor às 15h')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'GET', `${BASE}/mural`).length).toBeGreaterThanOrEqual(2)
  })

  test('sem internet: mostra a última versão e avisa; pedir oração pela liderança espera a conexão', async () => {
    await renderizarTela(<TelaComunidade />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/mural`]: mural({ organizacao: { pedidosDeEntrada: 0 } }) },
    })
    await screen.findByText('Ensaio do louvor às 15h')
    await act(async () => onlineManager.setOnline(false))

    expect(await screen.findByText('Sem internet')).toBeOnTheScreen()
    expect(screen.getByText('Ensaio do louvor às 15h')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Pedir oração ou agradecer' })).toBeDisabled()
    expect(
      screen.getByText('Precisa de internet para publicar. O texto não é guardado no aparelho.'),
    ).toBeOnTheScreen()
  })
})

describe('toque na notificação de pedido de entrada', () => {
  test('quem decide pedidos vai para a tela deles, uma vez, e o parâmetro é limpo', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ segmento: 'pedidos' })
    await renderizarTela(<TelaComunidade />, {
      papel: 'admin',
      rotas: { [`GET ${BASE}/mural`]: mural({ organizacao: { pedidosDeEntrada: 1 } }) },
    })
    await screen.findByText('Ensaio do louvor às 15h')
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/pedidos-de-entrada',
      params: { segmento: 'pedidos' },
    })
    expect(router.setParams).toHaveBeenCalledWith({ segmento: undefined })
    expect(jest.mocked(router.push).mock.calls.filter(([a]) => typeof a === 'object')).toHaveLength(
      1,
    )
  })

  test('o membro não é levado a lugar nenhum', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ segmento: 'pedidos' })
    await renderizarTela(<TelaComunidade />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/mural`]: mural() },
    })
    await screen.findByText('Ensaio do louvor às 15h')
    expect(router.push).not.toHaveBeenCalled()
  })
})
