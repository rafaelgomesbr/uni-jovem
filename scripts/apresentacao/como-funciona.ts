/**
 * Monta a página pública `/como-funciona` a partir da apresentação de um arquivo só
 * (`docs/apresentacao/uni-jovem-para-a-igreja.html`, a fonte dos textos e das telas).
 *
 *   node --import tsx scripts/apresentacao/como-funciona.ts <pasta de saída>
 *
 * A versão do site separa o que o arquivo único traz embutido, por três motivos: o celular não
 * baixa 7 MB de uma vez, as fontes saem do próprio domínio (a política de privacidade promete não
 * rastrear, e o Google Fonts receberia o IP de quem visita) e os scripts viram arquivos, para a
 * página poder proibir script embutido (CSP em `infra/prod/caddy-extras.conf`).
 */
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const RAIZ = join(import.meta.dirname, '..', '..')
const FONTE = join(RAIZ, 'docs', 'apresentacao', 'uni-jovem-para-a-igreja.html')
const FONTES = join(import.meta.dirname, 'fontes')
const ENDERECO = 'https://unijovem.solerte.com.br/como-funciona'
const BASE = '/como-funciona/arquivos'

const saida = process.argv[2]
if (!saida) throw new Error('Diga a pasta de saída.')
const arquivos = join(saida, 'arquivos')
rmSync(saida, { recursive: true, force: true })
mkdirSync(arquivos, { recursive: true })

/** Nome pelo conteúdo: o arquivo pode ficar em cache para sempre. */
function gravar(conteudo: Buffer | string, extensao: string): string {
  const nome = `${createHash('sha256').update(conteudo).digest('hex').slice(0, 16)}.${extensao}`
  writeFileSync(join(arquivos, nome), conteudo)
  return `${BASE}/${nome}`
}

/** Troca um trecho que tem de existir: se a apresentação mudar de forma, o erro aparece aqui. */
function trocar(texto: string, trecho: RegExp, por: string): string {
  if (!trecho.test(texto)) throw new Error(`A apresentação não tem mais o trecho ${trecho.source}`)
  return texto.replace(trecho, () => por)
}

let html = readFileSync(FONTE, 'utf8').replace(/\r\n/g, '\n')

html = html.replace(
  /data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)/g,
  (_, tipo: string, dados: string) =>
    gravar(Buffer.from(dados, 'base64'), tipo === 'jpeg' ? 'jpg' : tipo),
)

// As três telas da abertura carregam já; o resto, quando a pessoa chega perto.
let imagens = 0
html = html.replace(/<img (?![^>]*id="pv-img")/g, () =>
  ++imagens > 3 ? '<img loading="lazy" decoding="async" ' : '<img ',
)

for (const nome of readdirSync(FONTES)) copyFileSync(join(FONTES, nome), join(arquivos, nome))
const FAMILIAS = [
  ['Inter', 'inter', [400, 500, 600, 700]],
  ['Bricolage Grotesque', 'bricolage', [600, 700, 800]],
] as const
const rostos = FAMILIAS.flatMap(([familia, arquivo, pesos]) =>
  pesos.map(
    (peso) =>
      `@font-face { font-family: '${familia}'; font-weight: ${peso}; font-display: swap; src: url(${BASE}/${arquivo}-${peso}.woff2) format('woff2'); }`,
  ),
).join('\n')

html = html.replace(/<link rel="preconnect"[^>]*>\n/g, '')
html = trocar(html, /<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com[^>]*>\n/, '')

html = trocar(
  html,
  /<style>[\s\S]*?<\/style>/,
  `<link rel="stylesheet" href="${gravar(`${rostos}\n${/<style>([\s\S]*?)<\/style>/.exec(html)?.[1] ?? ''}`, 'css')}">`,
)

// Só os scripts que rodam; o bloco `application/json` das telas continua na página.
html = html.replace(
  /<script>([\s\S]*?)<\/script>/g,
  (_, codigo: string) => `<script src="${gravar(codigo, 'js')}"></script>`,
)

const icone = /<a class="marca"[\s\S]*?(<svg[\s\S]*?<\/svg>)/.exec(html)?.[1]
if (!icone) throw new Error('Não achei o desenho da marca para o ícone da aba.')
const svg = icone.includes('xmlns=')
  ? icone
  : icone.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')

const cartaz = readFileSync(
  join(RAIZ, 'apps', 'api', 'src', 'publico', 'imagens', 'compartilhar.jpg'),
)
const imagem = new URL(gravar(cartaz, 'jpg'), ENDERECO).toString()
const aparelho = gravar(
  readFileSync(join(RAIZ, 'apps', 'api', 'src', 'publico', 'imagens', 'icone.png')),
  'png',
)

const descricao = /<meta name="description" content="([^"]*)">/.exec(html)?.[1] ?? ''
html = trocar(
  html,
  /<\/title>/,
  [
    '</title>',
    `<link rel="canonical" href="${ENDERECO}">`,
    `<link rel="icon" type="image/svg+xml" href="${gravar(svg, 'svg')}">`,
    '<meta name="theme-color" content="#12102A">',
    `<link rel="apple-touch-icon" href="${aparelho}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Uni Jovem">',
    '<meta property="og:locale" content="pt_BR">',
    `<meta property="og:image" content="${imagem}">`,
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:alt" content="Uni Jovem: a igreja organizada, sem correr atrás de ninguém.">',
    '<meta name="twitter:card" content="summary_large_image">',
    // Dados estruturados para a busca. Sem preço nem nota: nada que o app não possa provar.
    `<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'SoftwareApplication',
      name: 'Uni Jovem',
      url: ENDERECO,
      image: imagem,
      description: descricao,
      operatingSystem: 'iOS, Web',
      applicationCategory: 'LifestyleApplication',
      inLanguage: 'pt-BR',
      installUrl: 'https://apps.apple.com/app/id6835004481',
    })}</script>`,
    '<meta property="og:title" content="Como funciona o Uni Jovem">',
    `<meta property="og:description" content="${descricao}">`,
    `<meta property="og:url" content="${ENDERECO}">`,
  ].join('\n'),
)

for (const proibido of ['data:image', 'fonts.googleapis', 'fonts.gstatic', '<style', '<script>']) {
  if (html.includes(proibido)) throw new Error(`Sobrou "${proibido}" na página.`)
}

writeFileSync(join(saida, 'index.html'), html)
console.warn(
  `Como funciona: ${saida} (página ${(html.length / 1024).toFixed(0)} KB, ${readdirSync(arquivos).length} arquivos)`,
)
