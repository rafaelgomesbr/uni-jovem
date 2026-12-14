import NetInfo from '@react-native-community/netinfo'
import { focusManager, onlineManager, QueryClient } from '@tanstack/react-query'
import { AppState, Platform } from 'react-native'

import { ErroDaApi } from '@/servicos/erros'

/** Chaves de cache. Tudo que é de comunidade leva o id dela na chave (isolamento). */
export const CHAVES = {
  eu: ['eu'] as const,
  aparelhos: ['eu', 'aparelhos'] as const,
  comunidade: (id: string) => ['c', id] as const,
  membros: (id: string) => ['c', id, 'membros'] as const,
  convites: (id: string) => ['c', id, 'convites'] as const,
  plataforma: ['plataforma', 'comunidades'] as const,
  inicio: (id: string) => ['c', id, 'inicio'] as const,
  /** Prefixo de todas as listas de eventos (para invalidar de uma vez). */
  eventos: (id: string) => ['c', id, 'eventos'] as const,
  eventosNoPeriodo: (id: string, de: string | null, ate: string | null) =>
    ['c', id, 'eventos', 'periodo', de, ate] as const,
  /** A Agenda filtrada por um ministério (`?ministerio=`, ADR 0010), sob o prefixo dos eventos. */
  eventosDoMinisterio: (id: string, de: string | null, ate: string | null, ministerio: string) =>
    ['c', id, 'eventos', 'periodo', de, ate, 'ministerio', ministerio] as const,
  evento: (id: string, eventoId: string) => ['c', id, 'evento', eventoId] as const,
  locais: (id: string) => ['c', id, 'locais'] as const,
  modelos: (id: string) => ['c', id, 'modelos'] as const,
  serie: (id: string, serieId: string) => ['c', id, 'serie', serieId] as const,
  minhasEscalas: (id: string) => ['c', id, 'minhas-escalas'] as const,
  /** Sob o prefixo dos eventos: qualquer mudança num encontro (convocar, publicar) recarrega. */
  aguardandoResposta: (id: string) => ['c', id, 'eventos', 'aguardando-resposta'] as const,
  /** Sob o prefixo dos eventos: convocar, responder, concluir tarefa ou registrar presença recarrega. */
  visaoGeral: (id: string, escopo: 'minha' | 'comunidade') =>
    ['c', id, 'eventos', 'visao-geral', escopo] as const,
  /** Sob o prefixo dos eventos: convocar, responder ou mexer no encontro recarrega. */
  repertorio: (id: string, eventoId: string) =>
    ['c', id, 'eventos', 'repertorio', eventoId] as const,
  meuRepertorio: (id: string) => ['c', id, 'eventos', 'meu-repertorio'] as const,
  /** F23, sob o prefixo dos eventos: marcar presença ou mexer num encontro recarrega. */
  frequencia: (id: string) => ['c', id, 'eventos', 'frequencia'] as const,
  frequenciaDaPessoa: (id: string, vinculoId: string) =>
    ['c', id, 'eventos', 'frequencia', vinculoId] as const,
  /** Prefixo dos resumos do mês (todos os meses de uma comunidade). */
  resumos: (id: string) => ['c', id, 'eventos', 'resumo'] as const,
  resumoDoMes: (id: string, mes: string) => ['c', id, 'eventos', 'resumo', mes] as const,
  /** O terceiro elemento é o que `invalidarAniversariantesDeTodas` procura em todas as comunidades. */
  aniversariantes: (id: string) => ['c', id, 'aniversariantes'] as const,
  substituicoes: (id: string) => ['c', id, 'substituicoes'] as const,
  disponibilidade: (id: string, de: string, ate: string) =>
    ['c', id, 'disponibilidade', de, ate] as const,
  /** "Todo domingo de manhã" (D141); o prefixo `disponibilidade` recarrega junto com os dias. */
  regrasDaSemana: (id: string) => ['c', id, 'disponibilidade', 'semanal'] as const,
  /** Prefixo do "Tenho interesse" (D85): salvar recarrega o próprio e a lista da liderança. */
  interesses: (id: string) => ['c', id, 'interesses'] as const,
  meusInteresses: (id: string) => ['c', id, 'interesses', 'meus'] as const,
  quemQuerAjudar: (id: string) => ['c', id, 'interesses', 'todos'] as const,
  /** Prefixo dos ministérios (ADR 0010): mexer num ministério recarrega a lista e o detalhe. */
  ministerios: (id: string) => ['c', id, 'ministerios'] as const,
  listaDeMinisterios: (id: string, arquivados: boolean) =>
    ['c', id, 'ministerios', 'lista', arquivados ? 'arquivados' : 'ativos'] as const,
  ministerio: (id: string, ministerioId: string) =>
    ['c', id, 'ministerios', 'detalhe', ministerioId] as const,
  aoVivo: (id: string, eventoId: string) => ['c', id, 'ao-vivo', eventoId] as const,
  inscricoes: (id: string, eventoId: string) => ['c', id, 'inscricoes', eventoId] as const,
  minhaInscricao: (id: string, eventoId: string) => ['c', id, 'minha-inscricao', eventoId] as const,
  /** As próprias inscrições (`GET /inscricoes/eu`), para o Início. */
  minhasInscricoes: (id: string) => ['c', id, 'minhas-inscricoes'] as const,
  checkin: (id: string, eventoId: string) => ['c', id, 'checkin', eventoId] as const,
  presencas: (id: string, eventoId: string) => ['c', id, 'presencas', eventoId] as const,
  /** Prefixo de tudo que é pedido de oração (nunca persistido; ver `oracao/consultas`). */
  oracao: (id: string) => ['c', id, 'oracao'] as const,
  sugestoes: (id: string) => ['c', id, 'sugestoes'] as const,
  conteudos: (id: string, tipo: string) => ['c', id, 'conteudos', tipo] as const,
  avisos: (id: string) => ['c', id, 'avisos'] as const,
  relatorio: (id: string, tipo: string, filtros: Record<string, string>) =>
    ['c', id, 'relatorio', tipo, filtros] as const,
  exportacoes: (id: string) => ['c', id, 'exportacoes'] as const,
  preferenciasDeNotificacao: (id: string) => ['c', id, 'notificacoes', 'preferencias'] as const,
  denuncias: (id: string, estado: string) => ['c', id, 'denuncias', estado] as const,
  /** Preferências da conta (versículo) e o aparelho registrado para push. */
  notificacoesDaConta: ['eu', 'notificacoes'] as const,
  /** Caixa de entrada do sino (todas as comunidades da conta) e o contador; prefixo ['eu', 'caixa']. */
  paginasDaCaixa: ['eu', 'caixa', 'paginas'] as const,
  notificacoesNaoLidas: ['eu', 'caixa', 'nao-lidas'] as const,
  /** ADR 0007: os próprios pedidos de entrada (da conta, fora de qualquer comunidade). */
  meusPedidos: ['eu', 'pedidos'] as const,
  /** ADR 0013: o pedido de acesso da conta para a igreja dela (prefixo ['eu']). */
  meuPedidoDeAcesso: ['eu', 'pedido-de-acesso'] as const,
  /** D77: as comunidades em carência que a administradora ainda pode desfazer (prefixo ['eu']). */
  comunidadesEmExclusao: ['eu', 'comunidades-em-exclusao'] as const,
  /** Busca de comunidades que escolheram aparecer; o item tocado vira a "encontrada". */
  buscaDeComunidades: (q: string, cidade: string) => ['comunidades', 'busca', q, cidade] as const,
  comunidadeEncontrada: (idPublico: string) => ['comunidades', 'encontrada', idPublico] as const,
  /** Pedidos pendentes da comunidade (admin e organizador). */
  pedidosDeEntrada: (id: string) => ['c', id, 'pedidos'] as const,
  /** Código da comunidade (admin): nunca persistido. */
  codigoDaComunidade: (id: string) => ['c', id, 'codigo'] as const,
  /** Lista paginada da Plataforma, por filtro; o prefixo é `plataforma`. */
  listaDaPlataforma: (verificacao: string, busca: string) =>
    ['plataforma', 'comunidades', verificacao, busca] as const,
  denunciasDeComunidade: ['plataforma', 'denuncias-de-comunidade'] as const,
  /** ADR 0013: a fila de pedidos de acesso (só o Criador). */
  pedidosDeAcessoDaPlataforma: ['plataforma', 'pedidos-de-acesso'] as const,
  /** ADR 0011: a situação da assinatura de cada igreja, no painel do Criador. */
  assinaturas: ['plataforma', 'assinaturas'] as const,
}

