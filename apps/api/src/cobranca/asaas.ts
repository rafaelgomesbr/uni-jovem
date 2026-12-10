import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { gerarToken, hashDeToken } from '../autenticacao/cripto.ts'
import type {
  AvisoConferido,
  GatewayDePagamento,
  PagamentoAberto,
  PedidoDePagamento,
} from './gateway.ts'
import { diaEmBrasilia } from './precos.ts'
import { segredoConfere } from './simulado.ts'

/**
 * Adaptador do Asaas (ADR 0011, D107). O dinheiro, o Pix, o boleto e o cartão ficam no Asaas; aqui
 * só há três conversas com ele:
 *
 *  1. `criarCobranca` NÃO chama a rede: a cobrança nasce local, com um link para a nossa página
 *     `/assinatura/:token`. O Asaas exige o CPF ou o CNPJ de quem paga, e isso só a igreja sabe.
 *  2. `abrirPagamento` roda quando a igreja confirma quem paga na página: acha ou cria o cliente
 *     (`/customers`), acha ou cria o pagamento (`/payments`, `billingType: UNDEFINED`, a igreja
 *     escolhe Pix, boleto ou cartão na página do Asaas) e devolve o link da fatura. A referência
 *     externa é o id da nossa cobrança: abrir duas vezes não cria dois pagamentos.
 *  3. `conferirAviso` confere o segredo do webhook (`asaas-access-token`, tempo constante) e lê só
 *     o identificador do evento, o tipo, o id do pagamento e o valor. O corpo nunca é guardado:
 *     ele traz dados de quem pagou.
 *
 * Nenhuma mensagem de erro daqui leva o corpo da resposta do Asaas (pode repetir o documento).
 */

export const CABECALHO_DO_ASAAS = 'asaas-access-token'
export const URL_DO_ASAAS = {
  producao: 'https://api.asaas.com/v3',
  sandbox: 'https://api-sandbox.asaas.com/v3',
} as const

/** Eventos do Asaas que significam "o dinheiro entrou" (cartão confirma antes de receber). */
const EVENTOS_DE_PAGAMENTO = new Set(['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'])
/** Pagamentos que ainda podem ser pagos (reaproveitados em vez de criar outro). */
const ABERTOS_NO_ASAAS = new Set(['PENDING', 'OVERDUE'])

const PRAZO_DA_CHAMADA_MS = 15_000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export class ErroDoGateway extends Error {
  constructor(
    readonly passo: string,
    readonly status: number | null,
  ) {
    // Só o passo e o status: nada do corpo.
    super(`O gateway de pagamento não respondeu como esperado (${passo}).`)
    this.name = 'ErroDoGateway'
  }
}

const corpoDoAviso = z.object({
  id: z.string().trim().min(1).max(120).optional(),
  event: z.string().trim().min(1).max(60),
  payment: z
    .object({
      id: z.string().trim().min(1).max(120),
      value: z.number().finite().nonnegative().optional(),
      externalReference: z.string().max(120).nullish(),
    })
    .optional(),
})

const cliente = z.object({ id: z.string().min(1).max(120) })
const pagamento = z.object({
  id: z.string().min(1).max(120),
  status: z.string().max(60).optional(),
  customer: z.string().max(120).optional(),
  invoiceUrl: z.string().max(500).optional(),
})
const lista = <T extends z.ZodType>(item: T) => z.object({ data: z.array(item) })

/** O link da fatura só vale se for https e do próprio Asaas (nunca um endereço que veio torto). */
export function linkDoAsaas(bruto: string | undefined): string | null {
  if (!bruto) return null
  try {
    const u = new URL(bruto)
    const ok =
      u.protocol === 'https:' && (u.hostname === 'asaas.com' || u.hostname.endsWith('.asaas.com'))
    return ok ? u.toString() : null
  } catch {
    return null
  }
}

export interface OpcoesDoAsaas {
  chave: string | undefined
  url: string
  urlPublica: string
  segredoDoAviso: string | undefined
  /** Só testes: no lugar do `fetch` global. */
  buscar?: typeof fetch
  /** Só testes: o relógio do vencimento. */
  agora?: () => Date
}

