import { ehIdioma } from '@uj/dominio'
import type { ReactNode } from 'react'

import { useSessao } from '@/estado/sessao'
import { ProvedorDeIdioma } from '@/i18n'

/**
 * O idioma da conta conectada (D102) para o `ProvedorDeIdioma`: com sessão, vale o da conta
 * (`null` segue o celular); sem sessão, `undefined`, e vale a escolha deste aparelho.
 */
export function IdiomaDaSessao({ children }: { children: ReactNode }) {
  const { conta } = useSessao()
  const idiomaDaConta = conta ? (ehIdioma(conta.idioma) ? conta.idioma : null) : undefined
  return <ProvedorDeIdioma idiomaDaConta={idiomaDaConta}>{children}</ProvedorDeIdioma>
}
