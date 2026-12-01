import { NOME_DO_ACOMPANHAMENTO, type EstadoDoAcompanhamento, type Idioma } from '@uj/dominio'

import { paraTraduzir } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import type { NomeDoIcone } from '@/ui/Icone'
import type { TomDoChip } from '@/ui/Chip'

/**
 * Acompanhamento de quem quer ajudar (D86): as regras da tela da liderança, sem React, para
 * testar à parte. Cada estado tem texto e ícone (a cor nunca é o único sinal).
 */

export interface AcompanhamentoDaPessoa {
  estado: EstadoDoAcompanhamento
  /** Quem da liderança assumiu; nulo em "Novo" ou se a pessoa saiu da liderança. */
  porNome: string | null
  porMim: boolean
  em: string | null
}

export interface PessoaAcompanhada {
  vinculoId: string
  nome: string
  acompanhamento: AcompanhamentoDaPessoa
}

/** O selo de cada estado: texto curto, tom e ícone. */
export const SELO_DO_ACOMPANHAMENTO: Readonly<
  Record<EstadoDoAcompanhamento, { texto: string; tom: TomDoChip; icone: NomeDoIcone }>
> = {
  novo: { texto: paraTraduzir('Novo'), tom: 'info', icone: 'avisoInfo' },
  vou_falar: { texto: paraTraduzir('Vou falar'), tom: 'alerta', icone: 'relogio' },
  conversamos: { texto: paraTraduzir('Já conversamos'), tom: 'sucesso', icone: 'check' },
}

/** Ordem das seções: os novos primeiro, quem já conversou por último. */
export const ORDEM_DO_ACOMPANHAMENTO: readonly EstadoDoAcompanhamento[] = [
  'novo',
  'vou_falar',
  'conversamos',
]

/** O título de cada seção da lista, com a contagem: "Novos (3)". */
export function tituloDaSecao(
  estado: EstadoDoAcompanhamento,
  n: number,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  if (estado === 'novo') return t('Novo ({{n}})', { n, plural: 'Novos ({{n}})' })
  if (estado === 'vou_falar') return t('Alguém vai falar ({{n}})', { n })
  return t('Já conversamos ({{n}})', { n })
}

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? nome
}

/**
 * Em palavras, quem está cuidando: "Novo: ninguém falou ainda", "Você vai falar com Ana",
 * "Olga vai falar com Ana", "Olga já conversou com Ana".
 */
export function textoDoAcompanhamento(
  p: PessoaAcompanhada,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  const { estado, porNome, porMim } = p.acompanhamento
  const ela = primeiroNome(p.nome)
  if (estado === 'novo') return t('Novo: ninguém da liderança falou ainda')
  if (porMim) {
    return estado === 'vou_falar'
      ? t('Você vai falar com {{pessoa}}', { pessoa: ela })
      : t('Você já conversou com {{pessoa}}', { pessoa: ela })
  }
  const quem = porNome ? primeiroNome(porNome) : t('Alguém da liderança')
  if (estado === 'vou_falar') return t('{{quem}} vai falar com {{pessoa}}', { quem, pessoa: ela })
  return t('{{quem}} já conversou com {{pessoa}}', { quem, pessoa: ela })
}

/** "3 novos, 1 alguém vai falar, 2 já conversamos", só o que tem gente. */
export function contagemPorEstado(pessoas: readonly PessoaAcompanhada[]) {
  const n = (e: EstadoDoAcompanhamento) =>
    pessoas.filter((p) => p.acompanhamento.estado === e).length
  return { novo: n('novo'), vou_falar: n('vou_falar'), conversamos: n('conversamos') }
}

export function resumoDaContagem(
  pessoas: readonly PessoaAcompanhada[],
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  const c = contagemPorEstado(pessoas)
  return [
    c.novo > 0 ? t('{{n}} novo', { n: c.novo, plural: '{{n}} novos' }) : null,
    c.vou_falar > 0 ? t('{{n}} com alguém para falar', { n: c.vou_falar }) : null,
    c.conversamos > 0
      ? t('{{n}} já atendido', { n: c.conversamos, plural: '{{n}} já atendidos' })
      : null,
  ]
    .filter(Boolean)
    .join(', ')
}

/** Separa por estado, na ordem das seções; cada seção em ordem alfabética. */
export function separarPorEstado<P extends PessoaAcompanhada>(pessoas: readonly P[]) {
  return ORDEM_DO_ACOMPANHAMENTO.map((estado) => ({
    estado,
    pessoas: pessoas
      .filter((p) => p.acompanhamento.estado === estado)
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
  })).filter((s) => s.pessoas.length > 0)
}

/** O botão de cada mudança possível, a partir do estado atual. */
export function proximosPassos(
  estado: EstadoDoAcompanhamento,
  idioma: Idioma = idiomaAtivo(),
): { estado: EstadoDoAcompanhamento; titulo: string; icone: NomeDoIcone }[] {
  const t = tradutorPara(idioma)
  const passos: Record<EstadoDoAcompanhamento, { titulo: string; icone: NomeDoIcone }> = {
    vou_falar: { titulo: t(NOME_DO_ACOMPANHAMENTO.vou_falar), icone: 'relogio' },
    conversamos: { titulo: t(NOME_DO_ACOMPANHAMENTO.conversamos), icone: 'check' },
    novo: { titulo: t('Voltar para Novo'), icone: 'repetir' },
  }
  return ORDEM_DO_ACOMPANHAMENTO.filter((e) => e !== estado)
    .sort((a, b) => (a === 'novo' ? 1 : b === 'novo' ? -1 : 0))
    .map((e) => ({ estado: e, ...passos[e] }))
}

/** O texto da contagem regressiva ao mudar o estado (o aviso só sai no fim, D74). */
export function textoDaMudanca(
  nome: string,
  estado: EstadoDoAcompanhamento,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  const ela = primeiroNome(nome)
  if (estado === 'vou_falar') {
    return t('Marcando que você vai falar com {{pessoa}}. {{pessoa}} recebe um aviso.', {
      pessoa: ela,
    })
  }
  if (estado === 'conversamos') {
    return t('Marcando que vocês já conversaram com {{pessoa}}.', { pessoa: ela })
  }
  return t('Voltando {{pessoa}} para Novo.', { pessoa: ela })
}

/** "Tirando 2 pessoas da lista." */
export function textoDaLimpeza(n: number, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  return t('Tirando {{n}} pessoa da lista. Elas continuam com as áreas marcadas.', {
    n,
    plural: 'Tirando {{n}} pessoas da lista. Elas continuam com as áreas marcadas.',
  })
}

/** Link do WhatsApp com só os dígitos, como na ficha da pessoa. */
export function linkDoWhatsAppDaPessoa(whatsapp: string): string {
  return `https://wa.me/${whatsapp.replace(/\D/g, '')}`
}
