import { NOME_DO_APP, type Idioma } from '@uj/dominio'
import { criarTradutor } from '../idiomas/traducao.ts'
import type { Celula } from './csv.ts'

/**
 * Texto dos arquivos que a API gera para a pessoa baixar (D102): o CSV das exportações (cabeçalho
 * e os valores que a API escreve, como "sem resposta" ou "lista de espera") e o "leia-me" da
 * cópia dos meus dados. Saem no idioma do pedido (`Accept-Language`) de quem gera o arquivo.
 *
 * Não se traduz o que a pessoa escreveu (títulos, categorias, funções, nomes) nem as chaves do
 * JSON da cópia dos dados. As datas seguem dia, mês e ano nos três idiomas, como no app.
 */

const EN = {
  // ------------------------------------------------------------ cabeçalho do CSV
  Evento: 'Event',
  'Data do evento': 'Event date',
  Categoria: 'Category',
  Nome: 'Name',
  Tipo: 'Type',
  Registro: 'Check-in',
  'Registrada em': 'Recorded at',
  Telefone: 'Phone',
  'E-mail': 'Email',
  WhatsApp: 'WhatsApp',
  Origem: 'Source',
  Situação: 'Status',
  Presente: 'Present',
  'Inscrita em': 'Signed up at',
  Etapa: 'Step',
  Função: 'Role',
  Pessoa: 'Person',
  'No lugar de': 'Replacing',
  Papel: 'Role',
  'Equipe de oração': 'Prayer team',
  Desde: 'Since',

  // ------------------------------------------------------------ valores escritos pela API
  sim: 'yes',
  não: 'no',
  inscrição: 'sign-up',
  membro: 'member',
  'sem inscrição': 'no sign-up',
  QR: 'QR',
  manual: 'manual',
  'sem internet': 'offline',
  'página pública': 'public page',
  confirmada: 'confirmed',
  recusada: 'declined',
  'sem resposta': 'no answer',
  'substituição pedida': 'replacement requested',
  'lista de espera': 'waiting list',
  cancelada: 'canceled',
  'Evento inteiro': 'Whole event',
  'Pessoa inativa': 'Inactive person',
  Administrador: 'Administrator',
  Organizador: 'Organizer',
  Membro: 'Member',
  ativo: 'active',
  desativado: 'paused',
  removido: 'removed',

  // ------------------------------------------------------------ leia-me da cópia dos meus dados
  'Cópia dos seus dados no {{app}}, gerada a seu pedido.':
    'Copy of your data in {{app}}, made at your request.',
  'conta: seus dados de cadastro, o avatar e o aniversário (dia e mês, se você informou; sem senha nem segredo do autenticador).':
    'conta: your sign-up details, avatar and birthday (day and month, if you gave them; no password or authenticator secret).',
  'conta.foto: sua foto de perfil, se houver; a imagem (WebP) está em conteudoBase64.':
    'conta.foto: your profile photo, if any; the image (WebP) is in conteudoBase64.',
  'contasConectadas: contas do Google ou da Apple ligadas à sua, com o e-mail que elas informaram.':
    'contasConectadas: Google or Apple accounts linked to yours, with the email they gave.',
  'consentimentos: o que você aceitou, com a versão do texto e a data.':
    'consentimentos: what you agreed to, with the text version and the date.',
  'comunidades: seus vínculos, inclusive os encerrados que ainda estão ligados a você.':
    'comunidades: the communities you are in, including past ones still linked to you.',
  'escalas, substituicoes, disponibilidades, inscricoes, presencas: sua participação.':
    'escalas, substituicoes, disponibilidades, inscricoes, presencas: how you took part.',
  'pedidosDeOracao: seus pedidos, com o texto decifrado. De quem orou, só a contagem.':
    'pedidosDeOracao: your requests, with the text decrypted. For people who prayed, only the count.',
  'sugestoes, avisos, notasInternas, denuncias: o que você escreveu.':
    'sugestoes, avisos, notasInternas, denuncias: what you wrote.',
  'bloqueios: em que comunidade e quando você bloqueou alguém (sem dados da outra pessoa).':
    'bloqueios: in which community and when you blocked someone (no details about the other person).',
  'sessoes, aparelhosDeNotificacao, auditoria: aparelhos conectados e registro das suas ações.':
    'sessoes, aparelhosDeNotificacao, auditoria: connected devices and a record of your actions.',
  'Guarde este arquivo com cuidado: ele contém seus pedidos de oração sem cifragem.':
    'Keep this file safe: it has your prayer requests without encryption.',
} as const satisfies Record<string, string>

export type TextoDoArquivo = keyof typeof EN

