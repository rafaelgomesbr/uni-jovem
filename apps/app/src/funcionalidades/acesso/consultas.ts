import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import { mostrarToast } from '@/ui/Toast'

/**
 * Pedido de acesso (ADR 0013): a conta pede o app para a igreja dela e acompanha a resposta. É da
 * CONTA (fora de `/c/:id`). Nada aqui fala de preço nem de pagamento: a conversa é fora do app.
 */

export type EstadoDoPedidoDeAcesso = 'novo' | 'em_conversa' | 'atendido' | 'recusado'

export interface MeuPedidoDeAcesso {
  id: string
  igreja: string
  cidade: string
  estado: EstadoDoPedidoDeAcesso
  criadoEm: string
}

export interface CorpoDoPedidoDeAcesso {
  igreja: string
  cidade: string
  whatsapp?: string
  recado?: string
}

export const MAXIMO_DO_RECADO_DE_ACESSO = 500

export function useMeuPedidoDeAcesso(ligado = true) {
  return useQuery({
    enabled: ligado,
    queryKey: CHAVES.meuPedidoDeAcesso,
    queryFn: () =>
      api
        .get<{ pedido: MeuPedidoDeAcesso | null }>('/api/v1/eu/pedido-de-acesso')
        .then((r) => r.pedido),
  })
}

export function usePedirAcesso() {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: (corpo: CorpoDoPedidoDeAcesso) =>
      api.post<{ pedido: MeuPedidoDeAcesso }>('/api/v1/eu/pedido-de-acesso', corpo),
    onSuccess: (r) => consultas.setQueryData(CHAVES.meuPedidoDeAcesso, r.pedido),
    // O recado e o WhatsApp não ficam no cache depois do envio.
    gcTime: 0,
  })
}

export function useCancelarPedidoDeAcesso() {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: (pedidoId: string) => api.delete(`/api/v1/eu/pedido-de-acesso/${pedidoId}`),
    onSuccess: () => {
      mostrarToast({ texto: t('Pedido cancelado.') })
      return consultas.invalidateQueries({ queryKey: CHAVES.meuPedidoDeAcesso })
    },
  })
}
