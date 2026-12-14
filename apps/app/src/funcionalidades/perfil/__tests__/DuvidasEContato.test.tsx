import { fireEvent, screen } from '@testing-library/react-native'
import { router } from 'expo-router'

import { renderizarTela } from '@/testes/telas'
import { reiniciarAcordeoesDaSessao } from '@/ui/Acordeao'

import { TelaAjuda } from '../TelaAjuda'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  usePreventRemove: jest.fn(() => jest.fn()),
}))

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarAcordeoesDaSessao()
})

describe('"Dúvidas e contato" (D140)', () => {
  test('"Como fazer" abre os passos ali mesmo, com os nomes da tela', async () => {
    await renderizarTela(<TelaAjuda />, { papel: 'organizador' })
    expect(await screen.findByText('Como fazer')).toBeOnTheScreen()
    expect(screen.queryByText(/^1\. Toque em Novo/)).toBeNull()
    await fireEvent.press(
      screen.getByRole('button', {
        name: 'Marcar um encontro. Recolhido, toque para ver os passos.',
      }),
    )
    expect(await screen.findByText(/^1\. Toque em Novo/)).toBeOnTheScreen()
    expect(screen.getByText(/^3\. Confira e publique/)).toBeOnTheScreen()
  })

  test('"Falar com a gente", a versão no fim e nada repetido de Privacidade e dados', async () => {
    await renderizarTela(<TelaAjuda />)
    expect(await screen.findByRole('link', { name: /^Escrever para o suporte/ })).toBeOnTheScreen()
    expect(screen.getByRole('link', { name: /^Termos de uso/ })).toBeOnTheScreen()
    expect(screen.getByLabelText(/^Versão do Blesseven: /)).toBeOnTheScreen()
    expect(screen.queryByText('Política de Privacidade')).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: /^Sobre a tradução da Bíblia/ }))
    expect(router.push).toHaveBeenLastCalledWith('/versiculo/traducao')
  })

  test('o membro não vê o passo a passo do que não tem na tela', async () => {
    await renderizarTela(<TelaAjuda />, { papel: 'membro' })
    expect(
      await screen.findByRole('button', { name: /^Dizer os dias em que não posso\./ }),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Marcar um encontro\./ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Chamar alguém para servir\./ })).toBeNull()
  })
})
