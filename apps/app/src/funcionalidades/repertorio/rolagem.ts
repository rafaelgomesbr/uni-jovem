/**
 * Para onde a rolagem da cifra vai com um toque no botão de subir ou descer. Anda uma página
 * menos uma sobra (80% da janela): a última linha lida continua na tela, e o músico não perde o
 * lugar. Nunca passa do começo nem do fim.
 */
export function proximoPontoDeRolagem({
  atual,
  janela,
  conteudo,
  sentido,
}: {
  atual: number
  janela: number
  conteudo: number
  sentido: 'cima' | 'baixo'
}): number {
  const passo = Math.max(1, Math.round(janela * 0.8))
  const maximo = Math.max(0, conteudo - janela)
  const alvo = sentido === 'baixo' ? atual + passo : atual - passo
  return Math.min(maximo, Math.max(0, alvo))
}

// ------------------------------------------------------------------ rolar sozinho (D100)

/** A mesma faixa do andamento da música no cadastro (30 a 300 batidas por minuto). */
export const RITMO_MINIMO = 30
export const RITMO_MAXIMO = 300
/**
 * Sem andamento cadastrado, a rolagem começa em 72 batidas por minuto: o andamento típico de um
 * louvor lento, que é o que mais se toca lendo a cifra. Quem toca ajusta ou marca o ritmo.
 */
export const RITMO_PADRAO = 72
/**
 * Quantas batidas dura um par "acordes e letra" da cifra: 8, isto é, dois compassos de 4 tempos.
 * É a conversão do andamento em velocidade: a 72 batidas por minuto, uma linha a cada 6,7 s.
 */
export const BATIDAS_POR_LINHA = 8
/** Quantos toques "Marcar o ritmo" pede. Com 4, há 3 intervalos para tirar a média. */
export const TOQUES_DO_RITMO = 4
/** Uma pausa maior que esta entre dois toques recomeça a contagem (a pessoa desistiu ou errou). */
export const PAUSA_QUE_RECOMECA_MS = 2500

export function limitarRitmo(ritmo: number): number {
  return Math.min(RITMO_MAXIMO, Math.max(RITMO_MINIMO, Math.round(ritmo)))
}

/**
 * Altura de um par "acordes e letra" na tela, com a mesma conta da `CifraNaTela` (acorde a 90% da
 * letra, letra a 1,2, respiro de 0,4 entre os pares).
 */
export function alturaDoParDeLinhas(tamanho: number): number {
  return Math.round(tamanho * 0.9 * 1.15) + Math.round(tamanho * 1.2) + Math.round(tamanho * 0.4)
}

/** Velocidade da rolagem, em pontos por segundo: uma linha da cifra a cada 8 batidas. */
export function velocidadeDaRolagem(ritmo: number, tamanho: number): number {
  const segundosPorLinha = (BATIDAS_POR_LINHA * 60) / limitarRitmo(ritmo)
  return alturaDoParDeLinhas(tamanho) / segundosPorLinha
}

/**
 * Com "Reduzir movimento", a cifra não desliza: pula uma página (80% da janela, como o botão
 * "Rolar a cifra para baixo") a cada intervalo, que é o tempo que a rolagem suave levaria.
 */
export function intervaloDoSalto(janela: number, velocidade: number): number {
  const passo = Math.max(1, Math.round(janela * 0.8))
  return Math.max(1000, Math.round((passo / Math.max(0.1, velocidade)) * 1000))
}

/**
 * "Mais devagar" e "Mais rápido": 10% por toque, dentro da faixa. Multiplicar e dividir pelo mesmo
 * fator faz um toque desfazer o outro (72, 79, 72), e quem errou o botão volta ao mesmo ritmo.
 */
export function proximoRitmo(ritmo: number, sentido: 'devagar' | 'rapido'): number {
  const alvo = Math.round(sentido === 'rapido' ? ritmo * 1.1 : ritmo / 1.1)
  // Nos ritmos baixos o arredondamento poderia não mudar nada: anda ao menos uma batida.
  const andou = alvo === ritmo ? ritmo + (sentido === 'rapido' ? 1 : -1) : alvo
  return limitarRitmo(andou)
}

/**
 * O ritmo marcado com toques ("tap tempo"): a média dos intervalos dos últimos 4 toques, em
 * batidas por minuto. Nulo enquanto faltam toques.
 */
export function ritmoDosToques(instantes: readonly number[]): number | null {
  if (instantes.length < TOQUES_DO_RITMO) return null
  const ultimos = instantes.slice(-TOQUES_DO_RITMO)
  const intervalo = (ultimos[ultimos.length - 1]! - ultimos[0]!) / (ultimos.length - 1)
  if (intervalo <= 0) return null
  return limitarRitmo(60000 / intervalo)
}

/** Onde a rolagem guarda o ritmo de cada música neste aparelho. */
export function chaveDoRitmo(musicaId: string): string {
  return `uj.cifra.ritmo.${musicaId}`
}
