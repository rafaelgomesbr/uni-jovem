import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { CABECALHO_DO_ASAAS } from '../../src/cobranca/asaas.ts'
import { executarCicloDeCobranca, type DependenciasDaCobranca } from '../../src/cobranca/ciclo.ts'
import { carregarConfig, ConfigInvalida } from '../../src/config.ts'
import type { Correio, Mensagem } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Página de assinatura e gateway real (D107), no Postgres de verdade e com um Asaas falso no
 * lugar da rede: o ciclo cria a cobrança com o link da nossa página, a igreja diz quem paga, o
 * pagamento nasce no gateway e o aviso confirma (ou não, se o valor veio menor).
 */

const SEGREDO = 'segredo-do-aviso-de-teste-com-mais-de-32-caracteres'
const DONO = 'dono@exemplo.test'
const config = carregarConfig(
  envDeTeste({
    GATEWAY_AVISO_SEGREDO: SEGREDO,
    ASAAS_CHAVE: 'chave-de-teste-do-asaas-que-nao-existe',
    SUPORTE_EMAIL: DONO,
  }),
)
const DIA = 24 * 60 * 60_000
const CNPJ = '11.222.333/0001-81'

let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
const enviados: Mensagem[] = []
const correio: Correio = {
  modo: 'arquivo',
  async enviar(m) {
    enviados.push(m)
  },
}

// ---------------------------------------------------------------- o Asaas falso

interface PagamentoFalso {
  id: string
  status: string
  customer: string
  invoiceUrl: string
  value: number
  externalReference: string
}
const asaas = {
  fora: false,
  chamadas: [] as { metodo: string; caminho: string; corpo: Record<string, unknown> | null }[],
  clientes: new Map<string, string>(),
  pagamentos: [] as PagamentoFalso[],
}

const json = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status })

const buscarDoGateway = (async (url: string | URL | Request, init?: RequestInit) => {
  const u = new URL(String(url))
  const metodo = init?.method ?? 'GET'
  const caminho = u.pathname.replace(/^\/v3/, '')
  const corpo = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null
  asaas.chamadas.push({ metodo, caminho, corpo })
  if (asaas.fora) return json({ errors: [{ description: 'fora do ar' }] }, 503)
  if (metodo === 'GET' && caminho === '/customers') {
    const id = asaas.clientes.get(u.searchParams.get('cpfCnpj') ?? '')
    return json({ data: id ? [{ id }] : [] })
  }
  if (metodo === 'POST' && caminho === '/customers') {
    const id = `cus_${asaas.clientes.size + 1}`
    asaas.clientes.set(String(corpo!['cpfCnpj']), id)
    return json({ id })
  }
  if (metodo === 'GET' && caminho === '/payments') {
    const ref = u.searchParams.get('externalReference')
    return json({ data: asaas.pagamentos.filter((p) => p.externalReference === ref) })
  }
  if (metodo === 'POST' && caminho === '/payments') {
    const id = `pay_${asaas.pagamentos.length + 1}`
    const novo: PagamentoFalso = {
      id,
      status: 'PENDING',
      customer: String(corpo!['customer']),
      invoiceUrl: `https://sandbox.asaas.com/i/${id}`,
      value: Number(corpo!['value']),
      externalReference: String(corpo!['externalReference']),
    }
    asaas.pagamentos.push(novo)
    return json(novo)
  }
  if (metodo === 'DELETE' && caminho.startsWith('/payments/')) {
    const p = asaas.pagamentos.find((x) => x.id === caminho.split('/')[2])
    if (!p) return json({}, 404)
    p.status = 'DELETED'
    return json({ deleted: true, id: p.id })
  }
  return json({}, 500)
}) as typeof fetch

// ---------------------------------------------------------------- apoio

const ciclo = (agora?: Date) => {
  const d: DependenciasDaCobranca = {
    correio,
    config,
    buscarDoGateway,
    ...(agora ? { agora } : {}),
  }
  return executarCicloDeCobranca(b.dono, d)
}

