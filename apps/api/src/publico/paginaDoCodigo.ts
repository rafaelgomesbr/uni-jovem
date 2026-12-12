import {
  ehCodigoDaComunidade,
  IDIOMAS,
  normalizarCodigoDaComunidade,
  type Idioma,
} from '@uj/dominio'
import type { FastifyInstance, FastifyReply } from 'fastify'
import type { Config } from '../config.ts'
import { idiomaDoPedido } from '../idiomas/traducao.ts'
import {
  cabecalhosDoIdioma,
  CSP_PUBLICA,
  html,
  pagina,
  scriptCopiarCodigo,
  scriptNoIdioma,
  tradutoresDaPagina,
} from './html.ts'
import { botoesDasLojas, ESQUEMA_DO_APP } from './paginaDoConvite.ts'

/**
 * Página pública do link do código da comunidade: `GET /entrar/:codigo`
 * (D58). É o que o link compartilhado em "Código da comunidade" abre quando o
 * app não captura o link (app não instalado, ou aberto de dentro de outro app).
 * Com o app instalado, o sistema abre o app direto (link universal / App Link)
 * e esta página nem aparece.
 *
 * Decisão de privacidade: a página NÃO consulta o banco. Só confere o formato
 * do código (8 símbolos do alfabeto). Assim ela não revela o nome da
 * comunidade nem diz se o código existe ou foi trocado (nada de enumeração por
 * força bruta); quem decide é a API, depois do login, em "Tenho um código".
 *
 * ADR 0012 (01/12/2026): a página também leva às lojas. Ao tocar numa loja, o link do código vai
 * para a área de transferência (o app recém-instalado o lê em "Usar o convite"). Ele NÃO vai no
 * referenciador do Google Play: o Google veria um código que vale para muita gente e não vence, e
 * a página, sem banco, não tem como saber se a comunidade aceita entrada por código.
 */

/** "XPHVYHFS" vira "XPHV YHFS": mais fácil de ler em voz alta e de conferir. */
export function codigoLegivel(codigo: string): string {
  return `${codigo.slice(0, 4)} ${codigo.slice(4)}`
}

/** O código do caminho, normalizado, ou `null` se não tiver o formato certo. */
export function codigoDoCaminho(bruto: string): string | null {
  // Teto antes de normalizar: o que passa disso nunca é um código.
  if (bruto.length > 40) return null
  const codigo = normalizarCodigoDaComunidade(bruto)
  return ehCodigoDaComunidade(codigo) ? codigo : null
}

/** O código do QR da parede: 16 bytes aleatórios em base64url (22 letras, D123). */
export function ehCodigoDoQrDaParede(bruto: string): boolean {
  return /^[A-Za-z0-9_-]{22}$/.test(bruto)
}

