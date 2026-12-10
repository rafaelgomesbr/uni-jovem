/**
 * Aviso de mudança dos Termos e da Política (Termos, seção 17): quem ainda não aceitou a versão
 * vigente vê uma vez por aparelho; quem já aceitou (`termosEmDia`, da API) não vê.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

import { AvisoDosTermos, VERSAO_DOS_TERMOS } from '../AvisoDosTermos'

const mockSessao: { conta: { id: string; termosEmDia?: boolean } | null } = { conta: null }
const mockGuardado = new Map<string, unknown>()
const mockAbrirDocumento = jest.fn()

jest.mock('@/estado/sessao', () => ({ useSessao: () => mockSessao }))
jest.mock('@/estado/preferenciaLocal', () => ({
  lerPreferenciaLocal: async (chave: string) => mockGuardado.get(chave) ?? null,
  gravarPreferenciaLocal: async (chave: string, valor: unknown) => {
    mockGuardado.set(chave, valor)
  },
}))
jest.mock('../TelaPrivacidade', () => ({
  abrirDocumento: (caminho: string) => mockAbrirDocumento(caminho),
}))

const TITULO = 'Os Termos de Uso e a Política de Privacidade mudaram'

describe('aviso de mudança dos Termos e da Política', () => {
  beforeEach(() => {
    mockGuardado.clear()
    mockAbrirDocumento.mockClear()
    mockSessao.conta = { id: 'conta-1', termosEmDia: false }
  })

  test('quem ainda não aceitou a versão vigente vê o aviso, com o que mudou e os dois documentos', async () => {
    await render(<AvisoDosTermos />)
    expect(await screen.findByText(TITULO)).toBeOnTheScreen()
    expect(
      screen.getByText(
        'Agora a comunidade de cada igreja é criada a pedido dela, e os documentos ganharam regras novas para as igrejas. Para você, nada muda no uso do app. Leia o que mudou.',
      ),
    ).toBeOnTheScreen()
    await fireEvent.press(screen.getByText('Ler os Termos de Uso'))
    await fireEvent.press(screen.getByText('Ler a Política de Privacidade'))
    expect(mockAbrirDocumento.mock.calls).toEqual([['/termos'], ['/privacidade']])
  })

  test('"Entendi" some com o aviso e guarda a escolha por conta e por versão', async () => {
    await render(<AvisoDosTermos />)
    await fireEvent.press(await screen.findByText('Entendi'))
    await waitFor(() => expect(screen.queryByText(TITULO)).toBeNull())
    expect(mockGuardado.get(`uj.aviso-dos-termos.${VERSAO_DOS_TERMOS}.conta-1`)).toBe(true)
  })

  test('quem dispensou o aviso da versão anterior vê o da versão nova', async () => {
    mockGuardado.set('uj.aviso-dos-termos.0.3.conta-1', true)
    await render(<AvisoDosTermos />)
    expect(await screen.findByText(TITULO)).toBeOnTheScreen()
  })

  test('quem já aceitou os documentos vigentes não vê nada', async () => {
    mockSessao.conta = { id: 'conta-1', termosEmDia: true }
    await render(<AvisoDosTermos />)
    // Dá tempo de qualquer leitura do aparelho terminar antes de conferir a ausência.
    await waitFor(() => expect(screen.queryByText(TITULO)).toBeNull())
  })
})
