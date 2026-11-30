/**
 * Os contratos novos da API que fecham as pontas dos ministérios (revisão de 30/11/2026), C1 a C4.
 * Os NOMES dos campos e o caminho da rota moram só aqui: os tipos de `contratoDosModulos`,
 * `contratoDosEventos` e `contratoDosMinisterios` estendem as interfaces abaixo, e as telas leem
 * pelas funções deste arquivo. Se a API trouxer outro nome ou formato, o ajuste é neste arquivo.
 *
 * Todos os campos são opcionais: API anterior não manda, e a falta vale o comportamento seguro
 * (não oferecer o que pode ser recusado, não mostrar participação que não existe).
 */
import type { FuncaoNoMinisterio } from '@uj/dominio'

import { api } from './api'

// ------------------------------------------------------------ C1: PDF da música do líder

/** No detalhe da música (`GET /conteudos/musicas/:id`). */
export interface PermissoesDaMusica {
  /** O líder anexa ou troca o PDF da música que ele mesmo cadastrou. */
  possoAnexarPdf?: boolean
}

/** Falta do campo: só quem gerencia a biblioteca anexa (a regra de antes). */
export function podeAnexarPdf(musica: PermissoesDaMusica | null | undefined): boolean {
  return musica?.possoAnexarPdf === true
}

// ------------------------------------------------------------ C2: a repetição do encontro

/** No detalhe do encontro (e na cópia do aparelho, que tem o mesmo formato). */
export interface PermissoesDaSerie {
  /** A pessoa abre a repetição e muda "esta e as próximas" ou "toda a repetição". */
  possoGerenciarSerie?: boolean
}

/**
 * Falta do campo: vale o papel (a organização gerencia todas as repetições). Assim o líder nunca é
 * levado a uma repetição que a API recusa, e a organização não perde o caminho com a API antiga.
 */
export function podeGerenciarSerie(
  evento: PermissoesDaSerie | null | undefined,
  organizaAComunidade: boolean,
): boolean {
  return evento?.possoGerenciarSerie ?? organizaAComunidade
}

// ------------------------------------------------------------ C3: participação guardada

/** Item de `ministerios` de uma pessoa (lista de pessoas, `GET /eu`, ficha). */
export interface MarcaDeGuardada {
  /**
   * Pessoa desativada: a participação está guardada para quando ela voltar. Só chega para quem
   * gerencia. Guardada NUNCA conta como participação ativa.
   */
  guardada?: boolean
}

/** Uma participação guardada no detalhe do ministério (só para a organização). */
export interface GuardadoNoMinisterio {
  vinculoId: string
  nome: string
  funcao: FuncaoNoMinisterio
}

/** No detalhe do ministério (`GET /ministerios/:id`). */
export interface GuardadosDoMinisterio {
  guardados?: GuardadoNoMinisterio[]
}

export function estaGuardada(m: MarcaDeGuardada): boolean {
  return m.guardada === true
}

/** Só as participações de verdade: o que lista, etiqueta e conta como "está no ministério". */
export function participacoesAtivas<M extends MarcaDeGuardada>(
  ministerios: readonly M[] | null | undefined,
): M[] {
  return (ministerios ?? []).filter((m) => !estaGuardada(m))
}

/** As participações guardadas de uma pessoa desativada (voltam com a reativação). */
export function participacoesGuardadas<M extends MarcaDeGuardada>(
  ministerios: readonly M[] | null | undefined,
): M[] {
  return (ministerios ?? []).filter(estaGuardada)
}

export function guardadosDoMinisterio(
  detalhe: GuardadosDoMinisterio | null | undefined,
): GuardadoNoMinisterio[] {
  return detalhe?.guardados ?? []
}

// ------------------------------------------------------------ C4: avisar os líderes de novo

export interface RespostaDeLembrarInteresses {
  /** `false`: os líderes já foram avisados destas áreas nas últimas 24 h. */
  avisados: boolean
}

/**
 * `POST /interesses/lembrar`: o pedido da pessoa volta a "Novo" nas áreas dela e os líderes são
 * avisados de novo (no máximo um aviso por área a cada 24 h).
 */
export function lembrarLideresDasAreas(comunidadeId: string, areas: readonly string[]) {
  return api.post<RespostaDeLembrarInteresses>(`/api/v1/c/${comunidadeId}/interesses/lembrar`, {
    areas: [...areas],
  })
}

export function liderancaFoiAvisada(r: RespostaDeLembrarInteresses): boolean {
  return r.avisados === true
}
