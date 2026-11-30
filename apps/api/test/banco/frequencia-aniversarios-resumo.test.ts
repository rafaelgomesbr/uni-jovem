import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { emTransacao } from '../../src/banco/contexto.ts'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, SENHA_PADRAO, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Aniversários, frequência por pessoa e resumo do mês (D94, migração 0039).
 *
 * Elenco da Igreja Central (todos entraram há um ano): Ada (admin), Olga (organizadora), Lia
 * (membro, líder da Música), Caio e Duda (membros da Música), Beto, Eva e Hugo (membros sem
 * ministério), Ana (membro que entrou há 12 dias) e Gil (membro desativado). Otto é admin da
 * Igreja Vizinha. O resumo do mês usa uma terceira comunidade, com datas fixas de março de 2025,
 * e a regra de quais encontros contam com um líder de dois ministérios usa uma quarta.
 *
 * Encontros passados da Central (dias atrás): Música M1 (35), M2 (28), M3 (21), M4 (14), M5 (7);
 * Geral G0 (200), G1 (30), G2 (10). Sem efeito na frequência: um cancelado (5) com presença, um
 * Geral sem presença (3) e um em andamento (começou há 10 minutos) com presença. Para quem não é
 * da Música, só os do Geral contam.
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let outra: string
let musica: string
const p: Record<string, Pessoa> = {}
const v: Record<string, string> = {}
const ev: Record<string, string> = {}

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
const req = (metodo: Metodo, caminho: string, quem: Pessoa, corpo?: object, c = com) =>
  app.inject({
    method: metodo,
    url: caminho.startsWith('/api/') ? caminho : `/api/v1/c/${c}${caminho}`,
    headers: quem.auth,
    ...(corpo ? { payload: corpo } : {}),
  })

/** Roda SQL como `uj_api` no contexto de `quem` na comunidade dada (sem passar pela API). */
const comoApi = <T = Record<string, unknown>>(
  quem: Pessoa,
  sql: string,
  params: unknown[] = [],
  c = com,
) => b.comoApi<T>({ contaId: quem.id, comunidadeId: c }, sql, params)

/** Roda SQL como superusuário com o contexto de `quem` (para as funções internas, sem grant). */
const comoSu = <T = Record<string, unknown>>(
  quem: Pessoa,
  sql: string,
  params: unknown[] = [],
  c = com,
) =>
  emTransacao(
    b.su,
    { contaId: quem.id, comunidadeId: c },
    async (cli) => (await cli.query(sql, params)).rows as T[],
  )

/** O erro do Postgres (código) de uma chamada que precisa falhar. */
async function codigoDoErro(promessa: Promise<unknown>): Promise<string | undefined> {
  try {
    await promessa
  } catch (e) {
    return (e as { code?: string }).code
  }
  throw new Error('era para falhar')
}

/** Encontro gravado direto no banco (o app não cria encontro no passado). */
async function encontro(
  comunidade: string,
  titulo: string,
  inicio: string,
  extra: { ministerio?: string | null | undefined; status?: string; duracao?: number } = {},
) {
  const { rows } = await b.su.query<{ id: string }>(
    `insert into uj.eventos (comunidade_id, titulo, categoria, inicio, duracao_min, fuso, criado_por,
                             status, ministerio_id)
     values ($1, $2, 'Outra', $3::timestamptz, $4, 'America/Sao_Paulo',
             (select conta_id from uj.vinculos where comunidade_id = $1 order by criado_em limit 1),
             $5, $6) returning id`,
    [
      comunidade,
      titulo,
      inicio,
      extra.duracao ?? 60,
      extra.status ?? 'publicado',
      extra.ministerio ?? null,
    ],
  )
  return rows[0]!.id
}

const diasAtras = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString()

async function presenca(
  comunidade: string,
  eventoId: string,
  quem: { vinculo?: string; inscricao?: string; avulso?: string },
) {
  await b.su.query(
    `insert into uj.presencas (comunidade_id, evento_id, vinculo_id, inscricao_id, nome_avulso, origem,
                               registrada_por, chave_idempotencia)
     values ($1, $2, $3, $4, $5, 'manual',
             (select id from uj.vinculos where comunidade_id = $1 order by criado_em limit 1),
             gen_random_uuid())`,
    [comunidade, eventoId, quem.vinculo ?? null, quem.inscricao ?? null, quem.avulso ?? null],
  )
}

async function inscricaoDeMembro(comunidade: string, eventoId: string, vinculoId: string) {
  const { rows } = await b.su.query<{ id: string }>(
    `insert into uj.inscricoes (comunidade_id, evento_id, origem, vinculo_id, nome, estado)
     values ($1, $2, 'membro', $3, 'Inscrita', 'confirmada') returning id`,
    [comunidade, eventoId, vinculoId],
  )
  return rows[0]!.id
}

