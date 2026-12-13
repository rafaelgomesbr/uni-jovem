import { describe, expect, it } from 'vitest'
import {
  CABECALHO_DO_ASAAS,
  ErroDoGateway,
  gatewayAsaas,
  linkDoAsaas,
  URL_DO_ASAAS,
} from '../src/cobranca/asaas.ts'
import { finalDoDocumento, lerDocumento } from '../src/cobranca/documento.ts'

/**
 * O adaptador do Asaas sem rede (D107): um `fetch` falso responde como o Asaas responderia. O que
 * importa aqui é o que SAI para o gateway (e o que nunca sai) e o que o aviso aceita.
 */

const SEGREDO = 'segredo-do-aviso-de-teste-com-mais-de-32-caracteres'
const CHAVE = 'chave-de-teste-do-asaas-que-nao-existe'
const COBRANCA = '0197aaaa-0000-7000-8000-000000000001'
const COMUNIDADE = '0197aaaa-0000-7000-8000-0000000000c1'

interface Chamada {
  metodo: string
  caminho: string
  cabecalhos: Record<string, string>
  corpo: Record<string, unknown> | null
}

type Resposta = { status?: number; corpo: unknown }

/** `fetch` falso: cada chamada cai na primeira regra cujo "MÉTODO caminho" começa igual. */
function asaasFalso(regras: Record<string, Resposta | ((c: Chamada) => Resposta)>) {
  const chamadas: Chamada[] = []
  const buscar = (async (url: string | URL | Request, init?: RequestInit) => {
    const u = new URL(String(url))
    const chamada: Chamada = {
      metodo: init?.method ?? 'GET',
      caminho: u.pathname.replace(/^\/v3/, '') + u.search,
      cabecalhos: init?.headers as Record<string, string>,
      corpo: init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : null,
    }
    chamadas.push(chamada)
    const chave = Object.keys(regras).find((k) =>
      `${chamada.metodo} ${chamada.caminho}`.startsWith(k),
    )
    if (!chave) return new Response('{}', { status: 500 })
    const regra = regras[chave]!
    const r = typeof regra === 'function' ? regra(chamada) : regra
    return new Response(JSON.stringify(r.corpo), { status: r.status ?? 200 })
  }) as typeof fetch
  return { buscar, chamadas }
}

const gateway = (buscar: typeof fetch, extra: { chave?: string | undefined } = {}) =>
  gatewayAsaas({
    chave: 'chave' in extra ? extra.chave : CHAVE,
    url: URL_DO_ASAAS.sandbox,
    urlPublica: 'https://unijovem.exemplo/',
    segredoDoAviso: SEGREDO,
    buscar,
    agora: () => new Date('2027-02-01T15:00:00Z'),
  })

const pedido = {
  cobrancaId: COBRANCA,
  comunidadeId: COMUNIDADE,
  descricao: 'Assinatura do Blesseven: Igreja da Vila (plano Igreja, mensal)',
  valorEmCentavos: 149_00,
  vencimento: new Date('2027-02-10T03:00:00Z'),
}

describe('CPF e CNPJ de quem paga', () => {
  it('aceita CPF e CNPJ válidos, com ou sem pontuação', () => {
    expect(lerDocumento('529.982.247-25')).toEqual({ tipo: 'cpf', valor: '52998224725' })
    expect(lerDocumento('52998224725')).toEqual({ tipo: 'cpf', valor: '52998224725' })
    expect(lerDocumento('11.222.333/0001-81')).toEqual({ tipo: 'cnpj', valor: '11222333000181' })
  })

  it('aceita o CNPJ com letras (formato de julho de 2026), em maiúsculas ou minúsculas', () => {
    // O exemplo da própria Receita Federal para o CNPJ alfanumérico.
    expect(lerDocumento('12.ABC.345/01DE-35')).toEqual({ tipo: 'cnpj', valor: '12ABC34501DE35' })
    expect(lerDocumento('12.abc.345/01de-35')?.valor).toBe('12ABC34501DE35')
    expect(lerDocumento('12.ABC.345/01DE-36')).toBeNull()
  })

  it('recusa dígito errado, tamanho errado e números repetidos', () => {
    for (const ruim of [
      '529.982.247-26',
      '11.222.333/0001-82',
      '111.111.111-11',
      '00000000000000',
      '123',
      '',
      'abc',
    ]) {
      expect(lerDocumento(ruim), ruim).toBeNull()
    }
  })

  it('do documento só ficam os dois últimos caracteres', () => {
    expect(finalDoDocumento(lerDocumento('11.222.333/0001-81')!)).toBe('81')
  })
})

