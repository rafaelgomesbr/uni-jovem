import { create } from 'qrcode/lib/core/qrcode'

/** O que vai na folha para a parede: tudo já traduzido pela tela. */
export interface TextosDoCartaz {
  titulo: string
  nome: string
  convite: string
  qr: string
  rotuloDoQr: string
  codigo: string
  rodape: string
}

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}

/** O nome da comunidade vem de quem a criou: nada dele vira HTML. */
export function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c)
}

/** O QR em SVG (um quadrado por módulo, com a margem de 4 que os leitores esperam). */
export function svgDoQr(valor: string): string {
  const { modules } = create(valor, { errorCorrectionLevel: 'M' })
  const n = modules.size
  const lado = n + 8
  const quadrados: string[] = []
  for (let l = 0; l < n; l++) {
    for (let c = 0; c < n; c++) {
      if (modules.get(l, c)) quadrados.push(`M${c + 4} ${l + 4}h1v1h-1z`)
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges"><rect width="${lado}" height="${lado}" fill="#fff"/><path fill="#000" d="${quadrados.join('')}"/></svg>`
}

/**
 * A folha para imprimir (D136): o nome grande, a frase de quem passa, o QR, o código e quem
 * convida. Preto no branco, numa folha A4 só; sem script, sem fonte de fora.
 */
export function htmlDoCartaz(x: TextosDoCartaz): string {
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapar(x.titulo)}</title><style>
@page{size:A4;margin:18mm}
*{box-sizing:border-box}
body{margin:0;font-family:-apple-system,system-ui,'Segoe UI',Roboto,sans-serif;color:#111;background:#fff;text-align:center}
main{max-width:170mm;margin:0 auto;padding:24px 16px;display:flex;flex-direction:column;align-items:center;gap:18px}
h1{font-size:40px;line-height:1.1;margin:8px 0 0;letter-spacing:-.02em}
.convite{font-size:22px;margin:0;max-width:140mm}
.qr{width:110mm;max-width:80vw}
.qr svg{width:100%;height:auto;display:block}
.codigo{font-size:22px;margin:0}
.codigo b{font-size:28px;letter-spacing:.08em}
small{font-size:14px;color:#444}
</style></head><body><main>
<h1>${escapar(x.nome)}</h1>
<p class="convite">${escapar(x.convite)}</p>
<div class="qr" role="img" aria-label="${escapar(x.rotuloDoQr)}">${svgDoQr(x.qr)}</div>
<p class="codigo">${escapar(x.codigo)}</p>
<small>${escapar(x.rodape)}</small>
</main></body></html>`
}
