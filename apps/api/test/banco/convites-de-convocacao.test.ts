import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { hmacDeToken } from '../../src/autenticacao/cripto.ts'
import { carregarConfig } from '../../src/config.ts'
import type { Correio } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Convites de convocação: convocar quem ainda não tem o app (ADR 0012, D101, migração 0042).
 * Elenco, todos na Igreja Central: Ada (admin), Olga (organizadora), Lia (membro, líder da
 * Música), Beto (membro sem ministério). Otto é admin da Igreja Vizinha. As demais pessoas têm
 * conta e ainda não são de comunidade nenhuma.
 * Cobre: quem cria e em que encontro, a RLS, uso único e validade até o fim do encontro, a prévia
 * do app e a pública (com e sem convite válido), o aceite de quem já é membro (sem TC-03) e de
 * quem não é (cria o vínculo), a conta nova pelo convite, `ja_participava`, encontro cancelado,
 * quem criou sem poder convocar, compatibilidade com o app antigo, os aceites antigos recusando o
 * convite de convocação, o aviso a quem criou e o isolamento entre comunidades. Revisão de
 * 01/12/2026: removido e recusado há pouco (UJ114, UJ085), a prévia do convite que não vale,
 * `podeIrNaLoja` e cancelar o link (API e RLS).
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let outra: string
const p: Record<string, Pessoa> = {}
const v: Record<string, string> = {}
let musica: string
/** Encontros da Central: Geral, da Música, em rascunho; e um da Vizinha. */
let geral: string
let daMusica: string
let rascunho: string
let daVizinha: string
const correio: Correio = { modo: 'arquivo', async enviar() {} }

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
const req = (metodo: Metodo, caminho: string, quem: Pessoa | null, corpo?: object, c = com) =>
  app.inject({
    method: metodo,
    url: caminho.startsWith('/api/') ? caminho : `/api/v1/c/${c}${caminho}`,
    ...(quem ? { headers: quem.auth } : {}),
    ...(corpo ? { payload: corpo } : {}),
  })

let n = 0
const pessoaNova = (nome = `Pessoa ${++n}`) => pessoaComSessao(b, app, config, nome)
const tokenDoLink = (link: string) => new URL(link).hash.replace('#t=', '')

/** O app novo manda os dois (compatibilidade com o app antigo das lojas). */
const NOVO = { entendeMinisterio: true, entendeConvocacao: true }

async function link(quem: Pessoa, evento: string, funcao = 'Violão', c = com) {
  const r = await req('POST', `/eventos/${evento}/convites-de-convocacao`, quem, { funcao }, c)
  expect(r.statusCode, r.body).toBe(200)
  const j = r.json() as { id: string; link: string; expiraEm: string }
  return { ...j, token: tokenDoLink(j.link) }
}

const aceitar = (quem: Pessoa, token: string, extra: object = {}) =>
  req('POST', '/api/auth/convite/aceitar', quem, {
    token,
    consentimentoFe: true,
    faixaEtaria: '18_mais',
    ...NOVO,
    ...extra,
  })

const previa = async (token: string) =>
  (await req('POST', '/api/auth/convite/previa', null, { token })).json()

async function encontro(
  comunidade: string,
  o: { titulo?: string; ministerio?: string | null; status?: string; emHoras?: number } = {},
) {
  const { rows } = await b.su.query<{ id: string }>(
    `insert into uj.eventos (comunidade_id, titulo, categoria, inicio, duracao_min, fuso, status,
                             ministerio_id, criado_por)
     values ($1, $2, 'Culto', now() + make_interval(hours => $3), 120, 'America/Sao_Paulo', $4,
             $5, (select conta_id from uj.vinculos
                   where comunidade_id = $1 and papel = 'admin' limit 1))
     returning id`,
    [
      comunidade,
      o.titulo ?? 'Sábado Jovem',
      o.emHoras ?? 48,
      o.status ?? 'publicado',
      o.ministerio ?? null,
    ],
  )
  return rows[0]!.id
}

async function atribuicao(contaId: string, evento: string) {
  return (
    await b.su.query<{ funcao: string; estado: string }>(
      `select a.funcao, a.estado from uj.atribuicoes a join uj.vinculos v on v.id = a.vinculo_id
        where v.conta_id = $1 and a.evento_id = $2`,
      [contaId, evento],
    )
  ).rows
}

