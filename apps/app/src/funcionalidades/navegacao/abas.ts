import { paraTraduzir } from '@/i18n/traduzir'
import type { NomeDoTraco } from '@/ui/IconeDeTraco'

export interface DefinicaoDaAba {
  /** Nome da rota dentro de `(autenticado)/(abas)`. */
  rota: 'index' | 'agenda' | 'comunidade' | 'perfil'
  href: '/' | '/agenda' | '/comunidade' | '/perfil'
  /** Em português (a chave): quem mostra traduz com `t(aba.rotulo)` (D102). */
  rotulo: string
  icone: NomeDoTraco
}

/**
 * As quatro abas, iguais em iOS, Android e web (D68, direção A): Início (o
 * cartão do momento, que vira o sol), Agenda (os encontros, com "Só o que é
 * meu"), Comunidade (avisos, oração e pessoas) e Perfil (a conta). A antiga aba
 * Escalas deixou de existir: `/escalas` e `/programacoes` redirecionam para a
 * Agenda (ver `Redirecionamentos`). Na web larga, a barra lateral repete os
 * atalhos da comunidade. Nenhuma aba ganha bolinha ou número: o sino é o único
 * lugar de "tem novidade".
 */
export const ABAS: readonly DefinicaoDaAba[] = [
  { rota: 'index', href: '/', rotulo: paraTraduzir('Início'), icone: 'sol' },
  { rota: 'agenda', href: '/agenda', rotulo: paraTraduzir('Agenda'), icone: 'agenda' },
  {
    rota: 'comunidade',
    href: '/comunidade',
    rotulo: paraTraduzir('Comunidade'),
    icone: 'pessoas',
  },
  { rota: 'perfil', href: '/perfil', rotulo: paraTraduzir('Perfil'), icone: 'perfil' },
]