const ver = (token: string, consulta = '') =>
  app.inject({ method: 'GET', url: `/assinatura/${token}${consulta}` })

const enviar = (token: string, campos: Record<string, string>) =>
  app.inject({
    method: 'POST',
    url: `/assinatura/${token}`,
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: new URLSearchParams(campos).toString(),
  })

const aviso = (corpo: object, segredo: string | null = SEGREDO) =>
  app.inject({
    method: 'POST',
    url: '/api/v1/gateway/aviso',
    headers: segredo === null ? {} : { [CABECALHO_DO_ASAAS]: segredo },
    payload: corpo,
  })

interface Cobranca {
  id: string
  situacao: string
  valor_centavos: number
  id_externo: string
  link: string
  link_de_pagamento: string | null
  pagamento_aberto_em: Date | null
  cancelada_no_gateway_em: Date | null
}

async function cobrancas(com: string): Promise<Cobranca[]> {
  return (
    await b.su.query<Cobranca>(
      `select id, situacao, valor_centavos, id_externo, link, link_de_pagamento,
              pagamento_aberto_em, cancelada_no_gateway_em
         from uj.cobrancas where comunidade_id = $1 order by criada_em`,
      [com],
    )
  ).rows
}

const situacaoDa = async (com: string) =>
  (
    await b.su.query<{ situacao: string }>(
      'select situacao from uj.assinaturas where comunidade_id = $1',
      [com],
    )
  ).rows[0]!.situacao

/** Deixa a igreja em teste terminando em 30 dias e roda o ciclo sete dias antes do fim. */
async function cobrar(com: string): Promise<{ cobranca: Cobranca; token: string }> {
  await b.su.query('delete from uj.cobrancas where comunidade_id = $1', [com])
  await b.su.query(
    `update uj.assinaturas set situacao = 'teste', teste_desde = now() - interval '30 days',
            teste_ate = now() + interval '30 days', pago_ate = null, tolerancia_ate = null,
            fundador = false, preco_travado_ate = null,
            cobranca_ligada_em = coalesce(cobranca_ligada_em, now())
      where comunidade_id = $1`,
    [com],
  )
  await ciclo(new Date(Date.now() + 23 * DIA + 1000))
  const cobranca = (await cobrancas(com)).at(-1)!
  return { cobranca, token: cobranca.link.split('/').at(-1)! }
}

let criador: Pessoa
let com: string
let admin: Pessoa
let outra: string

