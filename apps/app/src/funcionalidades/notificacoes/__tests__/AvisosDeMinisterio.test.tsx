import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import { COMUNIDADE, pedidosPara, renderizarTela } from '@/testes/telas'

import { destinoDaNotificacao, rotaDoDestino, type NotificacaoDaCaixa } from '../caixa'
import { TelaCaixaDeNotificacoes } from '../TelaCaixaDeNotificacoes'

/**
 * Os avisos de ministério na caixa (ADR 0010, M7): entrou ou virou líder abre o ministério; o
 * encontro que passou para o ministério abre o encontro; tirado do ministério ou sem a liderança
 * (sem alvo) abre a lista dos ministérios. Abrir qualquer um relê a sessão, para os botões de quem
 * organiza refletirem a liderança na hora.
 */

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

const CAIXA = '/api/v1/eu/notificacoes/caixa'

function aviso(parcial: Partial<NotificacaoDaCaixa> = {}): NotificacaoDaCaixa {
  return {
    id: 'n-001',
    tipo: 'ministerios',
    titulo: 'Ministérios',
    texto: 'Você não lidera mais o ministério Música.',
    comunidade: { id: COMUNIDADE, nome: 'Jovens Centro' },
    destino: null,
    assunto: null,
    eventoId: null,
    lida: false,
    lidaEm: null,
    criadoEm: new Date().toISOString(),
    ...parcial,
  }
}

beforeEach(() => jest.clearAllMocks())

describe('destino dos avisos de ministério', () => {
  test('ministério, encontro e, sem alvo, a lista', () => {
    expect(
      rotaDoDestino(
        destinoDaNotificacao(
          aviso({ destino: { tela: 'ministerio', comunidadeId: COMUNIDADE, ministerioId: 'm1' } }),
        ),
      ),
    ).toEqual({ pathname: '/ministerios/[ministerioId]', params: { ministerioId: 'm1' } })
    // "O encontro passou para o seu ministério": abre o encontro, mesmo que a API mande o ministério.
    expect(
      rotaDoDestino(
        destinoDaNotificacao(
          aviso({
            eventoId: 'e1',
            destino: { tela: 'ministerio', comunidadeId: COMUNIDADE, ministerioId: 'm1' },
          }),
        ),
      ),
    ).toEqual({ pathname: '/evento/[eventoId]', params: { eventoId: 'e1' } })
    expect(rotaDoDestino(destinoDaNotificacao(aviso()))).toBe('/ministerios')
    // Os outros tipos sem destino continuam sem rota.
    expect(destinoDaNotificacao(aviso({ tipo: 'avisos' }))).toBeNull()
  })

  test('abrir um aviso de ministério relê a sessão e abre a lista dos ministérios', async () => {
    const { servidor } = await renderizarTela(<TelaCaixaDeNotificacoes />, {
      rotas: {
        [`GET ${CAIXA}/nao-lidas`]: () => ({ status: 200, corpo: { naoLidas: 1 } }),
        [`GET ${CAIXA}`]: () => ({
          status: 200,
          corpo: { notificacoes: [aviso()], proximoCursor: null },
        }),
        [`POST ${CAIXA}/n-001/lida`]: () => ({ status: 200, corpo: { ok: true } }),
      },
    })
    await screen.findByRole('button', { name: /^Nova\. Novidade\. Ministérios\./ })
    const antes = pedidosPara(servidor, 'GET', '/api/v1/eu').length
    await fireEvent.press(screen.getByRole('button', { name: /^Nova\. Novidade\. Ministérios\./ }))
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/ministerios'))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'GET', '/api/v1/eu').length).toBeGreaterThan(antes),
    )
  })
})