export function registrarPaginaDoCodigo(app: FastifyInstance, o: { config: Config }): void {
  const ambiente = o.config.UJ_AMBIENTE
  const esquema = ESQUEMA_DO_APP[ambiente]

  function responder(r: FastifyReply, idioma: Idioma, status: number, conteudo: string) {
    return r
      .code(status)
      .header('Content-Type', 'text/html; charset=utf-8')
      .header('Content-Security-Policy', CSP_PUBLICA)
      .header('X-Robots-Tag', 'noindex, nofollow')
      .headers(cabecalhosDoIdioma(idioma))
      .send(conteudo)
  }

  // Um arquivo por idioma: os avisos de "copiado" vão dentro do script.
  for (const idioma of IDIOMAS) {
    const corpoDoScript = scriptCopiarCodigo(idioma)
    app.get(scriptNoIdioma('codigo', idioma), async (_p, r) =>
      r
        .header('Content-Type', 'text/javascript; charset=utf-8')
        .header('Cache-Control', 'public, max-age=3600')
        .send(corpoDoScript),
    )
  }

  /**
   * QR da parede do ministério (D123): `GET /entrar/m/:codigo`, dentro do mesmo caminho do link
   * do código (já capturado pelo app no iOS e no Android). Como a página do código, não consulta
   * o banco: só confere o formato. Quem decide é a API, no app, depois do login.
   */
  app.get('/entrar/m/:codigo', async (pedido, resposta) => {
    const idioma = idiomaDoPedido(pedido)
    const { t, tx } = tradutoresDaPagina(idioma)
    const bruto = (pedido.params as { codigo: string }).codigo
    if (!ehCodigoDoQrDaParede(bruto)) {
      return responder(
        resposta,
        idioma,
        404,
        pagina(
          html`<h1>${tx('QR não reconhecido')}</h1>
            <p class="suave">${tx('Confira o cartaz com a liderança do ministério.')}</p>
            <p><a class="botao" href="/">${tx('Ir para o início')}</a></p>`,
          { titulo: t('QR não reconhecido'), idioma },
        ),
      )
    }
    return responder(
      resposta,
      idioma,
      200,
      pagina(
        html`<h1>${tx('Pedir para entrar num ministério')}</h1>
          <p>
            ${tx(
              'Você leu o QR de um ministério da igreja. Abra no app para pedir para entrar. A liderança recebe o seu pedido e responde.',
            )}
          </p>
          <div class="acoes">
            <a class="botao" href="${esquema}://entrar/m/${bruto}">${tx('Abrir no app')}</a>
            ${botoesDasLojas(ambiente, { primario: false, idioma })}
            <a class="botao secundario" href="/app/entrar/m/${bruto}"
              >${tx('Continuar no navegador')}</a
            >
          </div>
          <p class="suave">
            ${tx(
              'Ainda não tem o app? Baixe pela loja do seu celular e leia o QR de novo. Ou use "Continuar no navegador".',
            )}
          </p>`,
        {
          titulo: t('Pedir para entrar num ministério'),
          descricao: t('Peça para entrar num ministério da igreja no {{app}}.'),
          scripts: ['/publico/lojas.js'],
          idioma,
        },
      ),
    )
  })

  app.get('/entrar/:codigo', async (pedido, resposta) => {
    const idioma = idiomaDoPedido(pedido)
    const { t, tx } = tradutoresDaPagina(idioma)
    const codigo = codigoDoCaminho((pedido.params as { codigo: string }).codigo)
    if (!codigo) {
      return responder(
        resposta,
        idioma,
        404,
        pagina(
          html`<h1>${tx('Código não reconhecido')}</h1>
            <p class="suave">
              ${tx(
                'Confira o link com quem compartilhou. O código tem 8 letras e números, como ABCD 2345.',
              )}
            </p>
            <p><a class="botao" href="/">${tx('Ir para o início')}</a></p>`,
          { titulo: t('Código não reconhecido'), idioma },
        ),
      )
    }
    const link = new URL(`/entrar/${codigo}`, o.config.URL_PUBLICA).toString()
    return responder(
      resposta,
      idioma,
      200,
      pagina(
        html`<h1>${tx('Você foi convidado(a) para uma comunidade no {{app}}')}</h1>
          <div class="cartao">
            <p class="suave">${tx('Código da comunidade')}</p>
            <p
              class="codigo"
              id="codigo-legivel"
              aria-label="${t('Código: {{codigo}}', { codigo: [...codigo].join(' ') })}"
            >
              ${codigoLegivel(codigo)}
            </p>
            <p class="suave">
              ${tx(
                'Quem tem o código pode entrar ou pedir para entrar, conforme a forma de entrada que a liderança escolheu.',
              )}
            </p>
          </div>
          <div class="acoes">
            <a class="botao" href="${esquema}://entrar/${codigo}">${tx('Abrir no app')}</a>
            ${botoesDasLojas(ambiente, { copiar: link, primario: false, idioma })}
            <a class="botao secundario" href="/app/tenho-um-codigo?codigo=${codigo}"
              >${tx('Continuar no navegador')}</a
            >
            <button type="button" class="secundario" id="copiar" data-codigo="${codigo}" hidden>
              ${tx('Copiar código')}
            </button>
          </div>
          <p
            id="copiado"
            class="ok"
            role="status"
            data-aviso="${t(
              'Copiamos o código. Depois de instalar, abra o app e toque em "Usar o convite".',
            )}"
          ></p>
          <p class="suave">
            ${tx(
              'Com o app instalado, toque em "Abrir no app". Ainda não tem? Baixe pela loja do seu celular e, depois de instalar, toque em "Usar o convite". Se o app não abrir, use "Continuar no navegador".',
            )}
          </p>`,
        {
          titulo: t('Convite para uma comunidade no {{app}}'),
          descricao: t('Entre numa comunidade no {{app}} com um código.'),
          scripts: [scriptNoIdioma('codigo', idioma), '/publico/lojas.js'],
          idioma,
        },
      ),
    )
  })
}
