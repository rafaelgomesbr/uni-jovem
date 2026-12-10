import type { FastifyInstance, FastifyReply } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import { NOME_DO_APP } from '@uj/dominio'
import { hashDeToken } from '../autenticacao/cripto.ts'
import { Limitador, truncarIp } from '../autenticacao/limitador.ts'
import { emTransacao } from '../banco/contexto.ts'
import { NOME_DO_CICLO, NOME_DO_PLANO } from '../cobranca/ciclo.ts'
import { finalDoDocumento, lerDocumento } from '../cobranca/documento.ts'
import { escolherGateway, urlDoAsaas } from '../cobranca/escolher.ts'
import { emReais, type Ciclo, type Plano } from '../cobranca/precos.ts'
import type { Config } from '../config.ts'
import { CSP_PUBLICA, html, pagina, type Seguro } from '../publico/html.ts'

/**
 * A página de assinatura (ADR 0011, D107): `GET` e `POST /assinatura/:token`. É o link que vai
 * no e-mail de cobrança ao administrador da igreja, FORA do app (regra das lojas: nenhum preço
 * nem pagamento no app).
 *
 *  - Mostra a igreja, o plano, o valor e o vencimento, e pergunta quem paga (nome e CPF ou CNPJ).
 *  - Ao confirmar, cria o cliente e o pagamento no gateway e mostra o botão que leva à página do
 *    gateway, onde a igreja escolhe Pix, boleto ou cartão. O número do documento vai direto ao
 *    gateway: o banco guarda só o tipo e os dois últimos caracteres.
 *  - A confirmação do pagamento chega pelo aviso do gateway (`rotas/cobranca.ts`), nunca por aqui.
 *
 * Só responde com o gateway `asaas` no banco. Em português: quem paga com CPF ou CNPJ está no
 * Brasil, e a cobrança é em reais. O token do link tem 128 bits e é a única credencial.
 */

/** Token do link: 128 bits em base64url (22 caracteres). */
const tokenDoLink = z.string().regex(/^[A-Za-z0-9_-]{22}$/)

const corpoDoPagador = z.object({
  nome: z.string().trim().min(2).max(120),
  documento: z.string().trim().min(11).max(20),
})

export interface DependenciasDaAssinatura {
  config: Config
  api: pg.Pool
  /** Só testes: no lugar do `fetch` global nas chamadas ao gateway. */
  buscarDoGateway?: typeof fetch
  /** Só testes: multiplica os limites por IP (todos os pedidos vêm do mesmo endereço). */
  fatorDeLimitePorIp?: number
}

interface CobrancaParaAssinar {
  cobranca_id: string
  comunidade_id: string
  comunidade_nome: string
  plano: Plano
  ciclo: Ciclo
  valor_centavos: number
  vencimento: Date
  situacao: 'pendente' | 'vencida' | 'paga' | 'cancelada'
  link_de_pagamento: string | null
  pagador_nome: string | null
  pagador_tipo: 'cpf' | 'cnpj' | null
  pagador_final: string | null
  cliente_externo: string | null
}

const SITUACAO: Record<CobrancaParaAssinar['situacao'], string> = {
  pendente: 'Em aberto',
  vencida: 'Vencida, ainda dá para pagar',
  paga: 'Paga',
  cancelada: 'Cancelada',
}

const NOME_DO_DOCUMENTO = { cpf: 'CPF', cnpj: 'CNPJ' } as const

function data(d: Date): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(d)
}

function responder(r: FastifyReply, status: number, conteudo: string) {
  return (
    r
      .code(status)
      .header('Content-Type', 'text/html; charset=utf-8')
      .header('Content-Security-Policy', CSP_PUBLICA)
      // O link é pessoal (vem no e-mail): nunca vai para a busca nem para o cache de ninguém.
      .header('X-Robots-Tag', 'noindex, nofollow')
      .header('Cache-Control', 'no-store')
      .header('Referrer-Policy', 'no-referrer')
      .send(conteudo)
  )
}

