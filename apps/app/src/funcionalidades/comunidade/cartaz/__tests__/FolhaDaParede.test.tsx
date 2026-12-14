import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import { BASE, pedidosPara, renderizarTela } from '@/testes/telas'
import { mostrarToast } from '@/ui/Toast'

import { escapar, htmlDoCartaz } from '../cartaz'
import { imprimirCartaz } from '../imprimirCartaz'
import { TelaFolhaDaParede } from '../TelaFolhaDaParede'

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
jest.mock('../imprimirCartaz', () => ({ imprimirCartaz: jest.fn(async () => 'aberto') }))
jest.mock('@/ui/Toast', () => ({
  ...jest.requireActual('@/ui/Toast'),
  mostrarToast: jest.fn(),
}))

const codigo = (modoEntrada: string) => ({
  [`GET ${BASE}/codigo`]: () => ({
    status: 200,
    corpo: { codigo: 'ABCD2345', link: 'https://x/entrar/ABCD2345', modoEntrada },
  }),
})

beforeEach(() => jest.clearAllMocks())

describe('a folha para imprimir (D136)', () => {
  test('o nome da comunidade nunca vira HTML, e a folha não tem script', () => {
    expect(escapar(`<b>"Jovens" & 'Cia'</b>`)).toBe(
      '&lt;b&gt;&quot;Jovens&quot; &amp; &#39;Cia&#39;&lt;/b&gt;',
    )
    const html = htmlDoCartaz({
      titulo: 'Folha para a parede',
      nome: '<script>alert(1)</script>Jovens',
      convite: 'Aponte a câmera do celular para pedir para entrar',
      qr: 'https://x/entrar/ABCD2345',
      rotuloDoQr: 'QR para entrar na comunidade',
      codigo: 'ou use o código ABCD 2345',
      rodape: 'No app Blesseven',
    })
    expect(html).not.toMatch(/<script/i)
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;Jovens')
    expect(html).toContain('<svg')
    expect(html).toContain('ou use o código ABCD 2345')
    expect(html).toContain('No app Blesseven')
  })
})

describe('Folha para a parede (tela)', () => {
  test('com aprovação: a folha diz o que acontece e "Imprimir ou guardar" manda a folha pronta', async () => {
    await renderizarTela(<TelaFolhaDaParede />, {
      papel: 'admin',
      rotas: codigo('codigo_com_aprovacao'),
    })
    expect(await screen.findByText('Quem apontar a câmera pede para entrar.')).toBeOnTheScreen()
    expect(screen.getByText('Aponte a câmera do celular para pedir para entrar')).toBeOnTheScreen()
    expect(screen.getByText('ou use o código ABCD 2345')).toBeOnTheScreen()
    expect(screen.getByText('No app Blesseven')).toBeOnTheScreen()
    expect(screen.getByLabelText('QR para entrar na comunidade')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: /^Imprimir ou guardar/ }))
    await waitFor(() => expect(imprimirCartaz).toHaveBeenCalledTimes(1))
    const [html, titulo] = jest.mocked(imprimirCartaz).mock.calls[0] ?? []
    expect(titulo).toBe('Folha para a parede')
    expect(html).toContain('Jovens Centro')
    expect(mostrarToast).not.toHaveBeenCalled()
  })

  test('entrada direta: a frase muda; se a impressão não abre, diz em palavras', async () => {
    jest.mocked(imprimirCartaz).mockResolvedValueOnce('falhou')
    await renderizarTela(<TelaFolhaDaParede />, { papel: 'admin', rotas: codigo('codigo_direto') })
    expect(await screen.findByText('Quem apontar a câmera entra na comunidade.')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: /^Imprimir ou guardar/ }))
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({
        texto: 'Não deu para abrir a impressão agora.',
        tipo: 'erro',
      }),
    )
  })

  test('só por convite: sem folha, e o caminho para os ajustes', async () => {
    await renderizarTela(<TelaFolhaDaParede />, { papel: 'admin', rotas: codigo('convite') })
    expect(await screen.findByText('Hoje a entrada é só por convite')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Imprimir ou guardar/ })).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: 'Mudar nos ajustes' }))
    expect(router.push).toHaveBeenLastCalledWith('/ajustes-da-comunidade')
  })

  test('membro não vê o código', async () => {
    const { servidor } = await renderizarTela(<TelaFolhaDaParede />, { papel: 'membro' })
    expect(await screen.findByText('Só a administração vê o código')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'GET', `${BASE}/codigo`)).toHaveLength(0)
  })
})
