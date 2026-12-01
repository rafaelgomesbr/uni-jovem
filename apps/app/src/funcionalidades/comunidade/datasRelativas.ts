import type { Idioma } from '@uj/dominio'

import { idiomaAtivo, traduzirAgora } from '@/i18n/idiomaAtivo'
import type { Traduzir } from '@/i18n/traduzir'
import { formatarData } from '@/utilidades/formatos'

const DIA_MS = 86_400_000

/**
 * "hoje", "ontem", "há 2 dias", "há 3 semanas" e, passado um mês e meio, a data
 * escrita. Conta dias corridos (24 h), não de calendário: basta para "há 2 dias" num mural.
 * O tempo de referência entra como argumento para o teste não depender do relógio. Na tela, passe
 * o `t` e o `idioma` do `useIdioma()` (D102).
 */
export function dataRelativa(
  iso: string,
  agora: Date = new Date(),
  t: Traduzir = traduzirAgora,
  idioma: Idioma = idiomaAtivo(),
): string {
  const quando = new Date(iso)
  if (Number.isNaN(quando.getTime())) return ''
  const dias = Math.floor((agora.getTime() - quando.getTime()) / DIA_MS)
  if (dias <= 0) return t('hoje')
  if (dias === 1) return t('ontem')
  if (dias < 14) return t('há {{n}} dias', { n: dias })
  if (dias < 45) return t('há {{n}} semanas', { n: Math.floor(dias / 7) })
  return formatarData(iso, idioma)
}
