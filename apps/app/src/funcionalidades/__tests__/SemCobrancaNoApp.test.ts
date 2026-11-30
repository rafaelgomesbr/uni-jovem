/**
 * Regra das lojas (ADR 0011; Apple 3.1.3(c), Google só consumo): dentro do app não aparece preço,
 * valor, botão, link nem instrução de pagamento. Esta varredura lê os textos que podem chegar a
 * uma tela (literais de texto e texto de JSX, sem comentários nem nomes de código) em todo o app e
 * nos textos de `@uj/dominio` que o app mostra. Ficam de fora só três arquivos, o painel interno do
 * Criador e o contrato dele (nunca vistos por uma igreja): `TelaAssinaturas.tsx`, `assinaturas.ts`
 * e `contratoDaAssinatura.ts` (este, só nas rotas e nos tipos: as frases que o app mostra a partir
 * dele são conferidas uma a uma abaixo). Se um texto novo falar de dinheiro, o teste reprova.
 *
 * `@uj/conteudo` (os versículos) fica de fora de propósito: é texto bíblico ("comprados por
 * preço"), não oferta, e a lista de palavras daria alarme falso em versículo.
 */
import ts from 'typescript'

import {
  MENSAGEM_ASSINATURA_PRECISA_DE_ATENCAO,
  MENSAGEM_SO_PARA_CONSULTA,
  MENSAGEM_SO_PARA_CONSULTA_DO_ADMIN,
} from '@/servicos/contratoDaAssinatura'

declare const __dirname: string

type Sistema = {
  readdirSync: (p: string, o: { withFileTypes: true }) => { name: string; isDirectory(): boolean }[]
  readFileSync: (p: string, e: string) => string
}

const fs = require('node:fs') as Sistema

/** `src`, com barras normais (o `__dirname` do Windows vem com as invertidas). */
const RAIZ = __dirname.replace(/\\/g, '/').replace(/\/funcionalidades\/__tests__$/, '')

/** O código de `@uj/dominio`, de onde vêm textos que o app mostra (nomes de papel, de etapa...). */
const DOMINIO = `${RAIZ}/../../../packages/dominio/src`

/** Pastas com texto de tela. */
const PASTAS = ['funcionalidades', 'ui', 'app', 'estado', 'servicos', 'utilidades']

/** Os únicos arquivos que podem falar de cobrança: o painel do Criador e o contrato dele. */
const DE_FORA = [
  '/funcionalidades/plataforma/TelaAssinaturas.tsx',
  '/funcionalidades/plataforma/assinaturas.ts',
  '/servicos/contratoDaAssinatura.ts',
]

/**
 * Dinheiro em qualquer forma: "R$", "N reais", "N/mês", "N por mês", "grátis por N dias", "cartão
 * de crédito", "plano pago" e as palavras inteiras (com ou sem acento, maiúsculas ou não): pagar,
 * pague, pagamento, assinar, assine, assinatura, preço, boleto, fatura, mensalidade, Pix.
 * "/mês" e "por mês" contam depois de um número ("9,90/mês", "100 por mês"): sozinhos são
 * contagem legítima ("Presenças por mês", no relatório).
 */
const PROIBIDO = new RegExp(
  [
    String.raw`R\$`,
    String.raw`\d[\d.,]*\s*reais(?![\p{L}\p{N}_])`,
    String.raw`\d[\d.,]*\s*(?:reais\s*)?(?:\/\s?|por\s+)m[eê]s(?![\p{L}\p{N}_])`,
    String.raw`(?<![\p{L}\p{N}_])gr[aá]tis\s+por\s+\d+\s+dias`,
    String.raw`(?<![\p{L}\p{N}_])cart(?:[aã]o|[oõ]es)\s+de\s+cr[eé]dito`,
    String.raw`(?<![\p{L}\p{N}_])planos?\s+pagos?(?![\p{L}\p{N}_])`,
    String.raw`(?<![\p{L}\p{N}_])(?:pagar|pague|pagamentos?|assinar|assine|assinaturas?|pre[çc]os?|boletos?|faturas?|mensalidades?|pix)(?![\p{L}\p{N}_])`,
  ].join('|'),
  'iu',
)

/**
 * Frases permitidas, inteiras (lista mínima, cada uma com o porquê). "Assinatura" aqui é o estado
 * da conta da igreja, sem preço, plano, link ou instrução de pagar: só aponta para o e-mail.
 */