/** Novas tentativas de uma leitura que falhou por rede ou tempo (escritas não repetem). */
export const LEITURAS_NOVAS_TENTATIVAS = 1

export function criarClienteDeConsulta(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Erro da API é resposta definitiva (permissão, validação): repetir não ajuda.
        // Só a falta de rede/tempo esgotado tenta mais UMA vez (D58): duas repetições de 20 s
        // deixavam a tela carregando por um minuto antes do "Tentar de novo".
        retry: (falhas, erro) => !(erro instanceof ErroDaApi) && falhas < LEITURAS_NOVAS_TENTATIVAS,
      },
      mutations: {
        retry: false,
        // A1: o padrão (`online`) PAUSA a mutação sem rede e a envia sozinha quando
        // a rede volta: o botão gira para sempre e o aviso (com push) sai minutos
        // depois sem a pessoa saber. Com `always`, o pedido tenta na hora, falha
        // com `SemConexao` e a tela mostra "Sem conexão". O que precisa esperar a
        // rede tem fila própria e explícita (offline, D30), nunca esta pausa.
        networkMode: 'always',
      },
    },
  })
}

/**
 * Liga o React Query à rede (NetInfo) e ao primeiro plano (AppState) no
 * celular. Na web ele já usa os eventos do navegador.
 */
export function ligarGerentesDoReactQuery(): () => void {
  if (Platform.OS === 'web') return () => {}
  onlineManager.setEventListener((definirOnline) =>
    NetInfo.addEventListener((estado) => {
      definirOnline(estado.isConnected !== false)
    }),
  )
  const assinatura = AppState.addEventListener('change', (estado) => {
    focusManager.setFocused(estado === 'active')
  })
  return () => assinatura.remove()
}