beforeAll(async () => {
  b = await novoBanco()
  app = criarServidor(config, {
    api: b.api,
    auth: b.auth,
    correio: correioDesligado(),
    fatorDeLimitePorIp: 100,
  })
  await app.ready()
  com = await criarComunidade(b, 'Igreja Central')
  outra = await criarComunidade(b, 'Igreja Vizinha')
  for (const [chave, nome, papel] of [
    ['ada', 'Ada', 'admin'],
    ['olga', 'Olga', 'organizador'],
    ['lia', 'Lia', 'membro'],
    ['caio', 'Caio', 'membro'],
    ['duda', 'Duda', 'membro'],
    ['beto', 'Beto', 'membro'],
    ['eva', 'Eva', 'membro'],
    ['hugo', 'Hugo', 'membro'],
    ['ana', 'Ana', 'membro'],
    ['gil', 'Gil', 'membro'],
  ] as const) {
    p[chave] = await pessoaComSessao(b, app, config, nome)
    v[chave] = await vincular(b, p[chave].id, com, papel)
  }
  p['otto'] = await pessoaComSessao(b, app, config, 'Otto')
  v['otto'] = await vincular(b, p['otto'].id, outra, 'admin')
  // Todos entraram há um ano, menos Ana (há 12 dias): os encontros antigos não contam para ela.
  await b.su.query(
    "update uj.vinculos set criado_em = now() - interval '1 year' where comunidade_id = $1",
    [com],
  )
  await b.su.query("update uj.vinculos set criado_em = now() - interval '12 days' where id = $1", [
    v['ana'],
  ])
  await b.su.query("update uj.vinculos set estado = 'desativado' where id = $1", [v['gil']])

  const m = await req('POST', '/ministerios', p['olga']!, { nome: 'Música' })
  expect(m.statusCode, m.body).toBe(200)
  musica = m.json().id
  expect(
    (await req('PUT', `/ministerios/${musica}/lideres/${v['lia']}`, p['olga']!)).statusCode,
  ).toBe(200)
  for (const quem of ['caio', 'duda']) {
    const r = await req('POST', `/ministerios/${musica}/membros`, p['lia']!, { vinculoId: v[quem] })
    expect(r.statusCode, r.body).toBe(200)
  }

  for (const [nome, dias] of [
    ['M1', 35],
    ['M2', 28],
    ['M3', 21],
    ['M4', 14],
    ['M5', 7],
  ] as const) {
    ev[nome] = await encontro(com, `Ensaio ${nome}`, diasAtras(dias), { ministerio: musica })
  }
  for (const [nome, dias] of [
    ['G0', 200],
    ['G1', 30],
    ['G2', 10],
  ] as const) {
    ev[nome] = await encontro(com, `Culto ${nome}`, diasAtras(dias))
  }
  ev['cancelado'] = await encontro(com, 'Cancelado', diasAtras(5), { status: 'cancelado' })
  ev['semPresenca'] = await encontro(com, 'Sem presença', diasAtras(3))
  ev['agora'] = await encontro(
    com,
    'Em andamento',
    new Date(Date.now() - 10 * 60_000).toISOString(),
  )

  const presentes: Record<string, string[]> = {
    // Caio esteve no começo e no G2; faltou aos três últimos da Música.
    caio: ['M1', 'M2', 'G1', 'G2'],
    // Duda faltou aos três últimos da comunidade (M5, G2, M4), mas esteve no M3 (21 dias).
    duda: ['M1', 'G1', 'M2', 'M3'],
    // Beto veio a todos (o M5 pela inscrição) e está no encontro em andamento.
    beto: ['M1', 'G1', 'M2', 'M3', 'M4', 'G2', 'agora'],
    // Hugo só veio há 200 dias: não "sumiu agora".
    hugo: ['G0'],
    lia: ['M1', 'M2', 'M3', 'M4', 'M5', 'G2'],
    // Eva só tem presença no encontro cancelado (não conta).
    eva: ['cancelado'],
  }
  for (const [quem, lista] of Object.entries(presentes)) {
    for (const e of lista) await presenca(com, ev[e]!, { vinculo: v[quem]! })
  }
  await presenca(com, ev['M5']!, { inscricao: await inscricaoDeMembro(com, ev['M5']!, v['beto']!) })
  await presenca(com, ev['G1']!, { avulso: 'Visitante' })

  // A Vizinha tem os encontros dela, com presença do Otto: nada disso aparece na Central.
  const deFora = await encontro(outra, 'Culto da Vizinha', diasAtras(2))
  await presenca(outra, deFora, { vinculo: v['otto']! })
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

// ================================================================ aniversário no perfil

describe('aniversário no perfil (/api/v1/eu)', () => {
  it('começa vazio; a pessoa grava dia e mês, e o GET devolve', async () => {
    const antes = await req('GET', '/api/v1/eu', p['beto']!)
    expect(antes.json().conta.aniversario).toBeNull()
    const r = await req('PATCH', '/api/v1/eu', p['beto']!, {
      aniversario: { dia: 14, mes: 7, mostrar: true },
    })
    expect(r.statusCode, r.body).toBe(200)
    const depois = await req('GET', '/api/v1/eu', p['beto']!)
    expect(depois.json().conta.aniversario).toEqual({ dia: 14, mes: 7, mostrar: true })
  })

  it('29/02 é aceito; 31/04, 30/02 e meia data não', async () => {
    const ok = await req('PATCH', '/api/v1/eu', p['eva']!, {
      aniversario: { dia: 29, mes: 2, mostrar: false },
    })
    expect(ok.statusCode, ok.body).toBe(200)
    for (const ruim of [
      { dia: 31, mes: 4, mostrar: true },
      { dia: 30, mes: 2, mostrar: true },
      { dia: 0, mes: 1, mostrar: true },
      { dia: 10, mes: 13, mostrar: true },
      { dia: 10, mostrar: true },
      { dia: 10, mes: 1, mostrar: true, ano: 2001 },
    ]) {
      const r = await req('PATCH', '/api/v1/eu', p['eva']!, { aniversario: ruim })
      expect(r.statusCode, JSON.stringify(ruim)).toBe(400)
    }
    expect((await req('GET', '/api/v1/eu', p['eva']!)).json().conta.aniversario).toEqual({
      dia: 29,
      mes: 2,
      mostrar: false,
    })
  })

  it('null apaga dia e mês e desliga o mostrar; mexer no nome não apaga o aniversário', async () => {
    await req('PATCH', '/api/v1/eu', p['hugo']!, { aniversario: { dia: 1, mes: 1, mostrar: true } })
    await req('PATCH', '/api/v1/eu', p['hugo']!, { nome: 'Hugo' })
    expect((await req('GET', '/api/v1/eu', p['hugo']!)).json().conta.aniversario).toEqual({
      dia: 1,
      mes: 1,
      mostrar: true,
    })
    const r = await req('PATCH', '/api/v1/eu', p['hugo']!, { aniversario: null })
    expect(r.statusCode).toBe(200)
    const { rows } = await b.su.query(
      'select aniversario_dia, aniversario_mes, mostrar_aniversario from uj.contas where id = $1',
      [p['hugo']!.id],
    )
    expect(rows[0]).toEqual({
      aniversario_dia: null,
      aniversario_mes: null,
      mostrar_aniversario: false,
    })
  })

  it('o banco segura sozinho: data inválida, meia data, mostrar sem data e conta de outra pessoa', async () => {
    for (const sql of [
      'update uj.contas set aniversario_dia = 31, aniversario_mes = 4 where id = $1',
      'update uj.contas set aniversario_dia = 5, aniversario_mes = null where id = $1',
      'update uj.contas set aniversario_dia = null, aniversario_mes = null, mostrar_aniversario = true where id = $1',
    ]) {
      expect(await codigoDoErro(comoApi(p['hugo']!, sql, [p['hugo']!.id]))).toBe('23514')
    }
    // RLS: a pessoa não grava nem lê o aniversário de outra conta.
    expect(
      await comoApi(
        p['hugo']!,
        'update uj.contas set aniversario_dia = 1, aniversario_mes = 1 where id = $1 returning id',
        [p['beto']!.id],
      ),
    ).toEqual([])
    expect(
      await comoApi(p['hugo']!, 'select aniversario_dia from uj.contas where id = $1', [
        p['beto']!.id,
      ]),
    ).toEqual([])
  })
})

// ================================================================ aniversariantes

describe('aniversariantes da comunidade', () => {
  /** Dia, mês e data (AAAA-MM-DD) de hoje + `n` dias, no fuso de São Paulo. */
  async function daqui(n: number) {
    const { rows } = await b.su.query<{ dia: number; mes: number; data: string }>(
      `select extract(day from d)::int as dia, extract(month from d)::int as mes,
              to_char(d, 'YYYY-MM-DD') as data
         from (select (now() at time zone 'America/Sao_Paulo')::date + $1::int as d) x`,
      [n],
    )
    return rows[0]!
  }
  const gravar = async (quem: string, n: number, mostrar: boolean) => {
    const { dia, mes } = await daqui(n)
    const r = await req('PATCH', '/api/v1/eu', p[quem]!, {
      aniversario: { dia, mes, mostrar },
    })
    expect(r.statusCode, r.body).toBe(200)
  }

  beforeAll(async () => {
    await gravar('beto', 0, true)
    await gravar('caio', 3, true)
    // Duda preencheu, mas não quis mostrar.
    await gravar('duda', 1, false)
    // Gil quer mostrar, mas está desativado.
    await gravar('gil', 2, true)
    await gravar('hugo', 10, true)
    // Otto é da Vizinha: não aparece na Central.
    await gravar('otto', 1, true)
  })

  it('qualquer membro vê, em ordem de proximidade, só quem quis mostrar e está ativo', async () => {
    const r = await req('GET', '/aniversariantes', p['eva']!)
    expect(r.statusCode, r.body).toBe(200)
    const hoje = await daqui(0)
    const em3 = await daqui(3)
    expect(r.json()).toEqual({
      aniversariantes: [
        { vinculoId: v['beto'], nome: 'Beto', ...hoje, ehHoje: true, emDias: 0 },
        { vinculoId: v['caio'], nome: 'Caio', ...em3, ehHoje: false, emDias: 3 },
      ],
    })
    // Sem ano de nascimento em lugar nenhum da resposta (o ano de `data` é o da próxima vez).
    expect(r.body).not.toMatch(/ano|nascimento/i)
  })

  it('quem eu bloqueei não aparece para mim; para os outros, continua (D35)', async () => {
    await b.su.query(
      'insert into uj.bloqueios (comunidade_id, conta_id, bloqueada_conta_id) values ($1, $2, $3)',
      [com, p['eva']!.id, p['beto']!.id],
    )
    try {
      const nomes = async (quem: string) =>
        (await req('GET', '/aniversariantes', p[quem]!))
          .json()
          .aniversariantes.map((x: { nome: string }) => x.nome)
      expect(await nomes('eva')).toEqual(['Caio'])
      expect(await nomes('hugo')).toEqual(['Beto', 'Caio'])
      expect(
        (await comoApi<{ nome: string }>(p['eva']!, 'select nome from uj.aniversariantes(7)')).map(
          (x) => x.nome,
        ),
      ).toEqual(['Caio'])
    } finally {
      await b.su.query('delete from uj.bloqueios where conta_id = $1', [p['eva']!.id])
    }
  })

  it('a data de teste não chega à API: a pública não aceita data, a interna não tem grant', async () => {
    expect(
      await codigoDoErro(comoApi(p['eva']!, "select * from uj.aniversariantes(7, '2026-12-28')")),
    ).toBe('42883')
    expect(
      await codigoDoErro(
        comoApi(p['eva']!, "select * from uj.aniversariantes_em(7, '2026-12-28')"),
      ),
    ).toBe('42501')
  })

  it('dias=31 alcança mais longe; fora de 1 a 31 é 400', async () => {
    const r = await req('GET', '/aniversariantes?dias=31', p['eva']!)
    expect(r.json().aniversariantes.map((x: { nome: string }) => x.nome)).toEqual([
      'Beto',
      'Caio',
      'Hugo',
    ])
    expect(
      (await req('GET', '/aniversariantes?dias=1', p['eva']!)).json().aniversariantes,
    ).toHaveLength(1)
    for (const dias of ['0', '32', 'sete']) {
      expect((await req('GET', `/aniversariantes?dias=${dias}`, p['eva']!)).statusCode).toBe(400)
    }
  })

  it('virada de ano: em 28/12, sete dias pegam 01/01 e 03/01, não 05/01', async () => {
    await b.su.query(
      `update uj.contas set aniversario_dia = x.d, aniversario_mes = 1, mostrar_aniversario = true
         from (values ($1::uuid, 1), ($2::uuid, 3), ($3::uuid, 5)) x (id, d)
        where uj.contas.id = x.id`,
      [p['ada']!.id, p['olga']!.id, p['ana']!.id],
    )
    // Só as três (os aniversários relativos a hoje, dos outros testes, podem cair na janela).
    const linhas = await comoSu<{ vinculo_id: string; em_dias: number; dia: number; data: string }>(
      p['eva']!,
      `select vinculo_id, dia, em_dias, data from uj.aniversariantes_em(7, '2026-12-28')
        where vinculo_id = any ($1)`,
      [[v['ada'], v['olga'], v['ana']]],
    )
    expect(linhas).toEqual([
      { vinculo_id: v['ada'], dia: 1, em_dias: 4, data: '2027-01-01' },
      { vinculo_id: v['olga'], dia: 3, em_dias: 6, data: '2027-01-03' },
    ])
    await b.su.query(
      `update uj.contas set aniversario_dia = null, aniversario_mes = null,
              mostrar_aniversario = false where id = any ($1)`,
      [[p['ada']!.id, p['olga']!.id, p['ana']!.id]],
    )
  })

  it('29/02 em ano que não é bissexto aparece em 28/02', async () => {
    const proximo = async (hoje: string) =>
      (
        await b.su.query<{ d: string }>(
          "select to_char(uj.proximo_aniversario($1::date, 29, 2), 'YYYY-MM-DD') as d",
          [hoje],
        )
      ).rows[0]!.d
    expect(await proximo('2027-02-27')).toBe('2027-02-28')
    expect(await proximo('2027-03-01')).toBe('2028-02-29')
    expect(await proximo('2028-02-28')).toBe('2028-02-29')
    expect(await proximo('2027-12-31')).toBe('2028-02-29')
    // Pela função da comunidade: Eva (29/02) liga o mostrar e é a aniversariante de 28/02/2027.
    await b.su.query('update uj.contas set mostrar_aniversario = true where id = $1', [
      p['eva']!.id,
    ])
    const linhas = await comoSu<{
      vinculo_id: string
      dia: number
      mes: number
      em_dias: number
      data: string
    }>(
      p['beto']!,
      `select vinculo_id, dia, mes, em_dias, data from uj.aniversariantes_em(1, '2027-02-28')
        where dia = 29`,
    )
    expect(linhas).toEqual([
      { vinculo_id: v['eva'], dia: 29, mes: 2, em_dias: 0, data: '2027-02-28' },
    ])
    // Em ano bissexto, a data é o próprio 29/02.
    const bissexto = await comoSu<{ data: string }>(
      p['beto']!,
      "select data from uj.aniversariantes_em(2, '2028-02-28') where dia = 29",
    )
    expect(bissexto).toEqual([{ data: '2028-02-29' }])
    await b.su.query('update uj.contas set mostrar_aniversario = false where id = $1', [
      p['eva']!.id,
    ])
  })

  it('sem vínculo ativo, nada: outra comunidade e o desativado (404 na API, vazio no banco)', async () => {
    expect((await req('GET', '/aniversariantes', p['otto']!)).statusCode).toBe(404)
    expect((await req('GET', '/aniversariantes', p['gil']!)).statusCode).toBe(404)
    expect(await comoApi(p['otto']!, 'select * from uj.aniversariantes(31)')).toEqual([])
    expect(await comoApi(p['gil']!, 'select * from uj.aniversariantes(31)')).toEqual([])
    expect(
      await b.comoApi({ contaId: null, comunidadeId: com }, 'select * from uj.aniversariantes(31)'),
    ).toEqual([])
    // A Vizinha vê o Otto, e só ele.
    const r = await req('GET', '/aniversariantes', p['otto']!, undefined, outra)
    expect(r.json().aniversariantes.map((x: { nome: string }) => x.nome)).toEqual(['Otto'])
  })

  it('comunidade suspensa: dá para consultar, como as outras leituras', async () => {
    await b.dono.query("update uj.comunidades set estado = 'suspensa' where id = $1", [com])
    try {
      expect((await req('GET', '/aniversariantes', p['eva']!)).statusCode).toBe(200)
      expect((await req('GET', '/frequencia', p['olga']!)).statusCode).toBe(200)
      expect((await req('GET', '/resumo', p['olga']!)).statusCode).toBe(200)
    } finally {
      await b.dono.query("update uj.comunidades set estado = 'ativa' where id = $1", [com])
    }
  })
})

// ================================================================ frequência

interface PessoaDaFrequencia {
  vinculoId: string
  nome: string
  presencas: number
  encontros: number
  ultimaPresenca: string | null
  sumida: boolean
}

describe('frequência por pessoa (lista)', () => {
  const linha = (lista: PessoaDaFrequencia[], quem: string) =>
    lista.find((x) => x.vinculoId === v[quem])

  it('organização: todos os ativos, os encontros que contam para cada um, sumidas primeiro', async () => {
    const r = await req('GET', '/frequencia', p['olga']!)
    expect(r.statusCode, r.body).toBe(200)
    const { encontrosConsiderados, pessoas } = r.json() as {
      encontrosConsiderados: number
      pessoas: PessoaDaFrequencia[]
    }
    // M1 a M5, G0, G1 e G2. Fora: cancelado, sem presença, em andamento e os da Vizinha.
    expect(encontrosConsiderados).toBe(8)
    expect(pessoas.map((x) => x.nome)).toEqual([
      'Duda',
      'Ada',
      'Ana',
      'Beto',
      'Caio',
      'Eva',
      'Hugo',
      'Lia',
      'Olga',
    ])
    expect(linha(pessoas, 'duda')).toMatchObject({ presencas: 4, encontros: 8, sumida: true })
    // Caio esteve no G2 (um dos 3 mais recentes da comunidade): não sumiu para a organização.
    expect(linha(pessoas, 'caio')).toMatchObject({ presencas: 4, encontros: 8, sumida: false })
    // Beto não é da Música: só os 3 do Geral contam para ele (os ensaios a que ele foi, não). A
    // última presença é a do encontro em andamento (do Geral), que ainda não entra na contagem.
    const beto = linha(pessoas, 'beto')!
    expect(beto).toMatchObject({ presencas: 2, encontros: 3, sumida: false })
    const agora = (
      await b.su.query<{ inicio: Date }>('select inicio from uj.eventos where id = $1', [
        ev['agora'],
      ])
    ).rows[0]!.inicio
    expect(beto.ultimaPresenca).toBe(agora.toISOString())
    // Hugo veio há 200 dias e Eva nunca veio (o cancelado não conta): nenhum dos dois "sumiu agora".
    expect(linha(pessoas, 'hugo')).toMatchObject({ presencas: 1, sumida: false })
    expect(linha(pessoas, 'eva')).toMatchObject({
      presencas: 0,
      ultimaPresenca: null,
      sumida: false,
    })
    // Ana entrou há 12 dias e não é da Música: só o G2 conta para ela, e com menos de 3 ninguém
    // "some".
    expect(linha(pessoas, 'ana')).toMatchObject({ presencas: 0, encontros: 1, sumida: false })
    // Desativado não aparece.
    expect(linha(pessoas, 'gil')).toBeUndefined()
  })

  it('?encontros=3 olha só os 3 últimos; fora de 1 a 20 é 400', async () => {
    const r = await req('GET', '/frequencia?encontros=3', p['ada']!)
    expect(r.json().encontrosConsiderados).toBe(3)
    expect(linha(r.json().pessoas, 'duda')).toMatchObject({
      presencas: 0,
      encontros: 3,
      sumida: true,
    })
    for (const n of ['0', '21', 'oito']) {
      expect((await req('GET', `/frequencia?encontros=${n}`, p['ada']!)).statusCode).toBe(400)
    }
  })

  it('líder: só quem está na Música e só os encontros da Música', async () => {
    const r = await req('GET', '/frequencia', p['lia']!)
    expect(r.statusCode, r.body).toBe(200)
    const { encontrosConsiderados, pessoas } = r.json() as {
      encontrosConsiderados: number
      pessoas: PessoaDaFrequencia[]
    }
    expect(encontrosConsiderados).toBe(5)
    // Caio faltou a M3, M4 e M5 (os 3 últimos da Música) e esteve no G2: sumiu da Música.
    expect(pessoas.map((x) => [x.nome, x.presencas, x.encontros, x.sumida])).toEqual([
      ['Caio', 2, 5, true],
      ['Duda', 3, 5, false],
      ['Lia', 5, 5, false],
    ])
    // A última presença do líder olha só os encontros da Música (o G2 do Caio fica de fora).
    const m2 = (
      await b.su.query<{ inicio: Date }>('select inicio from uj.eventos where id = $1', [ev['M2']])
    ).rows[0]!.inicio
    expect(linha(pessoas, 'caio')!.ultimaPresenca).toBe(m2.toISOString())
  })

  it('membro comum: 403 na lista (API) e erro de permissão no banco', async () => {
    expect((await req('GET', '/frequencia', p['beto']!)).statusCode).toBe(403)
    expect(
      await codigoDoErro(comoApi(p['beto']!, 'select * from uj.frequencia_das_pessoas(8)')),
    ).toBe('42501')
    expect(
      await codigoDoErro(comoApi(p['beto']!, 'select * from uj.encontros_considerados(8)')),
    ).toBe('42501')
  })

  it('a liderança vale só enquanto o ministério está ativo', async () => {
    await b.su.query('update uj.ministerios set arquivado_em = now() where id = $1', [musica])
    try {
      expect((await req('GET', '/frequencia', p['lia']!)).statusCode).toBe(403)
    } finally {
      await b.su.query('update uj.ministerios set arquivado_em = null where id = $1', [musica])
    }
  })
})

describe('frequência de uma pessoa', () => {
  it('a própria pessoa vê a sua, com todos os encontros considerados da comunidade', async () => {
    const r = await req('GET', `/membros/${v['caio']}/frequencia`, p['caio']!)
    expect(r.statusCode, r.body).toBe(200)
    const corpo = r.json()
    expect(corpo.encontrosConsiderados).toBe(8)
    expect(corpo.presencas).toBe(4)
    expect(
      corpo.encontros.map((e: { titulo: string; presente: boolean }) => [e.titulo, e.presente]),
    ).toEqual([
      ['Ensaio M5', false],
      ['Culto G2', true],
      ['Ensaio M4', false],
      ['Ensaio M3', false],
      ['Ensaio M2', true],
      ['Culto G1', true],
      ['Ensaio M1', true],
      ['Culto G0', false],
    ])
    expect(Object.keys(corpo.encontros[0]).sort()).toEqual([
      'eventoId',
      'inicio',
      'presente',
      'titulo',
    ])
    expect(corpo.ultimaPresenca).not.toBeNull()
  })

  it('o líder vê quem está na Música, só com os encontros da Música', async () => {
    const r = await req('GET', `/membros/${v['caio']}/frequencia`, p['lia']!)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json().encontrosConsiderados).toBe(5)
    expect(r.json().encontros.every((e: { titulo: string }) => e.titulo.startsWith('Ensaio'))).toBe(
      true,
    )
    expect(r.json().sumida).toBe(true)
  })

  it('líder fora do ministério da pessoa, membro olhando outro: 403 (API e banco)', async () => {
    expect((await req('GET', `/membros/${v['beto']}/frequencia`, p['lia']!)).statusCode).toBe(403)
    expect((await req('GET', `/membros/${v['duda']}/frequencia`, p['caio']!)).statusCode).toBe(403)
    expect((await req('GET', `/membros/${v['caio']}/frequencia`, p['beto']!)).statusCode).toBe(403)
    expect(
      await codigoDoErro(
        comoApi(p['lia']!, 'select * from uj.frequencia_da_pessoa($1, 8)', [v['beto']]),
      ),
    ).toBe('42501')
    expect(
      await codigoDoErro(
        comoApi(p['caio']!, 'select * from uj.frequencia_das_pessoas(8, $1)', [v['duda']]),
      ),
    ).toBe('42501')
  })

  it('a organização vê qualquer pessoa ativa; o desativado, só a administração', async () => {
    expect((await req('GET', `/membros/${v['beto']}/frequencia`, p['olga']!)).statusCode).toBe(200)
    expect((await req('GET', `/membros/${v['gil']}/frequencia`, p['olga']!)).statusCode).toBe(404)
    expect((await req('GET', `/membros/${v['gil']}/frequencia`, p['ada']!)).statusCode).toBe(200)
  })

  it('vínculo de outra comunidade ou inexistente: 404 antes de 403', async () => {
    for (const quem of ['beto', 'lia', 'olga']) {
      for (const alvo of [v['otto'], '00000000-0000-4000-8000-000000000000', 'nao-e-uuid']) {
        const r = await req('GET', `/membros/${alvo}/frequencia`, p[quem]!)
        expect(r.statusCode, `${quem} -> ${alvo}`).toBe(404)
      }
    }
    // Pelo caminho da Vizinha, a Central não alcança nada (nem a frequência do Otto).
    expect(
      (await req('GET', `/membros/${v['otto']}/frequencia`, p['ada']!, undefined, outra))
        .statusCode,
    ).toBe(404)
    expect(
      await codigoDoErro(
        comoApi(p['olga']!, 'select * from uj.frequencia_da_pessoa($1, 8)', [v['otto']]),
      ),
    ).toBe('P0002')
  })
})

// ================================================================ a regra de quais encontros contam

/**
 * Igreja dos Dois Ministérios (todos entraram há um ano): Odete (organizadora), Lu (membro, líder
 * da Música e da Mídia), Rui (só Música), Sol (só Mídia), Tais (Música e Teatro, que a Lu não
 * lidera) e Vera (só Música).
 *
 * Encontros (dias atrás): Música MU1 (300), MU2 (40), MU3 (30), MU4 (20); Geral GE1 (25); Mídia
 * MI1 (15), MI2 (12), MI3 (9), MI4 (6); Teatro TE1 (5); da Música, um rascunho RA (3) e um adiado
 * AD (2), os dois com presença da Vera (status que nunca contam).
 */
describe('a regra de quais encontros contam (líder de dois ministérios)', () => {
  let dm: string
  const q: Record<string, Pessoa> = {}
  const w: Record<string, string> = {}
  const e: Record<string, string> = {}
  const mi: Record<string, string> = {}

  const pedir = (caminho: string, quem: string) => req('GET', caminho, q[quem]!, undefined, dm)
  const inicio = async (evento: string) =>
    (
      await b.su.query<{ inicio: Date }>('select inicio from uj.eventos where id = $1', [e[evento]])
    ).rows[0]!.inicio.toISOString()

  beforeAll(async () => {
    dm = await criarComunidade(b, 'Igreja dos Dois Ministérios')
    for (const [chave, nome, papel] of [
      ['odete', 'Odete', 'organizador'],
      ['lu', 'Lu', 'membro'],
      ['rui', 'Rui', 'membro'],
      ['sol', 'Sol', 'membro'],
      ['tais', 'Tais', 'membro'],
      ['vera', 'Vera', 'membro'],
    ] as const) {
      q[chave] = await pessoaComSessao(b, app, config, nome)
      w[chave] = await vincular(b, q[chave].id, dm, papel)
    }
    await b.su.query(
      "update uj.vinculos set criado_em = now() - interval '1 year' where comunidade_id = $1",
      [dm],
    )
    for (const nome of ['Música', 'Mídia', 'Teatro']) {
      const r = await req('POST', '/ministerios', q['odete']!, { nome }, dm)
      expect(r.statusCode, r.body).toBe(200)
      mi[nome] = r.json().id
    }
    for (const nome of ['Música', 'Mídia']) {
      const r = await req(
        'PUT',
        `/ministerios/${mi[nome]}/lideres/${w['lu']}`,
        q['odete']!,
        undefined,
        dm,
      )
      expect(r.statusCode, r.body).toBe(200)
    }
    for (const [quem, nome] of [
      ['rui', 'Música'],
      ['sol', 'Mídia'],
      ['tais', 'Música'],
      ['tais', 'Teatro'],
      ['vera', 'Música'],
    ] as const) {
      const r = await req(
        'POST',
        `/ministerios/${mi[nome]}/membros`,
        q['odete']!,
        { vinculoId: w[quem] },
        dm,
      )
      expect(r.statusCode, r.body).toBe(200)
    }

    for (const [nome, dias, ministerio, status] of [
      ['MU1', 300, 'Música', 'publicado'],
      ['MU2', 40, 'Música', 'encerrado'],
      ['MU3', 30, 'Música', 'publicado'],
      ['MU4', 20, 'Música', 'publicado'],
      ['GE1', 25, null, 'publicado'],
      ['MI1', 15, 'Mídia', 'publicado'],
      ['MI2', 12, 'Mídia', 'publicado'],
      ['MI3', 9, 'Mídia', 'publicado'],
      ['MI4', 6, 'Mídia', 'publicado'],
      ['TE1', 5, 'Teatro', 'publicado'],
      ['RA', 3, 'Música', 'rascunho'],
      ['AD', 2, 'Música', 'adiado'],
    ] as const) {
      e[nome] = await encontro(dm, nome, diasAtras(dias), {
        ministerio: ministerio ? mi[ministerio] : null,
        status,
      })
    }
    const presentes: Record<string, string[]> = {
      lu: ['MU1', 'MU2', 'MU3', 'MU4', 'MI1', 'MI2', 'MI3', 'MI4'],
      // Rui esteve no MU3 pela inscrição.
      rui: ['MU2', 'MU4', 'GE1'],
      sol: ['MI1'],
      tais: ['MU1', 'TE1'],
      vera: ['RA', 'AD'],
    }
    for (const [quem, lista] of Object.entries(presentes)) {
      for (const x of lista) await presenca(dm, e[x]!, { vinculo: w[quem]! })
    }
    await presenca(dm, e['MU3']!, { inscricao: await inscricaoDeMembro(dm, e['MU3']!, w['rui']!) })
  })

  const linhaDaLista = async (quem: string) => {
    const r = await pedir('/frequencia', quem)
    expect(r.statusCode, r.body).toBe(200)
    return r.json() as { encontrosConsiderados: number; pessoas: PessoaDaFrequencia[] }
  }

  it('o líder: cada pessoa só com os encontros dos ministérios dela que ele lidera', async () => {
    const { encontrosConsiderados, pessoas } = await linhaDaLista('lu')
    // Os 4 da Música e os 4 da Mídia (RA e AD não contam; GE1 e TE1 não são dele).
    expect(encontrosConsiderados).toBe(8)
    expect(
      pessoas.map((x) => [x.nome, x.presencas, x.encontros, x.sumida, x.ultimaPresenca]),
    ).toEqual([
      // Sol faltou a MI4, MI3 e MI2 e veio ao MI1 há 15 dias.
      ['Sol', 1, 4, true, await inicio('MI1')],
      ['Lu', 8, 8, false, await inicio('MI4')],
      // Rui não "falta" às reuniões da Mídia, que não é dele: 3 de 4 da Música, sem sumir.
      ['Rui', 3, 4, false, await inicio('MU4')],
      // Tais esteve no Teatro há 5 dias, mas isso não é da Lu: não vaza nem na última presença nem
      // nos 120 dias (na Música, ela só veio há 300 dias, então não "sumiu agora").
      ['Tais', 1, 4, false, await inicio('MU1')],
      // Vera só esteve no rascunho e no adiado, que nunca contam.
      ['Vera', 0, 4, false, null],
    ])
  })

  it('a organização: o Geral e os ministérios de cada pessoa, e só esses', async () => {
    const { pessoas } = await linhaDaLista('odete')
    expect(
      pessoas.map((x) => [x.nome, x.presencas, x.encontros, x.sumida, x.ultimaPresenca]),
    ).toEqual([
      ['Sol', 1, 5, true, await inicio('MI1')],
      // Lu tem 9 que contam (Geral, Música e Mídia); os 8 mais recentes deixam o MU1 de fora.
      ['Lu', 7, 8, false, await inicio('MI4')],
      ['Odete', 0, 1, false, null],
      ['Rui', 4, 5, false, await inicio('MU4')],
      ['Tais', 2, 6, false, await inicio('TE1')],
      ['Vera', 0, 5, false, null],
    ])
  })

  it('lista e ficha dão os mesmos números, para o líder, a organização e a própria pessoa', async () => {
    for (const quemVe of ['lu', 'odete']) {
      const { pessoas } = await linhaDaLista(quemVe)
      for (const alvo of ['rui', 'sol', 'tais', 'vera']) {
        const linha = pessoas.find((x) => x.vinculoId === w[alvo])!
        const ficha = await pedir(`/membros/${w[alvo]}/frequencia`, quemVe)
        expect(ficha.statusCode, ficha.body).toBe(200)
        const f = ficha.json()
        expect(
          {
            presencas: f.presencas,
            encontros: f.encontrosConsiderados,
            ultimaPresenca: f.ultimaPresenca,
            sumida: f.sumida,
          },
          `${quemVe} -> ${alvo}`,
        ).toEqual({
          presencas: linha.presencas,
          encontros: linha.encontros,
          ultimaPresenca: linha.ultimaPresenca,
          sumida: linha.sumida,
        })
        expect(f.encontros.filter((x: { presente: boolean }) => x.presente)).toHaveLength(
          linha.presencas,
        )
        // A própria pessoa vê o mesmo que a organização.
        if (quemVe === 'odete') {
          const propria = (await pedir(`/membros/${w[alvo]}/frequencia`, alvo)).json()
          expect(propria, alvo).toEqual(f)
        }
      }
    }
    // A ficha do Rui para a Lu: só a Música, sem RA nem AD.
    const rui = (await pedir(`/membros/${w['rui']}/frequencia`, 'lu')).json()
    expect(rui.encontros.map((x: { titulo: string }) => x.titulo)).toEqual([
      'MU4',
      'MU3',
      'MU2',
      'MU1',
    ])
    expect(
      await comoApi(
        q['lu']!,
        'select titulo from uj.encontros_considerados(8, $1) order by ordem',
        [w['rui']],
        dm,
      ),
    ).toEqual([{ titulo: 'MU4' }, { titulo: 'MU3' }, { titulo: 'MU2' }, { titulo: 'MU1' }])
  })

  it('ministério arquivado deixa de contar (a participação precisa ser atual)', async () => {
    await b.su.query('update uj.ministerios set arquivado_em = now() where id = $1', [mi['Mídia']])
    try {
      const { pessoas } = await linhaDaLista('odete')
      // Sem a Mídia, só o GE1 conta para a Sol: nada de "sumida".
      expect(pessoas.find((x) => x.vinculoId === w['sol'])).toMatchObject({
        presencas: 0,
        encontros: 1,
        ultimaPresenca: null,
        sumida: false,
      })
    } finally {
      await b.su.query('update uj.ministerios set arquivado_em = null where id = $1', [mi['Mídia']])
    }
  })
})

// ================================================================ RLS sem a API

describe('o banco segura sem a API', () => {
  it('admin de outra comunidade apontando o contexto para a Central não lê nada', async () => {
    for (const sql of [
      'select * from uj.frequencia_das_pessoas(8)',
      'select * from uj.encontros_considerados(8)',
      `select * from uj.frequencia_da_pessoa('${v['beto']}', 8)`,
      "select uj.resumo_do_mes('2025-03-01')",
    ]) {
      expect(await codigoDoErro(comoApi(p['otto']!, sql)), sql).toBe('42501')
    }
  })

  it('as funções internas não são executáveis pela API', async () => {
    for (const sql of [
      'select uj.escopo_da_frequencia(null)',
      'select * from uj.ultimos_encontros_com_presenca(null, 8)',
      `select * from uj.calcular_frequencia(null, 8, array['${v['beto']}'::uuid])`,
      "select * from uj.aniversariantes_em(7, '2026-12-28')",
    ]) {
      expect(await codigoDoErro(comoApi(p['ada']!, sql)), sql).toBe('42501')
    }
  })

  it('a função da comunidade não aceita quantidade fora de 1 a 20', async () => {
    expect(
      await codigoDoErro(comoApi(p['ada']!, 'select * from uj.frequencia_das_pessoas(21)')),
    ).toBe('22023')
  })
})

// ================================================================ resumo do mês

describe('resumo do mês', () => {
  let res: string
  const r: Record<string, string> = {}
  let rosa: Pessoa
  const ministerios: Record<string, string> = {}

  beforeAll(async () => {
    res = await criarComunidade(b, 'Igreja do Resumo')
    rosa = await pessoaComSessao(b, app, config, 'Rosa')
    r['rosa'] = await vincular(b, rosa.id, res, 'organizador')
    for (const nome of ['r1', 'r2', 'r3', 'r4', 'r5', 'r6']) {
      const pessoa = await pessoaComSessao(b, app, config, nome.toUpperCase())
      p[nome] = pessoa
      r[nome] = await vincular(b, pessoa.id, res, 'membro')
    }
    await b.su.query(
      "update uj.vinculos set criado_em = '2024-01-01T12:00:00-03:00' where comunidade_id = $1",
      [res],
    )
    // A comunidade começou em janeiro de 2024: é o primeiro mês que o resumo aceita.
    await b.su.query(
      "update uj.comunidades set criado_em = '2024-01-01T12:00:00-03:00' where id = $1",
      [res],
    )
    // Entraram em março de 2025 (no fuso de São Paulo; a de 31/03 22h já é abril em UTC).
    await b.su.query(
      "update uj.vinculos set criado_em = '2025-03-05T12:00:00-03:00' where id = $1",
      [r['r4']],
    )
    await b.su.query(
      "update uj.vinculos set criado_em = '2025-03-31T22:00:00-03:00' where id = $1",
      [r['r5']],
    )
    await b.su.query("update uj.vinculos set estado = 'desativado' where id = $1", [r['r6']])
    // Aniversários: só r1 conta em março (r2 não quis mostrar, r3 é em abril, r6 está desativado).
    await b.su.query(
      `update uj.contas set aniversario_dia = x.d, aniversario_mes = x.m, mostrar_aniversario = x.s
         from (values ($1::uuid, 15, 3, true), ($2::uuid, 20, 3, false), ($3::uuid, 10, 4, true),
                      ($4::uuid, 1, 3, true)) x (id, d, m, s)
        where uj.contas.id = x.id`,
      [p['r1']!.id, p['r2']!.id, p['r3']!.id, p['r6']!.id],
    )
    for (const nome of ['Louvor', 'Recepção', 'Coral antigo', 'Teatro']) {
      ministerios[nome] = (
        await b.su.query<{ id: string }>(
          'insert into uj.ministerios (comunidade_id, nome) values ($1, $2) returning id',
          [res, nome],
        )
      ).rows[0]!.id
    }
    const e1 = await encontro(res, 'E1', '2025-03-08T19:00:00-03:00', {
      ministerio: ministerios['Louvor'],
    })
    const e2 = await encontro(res, 'E2', '2025-03-15T19:00:00-03:00', { status: 'encerrado' })
    const e3 = await encontro(res, 'E3', '2025-03-22T19:00:00-03:00', {
      ministerio: ministerios['Coral antigo'],
    })
    const e4 = await encontro(res, 'E4', '2025-03-29T19:00:00-03:00', {
      ministerio: ministerios['Louvor'],
      status: 'cancelado',
    })
    const e5 = await encontro(res, 'E5', '2025-03-10T19:00:00-03:00', { status: 'rascunho' })
    const e6 = await encontro(res, 'E6', '2025-03-12T19:00:00-03:00', { status: 'adiado' })
    // 28/02 às 23h30 em São Paulo (já 01/03 em UTC): é de fevereiro.
    const e7 = await encontro(res, 'E7', '2025-02-28T23:30:00-03:00')
    await b.su.query('update uj.ministerios set arquivado_em = now() where id = any ($1)', [
      [ministerios['Coral antigo'], ministerios['Teatro']],
    ])
    await presenca(res, e1, { vinculo: r['r1']! })
    await presenca(res, e1, { vinculo: r['r2']! })
    await presenca(res, e1, { avulso: 'Visitante' })
    await presenca(res, e2, { vinculo: r['r1']! })
    await presenca(res, e2, { inscricao: await inscricaoDeMembro(res, e2, r['r3']!) })
    await presenca(res, e3, { vinculo: r['r2']! })
    await presenca(res, e5, { vinculo: r['r5']! })
    await presenca(res, e6, { vinculo: r['r4']! })
    await presenca(res, e7, { vinculo: r['r4']! })
    const convocar = async (eventoId: string, vinculoId: string, estado: string) =>
      b.su.query(
        `insert into uj.atribuicoes (comunidade_id, evento_id, vinculo_id, estado)
         values ($1, $2, $3, $4)`,
        [res, eventoId, vinculoId, estado],
      )
    await convocar(e1, r['r1']!, 'confirmada')
    await convocar(e1, r['r3']!, 'recusada')
    await convocar(e1, r['r4']!, 'pendente')
    await convocar(e2, r['r2']!, 'confirmada')
    await convocar(e2, r['r1']!, 'confirmada')
    await convocar(e2, r['r5']!, 'substituicao_pedida')
    await convocar(e4, r['r2']!, 'confirmada')
    await convocar(e6, r['r3']!, 'confirmada')
  })

  it('os números de março de 2025, um a um', async () => {
    const resposta = await req('GET', '/resumo?mes=2025-03', rosa, undefined, res)
    expect(resposta.statusCode, resposta.body).toBe(200)
    // Fora: E4 (cancelado), E5 (rascunho), E6 (adiado) e E7 (fevereiro em São Paulo).
    expect(resposta.json()).toEqual({
      mes: '2025-03',
      primeiroMes: '2024-01',
      encontrosRealizados: 3,
      encontrosCancelados: 1,
      presencasRegistradas: 6,
      pessoasPresentes: 3,
      pessoasQueServiram: 2,
      convocacoes: { total: 6, confirmadas: 3, recusadas: 1, semResposta: 1, pediramTroca: 1 },
      pessoasNovas: 2,
      // Mês passado: a contagem de "sumidas" é de hoje, então não vem.
      sumidas: null,
      aniversariantesDoMes: 1,
      porMinisterio: [
        {
          ministerioId: ministerios['Coral antigo'],
          nome: 'Coral antigo',
          encontros: 1,
          presencas: 1,
        },
        { ministerioId: ministerios['Louvor'], nome: 'Louvor', encontros: 1, presencas: 3 },
        { ministerioId: ministerios['Recepção'], nome: 'Recepção', encontros: 0, presencas: 0 },
        { ministerioId: null, nome: 'Geral', encontros: 1, presencas: 2 },
      ],
    })
    // Só números: nenhum nome de pessoa.
    expect(resposta.body).not.toMatch(/R1|R2|R3|Rosa|Visitante/)
    // O total é a soma das quatro respostas.
    const c = resposta.json().convocacoes
    expect(c.confirmadas + c.recusadas + c.semResposta + c.pediramTroca).toBe(c.total)
  })

  it('mês sem encontro do Geral: o Geral não aparece; os ministérios ativos, sim', async () => {
    const abril = await req('GET', '/resumo?mes=2025-04', rosa, undefined, res)
    expect(abril.statusCode, abril.body).toBe(200)
    expect(abril.json()).toMatchObject({ encontrosRealizados: 0, sumidas: null })
    expect(abril.json().porMinisterio).toEqual([
      { ministerioId: ministerios['Louvor'], nome: 'Louvor', encontros: 0, presencas: 0 },
      { ministerioId: ministerios['Recepção'], nome: 'Recepção', encontros: 0, presencas: 0 },
    ])
  })

  it('sumidas só no mês atual: a contagem de hoje da regra da frequência', async () => {
    const atual = (
      await b.su.query<{ m: string }>(
        "select to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM') as m",
      )
    ).rows[0]!.m
    const central = await req('GET', `/resumo?mes=${atual}`, p['olga']!)
    expect(central.statusCode, central.body).toBe(200)
    // Duda (a mesma da lista da frequência).
    expect(central.json().sumidas).toBe(1)
    const doResumo = await req('GET', `/resumo?mes=${atual}`, rosa, undefined, res)
    expect(doResumo.json().sumidas).toBe(0)
  })

  it('sem mes: o mês anterior no fuso de São Paulo; mês futuro ou malformado: 400', async () => {
    const { rows } = await b.su.query<{ anterior: string; proximo: string; atual: string }>(
      `select to_char((now() at time zone 'America/Sao_Paulo') - interval '1 month', 'YYYY-MM') as anterior,
              to_char((now() at time zone 'America/Sao_Paulo') + interval '1 month', 'YYYY-MM') as proximo,
              to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM') as atual`,
    )
    const padrao = await req('GET', '/resumo', rosa, undefined, res)
    expect(padrao.statusCode, padrao.body).toBe(200)
    expect(padrao.json().mes).toBe(rows[0]!.anterior)
    expect(
      (await req('GET', `/resumo?mes=${rows[0]!.atual}`, rosa, undefined, res)).statusCode,
    ).toBe(200)
    for (const mes of [rows[0]!.proximo, '2025-13', '2025-3', 'marco']) {
      expect((await req('GET', `/resumo?mes=${mes}`, rosa, undefined, res)).statusCode, mes).toBe(
        400,
      )
    }
  })

  it('antes do primeiro mês da comunidade: 400 na API e erro no banco', async () => {
    expect((await req('GET', '/resumo?mes=2024-01', rosa, undefined, res)).statusCode).toBe(200)
    const antes = await req('GET', '/resumo?mes=2023-12', rosa, undefined, res)
    expect(antes.statusCode).toBe(400)
    expect(antes.json().erro).toBe('mes_antes_da_comunidade')
    expect(
      await codigoDoErro(comoApi(rosa, "select uj.resumo_do_mes('2023-12-01')", [], res)),
    ).toBe('22023')
  })

  it('comunidade criada este mês: sem mes, vem este mês (o anterior não existia para ela)', async () => {
    const { rows } = await b.su.query<{ atual: string }>(
      "select to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM') as atual",
    )
    const r = await req('GET', '/resumo', p['olga']!)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toMatchObject({ mes: rows[0]!.atual, primeiroMes: rows[0]!.atual })
    expect(typeof r.json().sumidas).toBe('number')
  })

  it('membro e líder recebem 403; outra comunidade, 404; o banco recusa membro', async () => {
    expect((await req('GET', '/resumo?mes=2025-03', p['r1']!, undefined, res)).statusCode).toBe(403)
    expect((await req('GET', '/resumo', p['lia']!)).statusCode).toBe(403)
    expect((await req('GET', '/resumo', p['beto']!)).statusCode).toBe(403)
    expect((await req('GET', '/resumo?mes=2025-03', rosa)).statusCode).toBe(404)
    expect(
      await codigoDoErro(comoApi(p['r1']!, "select uj.resumo_do_mes('2025-03-01')", [], res)),
    ).toBe('42501')
  })
})

// ================================================================ exportar e excluir

describe('exportar e excluir a conta com aniversário', () => {
  it('Exportar meus dados traz dia, mês e o mostrar', async () => {
    await req('PATCH', '/api/v1/eu', p['duda']!, { aniversario: { dia: 9, mes: 9, mostrar: true } })
    const r = await req('GET', '/api/v1/eu/exportar', p['duda']!)
    expect(r.statusCode).toBe(200)
    expect(r.json().conta.aniversario).toEqual({ dia: 9, mes: 9, mostrar: true })
    expect(r.json().leiaMe.join(' ')).toContain('aniversário')
  })

  it('excluir a conta apaga o aniversário e tira a pessoa da lista', async () => {
    const saindo = await pessoaComSessao(b, app, config, 'Quem Sai')
    const vinculoQueSai = await vincular(b, saindo.id, com, 'membro')
    const hoje = (
      await b.su.query<{ dia: number; mes: number }>(
        `select extract(day from d)::int as dia, extract(month from d)::int as mes
           from (select (now() at time zone 'America/Sao_Paulo')::date as d) x`,
      )
    ).rows[0]!
    await req('PATCH', '/api/v1/eu', saindo, { aniversario: { ...hoje, mostrar: true } })
    const antes = await req('GET', '/aniversariantes', p['eva']!)
    expect(antes.json().aniversariantes.map((x: { vinculoId: string }) => x.vinculoId)).toContain(
      vinculoQueSai,
    )
    const r = await req('POST', '/api/v1/eu/excluir-conta', saindo, { senha: SENHA_PADRAO })
    expect(r.statusCode, r.body).toBe(200)
    const { rows } = await b.su.query(
      'select aniversario_dia, aniversario_mes, mostrar_aniversario, estado from uj.contas where id = $1',
      [saindo.id],
    )
    expect(rows[0]).toEqual({
      aniversario_dia: null,
      aniversario_mes: null,
      mostrar_aniversario: false,
      estado: 'anonimizada',
    })
    const depois = await req('GET', '/aniversariantes', p['eva']!)
    expect(
      depois.json().aniversariantes.map((x: { vinculoId: string }) => x.vinculoId),
    ).not.toContain(vinculoQueSai)
  })
})
