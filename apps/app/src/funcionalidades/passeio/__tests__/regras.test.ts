import {
  alturaDoSolNaParada,
  folgaDaLuz,
  PASSOS,
  rolagemParaOAlvo,
  SOL_DAS_BOAS_VINDAS,
  topoDoBalao,
} from '../regras'

describe('o passeio do primeiro acesso (D119)', () => {
  test('quatro paradas para quem lidera e para quem participa, e só uma de experimentar', () => {
    for (const passos of [PASSOS.lider, PASSOS.membro]) {
      expect(passos.map((p) => p.alvo)).toEqual(['destaque', 'experimentar', 'semana', 'barra'])
      expect(passos.filter((p) => p.experimentar)).toHaveLength(1)
      for (const p of passos) {
        expect(p.titulo.length).toBeGreaterThan(0)
        expect(p.texto.length).toBeGreaterThan(0)
      }
    }
  })

  test('só a parada de experimentar pede um toque: o Início de exemplo não recebe toque', () => {
    for (const passos of [PASSOS.lider, PASSOS.membro]) {
      const pedemToque = passos.filter((p) => /\btoque\b/i.test(p.texto.replace(/^Um toque/, '')))
      expect(pedemToque.map((p) => p.alvo)).toEqual(['experimentar'])
    }
  })

  test('o sol começa baixo nas boas-vindas e sobe a cada parada', () => {
    const alturas = [0, 1, 2, 3, 4].map((n) => alturaDoSolNaParada(n, 4))
    expect(alturas[0]).toBeGreaterThan(SOL_DAS_BOAS_VINDAS)
    for (let i = 1; i < alturas.length; i++) expect(alturas[i]).toBeGreaterThan(alturas[i - 1]!)
    expect(alturas[4]).toBeLessThanOrEqual(1)
  })

  test('a luz tem folga menor na barra, que já flutua sozinha', () => {
    expect(folgaDaLuz('barra')).toBeLessThan(folgaDaLuz('destaque'))
  })

  test('a rolagem leva o alvo para cima só o necessário, e cresce com o balão (fonte grande)', () => {
    const alvo = { x: 20, y: 600, largura: 360, altura: 200 }
    const base = { alvo, alturaDaTela: 700, topoSeguro: 47 }
    const pequeno = rolagemParaOAlvo({ ...base, alturaDoBalao: 140 })
    const grande = rolagemParaOAlvo({ ...base, alturaDoBalao: 320 })
    expect(pequeno).toBeGreaterThan(0)
    expect(grande).toBeGreaterThan(pequeno)
    // O que já está no alto não rola.
    expect(rolagemParaOAlvo({ ...base, alvo: { ...alvo, y: 100 }, alturaDoBalao: 140 })).toBe(0)
  })

  test('o balão fica abaixo da luz quando cabe; senão, acima; nunca sob a área do relógio', () => {
    const tela = { alturaDaTela: 844, topoSeguro: 47 }
    const luzNoAlto = { x: 0, y: 150, largura: 360, altura: 120 }
    expect(topoDoBalao({ ...tela, luz: luzNoAlto, alturaDoBalao: 160 })).toBeGreaterThan(
      luzNoAlto.y + luzNoAlto.altura,
    )
    const luzEmbaixo = { x: 0, y: 700, largura: 360, altura: 100 }
    expect(topoDoBalao({ ...tela, luz: luzEmbaixo, alturaDoBalao: 160 })).toBeLessThan(luzEmbaixo.y)
    const luzGrande = { x: 0, y: 100, largura: 360, altura: 700 }
    expect(topoDoBalao({ ...tela, luz: luzGrande, alturaDoBalao: 400 })).toBeGreaterThanOrEqual(
      tela.topoSeguro,
    )
  })
})
