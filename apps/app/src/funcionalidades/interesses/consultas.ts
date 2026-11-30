import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { EstadoDoAcompanhamento, Papel } from '@uj/dominio'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { api } from '@/servicos/api'
import { lembrarLideresDasAreas, liderancaFoiAvisada } from '@/servicos/contratoDasPontas'
import type { DadosDoAvatar } from '@/ui/Avatar'

import { naComunidade } from '../eventos/consultas'
import type { AcompanhamentoDaPessoa } from './acompanhamento'

/** `GET /interesses/meus`: as áreas que a pessoa marcou nesta comunidade (D85). */
export interface MeusInteresses {
  areas: string[]
  observacao: string | null
  atualizadoEm: string | null
  /** D86: onde a liderança está com ela ("Olga vai falar com você"); nulo sem nada marcado. */
  acompanhamento?: { estado: EstadoDoAcompanhamento; quemVaiFalar: string | null } | null
}

/** `GET /interesses`: só para quem organiza. */
export interface PessoaInteressada {
  vinculoId: string
  nome: string
  areas: string[]
  observacao: string | null
  atualizadoEm: string
  avatar: DadosDoAvatar | null
  temFoto: boolean
  fotoVersao: string | null
  /** D86: quem é a pessoa na comunidade. */
  papel: Papel | null
  desde: string | null
  /** Só para quem pode ver o contato (a mesma regra da ficha da pessoa). */
  whatsapp: string | null
  /** O que ela acrescentou desde a última vez que a liderança mexeu (só em "Novo"). */
  areasNovas: string[]
  acompanhamento: AcompanhamentoDaPessoa
  /**
   * ADR 0010: os ministérios ativos ligados às áreas dela (para o líder, só os que ele lidera), com
   * `jaParticipa` para esconder o "Trazer para o ministério".
   */
  ministerios: { id: string; nome: string; jaParticipa: boolean }[]
}

export interface ListaDeQuemQuerAjudar {
  pessoas: PessoaInteressada[]
  /** Quantas pessoas a liderança já tirou da lista ("Limpar a lista"). */
  foraDaLista: number
  /** Falso numa API anterior à 0033: o app não sabe quem é novo e não diz "novas". */
  comAcompanhamento: boolean
}

export function useMeusInteresses(comunidadeId: string | null) {
  return useQuery({
    queryKey: CHAVES.meusInteresses(comunidadeId ?? ''),
    queryFn: () => api.get<MeusInteresses>(`${naComunidade(comunidadeId!)}/interesses/meus`),
    enabled: !!comunidadeId,
    // API antiga (sem a rota): o convite do Início só não aparece.
    retry: false,
  })
}

export function useSalvarInteresses(comunidadeId: string) {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: (corpo: { areas: string[]; observacao: string | null }) =>
      api.put<{ areas: string[]; observacao: string | null }>(
        `${naComunidade(comunidadeId)}/interesses/meus`,
        corpo,
      ),
    onSuccess: async () => {
      await consultas.invalidateQueries({ queryKey: CHAVES.interesses(comunidadeId) })
    },
  })
}

/**
 * "Avisar os líderes de novo" (C4): a pessoa já tinha marcado as áreas e veio pelo "Quero
 * participar". Devolve `true` quando o aviso saiu e `false` quando já saiu nas últimas 24 h.
 */
export function useLembrarLideres(comunidadeId: string) {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: async (areas: readonly string[]) =>
      liderancaFoiAvisada(await lembrarLideresDasAreas(comunidadeId, areas)),
    // O pedido voltou a "Novo": "A liderança viu o seu interesse" deixa de valer.
    onSuccess: () => consultas.invalidateQueries({ queryKey: CHAVES.interesses(comunidadeId) }),
  })
}

export function useQuemQuerAjudar(comunidadeId: string | null, ativo = true) {
  return useQuery({
    queryKey: CHAVES.quemQuerAjudar(comunidadeId ?? ''),
    queryFn: () =>
      api
        .get<{ pessoas: Partial<PessoaInteressada>[]; foraDaLista?: number }>(
          `${naComunidade(comunidadeId!)}/interesses`,
        )
        .then((r): ListaDeQuemQuerAjudar => ({
          pessoas: r.pessoas.map(completarPessoa),
          foraDaLista: r.foraDaLista ?? 0,
          comAcompanhamento: r.foraDaLista !== undefined,
        })),
    enabled: !!comunidadeId && ativo,
    retry: false,
  })
}

/** API anterior à 0033 (sem acompanhamento): todo mundo aparece como "Novo". */
function completarPessoa(p: Partial<PessoaInteressada>): PessoaInteressada {
  return {
    vinculoId: p.vinculoId ?? '',
    nome: p.nome ?? '',
    areas: p.areas ?? [],
    observacao: p.observacao ?? null,
    atualizadoEm: p.atualizadoEm ?? '',
    avatar: p.avatar ?? null,
    temFoto: p.temFoto ?? false,
    fotoVersao: p.fotoVersao ?? null,
    papel: p.papel ?? null,
    desde: p.desde ?? null,
    whatsapp: p.whatsapp ?? null,
    areasNovas: p.areasNovas ?? [],
    acompanhamento: p.acompanhamento ?? { estado: 'novo', porNome: null, porMim: false, em: null },
    ministerios: p.ministerios ?? [],
  }
}

/**
 * As chamadas do acompanhamento (D86). Saem ao fim da contagem do Desfazer (D74): quem chama
 * guarda a mudança na tela antes e chama aqui no `aoConfirmar`.
 */
export const chamadasDoAcompanhamento = {
  mudar: (comunidadeId: string, vinculoId: string, estado: EstadoDoAcompanhamento) =>
    api.put<{ vinculoId: string; estado: EstadoDoAcompanhamento }>(
      `${naComunidade(comunidadeId)}/interesses/${vinculoId}/acompanhamento`,
      { estado },
    ),
  limpar: (comunidadeId: string, vinculoIds: string[]) =>
    api.post<{ tiradas: string[] }>(`${naComunidade(comunidadeId)}/interesses/limpar`, {
      vinculoIds,
    }),
}

export function useInvalidarQuemQuerAjudar(comunidadeId: string) {
  const consultas = useQueryClient()
  return () => consultas.invalidateQueries({ queryKey: CHAVES.interesses(comunidadeId) })
}
