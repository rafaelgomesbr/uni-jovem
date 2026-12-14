import type { Idioma } from '@uj/dominio'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type pg from 'pg'
import QRCode from 'qrcode'
import { z } from 'zod'
import { gerarToken, hashDeToken } from '../autenticacao/cripto.ts'
import { Limitador, truncarIp } from '../autenticacao/limitador.ts'
import type { Config } from '../config.ts'
import { idiomaDoPedido, idiomaDoSite } from '../idiomas/traducao.ts'
import {
  cabecalhosDoIdioma,
  CSP_PUBLICA,
  ESTILO,
  Seguro,
  SCRIPT_CANCELAR,
  html,
  pagina,
  tradutoresDaPagina,
} from './html.ts'
import { dataPorExtenso, normalizarTelefone, verificarTurnstile } from './apoio.ts'
import {
  CAMPOS_DO_PEDIDO_DE_ACESSO,
  paginaDoPedidoDeAcesso,
  paginaDoPedidoRecebido,
  type ValoresDoPedidoDeAcesso,
} from './paginaInicial.ts'
import { VERSAO_DO_TEXTO } from '../privacidade/consentimentos.ts'

/**
 * Páginas públicas de evento (F12): `/e/:idPublico`, inscrição, confirmação e
 * cancelamento. Renderizadas no servidor (prévia correta no WhatsApp,
 * funcionam sem JavaScript). Só falam com as funções públicas do banco
 * (`uj.evento_publico`, `uj.inscrever_publico`, `uj.cancelar_inscricao_publica`):
 * nada interno, nenhuma lista de participantes.
 *
 * Idioma (D102): o do navegador (`Accept-Language`). O que a organização escreveu (título,
 * descrição, local, categoria, motivo) fica como foi escrito.
 */

interface EventoPublico {
  titulo: string
  descricao: string | null
  categoria: string
  inicio: Date
  duracao_min: number
  fuso: string
  status: string
  motivo_status: string | null
  informacoes_uteis: string | null
  local_nome: string | null
  local_tipo: string | null
  local_endereco: string | null
  local_latitude: number | null
  local_longitude: number | null
  comunidade_nome: string
  comunidade_cor: string
  capacidade: number | null
  vagas_restantes: number | null
  lista_de_espera: boolean
  inscricoes_abertas: boolean
  retencao_dias: number
  com_inscricao: boolean
}

const idPublico = z.string().regex(/^[0-9a-f]{32}$/)

export interface OpcoesPublicas {
  config: Config
  api: pg.Pool
  chaveDoSiteTurnstile?: string
  fatorDeLimitePorIp?: number
  buscar?: typeof fetch
  /** Avisa o dono de um pedido de acesso novo (e-mail sem dado de quem pediu). */
  avisarPedidoDeAcesso?: (origem: 'site' | 'app') => void
}

function responder(r: FastifyReply, status: number, conteudo: string) {
  return r
    .code(status)
    .header('Content-Type', 'text/html; charset=utf-8')
    .header('Content-Security-Policy', CSP_PUBLICA)
    .header('X-Robots-Tag', 'noindex, nofollow')
    .send(conteudo)
}

function naoEncontrado(r: FastifyReply, idioma: Idioma) {
  const { t, tx } = tradutoresDaPagina(idioma)
  return responder(
    r,
    404,
    pagina(
      html`<h1>${tx('Evento não encontrado')}</h1>
        <p class="suave">
          ${tx(
            'Confira o link com quem compartilhou. Ele pode ter sido digitado errado ou o evento não está mais disponível.',
          )}
        </p>`,
      { titulo: t('Evento não encontrado'), idioma },
    ),
  )
}

/** Teto de inscrições ativas por WhatsApp num evento (UJ036, migração 0021). */
export const TETO_POR_WHATSAPP = 10

/**
 * Resumo para a pessoa mandar ao próprio WhatsApp: evento, código e o link de
 * cancelamento. Sem nome, telefone nem e-mail (a conversa pode ser
 * encaminhada, e o nome junto do evento de igreja é dado sensível).
 */
function textoParaWhatsapp(
  e: { titulo: string; inicio: Date; fuso: string; local_nome: string | null },
  codigo: string,
  cancelar: string,
  idioma: Idioma,
): string {
  const { t } = tradutoresDaPagina(idioma)
  return [
    t('Inscrição: {{titulo}}', { titulo: e.titulo }),
    `${dataPorExtenso(e.inicio, e.fuso, idioma)}${e.local_nome ? `, ${e.local_nome}` : ''}`,
    t('Código de entrada: {{codigo}}', { codigo }),
    t('Para ver o QR de novo, cancelar ou apagar os dados: {{link}}', { link: cancelar }),
  ].join('\n')
}

