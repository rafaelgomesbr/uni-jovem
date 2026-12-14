import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { TipoDeNotificacao } from '@uj/dominio'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { paraTraduzir } from '@/i18n'
import { api } from '@/servicos/api'
import type { PreferenciasDaComunidade, PreferenciasDaConta } from '@/servicos/contratoDosModulos'

import { naComunidade } from '../eventos/consultas'

/** O nome de cada nível de "Quanto avisar" (D139), na escolha e na linha do Perfil. */
export const NOME_DO_NIVEL: Readonly<Record<NonNullable<PreferenciasDaConta['nivel']>, string>> = {
  resposta: paraTraduzir('Só o que pede a minha resposta'),
  essencial: paraTraduzir('O essencial'),
  tudo: paraTraduzir('Tudo'),
}

/** Preferências da conta (versículo) e se ESTE aparelho já tem token de push na API. */
export function usePreferenciasDaConta() {
  const { estado } = useSessao()
  return useQuery({
    queryKey: CHAVES.notificacoesDaConta,
    queryFn: () => api.get<PreferenciasDaConta>('/api/v1/eu/notificacoes'),
    enabled: estado === 'autenticado',
    staleTime: 5 * 60_000,
  })
}

export function useSalvarVersiculo() {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: (v: { versiculoAtivo?: boolean; versiculoHora?: string }) =>
      api.put<{ versiculo: PreferenciasDaConta['versiculo'] }>('/api/v1/eu/notificacoes', v),
    onSuccess: (r) =>
      consultas.setQueryData<PreferenciasDaConta>(CHAVES.notificacoesDaConta, (atual) =>
        atual ? { ...atual, versiculo: r.versiculo } : atual,
      ),
  })
}

/** O que a conta muda em "Quando o app me avisa" (D139). */
export type MudancaDaConta = {
  versiculoAtivo?: boolean
  versiculoHora?: string
  nivel?: NonNullable<PreferenciasDaConta['nivel']>
  silencioNoturno?: boolean
  silencioNoEncontro?: boolean
}

/**
 * Salva na hora do toque: a tela muda antes da resposta e volta se der errado. O aparelho atual
 * não vem no PUT, então só as escolhas são trocadas.
 */
export function useSalvarPreferenciasDaConta() {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: (m: MudancaDaConta) =>
      api.put<Omit<PreferenciasDaConta, 'aparelhoAtual'>>('/api/v1/eu/notificacoes', m),
    onMutate: async (m) => {
      await consultas.cancelQueries({ queryKey: CHAVES.notificacoesDaConta })
      const antes = consultas.getQueryData<PreferenciasDaConta>(CHAVES.notificacoesDaConta)
      consultas.setQueryData<PreferenciasDaConta>(CHAVES.notificacoesDaConta, (atual) =>
        atual
          ? {
              ...atual,
              versiculo: {
                ativo: m.versiculoAtivo ?? atual.versiculo.ativo,
                hora: m.versiculoHora ?? atual.versiculo.hora,
              },
              ...(m.nivel ? { nivel: m.nivel } : {}),
              ...(m.silencioNoturno !== undefined ? { silencioNoturno: m.silencioNoturno } : {}),
              ...(m.silencioNoEncontro !== undefined
                ? { silencioNoEncontro: m.silencioNoEncontro }
                : {}),
            }
          : atual,
      )
      return { antes }
    },
    onError: (_e, _m, contexto) => {
      if (contexto?.antes) consultas.setQueryData(CHAVES.notificacoesDaConta, contexto.antes)
    },
    onSuccess: (r) =>
      consultas.setQueryData<PreferenciasDaConta>(CHAVES.notificacoesDaConta, (atual) =>
        atual ? { ...atual, ...r } : atual,
      ),
  })
}

export function usePreferenciasDaComunidade(comunidadeId: string) {
  return useQuery({
    queryKey: CHAVES.preferenciasDeNotificacao(comunidadeId),
    queryFn: () =>
      api.get<PreferenciasDaComunidade>(`${naComunidade(comunidadeId)}/notificacoes/preferencias`),
  })
}

export function useSalvarPreferenciasDaComunidade(comunidadeId: string) {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: (v: { todas?: boolean; tipos?: Partial<Record<TipoDeNotificacao, boolean>> }) =>
      api.put<PreferenciasDaComunidade>(
        `${naComunidade(comunidadeId)}/notificacoes/preferencias`,
        v,
      ),
    onSuccess: (r) => consultas.setQueryData(CHAVES.preferenciasDeNotificacao(comunidadeId), r),
  })
}
