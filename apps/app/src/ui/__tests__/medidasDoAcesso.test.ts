/**
 * Medidas da entrada no Amanhecer (D63, D119): quanto céu fica entre a saudação e o cartão de
 * vidro. O céu cede antes de qualquer ação: aparelho baixo, fonte grande ou teclado aberto sobem o
 * cartão, e o botão "Entrar" continua à vista.
 */
import { ESPACO } from '@uj/tokens'

import { calcularMedidasDoAcesso, CEU_CHEIO } from '../medidasDoAcesso'

describe('entrada: o céu entre a saudação e o cartão', () => {
  test('aparelho alto (iPhone 15, 852 com 59 de área segura): o céu cheio do protótipo', () => {
    const m = calcularMedidasDoAcesso({ altura: 852, topo: 59, fonte: 1, tecladoAberto: false })
    expect(m).toEqual({ folgaDoSol: CEU_CHEIO, saudacaoEmUmaLinha: false, tituloVisivel: true })
  })

  test('aparelho médio (iPhone SE, 667): o céu encolhe, sem sumir', () => {
    const m = calcularMedidasDoAcesso({ altura: 667, topo: 20, fonte: 1, tecladoAberto: false })
    expect(m.folgaDoSol).toBeLessThan(CEU_CHEIO)
    expect(m.folgaDoSol).toBeGreaterThan(ESPACO.e24)
  })

  test('aparelho baixo ou fonte grande: o céu fica no mínimo e nada some', () => {
    for (const entrada of [
      { altura: 600, topo: 20, fonte: 1 },
      { altura: 852, topo: 59, fonte: 1.35 },
    ]) {
      const m = calcularMedidasDoAcesso({ ...entrada, tecladoAberto: false })
      expect(m).toEqual({ folgaDoSol: ESPACO.e24, saudacaoEmUmaLinha: false, tituloVisivel: true })
    }
  })

  test('teclado aberto: a saudação vai para uma linha; em aparelho baixo ou fonte grande ela sai', () => {
    const alto = calcularMedidasDoAcesso({ altura: 852, topo: 59, fonte: 1, tecladoAberto: true })
    expect(alto).toEqual({ folgaDoSol: ESPACO.e12, saudacaoEmUmaLinha: true, tituloVisivel: true })
    const baixo = calcularMedidasDoAcesso({ altura: 667, topo: 20, fonte: 1, tecladoAberto: true })
    expect(baixo.tituloVisivel).toBe(false)
    const fonte = calcularMedidasDoAcesso({
      altura: 852,
      topo: 59,
      fonte: 1.3,
      tecladoAberto: true,
    })
    expect(fonte.tituloVisivel).toBe(false)
  })
})
