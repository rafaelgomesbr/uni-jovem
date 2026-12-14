import { IDIOMA_PADRAO, NOME_DO_APP, type Idioma } from '@uj/dominio'
import { textoDaPagina, type ChaveDaPagina } from './textos.ts'
import type { Variaveis } from '../idiomas/traducao.ts'

/**
 * HTML das páginas públicas. Todo valor entra por `esc` (ou pelo marcador
 * `html` com escape automático): nenhum dado de evento vira HTML cru.
 */

export function esc(valor: unknown): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Trecho já seguro (gerado por `html` ou SVG do QR). */
export class Seguro {
  constructor(public readonly texto: string) {}
  toString(): string {
    return this.texto
  }
}

/**
 * Texto para DENTRO de uma tag (nunca num atributo): escapa `&`, `<` e `>`; as aspas ficam como
 * são ("Usar o convite" continua com aspas de verdade no HTML).
 */
export function noTexto(valor: string): Seguro {
  return new Seguro(valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'))
}

/**
 * Frase traduzida com trechos de HTML seguro nos marcadores (`{{contato}}`: um link no meio da
 * frase, que muda de lugar em cada idioma). O resto da frase entra por `noTexto`.
 */
export function comTrechos(frase: string, trechos: Readonly<Record<string, Seguro>>): Seguro {
  return new Seguro(
    frase
      .split(/\{\{(\w+)\}\}/)
      .map((p, i) => (i % 2 === 0 ? noTexto(p).texto : (trechos[p]?.texto ?? noTexto(p).texto)))
      .join(''),
  )
}

/** Os dois tradutores de uma página: `t` (texto puro, para atributos) e `tx` (texto de tag). */
export function tradutoresDaPagina(idioma: Idioma) {
  const t = (chave: ChaveDaPagina, variaveis?: Variaveis) => textoDaPagina(idioma, chave, variaveis)
  const tx = (chave: ChaveDaPagina, variaveis?: Variaveis) => noTexto(t(chave, variaveis))
  return { t, tx }
}

/**
 * Cabeçalhos de toda página pública traduzida: o idioma da resposta e o aviso a caches de que a
 * página muda com o `Accept-Language`.
 */
export function cabecalhosDoIdioma(idioma: Idioma): Record<string, string> {
  return { 'Content-Language': idioma, Vary: 'Accept-Language' }
}

export function html(partes: TemplateStringsArray, ...valores: unknown[]): Seguro {
  let saida = partes[0] ?? ''
  valores.forEach((v, i) => {
    const pedaco = Array.isArray(v)
      ? v.map((x) => (x instanceof Seguro ? x.texto : esc(x))).join('')
      : v instanceof Seguro
        ? v.texto
        : esc(v)
    saida += pedaco + (partes[i + 1] ?? '')
  })
  return new Seguro(saida)
}

export interface OpcoesDaPagina {
  titulo: string
  descricao?: string
  urlCanonica?: string
  cor?: string
  scripts?: string[]
  /** Páginas de política e suporte podem ser indexadas; as de evento, não. */
  indexavel?: boolean
  /** O idioma da página (`<html lang>` e rodapé). Padrão: português. */
  idioma?: Idioma
  /** Página de apresentação: a coluna abre até 920 px para as grades de cartões. */
  larga?: boolean
  /**
   * Vitrine (a página inicial): estilo próprio do Amanhecer (`/publico/inicio.css`, com a
   * Figtree servida pelo site) e o corpo inteiro vem de quem chama, com o próprio rodapé.
   */
  vitrine?: boolean
}

// A prévia do link exige endereço completo; quem registra as páginas informa qual é o do site.
let enderecoDoSite: string | undefined

export function definirEnderecoDoSite(url: string): void {
  enderecoDoSite = url
}

/** Ícone e imagem de compartilhamento, iguais em todas as páginas (sem dado de igreja). */
function marcasDeCompartilhamento(): Seguro | string {
  if (!enderecoDoSite) return ''
  const imagem = new URL('/publico/compartilhar.jpg', enderecoDoSite).toString()
  return html`<meta property="og:site_name" content="${NOME_DO_APP}" />
    <meta property="og:image" content="${imagem}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="icon" type="image/png" href="/publico/icone.png" />
    <link rel="apple-touch-icon" href="/publico/icone.png" />`
}

export function pagina(corpo: Seguro, o: OpcoesDaPagina): string {
  const idioma = o.idioma ?? IDIOMA_PADRAO
  const { tx } = tradutoresDaPagina(idioma)
  return html`<!doctype html>
    <html lang="${idioma}">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        ${o.indexavel ? '' : html`<meta name="robots" content="noindex, nofollow" />`}
        <meta name="referrer" content="no-referrer" />
        <title>${o.titulo}</title>
        <meta name="description" content="${o.descricao ?? ''}" />
        ${marcasDeCompartilhamento()}
        <meta property="og:type" content="website" />
        <meta property="og:title" content="${o.titulo}" />
        <meta property="og:description" content="${o.descricao ?? ''}" />
        ${o.urlCanonica ? html`<meta property="og:url" content="${o.urlCanonica}" />` : ''}
        <meta name="theme-color" content="${o.cor ?? (o.vitrine ? '#0F0C26' : '#12102A')}" />
        ${
          o.vitrine
            ? html`<link
                  rel="preload"
                  href="/publico/figtree-400.woff2"
                  as="font"
                  type="font/woff2"
                  crossorigin
                />
                <link
                  rel="preload"
                  href="/publico/figtree-600.woff2"
                  as="font"
                  type="font/woff2"
                  crossorigin
                />
                <link rel="stylesheet" href="/publico/inicio.css" />`
            : html`<link rel="stylesheet" href="/publico/estilo.css" />`
        }
        ${(o.scripts ?? []).map((s) => html`<script src="${s}" defer></script>`)}
      </head>
      <body>
        ${
          o.vitrine
            ? corpo
            : html`<main class="${o.larga ? 'folha larga' : 'folha'}">${corpo}</main>
                <footer class="rodape">
                  <a href="/privacidade">${tx('Privacidade')}</a> ·
                  <a href="/termos">${tx('Termos')}</a> · <a href="/suporte">${tx('Suporte')}</a> ·
                  ${NOME_DO_APP}
                </footer>`
        }
      </body>
    </html>`.texto
}

/** CSP estrita das páginas públicas: só recursos próprios e o Turnstile. */
export const CSP_PUBLICA = [
  "default-src 'self'",
  "script-src 'self' https://challenges.cloudflare.com",
  'frame-src https://challenges.cloudflare.com',
  "style-src 'self'",
  "img-src 'self' data:",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
].join('; ')

export const ESTILO = `:root{color-scheme:light dark;--fundo:#F7F5FF;--sup:#FFFFFF;--texto:#1B1838;--suave:#4B4670;--prim:#B83E1A;--sobreprim:#FFFFFF;--borda:#8F89B8;--erro:#B42318;--ok:#16794B;--foco:#4B3FC4}
@media (prefers-color-scheme:dark){:root{--fundo:#12102A;--sup:#1C1940;--texto:#F5F3FF;--suave:#C9C4EC;--prim:#FF8A65;--sobreprim:#1A0F0A;--borda:#7A73B8;--erro:#FF8A8A;--ok:#7FE0B0;--foco:#FFD166}}
*{box-sizing:border-box}body{margin:0;background:var(--fundo);color:var(--texto);overflow-wrap:break-word;font:1rem/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
.folha{max-width:640px;margin:0 auto;padding:24px 16px 48px}
h1{font-size:1.9rem;line-height:1.15;margin:.2em 0 .4em}h2{font-size:1.2rem;margin:1.5em 0 .5em}
.selo{display:inline-block;padding:2px 10px;border-radius:999px;border:1px solid var(--borda);color:var(--suave);font-size:.85rem}
.cartao{background:var(--sup);border:1px solid var(--borda);border-radius:18px;padding:18px;margin:16px 0}
.suave{color:var(--suave)}.erro{color:var(--erro);font-weight:600}.ok{color:var(--ok);font-weight:600}
label{display:block;font-weight:600;margin:14px 0 6px}input,textarea{width:100%;min-height:48px;padding:10px 12px;border-radius:12px;border:1px solid var(--borda);background:var(--sup);color:var(--texto);font-size:1rem}
textarea{min-height:96px;font-family:inherit;line-height:1.4;resize:vertical}
input:focus-visible,textarea:focus-visible,button:focus-visible,a:focus-visible{outline:3px solid var(--foco);outline-offset:2px}
.caixa{display:flex;gap:10px;align-items:flex-start;margin:16px 0}.caixa label{margin:0;font-weight:400}.caixa input{width:24px;min-height:24px;margin-top:2px}
button,.botao{display:inline-block;min-height:48px;padding:12px 20px;border:0;border-radius:14px;background:var(--prim);color:var(--sobreprim);font-weight:700;font-size:1rem;text-decoration:none;cursor:pointer}
.secundario{background:transparent;color:var(--texto);border:2px solid var(--prim)}
.acoes{display:flex;flex-direction:column;align-items:stretch;gap:12px;margin:16px 0}.acoes form{margin:0}.acoes .botao,.acoes button{width:100%;text-align:center}
.codigo{font-size:2rem;font-weight:800;letter-spacing:.12em;margin:.2em 0;user-select:all;overflow-wrap:anywhere}[hidden]{display:none!important}
.print{font-weight:700;font-size:1.15rem;border-left:4px solid var(--prim);padding:4px 12px;margin:16px 0}
.isca{position:absolute;left:-10000px;width:1px;height:1px;overflow:hidden}
.qr{background:#fff;padding:12px;border-radius:12px;display:inline-block}.qr svg{width:200px;height:200px}
.rodape{text-align:center;color:var(--suave);font-size:.85rem;padding:24px 16px}.rodape a{color:var(--suave)}
.aviso{border-width:2px}.documento{overflow-wrap:anywhere}blockquote{margin:16px 0;padding:4px 16px;border-left:4px solid var(--borda)}
.tabela{overflow-x:auto;margin:16px 0}table{border-collapse:collapse;width:100%;font-size:.95rem}th,td{border:1px solid var(--borda);padding:8px;text-align:left;vertical-align:top}
code{font-family:ui-monospace,Consolas,monospace;font-size:.9em}a{color:var(--texto)}
html{scrollbar-color:var(--borda) var(--fundo);scroll-behavior:smooth}
.folha.larga{max-width:920px}.estreita{max-width:608px}
.cartaz{text-align:center}.cartaz h1{font-size:2.4rem}.cartaz .grande{font-size:1.3rem;font-weight:700}.cartaz .qr svg{width:min(72vw,340px);height:min(72vw,340px)}
@media print{:root{--fundo:#fff;--sup:#fff;--texto:#000;--suave:#333;--borda:#999}body{background:#fff;color:#000}.rodape,.naoimprime{display:none!important}.folha{padding:0}.cartaz h1{font-size:3rem}.cartaz .grande{font-size:1.6rem}.cartaz .qr{padding:0}.cartaz .qr svg{width:12cm;height:12cm}}
.heroi{padding:16px 0 8px}.heroi h1{font-size:2.3rem}.chamada{font-size:1.15rem}
.grade{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px;margin:16px 0}.grade .cartao{margin:0}.grade p{margin:.3em 0 0}
h3{font-size:1.05rem;margin:0}.preco{font-size:1.5rem;font-weight:800}.passos{padding-left:1.3em}.passos li{margin:.5em 0}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}html{scroll-behavior:auto}}`

/** Lê o token do fragmento (#t=...) e preenche o formulário de cancelamento. */
export const SCRIPT_CANCELAR = `(function(){var m=location.hash.match(/t=([\\w-]+)/);var c=document.getElementById('token');if(m&&c){c.value=m[1];history.replaceState(null,'',location.pathname);}else{var a=document.getElementById('sem-token');if(a)a.hidden=false;}})();`

/**
 * "Copiar código" da página do link do código: o botão nasce escondido (sem
 * JavaScript, o código aparece em texto selecionável) e só aparece se o
 * navegador deixa copiar. O código vem do atributo, nunca é montado de entrada.
 * Um arquivo por idioma (`/publico/codigo.js`, `codigo.en.js`, `codigo.es.js`): os avisos vão
 * dentro do script, como texto (`textContent`).
 */
export function scriptCopiarCodigo(idioma: Idioma = IDIOMA_PADRAO): string {
  const { t } = tradutoresDaPagina(idioma)
  const copiado = JSON.stringify(t('Código copiado.'))
  const falhou = JSON.stringify(t('Não deu para copiar. Selecione o código e copie.'))
  return `(function(){var OK=${copiado};var FALHA=${falhou};var b=document.getElementById('copiar');var s=document.getElementById('copiado');if(!b)return;function avisar(t){if(s)s.textContent=t;}function plano(c){var t=document.createElement('textarea');t.value=c;t.setAttribute('readonly','');t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();var ok=false;try{ok=document.execCommand('copy');}catch(e){}document.body.removeChild(t);return ok;}b.hidden=false;b.addEventListener('click',function(){var c=b.getAttribute('data-codigo')||'';if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(c).then(function(){avisar(OK);},function(){avisar(plano(c)?OK:FALHA);});}else{avisar(plano(c)?OK:FALHA);}});})();`
}

/** O script de copiar em português (o de sempre). */
export const SCRIPT_COPIAR_CODIGO = scriptCopiarCodigo()

/** O caminho de um script público no idioma: `/publico/convite.js` em português, `convite.en.js`. */
export function scriptNoIdioma(nome: string, idioma: Idioma): string {
  return idioma === IDIOMA_PADRAO ? `/publico/${nome}.js` : `/publico/${nome}.${idioma}.js`
}
