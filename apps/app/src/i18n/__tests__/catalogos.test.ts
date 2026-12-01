/**
 * Os catálogos (D102) cobrem tudo o que o app manda traduzir: cada chave achada no código
 * (`t('...')`, `traduzirAgora('...')`, `paraTraduzir('...')` e o `plural`), mais as de
 * `chavesFixas.ts`, precisa de tradução não vazia em `en.json` e `es.json`. Tela convertida sem
 * tradução reprova aqui. `npm run i18n:extrair -- --escrever` põe as que faltam, vazias, para
 * preencher (docs/i18n.md).
 */
import { extrairDoCodigo, novaExtracao } from '../../../../../scripts/i18n/extracao'
import { CHAVES_FIXAS } from '../chavesFixas'
import { CATALOGOS, variaveisDoTexto } from '../traduzir'

interface Entrada {
  name: string
  isDirectory(): boolean
}
interface SistemaDeArquivos {
  readdirSync(caminho: string, opcoes: { withFileTypes: true }): Entrada[]
  readFileSync(caminho: string, codificacao: 'utf8'): string
}
// O Jest roda em CommonJS no Node; o tsconfig do app não traz os tipos do Node.
declare const __dirname: string
const fs = require('node:fs') as SistemaDeArquivos
const { join } = require('node:path') as { join: (...partes: string[]) => string }

const SRC = join(__dirname, '..', '..')
// Os testes e a própria pasta da tradução (que só repassa a chave) ficam de fora, como no script.
const PULAR = new Set(['__tests__', 'testes', 'i18n'])

function arquivos(pasta: string): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    if (PULAR.has(e.name)) return []
    const caminho = join(pasta, e.name)
    if (e.isDirectory()) return arquivos(caminho)
    return /\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts') ? [caminho] : []
  })
}

const extracao = novaExtracao()
for (const arquivo of arquivos(SRC)) {
  extrairDoCodigo(fs.readFileSync(arquivo, 'utf8'), arquivo.slice(SRC.length + 1), extracao)
}
const chaves = [...new Set([...extracao.chaves.keys(), ...CHAVES_FIXAS])]

describe('catálogos de tradução', () => {
  test('o extrator acha as chaves das telas já convertidas', () => {
    expect(chaves).toEqual(expect.arrayContaining(['Criar conta', 'Idioma', 'Início', 'Membro']))
    expect(chaves.length).toBeGreaterThan(50)
  })

  test.each(Object.entries(CATALOGOS))('%s.json traduz toda chave usada no app', (_, catalogo) => {
    const faltam = chaves.filter((c) => !catalogo[c]?.trim())
    expect(faltam).toEqual([])
  })

  test.each(Object.entries(CATALOGOS))(
    '%s.json mantém as variáveis de cada chave ({{nome}} continua {{nome}})',
    (_, catalogo) => {
      const diferentes = Object.entries(catalogo)
        .filter(([, traducao]) => traducao)
        .filter(
          ([chave, traducao]) =>
            variaveisDoTexto(chave).join() !== variaveisDoTexto(traducao).join(),
        )
      expect(diferentes).toEqual([])
    },
  )

  test.each(Object.entries(CATALOGOS))('%s.json não tem travessão (regra do projeto)', (_, c) => {
    // Meia-risca e travessão, pelo código (U+2013 e U+2014).
    const travessao = new RegExp('[\\u2013\\u2014]')
    expect(Object.values(c).filter((t) => travessao.test(t))).toEqual([])
  })
})
