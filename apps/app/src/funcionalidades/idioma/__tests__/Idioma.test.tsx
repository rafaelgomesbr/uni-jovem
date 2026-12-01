/**
 * Idioma de cada pessoa (D102): a linha "Idioma" do Perfil troca o app na hora (sem reiniciar) e
 * grava na conta; o idioma da conta vale ao abrir; a falha ao gravar volta tudo ao que era; sem
 * sessão, a tela Entrar segue o celular e troca só neste aparelho; os pedidos levam o idioma no
 * `Accept-Language`.
 */
import { QueryClientProvider } from '@tanstack/react-query'
import { render, screen, userEvent, waitFor } from '@testing-library/react-native'
import * as SecureStore from 'expo-secure-store'
import { Dimensions } from 'react-native'

import { ProvedorDeSessao } from '@/estado/sessao'
import { CHAVE_DO_IDIOMA, definirIdiomaAtivo } from '@/i18n'
import { api } from '@/servicos/api'
import { clienteDeConsultaDeTeste, servidorFalso } from '@/testes/dubles'
import { pedidosPara, renderizarTela, respostaEu } from '@/testes/telas'
import { mostrarToast } from '@/ui/Toast'

import { reiniciarAberturaParaTeste } from '../../autenticacao/aberturaDaEntrada'
import { TelaEntrar } from '../../autenticacao/TelaEntrar'
import { TelaPerfil } from '../../perfil/TelaPerfil'
import { IdiomaDaSessao } from '../IdiomaDaSessao'

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
  },
  useLocalSearchParams: jest.fn(() => ({})),
  useIsFocused: jest.fn(() => true),
  usePreventRemove: jest.fn(() => jest.fn()),
}))
jest.mock('@/ui/Toast', () => ({
  ...jest.requireActual('@/ui/Toast'),
  mostrarToast: jest.fn(),
}))

const cofre = (SecureStore as unknown as { __cofre: Map<string, string> }).__cofre
const localizacao = jest.requireMock('expo-localization') as {
  __definirLocais: (locais: { languageTag: string }[]) => void
}

/** `GET /api/v1/eu` que lembra o idioma gravado pelo `PATCH`, como a API. */
function contaQueGuardaOIdioma(inicial: string | null = null) {
  let idioma = inicial
  const base = respostaEu('membro')
  return {
    'GET /api/v1/eu': () => ({
      status: 200,
      corpo: { ...base, conta: { ...base.conta, idioma } },
    }),
    'PATCH /api/v1/eu': (p: { corpo?: unknown }) => {
      idioma = (p.corpo as { idioma?: string | null } | undefined)?.idioma ?? null
      return { status: 200, corpo: { ok: true, idioma } }
    },
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  cofre.clear()
  localizacao.__definirLocais([])
  definirIdiomaAtivo('pt-BR')
})

