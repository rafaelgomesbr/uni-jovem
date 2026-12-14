import { act, render, waitFor } from '@testing-library/react-native'
import { AppState, type AppStateStatus } from 'react-native'

import { api } from '@/servicos/api'
import { tokenDoAparelho } from '@/servicos/notificacoesDoSistema'

import { AgendadorDoAparelho } from '../AgendadorDoAparelho'
import { usePermissaoDoSistema } from '../permissao'

jest.mock('@/servicos/api', () => ({ api: { put: jest.fn() } }))

jest.mock('@/servicos/notificacoesDoSistema', () => ({
  agendarVersiculos: jest.fn(async () => undefined),
  cancelarVersiculos: jest.fn(async () => undefined),
  configurarApresentacao: jest.fn(),
  tokenDoAparelho: jest.fn(),
}))

jest.mock('../permissao', () => ({ usePermissaoDoSistema: jest.fn() }))
// Sem comunidade nestes testes: o versículo é o da lista pronta (D138).
jest.mock('../../versiculo/daComunidade', () => ({
  ...jest.requireActual('../../versiculo/daComunidade'),
  useVersiculoDaComunidade: () => undefined,
}))

jest.mock('../consultas', () => ({
  usePreferenciasDaConta: () => ({ data: { versiculo: { ativo: false, hora: '07:00' } } }),
}))

const TOKEN = { plataforma: 'android' as const, token: 'token-de-teste-do-fcm-123' }

let ouvintes: ((s: AppStateStatus) => void)[] = []

async function voltarAoApp() {
  await act(async () => {
    for (const o of ouvintes) o('active')
  })
}

describe('registro do celular para receber avisos', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    ouvintes = []
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_tipo, ouvinte) => {
      ouvintes.push(ouvinte as (s: AppStateStatus) => void)
      return { remove: () => (ouvintes = ouvintes.filter((o) => o !== ouvinte)) }
    })
    jest.mocked(tokenDoAparelho).mockResolvedValue(TOKEN)
    jest.mocked(api.put).mockResolvedValue({ ok: true })
  })

  test('registra ao abrir e de novo a cada volta ao app', async () => {
    jest.mocked(usePermissaoDoSistema).mockReturnValue('concedida')
    await render(<AgendadorDoAparelho />)
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1))
    expect(api.put).toHaveBeenCalledWith('/api/v1/eu/notificacoes/aparelho', TOKEN)
    await voltarAoApp()
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2))
  })

  test('sem rede na abertura: tenta de novo ao voltar ao app, sem precisar fechá-lo', async () => {
    jest.mocked(usePermissaoDoSistema).mockReturnValue('concedida')
    jest.mocked(api.put).mockRejectedValueOnce(new Error('sem rede'))
    await render(<AgendadorDoAparelho />)
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(1))
    await voltarAoApp()
    await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2))
  })

  test('sem permissão do sistema, não registra nada', async () => {
    jest.mocked(usePermissaoDoSistema).mockReturnValue('negada')
    await render(<AgendadorDoAparelho />)
    await voltarAoApp()
    await act(async () => {
      await Promise.resolve()
    })
    expect(tokenDoAparelho).not.toHaveBeenCalled()
    expect(api.put).not.toHaveBeenCalled()
  })
})
