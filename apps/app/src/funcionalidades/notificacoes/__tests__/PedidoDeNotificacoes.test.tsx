import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { usePathname } from 'expo-router'

import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'
import { renderizarTela } from '@/testes/telas'
import { HospedeiroDeToast } from '@/ui/Toast'

import { pedirPermissaoEmContexto, usePermissaoDoSistema } from '../permissao'
import { ADIAR_POR_MS, PedidoDeNotificacoes, TITULO_DO_PEDIDO } from '../PedidoDeNotificacoes'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  usePathname: jest.fn(() => '/'),
}))

jest.mock('../permissao', () => ({
  usePermissaoDoSistema: jest.fn(),
  pedirPermissaoEmContexto: jest.fn(),
}))

jest.mock('@/estado/preferenciaLocal', () => ({
  lerPreferenciaLocal: jest.fn(async () => null),
  gravarPreferenciaLocal: jest.fn(async () => undefined),
}))

type Estado = 'concedida' | 'negada' | 'nao_perguntada' | 'indisponivel' | null

async function abrir(estado: Estado) {
  jest.mocked(usePermissaoDoSistema).mockReturnValue(estado)
  return renderizarTela(
    <>
      <PedidoDeNotificacoes />
      <HospedeiroDeToast />
    </>,
    { papel: 'membro' },
  )
}

describe('pedido de notificação logo depois de entrar', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(usePathname).mockReturnValue('/')
    jest.mocked(lerPreferenciaLocal).mockResolvedValue(null)
  })

  test('quem nunca respondeu vê a explicação e liga os avisos com um toque', async () => {
    jest.mocked(pedirPermissaoEmContexto).mockResolvedValue('concedida')
    await abrir('nao_perguntada')
    expect(await screen.findByText(TITULO_DO_PEDIDO)).toBeOnTheScreen()
    // O pedido do sistema só vem depois do toque (TC-09).
    expect(pedirPermissaoEmContexto).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByRole('button', { name: 'Ligar os avisos' }))
    expect(await screen.findByText('Avisos ligados.')).toBeOnTheScreen()
    expect(pedirPermissaoEmContexto).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByText(TITULO_DO_PEDIDO)).toBeNull())
  })

  test('"Agora não" fecha e só pergunta de novo daqui a uma semana', async () => {
    await abrir('nao_perguntada')
    await fireEvent.press(await screen.findByRole('button', { name: 'Agora não' }))
    await waitFor(() => expect(screen.queryByText(TITULO_DO_PEDIDO)).toBeNull())
    const [chave, ate] = jest.mocked(gravarPreferenciaLocal).mock.calls[0]!
    expect(chave).toBe('uj.pedidoDeNotificacoes.adiadoAte')
    expect(ate as number).toBeGreaterThan(Date.now() + ADIAR_POR_MS - 60_000)
    expect(pedirPermissaoEmContexto).not.toHaveBeenCalled()
  })

  test('adiado há menos de uma semana: não pergunta', async () => {
    jest.mocked(lerPreferenciaLocal).mockResolvedValue(Date.now() + 1000 * 60)
    await abrir('nao_perguntada')
    await waitFor(() => expect(lerPreferenciaLocal).toHaveBeenCalled())
    expect(screen.queryByText(TITULO_DO_PEDIDO)).toBeNull()
  })

  test.each<Estado>(['concedida', 'negada', 'indisponivel'])(
    'quem já respondeu ao sistema (%s) não vê a pergunta',
    async (estado) => {
      await abrir(estado)
      await waitFor(() => expect(lerPreferenciaLocal).toHaveBeenCalled())
      expect(screen.queryByText(TITULO_DO_PEDIDO)).toBeNull()
    },
  )

  test('nas boas-vindas, que já fazem a mesma pergunta, a folha não aparece', async () => {
    jest.mocked(usePathname).mockReturnValue('/boas-vindas')
    await abrir('nao_perguntada')
    await waitFor(() => expect(lerPreferenciaLocal).toHaveBeenCalled())
    expect(screen.queryByText(TITULO_DO_PEDIDO)).toBeNull()
  })
})