/**
 * Pico maior que o pool de conexões: o pedido esperou uma conexão livre além
 * do limite. Nada foi gravado; é caso de "tente de novo", não de erro interno.
 */
function ehFilaDoBancoEsgotada(erro: unknown): boolean {
  const mensagem = erro instanceof Error ? erro.message : ''
  return (
    mensagem.includes('timeout exceeded when trying to connect') ||
    mensagem.includes('Connection terminated due to connection timeout')
  )
}

/** "Inscrever outra pessoa": volta ao formulário com o mesmo contato, sem pôr nada na URL. */
function botaoOutraPessoa(id: string, telefone: string, email: string, idioma: Idioma): Seguro {
  const { tx } = tradutoresDaPagina(idioma)
  return html`<form method="post" action="/e/${id}/outra">
    <input type="hidden" name="telefone" value="${telefone}" />
    <input type="hidden" name="email" value="${email}" />
    <button type="submit" class="secundario">${tx('Inscrever outra pessoa')}</button>
  </form>`
}

async function cartaoDoCodigo(
  e: { titulo: string; inicio: Date; fuso: string },
  estado: string | null,
  codigo: string,
  idioma: Idioma,
): Promise<Seguro> {
  const { t, tx } = tradutoresDaPagina(idioma)
  const qr = await QRCode.toString(codigo, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
  return html`<div class="cartao">
    <p><strong>${e.titulo}</strong><br />${dataPorExtenso(e.inicio, e.fuso, idioma)}</p>
    ${estado === 'espera' ? html`<p>${tx('Se abrir uma vaga, sua inscrição passa a confirmada automaticamente.')}</p>` : ''}
    <p>${tx('Na entrada, mostre este código:')}</p>
    <div class="qr" role="img" aria-label="${t('Código de entrada {{codigo}}', { codigo })}">
      ${new Seguro(qr)}
    </div>
    <p>${tx('Código:')} <strong>${codigo}</strong></p>
  </div>`
}

export function registrarPaginasPublicas(app: FastifyInstance, o: OpcoesPublicas): void {
  const fator = o.fatorDeLimitePorIp ?? 1
  const limInscricaoIp = new Limitador(10 * fator, 60 * 60_000)
  const limInscricaoEvento = new Limitador(300, 60 * 60_000)
  const limCancelarIp = new Limitador(20 * fator, 60 * 60_000)
  const limAcessoIp = new Limitador(5 * fator, 60 * 60_000)

  async function lerEvento(id: string): Promise<EventoPublico | undefined> {
    return (await o.api.query<EventoPublico>('select * from uj.evento_publico($1)', [id])).rows[0]
  }

  const urlDoEvento = (id: string) => new URL(`/e/${id}`, o.config.URL_PUBLICA).toString()

  function detalhes(e: EventoPublico, idioma: Idioma): Seguro {
    const { t, tx } = tradutoresDaPagina(idioma)
    const quando = dataPorExtenso(e.inicio, e.fuso, idioma)
    const mapa =
      e.local_latitude !== null && e.local_longitude !== null
        ? `https://www.openstreetmap.org/?mlat=${e.local_latitude}&mlon=${e.local_longitude}#map=17/${e.local_latitude}/${e.local_longitude}`
        : null
    return html` <p>
        <span class="selo">${e.categoria}</span> <span class="suave">${e.comunidade_nome}</span>
      </p>
      <h1>${e.titulo}</h1>
      ${e.status === 'cancelado' ? html`<p class="erro">${tx('Este evento foi cancelado.')}${e.motivo_status ? ` ${e.motivo_status}` : ''}</p>` : ''}
      ${e.status === 'adiado' ? html`<p class="erro">${tx('Este evento foi adiado.')}${e.motivo_status ? ` ${e.motivo_status}` : ''}</p>` : ''}
      <div class="cartao">
        <p><strong>${tx('Quando:')}</strong> ${quando} (${e.duracao_min} min)</p>
        ${e.local_nome ? html`<p><strong>${tx('Onde:')}</strong> ${e.local_nome}${e.local_endereco ? html`, ${e.local_endereco}` : ''}</p>` : ''}
        ${mapa ? html`<p><a href="${mapa}" rel="noopener noreferrer">${tx('Ver no mapa')}</a></p>` : ''}
        ${e.capacidade !== null ? html`<p><strong>${tx('Vagas:')}</strong> ${t('{{restantes}} de {{capacidade}}', { restantes: e.vagas_restantes ?? 0, capacidade: e.capacidade })}${e.vagas_restantes === 0 && e.lista_de_espera ? ` ${t('(lista de espera aberta)')}` : ''}</p>` : ''}
      </div>
      ${e.descricao ? html`<p>${e.descricao}</p>` : ''}
      ${
        e.informacoes_uteis
          ? html`<h2>${tx('Informações úteis')}</h2>
              <p>${e.informacoes_uteis}</p>`
          : ''
      }`
  }

  function formulario(
    id: string,
    e: EventoPublico,
    idioma: Idioma,
    erro?: string,
    valores: Record<string, string> = {},
    aviso?: string,
  ): Seguro {
    // Encontro sem inscrição: a página é só o convite, sem falar de inscrição encerrada.
    if (!e.com_inscricao) return html``
    const { t, tx } = tradutoresDaPagina(idioma)
    if (!e.inscricoes_abertas) {
      return html`<div class="cartao">
        <p class="suave">${tx('As inscrições para este evento estão encerradas.')}</p>
      </div>`
    }
    if (e.vagas_restantes === 0 && !e.lista_de_espera) {
      return html`<div class="cartao"><p class="suave">${tx('As vagas acabaram.')}</p></div>`
    }
    const privacidade = html`<a href="/privacidade#inscricao"
      >${tx('Saiba mais sobre a privacidade')}</a
    >`
    return html` <h2 id="inscricao">${tx('Inscrição')}</h2>
      ${erro ? html`<p class="erro" role="alert">${erro}</p>` : ''}
      ${aviso ? html`<p class="ok" role="status">${aviso}</p>` : ''}
      <form method="post" action="/e/${id}/inscricao" class="cartao" novalidate>
        <label for="nome">${tx('Nome de quem vai participar')}</label>
        <input
          id="nome"
          name="nome"
          autocomplete="name"
          required
          maxlength="120"
          value="${valores['nome'] ?? ''}"
        />
        <label for="telefone">WhatsApp</label>
        <input
          id="telefone"
          name="telefone"
          type="tel"
          autocomplete="tel"
          inputmode="tel"
          required
          placeholder="(11) 91234-5678"
          value="${valores['telefone'] ?? ''}"
        />
        <label for="email">${tx('E-mail')} <span class="suave">${tx('(opcional)')}</span></label>
        <input
          id="email"
          name="email"
          type="email"
          autocomplete="email"
          maxlength="254"
          value="${valores['email'] ?? ''}"
        />
        <div class="isca" aria-hidden="true">
          <label for="site">${tx('Não preencha')}</label
          ><input id="site" name="site" tabindex="-1" autocomplete="off" />
        </div>
        <div class="caixa">
          <input id="consentimento" name="consentimento" type="checkbox" value="sim" required />
          <label for="consentimento"
            >${tx(
              'Concordo que a {{comunidade}} use meu nome, WhatsApp e e-mail (se eu informar) só para organizar este evento. Sei que me inscrever num evento de igreja mostra que participo de uma comunidade religiosa. Meus dados são apagados {{dias}} dias depois do evento. Posso cancelar e apagar antes pelo link que recebo ao me inscrever.',
              { comunidade: e.comunidade_nome, dias: e.retencao_dias },
            )}
            ${privacidade}.</label
          >
        </div>
        <div class="caixa">
          <input id="idade" name="idade" type="checkbox" value="sim" required />
          <label for="idade"
            >${tx(
              'A pessoa inscrita tem 16 anos ou mais, ou eu sou o pai, a mãe ou o responsável legal dela e informei o meu WhatsApp como contato.',
            )}</label
          >
        </div>
        ${o.chaveDoSiteTurnstile ? html`<div class="cf-turnstile" data-sitekey="${o.chaveDoSiteTurnstile}"></div>` : ''}
        <p>
          <button type="submit">
            ${e.vagas_restantes === 0 ? t('Entrar na lista de espera') : t('Confirmar inscrição')}
          </button>
        </p>
      </form>`
  }

  app.get('/publico/estilo.css', async (_p, r) =>
    r
      .header('Content-Type', 'text/css; charset=utf-8')
      .header('Cache-Control', 'public, max-age=3600')
      .send(ESTILO),
  )
  // ---------------------------------------------------------------- QR da parede (D123)

  app.get('/publico/imprimir.js', async (_p, r) =>
    r
      .header('Content-Type', 'text/javascript; charset=utf-8')
      .header('Cache-Control', 'public, max-age=3600')
      .send(
        "document.getElementById('imprimir')?.addEventListener('click',function(){window.print()})",
      ),
  )

  /**
   * O cartaz para imprimir e colar na parede: o nome do ministério e da igreja, o QR grande e o
   * que acontece ao ler. O código já vai impresso na parede e não é segredo; código trocado,
   * desligado ou de ministério arquivado dá a página de não encontrado.
   */
  app.get('/entrar/m/:codigo/cartaz', async (pedido, resposta) => {
    const idioma = idiomaDoPedido(pedido)
    const { t, tx } = tradutoresDaPagina(idioma)
    const codigo = (pedido.params as { codigo: string }).codigo
    if (!/^[A-Za-z0-9_-]{22}$/.test(codigo)) return naoEncontrado(resposta, idioma)
    const q = (
      await o.api.query<{ comunidade_nome: string; ministerio_nome: string }>(
        'select comunidade_nome, ministerio_nome from uj.previa_do_qr_da_parede($1)',
        [codigo],
      )
    ).rows[0]
    if (!q) return naoEncontrado(resposta, idioma)
    const link = new URL(`/entrar/m/${codigo}`, o.config.URL_PUBLICA).toString()
    const qr = await QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
    resposta.headers(cabecalhosDoIdioma(idioma))
    return responder(
      resposta,
      200,
      pagina(
        html`<div class="cartaz">
          <p class="suave">${q.comunidade_nome}</p>
          <h1>${t('Ministério {{nome}}', { nome: q.ministerio_nome })}</h1>
          <p class="grande">${tx('Quer participar? Aponte a câmera do celular para o código.')}</p>
          <div
            class="qr"
            role="img"
            aria-label="${t('Código para pedir para entrar no ministério {{nome}}', {
              nome: q.ministerio_nome,
            })}"
          >
            ${new Seguro(qr)}
          </div>
          <p>${tx('Você pede para entrar e a liderança do ministério responde no app.')}</p>
          <p class="naoimprime">
            <button type="button" id="imprimir">${tx('Imprimir o cartaz')}</button>
          </p>
        </div>`,
        {
          titulo: t('Cartaz do ministério {{nome}}', { nome: q.ministerio_nome }),
          scripts: ['/publico/imprimir.js'],
          idioma,
        },
      ),
    )
  })

  app.get('/publico/cancelar.js', async (_p, r) =>
    r.header('Content-Type', 'text/javascript; charset=utf-8').send(SCRIPT_CANCELAR),
  )

  // "Pedir acesso" (ADR 0013): o formulário da página inicial. Sem conta: verificação humana,
  // campo-isca, limite por IP e teto por dia no banco. O recado nunca vai para log nem e-mail.
  app.post('/pedir-acesso', async (pedido, resposta) => {
    const idioma = idiomaDoSite(pedido)
    const { t } = tradutoresDaPagina(idioma)
    resposta.headers(cabecalhosDoIdioma(idioma))
    const corpo = (pedido.body ?? {}) as Record<string, unknown>
    const valores: ValoresDoPedidoDeAcesso = {}
    for (const campo of CAMPOS_DO_PEDIDO_DE_ACESSO) {
      const valor = corpo[campo]
      valores[campo] = typeof valor === 'string' ? valor.slice(0, 600) : ''
    }
    const comErro = (status: number, mensagem: string) =>
      responder(
        resposta,
        status,
        paginaDoPedidoDeAcesso(idioma, {
          erro: mensagem,
          valores,
          ...(o.chaveDoSiteTurnstile ? { chaveDoSiteTurnstile: o.chaveDoSiteTurnstile } : {}),
        }),
      )
    const recebido = () => responder(resposta, 200, paginaDoPedidoRecebido(idioma))

    if (!limAcessoIp.tentar(truncarIp(pedido.ip))) {
      return comErro(429, t('Muitos pedidos seguidos. Espere alguns minutos e tente de novo.'))
    }
    // Campo-isca preenchido: robô. Responde como sucesso e não grava nada.
    if (corpo['site']) return recebido()
    const desafio = corpo['cf-turnstile-response']
    if (
      !(await verificarTurnstile(
        o.config.TURNSTILE_SEGREDO,
        typeof desafio === 'string' ? desafio : undefined,
        pedido.ip,
        o.buscar,
      ))
    ) {
      return comErro(400, t('Não conseguimos confirmar que você não é um robô. Tente de novo.'))
    }
    const nome = (valores.nome ?? '').trim()
    if (nome.length < 2 || nome.length > 120) return comErro(400, t('Escreva o seu nome.'))
    const email = (valores.email ?? '').trim().toLowerCase()
    if (email.length > 254 || !z.email().safeParse(email).success) {
      return comErro(400, t('O e-mail não parece válido.'))
    }
    const igreja = (valores.igreja ?? '').trim()
    if (igreja.length < 2 || igreja.length > 120) {
      return comErro(400, t('Escreva o nome da igreja.'))
    }
    const cidade = (valores.cidade ?? '').trim()
    if (cidade.length < 2 || cidade.length > 80) return comErro(400, t('Escreva a cidade.'))
    const whatsappDigitado = (valores.whatsapp ?? '').trim()
    const whatsapp = whatsappDigitado ? normalizarTelefone(whatsappDigitado) : null
    if (whatsappDigitado && !whatsapp) {
      return comErro(400, t('Informe o WhatsApp com DDD, por exemplo (11) 91234-5678.'))
    }
    const recado = (valores.recado ?? '').trim()
    if (recado.length > 500) {
      return comErro(400, t('O recado passou de 500 letras. Encurte um pouco.'))
    }
    try {
      const { rows } = await o.api.query<{ novo: boolean }>(
        'select uj.pedir_acesso_pelo_site($1, $2, $3, $4, $5, $6, $7) as novo',
        [nome, email, igreja, cidade, whatsapp, recado || null, idioma],
      )
      // Pedido repetido (mesmo e-mail, ainda em aberto) responde igual e não avisa de novo.
      if (rows[0]?.novo) o.avisarPedidoDeAcesso?.('site')
    } catch (e) {
      if ((e as { code?: string }).code !== 'UJ115') throw e
      return comErro(429, t('Recebemos muitos pedidos hoje. Tente de novo amanhã.'))
    }
    return recebido()
  })

  app.get('/e/:idPublico', async (pedido, resposta) => {
    const idioma = idiomaDoPedido(pedido)
    resposta.headers(cabecalhosDoIdioma(idioma))
    const id = idPublico.safeParse((pedido.params as { idPublico: string }).idPublico)
    if (!id.success) return naoEncontrado(resposta, idioma)
    const e = await lerEvento(id.data)
    if (!e) return naoEncontrado(resposta, idioma)
    return responder(
      resposta,
      200,
      pagina(html`${detalhes(e, idioma)}${formulario(id.data, e, idioma)}`, {
        titulo: e.titulo,
        descricao: `${dataPorExtenso(e.inicio, e.fuso, idioma)}${e.local_nome ? ` · ${e.local_nome}` : ''} · ${e.comunidade_nome}`,
        urlCanonica: urlDoEvento(id.data),
        cor: e.comunidade_cor,
        scripts: o.chaveDoSiteTurnstile
          ? ['https://challenges.cloudflare.com/turnstile/v0/api.js']
          : [],
        idioma,
      }),
    )
  })

  app.post('/e/:idPublico/inscricao', async (pedido, resposta) => {
    const idioma = idiomaDoPedido(pedido)
    const { t, tx } = tradutoresDaPagina(idioma)
    resposta.headers(cabecalhosDoIdioma(idioma))
    const id = idPublico.safeParse((pedido.params as { idPublico: string }).idPublico)
    if (!id.success) return naoEncontrado(resposta, idioma)
    let lido: EventoPublico | undefined
    try {
      lido = await lerEvento(id.data)
    } catch (err) {
      if (!ehFilaDoBancoEsgotada(err)) throw err
      // Sem o evento não há formulário para redesenhar: o voltar do navegador
      // devolve o que foi preenchido.
      return responder(
        resposta.header('Retry-After', '5'),
        503,
        pagina(
          html`<h1>${tx('Muita gente se inscrevendo agora')}</h1>
            <p>
              ${tx(
                'Espere alguns segundos e tente de novo. Se voltar pelo botão do navegador, o que você preencheu continua lá.',
              )}
            </p>
            <p><a class="botao" href="/e/${id.data}#inscricao">${tx('Voltar ao evento')}</a></p>`,
          { titulo: t('Tente de novo'), idioma },
        ),
      )
    }
    if (!lido) return naoEncontrado(resposta, idioma)
    const e = lido
    const corpo = (pedido.body ?? {}) as Record<string, string | undefined>
    const valores = {
      nome: corpo['nome'] ?? '',
      telefone: corpo['telefone'] ?? '',
      email: corpo['email'] ?? '',
    }
    const comErro = (status: number, mensagem: string) =>
      responder(
        resposta,
        status,
        pagina(html`${detalhes(e, idioma)}${formulario(id.data, e, idioma, mensagem, valores)}`, {
          titulo: e.titulo,
          scripts: o.chaveDoSiteTurnstile
            ? ['https://challenges.cloudflare.com/turnstile/v0/api.js']
            : [],
          idioma,
        }),
      )

    const ip = truncarIp(pedido.ip)
    if (!limInscricaoIp.tentar(ip) || !limInscricaoEvento.tentar(id.data)) {
      return comErro(429, t('Muitas inscrições seguidas. Espere alguns minutos e tente de novo.'))
    }
    // Campo-isca preenchido: robô. Responde como sucesso genérico e não grava nada.
    if (corpo['site']) {
      return responder(
        resposta,
        200,
        pagina(html`<h1>${tx('Recebemos sua inscrição')}</h1>`, { titulo: t('Inscrição'), idioma }),
      )
    }
    if (
      !(await verificarTurnstile(
        o.config.TURNSTILE_SEGREDO,
        corpo['cf-turnstile-response'],
        pedido.ip,
        o.buscar,
      ))
    ) {
      return comErro(400, t('Não conseguimos confirmar que você não é um robô. Tente de novo.'))
    }
    const nome = valores.nome.trim()
    if (nome.length < 1) return comErro(400, t('Informe o nome de quem vai participar.'))
    if (nome.length > 120)
      return comErro(400, t('O nome passou de 120 letras. Use uma forma mais curta.'))
    const telefone = normalizarTelefone(valores.telefone)
    if (!telefone)
      return comErro(400, t('Informe o WhatsApp com DDD, por exemplo (11) 91234-5678.'))
    const email = valores.email.trim().toLowerCase()
    if (email && !z.email().safeParse(email).success)
      return comErro(400, t('O e-mail não parece válido.'))
    if (corpo['consentimento'] !== 'sim') {
      return comErro(400, t('Para se inscrever, marque a concordância com o uso dos seus dados.'))
    }
    if (corpo['idade'] !== 'sim') {
      return comErro(400, t('Para se inscrever, confirme a idade ou que você é o responsável.'))
    }

    const token = gerarToken()
    let r: { estado: string | null; codigo_checkin: string | null; ja_existia: boolean } | undefined
    try {
      r = (
        await o.api.query('select * from uj.inscrever_publico($1, $2, $3, $4, $5, $6, $7, $8)', [
          id.data,
          nome,
          telefone,
          email || null,
          hashDeToken(token),
          'TC-04',
          VERSAO_DO_TEXTO['TC-04'],
          true,
        ])
      ).rows[0]
    } catch (err) {
      const codigo = (err as { code?: string }).code
      if (codigo === 'UJ031') return comErro(409, t('As vagas acabaram enquanto você preenchia.'))
      if (codigo === 'UJ030')
        return comErro(409, t('As inscrições para este evento estão encerradas.'))
      if (ehFilaDoBancoEsgotada(err)) {
        resposta.header('Retry-After', '5')
        return comErro(
          503,
          t(
            'Muita gente se inscrevendo agora. Espere alguns segundos e toque de novo em "Confirmar inscrição".',
          ),
        )
      }
      if (codigo === 'UJ036') {
        return comErro(
          409,
          t(
            'Este WhatsApp já tem {{n}} inscrições neste evento. Para inscrever mais pessoas, fale com a organização.',
            { n: TETO_POR_WHATSAPP },
          ),
        )
      }
      throw err
    }
    if (!r) return naoEncontrado(resposta, idioma)
    // A mesma pessoa (WhatsApp e nome) de novo: diz que ela já está inscrita,
    // sem fingir sucesso. Nada de código, QR ou estado (M2 de 0015): quem só
    // sabe o número e o nome de alguém não leva a entrada dela; o código volta
    // pelo link de cancelamento, que só quem se inscreveu recebeu.
    if (r.ja_existia || r.codigo_checkin === null) {
      return responder(
        resposta,
        409,
        pagina(
          html` <p class="suave">${e.comunidade_nome}</p>
            <h1>${tx('Esta pessoa já está inscrita neste evento')}</h1>
            <div class="cartao">
              <p><strong>${e.titulo}</strong><br />${dataPorExtenso(e.inicio, e.fuso, idioma)}</p>
              <p>
                <strong>${nome}</strong>
                ${tx(
                  'já tem inscrição com este WhatsApp. Nada foi feito agora: a inscrição de antes continua valendo.',
                )}
              </p>
              <p>
                ${tx(
                  'Para ver o código de entrada de novo, use o link de cancelamento que apareceu na primeira inscrição e toque em "Ver meu código de entrada". Se perdeu o link, fale com a organização no dia.',
                )}
              </p>
            </div>
            <div class="acoes">${botaoOutraPessoa(id.data, valores.telefone, email, idioma)}</div>`,
          { titulo: t('Já inscrito'), cor: e.comunidade_cor, idioma },
        ),
      )
    }
    const cancelar = new URL(`/e/${id.data}/cancelar#t=${token}`, o.config.URL_PUBLICA).toString()
    const meuWhatsapp = `https://wa.me/?text=${encodeURIComponent(textoParaWhatsapp(e, r.codigo_checkin, cancelar, idioma))}`
    const compartilhar = `https://wa.me/?text=${encodeURIComponent(`${e.titulo}: ${urlDoEvento(id.data)}`)}`
    return responder(
      resposta,
      200,
      pagina(
        html` <p class="suave">${e.comunidade_nome}</p>
          <h1>
            ${r.estado === 'espera' ? t('Inscrição na lista de espera') : t('Inscrição confirmada')}
          </h1>
          <p><strong>${nome}</strong></p>
          <p class="print">${tx('Tire um print: é a entrada dessa pessoa.')}</p>
          ${await cartaoDoCodigo(e, r.estado, r.codigo_checkin, idioma)}
          <div class="acoes">
            <a class="botao" href="${meuWhatsapp}" rel="noopener noreferrer"
              >${tx('Mandar para o meu WhatsApp')}</a
            >
            ${botaoOutraPessoa(id.data, valores.telefone, email, idioma)}
          </div>
          <p>
            ${tx('Para cancelar ou apagar os dados desta inscrição, use este link:')}
            <a href="${cancelar}">${tx('cancelar esta inscrição')}</a>.
            ${tx('Ele só aparece aqui e na mensagem do WhatsApp.')}
          </p>
          <p>
            <a href="${compartilhar}" rel="noopener noreferrer"
              >${tx('Convidar alguém pelo WhatsApp')}</a
            >
          </p>`,
        { titulo: t('Inscrição'), cor: e.comunidade_cor, idioma },
      ),
    )
  })

  // "Inscrever outra pessoa": o formulário de novo, com o mesmo WhatsApp e
  // e-mail e o nome em branco. POST para o contato não ir para a URL (log,
  // histórico). Só lê o evento; quem grava é a inscrição, com os limites dela.
  app.post('/e/:idPublico/outra', async (pedido, resposta) => {
    const idioma = idiomaDoPedido(pedido)
    const { t } = tradutoresDaPagina(idioma)
    resposta.headers(cabecalhosDoIdioma(idioma))
    const id = idPublico.safeParse((pedido.params as { idPublico: string }).idPublico)
    if (!id.success) return naoEncontrado(resposta, idioma)
    const e = await lerEvento(id.data)
    if (!e) return naoEncontrado(resposta, idioma)
    const corpo = (pedido.body ?? {}) as Record<string, string | undefined>
    const valores = {
      nome: '',
      telefone: String(corpo['telefone'] ?? '').slice(0, 40),
      email: String(corpo['email'] ?? '').slice(0, 254),
    }
    return responder(
      resposta,
      200,
      pagina(
        html`${detalhes(e, idioma)}${formulario(
          id.data,
          e,
          idioma,
          undefined,
          valores,
          t('Mesmo WhatsApp da inscrição anterior. Agora preencha o nome da outra pessoa.'),
        )}`,
        {
          titulo: e.titulo,
          scripts: o.chaveDoSiteTurnstile
            ? ['https://challenges.cloudflare.com/turnstile/v0/api.js']
            : [],
          idioma,
        },
      ),
    )
  })

  app.get('/e/:idPublico/cancelar', async (pedido, resposta) => {
    const idioma = idiomaDoPedido(pedido)
    const { t, tx } = tradutoresDaPagina(idioma)
    resposta.headers(cabecalhosDoIdioma(idioma))
    const id = idPublico.safeParse((pedido.params as { idPublico: string }).idPublico)
    if (!id.success) return naoEncontrado(resposta, idioma)
    const e = await lerEvento(id.data)
    if (!e) return naoEncontrado(resposta, idioma)
    return responder(
      resposta,
      200,
      pagina(
        html` <p class="suave">${e.comunidade_nome}</p>
          <h1>${tx('Cancelar inscrição')}</h1>
          <p><strong>${e.titulo}</strong>, ${dataPorExtenso(e.inicio, e.fuso, idioma)}</p>
          <p id="sem-token" class="erro" hidden>
            ${tx('Abra o link completo que você recebeu ao se inscrever.')}
          </p>
          <noscript
            ><p class="erro">
              ${tx('Para cancelar, abra este link num navegador com JavaScript ativado.')}
            </p></noscript
          >
          <form method="post" action="/e/${id.data}/cancelar" class="cartao">
            <input type="hidden" id="token" name="token" />
            <p>
              <button type="submit" name="acao" value="codigo">
                ${tx('Ver meu código de entrada')}
              </button>
            </p>
            <p>${tx('Ao cancelar, sua vaga fica livre para outra pessoa.')}</p>
            <p>
              <button type="submit" name="acao" value="cancelar">
                ${tx('Cancelar minha inscrição')}
              </button>
            </p>
            <p>
              ${tx(
                'Se preferir, cancele e apague agora seu nome, WhatsApp e e-mail, sem esperar o prazo de retenção. Depois disso este link deixa de funcionar.',
              )}
            </p>
            <p>
              <button type="submit" name="acao" value="apagar">
                ${tx('Cancelar e apagar meus dados agora')}
              </button>
            </p>
          </form>`,
        { titulo: t('Cancelar inscrição'), scripts: ['/publico/cancelar.js'], idioma },
      ),
    )
  })

  app.post('/e/:idPublico/cancelar', async (pedido: FastifyRequest, resposta) => {
    const idioma = idiomaDoPedido(pedido)
    const { t, tx } = tradutoresDaPagina(idioma)
    resposta.headers(cabecalhosDoIdioma(idioma))
    const id = idPublico.safeParse((pedido.params as { idPublico: string }).idPublico)
    if (!id.success) return naoEncontrado(resposta, idioma)
    if (!limCancelarIp.tentar(truncarIp(pedido.ip))) {
      return responder(
        resposta,
        429,
        pagina(
          html`<h1>${tx('Muitas tentativas')}</h1>
            <p>${tx('Espere alguns minutos.')}</p>`,
          { titulo: t('Cancelar'), idioma },
        ),
      )
    }
    const corpoDoPedido = (pedido.body as Record<string, unknown> | undefined) ?? {}
    const token = String(corpoDoPedido['token'] ?? '')
    const tokenValido = /^[\w-]{20,200}$/.test(token)
    // O código de entrada só volta para quem tem o link (token) da inscrição.
    if (corpoDoPedido['acao'] === 'codigo') {
      const e = await lerEvento(id.data)
      const achada = tokenValido
        ? (
            await o.api.query<{ estado: string; codigo_checkin: string }>(
              'select * from uj.codigo_da_inscricao_publica($1, $2)',
              [id.data, hashDeToken(token)],
            )
          ).rows[0]
        : undefined
      if (!e || !achada) {
        return responder(
          resposta,
          404,
          pagina(
            html`<h1>${tx('Não encontramos esta inscrição')}</h1>
              <p class="suave">${tx('Ela pode já ter sido cancelada ou apagada.')}</p>`,
            { titulo: t('Inscrição'), idioma },
          ),
        )
      }
      return responder(
        resposta,
        200,
        pagina(
          html` <p class="suave">${e.comunidade_nome}</p>
            <h1>
              ${achada.estado === 'espera' ? t('Você está na lista de espera') : t('Inscrição confirmada')}
            </h1>
            ${await cartaoDoCodigo(e, achada.estado, achada.codigo_checkin, idioma)}`,
          { titulo: t('Inscrição'), cor: e.comunidade_cor, idioma },
        ),
      )
    }
    const apagar = corpoDoPedido['acao'] === 'apagar'
    const funcao = apagar ? 'uj.apagar_inscricao_publica' : 'uj.cancelar_inscricao_publica'
    const ok =
      tokenValido &&
      (
        await o.api.query<{ ok: boolean }>(`select ${funcao}($1, $2) as ok`, [
          id.data,
          hashDeToken(token),
        ])
      ).rows[0]?.ok === true
    return responder(
      resposta,
      ok ? 200 : 404,
      pagina(
        ok
          ? apagar
            ? html`<h1>${tx('Inscrição cancelada e dados apagados')}</h1>
                <p>
                  ${tx(
                    'Apagamos seu nome, WhatsApp e e-mail desta inscrição. Obrigado por avisar.',
                  )}
                </p>`
            : html`<h1>${tx('Inscrição cancelada')}</h1>
                <p>${tx('Obrigado por avisar. A vaga ficou livre para outra pessoa.')}</p>
                <p class="suave">
                  ${tx(
                    'Seus dados serão apagados no prazo informado. Para apagar agora, abra o mesmo link de novo e escolha "Cancelar e apagar meus dados agora".',
                  )}
                </p>`
          : html`<h1>${tx('Não encontramos esta inscrição')}</h1>
              <p class="suave">${tx('Ela pode já ter sido cancelada ou apagada.')}</p>`,
        { titulo: t('Cancelar inscrição'), idioma },
      ),
    )
  })
}
