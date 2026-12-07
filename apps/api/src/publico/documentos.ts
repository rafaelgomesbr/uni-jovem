import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { NOME_DO_APP, type Idioma } from '@uj/dominio'
import type { FastifyInstance, FastifyReply } from 'fastify'
import type { Ambiente, Config } from '../config.ts'
import { registrarCompartilhamentoEBusca } from './compartilhar.ts'
import { idiomaDoPedido } from '../idiomas/traducao.ts'
import {
  cabecalhosDoIdioma,
  comTrechos,
  CSP_PUBLICA,
  definirEnderecoDoSite,
  html,
  pagina,
  Seguro,
  tradutoresDaPagina,
} from './html.ts'
import { registrarPaginaDoCodigo } from './paginaDoCodigo.ts'
import { registrarPaginasDeInstalacao } from './paginaDoConvite.ts'
import { markdownParaHtml, semAnexos, semNotasInternas } from './markdown.ts'

/**
 * Páginas públicas de política e suporte, renderizadas no servidor a partir
 * dos rascunhos de `docs/privacidade/` (fonte única: o texto da página é o do
 * documento), sem as notas internas e sem o anexo para o advogado. Todas levam
 * um aviso visível de rascunho enquanto a revisão jurídica (PH-11) não vier.
 *
 * Também os arquivos de associação de domínio (links universais e App Links).
 */

export const PASTA_DOS_DOCUMENTOS = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'docs',
  'privacidade',
)

/**
 * O app de cada ambiente (time iOS 8DVJ2U5ZKX). Cada domínio associa SÓ o seu
 * app: o de homologação nunca recebe links nem senhas salvas (webcredentials)
 * do domínio de produção, e o contrário também não. Desenvolvimento usa o app
 * de homologação (apps/app/app.config.ts).
 */
const PACOTE_DO_AMBIENTE: Record<Ambiente, string> = {
  producao: 'com.solerte.unijovem',
  homologacao: 'com.solerte.unijovem.hml',
  desenvolvimento: 'com.solerte.unijovem.hml',
}

export function appIdsIos(ambiente: Ambiente): string[] {
  return [`8DVJ2U5ZKX.${PACOTE_DO_AMBIENTE[ambiente]}`]
}

export function pacotesAndroid(ambiente: Ambiente): string[] {
  return [PACOTE_DO_AMBIENTE[ambiente]]
}

function avisoDeRascunho(idioma: Idioma): Seguro {
  const { tx } = tradutoresDaPagina(idioma)
  return html`<div class="cartao aviso" role="note">
    <p>
      <strong>${tx('Rascunho em revisão jurídica.')}</strong>
      ${tx('Este texto ainda pode mudar e não substitui a versão final.')}
    </p>
  </div>`
}

/**
 * Os documentos legais só existem em português (`docs/privacidade/`): em inglês e espanhol, a
 * página avisa, e o trecho do documento leva `lang="pt-BR"` (o leitor de tela lê com a voz certa).
 */
function soEmPortugues(idioma: Idioma): Seguro | '' {
  if (idioma === 'pt-BR') return ''
  const { tx } = tradutoresDaPagina(idioma)
  return html`<p class="suave">${tx('Este documento está disponível só em português.')}</p>`
}

/**
 * Marcador de dado que só o dono pode informar (PH-11, contato de suporte).
 * Página pública com ele não vai para produção: a partida recusa
 * (`conferirPaginasPublicas`) e o teste `paginas-publicas` reprova.
 */
export const MARCADOR_PENDENTE = '[PREENCHER'

/** Todas as páginas públicas institucionais e legais, na ordem em que aparecem no rodapé. */
export const PAGINAS_PUBLICAS = ['/', '/privacidade', '/termos', '/suporte', '/excluir-conta']

export interface PaginaPendente {
  caminho: string
  /** Status da resposta: diferente de 200 é página fora do ar (ex.: documento ausente). */
  status: number
  ocorrencias: number
}

/** Páginas públicas que ainda mostram o marcador ou não respondem 200 (só as com problema). */
export async function marcadoresPendentes(
  app: Pick<FastifyInstance, 'inject'>,
): Promise<PaginaPendente[]> {
  const achados: PaginaPendente[] = []
  for (const caminho of PAGINAS_PUBLICAS) {
    const r = await app.inject({ method: 'GET', url: caminho })
    const ocorrencias = r.body.split(MARCADOR_PENDENTE).length - 1
    if (ocorrencias > 0 || r.statusCode !== 200) {
      achados.push({ caminho, status: r.statusCode, ocorrencias })
    }
  }
  return achados
}

/**
 * Na partida: em produção, página pública com [PREENCHER] (ou fora do ar)
 * impede a subida (lança, com a lista); fora dela, só devolve o aviso para o log.
 */
