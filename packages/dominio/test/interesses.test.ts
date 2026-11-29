import { describe, expect, it } from 'vitest'
import {
  AREAS_DE_INTERESSE,
  areasEmFrase,
  areasEmOrdem,
  ehAreaDeInteresse,
  GRUPOS_DE_INTERESSE,
  quemQuerAjudarPorArea,
} from '../src/interesses.ts'

describe('catálogo do "Tenho interesse"', () => {
  it('ids únicos, todo grupo existe e todo grupo tem área', () => {
    const ids = AREAS_DE_INTERESSE.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
    const grupos = new Set<string>(GRUPOS_DE_INTERESSE.map((g) => g.id))
    for (const a of AREAS_DE_INTERESSE) expect(grupos.has(a.grupo)).toBe(true)
    for (const g of GRUPOS_DE_INTERESSE)
      expect(AREAS_DE_INTERESSE.some((a) => a.grupo === g.id)).toBe(true)
  })

  it('tem as áreas que a igreja local pede', () => {
    for (const id of [
      'desbravadores',
      'aventureiros',
      'ministerio_da_crianca',
      'cozinha',
      'classe_jovem',
    ])
      expect(ehAreaDeInteresse(id)).toBe(true)
    expect(ehAreaDeInteresse('qualquer')).toBe(false)
  })

  it('areasEmOrdem tira repetição e o que saiu do catálogo, e segue a ordem do catálogo', () => {
    expect(areasEmOrdem(['cozinha', 'antiga', 'desbravadores', 'cozinha'])).toEqual([
      'desbravadores',
      'cozinha',
    ])
  })

  it('quemQuerAjudarPorArea: a área mais procurada primeiro, pessoas em ordem alfabética', () => {
    const r = quemQuerAjudarPorArea([
      { vinculoId: '1', nome: 'Zeca', areas: ['cozinha'] },
      { vinculoId: '2', nome: 'Ana', areas: ['cozinha', 'recepcao'] },
    ])
    expect(r.map((x) => x.area.id)).toEqual(['cozinha', 'recepcao'])
    expect(r[0]!.pessoas.map((p) => p.nome)).toEqual(['Ana', 'Zeca'])
  })

  it('areasEmFrase junta os nomes em palavras e resume quando passa do máximo', () => {
    expect(areasEmFrase([])).toBe('')
    expect(areasEmFrase(['cozinha'])).toBe('Cozinha')
    expect(areasEmFrase(['cozinha', 'musica_tocar'])).toBe('Música: tocar e Cozinha')
    expect(areasEmFrase(['cozinha', 'recepcao', 'musica_tocar'])).toBe(
      'Música: tocar, Recepção e Cozinha',
    )
    expect(areasEmFrase(['cozinha', 'recepcao', 'musica_tocar', 'saude', 'decoracao'])).toBe(
      'Música: tocar, Recepção, Cozinha e mais 2',
    )
  })
})