const FRASES_PERMITIDAS: readonly string[] = [
  // O aviso do admin no Início (ADR 0011): a assinatura pede atenção, veja o e-mail.
  MENSAGEM_ASSINATURA_PRECISA_DE_ATENCAO,
  // A faixa do admin com a comunidade só para consulta: veja o e-mail sobre a assinatura.
  MENSAGEM_SO_PARA_CONSULTA_DO_ADMIN,
]

/** `style: 'currency'` ou `currency: ...` em código (formatar dinheiro) fora do painel. */
function formataDinheiro(no: ts.Node): boolean {
  if (!ts.isPropertyAssignment(no)) return false
  const nome = ts.isIdentifier(no.name) || ts.isStringLiteral(no.name) ? no.name.text : ''
  if (nome === 'currency' || nome === 'currencyDisplay') return true
  return (
    nome === 'style' &&
    (ts.isStringLiteral(no.initializer) || ts.isNoSubstitutionTemplateLiteral(no.initializer)) &&
    no.initializer.text === 'currency'
  )
}

function arquivos(pasta: string): string[] {
  return fs.readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
    const caminho = `${pasta}/${e.name}`
    if (e.isDirectory()) return e.name === '__tests__' ? [] : arquivos(caminho)
    return /\.(ts|tsx)$/.test(e.name) && !e.name.endsWith('.d.ts') && !/\.test\./.test(e.name)
      ? [caminho]
      : []
  })
}

interface Leitura {
  /** Literais de texto (menos os de import) e texto de JSX. */
  textos: string[]
  /** Trechos de código que formatam moeda. */
  moeda: string[]
}

