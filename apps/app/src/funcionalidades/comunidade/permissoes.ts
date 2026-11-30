import {
  permite,
  permiteEmAlgumMinisterio,
  type Acao,
  type Alvo,
  type Ator,
  type Recurso,
} from '@uj/dominio'
import { createContext, createElement, use, type ReactNode } from 'react'

import { useSessao } from '@/estado/sessao'
import type { ComunidadeDoVinculo } from '@/servicos/contrato'
import { participacoesAtivas } from '@/servicos/contratoDasPontas'

/**
 * O encontro aberto na tela, para a matriz saber de qual ministério ele é (ADR 0010). `null` em
 * `ministerioId` é o encontro Geral. `possoOrganizar` é a palavra da API para este encontro: quando
 * vem, vale mais que a lista de lideranças guardada na sessão (que pode estar uns segundos atrás).
 */
export interface EncontroDaPermissao {
  ministerio?: { id: string } | null
  possoOrganizar?: boolean
}

const ContextoDoEncontro = createContext<EncontroDaPermissao | null>(null)

/**
 * Tudo o que mora dentro de um encontro (abas, folhas, roteiro, repertório, ao vivo) pergunta à
 * matriz já sabendo de qual ministério ele é. Assim o líder de um ministério vê os controles de
 * organizar só nos encontros do ministério dele, sem cada seção repassar o encontro.
 */
export function NoEncontro({
  evento,
  children,
}: {
  evento: EncontroDaPermissao | null | undefined
  children: ReactNode
}) {
  // O provedor fica sempre na árvore: trocá-lo quando o encontro chega remontaria a tela inteira
  // (e o toque que estava a caminho se perderia). Sem encontro, vale a regra de fora.
  return createElement(ContextoDoEncontro.Provider, { value: evento ?? null }, children)
}

/** Os ministérios ATIVOS que a pessoa lidera na comunidade ativa (vêm de `GET /eu`). */
export function ministeriosQueLidera(comunidade: ComunidadeDoVinculo | null): string[] {
  return participacoesAtivas(comunidade?.ministerios)
    .filter((m) => m.funcao === 'lider')
    .map((m) => m.id)
}

function atorDa(comunidade: ComunidadeDoVinculo | null): Ator {
  return {
    papel: comunidade?.papel ?? null,
    designacoes: comunidade?.designacoes ?? [],
    // Ações de plataforma pedem prova de 2FA que só a API confere.
    proprietarioComDoisFatores: false,
    ministeriosQueLidera: ministeriosQueLidera(comunidade),
  }
}

/** A liderança deste encontro corrigida pelo `possoOrganizar` que a API mandou com ele. */
function atorNoEncontro(ator: Ator, encontro: EncontroDaPermissao): Ator {
  const id = encontro.ministerio?.id
  if (!id || encontro.possoOrganizar === undefined) return ator
  const outros = (ator.ministeriosQueLidera ?? []).filter((m) => m !== id)
  return { ...ator, ministeriosQueLidera: encontro.possoOrganizar ? [...outros, id] : outros }
}

/**
 * Mesma matriz da API (`@uj/dominio`), usada aqui só para esconder controles.
 * Quem decide é sempre a API; a interface apenas evita oferecer o impossível.
 *
 * Dentro de um encontro (`NoEncontro`, ou o encontro passado aqui), a pergunta já leva o ministério
 * dele: o líder do ministério passa nas ações de líder só ali. Fora de um encontro, a liderança não
 * conta (para "posso criar algum encontro?", use `usePodeEmAlgumMinisterio`).
 */
export function usePode(encontro?: EncontroDaPermissao | null) {
  const { comunidadeAtiva } = useSessao()
  const doContexto = use(ContextoDoEncontro)
  const doEncontro = encontro ?? doContexto
  const ator = atorDa(comunidadeAtiva)
  if (!doEncontro) {
    return <R extends Recurso>(recurso: R, acao: Acao<R>, alvo?: Alvo) =>
      permite(ator, recurso, acao, alvo)
  }
  const noEncontro = atorNoEncontro(ator, doEncontro)
  const ministerioId = doEncontro.ministerio?.id ?? null
  return <R extends Recurso>(recurso: R, acao: Acao<R>, alvo?: Alvo) =>
    permite(noEncontro, recurso, acao, {
      proprio: false,
      ...alvo,
      ministerioId: alvo?.ministerioId !== undefined ? alvo.ministerioId : ministerioId,
    })
}

/**
 * A pessoa pode fazer a ação em ALGUM registro (a organização, ou quem lidera algum ministério)?
 * Para "Novo encontro" e "Quem quer ajudar" fora de um encontro (ADR 0010).
 */
export function usePodeEmAlgumMinisterio() {
  const { comunidadeAtiva } = useSessao()
  const ator = atorDa(comunidadeAtiva)
  return <R extends Recurso>(recurso: R, acao: Acao<R>) =>
    permiteEmAlgumMinisterio(ator, recurso, acao)
}

/**
 * A pessoa é da organização (organizador ou admin)? Para o que é da igreja inteira e nunca do
 * líder de um ministério: cadastrar local, repetição, modelos (D89).
 */
export function useOrganizaAComunidade(): boolean {
  const { comunidadeAtiva } = useSessao()
  return permite(
    { ...atorDa(comunidadeAtiva), ministeriosQueLidera: [] },
    'evento',
    'limpar_proximos',
  )
}

/**
 * Cadastrar música nova na biblioteca (`conteudo.cadastrar`): a organização ou quem lidera algum
 * ministério (o líder da Música monta o repertório e precisa da música que ainda não existe).
 * Editar e apagar música continua só da organização (`conteudo.gerenciar`).
 */
export function usePodeCadastrarMusica(): boolean {
  const { comunidadeAtiva } = useSessao()
  return permiteEmAlgumMinisterio(atorDa(comunidadeAtiva), 'conteudo', 'cadastrar')
}