beforeAll(async () => {
  b = await novoBanco()
  app = criarServidor(config, {
    api: b.api,
    auth: b.auth,
    correio,
    fatorDeLimitePorIp: 100,
    buscarDoGateway,
  })
  await app.ready()
  criador = await pessoaComSessao(b, app, config, 'Criador do Checkout', { criador: true })
  com = await criarComunidade(b, 'Igreja da Vila')
  admin = await pessoaComSessao(b, app, config, 'Admin da Vila')
  await vincular(b, admin.id, com, 'admin')
  outra = await criarComunidade(b, 'Comunidade do Centro')
  await b.dono.query(
    `update uj.configuracao_da_cobranca set ativa = true, gateway = 'asaas', ligada_por = $1
      where id = 1`,
    [criador.id],
  )
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('configuração do gateway real', () => {
  it('fora da produção só o sandbox do Asaas é aceito; em produção, só a API real', () => {
    expect(() => carregarConfig(envDeTeste({ ASAAS_URL: 'https://api.asaas.com/v3' }))).toThrow(
      ConfigInvalida,
    )
    expect(
      carregarConfig(envDeTeste({ ASAAS_URL: 'https://api-sandbox.asaas.com/v3' })).ASAAS_URL,
    ).toBe('https://api-sandbox.asaas.com/v3')
    expect(() =>
      carregarConfig(envDeTeste({ ASAAS_URL: 'http://api-sandbox.asaas.com/v3' })),
    ).toThrow(ConfigInvalida)
  })

  it('com o Asaas e sem a chave da API, o ciclo não cobra ninguém e diz o que falta', async () => {
    const semChave = carregarConfig(envDeTeste({ GATEWAY_AVISO_SEGREDO: SEGREDO }))
    const r = await executarCicloDeCobranca(b.dono, { correio, config: semChave })
    expect(r).toMatchObject({ erro: 'configuracao_incompleta', faltas: ['ASAAS_CHAVE'] })
  })
})

describe('do ciclo à página de assinatura', () => {
  let token: string
  let cobranca: Cobranca

  it('o ciclo cria a cobrança local, com o link da nossa página, sem chamar o gateway', async () => {
    enviados.length = 0
    asaas.chamadas.length = 0
    ;({ cobranca, token } = await cobrar(com))
    expect(cobranca).toMatchObject({
      situacao: 'pendente',
      valor_centavos: 149_00,
      link_de_pagamento: null,
      pagamento_aberto_em: null,
    })
    expect(cobranca.id_externo).toMatch(/^uj_/)
    expect(cobranca.link).toMatch(/\/assinatura\/[A-Za-z0-9_-]{22}$/)
    expect(cobranca.link).not.toContain(cobranca.id)
    expect(asaas.chamadas).toEqual([])
    const emails = enviados.filter((m) => m.para === admin.email)
    expect(emails).toHaveLength(1)
    expect(emails[0]!.corpo).toContain(cobranca.link)
    expect(emails[0]!.corpo).toContain('R$ 149,00')
  })

  it('a página mostra a igreja, o plano, o valor e pergunta quem paga; não vai para a busca', async () => {
    const r = await ver(token)
    expect(r.statusCode).toBe(200)
    expect(r.body).toContain('Assinatura de Igreja da Vila')
    expect(r.body).toContain('Igreja, mensal')
    expect(r.body).toContain('R$ 149,00')
    expect(r.body).toContain('Nome completo ou razão social')
    // Quem paga lê o que está contratando antes de informar o documento.
    expect(r.body).toContain('<a href="/contrato">Contrato de Assinatura</a>')
    expect(r.body).toContain('CPF ou CNPJ')
    expect(r.body).toContain('Ambiente de teste')
    expect(r.body).not.toContain('—')
    expect(r.headers['x-robots-tag']).toBe('noindex, nofollow')
    expect(r.headers['cache-control']).toBe('no-store')
    expect(r.headers['referrer-policy']).toBe('no-referrer')
    expect(String(r.headers['content-security-policy'])).toContain("frame-ancestors 'none'")
  })

  it('token torto ou desconhecido: 404, sem dizer se a cobrança existe', async () => {
    expect((await ver('curto')).statusCode).toBe(404)
    expect((await ver('A'.repeat(22))).statusCode).toBe(404)
    expect((await enviar('A'.repeat(22), { nome: 'X', documento: CNPJ })).statusCode).toBe(404)
  })

  it('documento que não confere: 422, o que foi escrito volta e nada sai para o gateway', async () => {
    asaas.chamadas.length = 0
    const r = await enviar(token, { nome: 'Igreja da Vila', documento: '11.222.333/0001-82' })
    expect(r.statusCode).toBe(422)
    expect(r.body).toContain('Confira o CPF ou o CNPJ')
    expect(r.body).toContain('value="Igreja da Vila"')
    expect(r.body).toContain('value="11.222.333/0001-82"')
    const semNome = await enviar(token, { nome: '', documento: CNPJ })
    expect(semNome.statusCode).toBe(422)
    expect(semNome.body).toContain('Escreva o nome de quem paga')
    expect(asaas.chamadas).toEqual([])
  })

  it('gateway fora do ar: 502 com frase humana, e a cobrança não muda', async () => {
    asaas.fora = true
    const r = await enviar(token, { nome: 'Igreja da Vila', documento: CNPJ })
    asaas.fora = false
    expect(r.statusCode).toBe(502)
    expect(r.body).toContain('Não conseguimos abrir o pagamento agora')
    expect(r.body).not.toContain('fora do ar')
    expect((await cobrancas(com))[0]).toMatchObject({ link_de_pagamento: null })
    asaas.clientes.clear()
    asaas.pagamentos.length = 0
  })

  it('confirmar quem paga cria o cliente e o pagamento e mostra o botão para a página do Asaas', async () => {
    asaas.chamadas.length = 0
    const r = await enviar(token, { nome: ' Igreja da Vila ', documento: CNPJ })
    expect(r.statusCode).toBe(200)
    expect(r.body).toContain('Tudo certo')
    expect(r.body).toContain('href="https://sandbox.asaas.com/i/pay_1"')
    expect(r.body).toContain('R$ 149,00')

    const criado = asaas.chamadas.find((c) => c.metodo === 'POST' && c.caminho === '/payments')!
    expect(criado.corpo).toMatchObject({
      customer: 'cus_1',
      billingType: 'UNDEFINED',
      value: 149,
      externalReference: cobranca.id,
    })
    const depois = (await cobrancas(com))[0]!
    expect(depois).toMatchObject({
      situacao: 'pendente',
      id_externo: 'pay_1',
      link_de_pagamento: 'https://sandbox.asaas.com/i/pay_1',
    })
    expect(depois.pagamento_aberto_em).not.toBeNull()
  })

  it('do documento só ficam o tipo e os dois últimos números; nada dele vai para a auditoria', async () => {
    const pagador = (await b.su.query('select * from uj.pagadores where assinatura_id = $1', [com]))
      .rows[0]!
    expect(pagador).toMatchObject({
      nome: 'Igreja da Vila',
      tipo_do_documento: 'cnpj',
      final_do_documento: '81',
      cliente_externo: 'cus_1',
    })
    const tudo = JSON.stringify([
      pagador,
      (await b.su.query('select * from uj.cobrancas where comunidade_id = $1', [com])).rows,
      (await b.su.query("select * from uj.auditoria where acao = 'plataforma.pagamento_aberto'"))
        .rows,
    ])
    expect(tudo).not.toContain('11222333000181')
    expect(tudo).not.toContain('11.222.333')
    expect(
      (
        await b.su.query<{ detalhes: unknown; comunidade_id: string | null }>(
          "select detalhes, comunidade_id from uj.auditoria where acao = 'plataforma.pagamento_aberto'",
        )
      ).rows,
    ).toEqual([{ detalhes: { documento: 'cnpj' }, comunidade_id: null }])
  })

  it('a API não lê nem grava quem paga direto na tabela (só pelas funções)', async () => {
    const ctx = { contaId: admin.id, comunidadeId: com }
    for (const sql of [
      'select * from uj.pagadores',
      "update uj.pagadores set nome = 'x'",
      "update uj.cobrancas set link_de_pagamento = 'x'",
    ]) {
      await expect(b.comoApi(ctx, sql), sql).rejects.toThrow(/permission denied/)
    }
  })

  it('voltar ao link mostra quem paga (sem o número) e não cria outro pagamento', async () => {
    const r = await ver(token)
    expect(r.body).toContain('Igreja da Vila, CNPJ com final 81.')
    expect(r.body).toContain('Trocar quem paga')
    expect(r.body).not.toContain('11222333000181')
    expect((await ver(token, '?trocar=1')).body).toContain('Manter quem já paga')

    asaas.chamadas.length = 0
    const de_novo = await enviar(token, { manter: '1' })
    expect(de_novo.statusCode).toBe(200)
    expect(de_novo.body).toContain('href="https://sandbox.asaas.com/i/pay_1"')
    expect(asaas.chamadas.map((c) => `${c.metodo} ${c.caminho}`)).toEqual(['GET /payments'])
    expect(asaas.pagamentos).toHaveLength(1)
  })

  it('aviso sem o segredo do Asaas: 401 e nada muda', async () => {
    const corpo = { id: 'evt_x', event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1', value: 149 } }
    expect((await aviso(corpo, null)).statusCode).toBe(401)
    expect((await aviso(corpo, 'segredo-errado')).statusCode).toBe(401)
    expect(await situacaoDa(com)).toBe('teste')
  })

  it('pagamento com valor menor não confirma, e o dono é avisado sem dado de ninguém', async () => {
    enviados.length = 0
    const r = await aviso({
      id: 'evt_menor',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_1', value: 1.49 },
    })
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual({ ok: true, resultado: 'valor_divergente' })
    expect(await situacaoDa(com)).toBe('teste')
    expect((await cobrancas(com))[0]!.situacao).toBe('pendente')
    await new Promise((ok) => setTimeout(ok, 50))
    const aoDono = enviados.filter((m) => m.para === DONO)
    expect(aoDono).toHaveLength(1)
    expect(aoDono[0]!.corpo).toContain('valor menor')
    expect(aoDono[0]!.corpo).not.toContain('Igreja da Vila')
    // O mesmo aviso de novo não avisa de novo.
    expect(
      (
        await aviso({
          id: 'evt_menor',
          event: 'PAYMENT_RECEIVED',
          payment: { id: 'pay_1', value: 1.49 },
        })
      ).json().resultado,
    ).toBe('repetido')
    await new Promise((ok) => setTimeout(ok, 50))
    expect(enviados.filter((m) => m.para === DONO)).toHaveLength(1)
  })

  it('pagamento com o valor certo: a assinatura fica em dia; o segundo aviso não paga de novo', async () => {
    const r = await aviso({
      id: 'evt_pago',
      event: 'PAYMENT_CONFIRMED',
      payment: { id: 'pay_1', value: 149 },
    })
    expect(r.json()).toEqual({ ok: true, resultado: 'pago' })
    expect(await situacaoDa(com)).toBe('ativa')
    expect((await cobrancas(com))[0]!.situacao).toBe('paga')
    // No cartão, o Asaas confirma e depois avisa que recebeu: outro evento, mesma cobrança.
    expect(
      (
        await aviso({
          id: 'evt_recebido',
          event: 'PAYMENT_RECEIVED',
          payment: { id: 'pay_1', value: 149 },
        })
      ).json().resultado,
    ).toBe('ja_paga')
  })

  it('depois de paga, o link diz que está pago e não abre pagamento de novo', async () => {
    expect((await ver(token)).body).toContain('Esta cobrança já foi paga')
    asaas.chamadas.length = 0
    const r = await enviar(token, { manter: '1' })
    expect(r.statusCode).toBe(200)
    expect(r.body).toContain('Esta cobrança já foi paga')
    expect(asaas.chamadas).toEqual([])
  })

  it('estorno e contestação ficam registrados, não mudam a assinatura e avisam o dono', async () => {
    enviados.length = 0
    const r = await aviso({
      id: 'evt_estorno',
      event: 'PAYMENT_REFUNDED',
      payment: { id: 'pay_1', value: 149 },
    })
    expect(r.json()).toEqual({ ok: true, resultado: 'ignorado' })
    expect(await situacaoDa(com)).toBe('ativa')
    await new Promise((ok) => setTimeout(ok, 50))
    expect(enviados.filter((m) => m.para === DONO)).toHaveLength(1)
    // Vencida é só registro: sem e-mail ao dono.
    await aviso({ id: 'evt_vencida', event: 'PAYMENT_OVERDUE', payment: { id: 'pay_1' } })
    await new Promise((ok) => setTimeout(ok, 50))
    expect(enviados.filter((m) => m.para === DONO)).toHaveLength(1)
  })
})

describe('trocar quem paga e cancelar no gateway', () => {
  let token: string

  it('a próxima cobrança já vem com quem pagou a anterior; trocar cancela o pagamento antigo', async () => {
    ;({ token } = await cobrar(com))
    asaas.pagamentos.length = 0
    expect((await ver(token)).body).toContain('Igreja da Vila, CNPJ com final 81.')
    await enviar(token, { manter: '1' })
    expect(asaas.pagamentos.map((p) => [p.id, p.customer, p.status])).toEqual([
      ['pay_1', 'cus_1', 'PENDING'],
    ])

    const r = await enviar(token, { nome: 'Marta Lima', documento: '529.982.247-25' })
    expect(r.statusCode).toBe(200)
    expect(asaas.pagamentos.map((p) => [p.id, p.customer, p.status])).toEqual([
      ['pay_1', 'cus_1', 'DELETED'],
      ['pay_2', 'cus_2', 'PENDING'],
    ])
    expect((await cobrancas(com)).at(-1)).toMatchObject({ id_externo: 'pay_2' })
    expect((await ver(token)).body).toContain('Marta Lima, CPF com final 25.')
  })

  it('cobrança cancelada aqui com pagamento aberto é cancelada no gateway, uma vez só', async () => {
    await b.su.query(
      `update uj.cobrancas set situacao = 'cancelada', motivo_do_cancelamento = 'mudanca'
        where comunidade_id = $1 and situacao = 'pendente'`,
      [com],
    )
    await b.su.query("update uj.assinaturas set situacao = 'isenta' where comunidade_id = $1", [
      com,
    ])
    asaas.chamadas.length = 0
    const r = await ciclo()
    expect(r).toMatchObject({ canceladas_no_gateway: 1, falhas_ao_cancelar: 0 })
    expect(asaas.chamadas.map((c) => `${c.metodo} ${c.caminho}`)).toEqual([
      'DELETE /payments/pay_2',
    ])
    expect(asaas.pagamentos.at(-1)!.status).toBe('DELETED')
    expect((await cobrancas(com)).at(-1)!.cancelada_no_gateway_em).not.toBeNull()
    expect((await ver(token)).body).toContain('Nada a pagar neste link')

    asaas.chamadas.length = 0
    expect(await ciclo()).toMatchObject({ canceladas_no_gateway: 0 })
    expect(asaas.chamadas).toEqual([])
  })
})

describe('aviso de um pagamento que não chegou a ser gravado aqui', () => {
  it('sem a referência, fica como desconhecida; com o id da nossa cobrança, paga e passa a apontar para o pagamento', async () => {
    const { cobranca } = await cobrar(outra)
    expect(cobranca.id_externo).toMatch(/^uj_/)
    expect(
      (
        await aviso({
          id: 'evt_sem_ref',
          event: 'PAYMENT_RECEIVED',
          payment: { id: 'pay_perdido', value: 149 },
        })
      ).json().resultado,
    ).toBe('desconhecida')
    expect(await situacaoDa(outra)).toBe('teste')

    const r = await aviso({
      id: 'evt_com_ref',
      event: 'PAYMENT_RECEIVED',
      payment: { id: 'pay_perdido', value: 149, externalReference: cobranca.id },
    })
    expect(r.json()).toEqual({ ok: true, resultado: 'pago' })
    expect(await situacaoDa(outra)).toBe('ativa')
    expect((await cobrancas(outra)).at(-1)).toMatchObject({
      situacao: 'paga',
      id_externo: 'pay_perdido',
    })
  })

  it('referência de uma cobrança com valor menor também não confirma', async () => {
    const { cobranca } = await cobrar(outra)
    expect(
      (
        await aviso({
          id: 'evt_ref_menor',
          event: 'PAYMENT_RECEIVED',
          payment: { id: 'pay_menor', value: 10, externalReference: cobranca.id },
        })
      ).json().resultado,
    ).toBe('valor_divergente')
    expect((await cobrancas(outra)).at(-1)).toMatchObject({ situacao: 'pendente' })
  })
})

describe('a página só existe com o gateway real', () => {
  it('com o gateway simulado no banco, o link da assinatura responde 404', async () => {
    await b.su.query("update uj.assinaturas set situacao = 'teste' where comunidade_id = $1", [
      outra,
    ])
    const { token } = await cobrar(outra)
    expect((await ver(token)).statusCode).toBe(200)
    await b.dono.query("update uj.configuracao_da_cobranca set gateway = 'simulado' where id = 1")
    expect((await ver(token)).statusCode).toBe(404)
    expect((await enviar(token, { nome: 'Centro', documento: CNPJ })).statusCode).toBe(404)
    await b.dono.query("update uj.configuracao_da_cobranca set gateway = 'asaas' where id = 1")
  })
})
