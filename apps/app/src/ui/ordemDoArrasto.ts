/**
 * Para onde vai a linha arrastada: ela troca de lugar com a vizinha quando passa da metade dela.
 * Função pura (as linhas têm alturas diferentes com fonte grande), usada pela `ListaParaOrdenar`.
 */
export function destinoDoArrasto(
  de: number,
  deslocamento: number,
  alturas: readonly number[],
): number {
  'worklet'
  const passo = deslocamento > 0 ? 1 : -1
  let para = de
  let falta = Math.abs(deslocamento)
  while (para + passo >= 0 && para + passo < alturas.length) {
    const vizinha = alturas[para + passo] ?? 0
    if (falta <= vizinha / 2) break
    falta -= vizinha
    para += passo
  }
  return para
}

/** Quanto a linha `indice` sai do lugar enquanto a linha `de` passa por cima, rumo a `para`. */
export function folgaDaVizinha(
  indice: number,
  de: number,
  para: number,
  alturaDaArrastada: number,
): number {
  'worklet'
  if (de < indice && indice <= para) return -alturaDaArrastada
  if (para <= indice && indice < de) return alturaDaArrastada
  return 0
}
