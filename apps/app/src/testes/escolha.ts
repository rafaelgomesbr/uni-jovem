/**
 * Atalhos para o `CampoDeEscolha` no teste: o picker nativo é o dublê de `jest.setup.ts`
 * (`testID="seletor-nativo"`), achado pelo rótulo do campo.
 */
import { fireEvent, screen } from '@testing-library/react-native'

type NoDoTeste = ReturnType<typeof screen.getByTestId>

interface ItemDoDuble {
  rotulo: string
  valor: string
}

function seletores(): NoDoTeste[] {
  return screen.queryAllByTestId('seletor-nativo')
}

/** O picker do campo com este rótulo (erro claro se não houver, ou se houver mais de um). */
export function seletorDe(rotuloDoCampo: string | RegExp): NoDoTeste {
  const achados = seletores().filter((s) => confere(s.props.accessibilityLabel, rotuloDoCampo))
  if (achados.length === 1) return achados[0] as NoDoTeste
  const existentes = seletores()
    .map((s) => `"${String(s.props.accessibilityLabel)}"`)
    .join(', ')
  throw new Error(
    achados.length === 0
      ? `Nenhum campo de escolha "${String(rotuloDoCampo)}". Há: ${existentes || 'nenhum'}.`
      : `Há ${achados.length} campos de escolha "${String(rotuloDoCampo)}".`,
  )
}

/** Os rótulos das opções do menu, na ordem (inclui "Escolha..." enquanto nada foi escolhido). */
export function opcoesDe(rotuloDoCampo: string | RegExp): string[] {
  return (seletorDe(rotuloDoCampo).props.itens as ItemDoDuble[]).map((i) => i.rotulo)
}

/** O rótulo da opção marcada no menu. */
export function escolhidaEm(rotuloDoCampo: string | RegExp): string | undefined {
  const seletor = seletorDe(rotuloDoCampo)
  return (seletor.props.itens as ItemDoDuble[]).find((i) => i.valor === seletor.props.marcado)
    ?.rotulo
}

/** Escolhe a opção pelo rótulo, como a pessoa faria no menu do sistema. */
export async function escolherNaLista(
  rotuloDoCampo: string | RegExp,
  opcao: string | RegExp,
): Promise<void> {
  const seletor = seletorDe(rotuloDoCampo)
  const itens = seletor.props.itens as ItemDoDuble[]
  const item = itens.find((i) => confere(i.rotulo, opcao))
  if (!item) {
    throw new Error(
      `A opção "${String(opcao)}" não está em "${String(rotuloDoCampo)}". Há: ${itens
        .map((i) => `"${i.rotulo}"`)
        .join(', ')}.`,
    )
  }
  await fireEvent(seletor, 'valueChange', item.valor)
}

function confere(texto: unknown, procura: string | RegExp): boolean {
  if (typeof texto !== 'string') return false
  return typeof procura === 'string' ? texto === procura : procura.test(texto)
}