export function registrarRotasDaAssinatura(app: FastifyInstance, d: DependenciasDaAssinatura) {
  const { api, config } = d
  const fator = d.fatorDeLimitePorIp ?? 1
  // Abrir o pagamento chama o gateway: poucas tentativas por IP bastam para uma pessoa.
  const limAbrir = new Limitador(10 * fator, 60 * 60_000)
  const limVer = new Limitador(120 * fator, 60 * 60_000)

  const semContexto = <T>(trabalho: (c: pg.PoolClient) => Promise<T>) =>
    emTransacao(api, { contaId: null, comunidadeId: null }, trabalho)

  const deTeste = /sandbox/.test(urlDoAsaas(config))
  const selo = deTeste
    ? html`<p class="selo">Ambiente de teste: nenhum dinheiro é cobrado</p>`
    : html``

  const naoEncontrada = (r: FastifyReply) =>
    responder(
      r,
      404,
      pagina(
        html`<h1>Cobrança não encontrada</h1>
          <p class="suave">Confira o link do e-mail. Ele pode ter sido copiado pela metade.</p>`,
        { titulo: 'Cobrança não encontrada' },
      ),
    )

  const muitasTentativas = (r: FastifyReply) =>
    responder(
      r,
      429,
      pagina(
        html`<h1>Muitas tentativas seguidas</h1>
          <p class="suave">Espere alguns minutos e abra o link do e-mail de novo.</p>`,
        { titulo: 'Muitas tentativas seguidas' },
      ),
    )

  const ler = async (token: string) =>
    (
      await semContexto((c) =>
        c.query<CobrancaParaAssinar>('select * from uj.cobranca_para_assinar($1)', [
          hashDeToken(token),
        ]),
      )
    ).rows[0]

  function resumo(c: CobrancaParaAssinar): Seguro {
    return html`<div class="cartao">
      <p><strong>Plano:</strong> ${NOME_DO_PLANO[c.plano]}, ${NOME_DO_CICLO[c.ciclo]}</p>
      <p><strong>Valor:</strong> ${emReais(c.valor_centavos)}</p>
      <p><strong>Vencimento:</strong> ${data(c.vencimento)}</p>
      <p><strong>Situação:</strong> ${SITUACAO[c.situacao]}</p>
    </div>`
  }

  const rodape = html`<p class="suave">
    O pagamento é feito na página do Asaas, a empresa que recebe por Pix, boleto ou cartão. O
    ${NOME_DO_APP} não guarda o número do documento nem dados de cartão.
    <a href="/contrato">Contrato de Assinatura</a>, <a href="/termos">Termos de Uso</a> e
    <a href="/privacidade">Política de Privacidade</a>.
  </p>`

  function formulario(
    token: string,
    o: { erro?: string; nome?: string; documento?: string; cancelar?: boolean },
  ): Seguro {
    return html`<h2>Quem paga</h2>
      ${o.erro ? html`<p class="erro" role="alert">${o.erro}</p>` : ''}
      <form method="post" action="/assinatura/${token}" class="cartao estreita" novalidate>
        <label for="nome">Nome completo ou razão social</label>
        <input
          id="nome"
          name="nome"
          autocomplete="organization"
          required
          maxlength="120"
          value="${o.nome ?? ''}"
        />
        <label for="documento">CPF ou CNPJ</label>
        <input
          id="documento"
          name="documento"
          autocomplete="off"
          required
          maxlength="20"
          value="${o.documento ?? ''}"
        />
        <p class="suave">A cobrança sai neste nome.</p>
        <p><button type="submit">Continuar para o pagamento</button></p>
      </form>
      ${o.cancelar ? html`<p><a href="/assinatura/${token}">Manter quem já paga</a></p>` : ''}`
  }

  function paginaDaCobranca(
    token: string,
    c: CobrancaParaAssinar,
    o: { trocar?: boolean; erro?: string; nome?: string; documento?: string } = {},
  ): string {
    const aberta = c.situacao === 'pendente' || c.situacao === 'vencida'
    const temPagador = c.pagador_nome !== null && c.pagador_tipo !== null
    let acao: Seguro
    if (!aberta) {
      acao =
        c.situacao === 'paga'
          ? html`<p class="ok">Esta cobrança já foi paga. Obrigado!</p>`
          : html`<p class="ok">Nada a pagar neste link.</p>`
    } else if (temPagador && !o.trocar && !o.erro) {
      acao = html`<h2>Quem paga</h2>
        <p>
          ${c.pagador_nome}, ${NOME_DO_DOCUMENTO[c.pagador_tipo!]} com final ${c.pagador_final}.
        </p>
        <form method="post" action="/assinatura/${token}" class="acoes">
          <input type="hidden" name="manter" value="1" />
          <button type="submit">Continuar para o pagamento</button>
        </form>
        <p><a href="/assinatura/${token}?trocar=1">Trocar quem paga</a></p>
        ${rodape}`
    } else {
      acao = html`${formulario(token, {
        ...(o.erro ? { erro: o.erro } : {}),
        ...(o.nome !== undefined ? { nome: o.nome } : {}),
        ...(o.documento !== undefined ? { documento: o.documento } : {}),
        cancelar: temPagador,
      })}
      ${rodape}`
    }
    return pagina(
      html`${selo}
        <h1>Assinatura de ${c.comunidade_nome}</h1>
        ${resumo(c)} ${acao}`,
      { titulo: `Assinatura de ${c.comunidade_nome}` },
    )
  }

  app.get('/assinatura/:token', async (pedido, resposta) => {
    const t = tokenDoLink.safeParse((pedido.params as { token?: string }).token)
    if (!t.success) return naoEncontrada(resposta)
    if (!limVer.tentar(truncarIp(pedido.ip))) return muitasTentativas(resposta)
    const cobranca = await ler(t.data)
    if (!cobranca) return naoEncontrada(resposta)
    const trocar = (pedido.query as { trocar?: string }).trocar === '1'
    return responder(resposta, 200, paginaDaCobranca(t.data, cobranca, { trocar }))
  })

  app.post('/assinatura/:token', async (pedido, resposta) => {
    const t = tokenDoLink.safeParse((pedido.params as { token?: string }).token)
    if (!t.success) return naoEncontrada(resposta)
    if (!limAbrir.tentar(truncarIp(pedido.ip))) return muitasTentativas(resposta)
    const cobranca = await ler(t.data)
    if (!cobranca) return naoEncontrada(resposta)
    if (cobranca.situacao !== 'pendente' && cobranca.situacao !== 'vencida') {
      return responder(resposta, 200, paginaDaCobranca(t.data, cobranca))
    }

    const corpo = (pedido.body ?? {}) as Record<string, unknown>
    const texto = (v: unknown) => (typeof v === 'string' ? v : '')
    const manter =
      corpo['manter'] === '1' && cobranca.cliente_externo !== null && cobranca.pagador_nome !== null

    let pagador: { nome: string; documento?: string; clienteExterno?: string }
    let tipo: 'cpf' | 'cnpj'
    let final: string
    if (manter) {
      pagador = { nome: cobranca.pagador_nome!, clienteExterno: cobranca.cliente_externo! }
      tipo = cobranca.pagador_tipo!
      final = cobranca.pagador_final!
    } else {
      const lido = corpoDoPagador.safeParse(corpo)
      const documento = lido.success ? lerDocumento(lido.data.documento) : null
      if (!lido.success || !documento) {
        const erro = !lido.success
          ? 'Escreva o nome de quem paga e o CPF ou o CNPJ.'
          : 'Confira o CPF ou o CNPJ: algum número não bate.'
        return responder(
          resposta,
          422,
          paginaDaCobranca(t.data, cobranca, {
            erro,
            nome: texto(corpo['nome']).slice(0, 120),
            documento: texto(corpo['documento']).slice(0, 20),
          }),
        )
      }
      pagador = { nome: lido.data.nome, documento: documento.valor }
      tipo = documento.tipo
      final = finalDoDocumento(documento)
    }

    const gateway = escolherGateway('asaas', config, {
      ...(d.buscarDoGateway ? { buscar: d.buscarDoGateway } : {}),
    })
    let aberto: { idExterno: string; link: string; clienteExterno: string }
    try {
      aberto = await gateway.abrirPagamento!({
        cobrancaId: cobranca.cobranca_id,
        comunidadeId: cobranca.comunidade_id,
        descricao: `Assinatura do ${NOME_DO_APP}: ${cobranca.comunidade_nome} (plano ${NOME_DO_PLANO[cobranca.plano]}, ${NOME_DO_CICLO[cobranca.ciclo]})`,
        valorEmCentavos: cobranca.valor_centavos,
        vencimento: cobranca.vencimento,
        pagador,
      })
    } catch {
      // Sem detalhe na tela nem no log: a resposta do gateway pode repetir o documento.
      pedido.log.warn({ rota: 'assinatura' }, 'o gateway não abriu o pagamento')
      return responder(
        resposta,
        502,
        paginaDaCobranca(t.data, cobranca, {
          erro: 'Não conseguimos abrir o pagamento agora. Espere alguns minutos e tente de novo.',
          ...(manter
            ? {}
            : {
                nome: texto(corpo['nome']).slice(0, 120),
                documento: texto(corpo['documento']).slice(0, 20),
              }),
        }),
      )
    }

    const gravou = await semContexto(
      async (c) =>
        (
          await c.query<{ ok: boolean }>(
            'select uj.registrar_pagamento_aberto($1, $2, $3, $4, $5, $6, $7) as ok',
            [
              hashDeToken(t.data),
              aberto.idExterno,
              aberto.link,
              pagador.nome,
              tipo,
              final,
              aberto.clienteExterno,
            ],
          )
        ).rows[0]?.ok === true,
    )
    // Entre ler e gravar, a cobrança foi paga ou cancelada: mostra como ficou.
    if (!gravou) {
      const agora = await ler(t.data)
      return agora
        ? responder(resposta, 200, paginaDaCobranca(t.data, agora))
        : naoEncontrada(resposta)
    }

    return responder(
      resposta,
      200,
      pagina(
        html`${selo}
          <h1>Tudo certo</h1>
          <p>
            Agora é só pagar ${emReais(cobranca.valor_centavos)} na página do Asaas. Lá você escolhe
            Pix, boleto ou cartão.
          </p>
          <p class="acoes">
            <a class="botao" href="${aberto.link}" rel="noopener noreferrer"
              >Abrir a página de pagamento</a
            >
          </p>
          <p class="suave">
            Quando o Asaas confirma o pagamento, a assinatura de ${cobranca.comunidade_nome} fica em
            dia sozinha. Pix e cartão costumam confirmar em minutos; boleto leva até três dias
            úteis.
          </p>`,
        { titulo: 'Pagamento pronto' },
      ),
    )
  })
}
