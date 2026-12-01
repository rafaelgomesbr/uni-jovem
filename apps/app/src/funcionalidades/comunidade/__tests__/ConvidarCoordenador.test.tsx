/**
 * Convite de coordenador visível: "Convidar como" no topo do Convidar (não mais em "Mais
 * opções"), a mensagem do WhatsApp diz o papel e o atalho "Convidar coordenador" em Pessoas
 * abre o convite já com Organizador escolhido.
 */
import { fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { BASE, pedidosPara, renderizarTela } from '@/testes/telas'
import { compartilharTexto } from '@/utilidades/compartilhar'

import { mensagemDoConvite, TelaConvidar } from '../TelaConvidar'
import { TelaPessoas } from '../TelaPessoas'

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

jest.mock('@/utilidades/compartilhar', () => ({
  ...jest.requireActual('@/utilidades/compartilhar'),
  compartilharTexto: jest.fn(async () => 'compartilhado'),
  copiarTexto: jest.fn(async () => true),
}))

const LINK = `https://app.exemplo/convite#t=${'a'.repeat(43)}`

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useLocalSearchParams).mockReturnValue({})
})

describe('Convidar: o papel à vista', () => {
  test('a mensagem do WhatsApp diz quem convidou e o papel, em palavras comuns', () => {
    expect(mensagemDoConvite('organizador', 'Jovens Centro', 'Ana Souza')).toBe(
      'Ana Souza convidou você para coordenar a igreja Jovens Centro no app Uni Jovem. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
    )
    expect(mensagemDoConvite('admin', 'Jovens Centro', 'Ana Souza')).toBe(
      'Ana Souza convidou você para administrar a igreja Jovens Centro no app Uni Jovem. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
    )
    expect(mensagemDoConvite('membro', 'Jovens Centro', 'Ana Souza')).toBe(
      'Ana Souza convidou você para participar da igreja Jovens Centro no app Uni Jovem. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
    )
    // Sem o nome da conta: sem erro de gênero.
    expect(mensagemDoConvite('organizador', 'Jovens Centro', null)).toBe(
      'Você foi convidado ou convidada para coordenar a igreja Jovens Centro no app Uni Jovem. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
    )
  })

  test('escolher Organizador no topo muda o resumo, o pedido e a mensagem compartilhada', async () => {
    const { servidor } = await renderizarTela(<TelaConvidar />, {
      papel: 'admin',
      rotas: {
        [`POST ${BASE}/convites`]: () => ({
          status: 200,
          corpo: { id: 'c1', link: LINK, expiraEm: '2026-12-07T12:00:00.000Z' },
        }),
      },
    })
    await fireEvent.press(
      await screen.findByRole('radio', { name: 'Organizador (coordena a igreja com você)' }),
    )
    expect(
      screen.getByText('Entra como Organizador. O link vale 7 dias, para quem abrir primeiro.'),
    ).toBeOnTheScreen()
    await fireEvent.press(
      screen.getByRole('button', { name: 'Criar o convite para Jovens Centro' }),
    )

    expect(await screen.findByRole('button', { name: 'Compartilhar' })).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', `${BASE}/convites`)[0]?.corpo).toEqual({
      papel: 'organizador',
      validadeDias: 7,
    })
    await fireEvent.press(screen.getByRole('button', { name: 'Compartilhar' }))
    await waitFor(() =>
      expect(compartilharTexto).toHaveBeenCalledWith(
        `Ana Souza convidou você para coordenar a igreja Jovens Centro no app Uni Jovem. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):\n${LINK}`,
      ),
    )
  })

  test('aberto pelo atalho (papel=organizador): já vem com Organizador escolhido', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ papel: 'organizador' })
    await renderizarTela(<TelaConvidar />, { papel: 'admin' })
    expect(
      await screen.findByRole('radio', { name: 'Organizador (coordena a igreja com você)' }),
    ).toBeChecked()
    expect(
      screen.getByText('Entra como Organizador. O link vale 7 dias, para quem abrir primeiro.'),
    ).toBeOnTheScreen()
  })
})

describe('Pessoas: o atalho "Convidar coordenador"', () => {
  test('o admin vê o atalho, que abre o Convidar já como Organizador', async () => {
    await renderizarTela(<TelaPessoas />, { papel: 'admin' })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: /^Convidar coordenador/ }))
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/convidar',
      params: { papel: 'organizador' },
    })
  })

  test('organizador e membro não veem (convite é da administração)', async () => {
    await renderizarTela(<TelaPessoas />, { papel: 'organizador' })
    expect(await screen.findByText('Bruno Lima')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Convidar coordenador/ })).toBeNull()
  })
})
