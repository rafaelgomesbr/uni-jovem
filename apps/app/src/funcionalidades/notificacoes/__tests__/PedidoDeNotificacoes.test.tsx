import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router, usePathname } from 'expo-router'
import { useState } from 'react'

import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'
import { CHAVE_DO_IDIOMA } from '@/i18n'
import { renderizarTela } from '@/testes/telas'
import { Texto } from '@/ui/Texto'
import { HospedeiroDeToast } from '@/ui/Toast'

import { abrirAjustes } from '@/servicos/notificacoesDoSistema'

import { BoasVindas } from '../../entrada/TelaBoasVindas'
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
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
  },
  usePathname: jest.fn(() => '/'),
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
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

/** O passeio do primeiro acesso (D119) vem antes do pedido: aqui a conta já o viu. */
const ehDoPasseio = (chave: string) => chave.startsWith('uj.passeio.')

/** Lê do aparelho `valor` para o resto, com o passeio já visto. */
function aparelhoCom(valor: unknown) {
  jest
    .mocked(lerPreferenciaLocal)
    .mockImplementation(async (chave) => (ehDoPasseio(chave) ? true : valor) as never)
}

/** Leituras do aparelho feitas pelo pedido de notificação (o idioma, D102, e o passeio também leem). */
const leiturasDoPedido = () =>
  jest
    .mocked(lerPreferenciaLocal)
    .mock.calls.filter(([chave]) => chave !== CHAVE_DO_IDIOMA && !ehDoPasseio(chave)).length

describe('pedido de notificação ao abrir o app', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    jest.mocked(usePathname).mockReturnValue('/')
    aparelhoCom(null)
  })

  test('quem nunca respondeu vê a explicação e liga os avisos com um toque', async () => {
    jest.mocked(pedirPermissaoEmContexto).mockResolvedValue('concedida')
    await abrir('nao_perguntada')
    expect(await screen.findByText(TITULO_DO_PEDIDO)).toBeOnTheScreen()
    // "Agora não" é a saída: sem um "Fechar" no topo que faça o mesmo (pedido do dono, 30/11/2026).
    expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Agora não' })).toBeOnTheScreen()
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
    expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull()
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
    aparelhoCom(Date.now() + 1000 * 60)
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

  describe('saindo das boas-vindas, que fazem a mesma pergunta (pedido do dono, 30/11/2026)', () => {
    /**
     * Como no app: a folha fica no layout, montada junto com as boas-vindas, e as boas-vindas
     * trocam a rota para o Início. O aparelho é um mapa em memória.
     */
    async function dasBoasVindasAoInicio({ gravaDeVerdade }: { gravaDeVerdade: boolean }) {
      const aparelho = new Map<string, unknown>()
      jest
        .mocked(lerPreferenciaLocal)
        .mockImplementation(
          async (chave) => (ehDoPasseio(chave) ? true : (aparelho.get(chave) ?? null)) as never,
        )
      jest.mocked(gravarPreferenciaLocal).mockImplementation(async (chave, valor) => {
        if (gravaDeVerdade) aparelho.set(chave, valor)
      })
      let caminho = '/boas-vindas'
      jest.mocked(usePathname).mockImplementation(() => caminho)
      let irPara: (c: string) => void = () => {}
      jest.mocked(router.replace).mockImplementation(((c: string) => irPara(c)) as never)
      function App() {
        const [, setVersao] = useState(0)
        irPara = (c) => {
          caminho = c
          setVersao((v) => v + 1)
        }
        return (
          <>
            {caminho === '/' ? <Texto>Início</Texto> : <BoasVindas comunidade="Jovens Centro" />}
            <PedidoDeNotificacoes />
          </>
        )
      }
      jest.mocked(usePermissaoDoSistema).mockReturnValue('nao_perguntada')
      await renderizarTela(<App />, { papel: 'membro' })
      await waitFor(() => expect(leiturasDoPedido()).toBe(2))
      return aparelho
    }

    test('"Agora não" nas boas-vindas grava o adiamento e a pergunta não aparece logo no Início', async () => {
      const aparelho = await dasBoasVindasAoInicio({ gravaDeVerdade: true })
      await fireEvent.press(await screen.findByRole('button', { name: 'Agora não' }))
      expect(await screen.findByText('Início')).toBeOnTheScreen()
      expect(aparelho.get(CHAVE_DO_ADIAMENTO) as number).toBeGreaterThan(
        Date.now() + ADIAR_POR_MS - 60_000,
      )
      // Releu o aparelho ao sair das boas-vindas: a leitura de antes estava velha.
      await waitFor(() => expect(leiturasDoPedido()).toBe(4))
      await act(async () => {})
      expect(screen.queryByText(TITULO_DO_PEDIDO)).toBeNull()
    })

    test('sem nada gravado, a pergunta aparece no Início (a releitura não esconde a folha à toa)', async () => {
      await dasBoasVindasAoInicio({ gravaDeVerdade: false })
      await fireEvent.press(await screen.findByRole('button', { name: 'Agora não' }))
      expect(await screen.findByText('Início')).toBeOnTheScreen()
      expect(await screen.findByText(TITULO_DO_PEDIDO)).toBeOnTheScreen()
    })
  })
})
