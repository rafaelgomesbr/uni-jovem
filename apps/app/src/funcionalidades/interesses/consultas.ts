import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { api } from '@/servicos/api'
import type { DadosDoAvatar } from '@/ui/Avatar'

import { naComunidade } from '../eventos/consultas'

/** `GET /interesses/meus`: as áreas que a pessoa marcou nesta comunidade (D85). */
export interface MeusInteresses {
  areas: string[]
  observacao: string | null
  atualizadoEm: string | null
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

export function useQuemQuerAjudar(comunidadeId: string | null, ativo = true) {
  return useQuery({
    queryKey: CHAVES.quemQuerAjudar(comunidadeId ?? ''),
    queryFn: () =>
      api
        .get<{ pessoas: PessoaInteressada[] }>(`${naComunidade(comunidadeId!)}/interesses`)
        .then((r) => r.pessoas),
    enabled: !!comunidadeId && ativo,
    retry: false,
  })
}
