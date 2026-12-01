/**
 * Tradução do app (D102). A chave é o próprio texto em português (estilo gettext): `t('Salvar')`.
 * Em português, `t` devolve a chave com as variáveis no lugar; em inglês e espanhol, procura no
 * catálogo e, se faltar, cai no português (e avisa em desenvolvimento). Assim os textos do código
 * continuam legíveis e os testes, que conferem o português, não mudam.
 *
 * Variáveis: `t('Olá, {{nome}}', { nome })`. Plural (só singular e plural, que bastam para os três
 * idiomas): `t('{{n}} pessoa', { n, plural: '{{n}} pessoas' })`; com `n === 1` vale a primeira
 * chave, com qualquer outro número, a do `plural`. As duas são chaves do catálogo.
 */
import type { Idioma } from '@uj/dominio'

import en from './catalogos/en.json'
import es from './catalogos/es.json'

export type Catalogo = Readonly<Record<string, string>>

/** Os catálogos de cada idioma além do português (o português é a própria chave). */
export const CATALOGOS: Readonly<Record<Exclude<Idioma, 'pt-BR'>, Catalogo>> = { en, es }

export type ValorDoTexto = string | number

export interface OpcoesDoTexto {
  /** O número que escolhe entre a chave (`n === 1`) e o `plural`; também entra como `{{n}}`. */
  n?: number
  /** O texto em português para quando `n` não é 1. */
  plural?: string
  [variavel: string]: ValorDoTexto | undefined
}

/** A função `t`: o texto em português (a chave) e, se houver, as variáveis. */
export type Traduzir = (chave: string, opcoes?: OpcoesDoTexto) => string

const VARIAVEL = /\{\{\s*(\w+)\s*\}\}/g

/** As variáveis `{{nome}}` de um texto, sem repetição (o teste dos catálogos compara chave e tradução). */
export function variaveisDoTexto(texto: string): string[] {
  return [...new Set([...texto.matchAll(VARIAVEL)].map((m) => m[1]!))].sort()
}

const avisadas = new Set<string>()

function avisar(mensagem: string) {
  if (!__DEV__ || avisadas.has(mensagem)) return
  avisadas.add(mensagem)
  console.warn(mensagem)
}

function interpolar(texto: string, opcoes: OpcoesDoTexto): string {
  return texto.replace(VARIAVEL, (_, nome: string) => {
    const valor = opcoes[nome]
    if (valor === undefined) {
      avisar(`i18n: falta a variável "${nome}" em "${texto}".`)
      return ''
    }
    return String(valor)
  })
}

/** Traduz para um idioma dado (as telas usam o `t` de `useIdioma`, que já sabe o idioma). */
export function traduzirPara(idioma: Idioma, chave: string, opcoes?: OpcoesDoTexto): string {
  let escolhida = chave
  if (opcoes?.plural !== undefined) {
    if (typeof opcoes.n !== 'number') avisar(`i18n: plural sem o número "n" em "${chave}".`)
    if (opcoes.n !== 1) escolhida = opcoes.plural
  }
  let texto = escolhida
  if (idioma !== 'pt-BR') {
    const traducao = CATALOGOS[idioma][escolhida]
    if (traducao) texto = traducao
    else avisar(`i18n: sem tradução em ${idioma} para "${escolhida}". Rode npm run i18n:extrair.`)
  }
  return opcoes ? interpolar(texto, opcoes) : texto
}

const tradutores = new Map<Idioma, Traduzir>()

/**
 * Um `t` por idioma, sempre o mesmo objeto: o React Compiler guarda o que a tela calculou com
 * `t` e só refaz quando o idioma (e com ele o `t`) muda.
 */
export function tradutorPara(idioma: Idioma): Traduzir {
  let t = tradutores.get(idioma)
  if (!t) {
    t = (chave, opcoes) => traduzirPara(idioma, chave, opcoes)
    tradutores.set(idioma, t)
  }
  return t
}

/**
 * Marca um texto para tradução sem traduzir agora (o `N_` do gettext): listas e constantes
 * definidas fora de um componente (`rotulo: paraTraduzir('Início')`), traduzidas depois com
 * `t(aba.rotulo)`. O extrator (`npm run i18n:extrair`) acha as chaves por ela.
 */
export function paraTraduzir<T extends string>(chave: T): T {
  return chave
}
