import type { Idioma } from '@uj/dominio'

import { idiomaAtivo } from '@/i18n'

/**
 * "340 KB", "1,2 MB": o tamanho de um arquivo em texto curto. A vírgula decimal é do português e
 * do espanhol; o inglês usa ponto ("1.2 MB", D102).
 */
export function formatarTamanho(bytes: number, idioma: Idioma = idiomaAtivo()): string {
  if (bytes < 1024) return `${bytes} bytes`
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  const mb = bytes / (1024 * 1024)
  const decimal = idioma === 'en' ? '.' : ','
  const texto = mb >= 10 ? String(Math.round(mb)) : mb.toFixed(1).replace('.', decimal)
  return `${texto.endsWith(`${decimal}0`) ? texto.slice(0, -2) : texto} MB`
}

/** "cifra.pdf · 1,2 MB": o que a tela mostra de um PDF anexado. */
export function descricaoDoPdf(
  pdf: { nome: string; tamanho: number },
  idioma: Idioma = idiomaAtivo(),
): string {
  return `${pdf.nome} · ${formatarTamanho(pdf.tamanho, idioma)}`
}
