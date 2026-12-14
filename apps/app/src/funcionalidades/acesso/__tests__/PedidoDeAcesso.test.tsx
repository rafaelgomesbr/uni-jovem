import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import { pedidosPara, renderizarTela, respostaEu } from '@/testes/telas'
import { confirmar } from '@/utilidades/confirmar'

import { TelaComecePorAqui } from '../../entrada/TelaComecePorAqui'
import { TelaLevarParaAIgreja } from '../TelaLevarParaAIgreja'
import { TelaPedirAcesso } from '../TelaPedirAcesso'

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

const ROTA = '/api/v1/eu/pedido-de-acesso'
const PEDIDO = {
  id: '77777777-7777-4777-8777-000000000001',
  igreja: 'Igreja da Vila',
  cidade: 'Campinas, SP',
  estado: 'novo',
  criadoEm: '2026-12-01T12:00:00.000Z',
}

/** A conta sem nenhuma comunidade: é quem vê "Levar para a minha igreja". */
function semComunidade() {
  const base = respostaEu('membro')
  return () => ({ status: 200, corpo: { conta: base.conta, comunidades: [] } })
}

function comPedido(pedido: typeof PEDIDO | null) {
  return () => ({ status: 200, corpo: { pedido } })
}

beforeEach(() => {
  jest.mocked(router.push).mockClear()
  jest.mocked(router.replace).mockClear()
  jest.mocked(confirmar).mockClear()
})

describe('Levar para a minha igreja (ADR 0013)', () => {
  test('sem pedido: três exemplos e UMA ação, que abre o formulário', async () => {
    await renderizarTela(<TelaLevarParaAIgreja />, {
      rotas: { 'GET /api/v1/eu': semComunidade(), [`GET ${ROTA}`]: comPedido(null) },
    })

    expect(await screen.findByText('O roteiro do culto')).toBeOnTheScreen()
    expect(screen.getByText('A escala')).toBeOnTheScreen()
    expect(screen.getByText('Na hora do culto')).toBeOnTheScreen()
    // Cada cartão diz que é exemplo: nada aqui parece dado de verdade.
    expect(screen.getAllByText('Exemplo')).toHaveLength(3)

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Pedir acesso para a minha igreja' }),
    )
    expect(router.push).toHaveBeenCalledWith('/pedir-acesso')
  })

  test('nada de preço, pagamento ou site (regra das lojas)', async () => {
    await renderizarTela(<TelaLevarParaAIgreja />, {
      rotas: { 'GET /api/v1/eu': semComunidade(), [`GET ${ROTA}`]: comPedido(null) },
    })
    await screen.findByRole('button', { name: 'Pedir acesso para a minha igreja' })
    expect(screen.queryByText(/R\$|preço|pagamento|assinatura|plano|grátis|http/i)).toBeNull()
  })

  test('com pedido esperando: a situação no lugar do botão, e dá para cancelar', async () => {
    const { servidor } = await renderizarTela(<TelaLevarParaAIgreja />, {
      rotas: {
        'GET /api/v1/eu': semComunidade(),
        [`GET ${ROTA}`]: comPedido(PEDIDO),
        [`DELETE ${ROTA}/${PEDIDO.id}`]: () => ({ status: 204, corpo: null }),
      },
    })

    expect(await screen.findByText('Seu pedido de acesso')).toBeOnTheScreen()
    expect(screen.getByText('Igreja da Vila')).toBeOnTheScreen()
    expect(screen.getByText('Recebido')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Pedir acesso para a minha igreja' })).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: 'Cancelar pedido' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'DELETE', `${ROTA}/${PEDIDO.id}`)).toHaveLength(1),
    )
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Cancelar o pedido?', destrutivo: true }),
    )
  })

  test('pedido que não seguiu: a frase explica e a pessoa pode pedir de novo', async () => {
    await renderizarTela(<TelaLevarParaAIgreja />, {
      rotas: {
        'GET /api/v1/eu': semComunidade(),
        [`GET ${ROTA}`]: comPedido({ ...PEDIDO, estado: 'recusado' }),
      },
    })
    expect(await screen.findByText('Não seguimos')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Pedir acesso para a minha igreja' }),
    ).toBeOnTheScreen()
  })
})

