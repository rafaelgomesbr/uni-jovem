import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import { BASE, COMUNIDADE, pedidosPara, renderizarTela, respostaEu } from '@/testes/telas'
import { reiniciarAcordeoesDaSessao } from '@/ui/Acordeao'
import { mostrarToast } from '@/ui/Toast'

import { TelaPerfil } from '../TelaPerfil'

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

function euComoCriador() {
  const base = respostaEu('admin')
  return () => ({ status: 200, corpo: { ...base, conta: { ...base.conta, criador: true } } })
}

/** O detalhe da comunidade com o id público (para "Denunciar comunidade"). */
const DETALHE = () => ({
  status: 200,
  corpo: {
    id: COMUNIDADE,
    idPublico: 'publico-123',
    nome: 'Jovens Centro',
    cor: '#5B4BDB',
    fuso: 'America/Sao_Paulo',
    estado: 'ativa',
    validadeOfflineDias: 14,
    retencaoInscricoesDias: 90,
    versao: 1,
    meuPapel: 'membro',
  },
})

/** Os módulos da comunidade moram na aba Comunidade, nunca no Perfil (D57). */
const DA_COMUNIDADE = [
  'Avisos',
  'Oração',
  'Pedidos de oração',
  'Sugestões',
  'Biblioteca',
  'Relatórios',
  'Locais',
  'Modelos',
  'Denúncias',
]

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarAcordeoesDaSessao()
})

describe('Perfil da versão C: a pessoa e três grupos (D140)', () => {
  test('a pessoa, a função e "Editar"; a foto não é outro botão para o mesmo lugar', async () => {
    await renderizarTela(<TelaPerfil />, { papel: 'admin' })
    expect(await screen.findByText('Administração')).toBeOnTheScreen()
    expect(screen.getByLabelText('Comunidade Jovens Centro, Administrador.')).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Editar o perfil' }))
    expect(router.push).toHaveBeenLastCalledWith('/editar-perfil')
    expect(screen.queryByRole('button', { name: /^Editar perfil\. / })).toBeNull()
  })

  test('VOCÊ, AJUSTES e AJUDA, cada linha para o seu destino, e nenhum módulo da comunidade', async () => {
    await renderizarTela(<TelaPerfil />, { papel: 'admin' })
    for (const grupo of ['VOCÊ', 'AJUSTES', 'AJUDA']) {
      expect(await screen.findByText(grupo)).toBeOnTheScreen()
    }
    const usuario = userEvent.setup()
    for (const [nome, destino] of [
      ['Minha escala e dias em que não posso', '/minha-escala'],
      ['Suas comunidades. Agora em Jovens Centro', '/trocar-comunidade'],
      ['Quando o app me avisa', '/notificacoes'],
      ['Segurança', '/conta/seguranca'],
      ['Sem internet', '/pendencias'],
      ['Dúvidas e contato', '/ajuda'],
      ['Privacidade e dados', '/privacidade'],
    ] as const) {
      await usuario.press(await screen.findByRole('button', { name: new RegExp(`^${nome}`) }))
      expect(router.push).toHaveBeenLastCalledWith(destino)
    }
    await usuario.press(screen.getByRole('button', { name: /^Rever o passeio/ }))
    expect(router.push).toHaveBeenLastCalledWith({ pathname: '/passeio', params: { rever: '1' } })
    for (const nome of DA_COMUNIDADE) {
      expect(screen.queryByRole('button', { name: new RegExp(`^${nome}[.]`) })).toBeNull()
    }
    // Só o Criador vê o grupo dele; "Mais opções" e a versão saíram daqui.
    expect(screen.queryByText('SÓ PARA VOCÊ, CRIADOR')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Mais opções/ })).toBeNull()
    expect(screen.queryByText(/^Blesseven \d/)).toBeNull()
  })

  test('a linha da comunidade tem o nome dela; entrar, sair e denunciar moram em "Suas comunidades"', async () => {
    await renderizarTela(<TelaPerfil />, { papel: 'membro', rotas: { [`GET ${BASE}`]: DETALHE } })
    expect(
      await screen.findByText('Trocar de comunidade, entrar em outra ou sair'),
    ).toBeOnTheScreen()
    // O nome está no cabeçalho e na linha.
    expect(screen.getAllByText('Jovens Centro').length).toBeGreaterThanOrEqual(2)
    expect(screen.queryByRole('button', { name: /^Entrar em outra/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Criar comunidade/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Sair de Jovens/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Denunciar/ })).toBeNull()
    expect(screen.getAllByRole('button', { name: /^Segurança/ })).toHaveLength(1)
  })

  test('"Quando o app me avisa" diz o nível escolhido', async () => {
    await renderizarTela(<TelaPerfil />, {
      papel: 'membro',
      rotas: {
        'GET /api/v1/eu/notificacoes': () => ({
          status: 200,
          corpo: {
            versiculo: { ativo: false, hora: '07:00' },
            nivel: 'essencial',
            silencioNoturno: true,
            silencioNoEncontro: true,
            aparelhoAtual: false,
          },
        }),
      },
    })
    expect(await screen.findByText('O essencial')).toBeOnTheScreen()
  })

  test('"Sem internet" mostra o que falta enviar, em texto', async () => {
    await renderizarTela(<TelaPerfil />, { papel: 'membro' })
    expect(
      await screen.findByRole('button', {
        name: 'Sem internet. O que está guardado neste aparelho',
      }),
    ).toBeOnTheScreen()
  })
})

