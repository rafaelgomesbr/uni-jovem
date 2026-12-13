import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import { permite, type Acao } from '@uj/dominio'
import { hashDeToken } from '../autenticacao/cripto.ts'
import { doisFatoresRecente } from '../autenticacao/jwt.ts'
import { emTransacao } from '../banco/contexto.ts'
import { escolherGateway } from '../cobranca/escolher.ts'
import type { NomeDoGateway } from '../cobranca/gateway.ts'
import { emReais } from '../cobranca/precos.ts'
import type { Config } from '../config.ts'
import { ErroHttp, NAO_ENCONTRADO, validar } from '../http.ts'
import { CSP_PUBLICA, html, pagina } from '../publico/html.ts'
import { auditar, exigirCriador, idDoCaminho } from './contexto.ts'

/**
 * Assinatura por igreja (ADR 0011), protótipo com o interruptor desligado.
 *
 *  - `POST /api/v1/gateway/aviso`: aviso de pagamento do gateway. Público, mas só aceita com o
 *    segredo (comparado em tempo constante); idempotente pelo identificador do aviso. Valor
 *    menor que o da cobrança não confirma (D107).
 *  - A página de assinatura do gateway real fica em `rotas/assinatura.ts`.
 *  - `GET` e `POST /pagar/:token`: a página "Simular pagamento" do gateway simulado. Só existe
 *    fora da produção (em produção, 404) e só responde com o gateway `simulado` no banco.
 *  - Painel do Criador em `/api/v1/plataforma/assinaturas` (lista, alteração e, fora da produção,
 *    simular pagamento). Tudo auditado. Com a cobrança ligada, alterar e simular pedem a prova
 *    do autenticador (`segundo_fator_necessario`); a lista nunca leva valor em dinheiro.
 *
 * Nada disto aparece no app das lojas: nenhum preço, plano ou link de pagamento vai para o app.
 */

const SO_CRIADOR = () =>
  new ErroHttp('so_criador', 403, 'Só o Criador do Blesseven pode fazer isto.')

const AVISO_RECUSADO = () => new ErroHttp('aviso_recusado', 401, 'Aviso não autorizado.')

/** Token do link: 128 bits em base64url (22 caracteres). */
const tokenDoLink = z.string().regex(/^[A-Za-z0-9_-]{22}$/)

export interface DependenciasDaCobranca {
  config: Config
  api: pg.Pool
  /** Avisa o dono (sem dado de ninguém) quando o gateway manda algo que pede conferência. */
  avisarDono?: (motivo: 'valor_divergente' | 'estorno') => void
}

/** Eventos do gateway que não mudam a assinatura sozinhos, mas o dono precisa ver. */
const TIPOS_DE_ESTORNO = new Set([
  'payment_refunded',
  'payment_partially_refunded',
  'payment_chargeback_requested',
  'payment_chargeback_dispute',
])

/** As rotas que simulam pagamento só existem fora da produção (ADR 0011). */
export function simulacaoDisponivel(config: Config): boolean {
  return config.UJ_AMBIENTE !== 'producao'
}

function responderHtml(r: FastifyReply, status: number, conteudo: string) {
  return r
    .code(status)
    .header('Content-Type', 'text/html; charset=utf-8')
    .header('Content-Security-Policy', CSP_PUBLICA)
    .header('X-Robots-Tag', 'noindex, nofollow')
    .send(conteudo)
}

function data(d: Date): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(d)
}

const SITUACAO_DA_COBRANCA: Record<string, string> = {
  pendente: 'Em aberto',
  vencida: 'Vencida, ainda dá para pagar',
  paga: 'Paga',
  cancelada: 'Cancelada',
}

