/**
 * Números e datas pelo `Intl`, no idioma do app (D102). Datas de encontro usam os helpers de
 * `utilidades/datas.ts` (no fuso da comunidade, sem depender do Intl do aparelho); aqui fica o que
 * o sistema formata bem: números e a data e a hora do próprio aparelho.
 */
import type { Idioma } from '@uj/dominio'

import { idiomaAtivo } from './idiomaAtivo'

/**
 * A etiqueta do `Intl` para cada idioma. Inglês segue a ordem dia, mês e ano (a britânica): a
 * mesma que o app mostra e aceita ao digitar uma data (15/11/2026) em qualquer idioma.
 */
const LOCAL_DO_INTL: Readonly<Record<Idioma, string>> = {
  'pt-BR': 'pt-BR',
  en: 'en-GB',
  es: 'es',
}

export function localDoIntl(idioma: Idioma = idiomaAtivo()): string {
  return LOCAL_DO_INTL[idioma]
}

/** 1.234,5 em português e espanhol; 1,234.5 em inglês. */
export function formatarNumero(
  valor: number,
  idioma: Idioma = idiomaAtivo(),
  opcoes?: Intl.NumberFormatOptions,
): string {
  return valor.toLocaleString(localDoIntl(idioma), opcoes)
}
