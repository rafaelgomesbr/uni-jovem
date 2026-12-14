import { paraTraduzir, type Traduzir } from '@/i18n'

/** "Todo domingo de manhã" (D141): um dia da semana (0 é domingo) e um período no fuso da comunidade. */
export type Periodo = 'manha' | 'tarde' | 'noite'
export type RegraDaSemana = { diaSemana: number; periodo: Periodo }

const TODO_DIA: readonly string[] = [
  paraTraduzir('Todo domingo'),
  paraTraduzir('Toda segunda'),
  paraTraduzir('Toda terça'),
  paraTraduzir('Toda quarta'),
  paraTraduzir('Toda quinta'),
  paraTraduzir('Toda sexta'),
  paraTraduzir('Todo sábado'),
]

const NO_PERIODO: Readonly<Record<Periodo, string>> = {
  manha: paraTraduzir('{{dia}} de manhã'),
  tarde: paraTraduzir('{{dia}} à tarde'),
  noite: paraTraduzir('{{dia}} à noite'),
}

const ORDEM_DO_PERIODO: Readonly<Record<Periodo, number>> = { manha: 0, tarde: 1, noite: 2 }

export function nomeDaRegra(r: RegraDaSemana, t: Traduzir): string {
  return t(NO_PERIODO[r.periodo], { dia: t(TODO_DIA[r.diaSemana] ?? TODO_DIA[0]!) })
}

export const chaveDaRegra = (r: RegraDaSemana) => `${r.diaSemana}-${r.periodo}`

/**
 * Os horários que a tela oferece: os das regras que a pessoa já tem e os dos encontros da
 * comunidade, sem repetir, na ordem da semana. Sem nenhum dos dois, o exemplo do protótipo.
 */
export function opcoesDaSemana(
  regras: readonly RegraDaSemana[],
  horarios: readonly RegraDaSemana[],
): RegraDaSemana[] {
  const todas = new Map<string, RegraDaSemana>()
  for (const r of [...regras, ...horarios]) todas.set(chaveDaRegra(r), r)
  if (todas.size === 0) return [{ diaSemana: 0, periodo: 'manha' }]
  return [...todas.values()].sort(
    (a, b) =>
      a.diaSemana - b.diaSemana || ORDEM_DO_PERIODO[a.periodo] - ORDEM_DO_PERIODO[b.periodo],
  )
}
