import type { MomentoDoDia } from './movimento.ts'

/**
 * O céu do "Amanhecer" (D119): degradê de três cores, luz violeta à esquerda, aurora no alto e o sol
 * à direita, atrás do cartão do próximo encontro. Só degradê e `transform`, sem filtro, para não
 * pesar no celular. Medidas do protótipo aprovado (`docs/design/amanhecer/index.html`), num quadro
 * de 402 de largura.
 */
export const CEU = {
  larguraDeReferencia: 402,
  /** O céu passa do fim da tela: rolar sobe a camada e não pode aparecer uma borda. */
  sangriaInferior: 160,
  /** Onde cada cor do degradê vertical assenta. */
  paradas: { meio: 0.4, base: 0.66 },
  lua: { lado: 560, esquerda: -330, topo: 40 },
  aurora: {
    largura: 860,
    altura: 520,
    esquerda: -150,
    topo: -20,
    /** A rosa entra a 46% do raio. */
    paradaDaRosa: 0.46,
    /** Com o sol baixo, a aurora desce isto e perde metade da força. */
    descida: 70,
    opacidadeMinima: 0.5,
  },
  sol: {
    /** O quadro com a luz em volta; o disco fica no miolo. */
    lado: 340,
    direita: -62,
    recuoDoDisco: 106,
    /** Quanto o sol desce quando falta muito. */
    descida: 118,
    /** Do topo do quadro do sol ao topo do cartão do encontro, com o sol no alto. */
    acimaDoCartao: 178,
    /** Topo do quadro, abaixo da área segura, enquanto o cartão não foi medido. */
    topoPadrao: 96,
  },
  /** Fora do Início o sol sai por cima e fica só a luz da aurora. */
  fora: { sol: -330, aurora: -190, opacidade: 0.75 },
  /** O céu acompanha a rolagem a 35%, até 150. */
  rolagem: { fator: 0.35, maximo: 150 },
  /** Boas-vindas e fim do passeio: o sol grande, no centro. */
  palco: { escala: 1.5, topo: 126, descida: 130, aurora: 120, escalaDaAurora: 1.15 },
  duracao: { sol: 1300, foraDaTela: 700, aurora: 1100, pulso: 900 },
  curvas: { sol: [0.2, 0.85, 0.2, 1], aurora: [0.2, 0.8, 0.2, 1] },
} as const

/** Altura do sol (0 atrás do horizonte, 1 no alto) em cada momento do encontro. */
export const SOL_POR_MOMENTO: Readonly<Record<MomentoDoDia, number>> = {
  longe: 0.12,
  vespera: 0.74,
  dia: 0.88,
  agora: 1,
  fim: 0.12,
}

/**
 * A altura do sol pelo tempo que falta: 5 dias ou mais 0,12; 2 dias 0,42; amanhã 0,74; no dia sobe
 * até 1 na hora do encontro. Entre um e outro, em linha reta, para ninguém ver o sol pular.
 */
export function alturaDoSol(minutosQueFaltam: number | null): number {
  if (minutosQueFaltam === null) return SOL_POR_MOMENTO.longe
  if (minutosQueFaltam <= 0) return SOL_POR_MOMENTO.agora
  const dias = minutosQueFaltam / 1440
  const pontos = [
    [0, 1],
    [1, 0.74],
    [2, 0.42],
    [5, 0.12],
  ] as const
  for (let i = 1; i < pontos.length; i++) {
    const [d1, a1] = pontos[i - 1]!
    const [d2, a2] = pontos[i]!
    if (dias <= d2) return Math.round((a1 + ((dias - d1) / (d2 - d1)) * (a2 - a1)) * 1000) / 1000
  }
  return SOL_POR_MOMENTO.longe
}