function ler(caminho: string): Leitura {
  const fonte = ts.createSourceFile(
    caminho,
    fs.readFileSync(caminho, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
    caminho.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  )
  const textos: string[] = []
  const moeda: string[] = []
  const visitar = (no: ts.Node) => {
    if (ts.isImportDeclaration(no) || ts.isExportDeclaration(no)) return
    if (ts.isCallExpression(no) && no.expression.kind === ts.SyntaxKind.ImportKeyword) return
    if (formataDinheiro(no)) moeda.push(no.getText().slice(0, 60))
    if (
      ts.isStringLiteral(no) ||
      ts.isNoSubstitutionTemplateLiteral(no) ||
      ts.isTemplateHead(no) ||
      ts.isTemplateMiddle(no) ||
      ts.isTemplateTail(no)
    ) {
      textos.push(no.text)
    } else if (ts.isJsxText(no)) {
      textos.push(no.getText())
    }
    ts.forEachChild(no, visitar)
  }
  visitar(fonte)
  return { textos, moeda }
}

/**
 * Nome de código, não texto de tela: rota (`/plataforma/assinaturas`), nome de tela da pilha
 * (`plataforma/assinaturas`) ou chave de cache (`assinaturas`). Tudo minúsculo, sem espaço; texto de
 * tela em português começa com maiúscula ou tem espaço.
 */
function ehNomeDeCodigo(texto: string): boolean {
  return /^[a-z0-9_\-/[\].()]+$/.test(texto)
}

/** O texto fala de dinheiro, tirando as frases permitidas (inteiras, nunca um pedaço). */
function falaDeDinheiro(texto: string): boolean {
  const limpo = texto.trim()
  if (FRASES_PERMITIDAS.includes(limpo) || ehNomeDeCodigo(limpo)) return false
  return PROIBIDO.test(limpo)
}

function relativo(caminho: string): string {
  return caminho.startsWith(RAIZ) ? caminho.slice(RAIZ.length) : caminho
}

const DO_APP = PASTAS.flatMap((p) => arquivos(`${RAIZ}/${p}`))
const LIDOS = DO_APP.filter((c) => !DE_FORA.some((f) => relativo(c) === f))
const DO_DOMINIO = arquivos(DOMINIO)

describe('nada de cobrança no app (ADR 0011)', () => {
  test('a varredura pega o que deve pegar', () => {
    for (const t of [
      'R$ 100',
      'Pagar agora',
      'Pague com Pix',
      'Forma de pagamento',
      'Pagamentos',
      'Assinar',
      'Assine já',
      'Sua assinatura vence amanhã',
      'Preço',
      'Os precos',
      'Boleto',
      'Cartão de crédito',
      'cartoes de credito',
      'Fatura em aberto',
      'Mensalidade',
      'PIX',
      'R$ 9,90/mês',
      '9,90/mês',
      '100 /mes',
      '100 por mês',
      '100 reais por mês',
      'São 149 reais',
      'Grátis por 60 dias',
      'gratis por 90 dias',
      'Plano pago',
      'planos pagos',
    ]) {
      expect([t, falaDeDinheiro(t)]).toEqual([t, true])
    }
  })

  test('e deixa passar o que não é dinheiro', () => {
    for (const t of [
      'Apagar o aviso',
      'apagamento',
      'Página',
      'Pagina',
      'Pixel',
      'Mês que vem',
      'no mês de março',
      'Presenças por mês',
      'Encontros/mês',
      '/plataforma/assinaturas',
      'assinaturas',
      'Faturamento',
      'prefixo',
      'Mensal',
      'Cartão do encontro',
      'Planos para o sábado',
      'Assinado por Ana',
      'valor do campo',
    ]) {
      expect([t, falaDeDinheiro(t)]).toEqual([t, false])
    }
  })

  test('as frases permitidas valem só inteiras, e são as do aviso ao admin', () => {
    expect(FRASES_PERMITIDAS).toHaveLength(2)
    for (const f of FRASES_PERMITIDAS) {
      // Contém "assinatura" (por isso precisa da lista), mas nada de preço, plano ou link.
      expect(PROIBIDO.test(f)).toBe(true)
      expect(f).not.toMatch(/R\$|pag|pre[çc]o|plano|link|http|boleto|pix/iu)
      expect(falaDeDinheiro(f)).toBe(false)
      // Um pedaço dela, ou ela com algo a mais, já não passa.
      expect(falaDeDinheiro(`${f} Pague pelo link.`)).toBe(true)
      expect(falaDeDinheiro('Veja o e-mail sobre a assinatura.')).toBe(true)
    }
  })

  test('as frases da assinatura que o app mostra não falam de dinheiro', () => {
    expect(falaDeDinheiro(MENSAGEM_SO_PARA_CONSULTA)).toBe(false)
    expect(falaDeDinheiro(MENSAGEM_SO_PARA_CONSULTA_DO_ADMIN)).toBe(false)
    expect(falaDeDinheiro(MENSAGEM_ASSINATURA_PRECISA_DE_ATENCAO)).toBe(false)
    // A frase de quem não é admin nem cita a assinatura.
    expect(PROIBIDO.test(MENSAGEM_SO_PARA_CONSULTA)).toBe(false)
  })

  test('só os três arquivos do painel do Criador ficam de fora, e a varredura os enxergaria', () => {
    // A varredura de fato passou pelas telas (não pode reprovar nem aprovar por ler nada).
    expect(LIDOS.length).toBeGreaterThan(100)
    expect(DO_APP.length - LIDOS.length).toBe(DE_FORA.length)
    // O resto da pasta da plataforma é varrido como qualquer tela.
    expect(
      LIDOS.some((c) => relativo(c) === '/funcionalidades/plataforma/TelaPlataforma.tsx'),
    ).toBe(true)
    // O painel fala em "Simular pagamento": se entrasse na varredura, seria pego.
    expect(
      ler(`${RAIZ}/funcionalidades/plataforma/TelaAssinaturas.tsx`).textos.some(falaDeDinheiro),
    ).toBe(true)
  })

  test('nenhum texto de tela fora do painel do Criador fala de preço ou pagamento', () => {
    const problemas = LIDOS.flatMap((c) =>
      ler(c)
        .textos.filter(falaDeDinheiro)
        .map((t) => `${relativo(c)}: ${JSON.stringify(t.trim().slice(0, 80))}`),
    )
    expect(problemas).toEqual([])
  })

  test('nenhum código fora do painel formata moeda (style currency, currency:)', () => {
    expect(
      formataDinheiro(
        ts.factory.createPropertyAssignment('currency', ts.factory.createStringLiteral('BRL')),
      ),
    ).toBe(true)
    const problemas = LIDOS.flatMap((c) => ler(c).moeda.map((m) => `${relativo(c)}: ${m}`))
    expect(problemas).toEqual([])
  })

  test('os textos de @uj/dominio que o app mostra também não falam de dinheiro', () => {
    expect(DO_DOMINIO.length).toBeGreaterThan(5)
    const problemas = DO_DOMINIO.flatMap((c) => {
      const { textos, moeda } = ler(c)
      return [
        ...textos.filter(falaDeDinheiro).map((t) => `${c.split('/src/')[1]}: ${JSON.stringify(t)}`),
        ...moeda.map((m) => `${c.split('/src/')[1]}: ${m}`),
      ]
    })
    expect(problemas).toEqual([])
  })
})
