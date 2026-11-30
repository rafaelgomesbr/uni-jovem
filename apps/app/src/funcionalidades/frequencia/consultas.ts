import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { api } from '@/servicos/api'
import type { ComunidadeDoVinculo } from '@/servicos/contrato'
import {
  CAMINHOS,
  type FrequenciaDaPessoa,
  type RespostaDaFrequencia,
  type RespostaDosAniversariantes,
  type ResumoDoMes,
} from '@/servicos/contratoDaFrequencia'
import { participacoesAtivas } from '@/servicos/contratoDasPontas'
import { ehErroDaApi } from '@/servicos/erros'

/** 403 ou 404: a API disse que não é para esta pessoa (ou a rota ainda não existe). */
export function ehRecusa(erro: unknown): boolean {
  return ehErroDaApi(erro) && (erro.status === 403 || erro.status === 404)
}

/** O mês pedido está fora do que existe: no futuro ou antes de a comunidade começar (400). */
export function ehMesForaDoAlcance(erro: unknown): boolean {
  return ehErroDaApi(erro, 'mes_futuro') || ehErroDaApi(erro, 'mes_antes_da_comunidade')
}

/** 404: a rota ainda não existe nesta API (ou o dado ainda não está pronto). */
export function ehIndisponivel(erro: unknown): boolean {
  return ehErroDaApi(erro) && erro.status === 404
}

/**
 * Marcar ou desmarcar presença, ou a liderança mudar: a frequência (a lista e a de cada pessoa) e
 * os resumos do mês daquela comunidade voltam do servidor.
 */
export function invalidarFrequencia(consultas: QueryClient, comunidadeId: string) {
  return Promise.all([
    consultas.invalidateQueries({ queryKey: CHAVES.frequencia(comunidadeId) }),
    consultas.invalidateQueries({ queryKey: CHAVES.resumos(comunidadeId) }),
  ])
}

/**
 * O aniversário da pessoa mudou (salvou, desligou o "Mostrar" ou tirou): os aniversariantes de
 * TODAS as comunidades dela voltam do servidor, para ela não se ver ainda na lista de outra.
 */
export function invalidarAniversariantesDeTodas(consultas: QueryClient) {
  return consultas.invalidateQueries({
    predicate: ({ queryKey }) => queryKey[0] === 'c' && queryKey[2] === 'aniversariantes',
  })
}

/**
 * A API recusou (403) a frequência ou o resumo: a permissão guardada no aparelho ficou velha.
 * Os números já baixados desta comunidade saem (os inativos do cache; os ativos ficam marcados
 * como velhos, sem buscar agora, para não entrar em laço) e a liderança é relida: com o papel
 * novo, os blocos e as telas se ajustam sozinhos.
 */
export async function esquecerAoSerRecusado(consultas: QueryClient, comunidadeId: string) {
  const prefixos = [CHAVES.frequencia(comunidadeId), CHAVES.resumos(comunidadeId)]
  for (const queryKey of prefixos) consultas.removeQueries({ queryKey, type: 'inactive' })
  await Promise.all([
    ...prefixos.map((queryKey) => consultas.invalidateQueries({ queryKey, refetchType: 'none' })),
    consultas.invalidateQueries({ queryKey: CHAVES.eu, exact: true }),
    consultas.invalidateQueries({ queryKey: CHAVES.comunidade(comunidadeId), exact: true }),
  ])
}

/** Ao chegar um 403 novo numa consulta da frequência ou do resumo, esquece e relê (uma vez). */
function useAoSerRecusado(erro: unknown, comunidadeId: string | null) {
  const consultas = useQueryClient()
  useEffect(() => {
    if (comunidadeId && ehErroDaApi(erro) && erro.status === 403) {
      void esquecerAoSerRecusado(consultas, comunidadeId)
    }
  }, [erro, comunidadeId, consultas])
}

/**
 * Aniversariantes dos próximos dias. Sem a rota (API antiga) ou sem rede, o bloco do Início só não
 * aparece: nada de erro no Início por causa disso.
 */
export function useAniversariantes(comunidadeId: string | null, habilitado: boolean) {
  return useQuery({
    queryKey: CHAVES.aniversariantes(comunidadeId ?? ''),
    queryFn: () => api.get<RespostaDosAniversariantes>(CAMINHOS.aniversariantes(comunidadeId!)),
    enabled: !!comunidadeId && habilitado,
    retry: false,
  })
}

/** A frequência de todas as pessoas que a liderança vê (organização: todas; líder: as dele). */
export function useFrequencia(comunidadeId: string | null, habilitado: boolean) {
  const consulta = useQuery({
    queryKey: CHAVES.frequencia(comunidadeId ?? ''),
    queryFn: () => api.get<RespostaDaFrequencia>(CAMINHOS.frequencia(comunidadeId!)),
    enabled: !!comunidadeId && habilitado,
    retry: false,
  })
  useAoSerRecusado(consulta.error, comunidadeId)
  return consulta
}

export function useFrequenciaDaPessoa(
  comunidadeId: string,
  vinculoId: string,
  habilitado: boolean,
) {
  const consulta = useQuery({
    queryKey: CHAVES.frequenciaDaPessoa(comunidadeId, vinculoId),
    queryFn: () =>
      api.get<FrequenciaDaPessoa>(CAMINHOS.frequenciaDaPessoa(comunidadeId, vinculoId)),
    enabled: habilitado,
    retry: false,
  })
  useAoSerRecusado(consulta.error, comunidadeId)
  return consulta
}

/** `mes` nulo: o mês que a API escolhe (o anterior, ou o atual para a comunidade nova). */
export function useResumoDoMes(comunidadeId: string, mes: string | null, habilitado: boolean) {
  const consulta = useQuery({
    queryKey: CHAVES.resumoDoMes(comunidadeId, mes ?? 'padrao'),
    queryFn: () => api.get<ResumoDoMes>(CAMINHOS.resumo(comunidadeId, mes)),
    enabled: habilitado,
    retry: false,
  })
  useAoSerRecusado(consulta.error, comunidadeId || null)
  return consulta
}

/** O papel e o que a pessoa lidera em cada comunidade, numa assinatura comparável. */
function assinaturaDaLideranca(c: ComunidadeDoVinculo): string {
  const lidera = participacoesAtivas(c.ministerios)
    .filter((m) => m.funcao === 'lider')
    .map((m) => m.id)
    .sort()
  return `${c.papel}|${lidera.join(',')}`
}

/**
 * Sem interface: quando o papel ou a liderança da pessoa muda numa comunidade (a sessão relida
 * trouxe outro), a frequência e os resumos daquela comunidade voltam do servidor. Assim o líder
 * que deixou de liderar não continua vendo a lista de antes, e quem passou a liderar vê a dele.
 */
export function VigiaDaFrequencia() {
  const { comunidades } = useSessao()
  const consultas = useQueryClient()
  const anteriores = useRef<Map<string, string> | null>(null)

  useEffect(() => {
    const agora = new Map(comunidades.map((c) => [c.id, assinaturaDaLideranca(c)]))
    const antes = anteriores.current
    anteriores.current = agora
    if (!antes) return
    for (const [id, assinatura] of agora) {
      const anterior = antes.get(id)
      if (anterior !== undefined && anterior !== assinatura) {
        void invalidarFrequencia(consultas, id)
      }
    }
  }, [comunidades, consultas])

  return null
}