async function vinculoDe(contaId: string, comunidade = com) {
  return (
    await b.su.query<{ id: string; papel: string; estado: string; convite_id: string | null }>(
      'select id, papel, estado, convite_id from uj.vinculos where conta_id = $1 and comunidade_id = $2',
      [contaId, comunidade],
    )
  ).rows[0]
}

const usos = async (conviteId: string) =>
  (await b.su.query<{ usos: number }>('select usos from uj.convites where id = $1', [conviteId]))
    .rows[0]!.usos

beforeAll(async () => {
  b = await novoBanco()
  app = criarServidor(config, { api: b.api, auth: b.auth, correio, fatorDeLimitePorIp: 100 })
  await app.ready()
  com = await criarComunidade(b, 'Igreja Central')
  outra = await criarComunidade(b, 'Igreja Vizinha')
  for (const [chave, nome, papel] of [
    ['ada', 'Ada', 'admin'],
    ['olga', 'Olga', 'organizador'],
    ['lia', 'Lia', 'membro'],
    ['beto', 'Beto', 'membro'],
  ] as const) {
    p[chave] = await pessoaComSessao(b, app, config, nome)
    v[chave] = await vincular(b, p[chave].id, com, papel)
  }
  p['otto'] = await pessoaComSessao(b, app, config, 'Otto')
  v['otto'] = await vincular(b, p['otto'].id, outra, 'admin')
  const r = await req('POST', '/ministerios', p['olga']!, { nome: 'Música' })
  expect(r.statusCode, r.body).toBe(200)
  musica = r.json().id
  expect(
    (await req('PUT', `/ministerios/${musica}/lideres/${v['lia']}`, p['ada']!)).statusCode,
  ).toBe(200)
  geral = await encontro(com)
  daMusica = await encontro(com, { titulo: 'Ensaio da Música', ministerio: musica })
  rascunho = await encontro(com, { status: 'rascunho' })
  daVizinha = await encontro(outra)
}, 120_000)

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('criar o link', () => {
  it('a organização cria; uma pessoa só, vence no fim do encontro, banco guarda o HMAC', async () => {
    const curto = await encontro(com, { emHoras: 3 })
    const r = await req('POST', `/eventos/${curto}/convites-de-convocacao`, p['olga']!, {
      funcao: 'Violão',
    })
    expect(r.statusCode, r.body).toBe(200)
    const corpo = r.json()
    expect(Object.keys(corpo).sort()).toEqual(['expiraEm', 'id', 'link'])
    expect(corpo.link).toMatch(/\/convite#t=[A-Za-z0-9_-]{20,}$/)
    const token = tokenDoLink(corpo.link)
    const { rows } = await b.su.query<{
      row: string
      hmac: Buffer
      usos_maximos: number
      papel: string
      no_fim: boolean
    }>(
      `select c::text as row, c.token_hmac as hmac, c.usos_maximos, c.papel,
              c.expira_em = e.inicio + make_interval(mins => e.duracao_min) as no_fim
         from uj.convites c join uj.eventos e on e.id = c.evento_id where c.id = $1`,
      [corpo.id],
    )
    expect(rows[0]!.row).not.toContain(token)
    expect(rows[0]!.hmac.equals(hmacDeToken(token, config.CONVITE_SEGREDO))).toBe(true)
    expect(rows[0]).toMatchObject({ usos_maximos: 1, papel: 'membro', no_fim: true })
    // Função fora da faixa ou campo a mais: 400, sem criar nada.
    for (const ruim of [
      { funcao: 'x' },
      { funcao: 'a'.repeat(61) },
      {},
      { funcao: 'Baixo', usosMaximos: 5 },
    ]) {
      const x = await req('POST', `/eventos/${geral}/convites-de-convocacao`, p['olga']!, ruim)
      expect(x.statusCode, JSON.stringify(ruim)).toBe(400)
    }
  })

  it('o líder convida só nos encontros do ministério dele; membro comum não convida', async () => {
    await link(p['lia']!, daMusica)
    const noGeral = await req('POST', `/eventos/${geral}/convites-de-convocacao`, p['lia']!, {
      funcao: 'Violão',
    })
    expect(noGeral.statusCode).toBe(403)
    const doBeto = await req('POST', `/eventos/${geral}/convites-de-convocacao`, p['beto']!, {
      funcao: 'Violão',
    })
    expect(doBeto.statusCode).toBe(403)
  })

  it('rascunho, cancelado ou que já terminou: 409 encontro_indisponivel', async () => {
    const cancelado = await encontro(com, { status: 'cancelado' })
    const passado = await encontro(com, { emHoras: -5 })
    for (const e of [rascunho, cancelado, passado]) {
      const r = await req('POST', `/eventos/${e}/convites-de-convocacao`, p['olga']!, {
        funcao: 'Violão',
      })
      expect(r.statusCode, e).toBe(409)
      expect(r.json().erro).toBe('encontro_indisponivel')
    }
  })

  it('isolamento: encontro da Vizinha pelo caminho da Central, e Otto na Central: 404', async () => {
    const antes = (await b.su.query('select count(*)::int as n from uj.convites')).rows[0].n
    const r = await req('POST', `/eventos/${daVizinha}/convites-de-convocacao`, p['ada']!, {
      funcao: 'Violão',
    })
    expect(r.statusCode).toBe(404)
    const otto = await req('POST', `/eventos/${geral}/convites-de-convocacao`, p['otto']!, {
      funcao: 'Violão',
    })
    expect(otto.statusCode).toBe(404)
    // Otto no caminho da Vizinha com o encontro da Central: 404 também.
    const cruzado = await req(
      'POST',
      `/eventos/${geral}/convites-de-convocacao`,
      p['otto']!,
      { funcao: 'Violão' },
      outra,
    )
    expect(cruzado.statusCode).toBe(404)
    expect((await b.su.query('select count(*)::int as n from uj.convites')).rows[0].n).toBe(antes)
  })

  it('a RLS segura o mesmo, mesmo que a API errasse', async () => {
    const inserir = (quem: Pessoa, evento: string, extra = '', usosMaximos = 1) =>
      b.comoApi(
        { contaId: quem.id, comunidadeId: com },
        `insert into uj.convites (comunidade_id, papel, token_hmac, expira_em, criado_por,
                                  evento_id, funcao, usos_maximos${extra ? ', ministerio_id' : ''})
         values ($1, 'membro', sha256(gen_random_uuid()::text::bytea), now() + interval '1 day',
                 $2, $3, 'Violão', $4${extra ? ', $5' : ''})`,
        extra ? [com, quem.id, evento, usosMaximos, extra] : [com, quem.id, evento, usosMaximos],
      )
    await expect(inserir(p['lia']!, geral)).rejects.toThrow(/row-level security/)
    await expect(inserir(p['beto']!, geral)).rejects.toThrow(/row-level security/)
    // Uma pessoa só e sem ministério, mesmo para a organização.
    await expect(inserir(p['olga']!, geral, '', 2)).rejects.toThrow(/check/)
    await expect(inserir(p['olga']!, geral, musica)).rejects.toThrow(/row-level security|check/)
    // Encontro de outra comunidade: o gatilho recusa.
    await expect(inserir(p['ada']!, daVizinha)).rejects.toMatchObject({ code: '23503' })
    await expect(inserir(p['lia']!, daMusica)).resolves.toEqual([])
  })
})

describe('prévias', () => {
  it('o app novo vê o encontro e a função; o antigo, indisponível', async () => {
    const l = await link(p['olga']!, geral)
    const novo = (
      await req('POST', '/api/auth/convite/consultar', null, { token: l.token, ...NOVO })
    ).json()
    expect(novo).toMatchObject({
      situacao: 'valido',
      comunidade: { nome: 'Igreja Central' },
      papel: 'membro',
      ministerio: null,
      convocacao: {
        eventoId: geral,
        titulo: 'Sábado Jovem',
        fuso: 'America/Sao_Paulo',
        funcao: 'Violão',
      },
    })
    expect(novo.convocacao.inicio).toBeTruthy()
    const antigo = (
      await req('POST', '/api/auth/convite/consultar', null, {
        token: l.token,
        entendeMinisterio: true,
      })
    ).json()
    expect(antigo.situacao).toBe('indisponivel')
    expect(antigo.comunidade.nome).toBeNull()
  })

  it('a prévia pública diz o tipo, a comunidade, o encontro e a função; o resto, nada', async () => {
    const l = await link(p['olga']!, geral)
    const r = await previa(l.token)
    expect(r).toMatchObject({
      tipo: 'convocacao',
      comunidade: 'Igreja Central',
      encontro: { titulo: 'Sábado Jovem' },
      funcao: 'como Violão',
    })
    expect(r.encontro.quando).toMatch(/^[a-zçá-]+, \d{1,2}\/\d{1,2}, às \d{1,2}h(\d{2})?$/)
    expect(r).not.toHaveProperty('eventoId')
    // As funções padrão viram verbo.
    expect((await previa((await link(p['olga']!, geral, 'integrante')).token)).funcao).toBe(
      'para ajudar',
    )
    // Convite de ministério e de comunidade.
    const doMinisterio = await req('POST', `/ministerios/${musica}/convites`, p['olga']!, {})
    expect(await previa(tokenDoLink(doMinisterio.json().link))).toEqual({
      tipo: 'ministerio',
      comunidade: 'Igreja Central',
      ministerio: 'Música',
      podeIrNaLoja: true,
    })
    const comum = await req('POST', '/convites', p['ada']!, { papel: 'membro' })
    expect(await previa(tokenDoLink(comum.json().link))).toEqual({
      tipo: 'comunidade',
      comunidade: 'Igreja Central',
      podeIrNaLoja: true,
    })
    // Inexistente, malformado ou ausente: a mesma resposta vazia, sem motivo.
    for (const token of ['x'.repeat(43), 'curto', '<script>', undefined]) {
      const x = await req('POST', '/api/auth/convite/previa', null, { token })
      expect(x.statusCode).toBe(200)
      expect(x.json()).toEqual({ tipo: null })
      expect(x.headers['cache-control']).toBe('no-store')
    }
  })

  it('a prévia pública nunca aparece no inventário de rotas que exigem sessão', () => {
    const rota = app.rotas().find((r) => r.url === '/api/auth/convite/previa')
    expect(rota).toBeDefined()
    expect(app.rotas().some((r) => r.url.startsWith('/api/v1/convites'))).toBe(false)
  })
})

describe('aceite', () => {
  it('quem já é membro é convocado sem repetir o TC-03; quem criou fica sabendo', async () => {
    const l = await link(p['olga']!, geral, 'Teclado')
    const r = await aceitar(p['beto']!, l.token, { consentimentoFe: false })
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toMatchObject({
      resultado: 'entrou',
      comunidadeId: com,
      eventoId: geral,
      vinculoId: v['beto'],
      ministerioId: null,
    })
    expect(await atribuicao(p['beto']!.id, geral)).toContainEqual({
      funcao: 'Teclado',
      estado: 'confirmada',
    })
    expect(await usos(l.id)).toBe(1)
    const aviso = await b.su.query<{ tipo: string; recurso_tipo: string; corpo: string }>(
      `select tipo, recurso_tipo, corpo from uj.notificacoes
        where conta_id = $1 and recurso_id = $2 and titulo = 'Convocação'`,
      [p['olga']!.id, geral],
    )
    expect(aviso.rows[0]).toMatchObject({ tipo: 'escalas', recurso_tipo: 'evento' })
    // Sem nome de pessoa nem título no texto do aparelho.
    expect(aviso.rows[0]!.corpo).not.toMatch(/Beto|Sábado/)
    // Uso único: a segunda pessoa não usa o mesmo link.
    const outra = await pessoaNova()
    const segunda = await aceitar(outra, l.token)
    expect(segunda.statusCode).toBe(409)
    expect(segunda.json()).toMatchObject({ erro: 'convite_indisponivel', situacao: 'usado' })
  })

  it('já convocado e confirmado na mesma função: ja_participava, sem gastar o uso', async () => {
    const l = await link(p['olga']!, geral, 'Teclado')
    const r = await aceitar(p['beto']!, l.token)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json().resultado).toBe('ja_participava')
    expect(await usos(l.id)).toBe(0)
  })

  it('quem não é da comunidade entra como membro com o TC-03 e já fica convocado', async () => {
    const nova = await pessoaNova('Clara')
    const l = await link(p['lia']!, daMusica, 'Baixo')
    const sem = await aceitar(nova, l.token, { consentimentoFe: false })
    expect(sem.statusCode).toBe(400)
    expect(await vinculoDe(nova.id)).toBeUndefined()
    const r = await aceitar(nova, l.token)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toMatchObject({ resultado: 'entrou', comunidadeId: com, eventoId: daMusica })
    expect(await vinculoDe(nova.id)).toMatchObject({
      papel: 'membro',
      estado: 'ativo',
      convite_id: l.id,
    })
    expect(await atribuicao(nova.id, daMusica)).toEqual([{ funcao: 'Baixo', estado: 'confirmada' }])
    const tc03 = await b.su.query(
      "select 1 from uj.consentimentos where conta_id = $1 and texto_id = 'TC-03'",
      [nova.id],
    )
    expect(tc03.rowCount).toBe(1)
  })

  it('conta nova pelo convite: conta, vínculo e convocação na mesma transação', async () => {
    const l = await link(p['olga']!, geral, 'Recepção')
    const email = `rui.${Date.now()}@exemplo.test`
    const r = await req('POST', '/api/auth/convite/criar', null, {
      ...NOVO,
      token: l.token,
      nome: 'Rui Novo',
      email,
      senha: 'uma senha bem comprida 2026',
      faixaEtaria: '18_mais',
      aceites: { termos: true },
      consentimentoFe: true,
      plataforma: 'ios',
    })
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json().convite).toMatchObject({ resultado: 'entrou', eventoId: geral })
    const conta = (await b.su.query('select id from uj.contas where email = $1', [email])).rows[0]
    expect(await atribuicao(conta.id, geral)).toEqual([
      { funcao: 'Recepção', estado: 'confirmada' },
    ])
  })

  it('app antigo: aceite e cadastro recebem 409 atualize_o_app, nada é criado', async () => {
    const l = await link(p['olga']!, geral, 'Som')
    const nova = await pessoaNova()
    const r = await aceitar(nova, l.token, { entendeConvocacao: false })
    expect(r.statusCode).toBe(409)
    expect(r.json().erro).toBe('atualize_o_app')
    const email = `antigo.${Date.now()}@exemplo.test`
    const criar = await req('POST', '/api/auth/convite/criar', null, {
      token: l.token,
      entendeMinisterio: true,
      nome: 'Antigo',
      email,
      senha: 'uma senha bem comprida 2026',
      faixaEtaria: '18_mais',
      aceites: { termos: true },
      consentimentoFe: true,
      plataforma: 'ios',
    })
    expect(criar.statusCode).toBe(409)
    expect(criar.json().erro).toBe('atualize_o_app')
    expect((await b.su.query('select 1 from uj.contas where email = $1', [email])).rowCount).toBe(0)
    expect(await usos(l.id)).toBe(0)
  })

  it('encontro cancelado depois do link: prévia vazia, aceite recusado, banco responde UJ113', async () => {
    const e = await encontro(com, { titulo: 'Vigília' })
    const l = await link(p['olga']!, e)
    await b.su.query("update uj.eventos set status = 'cancelado' where id = $1", [e])
    expect(await previa(l.token)).toEqual({ tipo: null })
    const nova = await pessoaNova()
    const r = await aceitar(nova, l.token)
    expect(r.statusCode).toBe(409)
    expect(r.json().erro).toBe('convite_indisponivel')
    await expect(
      b.su.query('select * from uj.aceitar_convite_de_convocacao($1, $2, 1, $3, null, true)', [
        hmacDeToken(l.token, config.CONVITE_SEGREDO),
        nova.id,
        'ios',
      ]),
    ).rejects.toMatchObject({ code: 'UJ113' })
  })

  it('quem criou deixa de liderar o ministério do encontro: o link morre', async () => {
    const l = await link(p['lia']!, daMusica, 'Bateria')
    await b.su.query(
      "update uj.ministerio_participantes set funcao = 'membro' where vinculo_id = $1 and ministerio_id = $2",
      [v['lia'], musica],
    )
    try {
      expect(await previa(l.token)).toEqual({ tipo: null })
      const r = await aceitar(p['beto']!, l.token)
      expect(r.statusCode).toBe(409)
      expect(r.json().erro).toBe('convite_indisponivel')
    } finally {
      await b.su.query(
        "update uj.ministerio_participantes set funcao = 'lider' where vinculo_id = $1 and ministerio_id = $2",
        [v['lia'], musica],
      )
    }
  })

  it('os aceites antigos recusam o convite de convocação (UJ001)', async () => {
    const l = await link(p['olga']!, geral, 'Luz')
    const nova = await pessoaNova()
    const hmac = hmacDeToken(l.token, config.CONVITE_SEGREDO)
    await expect(
      b.su.query('select uj.aceitar_convite($1, $2)', [hmac, nova.id]),
    ).rejects.toMatchObject({ code: 'UJ001' })
    await expect(
      b.su.query('select * from uj.aceitar_convite_de_ministerio($1, $2, 1, $3, null, true)', [
        hmac,
        nova.id,
        'ios',
      ]),
    ).rejects.toMatchObject({ code: 'UJ001' })
    expect(await vinculoDe(nova.id)).toBeUndefined()
    expect(await usos(l.id)).toBe(0)
  })

  it('vínculo desativado pela liderança não volta pelo link (UJ088)', async () => {
    const pausada = await pessoaNova('Pausada')
    const vin = await vincular(b, pausada.id, com, 'membro')
    await b.su.query("update uj.vinculos set estado = 'desativado' where id = $1", [vin])
    const l = await link(p['olga']!, geral, 'Mídia')
    const r = await aceitar(pausada, l.token)
    expect(r.statusCode).toBe(409)
    expect(r.json().erro).toBe('vinculo_desativado')
    expect(await atribuicao(pausada.id, geral)).toEqual([])
  })

  it('a lista geral de convites da comunidade não mistura os de convocação', async () => {
    const l = await link(p['olga']!, geral, 'Café')
    const gerais = (await req('GET', '/convites', p['ada']!)).json().convites as { id: string }[]
    expect(gerais.map((c) => c.id)).not.toContain(l.id)
  })
})

