import type { Traduzir } from '@/i18n'

/** "Bom dia", "Boa tarde" ou "Boa noite", pelo relógio do aparelho. */
export function saudacao(t: Traduzir, agora = new Date()): string {
  const hora = agora.getHours()
  if (hora < 12) return t('Bom dia')
  if (hora < 18) return t('Boa tarde')
  return t('Boa noite')
}
