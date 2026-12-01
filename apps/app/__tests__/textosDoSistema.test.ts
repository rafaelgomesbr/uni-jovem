import config from '../app.config'

/**
 * Textos do sistema no aparelho (D102, F25-E02): os avisos de permissão do iOS (câmera, galeria e
 * Face ID) existem nos três idiomas do app, o `Info.plist` declara os três e o português continua
 * sendo o padrão (região de desenvolvimento e textos do próprio `Info.plist`).
 */

const IDIOMAS = ['pt-BR', 'en', 'es']
const CHAVES = [
  'NSCameraUsageDescription',
  'NSPhotoLibraryUsageDescription',
  'NSFaceIDUsageDescription',
] as const

type TextosDoIos = Record<(typeof CHAVES)[number], string>

function textosDoIos(idioma: string): TextosDoIos {
  const local = config.locales?.[idioma]
  if (!local || typeof local === 'string') throw new Error(`sem locale ${idioma}`)
  return local['ios'] as TextosDoIos
}

describe('textos do sistema no aparelho', () => {
  it('o iOS declara os três idiomas, com português como região de desenvolvimento', () => {
    expect(config.ios?.infoPlist?.['CFBundleDevelopmentRegion']).toBe('pt-BR')
    expect(config.ios?.infoPlist?.['CFBundleLocalizations']).toEqual(IDIOMAS)
    expect(Object.keys(config.locales ?? {}).sort()).toEqual([...IDIOMAS].sort())
    const localizacao = config.plugins?.find(
      (p) => Array.isArray(p) && p[0] === 'expo-localization',
    ) as [string, { supportedLocales: { ios: string[]; android?: string[] } }] | undefined
    expect(localizacao?.[1].supportedLocales.ios).toEqual(IDIOMAS)
    // No Android não há lista: ela criaria uma segunda escolha de idioma nos Ajustes (D98).
    expect(localizacao?.[1].supportedLocales.android).toBeUndefined()
  })

  it('cada idioma tem os três textos de permissão, sem travessão e sem texto vazio', () => {
    for (const idioma of IDIOMAS) {
      const textos = textosDoIos(idioma)
      expect(Object.keys(textos).sort()).toEqual([...CHAVES].sort())
      for (const chave of CHAVES) {
        expect(textos[chave].trim().length).toBeGreaterThan(40)
        expect(textos[chave]).not.toMatch(/[—–]/)
      }
    }
  })

  it('o português do locale é o mesmo do Info.plist; inglês e espanhol são traduções', () => {
    const pt = textosDoIos('pt-BR')
    expect(config.ios?.infoPlist?.['NSCameraUsageDescription']).toBe(pt.NSCameraUsageDescription)
    expect(config.ios?.infoPlist?.['NSPhotoLibraryUsageDescription']).toBe(
      pt.NSPhotoLibraryUsageDescription,
    )
    for (const idioma of ['en', 'es']) {
      const outro = textosDoIos(idioma)
      for (const chave of CHAVES) expect(outro[chave]).not.toBe(pt[chave])
    }
    expect(textosDoIos('en').NSFaceIDUsageDescription).toContain('Uni Jovem')
    expect(textosDoIos('es').NSCameraUsageDescription).toContain('código QR')
  })

  it('os plugins da câmera, da galeria e do Face ID usam o texto em português', () => {
    const pt = textosDoIos('pt-BR')
    const opcoes = (nome: string) =>
      (config.plugins?.find((p) => Array.isArray(p) && p[0] === nome) as [string, object])[1]
    expect(opcoes('expo-camera')).toMatchObject({ cameraPermission: pt.NSCameraUsageDescription })
    expect(opcoes('expo-image-picker')).toMatchObject({
      photosPermission: pt.NSPhotoLibraryUsageDescription,
    })
    expect(opcoes('expo-local-authentication')).toMatchObject({
      faceIDPermission: pt.NSFaceIDUsageDescription,
    })
  })
})
