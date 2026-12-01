/**
 * Extração das chaves de tradução (D102). Pura: recebe o texto de um arquivo e devolve o que achou,
 * sem ler disco, para servir ao script `npm run i18n:extrair` (Node) e ao teste dos catálogos do
 * app (Jest). Lê o código pela árvore do TypeScript, não por expressão regular: chamada em várias
 * linhas, aspas escapadas e o `plural` dentro das opções saem certos.
 */
import ts from 'typescript'

export interface Local {
  arquivo: string
  linha: number
}

export interface ChamadaDinamica extends Local {
  trecho: string
}

export interface Extracao {
  /** Chave (o texto em português) e onde aparece. */
  chaves: Map<string, Local[]>
  /** `t(variavel)`: a chave vem de outro lugar (que precisa de `paraTraduzir`) ou não é texto fixo. */
  dinamicas: ChamadaDinamica[]
}

/**
 * As funções de tradução e a posição da chave nelas: `t('...')`, `traduzirAgora('...')`,
 * `paraTraduzir('...')` e `traduzirPara(idioma, '...')`, soltas ou como método (`idioma.t(...)`).
 */
const POSICAO_DA_CHAVE: ReadonlyMap<string, number> = new Map([
  ['t', 0],
  ['traduzirAgora', 0],
  ['paraTraduzir', 0],
  ['traduzirPara', 1],
])

export function novaExtracao(): Extracao {
  return { chaves: new Map(), dinamicas: [] }
}

function lerFonte(texto: string, arquivo: string): ts.SourceFile {
  return ts.createSourceFile(
    arquivo,
    texto,
    ts.ScriptTarget.Latest,
    true,
    arquivo.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )
}

function textoFixo(no: ts.Node | undefined): string | null {
  if (!no) return null
  if (ts.isStringLiteral(no) || ts.isNoSubstitutionTemplateLiteral(no)) return no.text
  return null
}

/** A posição da chave, se a chamada é de tradução; `null` se não é. */
function posicaoDaChave(expressao: ts.Expression): number | null {
  const nome = ts.isIdentifier(expressao)
    ? expressao.text
    : ts.isPropertyAccessExpression(expressao)
      ? expressao.name.text
      : null
  return nome === null ? null : (POSICAO_DA_CHAVE.get(nome) ?? null)
}

function linhaDe(fonte: ts.SourceFile, no: ts.Node): number {
  return fonte.getLineAndCharacterOfPosition(no.getStart(fonte)).line + 1
}

/** Soma ao `resultado` as chaves de um arquivo do app. */
export function extrairDoCodigo(
  texto: string,
  arquivo: string,
  resultado: Extracao = novaExtracao(),
): Extracao {
  const fonte = lerFonte(texto, arquivo)

  const guardar = (chave: string, no: ts.Node) => {
    const locais = resultado.chaves.get(chave) ?? []
    locais.push({ arquivo, linha: linhaDe(fonte, no) })
    resultado.chaves.set(chave, locais)
  }
  const dinamica = (no: ts.Node) => {
    resultado.dinamicas.push({
      arquivo,
      linha: linhaDe(fonte, no),
      trecho: no.getText(fonte).replace(/\s+/g, ' ').slice(0, 80),
    })
  }

  const visitar = (no: ts.Node): void => {
    const posicao = ts.isCallExpression(no) ? posicaoDaChave(no.expression) : null
    if (ts.isCallExpression(no) && posicao !== null && no.arguments.length > posicao) {
      const primeiro = no.arguments[posicao]
      const opcoes = no.arguments[posicao + 1]
      const chave = textoFixo(primeiro)
      if (chave !== null) guardar(chave, no)
      else dinamica(no)
      if (opcoes && ts.isObjectLiteralExpression(opcoes)) {
        for (const prop of opcoes.properties) {
          if (!ts.isPropertyAssignment(prop) || prop.name.getText(fonte) !== 'plural') continue
          const plural = textoFixo(prop.initializer)
          if (plural !== null) guardar(plural, prop)
          else dinamica(prop)
        }
      }
    }
    ts.forEachChild(no, visitar)
  }
  visitar(fonte)
  return resultado
}

/**
 * Parece uma mensagem para a pessoa: começa com letra maiúscula, tem espaço e termina como frase
 * ("Preencha o título.", "Quer sair?"). SQL, códigos (`nao_encontrado`) e caminhos não passam.
 */
function pareceMensagem(texto: string): boolean {
  return /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(texto) && texto.includes(' ') && /[.?!]$/.test(texto)
}

/**
 * Mensagens da API que chegam às telas (`{ erro, mensagem }` e as respostas com `mensagem`): os
 * textos fixos que parecem frase, dentro de `new Erro...(...)`, das opções `mensagem:` e
 * `message:`, das tabelas por código do banco (`UJ001: 'texto'`) e das validações do Zod
 * (`.refine(..., 'texto')`, `.min(1, 'texto')`). Mensagem montada com variável (`${...}`) não
 * entra: precisa virar código e parâmetro para ser traduzida.
 */
export function extrairMensagensDaApi(texto: string, arquivo: string, saida = new Set<string>()) {
  const fonte = lerFonte(texto, arquivo)
  const VALIDACOES = new Set(['refine', 'superRefine', 'min', 'max', 'length', 'regex', 'email'])

  const guardarSeFor = (no: ts.Node | undefined) => {
    const valor = textoFixo(no)
    if (valor !== null && pareceMensagem(valor)) saida.add(valor)
  }

  const tudoDentro = (no: ts.Node): void => {
    guardarSeFor(no)
    ts.forEachChild(no, tudoDentro)
  }

  const visitar = (no: ts.Node): void => {
    if (ts.isNewExpression(no) && ts.isIdentifier(no.expression)) {
      if (no.expression.text.startsWith('Erro')) no.arguments?.forEach(guardarSeFor)
    } else if (ts.isCallExpression(no) && ts.isPropertyAccessExpression(no.expression)) {
      if (VALIDACOES.has(no.expression.name.text)) no.arguments.forEach(guardarSeFor)
    } else if (ts.isPropertyAssignment(no)) {
      const nome = no.name.getText(fonte)
      if (nome === 'mensagem' || nome === 'message') guardarSeFor(no.initializer)
      // Tabela por código de erro do banco: `UJ085: 'texto'` ou `'23505': [409, 'codigo', 'texto']`.
      else if (/^['"]?(UJ)?\d+['"]?$/.test(nome)) tudoDentro(no.initializer)
    }
    ts.forEachChild(no, visitar)
  }
  visitar(fonte)
  return saida
}
