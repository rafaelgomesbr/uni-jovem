import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import type { Papel } from '@uj/dominio'
import { router } from 'expo-router'

import { BASE, renderizarTela } from '@/testes/telas'

import { ETAPAS_POR_PAPEL } from '../missao'
import { TelaMapaDaMissao } from '../TelaMapaDaMissao'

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

const INICIO = {
  proximosEventos: [],
  minhasEscalas: [],
  minhasTarefas: [],
  substituicoesAbertas: 0,
  avisos: [],
}

/** Toca em todos os botões e caixas de exemplo que estiverem na tela. */
async function usarAsDemonstracoes() {
  for (const nome of [/exemplo/i, /^Subir /, /^Descer /]) {
    for (const b of screen.queryAllByRole('button', { name: nome })) {
      if (!b.props['aria-disabled']) await fireEvent.press(b)
    }
  }
  for (const r of screen.queryAllByRole('radio')) await fireEvent.press(r)
  for (const c of screen.queryAllByRole('checkbox')) await fireEvent.press(c)
}

describe('primeiros passos (antes "mapa da missão")', () => {
  beforeEach(() => jest.clearAllMocks())

  test.each<Papel>(['membro', 'organizador', 'admin'])(
    '%s percorre os primeiros passos inteiros sem nenhuma escrita na API',
    async (papel) => {
      const { servidor } = await renderizarTela(<TelaMapaDaMissao />, {
        papel,
        rotas: { [`GET ${BASE}/inicio`]: () => ({ status: 200, corpo: INICIO }) },
      })
      const etapas = ETAPAS_POR_PAPEL[papel]
      for (let i = 0; i < etapas.length; i++) {
        // "PASSO 2 DE 5" acima do título (3.7.7), maiúsculas só no estilo.
        expect(
          await screen.findByText(`Passo ${i + 1} de ${etapas.length}`, { exact: false }),
        ).toBeOnTheScreen()
        await usarAsDemonstracoes()
        await fireEvent.press(
          screen.getByRole('button', {
            name: i + 1 < etapas.length ? 'Próxima etapa' : 'Concluir',
          }),
        )
      }
      expect(await screen.findByText('Primeiros passos concluídos')).toBeOnTheScreen()
      // Celebração sem pontos nem ranking.
      expect(screen.queryByText(/pontos|ranking|posição/i)).toBeNull()
      await waitFor(() => expect(screen.getByText('Completar o perfil')).toBeOnTheScreen())

      const escritas = servidor.pedidos.filter((p) => p.metodo !== 'GET')
      expect(escritas).toEqual([])
    },
  )

  test('sem "Pausar": avançar já guarda a etapa no aparelho (o Voltar do topo basta)', async () => {
    const { servidor } = await renderizarTela(<TelaMapaDaMissao />, { papel: 'membro' })
    await fireEvent.press(await screen.findByRole('button', { name: 'Próxima etapa' }))
    // Pedido do dono (30/11/2026): sem botão repetindo o Voltar.
    expect(screen.queryByRole('button', { name: /pausar/i })).toBeNull()
    const { setItemAsync } = jest.requireMock('expo-secure-store') as { setItemAsync: jest.Mock }
    await waitFor(() =>
      expect(setItemAsync).toHaveBeenCalledWith(
        'uj.missao.conta-eu',
        JSON.stringify({ estado: 'em_andamento', etapa: 1, feitas: [] }),
      ),
    )
    expect(servidor.pedidos.filter((p) => p.metodo !== 'GET')).toEqual([])
  })

  test('pular guarda só no aparelho e volta', async () => {
    const { servidor } = await renderizarTela(<TelaMapaDaMissao />, { papel: 'membro' })
    await fireEvent.press(await screen.findByRole('button', { name: 'Pular os primeiros passos' }))
    expect(router.back).toHaveBeenCalled()
    const { setItemAsync } = jest.requireMock('expo-secure-store') as { setItemAsync: jest.Mock }
    await waitFor(() =>
      expect(setItemAsync).toHaveBeenCalledWith(
        'uj.missao.conta-eu',
        JSON.stringify({ estado: 'pulado', etapa: 0, feitas: [] }),
      ),
    )
    expect(servidor.pedidos.filter((p) => p.metodo !== 'GET')).toEqual([])
  })
})
