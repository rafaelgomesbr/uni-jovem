import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query'
import type { Idioma, TipoDeNotificacao } from '@uj/dominio'
import type { Href } from 'expo-router'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { localDoIntl } from '@/i18n/formatos'
import { paraTraduzir, tradutorPara } from '@/i18n/traduzir'
import { api } from '@/servicos/api'
import type { NaoLidasDoSino } from '@/servicos/contratoV3'
import type { NomeDoIcone } from '@/ui/Icone'

import { DESTINO_DE_ESCALAS } from '../navegacao/Redirecionamentos'

/**
 * Caixa de entrada do sino (D42, D68): `GET /api/v1/eu/notificacoes/caixa`, da
 * conta, com as notificações de todas as comunidades em que ela tem vínculo
 * ativo. Título e texto são os mesmos do aviso no aparelho: genéricos, sem
 * conteúdo de aviso, evento ou pedido de oração. Dentro do app, o `assunto`
 * (D66) traz o título real do aviso ou do encontro; nunca há pedido de oração,
 * música ou pessoa nele.
 */

const CAIXA = '/api/v1/eu/notificacoes/caixa'

/** O contador do sino se atualiza sozinho a cada minuto com o app aberto. */
export const INTERVALO_DO_CONTADOR = 60_000

export type DestinoDaNotificacao =
  | { tela: 'aviso'; avisoId: string }
  | { tela: 'avisos' }
  | { tela: 'evento'; eventoId: string }
  | { tela: 'escalas' }
  /** ADR 0007: novo pedido de entrada (admin e organizadores). */
  | { tela: 'pedidos_de_entrada'; comunidadeId?: string }
  /** ADR 0007: decisão do próprio pedido (quem pediu ainda não é da comunidade). */
  | { tela: 'meus_pedidos' }
  /** D86: alguém quer ajudar (liderança). */
  | { tela: 'quem_quer_ajudar'; comunidadeId?: string }
  /** D86: a liderança vai falar com a pessoa sobre o interesse dela. */
  | { tela: 'tenho_interesse'; comunidadeId?: string }
  /** ADR 0010: entrou num ministério ou passou a liderar um. */
  | { tela: 'ministerio'; comunidadeId?: string; ministerioId: string }
  /** ADR 0010: saiu de um ministério ou perdeu a liderança e o alvo não existe mais: a lista. */
  | { tela: 'ministerios' }
  | null

/**
 * Tipos da ADR 0007 que chegam pela caixa antes de entrar na lista de
 * preferências de `@uj/dominio` (não têm interruptor próprio).
 */
export type TipoDeNotificacaoDeEntrada = 'pedido_de_entrada' | 'pedido_decidido'

export interface NotificacaoDaCaixa {
  id: string
  tipo: TipoDeNotificacao | TipoDeNotificacaoDeEntrada
  titulo: string
  texto: string
  comunidade: { id: string; nome: string }
  destino: DestinoDaNotificacao
  /** Título real do aviso ou do encontro (D66); nulo quando não há ou saiu do ar. */
  assunto?: string | null
  /** O encontro a que ela se refere (convocação, lembrete): abre "Sua parte". */
  eventoId?: string | null
  /** A convocação da própria pessoa, para responder aqui mesmo (D139); nula nas outras. */
  convocacao?: ConvocacaoDaNotificacao | null
  lida: boolean
  lidaEm: string | null
  criadoEm: string
}

export interface ConvocacaoDaNotificacao {
  atribuicaoId: string
  estado: 'pendente' | 'confirmada' | 'recusada' | 'substituicao_pedida'
}

export interface PaginaDaCaixa {
  notificacoes: NotificacaoDaCaixa[]
  proximoCursor: string | null
}

export const ICONE_DO_TIPO: Readonly<
  Record<TipoDeNotificacao | TipoDeNotificacaoDeEntrada, NomeDoIcone>
> = {
  eventos: 'eventos',
  escalas: 'escalas',
  inscricoes: 'inscricoes',
  tarefas: 'tarefas',
  substituicoes: 'trocar',
  alteracoes_importantes: 'avisoAlerta',
  avisos: 'aviso',
  pedido_de_entrada: 'convidar',
  pedido_decidido: 'convidar',
  interesses: 'tenhoInteresse',
  ministerios: 'pessoas',
}

/** A lista de pedidos da Equipe (segmento "Pedidos"). */
export const ROTA_DOS_PEDIDOS: Href = { pathname: '/comunidade', params: { segmento: 'pedidos' } }

