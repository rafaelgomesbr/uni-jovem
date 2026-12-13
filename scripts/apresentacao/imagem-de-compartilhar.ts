/**
 * Desenha a imagem que aparece quando alguém compartilha um link do site (Open Graph, 1200 x 630)
 * e o ícone de 180 px, e grava os dois em `apps/api/src/publico/imagens`.
 *
 *   node --import tsx scripts/apresentacao/imagem-de-compartilhar.ts
 *
 * A tela do celular é a primeira da apresentação (igreja de demonstração, dados fictícios). Nada
 * de nome de igreja ou de pessoa real: a mesma imagem vale para o link de convite.
 */
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright'

const RAIZ = join(import.meta.dirname, '..', '..')
const SAIDA = join(RAIZ, 'apps', 'api', 'src', 'publico', 'imagens')
const emBase64 = (caminho: string) => readFileSync(caminho).toString('base64')

const apresentacao = readFileSync(
  join(RAIZ, 'docs', 'apresentacao', 'uni-jovem-para-a-igreja.html'),
  'utf8',
)
const tela = /<img src="(data:image\/[a-z]+;base64,[^"]+)"/.exec(apresentacao)?.[1]
if (!tela) throw new Error('Não achei a primeira tela da apresentação.')
const icone = `data:image/png;base64,${emBase64(join(RAIZ, 'apps', 'app', 'assets', 'images', 'icon.png'))}`
const fonte = (nome: string, familia: string, peso: number) =>
  `@font-face{font-family:'${familia}';font-weight:${peso};src:url(data:font/woff2;base64,${emBase64(join(import.meta.dirname, 'fontes', `${nome}.woff2`))})}`

const cartaz = `<!doctype html><meta charset="utf-8"><style>
${fonte('bricolage-800', 'Titulo', 800)}${fonte('inter-600', 'Corpo', 600)}
body{margin:0;width:1200px;height:630px;overflow:hidden;position:relative;color:#F5F3FF;font-family:Corpo;
background:radial-gradient(55% 75% at 92% 0%,rgba(255,138,101,.50),transparent 70%),radial-gradient(60% 80% at 0% 100%,rgba(124,108,255,.45),transparent 70%),#12102A}
.marca{position:absolute;left:72px;top:64px;display:flex;align-items:center;gap:20px;font:800 40px Titulo}
.marca img{width:76px;height:76px;border-radius:18px}
h1{position:absolute;left:72px;top:196px;width:700px;margin:0;font:800 68px/1.06 Titulo;letter-spacing:-.01em}
p{position:absolute;left:72px;bottom:64px;width:700px;margin:0;font-size:28px;line-height:1.35;color:#FFB199}
.celular{position:absolute;right:86px;top:56px;width:300px;padding:9px;border-radius:44px;background:#0B0920;
box-shadow:0 24px 60px rgba(0,0,0,.55),inset 0 0 0 1px rgba(255,255,255,.12);transform:rotate(3deg)}
.celular img{display:block;width:100%;border-radius:36px}
</style>
<div class="marca"><img src="${icone}" alt="">Blesseven</div>
<h1>A igreja organizada, sem correr atrás de ninguém.</h1>
<p>Ministérios, encontros, escalas e avisos no celular.</p>
<div class="celular"><img src="${tela}" alt=""></div>`

mkdirSync(SAIDA, { recursive: true })
const navegador = await chromium.launch()
const pagina = await navegador.newPage({ viewport: { width: 1200, height: 630 } })
await pagina.setContent(cartaz, { waitUntil: 'load' })
await pagina.evaluate(() => document.fonts.ready)
await pagina.screenshot({ path: join(SAIDA, 'compartilhar.jpg'), type: 'jpeg', quality: 86 })
await pagina.setViewportSize({ width: 180, height: 180 })
await pagina.setContent(`<body style="margin:0"><img src="${icone}" width="180" height="180">`)
await pagina.screenshot({ path: join(SAIDA, 'icone.png') })
await navegador.close()
console.warn(`Imagens de compartilhamento em ${SAIDA}`)