export function registrarRotasDeCobranca(app: FastifyInstance, d: DependenciasDaCobranca): void {
  const { api, config } = d

  const semContexto = <T>(trabalho: (c: pg.PoolClient) => Promise<T>) =>
    emTransacao(api, { contaId: null, comunidadeId: null }, trabalho)

  const comoCriador = <T>(pedido: FastifyRequest, trabalho: (c: pg.PoolClient) => Promise<T>) => {
    const s = pedido.sessao!
    return emTransacao(api, { contaId: s.contaId, comunidadeId: null, prova: s.prova }, trabalho)
  }

  // Igual ao das rotas de plataforma (ADR 0007): ações que não destroem nada pedem só a conta
  // proprietária, conferida no banco; cada uma passa pela matriz.
  const criadorSemProva = (acao: Acao<'plataforma'>) => ({
    preHandler: async (pedido: FastifyRequest) => {
      await app.exigirSessao(pedido)
      const s = pedido.sessao!
      const ehCriador = await emTransacao(
        api,
        { contaId: s.contaId, comunidadeId: null },
        async (c) =>
          (await c.query<{ ok: boolean }>('select uj.eh_criador() as ok')).rows[0]?.ok === true,
      )
      const ator = {
        papel: null,
        designacoes: [],
        proprietarioComDoisFatores: ehCriador && s.prova !== null && doisFatoresRecente(s),
        criador: ehCriador,
      }
      if (!permite(ator, 'plataforma', acao)) throw SO_CRIADOR()
    },
  })

  // ---------------------------------------------------------------- aviso do gateway

  app.post('/api/v1/gateway/aviso', async (pedido) => {
    const nome = await semContexto(
      async (c) =>
        (await c.query<{ g: NomeDoGateway }>('select uj.gateway_da_cobranca() as g')).rows[0]!.g,
    )
    const aviso = escolherGateway(nome, config).conferirAviso(pedido.headers, pedido.body)
    if (!aviso) throw AVISO_RECUSADO()
    const resultado = await semContexto(
      async (c) =>
        (
          await c.query<{ r: string }>(
            'select uj.registrar_aviso_do_gateway($1, $2, $3, $4, $5) as r',
            [
              aviso.idExterno,
              aviso.tipo,
              aviso.cobrancaIdExterno,
              aviso.valorEmCentavos ?? null,
              aviso.referencia ?? null,
            ],
          )
        ).rows[0]!.r,
    )
    // Só na primeira vez que o aviso chega (repetido não avisa de novo).
    if (resultado === 'valor_divergente') d.avisarDono?.('valor_divergente')
    else if (resultado === 'ignorado' && TIPOS_DE_ESTORNO.has(aviso.tipo)) d.avisarDono?.('estorno')
    // 200 sempre que o aviso é autêntico: o gateway para de reenviar. O resultado só ajuda a
    // conferir (pago, repetido, ignorado, desconhecida, ja_paga).
    return { ok: true, resultado }
  })

  // ---------------------------------------------------------------- painel do Criador

  app.get('/api/v1/plataforma/assinaturas', criadorSemProva('ler_assinaturas'), async (pedido) => {
    return comoCriador(pedido, async (c) => {
      const chave = (
        await c.query<{ g: NomeDoGateway; ativa: boolean }>(
          'select uj.gateway_da_cobranca() as g, uj.cobranca_ligada() as ativa',
        )
      ).rows[0]!
      const gateway = chave.g
      const simulacao = simulacaoDisponivel(config) && gateway === 'simulado'
      const { rows } = await c.query<{
        comunidade_id: string
        comunidade_nome: string
        comunidade_estado: string
        exclusao_agendada_para: Date | null
        situacao: string
        plano: string
        ciclo: string
        piloto: boolean
        fundador: boolean
        preco_travado_ate: string | null
        teste_ate: Date | null
        pago_ate: Date | null
        tolerancia_ate: Date | null
        atualizado_em: Date
        cobranca_id: string | null
        cobranca_vencimento: Date | null
        cobranca_situacao: string | null
        cobranca_paga_em: Date | null
        cobranca_ligada_em: Date | null
        cobranca_ligada_por_nome: string | null
        envios: { tipo: string; enviadoEm: string; administradores: number }[]
      }>('select * from uj.assinaturas_da_plataforma()')
      // O painel vive no app das lojas: nenhum valor em dinheiro sai daqui (só situação e datas).
      return {
        gateway,
        // A chave geral: desligada, as situações abaixo são só informativas.
        cobrancaAtiva: chave.ativa,
        simulacaoDisponivel: simulacao,
        assinaturas: rows.map((r) => ({
          comunidade: {
            id: r.comunidade_id,
            nome: r.comunidade_nome,
            estado: r.comunidade_estado,
            exclusaoAgendadaPara: r.exclusao_agendada_para,
          },
          situacao: r.situacao,
          isenta: r.situacao === 'isenta',
          plano: r.plano,
          ciclo: r.ciclo,
          piloto: r.piloto,
          fundador: r.fundador,
          precoTravadoAte: r.preco_travado_ate,
          testeAte: r.teste_ate,
          pagoAte: r.pago_ate,
          toleranciaAte: r.tolerancia_ate,
          atualizadoEm: r.atualizado_em,
          // D120: a cobrança vale igreja por igreja. `null` = fora da cobrança.
          cobrancaLigadaEm: r.cobranca_ligada_em,
          cobrancaLigadaPor: r.cobranca_ligada_por_nome,
          // Os e-mails da última cobrança: tipo, primeiro envio e quantos administradores.
          envios: r.envios,
          podeSimular:
            simulacao && (r.cobranca_situacao === 'pendente' || r.cobranca_situacao === 'vencida'),
          ultimaCobranca:
            r.cobranca_id === null
              ? null
              : {
                  id: r.cobranca_id,
                  vencimento: r.cobranca_vencimento,
                  situacao: r.cobranca_situacao,
                  pagaEm: r.cobranca_paga_em,
                },
        })),
      }
    })
  })

  /**
   * Com a cobrança ligada, mudar a assinatura de uma igreja ou simular pagamento pode cobrar ou
   * tirar a escrita de uma igreja: pede a prova do autenticador, como as outras ações de
   * plataforma que pedem (`exigirCriador`, erro `segundo_fator_necessario`). Desligada, basta a
   * conta proprietária (ADR 0007). O banco confere de novo (`criador_pode_mexer_na_cobranca`).
   */
  const provaSeLigada = async (pedido: FastifyRequest) => {
    const ligada = await semContexto(
      async (c) =>
        (await c.query<{ ativa: boolean }>('select uj.cobranca_ligada() as ativa')).rows[0]!.ativa,
    )
    if (ligada) exigirCriador(pedido)
  }

  app.patch(
    '/api/v1/plataforma/assinaturas/:comunidadeId',
    criadorSemProva('alterar_assinatura'),
    async (pedido) => {
      const id = idDoCaminho(pedido, 'comunidadeId')
      const corpo = validar(
        z
          .object({
            isenta: z.boolean().optional(),
            piloto: z.boolean().optional(),
            fundador: z.boolean().optional(),
            plano: z.enum(['congregacao', 'igreja']).optional(),
            ciclo: z.enum(['mensal', 'anual']).optional(),
          })
          .strict()
          .refine((o) => Object.keys(o).length > 0, 'Escolha o que quer mudar na assinatura.'),
        pedido.body,
      )
      await provaSeLigada(pedido)
      return comoCriador(pedido, async (c) => {
        const r = await c.query<{ m: { antes: unknown; depois: Record<string, unknown> } | null }>(
          'select uj.alterar_assinatura($1, $2, $3, $4, $5, $6) as m',
          [
            id,
            corpo.isenta ?? null,
            corpo.piloto ?? null,
            corpo.fundador ?? null,
            corpo.plano ?? null,
            corpo.ciclo ?? null,
          ],
        )
        const mudanca = r.rows[0]?.m ?? null
        if (mudanca === null) throw NAO_ENCONTRADO()
        // Na auditoria da plataforma (sem comunidade: a administração dela não vê).
        await auditar(
          c,
          pedido,
          'plataforma.assinatura_alterada',
          { tipo: 'comunidade', id },
          { pedido: corpo, antes: mudanca.antes, depois: mudanca.depois },
          null,
        )
        return { ok: true, ...mudanca.depois }
      })
    },
  )

  /**
   * Liga ou tira a cobrança de uma igreja (D120). Ligar com o interruptor geral ligado começa o
   * teste agora; tirar só vale enquanto a igreja está no teste (depois disso, a isenção).
   */
  app.post(
    '/api/v1/plataforma/assinaturas/:comunidadeId/cobranca',
    criadorSemProva('alterar_assinatura'),
    async (pedido) => {
      const id = idDoCaminho(pedido, 'comunidadeId')
      const corpo = validar(z.object({ ligada: z.boolean() }).strict(), pedido.body)
      await provaSeLigada(pedido)
      return comoCriador(pedido, async (c) => {
        const r = await c.query<{
          m:
            | { recusado: 'fora_do_teste' }
            | { antes: { ligada: boolean }; depois: { ligada: boolean; teste_ate: string | null } }
            | null
        }>('select uj.mudar_cobranca_da_igreja($1, $2) as m', [id, corpo.ligada])
        const m = r.rows[0]?.m ?? null
        if (m === null) throw NAO_ENCONTRADO()
        if ('recusado' in m) {
          throw new ErroHttp(
            'fora_do_teste',
            409,
            'Só dá para tirar da cobrança uma igreja que ainda está no teste. Depois disso, marque como isenta.',
          )
        }
        if (m.antes.ligada !== m.depois.ligada) {
          await auditar(
            c,
            pedido,
            m.depois.ligada
              ? 'plataforma.cobranca_da_igreja_ligada'
              : 'plataforma.cobranca_da_igreja_desligada',
            { tipo: 'comunidade', id },
            { testeAte: m.depois.teste_ate },
            null,
          )
        }
        return { ok: true, ligada: m.depois.ligada, testeAte: m.depois.teste_ate }
      })
    },
  )

  if (!simulacaoDisponivel(config)) return

  // ---------------------------------------------------------------- só fora da produção

  app.post(
    '/api/v1/plataforma/assinaturas/:comunidadeId/simular-pagamento',
    criadorSemProva('simular_pagamento'),
    async (pedido) => {
      const id = idDoCaminho(pedido, 'comunidadeId')
      await provaSeLigada(pedido)
      return comoCriador(pedido, async (c) => {
        const r = await c.query<{ r: string | null }>(
          'select uj.simular_pagamento_pela_plataforma($1) as r',
          [id],
        )
        const resultado = r.rows[0]?.r ?? null
        if (resultado === null) {
          throw new ErroHttp(
            'sem_cobranca_aberta',
            409,
            'Esta comunidade não tem cobrança em aberto, ou o gateway não é o simulado.',
          )
        }
        await auditar(
          c,
          pedido,
          'plataforma.pagamento_simulado',
          { tipo: 'comunidade', id },
          { resultado },
          null,
        )
        return { ok: true, resultado }
      })
    },
  )

  const naoEncontrada = (r: FastifyReply) =>
    responderHtml(
      r,
      404,
      pagina(
        html`<h1>Cobrança não encontrada</h1>
          <p class="suave">Confira o link do e-mail. Ele pode ter sido copiado pela metade.</p>`,
        { titulo: 'Cobrança não encontrada' },
      ),
    )

  const lerCobranca = async (token: string) =>
    (
      await semContexto((c) =>
        c.query<{
          comunidade_nome: string
          valor_centavos: number
          vencimento: Date
          situacao: string
        }>(
          'select comunidade_nome, valor_centavos, vencimento, situacao from uj.cobranca_pelo_token($1)',
          [hashDeToken(token)],
        ),
      )
    ).rows[0]

  app.get('/pagar/:token', async (pedido, resposta) => {
    const t = tokenDoLink.safeParse((pedido.params as { token?: string }).token)
    if (!t.success) return naoEncontrada(resposta)
    const cobranca = await lerCobranca(t.data)
    if (!cobranca) return naoEncontrada(resposta)
    const aberta = cobranca.situacao === 'pendente' || cobranca.situacao === 'vencida'
    return responderHtml(
      resposta,
      200,
      pagina(
        html`<p class="selo">Ambiente de teste: nenhum dinheiro é cobrado</p>
          <h1>Assinatura de ${cobranca.comunidade_nome}</h1>
          <div class="cartao">
            <p><strong>Valor:</strong> ${emReais(cobranca.valor_centavos)}</p>
            <p><strong>Vencimento:</strong> ${data(cobranca.vencimento)}</p>
            <p><strong>Situação:</strong> ${SITUACAO_DA_COBRANCA[cobranca.situacao] ?? ''}</p>
          </div>
          ${
            aberta
              ? html`<form method="post" action="/pagar/${t.data}" class="acoes">
                  <button type="submit">Simular pagamento</button>
                </form>`
              : html`<p class="ok">Nada a pagar neste link.</p>`
          }`,
        { titulo: 'Simular pagamento' },
      ),
    )
  })

  app.post('/pagar/:token', async (pedido, resposta) => {
    const t = tokenDoLink.safeParse((pedido.params as { token?: string }).token)
    if (!t.success) return naoEncontrada(resposta)
    const resultado = await semContexto(
      async (c) =>
        (
          await c.query<{ r: string | null }>('select uj.simular_pagamento_pelo_token($1) as r', [
            hashDeToken(t.data),
          ])
        ).rows[0]?.r ?? null,
    )
    if (resultado === null) return naoEncontrada(resposta)
    return responderHtml(
      resposta,
      200,
      pagina(
        html`<p class="selo">Ambiente de teste: nenhum dinheiro é cobrado</p>
          <h1>Pagamento simulado</h1>
          <p class="ok">
            ${
              resultado === 'pago'
                ? 'Pronto. A assinatura voltou a ficar em dia.'
                : 'Esta cobrança já estava paga. Nada mudou.'
            }
          </p>`,
        { titulo: 'Pagamento simulado' },
      ),
    )
  })
}