/** A rota do app que a notificação abre; `null` quando o alvo não existe mais. */
export function rotaDoDestino(destino: DestinoDaNotificacao): Href | null {
  if (!destino) return null
  switch (destino.tela) {
    case 'pedidos_de_entrada':
      return ROTA_DOS_PEDIDOS
    case 'meus_pedidos':
      return '/comece-por-aqui'
    case 'quem_quer_ajudar':
      return '/quem-quer-ajudar'
    case 'tenho_interesse':
      return '/tenho-interesse'
    case 'ministerios':
      return '/ministerios'
    case 'ministerio':
      return {
        pathname: '/ministerios/[ministerioId]',
        params: { ministerioId: destino.ministerioId },
      }
    case 'aviso':
      return { pathname: '/avisos/[avisoId]', params: { avisoId: destino.avisoId } }
    case 'avisos':
      return '/avisos'
    case 'evento':
      return { pathname: '/evento/[eventoId]', params: { eventoId: destino.eventoId } }
    case 'escalas':
      // A antiga aba Escalas virou a Agenda, "Só o que é meu" (D68).
      return DESTINO_DE_ESCALAS
  }
}

/**
 * O destino da notificação, com o padrão dos pedidos de entrada: o pedido
 * novo abre a lista da Equipe e a decisão abre "Meus pedidos", mesmo que a
 * API mande sem destino. A convocação (e o lembrete) que traz o encontro abre o
 * próprio encontro, na linha "Sua parte", em vez da lista (D66, D68). Os avisos
 * de ministério (ADR 0010) abrem o ministério, o encontro que passou para ele
 * ou, sem alvo, a lista dos ministérios.
 */
export function destinoDaNotificacao(
  n: Pick<NotificacaoDaCaixa, 'tipo' | 'destino'> & { eventoId?: string | null },
): DestinoDaNotificacao {
  if (n.destino?.tela === 'escalas' && n.eventoId) {
    return { tela: 'evento', eventoId: n.eventoId }
  }
  // ADR 0010: "o encontro passou para o seu ministério" abre o encontro, não o ministério.
  if (n.tipo === 'ministerios' && n.eventoId) return { tela: 'evento', eventoId: n.eventoId }
  if (n.destino) return n.destino
  // Tirado do ministério ou sem a liderança, quando o ministério não abre mais: a lista da igreja.
  if (n.tipo === 'ministerios') return { tela: 'ministerios' }
  if (n.tipo === 'pedido_de_entrada') return { tela: 'pedidos_de_entrada' }
  if (n.tipo === 'pedido_decidido') return { tela: 'meus_pedidos' }
  return null
}

/** Os grupos da caixa, como no protótipo (D139): o dia em que a notificação chegou. */
export type DiaDaCaixa = 'hoje' | 'ontem' | 'semana' | 'antes'

export const ROTULO_DO_DIA: Readonly<Record<DiaDaCaixa, string>> = {
  hoje: paraTraduzir('Hoje'),
  ontem: paraTraduzir('Ontem'),
  semana: paraTraduzir('Esta semana'),
  antes: paraTraduzir('Antes'),
}