describe('criar a cobrança não chama a rede', () => {
  it('devolve o link da nossa página, com token de 128 bits e identificador provisório', async () => {
    const { buscar, chamadas } = asaasFalso({})
    const c = await gateway(buscar).criarCobranca({
      ...pedido,
      nomeDaComunidade: 'Igreja da Vila',
      ciclo: 'mensal',
      chaveDeIdempotencia: `${COMUNIDADE}:1`,
    })
    expect(chamadas).toEqual([])
    expect(c.link).toMatch(/^https:\/\/unijovem\.exemplo\/assinatura\/[A-Za-z0-9_-]{22}$/)
    expect(c.idExterno).toMatch(/^uj_[0-9a-f]{24}$/)
    expect(c.tokenHash).toHaveLength(32)
  })
})

describe('abrir o pagamento', () => {
  it('cria o cliente e o pagamento, com a chave no cabeçalho e sem avisos do Asaas', async () => {
    const { buscar, chamadas } = asaasFalso({
      'GET /customers': { corpo: { data: [] } },
      'POST /customers': { corpo: { id: 'cus_1' } },
      'GET /payments': { corpo: { data: [] } },
      'POST /payments': {
        corpo: { id: 'pay_1', status: 'PENDING', invoiceUrl: 'https://sandbox.asaas.com/i/pay_1' },
      },
    })
    const r = await gateway(buscar).abrirPagamento!({
      ...pedido,
      pagador: { nome: 'Igreja da Vila', documento: '11222333000181' },
    })
    expect(r).toEqual({
      idExterno: 'pay_1',
      link: 'https://sandbox.asaas.com/i/pay_1',
      clienteExterno: 'cus_1',
    })
    expect(chamadas.map((c) => `${c.metodo} ${c.caminho.split('?')[0]}`)).toEqual([
      'GET /customers',
      'POST /customers',
      'GET /payments',
      'POST /payments',
    ])
    for (const c of chamadas) {
      expect(c.cabecalhos['access_token']).toBe(CHAVE)
      expect(c.cabecalhos['User-Agent']).toBe('uni-jovem-api')
    }
    expect(chamadas[1]!.corpo).toEqual({
      name: 'Igreja da Vila',
      cpfCnpj: '11222333000181',
      externalReference: COMUNIDADE,
      notificationDisabled: true,
    })
    expect(chamadas[3]!.corpo).toEqual({
      customer: 'cus_1',
      billingType: 'UNDEFINED',
      value: 149,
      dueDate: '2027-02-10',
      description: pedido.descricao,
      externalReference: COBRANCA,
    })
  })

  it('cliente que já existe no Asaas é reaproveitado', async () => {
    const { buscar, chamadas } = asaasFalso({
      'GET /customers': { corpo: { data: [{ id: 'cus_antigo' }] } },
      'GET /payments': { corpo: { data: [] } },
      'POST /payments': {
        corpo: { id: 'pay_2', invoiceUrl: 'https://www.asaas.com/i/pay_2' },
      },
    })
    const r = await gateway(buscar).abrirPagamento!({
      ...pedido,
      pagador: { nome: 'Igreja da Vila', documento: '11222333000181' },
    })
    expect(r.clienteExterno).toBe('cus_antigo')
    expect(chamadas.some((c) => c.metodo === 'POST' && c.caminho === '/customers')).toBe(false)
  })

  it('abrir de novo não cria outro pagamento: o que está em aberto volta', async () => {
    const { buscar, chamadas } = asaasFalso({
      'GET /payments': {
        corpo: {
          data: [
            {
              id: 'pay_1',
              status: 'PENDING',
              customer: 'cus_1',
              invoiceUrl: 'https://sandbox.asaas.com/i/pay_1',
            },
          ],
        },
      },
    })
    const r = await gateway(buscar).abrirPagamento!({
      ...pedido,
      pagador: { nome: 'Igreja da Vila', clienteExterno: 'cus_1' },
    })
    expect(r.idExterno).toBe('pay_1')
    expect(chamadas.map((c) => c.metodo)).toEqual(['GET'])
    expect(chamadas[0]!.caminho).toContain(`externalReference=${COBRANCA}`)
  })

  it('mudou quem paga: o pagamento antigo é cancelado e outro nasce no nome novo', async () => {
    const { buscar, chamadas } = asaasFalso({
      'GET /customers': { corpo: { data: [{ id: 'cus_novo' }] } },
      'GET /payments': {
        corpo: {
          data: [
            {
              id: 'pay_1',
              status: 'PENDING',
              customer: 'cus_1',
              invoiceUrl: 'https://sandbox.asaas.com/i/pay_1',
            },
          ],
        },
      },
      'DELETE /payments/pay_1': { corpo: { deleted: true } },
      'POST /payments': {
        corpo: { id: 'pay_9', invoiceUrl: 'https://sandbox.asaas.com/i/pay_9' },
      },
    })
    const r = await gateway(buscar).abrirPagamento!({
      ...pedido,
      pagador: { nome: 'Marta Lima', documento: '52998224725' },
    })
    expect(r).toMatchObject({ idExterno: 'pay_9', clienteExterno: 'cus_novo' })
    expect(chamadas.map((c) => c.metodo)).toEqual(['GET', 'GET', 'DELETE', 'POST'])
  })

  it('cobrança em atraso vence hoje no Asaas (ele não aceita vencimento no passado)', async () => {
    const { buscar, chamadas } = asaasFalso({
      'GET /payments': { corpo: { data: [] } },
      'POST /payments': {
        corpo: { id: 'pay_3', invoiceUrl: 'https://sandbox.asaas.com/i/pay_3' },
      },
    })
    await gateway(buscar).abrirPagamento!({
      ...pedido,
      vencimento: new Date('2027-01-20T03:00:00Z'),
      pagador: { nome: 'Igreja da Vila', clienteExterno: 'cus_1' },
    })
    expect(chamadas.at(-1)!.corpo!['dueDate']).toBe('2027-02-01')
  })

  it('erro do Asaas vira um erro sem o corpo da resposta (ele pode repetir o documento)', async () => {
    const { buscar } = asaasFalso({
      'GET /customers': { corpo: { data: [] } },
      'POST /customers': {
        status: 400,
        corpo: { errors: [{ description: 'CPF 52998224725 inválido' }] },
      },
    })
    const erro = await gateway(buscar).abrirPagamento!({
      ...pedido,
      pagador: { nome: 'Marta', documento: '52998224725' },
    }).catch((e: unknown) => e)
    expect(erro).toBeInstanceOf(ErroDoGateway)
    expect((erro as ErroDoGateway).status).toBe(400)
    expect(String((erro as Error).message)).not.toContain('52998224725')
  })

  it('link de fatura que não é do Asaas é recusado', async () => {
    expect(linkDoAsaas('https://www.asaas.com/i/abc')).toBe('https://www.asaas.com/i/abc')
    expect(linkDoAsaas('https://sandbox.asaas.com/i/abc')).toBe('https://sandbox.asaas.com/i/abc')
    for (const ruim of [
      'http://www.asaas.com/i/abc',
      'https://asaas.com.exemplo/i/abc',
      'https://exemplo.com/asaas.com',
      'ftp://www.asaas.com/i/abc',
      '',
      undefined,
    ]) {
      expect(linkDoAsaas(ruim), String(ruim)).toBeNull()
    }
    const { buscar } = asaasFalso({
      'GET /payments': { corpo: { data: [] } },
      'POST /payments': { corpo: { id: 'pay_4', invoiceUrl: 'https://exemplo.com/i/pay_4' } },
    })
    await expect(
      gateway(buscar).abrirPagamento!({
        ...pedido,
        pagador: { nome: 'Igreja da Vila', clienteExterno: 'cus_1' },
      }),
    ).rejects.toBeInstanceOf(ErroDoGateway)
  })

  it('sem a chave configurada, nada sai para a rede', async () => {
    const { buscar, chamadas } = asaasFalso({})
    await expect(
      gateway(buscar, { chave: undefined }).abrirPagamento!({
        ...pedido,
        pagador: { nome: 'Igreja da Vila', documento: '11222333000181' },
      }),
    ).rejects.toBeInstanceOf(ErroDoGateway)
    expect(chamadas).toEqual([])
  })

  it('cancelar um pagamento que o Asaas já não tem não é erro', async () => {
    const { buscar } = asaasFalso({ 'DELETE /payments/pay_1': { status: 404, corpo: {} } })
    await expect(gateway(buscar).cancelarCobranca!('pay_1')).resolves.toBeUndefined()
  })
})

