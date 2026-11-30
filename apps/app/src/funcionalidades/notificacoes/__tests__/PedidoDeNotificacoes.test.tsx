import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { usePathname } from 'expo-router'

import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'
import { renderizarTela } from '@/testes/telas'
import { HospedeiroDeToast } from '@/ui/Toast'

import { abrirAjustes } from '@/servicos/notificacoesDoSistema'

import { pedirPermissaoEmContexto, usePermissaoDoSistema } from '../permissao'
import {
  ADIAR_DESLIGADOS_POR_MS,
  ADIAR_POR_MS,
  CHAVE_DO_ADIAMENTO,
  CHAVE_DO_ADIAMENTO_DESLIGADOS,
  PedidoDeNotificacoes,
  TITULO_DESLIGADOS,
  TITULO_DO_PEDIDO,
} from '../PedidoDeNotificacoes'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  usePathname: jest.fn(() => '/'),
}))

jest.mock('../permissao', () => ({
  usePermissaoDoSistema: jest.fn(),
  pedirPermissaoEmContexto: jest.fn(),
}))

jest.mock('@/servicos/notificacoesDoSistema', () => ({
  abrirAjustes: jest.fn(async () => undefined),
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

describe('pedido de notificação ao abrir o app', () => {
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

  test('"Agora não" fecha e pergunta de novo ao abrir o app no dia seguinte', async () => {
    await abrir('nao_perguntada')
    await fireEvent.press(await screen.findByRole('button', { name: 'Agora não' }))
    await waitFor(() => expect(screen.queryByText(TITULO_DO_PEDIDO)).toBeNull())
    const [chave, ate] = jest.mocked(gravarPreferenciaLocal).mock.calls[0]!
    expect(chave).toBe(CHAVE_DO_ADIAMENTO)
    expect(ADIAR_POR_MS).toBe(24 * 60 * 60 * 1000)
    expect(ate as number).toBeGreaterThan(Date.now() + ADIAR_POR_MS - 60_000)
    expect(ate as number).toBeLessThan(Date.now() + ADIAR_POR_MS + 60_000)
    expect(pedirPermissaoEmContexto).not.toHaveBeenCalled()
  })

  test('"Ligar os avisos" e o sistema recusa: não emenda a folha dos desligados', async () => {
    jest.mocked(pedirPermissaoEmContexto).mockResolvedValue('negada')
    await abrir('nao_perguntada')
    await fireEvent.press(await screen.findByRole('button', { name: 'Ligar os avisos' }))
    expect(await screen.findByText(/Os avisos ficaram desligados/)).toBeOnTheScreen()
    expect(gravarPreferenciaLocal).toHaveBeenCalledWith(
      CHAVE_DO_ADIAMENTO_DESLIGADOS,
      expect.any(Number),
    )
  })

  test('quem desligou no sistema vê como ligar nos Ajustes', async () => {
    await abrir('negada')
    expect(await screen.findByText(TITULO_DESLIGADOS)).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Abrir os Ajustes' }))
    expect(abrirAjustes).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByText(TITULO_DESLIGADOS)).toBeNull())
    expect(pedirPermissaoEmContexto).not.toHaveBeenCalled()
  })

  test('desligados: "Agora não" lembra de novo só daqui a uma semana', async () => {
    await abrir('negada')
    await fireEvent.press(await screen.findByRole('button', { name: 'Agora não' }))
    await waitFor(() => expect(screen.queryByText(TITULO_DESLIGADOS)).toBeNull())
    const [chave, ate] = jest.mocked(gravarPreferenciaLocal).mock.calls[0]!
    expect(chave).toBe(CHAVE_DO_ADIAMENTO_DESLIGADOS)
    expect(ate as number).toBeGreaterThan(Date.now() + ADIAR_DESLIGADOS_POR_MS - 60_000)
  })

  test('adiado ainda valendo: não pergunta nem lembra', async () => {
    jest.mocked(lerPreferenciaLocal).mockResolvedValue(Date.now() + 1000 * 60)
    await abrir('nao_perguntada')
    await waitFor(() => expect(lerPreferenciaLocal).toHaveBeenCalled())
    expect(screen.queryByText(TITULO_DO_PEDIDO)).toBeNull()
    await abrir('negada')
    await waitFor(() => expect(lerPreferenciaLocal).toHaveBeenCalled())
    expect(screen.queryByText(TITULO_DESLIGADOS)).toBeNull()
  })

  test.each<Estado>(['concedida', 'indisponivel', null])(
    'com os avisos ligados ou sem push (%s), nada aparece',
    async (estado) => {
      await abrir(estado)
      await waitFor(() => expect(lerPreferenciaLocal).toHaveBeenCalled())
      expect(screen.queryByText(TITULO_DO_PEDIDO)).toBeNull()
      expect(screen.queryByText(TITULO_DESLIGADOS)).toBeNull()
    },
  )

  test('nas boas-vindas, que já fazem a mesma pergunta, a folha não aparece', async () => {
    jest.mocked(usePathname).mockReturnValue('/boas-vindas')
    await abrir('nao_perguntada')
    await waitFor(() => expect(lerPreferenciaLocal).toHaveBeenCalled())
    expect(screen.queryByText(TITULO_DO_PEDIDO)).toBeNull()
  })
})