/** Meia-noite do dia, no fuso do aparelho. */
function inicioDoDia(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

/** Hoje, ontem, nos 7 dias de antes, ou antes disso (no fuso do aparelho). */
export function diaDaCaixa(iso: string, agora: Date = new Date()): DiaDaCaixa {
  const dias = Math.round((inicioDoDia(agora) - inicioDoDia(new Date(iso))) / 86_400_000)
  if (dias <= 0) return 'hoje'
  if (dias === 1) return 'ontem'
  if (dias < 7) return 'semana'
  return 'antes'
}

/** Em ordem, só os dias que têm notificação, cada um na ordem que a API mandou. */
export function agruparPorDia(
  itens: readonly NotificacaoDaCaixa[],
  agora: Date = new Date(),
): { dia: DiaDaCaixa; itens: NotificacaoDaCaixa[] }[] {
  const ordem: DiaDaCaixa[] = ['hoje', 'ontem', 'semana', 'antes']
  return ordem
    .map((dia) => ({ dia, itens: itens.filter((n) => diaDaCaixa(n.criadoEm, agora) === dia) }))
    .filter((g) => g.itens.length > 0)
}

/** "9:12" hoje e ontem, "qua" nesta semana, "2 dez" antes disso. */
export function horaNaCaixa(
  iso: string,
  agora: Date = new Date(),
  idioma: Idioma = idiomaAtivo(),
): string {
  const data = new Date(iso)
  const local = localDoIntl(idioma)
  const dia = diaDaCaixa(iso, agora)
  if (dia === 'hoje' || dia === 'ontem') {
    return data.toLocaleTimeString(local, { hour: '2-digit', minute: '2-digit' })
  }
  if (dia === 'semana') return data.toLocaleDateString(local, { weekday: 'short' }).replace('.', '')
  return data.toLocaleDateString(local, { day: 'numeric', month: 'short' }).replace('.', '')
}

/** O que a notificação é, escrito no alto dela (cor nunca é o único sinal). */
export type EspecieDaNotificacao = 'pedeResposta' | 'mudanca' | 'novidade'

export const ROTULO_DA_ESPECIE: Readonly<Record<EspecieDaNotificacao, string>> = {
  pedeResposta: paraTraduzir('Pede resposta'),
  mudanca: paraTraduzir('Mudança'),
  novidade: paraTraduzir('Novidade'),
}

/**
 * "Pede resposta": a convocação ainda sem resposta, ou, sem ler, o pedido de troca e o pedido de
 * entrada. "Mudança": encontro cancelado ou adiado. O resto é novidade.
 */
export function especieDaNotificacao(
  n: Pick<NotificacaoDaCaixa, 'tipo' | 'lida' | 'convocacao'>,
): EspecieDaNotificacao {
  if (n.convocacao?.estado === 'pendente') return 'pedeResposta'
  if (!n.lida && (n.tipo === 'substituicoes' || n.tipo === 'pedido_de_entrada')) {
    return 'pedeResposta'
  }
  if (n.tipo === 'alteracoes_importantes') return 'mudanca'
  return 'novidade'
}

/** "3 não lidas", "1 não lida". */
export function textoDeNaoLidas(n: number, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  return t('{{n}} não lida', { n, plural: '{{n}} não lidas' })
}

/**
 * Contador do sino. Atualiza ao abrir o app (montagem), ao voltar ao primeiro
 * plano (o `focusManager` do React Query, ligado ao AppState no celular e à
 * visibilidade da aba na web) e a cada 60 s enquanto o app está aberto.
 */
export function useNaoLidas(ligado = true) {
  const { estado } = useSessao()
  return useQuery({
    queryKey: CHAVES.notificacoesNaoLidas,
    queryFn: () => api.get<NaoLidasDoSino>(`${CAIXA}/nao-lidas`),
    select: (r) => r.naoLidas,
    enabled: ligado && estado === 'autenticado',
    staleTime: 30_000,
    refetchInterval: INTERVALO_DO_CONTADOR,
    refetchOnWindowFocus: true,
  })
}

/** Lista paginada (20 por página), da mais nova para a mais antiga. */
export function useCaixaDeNotificacoes() {
  return useInfiniteQuery({
    queryKey: CHAVES.paginasDaCaixa,
    queryFn: ({ pageParam }) =>
      api.get<PaginaDaCaixa>(
        pageParam ? `${CAIXA}?cursor=${encodeURIComponent(pageParam)}` : CAIXA,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.proximoCursor,
    staleTime: 15_000,
  })
}

type Paginas = InfiniteData<PaginaDaCaixa, string | null>

function marcarNasPaginas(
  paginas: Paginas | undefined,
  marcar: (n: NotificacaoDaCaixa) => boolean,
): Paginas | undefined {
  if (!paginas) return paginas
  const agora = new Date().toISOString()
  return {
    ...paginas,
    pages: paginas.pages.map((p) => ({
      ...p,
      notificacoes: p.notificacoes.map((n) =>
        !n.lida && marcar(n) ? { ...n, lida: true, lidaEm: agora } : n,
      ),
    })),
  }
}

/** Marca uma como lida: a lista e o contador mudam na hora; o servidor confirma depois. */
export function useMarcarComoLida() {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api.post<{ ok: true }>(`${CAIXA}/${id}/lida`),
    onMutate: (id) => {
      const paginas = consultas.getQueryData<Paginas>(CHAVES.paginasDaCaixa)
      const jaLida = paginas?.pages.some((p) => p.notificacoes.some((n) => n.id === id && n.lida))
      consultas.setQueryData<Paginas>(CHAVES.paginasDaCaixa, (atual) =>
        marcarNasPaginas(atual, (n) => n.id === id),
      )
      if (!jaLida) {
        const tipo = paginas?.pages.flatMap((p) => p.notificacoes).find((n) => n.id === id)?.tipo
        consultas.setQueryData<NaoLidasDoSino>(CHAVES.notificacoesNaoLidas, (atual) =>
          atual
            ? {
                ...atual,
                naoLidas: Math.max(0, atual.naoLidas - 1),
                ...(tipo === 'avisos' && atual.avisos !== undefined
                  ? { avisos: Math.max(0, atual.avisos - 1) }
                  : {}),
                ...(tipo === 'escalas' && atual.convocacoes !== undefined
                  ? { convocacoes: Math.max(0, atual.convocacoes - 1) }
                  : {}),
                ...(tipo === 'pedido_de_entrada' && atual.pedidosDeEntrada !== undefined
                  ? { pedidosDeEntrada: Math.max(0, atual.pedidosDeEntrada - 1) }
                  : {}),
              }
            : atual,
        )
      }
    },
    onSettled: () => consultas.invalidateQueries({ queryKey: CHAVES.notificacoesNaoLidas }),
  })
}

export function useMarcarTodasComoLidas() {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: () => api.post<{ marcadas: number }>(`${CAIXA}/lidas`),
    onSuccess: () => {
      consultas.setQueryData<Paginas>(CHAVES.paginasDaCaixa, (atual) =>
        marcarNasPaginas(atual, () => true),
      )
      consultas.setQueryData<NaoLidasDoSino>(CHAVES.notificacoesNaoLidas, {
        naoLidas: 0,
        avisos: 0,
        convocacoes: 0,
        pedidosDeEntrada: 0,
      })
    },
    onSettled: () => consultas.invalidateQueries({ queryKey: CHAVES.notificacoesNaoLidas }),
  })
}