describe('revisão de 01/12/2026: remoção, recusa, prévia de quem não vale e cancelar o link', () => {
  async function removida(nome: string) {
    const pessoa = await pessoaNova(nome)
    const vin = await vincular(b, pessoa.id, com, 'membro')
    await b.su.query("update uj.vinculos set estado = 'removido' where id = $1", [vin])
    return pessoa
  }

  async function recusada(nome: string) {
    const pessoa = await pessoaNova(nome)
    await b.su.query(
      `insert into uj.pedidos_de_entrada (comunidade_id, conta_id, origem, estado,
                                          consentimento_versao, consentimento_forma, decidido_em)
       values ($1, $2, 'codigo', 'recusado', 1, 'ios', now() - interval '2 days')`,
      [com, pessoa.id],
    )
    return pessoa
  }

  it('removida da comunidade: link de líder ou de organizador não a traz de volta (UJ114)', async () => {
    for (const [quem, evento] of [
      ['lia', daMusica],
      ['olga', geral],
    ] as const) {
      const pessoa = await removida(`Removida por ${quem}`)
      const l = await link(p[quem]!, evento, 'Mídia')
      const r = await aceitar(pessoa, l.token)
      expect(r.statusCode, quem).toBe(409)
      expect(r.json()).toMatchObject({
        erro: 'vinculo_removido',
        mensagem: 'Você não pode entrar nesta comunidade por este link. Fale com a liderança.',
      })
      expect(await vinculoDe(pessoa.id)).toMatchObject({ estado: 'removido' })
      expect(await atribuicao(pessoa.id, evento)).toEqual([])
      expect(await usos(l.id)).toBe(0)
      await expect(
        b.su.query('select * from uj.aceitar_convite_de_convocacao($1, $2, 1, $3, null, true)', [
          hmacDeToken(l.token, config.CONVITE_SEGREDO),
          pessoa.id,
          'ios',
        ]),
      ).rejects.toMatchObject({ code: 'UJ114' })
    }
  })

  it('removida, com link de um admin: volta como membro e fica convocada (decisão do admin)', async () => {
    const pessoa = await removida('Volta pelo admin')
    const l = await link(p['ada']!, geral, 'Recepção')
    const r = await aceitar(pessoa, l.token)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toMatchObject({ resultado: 'entrou', eventoId: geral })
    expect(await vinculoDe(pessoa.id)).toMatchObject({ papel: 'membro', estado: 'ativo' })
    expect(await atribuicao(pessoa.id, geral)).toEqual([
      { funcao: 'Recepção', estado: 'confirmada' },
    ])
  })

  it('pedido de entrada recusado há pouco: link de líder ou de organizador não passa (UJ085)', async () => {
    for (const [quem, evento] of [
      ['lia', daMusica],
      ['olga', geral],
    ] as const) {
      const pessoa = await recusada(`Recusada ${quem}`)
      const l = await link(p[quem]!, evento, 'Som')
      const r = await aceitar(pessoa, l.token)
      expect(r.statusCode, quem).toBe(409)
      expect(r.json().erro).toBe('pedido_recusado_recentemente')
      expect(await vinculoDe(pessoa.id)).toBeUndefined()
      expect(await usos(l.id)).toBe(0)
    }
    // Passado o prazo da recusa, o link vale.
    const antiga = await pessoaNova('Recusada faz tempo')
    await b.su.query(
      `insert into uj.pedidos_de_entrada (comunidade_id, conta_id, origem, estado,
                                          consentimento_versao, consentimento_forma, decidido_em)
       values ($1, $2, 'codigo', 'recusado', 1, 'ios',
               now() - make_interval(days => uj.dias_de_espera_depois_de_recusa() + 1))`,
      [com, antiga.id],
    )
    const l = await link(p['olga']!, geral, 'Som')
    expect((await aceitar(antiga, l.token)).statusCode).toBe(200)
  })

  it('recusada há pouco, com link de um admin: entra (o admin decide, como no ministério)', async () => {
    const pessoa = await recusada('Recusada, link do admin')
    const l = await link(p['ada']!, geral, 'Som')
    const r = await aceitar(pessoa, l.token)
    expect(r.statusCode, r.body).toBe(200)
    expect(await vinculoDe(pessoa.id)).toMatchObject({ estado: 'ativo' })
  })

  it('convite que não vale não revela encontro nem função (app novo, app antigo e banco)', async () => {
    const l = await link(p['olga']!, geral, 'Projeção')
    await b.su.query('update uj.convites set revogado_em = now() where id = $1', [l.id])
    for (const corpo of [{ ...NOVO }, { entendeMinisterio: true }]) {
      const r = (
        await req('POST', '/api/auth/convite/consultar', null, { token: l.token, ...corpo })
      ).json()
      expect(r.situacao).not.toBe('valido')
      expect(r.convocacao).toBeNull()
      expect(JSON.stringify(r)).not.toMatch(/Projeção|Sábado|evento/i)
    }
    const { rows } = await b.auth.query(
      'select situacao, evento_titulo, evento_inicio, evento_fuso, funcao from uj.consultar_convite($1)',
      [hmacDeToken(l.token, config.CONVITE_SEGREDO)],
    )
    expect(rows[0]).toEqual({
      situacao: 'revogado',
      evento_titulo: null,
      evento_inicio: null,
      evento_fuso: null,
      funcao: null,
    })
    // O app antigo, com o convite que vale, também não vê o encontro.
    const valido = await link(p['olga']!, geral, 'Projeção')
    const antigo = (
      await req('POST', '/api/auth/convite/consultar', null, {
        token: valido.token,
        entendeMinisterio: true,
      })
    ).json()
    expect(antigo.convocacao).toBeNull()
  })

  it('podeIrNaLoja: só o convite de uma pessoa, de membro, sem e-mail e sem liderança', async () => {
    expect((await previa((await link(p['olga']!, geral)).token)).podeIrNaLoja).toBe(true)
    const criar = async (corpo: object) =>
      tokenDoLink((await req('POST', '/convites', p['ada']!, corpo)).json().link)
    expect((await previa(await criar({ papel: 'membro' }))).podeIrNaLoja).toBe(true)
    expect((await previa(await criar({ papel: 'admin' }))).podeIrNaLoja).toBe(false)
    expect(
      (await previa(await criar({ papel: 'membro', email: 'alguem@exemplo.test' }))).podeIrNaLoja,
    ).toBe(false)
    const ministerio = async (corpo: object) =>
      tokenDoLink(
        (await req('POST', `/ministerios/${musica}/convites`, p['olga']!, corpo)).json().link,
      )
    expect(
      (await previa(await ministerio({ funcao: 'membro', validadeDias: 7, usosMaximos: 30 })))
        .podeIrNaLoja,
    ).toBe(false)
    expect(
      (await previa(await ministerio({ funcao: 'lider', validadeDias: 2, usosMaximos: 1 })))
        .podeIrNaLoja,
    ).toBe(false)
    expect(
      (await previa(await ministerio({ funcao: 'membro', validadeDias: 7, usosMaximos: 1 })))
        .podeIrNaLoja,
    ).toBe(true)
  })

  it('cancelar o link: quem criou e a organização cancelam; o líder, só os dele', async () => {
    const cancelar = (quem: Pessoa, evento: string, id: string) =>
      req('DELETE', `/eventos/${evento}/convites-de-convocacao/${id}`, quem)
    // O líder cancela o que ele criou: a prévia some e o aceite é recusado.
    const daLia = await link(p['lia']!, daMusica, 'Guitarra')
    expect((await cancelar(p['lia']!, daMusica, daLia.id)).statusCode).toBe(200)
    expect(await previa(daLia.token)).toEqual({ tipo: null })
    expect((await aceitar(p['beto']!, daLia.token)).statusCode).toBe(409)
    // De novo: 404 (já cancelado).
    expect((await cancelar(p['lia']!, daMusica, daLia.id)).statusCode).toBe(404)
    // O líder não cancela o link que a organização criou no encontro do ministério dele.
    const daOlga = await link(p['olga']!, daMusica, 'Guitarra')
    expect((await cancelar(p['lia']!, daMusica, daOlga.id)).statusCode).toBe(404)
    // Nem no encontro Geral (403, como toda ação de encontro fora do ministério).
    const noGeral = await link(p['olga']!, geral, 'Guitarra')
    expect((await cancelar(p['lia']!, geral, noGeral.id)).statusCode).toBe(403)
    // Membro comum: 403 antes de qualquer busca.
    expect((await cancelar(p['beto']!, geral, noGeral.id)).statusCode).toBe(403)
    // Pelo caminho de outro encontro: 404.
    expect((await cancelar(p['olga']!, daMusica, noGeral.id)).statusCode).toBe(404)
    // A organização cancela qualquer um, inclusive o de outra pessoa.
    const outroDaLia = await link(p['lia']!, daMusica, 'Guitarra')
    expect((await cancelar(p['olga']!, daMusica, outroDaLia.id)).statusCode).toBe(200)
    expect((await cancelar(p['olga']!, daMusica, daOlga.id)).statusCode).toBe(200)
    const auditoria = await b.su.query(
      `select detalhes from uj.auditoria where acao = 'convite.revogado' and recurso_id = $1`,
      [daLia.id],
    )
    expect(auditoria.rows[0]!.detalhes).toMatchObject({ eventoId: daMusica, convocacao: true })
  })

  it('a RLS segura o cancelamento, mesmo que a API errasse', async () => {
    const daOlga = await link(p['olga']!, daMusica, 'Coral')
    const daLia = await link(p['lia']!, daMusica, 'Coral')
    const revogar = (quem: Pessoa, id: string) =>
      b.comoApi(
        { contaId: quem.id, comunidadeId: com },
        'update uj.convites set revogado_em = now() where id = $1 returning id',
        [id],
      )
    // Líder no link da organização e membro comum: nenhuma linha muda.
    await expect(revogar(p['lia']!, daOlga.id)).resolves.toEqual([])
    await expect(revogar(p['beto']!, daLia.id)).resolves.toEqual([])
    // Otto, admin de outra comunidade, com o contexto dele: também nada.
    await expect(
      b.comoApi(
        { contaId: p['otto']!.id, comunidadeId: outra },
        'update uj.convites set revogado_em = now() where id = $1 returning id',
        [daLia.id],
      ),
    ).resolves.toEqual([])
    expect(
      (
        await b.su.query('select revogado_em from uj.convites where id = any($1)', [
          [daOlga.id, daLia.id],
        ])
      ).rows.every((r) => r.revogado_em === null),
    ).toBe(true)
    // O próprio líder, no link dele: muda.
    await expect(revogar(p['lia']!, daLia.id)).resolves.toHaveLength(1)
  })
})
