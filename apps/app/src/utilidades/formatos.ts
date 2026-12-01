import type { Idioma } from '@uj/dominio'

import { localDoIntl } from '@/i18n/formatos'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'

/**
 * Datas sempre absolutas (ex.: 14/11/2026), no fuso do aparelho. Dia, mês e ano nos três
 * idiomas (D102): o inglês usa a ordem britânica, a mesma das outras datas do app.
 */
export function formatarData(
  iso: string | null | undefined,
  idioma: Idioma = idiomaAtivo(),
): string {
  if (!iso) return ''
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return ''
  return data.toLocaleDateString(localDoIntl(idioma), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

const LIGACAO_DA_HORA: Readonly<Record<Idioma, string>> = { 'pt-BR': 'às', en: 'at', es: 'a las' }

/** 14/11/2026 às 16:00 · 14/11/2026 at 16:00 · 14/11/2026 a las 16:00 */
export function formatarDataEHora(
  iso: string | null | undefined,
  idioma: Idioma = idiomaAtivo(),
): string {
  if (!iso) return ''
  const data = new Date(iso)
  if (Number.isNaN(data.getTime())) return ''
  // Os três locais do Intl (pt-BR, en-GB, es) já contam as horas de 0 a 23.
  const hora = data.toLocaleTimeString(localDoIntl(idioma), { hour: '2-digit', minute: '2-digit' })
  return `${formatarData(iso, idioma)} ${LIGACAO_DA_HORA[idioma]} ${hora}`
}

export function primeiroNome(nome: string | null | undefined): string {
  return nome?.trim().split(/\s+/)[0] ?? ''
}

const WHATSAPP = /^\+[1-9][0-9]{7,14}$/

/**
 * Normaliza o WhatsApp para o formato da API (`+5511912345678`). Sem DDI,
 * assume Brasil quando há 10 ou 11 dígitos. Devolve `null` se não der para entender.
 */
export function normalizarWhatsApp(entrada: string): string | null {
  const limpo = entrada.trim()
  if (!limpo) return null
  const digitos = limpo.replace(/\D/g, '')
  const candidato = limpo.startsWith('+')
    ? `+${digitos}`
    : digitos.length === 10 || digitos.length === 11
      ? `+55${digitos}`
      : `+${digitos}`
  return WHATSAPP.test(candidato) ? candidato : null
}

/** Agrupa o segredo do autenticador de 4 em 4 para facilitar a digitação. */
export function agruparDe4(texto: string): string {
  return texto
    .replace(/\s+/g, '')
    .replace(/(.{4})/g, '$1 ')
    .trim()
}
