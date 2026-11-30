import { screen, userEvent, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { BASE, pedidosPara, renderizarTela } from '@/testes/telas'

import { TelaQuemQuerAjudar, textoDeQuantasPessoas } from '../TelaQuemQuerAjudar'
import { areasDoParametro, TelaTenhoInteresse, textoDasMarcadas } from '../TelaTenhoInteresse'

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
}))

const ok = (corpo: unknown) => () => ({ status: 200, corpo })

beforeEach(() => jest.clearAllMocks())

describe('Tenho interesse (D85)', () => {
  test('mostra os grupos e as áreas, marca, conta e salva na ordem do catálogo', async () => {
    const rotas = {
      [`GET ${BASE}/interesses/meus`]: ok({ areas: [], observacao: null, atualizadoEm: null }),
      [`PUT ${BASE}/interesses/meus`]: ok({ areas: [], observacao: null }),
    }
    const { servidor } = await renderizarTela(<TelaTenhoInteresse />, { papel: 'membro', rotas })

    expect(await screen.findByText('Onde você quer servir?')).toBeOnTheScreen()
    for (const grupo of [
      'Crianças e adolescentes',
      'Jovens',
      'Louvor e culto',
      'Cuidado e serviço',
    ])
      expect(screen.getByText(grupo)).toBeOnTheScreen()
    expect(screen.getByText('Nenhuma área marcada ainda')).toBeOnTheScreen()
    // Sem mudança, o botão do cabeçalho diz por que não salva (e mostra o cadeado).
    const salvar = screen.getByRole('button', { name: /^Salvar$/ })
    expect(salvar).toBeDisabled()
    expect(salvar.props.accessibilityHint).toBe('Marque ou desmarque uma área para salvar.')

    const usuario = userEvent.setup()
    await usuario.press(screen.getByRole('checkbox', { name: /^Cozinha/ }))
    await usuario.press(screen.getByRole('checkbox', { name: /^Desbravadores/ }))
    expect(screen.getByText('2 áreas marcadas')).toBeOnTheScreen()

    await usuario.press(screen.getByRole('button', { name: /^Salvar$/ }))
    await waitFor(() => expect(router.back).toHaveBeenCalled())
    const [pedido] = pedidosPara(servidor, 'PUT', `${BASE}/interesses/meus`)
    expect(pedido?.corpo).toEqual({ areas: ['desbravadores', 'cozinha'], observacao: null })
  })

  test('abre com o que a pessoa já tinha marcado e o recado', async () => {
    await renderizarTela(<TelaTenhoInteresse />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/interesses/meus`]: ok({
          areas: ['musica_tocar'],
          observacao: 'Toco flauta',
          atualizadoEm: '2026-11-29T12:00:00.000Z',
        }),
      },
    })
    expect(await screen.findByRole('checkbox', { name: /^Música: tocar/ })).toBeChecked()
    expect(screen.getByDisplayValue('Toco flauta')).toBeOnTheScreen()
    expect(screen.getByText('1 área marcada')).toBeOnTheScreen()
  })

  test('textoDasMarcadas no singular e no plural', () => {
    expect(textoDasMarcadas(0)).toBe('Nenhuma área marcada ainda')
    expect(textoDasMarcadas(1)).toBe('1 área marcada')
    expect(textoDasMarcadas(3)).toBe('3 áreas marcadas')
  })
})

describe('Quem quer ajudar (D85)', () => {
  const pessoa = (
    vinculoId: string,
    nome: string,
    areas: string[],
    observacao: string | null = null,
  ) => ({
    vinculoId,
    nome,
    areas,
    observacao,
    atualizadoEm: '2026-11-29T12:00:00.000Z',
    avatar: null,
    temFoto: false,
    fotoVersao: null,
  })

  test('cada área com quem quer ajudar nela, a mais procurada primeiro, e os recados', async () => {
    await renderizarTela(<TelaQuemQuerAjudar />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/interesses`]: ok({
          pessoas: [
            pessoa('v1', 'Ana', ['cozinha', 'recepcao'], 'Só aos sábados'),
            pessoa('v2', 'Beto', ['cozinha']),
          ],
        }),
      },
    })
    expect(await screen.findByText('2 pessoas querem ajudar')).toBeOnTheScreen()
    // D86: a lista abre em "Novos primeiro"; a vista por área fica a um toque.
    await userEvent.setup().press(screen.getByRole('radio', { name: /Por área/ }))
    const arvore = JSON.stringify(screen.toJSON())
    expect(arvore.indexOf('Cozinha')).toBeLessThan(arvore.indexOf('Recepção'))
    expect(screen.getByText('Recados')).toBeOnTheScreen()
    expect(screen.getByText('Só aos sábados')).toBeOnTheScreen()
  })

  test('lista vazia: convite para começar marcando as suas', async () => {
    await renderizarTela(<TelaQuemQuerAjudar />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/interesses`]: ok({ pessoas: [] }) },
    })
    expect(await screen.findByText('Ninguém marcou interesse ainda.')).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Marcar os meus' }))
    expect(router.push).toHaveBeenCalledWith('/tenho-interesse')
  })

  test('membro não vê a lista: a tela explica e leva ao Tenho interesse', async () => {
    const { servidor } = await renderizarTela(<TelaQuemQuerAjudar />, {
      papel: 'membro',
      rotas: {},
    })
    expect(await screen.findByText('Só a liderança vê esta lista.')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'GET', `${BASE}/interesses`)).toHaveLength(0)
  })

  test('textoDeQuantasPessoas no singular e no plural', () => {
    expect(textoDeQuantasPessoas(1)).toBe('1 pessoa quer ajudar')
    expect(textoDeQuantasPessoas(4)).toBe('4 pessoas querem ajudar')
  })
})

describe('Tenho interesse com áreas pré-marcadas ("Quero participar" do ministério)', () => {
  test('o parâmetro aceita só áreas do catálogo, sem repetir, na ordem dele', () => {
    expect(areasDoParametro('musica_tocar,nao_existe, cozinha,musica_tocar')).toEqual([
      'musica_tocar',
      'cozinha',
    ])
    expect(areasDoParametro(undefined)).toEqual([])
    expect(areasDoParametro(['cozinha'])).toEqual(['cozinha'])
  })

  test('abre com as áreas da rota marcadas, sem salvar sozinho; a pessoa confirma', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ areas: 'musica_cantar,inventada' })
    const rotas = {
      [`GET ${BASE}/interesses/meus`]: ok({
        areas: ['cozinha'],
        observacao: null,
        atualizadoEm: '2026-11-29T12:00:00.000Z',
      }),
      [`PUT ${BASE}/interesses/meus`]: ok({ areas: [], observacao: null }),
    }
    const { servidor } = await renderizarTela(<TelaTenhoInteresse />, { papel: 'membro', rotas })
    expect(await screen.findByRole('checkbox', { name: /^Música: cantar/ })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /^Cozinha/ })).toBeChecked()
    expect(screen.getByText('Já marcamos para você')).toBeOnTheScreen()
    expect(screen.getByText('2 áreas marcadas')).toBeOnTheScreen()
    // Nada foi salvo ainda.
    expect(pedidosPara(servidor, 'PUT', `${BASE}/interesses/meus`)).toHaveLength(0)

    await userEvent.setup().press(screen.getByRole('button', { name: /^Salvar$/ }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PUT', `${BASE}/interesses/meus`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'PUT', `${BASE}/interesses/meus`)[0]?.corpo).toEqual({
      areas: ['musica_cantar', 'cozinha'],
      observacao: null,
    })
    jest.mocked(useLocalSearchParams).mockReturnValue({})
  })
})
