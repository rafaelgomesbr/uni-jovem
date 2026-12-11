/**
 * D65 e D119: as primitivas de movimento (cascata, pressionar, revelar, troca de aba) e o céu do
 * Amanhecer, com o sol que sobe conforme o encontro chega. Com Reduzir movimento tudo vira
 * dissolução de 120 ms (sem deslocamento nem escala). O dublê do Reanimated vai ao valor final; o
 * teste confere o que foi PEDIDO.
 */
import { act, render, renderHook, screen } from '@testing-library/react-native'
import { CEU, MOVIMENTO_DAS_TELAS } from '@uj/tokens'
import { StyleSheet, Text } from 'react-native'
import { withDelay, withTiming } from 'react-native-reanimated'

import { Ceu, esquecerOCeu, posicaoDoCeu } from '../Ceu'
import {
  EntradaEmCascata,
  TransicaoDeAba,
  usePressionar,
  useEntradaEmCascata,
  useRevelar,
} from '../primitivasDeMovimento'
import { ProvedorDeTemaForcado } from '../tema'

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  usePreventRemove: jest.fn(() => jest.fn()),
}))
jest.mock('../acessibilidade', () => ({
  usePreferenciasDeAcessibilidade: jest.fn(),
}))
const preferencias = jest.requireMock('../acessibilidade') as {
  usePreferenciasDeAcessibilidade: jest.Mock
}

