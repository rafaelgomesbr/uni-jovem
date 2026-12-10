import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { paraTraduzir } from '@/i18n'
import { api } from '@/servicos/api'
import type { TomDoChip } from '@/ui/Chip'

import type { EstadoDoPedidoDeAcesso } from '../acesso/consultas'

/**
 * A fila de pedidos de acesso da Plataforma (ADR 0013): igrejas que pediram o app, pelo site e
 * pelo app. Só o Criador lê e decide. O recado e os contatos não ficam no cache depois de sair.
 */

export interface PedidoDeAcessoNaPlataforma {
  id: string
  origem: 'site' | 'app'
  nome: string
  email: string
  igreja: string
  cidade: string
  whatsapp: string | null
  recado: string | null
  idioma: string
  estado: EstadoDoPedidoDeAcesso
  anotacao: string | null
  comunidade: { id: string; nome: string | null } | null
  temConta: boolean
  criadoEm: string
  decididoEm: string | null
}

export const ROTA_DOS_PEDIDOS_DE_ACESSO = '/plataforma/pedidos-de-acesso'
export const TITULO_DOS_PEDIDOS_DE_ACESSO = paraTraduzir('Pedidos de acesso')

export const SITUACAO_DO_PEDIDO_DE_ACESSO: Readonly<
  Record<EstadoDoPedidoDeAcesso, { texto: string; tom: TomDoChip }>
> = {
  novo: { texto: paraTraduzir('Novo'), tom: 'alerta' },
  em_conversa: { texto: paraTraduzir('Em conversa'), tom: 'neutro' },
  atendido: { texto: paraTraduzir('Atendido'), tom: 'sucesso' },
  recusado: { texto: paraTraduzir('Não seguimos'), tom: 'erro' },
}

export function estaAberto(p: Pick<PedidoDeAcessoNaPlataforma, 'estado'>): boolean {
  return p.estado === 'novo' || p.estado === 'em_conversa'
}

export function useFilaDePedidosDeAcesso() {
  const { conta } = useSessao()
  return useQuery({
    queryKey: CHAVES.pedidosDeAcessoDaPlataforma,
    queryFn: () =>
      api
        .get<{ pedidos: PedidoDeAcessoNaPlataforma[] }>('/api/v1/plataforma/pedidos-de-acesso')
        .then((r) => r.pedidos),
    enabled: conta?.criador === true,
    gcTime: 0,
  })
}

export function useDecidirPedidoDeAcesso(pedidoId: string) {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: (corpo: {
      estado: Exclude<EstadoDoPedidoDeAcesso, 'atendido'>
      anotacao: string | null
    }) => api.patch(`/api/v1/plataforma/pedidos-de-acesso/${pedidoId}`, corpo),
    onSuccess: () => consultas.invalidateQueries({ queryKey: CHAVES.pedidosDeAcessoDaPlataforma }),
  })
}

export interface PedidoAtendido {
  comunidade: { id: string }
  convite: { link: string; expiraEm: string }
  /** O servidor mandou o convite por e-mail (falso quando o envio de e-mail está desligado). */
  emailEnviado: boolean
}

/** Cria a comunidade da igreja com o convite de administrador para quem pediu. */
export function useAtenderPedidoDeAcesso(pedidoId: string) {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: (corpo: { nome: string; anotacao: string | null }) =>
      api.post<PedidoAtendido>(`/api/v1/plataforma/pedidos-de-acesso/${pedidoId}/atender`, corpo),
    onSuccess: () =>
      Promise.all([
        consultas.invalidateQueries({ queryKey: CHAVES.pedidosDeAcessoDaPlataforma }),
        consultas.invalidateQueries({ queryKey: CHAVES.plataforma }),
      ]),
  })
}
