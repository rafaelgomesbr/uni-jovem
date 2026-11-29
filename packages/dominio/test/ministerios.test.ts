import { describe, expect, it } from 'vitest'
import {
  AREAS_DE_INTERESSE,
  areasDosMinisterios,
  ministeriosDasAreas,
  nomeDoMinisterioValido,
  normalizarNomeDoMinisterio,
  sugestoesDeMinisterio,
  TIPOS_DE_NOTIFICACAO,
} from '../src/index.ts'

describe('ministérios (ADR 0010)', () => {
  it('nome entre 2 e 60 caracteres, sem espaços sobrando', () => {
    expect(normalizarNomeDoMinisterio('  Música   e  louvor ')).toBe('Música e louvor')
    expect(nomeDoMinisterioValido('Música')).toBe(true)
    expect(nomeDoMinisterioValido(' M ')).toBe(false)
    expect(nomeDoMinisterioValido('x'.repeat(60))).toBe(true)
    expect(nomeDoMinisterioValido('x'.repeat(61))).toBe(false)
  })

  it('as sugestões são as áreas do "Tenho interesse", cada uma ligada a si mesma', () => {
    const s = sugestoesDeMinisterio()
    expect(s).toHaveLength(AREAS_DE_INTERESSE.length)
    expect(s.find((x) => x.nome === 'Desbravadores')?.areas).toEqual(['desbravadores'])
  })

  it('ministeriosDasAreas: só os ministérios com alguma área que a pessoa marcou', () => {
    const ministerios = [
      { id: 'musica', areas: ['musica_cantar', 'musica_tocar'] },
      { id: 'recepcao', areas: ['recepcao'] },
      { id: 'sem_area', areas: [] },
    ]
    expect(ministeriosDasAreas(['musica_tocar', 'cozinha'], ministerios).map((m) => m.id)).toEqual([
      'musica',
    ])
    expect(ministeriosDasAreas([], ministerios)).toEqual([])
  })

  it('areasDosMinisterios junta sem repetir, na ordem do catálogo', () => {
    expect(
      areasDosMinisterios([
        { id: 'a', areas: ['cozinha', 'musica_tocar'] },
        { id: 'b', areas: ['musica_tocar', 'desbravadores'] },
      ]),
    ).toEqual(['desbravadores', 'musica_tocar', 'cozinha'])
  })

  it('a notificação tem tipo próprio, com preferência (o banco tem a mesma lista)', () => {
    expect(TIPOS_DE_NOTIFICACAO).toContain('ministerios')
  })
})
