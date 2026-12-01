import {
  permite,
  permiteEmAlgumMinisterio,
  type Acao,
  type Alvo,
  type Ator,
  type Recurso,
} from '@uj/dominio'
import { useQuery } from '@tanstack/react-query'
import { createContext, createElement, use, type ReactNode } from 'react'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useIdioma } from '@/i18n'
import { traduzirAgora } from '@/i18n/idiomaAtivo'
import { paraTraduzir, type Traduzir } from '@/i18n/traduzir'
import { useSessao } from '@/estado/sessao'
import { api } from '@/servicos/api'
import type { ComunidadeDoVinculo, DetalheDaComunidade } from '@/servicos/contrato'
import type { CamposDaAssinaturaNaComunidade } from '@/servicos/contratoDaAssinatura'
import { participacoesAtivas } from '@/servicos/contratoDasPontas'

import { acaoContinuaNaConsulta } from './consulta'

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

// A regra do que continua valendo na consulta tem um ponto só (`./consulta`): reexportada aqui
// para quem já pergunta à matriz.
export { acaoContinuaNaConsulta }

/**
 * A comunidade está só para consulta? A API manda `soLeitura` no detalhe (`GET /api/v1/c/:id`) e
 * pode mandar também na comunidade do `GET /eu`: vale qualquer um dos dois. Ausente (API anterior,
 * cobrança desligada): não.
 */
export function estaSoParaConsulta(
  ...fontes: (CamposDaAssinaturaNaComunidade | null | undefined)[]
): boolean {
  return fontes.some((f) => f?.soLeitura === true)
}

/**
 * O detalhe da comunidade ativa como está no cache, sem buscar nada (`enabled: false`): quem busca
 * é a `FaixaNasTelas`, montada uma vez na área logada. Assim cada botão que pergunta à matriz não
 * vira um pedido a mais. A função de busca é a de verdade (não `skipToken`): quando o 409 de "só
 * consulta" invalida o detalhe, a nova busca não pode pegar a deste observador e falhar.
 */
export function useDetalheEmCache(comunidadeId: string | null): DetalheDaComunidade | undefined {
  return useQuery<DetalheDaComunidade>({
    queryKey: CHAVES.comunidade(comunidadeId ?? ''),
    queryFn: () => api.get<DetalheDaComunidade>(`/api/v1/c/${comunidadeId}`),
    enabled: false,
  }).data
}

/** A comunidade ativa e se ela está só para consulta (ADR 0011). */
function useComunidadeEConsulta() {
  const { comunidadeAtiva } = useSessao()
  const detalhe = useDetalheEmCache(comunidadeAtiva?.id ?? null)
  return { comunidadeAtiva, soConsulta: estaSoParaConsulta(comunidadeAtiva, detalhe) }
}

/** A comunidade ativa está só para consulta (ADR 0011)? */
export function useSoParaConsulta(): boolean {
  return useComunidadeEConsulta().soConsulta
}

/**
 * O motivo curto, escrito junto do botão de gravar travado e lido como dica pelo leitor de tela.
 * A faixa no alto da tela explica o resto; o botão sozinho já diz por que não responde (inclusive
 * nas telas sem cabeçalho, onde a faixa não aparece).
 */
export const MOTIVO_SO_PARA_CONSULTA = paraTraduzir('Só para consulta')

export interface TravaDeGravacao {
  /** O botão de gravar fica desabilitado. */
  travado: boolean
  /** Por quê, em palavras (o botão mostra e o leitor de tela lê). `undefined` quando livre. */
  motivo: string | undefined
}

/**
 * A trava de um botão de gravação de membro que não passa pela matriz (responder convocação,
 * "Tenho interesse", pedido de oração, sugestão...). A consulta vence a falta de internet: com a
 * internet de volta, continuaria sem gravar. Puro, para quem já recebe `soConsulta` pronto.
 */
export function travaDeGravacao(
  soConsulta: boolean,
  semInternet = false,
  motivoSemInternet?: string,
  t: Traduzir = traduzirAgora,
): TravaDeGravacao {
  if (soConsulta) return { travado: true, motivo: t(MOTIVO_SO_PARA_CONSULTA) }
  if (semInternet) return { travado: true, motivo: motivoSemInternet }
  return { travado: false, motivo: undefined }
}