describe('aviso do Asaas', () => {
  const g = gateway(asaasFalso({}).buscar)
  const comSegredo = { [CABECALHO_DO_ASAAS]: SEGREDO }
  const corpo = (event: string, extra: object = {}) => ({
    id: 'evt_1',
    event,
    payment: { id: 'pay_1', value: 149, ...extra },
  })

  it('sem o segredo, com o segredo errado ou com corpo torto: recusado', () => {
    expect(g.conferirAviso({}, corpo('PAYMENT_RECEIVED'))).toBeNull()
    expect(g.conferirAviso({ [CABECALHO_DO_ASAAS]: 'outro' }, corpo('PAYMENT_RECEIVED'))).toBeNull()
    expect(g.conferirAviso(comSegredo, { nada: true })).toBeNull()
    expect(g.conferirAviso(comSegredo, null)).toBeNull()
  })

  it('recebido e confirmado viram pagamento confirmado, com o valor em centavos', () => {
    for (const evento of ['PAYMENT_RECEIVED', 'PAYMENT_CONFIRMED']) {
      expect(g.conferirAviso(comSegredo, corpo(evento))).toEqual({
        idExterno: 'evt_1',
        tipo: 'pagamento_confirmado',
        cobrancaIdExterno: 'pay_1',
        valorEmCentavos: 149_00,
        referencia: null,
      })
    }
    // 119,9 em ponto flutuante não pode virar 11989.
    expect(
      g.conferirAviso(comSegredo, corpo('PAYMENT_RECEIVED', { value: 119.9 }))?.valorEmCentavos,
    ).toBe(119_90)
  })

  it('os outros eventos ficam com o próprio nome, para registrar e ignorar', () => {
    expect(g.conferirAviso(comSegredo, corpo('PAYMENT_OVERDUE'))?.tipo).toBe('payment_overdue')
    expect(g.conferirAviso(comSegredo, corpo('PAYMENT_REFUNDED'))?.tipo).toBe('payment_refunded')
  })

  it('sem o id do evento, o tipo e o pagamento fazem a idempotência', () => {
    expect(
      g.conferirAviso(comSegredo, { event: 'PAYMENT_RECEIVED', payment: { id: 'pay_7' } }),
    ).toEqual({
      idExterno: 'PAYMENT_RECEIVED:pay_7',
      tipo: 'pagamento_confirmado',
      cobrancaIdExterno: 'pay_7',
      valorEmCentavos: null,
      referencia: null,
    })
  })

  it('a referência externa só vale quando é um id nosso', () => {
    const ler = (externalReference: unknown) =>
      g.conferirAviso(comSegredo, corpo('PAYMENT_RECEIVED', { externalReference }))?.referencia
    expect(ler(COBRANCA)).toBe(COBRANCA)
    expect(ler(COBRANCA.toUpperCase())).toBe(COBRANCA)
    expect(ler('qualquer coisa')).toBeNull()
    expect(ler(null)).toBeNull()
  })

  it('o aviso nunca devolve dado de quem pagou', () => {
    const lido = g.conferirAviso(comSegredo, {
      id: 'evt_2',
      event: 'PAYMENT_RECEIVED',
      payment: {
        id: 'pay_1',
        value: 149,
        customer: 'cus_1',
        creditCard: { creditCardNumber: '8829', creditCardBrand: 'VISA' },
      },
    })
    expect(Object.keys(lido!).sort()).toEqual([
      'cobrancaIdExterno',
      'idExterno',
      'referencia',
      'tipo',
      'valorEmCentavos',
    ])
  })
})
