/**
 * Uma gravação voltou com 409 `comunidade_so_leitura` (ADR 0011): quem ouve relê o contexto da
 * comunidade (a sessão), para a faixa aparecer e os botões de gravar sumirem. O pedido que falhou
 * nunca é repetido daqui: reler é uma leitura, e leitura não devolve esse erro (sem laço).
 */
type Ouvinte = (comunidadeId: string | null) => void

const ouvintes = new Set<Ouvinte>()

export function aoFicarSoParaConsulta(ouvinte: Ouvinte): () => void {
  ouvintes.add(ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
  }
}

export function avisarSoParaConsulta(comunidadeId: string | null): void {
  for (const ouvinte of ouvintes) ouvinte(comunidadeId)
}

/** O id da comunidade no caminho `/api/v1/c/:id/...`, se houver. */
export function comunidadeDoCaminho(caminho: string): string | null {
  const achado = /\/api\/v1\/c\/([^/?#]+)/.exec(caminho)
  return achado?.[1] ? decodeURIComponent(achado[1]) : null
}
