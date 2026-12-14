/** Na web, a folha abre numa janela nova e o navegador pergunta onde imprimir (ou salvar em PDF). */
export async function imprimirCartaz(html: string, _titulo: string): Promise<'aberto' | 'falhou'> {
  const janela = window.open('', '_blank')
  if (!janela) return 'falhou'
  janela.document.open()
  janela.document.write(html)
  janela.document.close()
  janela.focus()
  // Espera o SVG desenhar antes de abrir a impressão.
  janela.setTimeout(() => janela.print(), 300)
  return 'aberto'
}
