import { describe, expect, it } from 'vitest'
import {
  ehIdioma,
  IDIOMAS,
  idiomaDasPreferencias,
  idiomaDoAcceptLanguage,
  NOME_DO_IDIOMA,
} from '../src/index.ts'

describe('idiomas (D102)', () => {
  it('três idiomas, cada um com o nome escrito nele mesmo', () => {
    expect(IDIOMAS).toEqual(['pt-BR', 'en', 'es'])
    expect(NOME_DO_IDIOMA).toEqual({ 'pt-BR': 'Português', en: 'English', es: 'Español' })
    expect(ehIdioma('en')).toBe(true)
    expect(ehIdioma('pt')).toBe(false)
    expect(ehIdioma('fr')).toBe(false)
    expect(ehIdioma(null)).toBe(false)
  })

  it('o aparelho: es-* é espanhol, en-* é inglês, o resto é português', () => {
    expect(idiomaDasPreferencias(['es-AR'])).toBe('es')
    expect(idiomaDasPreferencias(['es-419'])).toBe('es')
    expect(idiomaDasPreferencias(['en-GB'])).toBe('en')
    expect(idiomaDasPreferencias(['EN_us'])).toBe('en')
    expect(idiomaDasPreferencias(['pt-PT'])).toBe('pt-BR')
    expect(idiomaDasPreferencias(['fr-FR'])).toBe('pt-BR')
    expect(idiomaDasPreferencias([])).toBe('pt-BR')
    expect(idiomaDasPreferencias([null, undefined, ''])).toBe('pt-BR')
  })

  it('o primeiro idioma conhecido da lista vence', () => {
    expect(idiomaDasPreferencias(['fr-FR', 'en-US', 'es-ES'])).toBe('en')
    expect(idiomaDasPreferencias(['de', 'pt-BR', 'en'])).toBe('pt-BR')
  })

  it('Accept-Language segue o peso q e, no empate, a ordem', () => {
    expect(idiomaDoAcceptLanguage('en-US,en;q=0.9,pt;q=0.8')).toBe('en')
    expect(idiomaDoAcceptLanguage('pt;q=0.5, es;q=0.9')).toBe('es')
    expect(idiomaDoAcceptLanguage('fr, es')).toBe('es')
    expect(idiomaDoAcceptLanguage('es;q=0, en')).toBe('en')
    expect(idiomaDoAcceptLanguage('*')).toBe('pt-BR')
    expect(idiomaDoAcceptLanguage('')).toBe('pt-BR')
    expect(idiomaDoAcceptLanguage(undefined)).toBe('pt-BR')
  })
})
