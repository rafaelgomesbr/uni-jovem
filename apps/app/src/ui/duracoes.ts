/** Durações de uma etapa do roteiro, em minutos: de um aviso rápido a um estudo longo. */
export const DURACOES_DA_ETAPA = [
  1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 90, 120, 150, 180, 240,
] as const

/** Durações de um encontro inteiro, em minutos: de uma reunião curta a um dia todo. */
export const DURACOES_DO_ENCONTRO = [
  15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300, 360, 480, 600, 720, 1440,
] as const

/** As durações do menu, com a atual no lugar certo quando ela não está entre elas. */
export function opcoesDeDuracao(duracoes: readonly number[], atual: string): number[] {
  const n = Number(atual.trim())
  if (!Number.isInteger(n) || n < 1 || duracoes.includes(n)) return [...duracoes]
  return [...duracoes, n].sort((a, b) => a - b)
}
