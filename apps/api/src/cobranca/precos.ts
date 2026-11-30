/**
 * Tabela de preços da assinatura por igreja (ADR 0011; estudo em docs/negocio/cobranca.md,
 * seção 4). É o ÚNICO lugar com valores: o banco recebe o valor já calculado em cada cobrança,
 * e o app nunca vê preço (regra das lojas). Valores em centavos.
 *
 * Fundador (R$ 100 por mês ou R$ 1.200 por ano) vale enquanto o preço está travado: ao ligar a
 * cobrança, toda igreja que já existia (e as do piloto) vira fundadora com o preço travado por 24
 * meses (`preco_travado_ate`, migração 0040). Piloto não mexe no preço: é só o teste de 90 dias.
 * O piso de R$ 100 por mês vale em todo caso (D90).
 */

export type Plano = 'congregacao' | 'igreja'
export type Ciclo = 'mensal' | 'anual'

export const PRECOS: Readonly<Record<Plano | 'fundador', Readonly<Record<Ciclo, number>>>> = {
  igreja: { mensal: 149_00, anual: 1_490_00 },
  congregacao: { mensal: 119_00, anual: 1_200_00 },
  fundador: { mensal: 100_00, anual: 1_200_00 },
}

/** Piso por mês em qualquer faixa (D90). O teste confere que nenhuma linha fica abaixo. */
export const PISO_MENSAL_EM_CENTAVOS = 100_00

export interface AssinaturaParaPreco {
  plano: Plano
  ciclo: Ciclo
  fundador: boolean
  /** Último dia (AAAA-MM-DD, horário de Brasília) do preço de fundador; null = ainda sem data. */
  precoTravadoAte: string | null
}

/** O dia (AAAA-MM-DD) de um instante, no horário de Brasília. */
export function diaEmBrasilia(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d)
}

/**
 * O valor da cobrança que vence em `vencimento`. O preço de fundador vale para a cobrança que
 * vence até o último dia travado (inclusive); depois, o do plano. Fundador sem data (marcado com
 * a cobrança desligada) ainda está travado: a data começa a contar quando a cobrança ligar.
 */
export function valorDaCobranca(a: AssinaturaParaPreco, vencimento: Date): number {
  const travado =
    a.fundador && (a.precoTravadoAte === null || diaEmBrasilia(vencimento) <= a.precoTravadoAte)
  return PRECOS[travado ? 'fundador' : a.plano][a.ciclo]
}

/** "R$ 1.490,00": para o e-mail e a página de pagamento (fora do app). */
export function emReais(centavos: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
    .format(centavos / 100)
    .replace(/\s+/g, ' ')
}