describe('Pedir acesso (ADR 0013)', () => {
  test('sem igreja e cidade o pedido não sai, e cada campo diz o que falta', async () => {
    const { servidor } = await renderizarTela(<TelaPedirAcesso />, {
      rotas: { 'GET /api/v1/eu': semComunidade() },
    })
    await fireEvent.press(await screen.findByRole('button', { name: 'Enviar pedido' }))
    expect(await screen.findByText('Escreva o nome da igreja.')).toBeOnTheScreen()
    expect(screen.getByText('Escreva a cidade.')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', ROTA)).toHaveLength(0)
  })

  test('envia a igreja, a cidade e o WhatsApp; depois diz o que acontece agora', async () => {
    const { servidor } = await renderizarTela(<TelaPedirAcesso />, {
      rotas: {
        'GET /api/v1/eu': semComunidade(),
        [`POST ${ROTA}`]: () => ({ status: 201, corpo: { pedido: PEDIDO } }),
      },
    })
    await fireEvent.changeText(await screen.findByLabelText('Nome da igreja'), ' Igreja da Vila ')
    await fireEvent.changeText(screen.getByLabelText('Cidade e estado'), 'Campinas, SP')
    await fireEvent.changeText(screen.getByLabelText('WhatsApp (opcional)'), '(19) 91234-5678')
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar pedido' }))

    expect(await screen.findByText('Aguardando a nossa resposta')).toBeOnTheScreen()
    const envios = pedidosPara(servidor, 'POST', ROTA)
    expect(envios).toHaveLength(1)
    // Campo vazio não vai (o servidor trata ausência, não texto em branco).
    expect(envios[0]?.corpo).toEqual({
      igreja: 'Igreja da Vila',
      cidade: 'Campinas, SP',
      whatsapp: '(19) 91234-5678',
    })

    await fireEvent.press(screen.getByRole('button', { name: 'Voltar para o início' }))
    expect(router.replace).toHaveBeenCalledWith('/')
  })

  test('recusa do servidor aparece em palavras e o que foi escrito fica', async () => {
    await renderizarTela(<TelaPedirAcesso />, {
      rotas: {
        'GET /api/v1/eu': semComunidade(),
        [`POST ${ROTA}`]: () => ({
          status: 422,
          corpo: {
            erro: 'whatsapp_invalido',
            mensagem: 'Confira o WhatsApp: escreva com DDD, por exemplo (11) 91234-5678.',
          },
        }),
      },
    })
    await fireEvent.changeText(await screen.findByLabelText('Nome da igreja'), 'Igreja da Vila')
    await fireEvent.changeText(screen.getByLabelText('Cidade e estado'), 'Campinas, SP')
    await fireEvent.changeText(screen.getByLabelText('WhatsApp (opcional)'), '123')
    await fireEvent.press(screen.getByRole('button', { name: 'Enviar pedido' }))

    expect(await screen.findByText('O pedido não foi enviado')).toBeOnTheScreen()
    expect(
      screen.getByText('Confira o WhatsApp: escreva com DDD, por exemplo (11) 91234-5678.'),
    ).toBeOnTheScreen()
    expect(screen.getByLabelText('Nome da igreja')).toHaveProp('value', 'Igreja da Vila')
  })
})

describe('Início sem comunidade (ADR 0013)', () => {
  test('"Levar para a minha igreja" no lugar de "Criar uma comunidade"', async () => {
    await renderizarTela(<TelaComecePorAqui />, {
      rotas: {
        'GET /api/v1/eu': semComunidade(),
        'GET /api/v1/eu/pedidos': () => ({ status: 200, corpo: { pedidos: [] } }),
        [`GET ${ROTA}`]: comPedido(null),
      },
    })
    await fireEvent.press(await screen.findByRole('button', { name: /^Levar para a minha igreja/ }))
    expect(router.push).toHaveBeenCalledWith('/levar-para-a-igreja')
    expect(screen.queryByRole('button', { name: /^Criar uma comunidade/ })).toBeNull()
  })

  test('quem já pediu vê a situação do pedido sem precisar procurar', async () => {
    await renderizarTela(<TelaComecePorAqui />, {
      rotas: {
        'GET /api/v1/eu': semComunidade(),
        'GET /api/v1/eu/pedidos': () => ({ status: 200, corpo: { pedidos: [] } }),
        [`GET ${ROTA}`]: comPedido({ ...PEDIDO, estado: 'em_conversa' }),
      },
    })
    expect(await screen.findByText('Seu pedido de acesso')).toBeOnTheScreen()
    expect(screen.getByText('Em conversa')).toBeOnTheScreen()
  })
})