/** `travaDeGravacao` com a consulta da comunidade ativa. */
export function useTravaDeGravacao(semInternet = false, motivoSemInternet?: string) {
  const { t } = useIdioma()
  return travaDeGravacao(useSoParaConsulta(), semInternet, motivoSemInternet, t)
}

/** Na consulta, a gravação some: a matriz diz sim só ao que continua valendo. */
function naConsulta(soConsulta: boolean, recurso: string, acao: string, permitido: boolean) {
  return permitido && (!soConsulta || acaoContinuaNaConsulta(recurso, acao))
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
  const { comunidadeAtiva, soConsulta } = useComunidadeEConsulta()
  const doContexto = use(ContextoDoEncontro)
  const doEncontro = encontro ?? doContexto
  const ator = atorDa(comunidadeAtiva)
  if (!doEncontro) {
    return <R extends Recurso>(recurso: R, acao: Acao<R>, alvo?: Alvo) =>
      naConsulta(soConsulta, recurso, acao, permite(ator, recurso, acao, alvo))
  }
  const noEncontro = atorNoEncontro(ator, doEncontro)
  const ministerioId = doEncontro.ministerio?.id ?? null
  return <R extends Recurso>(recurso: R, acao: Acao<R>, alvo?: Alvo) =>
    naConsulta(
      soConsulta,
      recurso,
      acao,
      permite(noEncontro, recurso, acao, {
        proprio: false,
        ...alvo,
        ministerioId: alvo?.ministerioId !== undefined ? alvo.ministerioId : ministerioId,
      }),
    )
}

/**
 * Só o papel, sem a consulta: para MOSTRAR o que é da pessoa (a própria inscrição com o QR de
 * entrada) mesmo com a comunidade só para consulta. O botão de gravar ali dentro trava à parte,
 * com `useTravaDeGravacao`. Para decidir se oferece uma gravação, use `usePode`.
 */
export function usePodePeloPapel() {
  const { comunidadeAtiva } = useSessao()
  const ator = atorDa(comunidadeAtiva)
  return <R extends Recurso>(recurso: R, acao: Acao<R>, alvo?: Alvo) =>
    permite(ator, recurso, acao, alvo)
}

/**
 * A pessoa pode fazer a ação em ALGUM registro (a organização, ou quem lidera algum ministério)?
 * Para "Novo encontro" e "Quem quer ajudar" fora de um encontro (ADR 0010).
 */
export function usePodeEmAlgumMinisterio() {
  const { comunidadeAtiva, soConsulta } = useComunidadeEConsulta()
  const ator = atorDa(comunidadeAtiva)
  return <R extends Recurso>(recurso: R, acao: Acao<R>) =>
    naConsulta(soConsulta, recurso, acao, permiteEmAlgumMinisterio(ator, recurso, acao))
}

/**
 * A pessoa é da organização (organizador ou admin)? Para o que é da igreja inteira e nunca do
 * líder de um ministério: cadastrar local, repetição, modelos (D89).
 */
export function useOrganizaAComunidade(): boolean {
  const { comunidadeAtiva, soConsulta } = useComunidadeEConsulta()
  return naConsulta(
    soConsulta,
    'evento',
    'limpar_proximos',
    permite({ ...atorDa(comunidadeAtiva), ministeriosQueLidera: [] }, 'evento', 'limpar_proximos'),
  )
}

/**
 * Cadastrar música nova na biblioteca (`conteudo.cadastrar`): a organização ou quem lidera algum
 * ministério (o líder da Música monta o repertório e precisa da música que ainda não existe).
 * Editar e apagar música continua só da organização (`conteudo.gerenciar`).
 */
export function usePodeCadastrarMusica(): boolean {
  const { comunidadeAtiva, soConsulta } = useComunidadeEConsulta()
  return naConsulta(
    soConsulta,
    'conteudo',
    'cadastrar',
    permiteEmAlgumMinisterio(atorDa(comunidadeAtiva), 'conteudo', 'cadastrar'),
  )
}
