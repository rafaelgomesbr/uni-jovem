import type { Opcao } from './ListaDeOpcoes'

/**
 * Valor da linha "Escolha..." do seletor nativo enquanto nada foi escolhido. Nunca vira escolha:
 * o picker do sistema precisa de um item marcado, e um valor vazio colidiria com opções reais
 * que usam `''` ("Ninguém por enquanto", "A definir").
 */
export const NADA_ESCOLHIDO = '⁣nada-escolhido'

/** Um item do picker do sistema: só rótulo e valor (o nativo não tem descrição nem item apagado). */
export interface ItemDoSeletor {
  valor: string
  rotulo: string
}

export interface ItensDoSeletor<T extends string> {
  itens: ItemDoSeletor[]
  /** O valor marcado no picker: a escolha, ou `NADA_ESCOLHIDO`. */
  marcado: string
  escolhida: Opcao<T> | undefined
}

/**
 * As opções do `CampoDeEscolha` no formato do picker nativo. As desabilitadas saem (o menu do
 * sistema não sabe mostrar uma linha apagada com o motivo), a não ser a que já está escolhida;
 * sem escolha válida, a primeira linha é "Escolha..." (`textoVazio`).
 */
export function itensDoSeletor<T extends string>(
  opcoes: readonly Opcao<T>[],
  valor: T | null,
  textoVazio: string,
): ItensDoSeletor<T> {
  const escolhida = valor === null ? undefined : opcoes.find((o) => o.valor === valor)
  const itens = opcoes
    .filter((o) => !o.desabilitada || o === escolhida)
    .map((o) => ({ valor: o.valor, rotulo: o.rotulo }))
  if (escolhida) return { itens, marcado: escolhida.valor, escolhida }
  return {
    itens: [{ valor: NADA_ESCOLHIDO, rotulo: textoVazio }, ...itens],
    marcado: NADA_ESCOLHIDO,
    escolhida: undefined,
  }
}

/** O valor que o picker devolveu, se for uma escolha de verdade (nem "Escolha..." nem apagada). */
export function valorEscolhido<T extends string>(
  opcoes: readonly Opcao<T>[],
  devolvido: string,
): T | null {
  if (devolvido === NADA_ESCOLHIDO) return null
  const opcao = opcoes.find((o) => o.valor === devolvido)
  return opcao && !opcao.desabilitada ? opcao.valor : null
}
