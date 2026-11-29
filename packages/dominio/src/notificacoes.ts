/**
 * Tipos de notificação (plano, seção 8). A preferência é por tipo E por
 * comunidade; sem preferência gravada, o tipo está ligado. Os mesmos nomes
 * existem no banco (0011_notificacoes.sql).
 */
export const TIPOS_DE_NOTIFICACAO = [
  'eventos',
  'escalas',
  'inscricoes',
  'tarefas',
  'substituicoes',
  'alteracoes_importantes',
  'avisos',
  // D86: quem quer ajudar (para a liderança) e "a liderança vai falar com você" (para a pessoa).
  'interesses',
  // ADR 0010: "Você agora faz parte do ministério X" e "Você agora é líder do ministério X".
  'ministerios',
] as const
export type TipoDeNotificacao = (typeof TIPOS_DE_NOTIFICACAO)[number]

export const NOME_DO_TIPO_DE_NOTIFICACAO: Readonly<Record<TipoDeNotificacao, string>> = {
  eventos: 'Eventos',
  escalas: 'Escalas',
  inscricoes: 'Inscrições',
  tarefas: 'Tarefas',
  substituicoes: 'Substituições',
  alteracoes_importantes: 'Cancelamentos e adiamentos',
  avisos: 'Avisos',
  interesses: 'Quem quer ajudar',
  ministerios: 'Ministérios',
}

/** Versículo do dia: preferência da conta, ligada por padrão às 07:00. */
export const VERSICULO_PADRAO = { ativo: true, hora: '07:00' } as const
