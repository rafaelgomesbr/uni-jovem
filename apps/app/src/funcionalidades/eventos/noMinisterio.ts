import type { Href } from 'expo-router'

/**
 * O Novo encontro (ou a cópia do último) já no ministério de onde a pessoa veio (ADR 0010): "Marcar
 * o próximo encontro" de um encontro da Música abre o próximo também na Música. Sem ministério (o
 * Geral, ou o encontro não disse qual), a rota pura, como sempre.
 */
export function noMinisterio(
  caminho: '/evento/novo' | '/evento/igual-ao-ultimo',
  ministerioId: string | null | undefined,
): Href {
  return ministerioId ? { pathname: caminho, params: { ministerio: ministerioId } } : caminho
}
