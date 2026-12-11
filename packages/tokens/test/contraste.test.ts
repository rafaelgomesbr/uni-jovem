import { describe, expect, it } from 'vitest'

import {
  CLARO,
  comAlfa,
  compor,
  comporCamadas,
  contraste,
  CORES_DA_COMUNIDADE,
  corSobre,
  ESCURO,
  INICIAIS_SOBRE_COR,
  MINIMO,
  paresObrigatorios,
  TEMAS,
  type NomeDoTema,
} from '../src/index.ts'

const TEMAS_TODOS: readonly NomeDoTema[] = ['escuro', 'claro']

describe('contraste WCAG', () => {
  it('fórmula confere com valores conhecidos', () => {
    expect(contraste('#000000', '#FFFFFF')).toBeCloseTo(21, 1)
    expect(contraste('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2)
  })

  it('compor: opaco não muda, transparente vira o fundo, meio a meio dá o meio', () => {
    expect(compor('rgba(18,16,42,1)', '#FFFFFF')).toBe('#12102A')
    expect(compor('rgba(18,16,42,0)', '#FFFFFF')).toBe('#FFFFFF')
    expect(compor('rgba(0,0,0,0.5)', '#FFFFFF')).toBe('#808080')
    expect(compor('#ABCDEF', '#000000')).toBe('#ABCDEF')
    expect(() => compor('rgba(0,0,0,0.5)', 'rgba(0,0,0,0.5)')).toThrow()
  })

  it('comporCamadas exige a camada de baixo opaca', () => {
    expect(comporCamadas(['#FFFFFF', 'rgba(0,0,0,0.5)'])).toBe('#808080')
    expect(() => comporCamadas(['rgba(0,0,0,0.5)'])).toThrow()
  })

  it('comAlfa multiplica o alfa (e deixa o hex igual)', () => {
    expect(comAlfa('rgba(1,2,3,0.5)', 0.6)).toBe('rgba(1,2,3,0.3)')
    expect(comAlfa('#123456', 0.6)).toBe('#123456')
  })

  for (const tema of TEMAS_TODOS) {
    it(`tema ${tema}: todos os pares obrigatórios da tabela 2.11 passam`, () => {
      const falhas = paresObrigatorios(tema)
        .map((p) => ({ ...p, razao: Number(contraste(p.frente, p.fundo).toFixed(2)) }))
        .filter((p) => p.razao < p.minimo)
        .map((p) => `${p.nome}: ${p.razao} (mínimo ${p.minimo})`)
      expect(falhas).toEqual([])
    })

    it(`tema ${tema}: a tabela cobre pelo menos 50 pares, sem nome repetido`, () => {
      const nomes = paresObrigatorios(tema).map((p) => p.nome)
      expect(nomes.length).toBeGreaterThanOrEqual(50)
      expect(new Set(nomes).size).toBe(nomes.length)
    })

    it(`tema ${tema}: as paletas base e inversa têm só cores válidas`, () => {
      for (const paleta of [TEMAS[tema].base, TEMAS[tema].inverso]) {
        const invalidas = Object.entries(paleta).filter(([, cor]) => {
          try {
            compor(cor, '#000000')
            return false
          } catch {
            return true
          }
        })
        expect(invalidas).toEqual([])
      }
    })
  }

  it('valores-chave do Amanhecer (D119) não mudaram sem querer', () => {
    expect(ESCURO.fundo).toBe('#0F0C26')
    expect(ESCURO.texto).toBe('#F7F4FF')
    expect(ESCURO.textoSuave).toBe('#C8C2EA')
    expect(ESCURO.destaque).toBe('#FFB59E')
    expect(ESCURO.primaria).toBe('#FF8B6A')
    expect(ESCURO.sobrePrimaria).toBe('#2A0E08')
    expect(ESCURO.ceuTopo).toBe('#1D1650')
    expect(TEMAS.escuro.inverso.fundo).toBe('#F7F4FF')
    expect(CLARO.fundo).toBe('#F7F4FF')
    expect(CLARO.primaria).toBe('#C3401C')
    expect(CLARO.ceuTopo).toBe('#DCD4FF')
    expect(TEMAS.claro.inverso.fundo).toBe('#2A2266')
  })

  it('o céu, o vidro e o botão em degradê estão na tabela dos dois temas (D119)', () => {
    for (const tema of TEMAS_TODOS) {
      const nomes = paresObrigatorios(tema).map((p) => p.nome)
      expect(nomes.filter((n) => n.startsWith('D119: ')).length).toBeGreaterThanOrEqual(40)
      expect(nomes).toContain('D119: sobrePrimaria no topo do botão')
      expect(nomes).toContain('D119: texto no vidro sobre o sol')
    }
  })

  it('iniciais brancas passam 4,5:1 sobre as 6 cores de comunidade', () => {
    const falhas = CORES_DA_COMUNIDADE.map((c) => ({
      cor: c.rotulo,
      razao: Number(contraste(INICIAIS_SOBRE_COR, c.valor).toFixed(2)),
    })).filter((c) => c.razao < MINIMO.texto)
    expect(falhas).toEqual([])
  })

  it('ícone sobre a cor de cada comunidade passa 3:1 (inclui a cor da demonstração)', () => {
    const cores = [...CORES_DA_COMUNIDADE.map((c) => c.valor), '#9D8FFF']
    const falhas = cores
      .map((cor) => ({ cor, razao: Number(contraste(corSobre(cor), cor).toFixed(2)) }))
      .filter((c) => c.razao < MINIMO.interface)
    expect(falhas).toEqual([])
  })
})
