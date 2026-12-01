/**
 * ADR 0012: o convite guardado no aparelho (cofre, 7 dias, apagado ao usar ou desistir) e o
 * convite que chega pelo referenciador da instalação do Google Play (Android, uma vez só).
 */
import { render, waitFor } from '@testing-library/react-native'
import * as Application from 'expo-application'
import { router, usePathname } from 'expo-router'
import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

import { lerPreferenciaLocal } from '@/estado/preferenciaLocal'

import {
  esquecerConvitePendenteParaTeste,
  removerConvitePendente,
} from '../../autenticacao/convitePendente'
import {
  AberturaPorConvite,
  CHAVE_DO_REFERENCIADOR,
  conviteDoReferenciador,
  lerConviteDaInstalacao,
} from '../AberturaPorConvite'
import {
  carregarConviteGuardado,
  descartarConviteEmEspera,
  esquecerMemoriaDoConviteParaTeste,
  guardarConviteEmEspera,
  lerConviteEmEspera,
  VALIDADE_DO_CONVITE_GUARDADO_MS,
} from '../conviteEmEspera'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  usePathname: jest.fn(() => '/'),
}))

const TOKEN = 'r'.repeat(43)
const LINK = `https://unijovem.solerte.com.br/convite#t=${TOKEN}`
const cofre = (SecureStore as unknown as { __cofre: Map<string, string> }).__cofre
const referenciador = Application.getInstallReferrerAsync as jest.Mock
const SO = Platform.OS

function noAndroid() {
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true })
}

beforeEach(() => {
  jest.clearAllMocks()
  cofre.clear()
  esquecerConvitePendenteParaTeste()
  Object.defineProperty(Platform, 'OS', { value: SO, configurable: true })
})
afterAll(() => Object.defineProperty(Platform, 'OS', { value: SO, configurable: true }))

describe('o convite guardado no aparelho', () => {
  test('fica no cofre e volta para a memória quando o app abre de novo', async () => {
    guardarConviteEmEspera(TOKEN)
    await waitFor(() => expect(cofre.size).toBe(1))
    // O token não vai em texto solto: só no cofre do aparelho.
    esquecerMemoriaDoConviteParaTeste()
    expect(lerConviteEmEspera()).toBeNull()
    expect(await carregarConviteGuardado()).toBe(TOKEN)
    expect(lerConviteEmEspera()).toBe(TOKEN)
  })

  test('depois de 7 dias, some (o convite já venceu no servidor)', async () => {
    const antes = Date.now() - VALIDADE_DO_CONVITE_GUARDADO_MS - 1000
    guardarConviteEmEspera(TOKEN, antes)
    await waitFor(() => expect(cofre.size).toBe(1))
    esquecerMemoriaDoConviteParaTeste()
    expect(await carregarConviteGuardado()).toBeNull()
    expect(await lerPreferenciaLocal('uj.convite.em-espera')).toBeNull()
  })

  test('usar, desistir ou remover apaga do aparelho', async () => {
    guardarConviteEmEspera(TOKEN)
    descartarConviteEmEspera()
    await waitFor(async () => expect(await lerPreferenciaLocal('uj.convite.em-espera')).toBeNull())
    guardarConviteEmEspera(TOKEN)
    removerConvitePendente()
    await waitFor(async () => expect(await lerPreferenciaLocal('uj.convite.em-espera')).toBeNull())
    esquecerMemoriaDoConviteParaTeste()
    expect(await carregarConviteGuardado()).toBeNull()
  })

  test('na web, só memória: nada vai para o armazenamento do navegador', async () => {
    await waitFor(() => expect(SecureStore.setItemAsync).toHaveBeenCalled())
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true })
    ;(SecureStore.setItemAsync as jest.Mock).mockClear()
    guardarConviteEmEspera(TOKEN)
    expect(lerConviteEmEspera()).toBe(TOKEN)
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled()
    descartarConviteEmEspera()
  })
})

describe('o referenciador da instalação (Google Play)', () => {
  test('reconhece o link do convite decodificado, codificado uma ou duas vezes, e o do código', () => {
    const esperado = { tipo: 'convite', token: TOKEN }
    expect(conviteDoReferenciador(LINK)).toEqual(esperado)
    expect(conviteDoReferenciador(encodeURIComponent(LINK))).toEqual(esperado)
    expect(conviteDoReferenciador(encodeURIComponent(encodeURIComponent(LINK)))).toEqual(esperado)
    expect(
      conviteDoReferenciador(encodeURIComponent('https://unijovem.solerte.com.br/entrar/ABCD2345')),
    ).toEqual({ tipo: 'codigo', codigo: 'ABCD2345' })
    // O referenciador comum da loja não é convite.
    expect(conviteDoReferenciador('utm_source=google-play&utm_medium=organic')).toBeNull()
    expect(conviteDoReferenciador('')).toBeNull()
    expect(conviteDoReferenciador('%E0%A4%A')).toBeNull()
  })

  test('no Android, lê uma vez só: a segunda abertura não abre o convite de novo', async () => {
    noAndroid()
    referenciador.mockResolvedValue(encodeURIComponent(LINK))
    expect(await lerConviteDaInstalacao()).toEqual({ tipo: 'convite', token: TOKEN })
    expect(await lerPreferenciaLocal(CHAVE_DO_REFERENCIADOR)).toBe(true)
    expect(await lerConviteDaInstalacao()).toBeNull()
    expect(referenciador).toHaveBeenCalledTimes(1)
  })

  test('fora do Android não lê nada; falha da loja segue sem convite', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true })
    expect(await lerConviteDaInstalacao()).toBeNull()
    expect(referenciador).not.toHaveBeenCalled()
    noAndroid()
    referenciador.mockRejectedValue(new Error('sem loja'))
    expect(await lerConviteDaInstalacao()).toBeNull()
  })

  test('primeira abertura no Android: o convite abre sozinho, sem ninguém tocar', async () => {
    noAndroid()
    referenciador.mockResolvedValue(LINK)
    await render(<AberturaPorConvite estado="anonimo" />)
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/convite'))
    expect(lerConviteEmEspera()).toBe(TOKEN)
    expect(router.push).toHaveBeenCalledTimes(1)
  })

  test('com sessão aberta e convite guardado no aparelho, a abertura leva ao convite', async () => {
    guardarConviteEmEspera(TOKEN)
    await waitFor(() => expect(cofre.size).toBe(1))
    esquecerMemoriaDoConviteParaTeste()
    await render(<AberturaPorConvite estado="autenticado" />)
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/convite'))
  })

  test('o app abriu já no convite (link tocado): não empilha outro', async () => {
    jest.mocked(usePathname).mockReturnValue('/convite')
    guardarConviteEmEspera(TOKEN)
    await waitFor(() => expect(cofre.size).toBe(1))
    await render(<AberturaPorConvite estado="autenticado" />)
    await new Promise((r) => setTimeout(r, 20))
    expect(router.push).not.toHaveBeenCalled()
    jest.mocked(usePathname).mockReturnValue('/')
  })

  test('sem convite em lugar nenhum, a abertura não navega', async () => {
    await render(<AberturaPorConvite estado="autenticado" />)
    await new Promise((r) => setTimeout(r, 20))
    expect(router.push).not.toHaveBeenCalled()
  })
})
