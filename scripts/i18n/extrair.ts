/**
 * `npm run i18n:extrair` (D102): confere os catálogos de tradução do app.
 *
 *   * Varre `apps/app/src` (sem os testes) atrás de `t('...')`, `traduzirAgora('...')` e
 *     `paraTraduzir('...')`, com o `plural` das opções, e soma as chaves de `chavesFixas.ts`.
 *   * Lista as chaves que faltam (ou estão vazias) em `en.json` e `es.json`, as que sobram nos
 *     catálogos e as chamadas com chave dinâmica (a origem precisa de `paraTraduzir`).
 *   * Lista as mensagens da API (`apps/api/src`) que ainda não têm tradução.
 *
 * Opções:
 *   --escrever   põe as chaves que faltam nos dois catálogos, com tradução vazia (para preencher),
 *                e regrava `apps/app/src/i18n/mensagensDaApi.json`.
 *   --conferir   termina com erro se faltar alguma chave do app (para o CI).
 *   --api        mostra cada mensagem da API sem tradução (por padrão, só a contagem).
 *   --dinamicas  mostra cada chamada com chave dinâmica (por padrão, só a contagem).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import * as prettier from 'prettier'

import { CHAVES_FIXAS } from '../../apps/app/src/i18n/chavesFixas.ts'
import { extrairDoCodigo, extrairMensagensDaApi, novaExtracao } from './extracao.ts'

const RAIZ = resolve(import.meta.dirname, '..', '..')
const APP = join(RAIZ, 'apps', 'app', 'src')
const API = join(RAIZ, 'apps', 'api', 'src')
const PASTA_DOS_CATALOGOS = join(APP, 'i18n', 'catalogos')
const ARQUIVO_DA_API = join(APP, 'i18n', 'mensagensDaApi.json')
const IDIOMAS = ['en', 'es'] as const

/** Pastas da API que não respondem ao app: e-mail, push e páginas HTML têm o próprio caminho. */
const FORA_DA_API = new Set(['correio', 'notificacoes', 'publico', 'cli'])

const argumentos = new Set(process.argv.slice(2))

function arquivos(pasta: string, pular: (nome: string) => boolean): string[] {
  return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    if (pular(e.name)) return []
    const caminho = join(pasta, e.name)
    if (e.isDirectory()) return arquivos(caminho, pular)
    return /\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts') ? [caminho] : []
  })
}

const ordenar = (a: string, b: string) => a.localeCompare(b, 'pt-BR')

async function gravarJson(caminho: string, valor: unknown) {
  const texto = JSON.stringify(valor, null, 2)
  const opcoes = (await prettier.resolveConfig(caminho)) ?? {}
  writeFileSync(caminho, await prettier.format(texto, { ...opcoes, filepath: caminho }))
}

const extracao = novaExtracao()
// A pasta i18n é a própria tradução: as chamadas de lá passam a chave adiante.
for (const arquivo of arquivos(APP, (n) => ['__tests__', 'testes', 'i18n'].includes(n))) {
  extrairDoCodigo(readFileSync(arquivo, 'utf8'), relative(RAIZ, arquivo), extracao)
}
const chaves = new Set([...extracao.chaves.keys(), ...CHAVES_FIXAS])

const mensagensDaApi = new Set<string>()
for (const arquivo of arquivos(API, (n) => FORA_DA_API.has(n))) {
  extrairMensagensDaApi(readFileSync(arquivo, 'utf8'), relative(RAIZ, arquivo), mensagensDaApi)
}

let faltouAlguma = false
for (const idioma of IDIOMAS) {
  const caminho = join(PASTA_DOS_CATALOGOS, `${idioma}.json`)
  const catalogo = JSON.parse(readFileSync(caminho, 'utf8')) as Record<string, string>
  // As partes de cada frente (F25-E02) contam como traduzidas; `--escrever` só mexe no catálogo base.
  const pastaDasPartes = join(PASTA_DOS_CATALOGOS, 'partes')
  const traduzidas: Record<string, string> = { ...catalogo }
  if (existsSync(pastaDasPartes)) {
    for (const nome of readdirSync(pastaDasPartes).filter((n) => n.endsWith(`.${idioma}.json`))) {
      Object.assign(
        traduzidas,
        JSON.parse(readFileSync(join(pastaDasPartes, nome), 'utf8')) as Record<string, string>,
      )
    }
  }
  const faltam = [...chaves].filter((c) => !traduzidas[c]).sort(ordenar)
  const sobram = Object.keys(traduzidas)
    .filter((c) => !chaves.has(c) && !mensagensDaApi.has(c))
    .sort(ordenar)
  const apiSemTraducao = [...mensagensDaApi].filter((m) => !traduzidas[m]).sort(ordenar)

  console.log(`\n${idioma}.json: ${Object.keys(catalogo).length} chaves`)
  console.log(`  faltam ${faltam.length} chaves do app${faltam.length ? ':' : '.'}`)
  for (const c of faltam) {
    const onde = extracao.chaves.get(c)?.[0]
    console.log(`    ${JSON.stringify(c)}${onde ? `  (${onde.arquivo}:${onde.linha})` : ''}`)
  }
  console.log(`  sobram ${sobram.length} chaves que ninguém usa${sobram.length ? ':' : '.'}`)
  for (const c of sobram) console.log(`    ${JSON.stringify(c)}`)
  console.log(`  mensagens da API sem tradução: ${apiSemTraducao.length} de ${mensagensDaApi.size}`)
  if (argumentos.has('--api'))
    for (const m of apiSemTraducao) console.log(`    ${JSON.stringify(m)}`)

  if (faltam.length) faltouAlguma = true
  if (argumentos.has('--escrever') && faltam.length) {
    const completo: Record<string, string> = { ...catalogo }
    for (const c of faltam) completo[c] = ''
    const ordenado = Object.fromEntries(
      Object.keys(completo)
        .sort(ordenar)
        .map((c) => [c, completo[c]]),
    )
    await gravarJson(caminho, ordenado)
    console.log(`  ${faltam.length} chaves postas em ${idioma}.json, com tradução vazia.`)
  }
}

console.log(`\nChamadas com chave dinâmica: ${extracao.dinamicas.length}`)
if (argumentos.has('--dinamicas')) {
  for (const d of extracao.dinamicas) console.log(`  ${d.arquivo}:${d.linha}  ${d.trecho}`)
}

if (argumentos.has('--escrever')) {
  await gravarJson(ARQUIVO_DA_API, [...mensagensDaApi].sort(ordenar))
  console.log(`${relative(RAIZ, ARQUIVO_DA_API)}: ${mensagensDaApi.size} mensagens.`)
}

if (argumentos.has('--conferir') && faltouAlguma) {
  console.error('\nFaltam traduções do app. Preencha en.json e es.json (docs/i18n.md).')
  process.exitCode = 1
}