const ES: Readonly<Record<TextoDoArquivo, string>> = {
  Evento: 'Evento',
  'Data do evento': 'Fecha del evento',
  Categoria: 'Categoría',
  Nome: 'Nombre',
  Tipo: 'Tipo',
  Registro: 'Registro',
  'Registrada em': 'Registrada el',
  Telefone: 'Teléfono',
  'E-mail': 'Correo',
  WhatsApp: 'WhatsApp',
  Origem: 'Origen',
  Situação: 'Situación',
  Presente: 'Presente',
  'Inscrita em': 'Inscrita el',
  Etapa: 'Etapa',
  Função: 'Función',
  Pessoa: 'Persona',
  'No lugar de': 'En lugar de',
  Papel: 'Rol',
  'Equipe de oração': 'Equipo de oración',
  Desde: 'Desde',

  sim: 'sí',
  não: 'no',
  inscrição: 'inscripción',
  membro: 'miembro',
  'sem inscrição': 'sin inscripción',
  QR: 'QR',
  manual: 'manual',
  'sem internet': 'sin internet',
  'página pública': 'página pública',
  confirmada: 'confirmada',
  recusada: 'rechazada',
  'sem resposta': 'sin respuesta',
  'substituição pedida': 'reemplazo pedido',
  'lista de espera': 'lista de espera',
  cancelada: 'cancelada',
  'Evento inteiro': 'Evento completo',
  'Pessoa inativa': 'Persona inactiva',
  Administrador: 'Administrador',
  Organizador: 'Organizador',
  Membro: 'Miembro',
  ativo: 'activo',
  desativado: 'pausado',
  removido: 'eliminado',

  'Cópia dos seus dados no {{app}}, gerada a seu pedido.':
    'Copia de tus datos en {{app}}, hecha a tu pedido.',
  'conta: seus dados de cadastro, o avatar e o aniversário (dia e mês, se você informou; sem senha nem segredo do autenticador).':
    'conta: tus datos de registro, el avatar y el cumpleaños (día y mes, si los diste; sin contraseña ni secreto del autenticador).',
  'conta.foto: sua foto de perfil, se houver; a imagem (WebP) está em conteudoBase64.':
    'conta.foto: tu foto de perfil, si hay; la imagen (WebP) está en conteudoBase64.',
  'contasConectadas: contas do Google ou da Apple ligadas à sua, com o e-mail que elas informaram.':
    'contasConectadas: cuentas de Google o de Apple vinculadas a la tuya, con el correo que informaron.',
  'consentimentos: o que você aceitou, com a versão do texto e a data.':
    'consentimentos: lo que aceptaste, con la versión del texto y la fecha.',
  'comunidades: seus vínculos, inclusive os encerrados que ainda estão ligados a você.':
    'comunidades: las comunidades en las que estás, incluso las anteriores que siguen vinculadas a ti.',
  'escalas, substituicoes, disponibilidades, inscricoes, presencas: sua participação.':
    'escalas, substituicoes, disponibilidades, inscricoes, presencas: tu participación.',
  'pedidosDeOracao: seus pedidos, com o texto decifrado. De quem orou, só a contagem.':
    'pedidosDeOracao: tus pedidos, con el texto descifrado. De quien oró, solo la cantidad.',
  'sugestoes, avisos, notasInternas, denuncias: o que você escreveu.':
    'sugestoes, avisos, notasInternas, denuncias: lo que escribiste.',
  'bloqueios: em que comunidade e quando você bloqueou alguém (sem dados da outra pessoa).':
    'bloqueios: en qué comunidad y cuándo bloqueaste a alguien (sin datos de la otra persona).',
  'sessoes, aparelhosDeNotificacao, auditoria: aparelhos conectados e registro das suas ações.':
    'sessoes, aparelhosDeNotificacao, auditoria: dispositivos conectados y registro de tus acciones.',
  'Guarde este arquivo com cuidado: ele contém seus pedidos de oração sem cifragem.':
    'Guarda este archivo con cuidado: tiene tus pedidos de oración sin cifrado.',
}

export const textoDoArquivo = criarTradutor<TextoDoArquivo>('arquivos exportados', {
  en: EN,
  es: ES,
})

/** Um valor que a API escreve no CSV, no idioma do pedido; o que não é dela volta igual. */
export function valorDoArquivo(idioma: Idioma, valor: Celula): Celula {
  if (typeof valor === 'boolean') return textoDoArquivo(idioma, valor ? 'sim' : 'não')
  return valor
}

/** O "leia-me" da cópia dos meus dados, no idioma do pedido. */
export function leiaMeDosMeusDados(idioma: Idioma): string[] {
  const t = (texto: TextoDoArquivo) => textoDoArquivo(idioma, texto, { app: NOME_DO_APP })
  return [
    t('Cópia dos seus dados no {{app}}, gerada a seu pedido.'),
    t(
      'conta: seus dados de cadastro, o avatar e o aniversário (dia e mês, se você informou; sem senha nem segredo do autenticador).',
    ),
    t('conta.foto: sua foto de perfil, se houver; a imagem (WebP) está em conteudoBase64.'),
    t(
      'contasConectadas: contas do Google ou da Apple ligadas à sua, com o e-mail que elas informaram.',
    ),
    t('consentimentos: o que você aceitou, com a versão do texto e a data.'),
    t('comunidades: seus vínculos, inclusive os encerrados que ainda estão ligados a você.'),
    t('escalas, substituicoes, disponibilidades, inscricoes, presencas: sua participação.'),
    t('pedidosDeOracao: seus pedidos, com o texto decifrado. De quem orou, só a contagem.'),
    t('sugestoes, avisos, notasInternas, denuncias: o que você escreveu.'),
    t('bloqueios: em que comunidade e quando você bloqueou alguém (sem dados da outra pessoa).'),
    t(
      'sessoes, aparelhosDeNotificacao, auditoria: aparelhos conectados e registro das suas ações.',
    ),
    t('Guarde este arquivo com cuidado: ele contém seus pedidos de oração sem cifragem.'),
  ]
}