describe('Plataforma, só do Criador', () => {
  test('o Criador vê o grupo dele, com a Plataforma e a transferência', async () => {
    await renderizarTela(<TelaPerfil />, { rotas: { 'GET /api/v1/eu': euComoCriador() } })
    expect(await screen.findByText('SÓ PARA VOCÊ, CRIADOR')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: /^Plataforma/ }))
    expect(router.push).toHaveBeenLastCalledWith('/plataforma')
    await fireEvent.press(screen.getByRole('button', { name: /^Transferência de propriedade/ }))
    expect(router.push).toHaveBeenLastCalledWith('/plataforma/transferencia')
    expect(screen.queryByRole('button', { name: 'Criar comunidade' })).toBeNull()
  })
})

describe('Segurança: o alerta "Desligado" é de quem administra', () => {
  const semDoisFatores = (papel: 'membro' | 'organizador' | 'admin') => () => {
    const base = respostaEu(papel)
    return { status: 200, corpo: { ...base, conta: { ...base.conta, doisFatores: false } } }
  }

  test('membro não vê o chip; administrador vê, com texto', async () => {
    const membro = await renderizarTela(<TelaPerfil />, {
      papel: 'membro',
      rotas: { 'GET /api/v1/eu': semDoisFatores('membro') },
    })
    expect(await screen.findByRole('button', { name: 'Segurança.' })).toBeOnTheScreen()
    expect(screen.queryByText('Desligado')).toBeNull()
    await membro.unmount()

    await renderizarTela(<TelaPerfil />, {
      papel: 'admin',
      rotas: { 'GET /api/v1/eu': semDoisFatores('admin') },
    })
    expect(await screen.findByText('Desligado')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Segurança. Código extra ao entrar desligado.' }),
    ).toBeOnTheScreen()
  })

  test('com o código extra ligado, todos veem "Ligado", com texto', async () => {
    await renderizarTela(<TelaPerfil />, {
      papel: 'membro',
      rotas: {
        'GET /api/v1/eu': () => {
          const base = respostaEu('membro')
          return { status: 200, corpo: { ...base, conta: { ...base.conta, doisFatores: true } } }
        },
      },
    })
    expect(await screen.findByText('Ligado')).toBeOnTheScreen()
  })
})

describe('Sair: um segundo toque no próprio botão, sem diálogo', () => {
  afterEach(() => jest.useRealTimers())

  test('o primeiro toque só arma ("Toque de novo para sair"); o segundo sai e avisa', async () => {
    const { servidor } = await renderizarTela(<TelaPerfil />, {
      papel: 'membro',
      rotas: { 'POST /api/auth/sair': () => ({ status: 200, corpo: { ok: true } }) },
    })
    await fireEvent.press(await screen.findByRole('button', { name: 'Sair da conta' }))
    const armado = await screen.findByRole('button', { name: 'Toque de novo para sair' })
    expect(pedidosPara(servidor, 'POST', '/api/auth/sair')).toHaveLength(0)

    await fireEvent.press(armado)
    await waitFor(() => expect(pedidosPara(servidor, 'POST', '/api/auth/sair')).toHaveLength(1))
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({
        texto: 'Você saiu. Seus dados neste aparelho foram apagados.',
      }),
    )
  })

  test('sem o segundo toque, volta a "Sair" depois de 4 segundos', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] })
    const { servidor } = await renderizarTela(<TelaPerfil />, { papel: 'membro' })
    await fireEvent.press(await screen.findByRole('button', { name: 'Sair da conta' }))
    expect(await screen.findByRole('button', { name: 'Toque de novo para sair' })).toBeOnTheScreen()
    await act(async () => {
      jest.advanceTimersByTime(4100)
    })
    expect(await screen.findByRole('button', { name: 'Sair da conta' })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Toque de novo para sair' })).toBeNull()
    expect(pedidosPara(servidor, 'POST', '/api/auth/sair')).toHaveLength(0)
  })
})
