import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular'
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium'
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold'
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold'
import { FONTE, TIPO, type NomeDoPapel, type PapelTipografico } from '@uj/tokens'

/**
 * Uma família por peso: no Android, `fontWeight` sobre fonte carregada vira
 * negrito sintético. Por isso o peso já vem no nome da família. A reserva,
 * se o arquivo não carregar, é a fonte do sistema.
 */
export const FAMILIA = {
  texto: `${FONTE}_400Regular`,
  textoMedio: `${FONTE}_500Medium`,
  textoForte: `${FONTE}_600SemiBold`,
  titulo: `${FONTE}_700Bold`,
} as const

/** Arquivos carregados com `useFonts` antes de esconder a abertura. */
export const ARQUIVOS_DE_FONTE = {
  [FAMILIA.texto]: Figtree_400Regular,
  [FAMILIA.textoMedio]: Figtree_500Medium,
  [FAMILIA.textoForte]: Figtree_600SemiBold,
  [FAMILIA.titulo]: Figtree_700Bold,
}

export type VarianteDeTexto = NomeDoPapel

const FAMILIA_POR_PESO: Readonly<Record<PapelTipografico['peso'], string>> = {
  '400': FAMILIA.texto,
  '500': FAMILIA.textoMedio,
  '600': FAMILIA.textoForte,
  '700': FAMILIA.titulo,
}

/** O arquivo de fonte do peso pedido. */
export function familiaDoPeso(peso: PapelTipografico['peso']): string {
  return FAMILIA_POR_PESO[peso]
}

export const FAMILIA_DA_VARIANTE: Readonly<Record<VarianteDeTexto, string>> = Object.fromEntries(
  (Object.keys(TIPO) as VarianteDeTexto[]).map((v) => [v, familiaDoPeso(TIPO[v].peso)]),
) as Record<VarianteDeTexto, string>
