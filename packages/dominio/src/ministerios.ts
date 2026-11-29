import { AREAS_DE_INTERESSE, areasEmOrdem, type IdDaAreaDeInteresse } from './interesses.ts'

/**
 * Ministérios dentro da comunidade (ADR 0010, D89). A comunidade continua sendo a igreja;
 * cada ministério (Música, Desbravadores, Recepção) tem líderes e membros, e pode estar
 * ligado a áreas do "Tenho interesse". "Líder do ministério" não é papel: é a função da
 * pessoa naquele ministério, e só vale nos encontros dele (ver `permissoes.ts`).
 */

/** Limites do banco (0034): o nome cabe numa etiqueta, a descrição numa linha. */
export const LIMITE_DO_NOME_DO_MINISTERIO = 60
export const LIMITE_DA_DESCRICAO_DO_MINISTERIO = 200

export const FUNCOES_NO_MINISTERIO = ['lider', 'membro'] as const
export type FuncaoNoMinisterio = (typeof FUNCOES_NO_MINISTERIO)[number]

export const NOME_DA_FUNCAO_NO_MINISTERIO: Readonly<Record<FuncaoNoMinisterio, string>> = {
  lider: 'Líder',
  membro: 'Membro',
}

/** Encontro sem ministério: é da igreja inteira e continua só de admin e organizador. */
export const NOME_DO_ENCONTRO_GERAL = 'Geral (toda a igreja)'

/** O nome como fica gravado: sem espaços nas pontas nem repetidos. */
export function normalizarNomeDoMinisterio(nome: string): string {
  return nome.trim().replace(/\s+/g, ' ')
}

/** Entre 2 e 60 caracteres depois de normalizado (o mesmo `check` do banco). */
export function nomeDoMinisterioValido(nome: string): boolean {
  const n = normalizarNomeDoMinisterio(nome)
  return n.length >= 2 && n.length <= LIMITE_DO_NOME_DO_MINISTERIO
}

/**
 * Nomes sugeridos ao criar um ministério: as áreas do catálogo do "Tenho interesse", cada uma
 * já ligada a si mesma. A igreja pode criar com outro nome e ligar mais de uma área.
 */
export function sugestoesDeMinisterio(): { nome: string; areas: IdDaAreaDeInteresse[] }[] {
  return AREAS_DE_INTERESSE.map((a) => ({ nome: a.nome, areas: [a.id] }))
}

export interface MinisterioComAreas {
  id: string
  areas: readonly string[]
}

/**
 * Os ministérios cujas áreas a pessoa marcou no "Tenho interesse", na ordem recebida. É o que
 * decide se o líder vê a pessoa em "Quem quer ajudar" e para onde ele pode trazê-la.
 */
export function ministeriosDasAreas<M extends MinisterioComAreas>(
  areasDaPessoa: readonly string[],
  ministerios: readonly M[],
): M[] {
  const marcadas = new Set(areasDaPessoa)
  return ministerios.filter((m) => m.areas.some((a) => marcadas.has(a)))
}

/** As áreas de todos os ministérios, sem repetição e na ordem do catálogo. */
export function areasDosMinisterios(ministerios: readonly MinisterioComAreas[]): string[] {
  return areasEmOrdem(ministerios.flatMap((m) => m.areas))
}
