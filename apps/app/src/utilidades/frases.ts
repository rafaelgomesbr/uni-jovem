/** Termina em ponto final, de exclamação, de interrogação ou reticências (com ou sem aspas depois). */
const FIM_DE_FRASE = /[.!?…]["”')]*$/

/**
 * Junta frases para o leitor de tela e o anúncio: "Título. Texto". O ponto entre elas só entra
 * quando a anterior ainda não termina em pontuação: um título que já é frase ("Não deu para
 * carregar o encontro.") não vira "encontro.. Confira" (teste da web nos três idiomas, 01/12/2026).
 * Partes vazias, nulas ou falsas ficam de fora.
 */
export function juntarFrases(partes: readonly (string | null | undefined | false)[]): string {
  let texto = ''
  for (const parte of partes) {
    const limpa = parte ? parte.trim() : ''
    if (!limpa) continue
    texto = texto ? `${texto}${FIM_DE_FRASE.test(texto) ? '' : '.'} ${limpa}` : limpa
  }
  return texto
}
