import { readFileSync } from 'node:fs'
import type { FastifyInstance } from 'fastify'
import type { Config } from '../config.ts'

/**
 * O que faz o link virar cartão no WhatsApp e as páginas públicas serem achadas na busca: a imagem
 * de compartilhamento, o ícone, o `robots.txt` e o mapa do site. As imagens são desenhadas por
 * `scripts/apresentacao/imagem-de-compartilhar.ts` e não levam dado de igreja nem de pessoa.
 */

const imagem = (nome: string) => readFileSync(new URL(`./imagens/${nome}`, import.meta.url))

/** Só o que pode aparecer na busca. Convite, código e inscrição ficam de fora (`noindex`). */
export const PAGINAS_DO_MAPA = [
  '/',
  '/como-funciona',
  '/sobre',
  '/privacidade',
  '/termos',
  '/contrato',
  '/cookies',
  '/suporte',
  '/excluir-conta',
] as const

export function registrarCompartilhamentoEBusca(app: FastifyInstance, config: Config): void {
  const cartaz = imagem('compartilhar.jpg')
  const icone = imagem('icone.png')
  const endereco = (caminho: string) => new URL(caminho, config.URL_PUBLICA).toString()
  // Homologação e desenvolvimento nunca aparecem na busca.
  const naBusca = config.UJ_AMBIENTE === 'producao'

  const arquivos = [
    ['/publico/compartilhar.jpg', 'image/jpeg', cartaz],
    ['/publico/icone.png', 'image/png', icone],
    ['/favicon.ico', 'image/png', icone],
  ] as const
  for (const [caminho, tipo, conteudo] of arquivos) {
    app.get(caminho, async (_pedido, resposta) =>
      resposta
        .header('Content-Type', tipo)
        .header('Cache-Control', 'public, max-age=86400')
        .send(conteudo),
    )
  }

  app.get('/robots.txt', async (_pedido, resposta) =>
    resposta
      .header('Content-Type', 'text/plain; charset=utf-8')
      .send(
        naBusca
          ? `User-agent: *\nDisallow: /api/\n\nSitemap: ${endereco('/sitemap.xml')}\n`
          : 'User-agent: *\nDisallow: /\n',
      ),
  )

  if (!naBusca) return
  const mapa = PAGINAS_DO_MAPA.map((c) => `  <url><loc>${endereco(c)}</loc></url>`).join('\n')
  app.get('/sitemap.xml', async (_pedido, resposta) =>
    resposta
      .header('Content-Type', 'application/xml; charset=utf-8')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${mapa}\n</urlset>\n`,
      ),
  )
}
