import { useQuery, useQueryClient } from '@tanstack/react-query'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { api } from '@/servicos/api'
import type {
  DadosDoMinisterio,
  DetalheDoMinisterio,
  ListaDeMinisterios,
} from '@/servicos/contratoDosMinisterios'

import { naComunidade } from '../eventos/consultas'

const doMinisterio = (comunidadeId: string, ministerioId: string) =>
  `${naComunidade(comunidadeId)}/ministerios/${ministerioId}`

/** `GET /ministerios`: os ativos em ordem alfabética (ou só os arquivados, para quem reativa). */
export function useMinisterios(
  comunidadeId: string | null,
  { arquivados = false, ativo = true } = {},
) {
  return useQuery({
    queryKey: CHAVES.listaDeMinisterios(comunidadeId ?? '', arquivados),
    queryFn: () =>
      api.get<ListaDeMinisterios>(
        `${naComunidade(comunidadeId!)}/ministerios${arquivados ? '?arquivados=sim' : ''}`,
      ),
    enabled: !!comunidadeId && ativo,
  })
}

export function useMinisterio(comunidadeId: string | null, ministerioId: string | null) {
  return useQuery({
    queryKey: CHAVES.ministerio(comunidadeId ?? '', ministerioId ?? ''),
    queryFn: () => api.get<DetalheDoMinisterio>(doMinisterio(comunidadeId!, ministerioId!)),
    enabled: !!comunidadeId && !!ministerioId,
  })
}

/**
 * As escritas dos ministérios. As de pessoas (acrescentar, tirar, líder) saem ao fim da contagem
 * do Desfazer (D74): quem chama mostra a mudança na tela antes e chama aqui no `aoConfirmar`.
 */
export const chamadasDosMinisterios = {
  criar: (comunidadeId: string, dados: DadosDoMinisterio) =>
    api.post<{ id: string; versao: number }>(`${naComunidade(comunidadeId)}/ministerios`, dados),
  editar: (
    comunidadeId: string,
    ministerioId: string,
    mudancas: Partial<DadosDoMinisterio> & {
      versao: number
      arquivado?: boolean
      /** Arquivar: os encontros marcados para frente passam para o Geral (`true`) ou ficam nele. */
      futurosParaOGeral?: boolean
    },
  ) =>
    api.patch<{ id: string; versao: number }>(doMinisterio(comunidadeId, ministerioId), mudancas),
  acrescentar: (comunidadeId: string, ministerioId: string, vinculoId: string) =>
    api.post<{ vinculoId: string; funcao: string; jaParticipava: boolean }>(
      `${doMinisterio(comunidadeId, ministerioId)}/membros`,
      { vinculoId },
    ),
  /** Tirar alguém do ministério. Com o próprio `vinculoId`, é a pessoa saindo sozinha. */
  tirar: (comunidadeId: string, ministerioId: string, vinculoId: string) =>
    api.delete<{ ok: true }>(`${doMinisterio(comunidadeId, ministerioId)}/membros/${vinculoId}`),
  nomearLider: (comunidadeId: string, ministerioId: string, vinculoId: string) =>
    api.put<{ vinculoId: string; funcao: string }>(
      `${doMinisterio(comunidadeId, ministerioId)}/lideres/${vinculoId}`,
    ),
  tirarLider: (comunidadeId: string, ministerioId: string, vinculoId: string) =>
    api.delete<{ vinculoId: string; funcao: string }>(
      `${doMinisterio(comunidadeId, ministerioId)}/lideres/${vinculoId}`,
    ),
}

/**
 * Depois de mexer num ministério: a lista e o detalhe, as pessoas (cada uma diz de quais
 * participa), "Quem quer ajudar" (o "Trazer" some de quem já entrou) e a própria conta (quem
 * nomeia a si mesmo líder ganha os botões na hora).
 */
export function useInvalidarMinisterios(comunidadeId: string) {
  const consultas = useQueryClient()
  return () =>
    Promise.all([
      consultas.invalidateQueries({ queryKey: CHAVES.ministerios(comunidadeId) }),
      consultas.invalidateQueries({ queryKey: CHAVES.membros(comunidadeId) }),
      consultas.invalidateQueries({ queryKey: CHAVES.interesses(comunidadeId) }),
      consultas.invalidateQueries({ queryKey: CHAVES.eu, exact: true }),
    ]).then(() => undefined)
}