function definir(
  p: Partial<
    Record<'reduzirMovimento' | 'reduzirTransparencia' | 'aumentarContraste', boolean>
  > = {},
) {
  preferencias.usePreferenciasDeAcessibilidade.mockReturnValue({
    reduzirMovimento: false,
    reduzirTransparencia: false,
    aumentarContraste: false,
    ...p,
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  definir()
  esquecerOCeu()
})

const COM_ESCONDIDOS = { includeHiddenElements: true }
const duracoes = () => (withTiming as jest.Mock).mock.calls.map((c) => c[1].duration as number)
const atrasos = () => (withDelay as jest.Mock).mock.calls.map((c) => c[0] as number)
const achatado = (no: { props: { style?: unknown } }) =>
  StyleSheet.flatten(no.props.style as never) as Record<string, unknown>

describe('entrada em cascata do protótipo: 600 ms por bloco, passo de 55, até o nono bloco', () => {
  test('o bloco N espera N × 55 ms; do nono em diante para de crescer', async () => {
    const { duracao, passo, maximo } = MOVIMENTO_DAS_TELAS.cascata
    expect([duracao, passo, maximo]).toEqual([600, 55, 8])
    for (const ordem of [0, 1, 2, 5, 8, 12]) {
      jest.clearAllMocks()
      await renderHook(() => useEntradaEmCascata(ordem))
      expect(atrasos()).toEqual([Math.min(ordem, maximo) * passo])
      expect(duracoes()).toEqual([duracao])
    }
  })

  test('o bloco chega ao lugar: opacidade 1 e deslocamento 0', async () => {
    await render(
      <EntradaEmCascata ordem={2}>
        <Text>Bloco</Text>
      </EntradaEmCascata>,
    )
    expect(screen.getByText('Bloco')).toBeOnTheScreen()
    const pai = screen.getByText('Bloco').parent as never
    expect(achatado(pai)).toMatchObject({ opacity: 1, transform: [{ translateY: 0 }] })
  })

  test('Reduzir movimento: dissolve em 120 ms, sem passo e sem deslocamento', async () => {
    definir({ reduzirMovimento: true })
    await renderHook(() => useEntradaEmCascata(4))
    expect(atrasos()).toEqual([0])
    expect(duracoes()).toEqual([MOVIMENTO_DAS_TELAS.dissolver])
    const { result } = await renderHook(() => useEntradaEmCascata(4))
    expect(result.current).toMatchObject({ transform: [{ translateY: 0 }] })
  })

  test('`ativa={false}` não anima (o bloco já está lá)', async () => {
    await renderHook(() => useEntradaEmCascata(1, { ativa: false }))
    expect(withTiming).not.toHaveBeenCalled()
  })
})

describe('pressionar e revelar', () => {
  test('usePressionar devolve os gestos do Pressable e as camadas do toque (a mesma do botão)', async () => {
    const { result } = await renderHook(() => usePressionar())
    expect(Object.keys(result.current.propsDoPressable).sort()).toEqual([
      'onHoverIn',
      'onHoverOut',
      'onPressIn',
      'onPressOut',
    ])
    expect(result.current.estilo).toMatchObject({ transform: [{ scale: 1 }] })
    await act(async () => result.current.propsDoPressable.onPressIn())
    expect(duracoes()).toContain(90)
    expect(result.current.camada).toBeDefined()
  })

  test('Reduzir movimento: pressionar é só a camada, em 80 ms, sem escala', async () => {
    definir({ reduzirMovimento: true })
    const { result } = await renderHook(() => usePressionar())
    await act(async () => result.current.propsDoPressable.onPressIn())
    expect(duracoes()).toEqual([80])
  })

  test('useRevelar: aparece em 200 ms, some em 160; com Reduzir movimento dissolve em 120', async () => {
    const { rerender } = await renderHook((v: boolean) => useRevelar(v), { initialProps: true })
    expect(duracoes()).toEqual([MOVIMENTO_DAS_TELAS.toast.entra])
    jest.clearAllMocks()
    await rerender(false)
    expect(duracoes()).toEqual([MOVIMENTO_DAS_TELAS.toast.sai])
    jest.clearAllMocks()
    definir({ reduzirMovimento: true })
    await rerender(true)
    expect(duracoes()).toEqual([MOVIMENTO_DAS_TELAS.dissolver])
  })
})

describe('transição entre abas: a tela dissolve, nada desliza', () => {
  test('entra em 160 ms e sai em 120 ms; com Reduzir movimento, 120 nos dois', async () => {
    const { rerender } = await render(
      <TransicaoDeAba ativa>
        <Text>Início</Text>
      </TransicaoDeAba>,
    )
    expect(duracoes()).toEqual([MOVIMENTO_DAS_TELAS.abaDissolve])
    jest.clearAllMocks()
    await rerender(
      <TransicaoDeAba ativa={false}>
        <Text>Início</Text>
      </TransicaoDeAba>,
    )
    expect(duracoes()).toEqual([MOVIMENTO_DAS_TELAS.abaDissolveSai])
    jest.clearAllMocks()
    definir({ reduzirMovimento: true })
    await rerender(
      <TransicaoDeAba ativa>
        <Text>Início</Text>
      </TransicaoDeAba>,
    )
    expect(duracoes()).toEqual([MOVIMENTO_DAS_TELAS.dissolver])
  })
})

describe('o céu do Amanhecer (D119)', () => {
  const base = { ancora: 300, palco: false, largura: 402, topoSeguro: 47 }

  test('quanto mais perto do encontro, mais alto o sol e mais forte a aurora', () => {
    const longe = posicaoDoCeu({ ...base, sol: 0 })
    const agora = posicaoDoCeu({ ...base, sol: 1 })
    expect(longe.solY - agora.solY).toBe(CEU.sol.descida)
    expect(agora.auroraOpacidade).toBe(1)
    expect(longe.auroraOpacidade).toBe(CEU.aurora.opacidadeMinima)
    // O sol nasce atrás do cartão do encontro.
    expect(agora.solY).toBe(base.ancora - CEU.sol.acimaDoCartao)
  })

  test('fora do Início (sem sol) o sol sai por cima e fica só a luz da aurora', () => {
    const fora = posicaoDoCeu({ ...base, sol: null })
    expect(fora.solY).toBe(base.topoSeguro + CEU.sol.topoPadrao + CEU.fora.sol)
    expect(fora.auroraOpacidade).toBe(CEU.fora.opacidade)
  })

  async function montar(sol: number | null) {
    await render(
      <ProvedorDeTemaForcado nome="escuro">
        <Ceu sol={sol} ancora={300} />
      </ProvedorDeTemaForcado>,
    )
  }

  test('na abertura, o sol sobe do horizonte na duração do protótipo', async () => {
    await montar(0.75)
    expect(screen.getByTestId('sol-do-ceu', COM_ESCONDIDOS)).toBeTruthy()
    expect(duracoes()).toContain(CEU.duracao.sol)
    expect(duracoes()).toContain(CEU.duracao.aurora)
  })

  test('Reduzir movimento: o céu aparece já no lugar (só a aurora dissolve em 120 ms)', async () => {
    definir({ reduzirMovimento: true })
    await montar(0.75)
    expect(duracoes()).toEqual([MOVIMENTO_DAS_TELAS.dissolver])
  })

  test('Reduzir transparência ou Aumentar contraste: o céu some e fica o fundo liso', async () => {
    for (const preferencia of ['reduzirTransparencia', 'aumentarContraste'] as const) {
      definir({ [preferencia]: true })
      const { unmount } = await render(<Ceu sol={1} />)
      expect(screen.queryByTestId('ceu', COM_ESCONDIDOS)).toBeNull()
      await unmount()
    }
  })
})
