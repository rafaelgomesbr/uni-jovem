/**
 * `convite.folha` (D63): "Tenho um convite ou código", com o Colar, o erro que
 * pede o link inteiro e o convite guardado; e o "Usar o convite" da entrada (ADR 0012).
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'

import { lerConviteEmEspera } from '../../convite/conviteEmEspera'
import {
  esquecerConvitePendenteParaTeste,
  reconhecerConvite,
  removerConvitePendente,
} from '../convitePendente'
import { destinoInterno, tomarDestino } from '../destinoDepoisDeEntrar'
import {
  conviteDaAreaDeTransferencia,
  FolhaDeConvite,
  TEXTO_DE_CONVITE_NAO_RECONHECIDO,
  usarConviteCopiado,
} from '../FolhaDeConvite'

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
// O domínio público do app nos testes (o do build vem de EXPO_PUBLIC_URL_PUBLICA).
jest.mock('@/servicos/enderecos', () => ({
  ...jest.requireActual('@/servicos/enderecos'),
  origemPublica: () => 'https://unijovem.exemplo',
}))

const TOKEN = 'c'.repeat(43)
const copiado = jest.fn()
// O dublê de jest.setup.ts só tem `setStringAsync`; a folha também lê a área de transferência.
;(Clipboard as unknown as { getStringAsync: jest.Mock }).getStringAsync = copiado

describe('reconhecerConvite', () => {
  test('link do convite, só o token, código da comunidade e link do código', () => {
    expect(reconhecerConvite(`https://unijovem.exemplo/convite#t=${TOKEN}`)).toEqual({
      tipo: 'convite',
      token: TOKEN,
    })
    expect(reconhecerConvite(TOKEN)).toEqual({ tipo: 'convite', token: TOKEN })
    expect(reconhecerConvite('abcd 2345')).toEqual({ tipo: 'codigo', codigo: 'ABCD2345' })
    expect(reconhecerConvite('https://unijovem.exemplo/entrar/ABCD-2345')).toEqual({
      tipo: 'codigo',
      codigo: 'ABCD2345',
    })
    expect(reconhecerConvite('olá, tudo bem?')).toBeNull()
    expect(reconhecerConvite('   ')).toBeNull()
  })
})

describe('FolhaDeConvite', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    esquecerConvitePendenteParaTeste()
    tomarDestino()
  })

  test('Colar traz o que está na área de transferência para o campo', async () => {
    copiado.mockResolvedValue(`  https://unijovem.exemplo/convite#t=${TOKEN}  `)
    await render(<FolhaDeConvite />)
    await fireEvent.press(screen.getByRole('button', { name: 'Colar' }))
    await waitFor(() =>
      expect(screen.getByLabelText('Link ou código').props.value).toBe(
        `https://unijovem.exemplo/convite#t=${TOKEN}`,
      ),
    )
  })

  test('o link do convite fica guardado só em memória e a folha volta para a entrada', async () => {
    await render(<FolhaDeConvite />)
    await fireEvent.changeText(
      screen.getByLabelText('Link ou código'),
      `https://unijovem.exemplo/convite#t=${TOKEN}`,
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }))
    expect(lerConviteEmEspera()).toBe(TOKEN)
    expect(router.back).toHaveBeenCalled()
  })

  test('o código da comunidade vira o destino depois de entrar (Tenho um código, já preenchido)', async () => {
    await render(<FolhaDeConvite />)
    await fireEvent.changeText(screen.getByLabelText('Link ou código'), 'ABCD 2345')
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }))
    expect(lerConviteEmEspera()).toBeNull()
    expect(destinoInterno('/entrar/ABCD2345')).toBe('/entrar/ABCD2345')
    expect(tomarDestino()).toBe('/entrar/ABCD2345')
  })

  test('texto que não é convite: o erro pede o link inteiro e nada é guardado nem navegado', async () => {
    await render(<FolhaDeConvite />)
    await fireEvent.changeText(screen.getByLabelText('Link ou código'), 'oi, tudo bem?')
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByText(TEXTO_DE_CONVITE_NAO_RECONHECIDO)).toBeOnTheScreen()
    expect(lerConviteEmEspera()).toBeNull()
    expect(router.back).not.toHaveBeenCalled()
    // Digitar de novo tira o erro: nada prende a pessoa.
    await fireEvent.changeText(screen.getByLabelText('Link ou código'), 'ABCD2345')
    expect(screen.queryByText(TEXTO_DE_CONVITE_NAO_RECONHECIDO)).toBeNull()
  })

  test('remover o convite o esquece e devolve o "Desfazer"', async () => {
    await render(<FolhaDeConvite />)
    await fireEvent.changeText(screen.getByLabelText('Link ou código'), TOKEN)
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar' }))
    expect(lerConviteEmEspera()).toBe(TOKEN)
    const desfazer = removerConvitePendente()
    expect(lerConviteEmEspera()).toBeNull()
    desfazer()
    expect(lerConviteEmEspera()).toBe(TOKEN)
  })
})

describe('"Recebeu um convite? Usar o convite" (ADR 0012)', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    esquecerConvitePendenteParaTeste()
    tomarDestino()
  })

  test('a área de transferência só é lida no toque; o link do convite abre o convite', async () => {
    copiado.mockResolvedValue(`https://unijovem.exemplo/convite#t=${TOKEN}`)
    expect(copiado).not.toHaveBeenCalled()
    await usarConviteCopiado()
    expect(copiado).toHaveBeenCalledTimes(1)
    expect(lerConviteEmEspera()).toBe(TOKEN)
    expect(router.push).toHaveBeenCalledWith('/convite')
  })

  test('o código copiado fica guardado (a entrada mostra o cartão), sem abrir a folha', async () => {
    copiado.mockResolvedValue('https://unijovem.exemplo/entrar/ABCD2345')
    await usarConviteCopiado()
    expect(tomarDestino()).toBe('/entrar/ABCD2345')
    expect(router.push).not.toHaveBeenCalled()
  })

  test('senha, chave ou link de outro site copiados nunca vão à API: abre a folha', async () => {
    for (const copiadoAntes of [
      // Uma senha comprida, no formato que o campo aceitaria se a pessoa colasse.
      'minha_senha_super_secreta_2026',
      'c'.repeat(42),
      'c'.repeat(44),
      `https://golpe.exemplo/convite#t=${TOKEN}`,
      `https://unijovem.exemplo.golpe.test/convite#t=${TOKEN}`,
      `https://unijovem.exemplo/convite#t=${'c'.repeat(30)}`,
      'ABCD 2345',
    ]) {
      jest.clearAllMocks()
      esquecerConvitePendenteParaTeste()
      copiado.mockResolvedValue(copiadoAntes)
      await usarConviteCopiado()
      expect(router.push).toHaveBeenCalledWith('/colar-convite')
      expect(lerConviteEmEspera()).toBeNull()
      expect(tomarDestino()).toBeNull()
    }
  })

  test('da área de transferência só passa o link do nosso domínio ou o token exato da API', () => {
    const origem = 'https://unijovem.exemplo'
    expect(conviteDaAreaDeTransferencia(` ${TOKEN} `, origem)).toEqual({
      tipo: 'convite',
      token: TOKEN,
    })
    expect(conviteDaAreaDeTransferencia(`${origem}/convite#t=${TOKEN}`, origem)).toEqual({
      tipo: 'convite',
      token: TOKEN,
    })
    expect(conviteDaAreaDeTransferencia(`${origem}/entrar/ABCD2345`, origem)).toEqual({
      tipo: 'codigo',
      codigo: 'ABCD2345',
    })
    expect(
      conviteDaAreaDeTransferencia('HTTPS://UNIJOVEM.EXEMPLO/entrar/ABCD2345', origem),
    ).toEqual({ tipo: 'codigo', codigo: 'ABCD2345' })
    // Sem o domínio configurado, só o token puro.
    expect(conviteDaAreaDeTransferencia(`${origem}/convite#t=${TOKEN}`, '')).toBeNull()
    expect(conviteDaAreaDeTransferencia(TOKEN, '')).toEqual({ tipo: 'convite', token: TOKEN })
    // O ponto do domínio não vale como "qualquer caractere".
    expect(
      conviteDaAreaDeTransferencia(`https://unijovemXexemplo/convite#t=${TOKEN}`, origem),
    ).toBeNull()
  })

  test('nada reconhecido, vazio ou leitura negada: abre a folha para colar ou digitar', async () => {
    copiado.mockResolvedValue('bom dia, irmãos')
    await usarConviteCopiado()
    expect(router.push).toHaveBeenLastCalledWith('/colar-convite')
    copiado.mockResolvedValue('')
    await usarConviteCopiado()
    copiado.mockRejectedValue(new Error('negado'))
    await usarConviteCopiado()
    expect(router.push).toHaveBeenCalledTimes(3)
    expect(lerConviteEmEspera()).toBeNull()
  })
})
