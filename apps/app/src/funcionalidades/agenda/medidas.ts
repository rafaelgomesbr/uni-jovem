import { ALTURA } from '@uj/tokens'

/** Medidas do mês na folha do Calendário (D119): nenhum componente de `src/ui` as tem. */
export const CALENDARIO = {
  /** Altura da célula do dia (grade de 7 colunas iguais). */
  celula: ALTURA.controle,
  /** Círculo do número; o de hoje é cheio em `primaria`. */
  circulo: ALTURA.controle,
  /** O ponto coral do dia com encontro, dentro do círculo, rente à borda de baixo. */
  ponto: 5,
  pontoAteABorda: 6,
} as const