export async function conferirPaginasPublicas(
  app: Pick<FastifyInstance, 'inject'>,
  ambiente: Ambiente,
): Promise<string | null> {
  const pendentes = await marcadoresPendentes(app)
  if (pendentes.length === 0) return null
  const lista = pendentes
    .map((p) =>
      p.status === 200
        ? `${p.caminho} (${p.ocorrencias} marcador(es))`
        : `${p.caminho} (${p.status})`,
    )
    .join(', ')
  const mensagem = `Páginas públicas incompletas ou fora do ar (${MARCADOR_PENDENTE}]): ${lista}. Os dados vêm do dono (PH-11).`
  if (ambiente === 'producao') throw new Error(mensagem)
  return mensagem
}

function lerDocumento(pasta: string, arquivo: string): string | null {
  try {
    return readFileSync(join(pasta, arquivo), 'utf8')
  } catch {
    return null
  }
}

/** Corpo do documento: sem o título (vira o h1), sem o cabeçalho de rascunho e sem notas. */
function corpoDoDocumento(md: string): { titulo: string; corpo: string } {
  const linhas = semAnexos(md).split(/\r?\n/)
  const indiceTitulo = linhas.findIndex((l) => /^#\s+/.test(l))
  const titulo = indiceTitulo >= 0 ? linhas[indiceTitulo]!.replace(/^#\s+/, '') : ''
  let i = indiceTitulo + 1
  while (i < linhas.length && !linhas[i]!.trim()) i++
  // O bloco de citação logo abaixo do título é o cabeçalho interno do rascunho.
  while (i < linhas.length && linhas[i]!.trim().startsWith('>')) i++
  return { titulo, corpo: semNotasInternas(linhas.slice(i).join('\n')) }
}

/** O conteúdo da página `/excluir-conta` é a citação da seção 10 de exclusao-de-conta.md. */
export function conteudoDaPaginaDeExclusao(md: string): string {
  const linhas = md.split(/\r?\n/)
  const inicio = linhas.findIndex((l) => /Conteúdo da página \(rascunho\)/.test(l))
  if (inicio < 0) return ''
  let i = inicio + 1
  while (i < linhas.length && !linhas[i]!.trim()) i++
  const bloco: string[] = []
  while (i < linhas.length && linhas[i]!.trim().startsWith('>')) {
    bloco.push(linhas[i++]!.trim().replace(/^>\s?/, ''))
  }
  return semNotasInternas(bloco.join('\n'))
}

export function registrarDocumentosPublicos(
  app: FastifyInstance,
  o: { config: Config; pasta?: string },
): void {
  const pasta = o.pasta ?? PASTA_DOS_DOCUMENTOS

  definirEnderecoDoSite(o.config.URL_PUBLICA)
  registrarCompartilhamentoEBusca(app, o.config)

  // Link do código da comunidade (D58): `/entrar/:codigo`, sem consultar o banco.
  registrarPaginaDoCodigo(app, { config: o.config })
  registrarPaginasDeInstalacao(app, { config: o.config })

  function responder(r: FastifyReply, idioma: Idioma, status: number, conteudo: string) {
    // Estas páginas podem ser indexadas: o Google Play precisa alcançar /excluir-conta.
    return r
      .code(status)
      .header('Content-Type', 'text/html; charset=utf-8')
      .header('Content-Security-Policy', CSP_PUBLICA)
      .headers(cabecalhosDoIdioma(idioma))
      .send(conteudo)
  }

  function indisponivel(r: FastifyReply, idioma: Idioma, titulo: string) {
    const { tx } = tradutoresDaPagina(idioma)
    return responder(
      r,
      idioma,
      503,
      pagina(
        html`<h1>${titulo}</h1>
          <p>
            ${tx('Esta página está temporariamente indisponível. Tente de novo em alguns minutos.')}
          </p>`,
        { titulo, indexavel: false, idioma },
      ),
    )
  }

  // Página inicial do domínio: quem chega pelo navegador (ou pela revisão das
  // lojas) vê o que é o app, como entrar (ADR 0007: conta aberta) e os links legais.
  app.get('/', async (pedido, resposta) => {
    const idioma = idiomaDoPedido(pedido)
    const { t, tx } = tradutoresDaPagina(idioma)
    return responder(
      resposta,
      idioma,
      200,
      pagina(
        html`<h1>${NOME_DO_APP}</h1>
          <p>
            ${tx(
              'Organização da liderança jovem da sua comunidade: eventos, escalas, inscrições, avisos e pedidos de oração num só lugar.',
            )}
          </p>
          <div class="cartao">
            <h2>${tx('Como entrar')}</h2>
            <p>
              ${tx(
                'Crie sua conta com e-mail, Google ou Apple (16 anos ou mais). Depois, entre na sua comunidade com o código que a liderança passar, peça para entrar pela busca ou crie uma comunidade nova.',
              )}
            </p>
            <p><a class="botao" href="/app">${tx('Abrir o {{app}} na web')}</a></p>
          </div>
          ${
            // A página é estática e só existe na produção (`publicar-como-funciona.sh`).
            o.config.UJ_AMBIENTE === 'producao'
              ? html`<p><a href="/como-funciona">${tx('Ver como o {{app}} funciona')}</a></p>`
              : ''
          }
          <h2>${tx('Informações')}</h2>
          <ul>
            <li><a href="/privacidade">${tx('Política de Privacidade')}</a></li>
            <li><a href="/termos">${tx('Termos de Uso')}</a></li>
            <li><a href="/suporte">${tx('Suporte')}</a></li>
            <li><a href="/excluir-conta">${tx('Como excluir sua conta')}</a></li>
          </ul>`,
        {
          titulo: t('{{app}}: ministérios e encontros da igreja'),
          descricao: t(
            'Organize ministérios, encontros, escalas, avisos e pedidos de oração da sua igreja no celular.',
          ),
          urlCanonica: new URL('/', o.config.URL_PUBLICA).toString(),
          indexavel: true,
          idioma,
        },
      ),
    )
  })

  const documentos = [
    ['/privacidade', 'politica-de-privacidade.md', 'Política de Privacidade'],
    ['/termos', 'termos-de-uso.md', 'Termos de Uso'],
  ] as const
  for (const [caminho, arquivo, chaveDoTitulo] of documentos) {
    app.get(caminho, async (pedido, resposta) => {
      const idioma = idiomaDoPedido(pedido)
      const { t } = tradutoresDaPagina(idioma)
      const padrao = t(chaveDoTitulo)
      const md = lerDocumento(pasta, arquivo)
      if (!md) return indisponivel(resposta, idioma, padrao)
      const { titulo, corpo } = corpoDoDocumento(md)
      // `/termos#administrador`: o Termo do Administrador da Comunidade (TC-16,
      // ADR 0007) vem logo depois dos Termos de Uso. Opcional: sem o arquivo, a
      // página continua com os Termos.
      const termoDoAdmin =
        caminho === '/termos' ? lerDocumento(pasta, 'termo-do-administrador.md') : null
      const anexo = termoDoAdmin ? corpoDoDocumento(termoDoAdmin) : null
      return responder(
        resposta,
        idioma,
        200,
        pagina(
          html`<h1 lang="pt-BR">${titulo || padrao}</h1>
            ${avisoDeRascunho(idioma)} ${soEmPortugues(idioma)}
            <div class="documento" lang="pt-BR">${new Seguro(markdownParaHtml(corpo))}</div>
            ${
              anexo
                ? html`<h2 id="administrador" lang="pt-BR">
                      ${anexo.titulo || 'Termo do Administrador'}
                    </h2>
                    <div class="documento" lang="pt-BR">
                      ${new Seguro(markdownParaHtml(anexo.corpo))}
                    </div>`
                : ''
            }`,
          {
            titulo: `${titulo || padrao}`,
            descricao: t('{{documento}} do {{app}} (rascunho em revisão).', { documento: padrao }),
            urlCanonica: new URL(caminho, o.config.URL_PUBLICA).toString(),
            indexavel: true,
            idioma,
          },
        ),
      )
    })
  }

  app.get('/excluir-conta', async (pedido, resposta) => {
    const idioma = idiomaDoPedido(pedido)
    const { t, tx } = tradutoresDaPagina(idioma)
    const md = lerDocumento(pasta, 'exclusao-de-conta.md')
    const conteudo = md ? conteudoDaPaginaDeExclusao(md) : ''
    if (!conteudo) return indisponivel(resposta, idioma, t('Excluir sua conta'))
    return responder(
      resposta,
      idioma,
      200,
      pagina(
        html`${avisoDeRascunho(idioma)} ${soEmPortugues(idioma)}
          <div class="documento" lang="pt-BR">${new Seguro(markdownParaHtml(conteudo))}</div>
          <p><a href="/suporte">${tx('Precisa de ajuda? Fale com o suporte')}</a>.</p>`,
        {
          titulo: t('Excluir sua conta do {{app}}'),
          descricao: t('Como excluir sua conta do {{app}} e o que acontece com seus dados.'),
          urlCanonica: new URL('/excluir-conta', o.config.URL_PUBLICA).toString(),
          indexavel: true,
          idioma,
        },
      ),
    )
  })

  app.get('/suporte', async (pedido, resposta) => {
    const idioma = idiomaDoPedido(pedido)
    const { t, tx } = tradutoresDaPagina(idioma)
    const email = o.config.SUPORTE_EMAIL
    const contato = email
      ? html`<a href="mailto:${email}">${email}</a>`
      : html`[PREENCHER: e-mail de suporte]`
    const termo = html`<a href="/termos#administrador">${tx('Termo do Administrador')}</a>`
    return responder(
      resposta,
      idioma,
      200,
      pagina(
        html`<h1>${tx('Suporte do {{app}}')}</h1>
          ${avisoDeRascunho(idioma)}
          <h2>${tx('Como pedir ajuda')}</h2>
          <p>
            ${tx(
              'Para dúvidas sobre eventos, escalas ou convites, fale primeiro com a liderança da sua comunidade: ela administra os convites, os papéis e a programação.',
            )}
          </p>
          <p>
            ${comTrechos(
              t(
                'Para problemas no aplicativo, na sua conta ou nos seus dados, escreva para {{contato}}. Conte o que aconteceu, em qual aparelho e, se puder, o horário. Nunca envie a sua senha nem o código do autenticador: a equipe do {{app}} não pede essas informações.',
              ),
              { contato },
            )}
          </p>
          <h2>${tx('Como criar uma comunidade')}</h2>
          <p>
            ${comTrechos(
              t(
                'Qualquer pessoa com 18 anos ou mais e com o e-mail confirmado cria uma comunidade no app, em "Criar comunidade", e passa a administrá-la depois de aceitar o {{termo}}. A comunidade nova tem até 30 pessoas e não publica página aberta de evento até ser verificada pela equipe do {{app}}.',
              ),
              { termo },
            )}
          </p>
          <h2>${tx('Como denunciar uma comunidade')}</h2>
          <p>
            ${tx(
              'Viu uma comunidade falsa, um golpe, conteúdo ofensivo, alguém com menos de 16 anos ou risco a um menor? No app, abra a comunidade pela busca ou, se você participa dela, vá em Perfil, Mais opções, e toque em "Denunciar comunidade". A denúncia vai para a equipe do {{app}}, não para a liderança da comunidade. Em caso de risco imediato, procure também as autoridades.',
            )}
          </p>
          <h2>${tx('Esqueceu a senha?')}</h2>
          <p>
            ${tx(
              'Na tela de entrada do app, toque em "Esqueci a senha" e siga o link enviado ao seu e-mail.',
            )}
          </p>
          <h2>${tx('Seus dados')}</h2>
          <ul>
            <li><a href="/privacidade">${tx('Política de Privacidade')}</a></li>
            <li><a href="/termos">${tx('Termos de Uso')}</a></li>
            <li><a href="/excluir-conta">${tx('Como excluir sua conta')}</a></li>
          </ul>
          <p>
            ${tx(
              'No app, em Perfil, você também pode exportar uma cópia dos seus dados e excluir a conta.',
            )}
          </p>`,
        {
          titulo: t('Suporte do {{app}}'),
          descricao: t('Como pedir ajuda no {{app}}.'),
          urlCanonica: new URL('/suporte', o.config.URL_PUBLICA).toString(),
          indexavel: true,
          idioma,
        },
      ),
    )
  })

  // ---------------------------------------------------------------- associação de domínio

  // Links universais do iOS: o convite (o token vai no fragmento, que o
  // sistema não envia a ninguém) e as rotas do app na web.
  const appIds = appIdsIos(o.config.UJ_AMBIENTE)
  app.get('/.well-known/apple-app-site-association', async (_pedido, resposta) =>
    resposta.header('Content-Type', 'application/json').send({
      applinks: {
        details: [
          {
            appIDs: appIds,
            components: [{ '/': '/convite*' }, { '/': '/entrar/*' }, { '/': '/app/*' }],
          },
        ],
      },
      webcredentials: { apps: appIds },
    }),
  )

  // App Links do Android. Sem impressão configurada, a lista vai vazia (nenhum
  // app é verificado, o link abre no navegador). O assetlinks vale para o
  // domínio inteiro: os caminhos (/convite, /entrar/*, /app/*) ficam no
  // intent-filter do app (o formato do assetlinks não tem caminho).
  app.get('/.well-known/assetlinks.json', async (_pedido, resposta) => {
    const impressoes = o.config.ANDROID_SHA256_IMPRESSOES
    return resposta.header('Content-Type', 'application/json').send(
      impressoes.length === 0
        ? []
        : pacotesAndroid(o.config.UJ_AMBIENTE).map((pacote) => ({
            relation: ['delegate_permission/common.handle_all_urls'],
            target: {
              namespace: 'android_app',
              package_name: pacote,
              sha256_cert_fingerprints: impressoes,
            },
          })),
    )
  })
}
