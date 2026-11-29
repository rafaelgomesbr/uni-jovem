import { NOME_DO_ACOMPANHAMENTO, type EstadoDoAcompanhamento } from '@uj/dominio'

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
  novo: { texto: 'Novo', tom: 'info', icone: 'avisoInfo' },
  vou_falar: { texto: 'Vou falar', tom: 'alerta', icone: 'relogio' },
  conversamos: { texto: 'Já conversamos', tom: 'sucesso', icone: 'check' },
}

/** Ordem das seções: os novos primeiro, quem já conversou por último. */
export const ORDEM_DO_ACOMPANHAMENTO: readonly EstadoDoAcompanhamento[] = [
  'novo',
  'vou_falar',
  'conversamos',
]

/** O título de cada seção da lista, com a contagem: "Novos (3)". */
export function tituloDaSecao(estado: EstadoDoAcompanhamento, n: number): string {
  const nome = {
    novo: n === 1 ? 'Novo' : 'Novos',
    vou_falar: 'Alguém vai falar',
    conversamos: 'Já conversamos',
  }[estado]
  return `${nome} (${n})`
}

export function primeiroNome(nome: string): string {
  return nome.trim().split(/\s+/)[0] ?? nome
}

/**
 * Em palavras, quem está cuidando: "Novo: ninguém falou ainda", "Você vai falar com Ana",
 * "Olga vai falar com Ana", "Olga já conversou com Ana".
 */
export function textoDoAcompanhamento(p: PessoaAcompanhada): string {
  const { estado, porNome, porMim } = p.acompanhamento
  const ela = primeiroNome(p.nome)
  if (estado === 'novo') return 'Novo: ninguém da liderança falou ainda'
  const quem = porMim ? 'Você' : porNome ? primeiroNome(porNome) : 'Alguém da liderança'
  if (estado === 'vou_falar') return `${quem} vai falar com ${ela}`
  return `${quem} já conversou com ${ela}`
}

/** "3 novos, 1 alguém vai falar, 2 já conversamos", só o que tem gente. */
export function contagemPorEstado(pessoas: readonly PessoaAcompanhada[]) {
  const n = (e: EstadoDoAcompanhamento) =>
    pessoas.filter((p) => p.acompanhamento.estado === e).length
  return { novo: n('novo'), vou_falar: n('vou_falar'), conversamos: n('conversamos') }
}

export function resumoDaContagem(pessoas: readonly PessoaAcompanhada[]): string {
  const c = contagemPorEstado(pessoas)
  return [
    c.novo > 0 ? `${c.novo} ${c.novo === 1 ? 'novo' : 'novos'}` : null,
    c.vou_falar > 0 ? `${c.vou_falar} com alguém para falar` : null,
    c.conversamos > 0
      ? `${c.conversamos} já ${c.conversamos === 1 ? 'atendido' : 'atendidos'}`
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
): { estado: EstadoDoAcompanhamento; titulo: string; icone: NomeDoIcone }[] {
  const passos: Record<EstadoDoAcompanhamento, { titulo: string; icone: NomeDoIcone }> = {
    vou_falar: { titulo: NOME_DO_ACOMPANHAMENTO.vou_falar, icone: 'relogio' },
    conversamos: { titulo: NOME_DO_ACOMPANHAMENTO.conversamos, icone: 'check' },
    novo: { titulo: 'Voltar para Novo', icone: 'repetir' },
  }
  return ORDEM_DO_ACOMPANHAMENTO.filter((e) => e !== estado)
    .sort((a, b) => (a === 'novo' ? 1 : b === 'novo' ? -1 : 0))
    .map((e) => ({ estado: e, ...passos[e] }))
}

/** O texto da contagem regressiva ao mudar o estado (o aviso só sai no fim, D74). */
export function textoDaMudanca(nome: string, estado: EstadoDoAcompanhamento): string {
  const ela = primeiroNome(nome)
  if (estado === 'vou_falar')
    return `Marcando que você vai falar com ${ela}. ${ela} recebe um aviso.`
  if (estado === 'conversamos') return `Marcando que vocês já conversaram com ${ela}.`
  return `Voltando ${ela} para Novo.`
}

/** "Tirando 2 pessoas da lista." */
export function textoDaLimpeza(n: number): string {
  return `Tirando ${n === 1 ? '1 pessoa' : `${n} pessoas`} da lista. Elas continuam com as áreas marcadas.`
}

/** Link do WhatsApp com só os dígitos, como na ficha da pessoa. */
export function linkDoWhatsAppDaPessoa(whatsapp: string): string {
  return `https://wa.me/${whatsapp.replace(/\D/g, '')}`
}
