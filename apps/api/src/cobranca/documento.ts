/**
 * CPF e CNPJ de quem paga a assinatura (página `/assinatura/:token`, fora do app). O número só
 * passa por aqui a caminho do gateway: o banco guarda o tipo e os dois últimos caracteres.
 *
 * O CNPJ aceita letras nas doze primeiras posições (formato alfanumérico da Receita Federal, em
 * vigor desde julho de 2026): cada caractere vale o código ASCII menos 48, e os dois dígitos
 * verificadores continuam numéricos, com os mesmos pesos e o mesmo módulo 11.
 */

export type TipoDeDocumento = 'cpf' | 'cnpj'

export interface Documento {
  tipo: TipoDeDocumento
  /** Só letras maiúsculas e dígitos, sem pontuação. */
  valor: string
}

function digitoModulo11(valores: readonly number[], pesos: readonly number[]): number {
  const soma = valores.reduce((s, v, i) => s + v * pesos[i]!, 0)
  const resto = soma % 11
  return resto < 2 ? 0 : 11 - resto
}

function cpfValido(v: string): boolean {
  if (!/^\d{11}$/.test(v) || /^(\d)\1{10}$/.test(v)) return false
  const n = [...v].map(Number)
  const d1 = digitoModulo11(n.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2])
  const d2 = digitoModulo11(n.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
  return n[9] === d1 && n[10] === d2
}

const PESOS_DO_CNPJ = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] as const

function cnpjValido(v: string): boolean {
  if (!/^[0-9A-Z]{12}\d{2}$/.test(v) || /^(.)\1{13}$/.test(v)) return false
  const n = [...v].map((c) => c.charCodeAt(0) - 48)
  const d1 = digitoModulo11(n.slice(0, 12), PESOS_DO_CNPJ.slice(1))
  const d2 = digitoModulo11(n.slice(0, 13), PESOS_DO_CNPJ)
  return n[12] === d1 && n[13] === d2
}

/**
 * Lê o que a pessoa digitou (com ou sem pontos, barra e traço). Null quando não é um CPF nem um
 * CNPJ válido: a página pede para conferir, sem dizer qual dígito falhou.
 */
export function lerDocumento(bruto: string): Documento | null {
  const valor = bruto.toUpperCase().replace(/[\s./-]/g, '')
  if (cpfValido(valor)) return { tipo: 'cpf', valor }
  if (cnpjValido(valor)) return { tipo: 'cnpj', valor }
  return null
}

/** "CNPJ com final 81": o que aparece na página e fica no banco no lugar do número. */
export function finalDoDocumento(d: Documento): string {
  return d.valor.slice(-2)
}