describe('Perfil: a linha Idioma', () => {
  test('em português por padrão; escolher English e depois Español troca o app na hora e grava na conta', async () => {
    const { servidor } = await renderizarTela(<TelaPerfil />, { rotas: contaQueGuardaOIdioma() })
    const usuario = userEvent.setup()

    const linha = await screen.findByRole('button', {
      name: 'Idioma. Seguir o celular (Português)',
    })
    expect(screen.getByRole('button', { name: /^Ajustes de notificação/ })).toBeOnTheScreen()

    await usuario.press(linha)
    // Cada idioma escrito nele mesmo, e "Seguir o celular" diz qual é o do celular.
    for (const nome of ['Seguir o celular', 'Português', 'English', 'Español']) {
      expect(screen.getByRole('radio', { name: nome })).toBeOnTheScreen()
    }
    expect(screen.getByText('Agora: Português')).toBeOnTheScreen()
    await usuario.press(screen.getByRole('radio', { name: 'English' }))

    // Inglês na hora, sem reiniciar nada.
    expect(await screen.findByRole('button', { name: 'Language. English' })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /^Notification settings/ })).toBeOnTheScreen()
    expect(screen.getByText('Member · Jovens Centro')).toBeOnTheScreen()
    expect(screen.queryByText('Ajustes de notificação')).toBeNull()
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu').map((p) => p.corpo)).toEqual([
        { idioma: 'en' },
      ]),
    )

    await usuario.press(screen.getByRole('button', { name: 'Language. English' }))
    await usuario.press(screen.getByRole('radio', { name: 'Español' }))
    expect(await screen.findByRole('button', { name: 'Idioma. Español' })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /^Ajustes de notificaciones/ })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: /^Seguridad/ })).toBeOnTheScreen()
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu').at(-1)?.corpo).toEqual({ idioma: 'es' }),
    )
    // A conta relida já vem com o espanhol, e o pedido diz o idioma do app.
    await waitFor(() =>
      expect(
        pedidosPara(servidor, 'GET', '/api/v1/eu').some(
          (p) => p.cabecalhos['accept-language'] === 'es',
        ),
      ).toBe(true),
    )
  })

  test('"Seguir o celular" grava null na conta e volta ao idioma do celular', async () => {
    const { servidor } = await renderizarTela(<TelaPerfil />, {
      rotas: contaQueGuardaOIdioma('en'),
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: 'Language. English' }))
    await usuario.press(screen.getByRole('radio', { name: 'Same as my phone' }))
    expect(
      await screen.findByRole('button', { name: 'Idioma. Seguir o celular (Português)' }),
    ).toBeOnTheScreen()
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', '/api/v1/eu').map((p) => p.corpo)).toEqual([
        { idioma: null },
      ]),
    )
  })

  test('o idioma da conta vale ao abrir, em qualquer aparelho', async () => {
    await renderizarTela(<TelaPerfil />, { rotas: contaQueGuardaOIdioma('es') })
    expect(await screen.findByRole('button', { name: 'Idioma. Español' })).toBeOnTheScreen()
    expect(screen.getByText('Miembro · Jovens Centro')).toBeOnTheScreen()
  })

  test('sem internet: o idioma volta ao que era e a pessoa vê o porquê, no idioma de antes', async () => {
    await renderizarTela(<TelaPerfil />, {
      rotas: {
        ...contaQueGuardaOIdioma(),
        'PATCH /api/v1/eu': () => {
          throw new TypeError('Network request failed')
        },
      },
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: /^Idioma\./ }))
    await usuario.press(screen.getByRole('radio', { name: 'English' }))
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({
        texto: 'Não foi possível trocar o idioma agora. Confira sua conexão e tente de novo.',
        tipo: 'erro',
      }),
    )
    expect(
      await screen.findByRole('button', { name: 'Idioma. Seguir o celular (Português)' }),
    ).toBeOnTheScreen()
    expect(cofre.get(CHAVE_DO_IDIOMA)).toBe('"aparelho"')
  })
})

describe('Entrar, sem sessão', () => {
  async function abrirEntrar() {
    // A janela de um iPhone com fonte normal (a do Jest tem fonte 2), como no teste da Entrar.
    const janela = { width: 393, height: 852, scale: 2, fontScale: 1 }
    jest.spyOn(Dimensions, 'get').mockImplementation(() => janela)
    reiniciarAberturaParaTeste()
    // Com um provedor, a Entrar abre nos acessos (sem nenhum, abre direto no e-mail).
    process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = 'ios-123.apps.googleusercontent.com'
    await api.encerrarSessao()
    globalThis.fetch = servidorFalso({}).fetch
    return render(
      <QueryClientProvider client={clienteDeConsultaDeTeste()}>
        <ProvedorDeSessao>
          <IdiomaDaSessao>
            <TelaEntrar />
          </IdiomaDaSessao>
        </ProvedorDeSessao>
      </QueryClientProvider>,
    )
  }

  afterEach(() => {
    delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
    jest.restoreAllMocks()
  })

  test('celular em espanhol: a entrada já abre em espanhol', async () => {
    localizacao.__definirLocais([{ languageTag: 'es-AR' }])
    await abrirEntrar()
    expect(
      await screen.findByRole('button', { name: '¿Primera vez aquí? Crear cuenta' }),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Idioma: Español' })).toBeOnTheScreen()
  })

  test('trocar para inglês vale neste aparelho, sem gravar em conta nenhuma', async () => {
    await abrirEntrar()
    const usuario = userEvent.setup()
    expect(
      await screen.findByRole('button', { name: 'Primeira vez aqui? Criar conta' }),
    ).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Idioma: Português' }))
    await usuario.press(screen.getByRole('radio', { name: 'English' }))
    expect(
      await screen.findByRole('button', { name: 'First time here? Create account' }),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Sign in with email' })).toBeOnTheScreen()
    expect(cofre.get(CHAVE_DO_IDIOMA)).toBe('"en"')
  })

  test('a escolha guardada no aparelho vale na próxima abertura', async () => {
    cofre.set(CHAVE_DO_IDIOMA, '"es"')
    await abrirEntrar()
    expect(await screen.findByRole('button', { name: 'Entrar con correo' })).toBeOnTheScreen()
  })
})