export function gatewayAsaas(o: OpcoesDoAsaas): GatewayDePagamento {
  const buscar = o.buscar ?? fetch
  const base = o.url.replace(/\/$/, '')

  async function chamar<T extends z.ZodType>(
    passo: string,
    metodo: 'GET' | 'POST' | 'DELETE',
    caminho: string,
    formato: T,
    corpo?: Record<string, unknown>,
    aceitar404 = false,
  ): Promise<z.infer<T> | null> {
    if (!o.chave) throw new ErroDoGateway('sem_chave', null)
    let r: Response
    try {
      r = await buscar(`${base}${caminho}`, {
        method: metodo,
        headers: {
          access_token: o.chave,
          // O Asaas recusa chamadas sem User-Agent. Nome genérico, sem dado de ninguém.
          'User-Agent': 'uni-jovem-api',
          Accept: 'application/json',
          ...(corpo ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(corpo ? { body: JSON.stringify(corpo) } : {}),
        signal: AbortSignal.timeout(PRAZO_DA_CHAMADA_MS),
      })
    } catch {
      throw new ErroDoGateway(passo, null)
    }
    if (aceitar404 && r.status === 404) return null
    if (!r.ok) throw new ErroDoGateway(passo, r.status)
    const lido = formato.safeParse(await r.json().catch(() => null))
    if (!lido.success) throw new ErroDoGateway(passo, r.status)
    return lido.data
  }

  async function acharOuCriarCliente(p: PedidoDePagamento): Promise<string> {
    if (!p.pagador.documento) {
      if (!p.pagador.clienteExterno) throw new ErroDoGateway('sem_pagador', null)
      return p.pagador.clienteExterno
    }
    const doc = encodeURIComponent(p.pagador.documento)
    const achados = await chamar(
      'buscar_cliente',
      'GET',
      `/customers?cpfCnpj=${doc}&limit=1`,
      lista(cliente),
    )
    const existente = achados?.data[0]?.id
    if (existente) return existente
    const novo = await chamar('criar_cliente', 'POST', '/customers', cliente, {
      name: p.pagador.nome,
      cpfCnpj: p.pagador.documento,
      externalReference: p.comunidadeId,
      // Os avisos saem daqui (um por administrador, no idioma dele): o Asaas não manda os dele.
      notificationDisabled: true,
    })
    return novo!.id
  }

  return {
    nome: 'asaas',

    async criarCobranca() {
      // 128 bits: o link não é o id da cobrança e não dá para adivinhar. O identificador externo
      // é provisório (`uj_`): vira o id do pagamento do Asaas quando a igreja abre o pagamento.
      const token = gerarToken(16)
      return {
        idExterno: `uj_${randomBytes(12).toString('hex')}`,
        link: `${o.urlPublica.replace(/\/$/, '')}/assinatura/${token}`,
        tokenHash: hashDeToken(token),
      }
    },

    async abrirPagamento(p: PedidoDePagamento): Promise<PagamentoAberto> {
      const clienteExterno = await acharOuCriarCliente(p)
      const ref = encodeURIComponent(p.cobrancaId)
      const existentes = await chamar(
        'buscar_pagamento',
        'GET',
        `/payments?externalReference=${ref}&limit=10`,
        lista(pagamento),
      )
      for (const e of existentes?.data ?? []) {
        if (!e.status || !ABERTOS_NO_ASAAS.has(e.status)) continue
        const link = linkDoAsaas(e.invoiceUrl)
        if (e.customer === clienteExterno && link) {
          return { idExterno: e.id, link, clienteExterno }
        }
        // Mudou quem paga: o pagamento antigo sai, para a igreja não pagar no nome errado.
        await chamar(
          'cancelar_pagamento',
          'DELETE',
          `/payments/${encodeURIComponent(e.id)}`,
          z.unknown(),
          undefined,
          true,
        )
      }
      const agora = o.agora?.() ?? new Date()
      const vencimento = p.vencimento.getTime() > agora.getTime() ? p.vencimento : agora
      const novo = await chamar('criar_pagamento', 'POST', '/payments', pagamento, {
        customer: clienteExterno,
        billingType: 'UNDEFINED',
        value: p.valorEmCentavos / 100,
        // O Asaas não aceita vencimento no passado: a cobrança em atraso vence hoje.
        dueDate: diaEmBrasilia(vencimento),
        description: p.descricao,
        externalReference: p.cobrancaId,
      })
      const link = linkDoAsaas(novo!.invoiceUrl)
      if (!link) throw new ErroDoGateway('link_do_pagamento', null)
      return { idExterno: novo!.id, link, clienteExterno }
    },

    async cancelarCobranca(idExterno: string) {
      await chamar(
        'cancelar_pagamento',
        'DELETE',
        `/payments/${encodeURIComponent(idExterno)}`,
        z.unknown(),
        undefined,
        true,
      )
    },

    conferirAviso(cabecalhos, corpo): AvisoConferido | null {
      const bruto = cabecalhos[CABECALHO_DO_ASAAS]
      const recebido = Array.isArray(bruto) ? bruto[0] : bruto
      if (!segredoConfere(recebido, o.segredoDoAviso)) return null
      const r = corpoDoAviso.safeParse(corpo)
      if (!r.success) return null
      const { id, event, payment } = r.data
      const pago = EVENTOS_DE_PAGAMENTO.has(event)
      // Evento autêntico que não fala de pagamento (ou sem o pagamento) fica registrado e
      // ignorado: responder 200 faz o Asaas parar de reenviar.
      if (pago && !payment) return null
      return {
        // Sem o id do evento, o par tipo e pagamento é a idempotência.
        idExterno: id ?? `${event}:${payment?.id ?? 'sem-pagamento'}`,
        tipo: pago ? 'pagamento_confirmado' : event.toLowerCase(),
        cobrancaIdExterno: payment?.id ?? 'sem-pagamento',
        valorEmCentavos: payment?.value === undefined ? null : Math.round(payment.value * 100),
        // Só vale como referência o que tem cara de id nosso (uuid).
        referencia: UUID.test(payment?.externalReference ?? '')
          ? payment!.externalReference!.toLowerCase()
          : null,
      }
    },
  }
}
