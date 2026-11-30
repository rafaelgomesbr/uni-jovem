import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { NOME_DO_APP } from '@uj/dominio'
import { hmacDeToken } from '../../src/autenticacao/cripto.ts'
import { carregarConfig } from '../../src/config.ts'
import { MENSAGEM_SEM_CONSENTIMENTO_DE_FE } from '../../src/privacidade/consentimentos.ts'
import type { Correio, Mensagem } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import {
  criarComunidade,
  criarConta,
  novoBanco,
  vincular,
  type BancoDeTeste,
} from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Convites de ministério (D97, migração 0041, ADR 0004 seção de 30/11/2026). Elenco, todos na
 * Igreja Central: Ada (admin), Olga (organizadora), Lia (membro, líder da Música), Caio (membro
 * da Música), Beto (membro sem ministério). Otto é admin da Igreja Vizinha. As demais pessoas
 * têm conta e ainda não são de comunidade nenhuma.
 * Cobre: cada caminho do aceite (já é da comunidade, entra direto pelo admin, vira pedido pelo
 * organizador ou líder), quem pode criar e o quê, listar e revogar, revogado, vencido, usos
 * esgotados, ministério arquivado, rodinhas de 30, isolamento, avisos, e que ninguém se nomeia
 * líder por este caminho. Também confere que o convite de coordenador (organizador) da
 * comunidade continua como antes e diz o papel na prévia.
 * Revisão de 30/11/2026: líder vale para uma pessoa, link de líder vazado e revogado não nomeia
 * ninguém, aprovação diz o que aconteceu com o ministério, conta travada no aceite, prévia sem
 * nomes quando não vale, convite de coordenador morre com o rebaixamento de quem criou,
 * compatibilidade com o app antigo das lojas, igreja só para consulta ou suspensa, avisos a quem
 * criou o convite, "convidado por" nos pedidos e `possoConvidar` no detalhe do ministério.
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let outra: string
const p: Record<string, Pessoa> = {}
const v: Record<string, string> = {}
let musica: string
let recepcao: string
let doOtto: string
const caixa: Mensagem[] = []
const correio: Correio = {
  modo: 'arquivo',
  async enviar(m) {
    caixa.push(m)
  },
}

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
const req = (metodo: Metodo, caminho: string, quem: Pessoa | null, corpo?: object, c = com) =>
  app.inject({
    method: metodo,
    url: caminho.startsWith('/api/') ? caminho : `/api/v1/c/${c}${caminho}`,
    ...(quem ? { headers: quem.auth } : {}),
    ...(corpo ? { payload: corpo } : {}),
  })

let n = 0
/** Uma conta nova, autenticada, sem comunidade. */
async function pessoaNova(nome = `Pessoa ${++n}`) {
  return pessoaComSessao(b, app, config, nome)
}

const tokenDoLink = (link: string) => new URL(link).hash.replace('#t=', '')

/** Cria o link pela API e devolve o token (só nesta resposta) e o id. */
async function link(quem: Pessoa, ministerio: string, corpo: object = {}, c = com) {
  const r = await req('POST', `/ministerios/${ministerio}/convites`, quem, corpo, c)
  expect(r.statusCode, r.body).toBe(200)
  const j = r.json() as { id: string; link: string; expiraEm: string; usosMaximos: number }
  return { ...j, token: tokenDoLink(j.link) }
}

/** O app novo manda `entendeMinisterio: true` (compatibilidade com o app antigo das lojas). */
const NOVO = { entendeMinisterio: true }

const consultar = async (token: string) =>
  (await req('POST', '/api/auth/convite/consultar', null, { token, ...NOVO })).json()

const aceitar = (quem: Pessoa, token: string, extra: object = {}) =>
  req('POST', '/api/auth/convite/aceitar', quem, {
    token,
    consentimentoFe: true,
    faixaEtaria: '18_mais',
    ...NOVO,
    ...extra,
  })

async function consentimentosDe(contaId: string) {
  return (
    await b.su.query<{ n: number }>(
      "select count(*)::int as n from uj.consentimentos where conta_id = $1 and texto_id = 'TC-03'",
      [contaId],
    )
  ).rows[0]!.n
}

async function funcaoNoMinisterio(contaId: string, ministerio: string) {
  return (
    (
      await b.su.query<{ funcao: string }>(
        `select p.funcao from uj.ministerio_participantes p
           join uj.vinculos v on v.id = p.vinculo_id
          where v.conta_id = $1 and p.ministerio_id = $2`,
        [contaId, ministerio],
      )
    ).rows[0]?.funcao ?? null
  )
}

async function vinculoDe(contaId: string, comunidade = com) {
  return (
    await b.su.query<{ id: string; papel: string; estado: string; convite_id: string | null }>(
      'select id, papel, estado, convite_id from uj.vinculos where conta_id = $1 and comunidade_id = $2',
      [contaId, comunidade],
    )
  ).rows[0]
}

async function avisos(contaId: string) {
  return (
    await b.su.query<{ corpo: string }>(
      "select corpo from uj.notificacoes where conta_id = $1 and tipo = 'ministerios' order by criado_em",
      [contaId],
    )
  ).rows.map((r) => r.corpo)
}

async function usos(conviteId: string) {
  return (
    await b.su.query<{ usos: number }>('select usos from uj.convites where id = $1', [conviteId])
  ).rows[0]!.usos
}

beforeAll(async () => {
  b = await novoBanco()
  app = criarServidor(config, {
    api: b.api,
    auth: b.auth,
    correio,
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
    ['beto', 'Beto', 'membro'],
  ] as const) {
    p[chave] = await pessoaComSessao(b, app, config, nome)
    v[chave] = await vincular(b, p[chave].id, com, papel)
  }
  p['otto'] = await pessoaComSessao(b, app, config, 'Otto')
  v['otto'] = await vincular(b, p['otto'].id, outra, 'admin')
  const criar = async (quem: Pessoa, nome: string, c = com) => {
    const r = await req('POST', '/ministerios', quem, { nome }, c)
    expect(r.statusCode, r.body).toBe(200)
    return r.json().id as string
  }
  musica = await criar(p['olga']!, 'Música')
  recepcao = await criar(p['olga']!, 'Recepção')
  doOtto = await criar(p['otto']!, 'Música da Vizinha', outra)
  expect(
    (await req('PUT', `/ministerios/${musica}/lideres/${v['lia']}`, p['ada']!)).statusCode,
  ).toBe(200)
  expect(
    (await req('POST', `/ministerios/${musica}/membros`, p['olga']!, { vinculoId: v['caio'] }))
      .statusCode,
  ).toBe(200)
}, 120_000)

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('criar o link', () => {
  it('a organização cria; o token só aparece na resposta e o banco guarda o HMAC', async () => {
    const r = await req('POST', `/ministerios/${musica}/convites`, p['ada']!, {
      funcao: 'membro',
      validadeDias: 3,
      usosMaximos: 10,
    })
    expect(r.statusCode, r.body).toBe(200)
    const corpo = r.json()
    expect(Object.keys(corpo).sort()).toEqual(['expiraEm', 'id', 'link', 'usosMaximos'])
    expect(corpo.usosMaximos).toBe(10)
    expect(corpo.link).toMatch(/\/convite#t=[A-Za-z0-9_-]{20,}$/)
    const token = tokenDoLink(corpo.link)
    const { rows } = await b.su.query<{ row: string; hmac: Buffer }>(
      'select c::text as row, token_hmac as hmac from uj.convites c where id = $1',
      [corpo.id],
    )
    expect(rows[0]!.row).not.toContain(token)
    expect(rows[0]!.hmac.equals(hmacDeToken(token, config.CONVITE_SEGREDO))).toBe(true)
    // Validade e usos fora da faixa: 400, sem criar nada.
    for (const ruim of [
      { validadeDias: 8 },
      { usosMaximos: 51 },
      { funcao: 'admin' },
      // Liderança é para uma pessoa só.
      { funcao: 'lider', usosMaximos: 2 },
    ]) {
      const x = await req('POST', `/ministerios/${musica}/convites`, p['ada']!, ruim)
      expect(x.statusCode, JSON.stringify(ruim)).toBe(400)
    }
  })

  it('a prévia diz o ministério e a função; o papel na comunidade é membro', async () => {
    const membro = await link(p['lia']!, musica)
    expect(await consultar(membro.token)).toMatchObject({
      situacao: 'valido',
      comunidade: { nome: 'Igreja Central' },
      papel: 'membro',
      ministerio: { nome: 'Música', funcao: 'membro' },
    })
    const lider = await link(p['olga']!, recepcao, { funcao: 'lider' })
    expect((await consultar(lider.token)).ministerio).toEqual({ nome: 'Recepção', funcao: 'lider' })
  })

  it('o líder convida só membros, só para o ministério dele; membro comum não convida', async () => {
    expect(
      (await req('POST', `/ministerios/${musica}/convites`, p['lia']!, { funcao: 'lider' }))
        .statusCode,
    ).toBe(403)
    expect((await req('POST', `/ministerios/${recepcao}/convites`, p['lia']!, {})).statusCode).toBe(
      403,
    )
    expect((await req('POST', `/ministerios/${musica}/convites`, p['caio']!, {})).statusCode).toBe(
      403,
    )
    expect((await req('POST', `/ministerios/${musica}/convites`, p['beto']!, {})).statusCode).toBe(
      403,
    )
  })

  it('a RLS segura o mesmo, mesmo que a API errasse', async () => {
    const inserir = (quem: Pessoa, ministerio: string, funcao: string, papel = 'membro') =>
      b.comoApi(
        { contaId: quem.id, comunidadeId: com },
        `insert into uj.convites (comunidade_id, papel, token_hmac, expira_em, criado_por,
                                  ministerio_id, funcao_no_ministerio)
         values ($1, $5, sha256(gen_random_uuid()::text::bytea), now() + interval '1 day', $2, $3, $4)`,
        [com, quem.id, ministerio, funcao, papel],
      )
    await expect(inserir(p['lia']!, musica, 'lider')).rejects.toThrow(/row-level security/)
    await expect(inserir(p['lia']!, recepcao, 'membro')).rejects.toThrow(/row-level security/)
    await expect(inserir(p['beto']!, musica, 'membro')).rejects.toThrow(/row-level security/)
    // Convite de ministério nunca dá papel acima de membro, nem à administração.
    await expect(inserir(p['ada']!, musica, 'membro', 'organizador')).rejects.toThrow(/check/)
    // Ministério de outra comunidade: o gatilho recusa.
    await expect(inserir(p['ada']!, doOtto, 'membro')).rejects.toMatchObject({ code: '23503' })
    await expect(inserir(p['lia']!, musica, 'membro')).resolves.toEqual([])
  })

  it('ministério arquivado não ganha convite novo (409)', async () => {
    const id = (await req('POST', '/ministerios', p['olga']!, { nome: 'Teatro' })).json().id
    const versao = (await req('GET', `/ministerios/${id}`, p['olga']!)).json().versao
    await req('PATCH', `/ministerios/${id}`, p['olga']!, { versao, arquivado: true })
    const r = await req('POST', `/ministerios/${id}/convites`, p['olga']!, {})
    expect(r.statusCode).toBe(409)
    expect(r.json().erro).toBe('ministerio_arquivado')
  })
})

describe('listar e revogar', () => {
  it('a organização vê os abertos do ministério; o líder, só os que ele criou', async () => {
    const daLia = await link(p['lia']!, musica)
    const daOlga = await link(p['olga']!, musica, { funcao: 'lider' })
    const ids = async (quem: Pessoa) =>
      (
        (await req('GET', `/ministerios/${musica}/convites`, quem)).json().convites as {
          id: string
        }[]
      ).map((c) => c.id)
    expect(await ids(p['olga']!)).toEqual(expect.arrayContaining([daLia.id, daOlga.id]))
    const daLider = await ids(p['lia']!)
    expect(daLider).toContain(daLia.id)
    expect(daLider).not.toContain(daOlga.id)
    expect((await req('GET', `/ministerios/${musica}/convites`, p['beto']!)).statusCode).toBe(403)
    // O líder não revoga o da organização (404: nem sabe que existe); a organização revoga o dele.
    expect(
      (await req('DELETE', `/ministerios/${musica}/convites/${daOlga.id}`, p['lia']!)).statusCode,
    ).toBe(404)
    expect(
      (await req('DELETE', `/ministerios/${musica}/convites/${daLia.id}`, p['olga']!)).statusCode,
    ).toBe(200)
    expect(await ids(p['olga']!)).not.toContain(daLia.id)
    // A lista geral de convites da comunidade não mistura os de ministério.
    const gerais = (await req('GET', '/convites', p['ada']!)).json().convites as { id: string }[]
    expect(gerais.map((c) => c.id)).not.toContain(daOlga.id)
  })

  it('convite de outro ministério ou de outra comunidade: 404', async () => {
    const daMusica = await link(p['olga']!, musica)
    // Pelo caminho de outro ministério.
    expect(
      (await req('DELETE', `/ministerios/${recepcao}/convites/${daMusica.id}`, p['olga']!))
        .statusCode,
    ).toBe(404)
    // Ministério da Vizinha no caminho da Central.
    for (const [m, caminho] of [
      ['POST', `/ministerios/${doOtto}/convites`],
      ['GET', `/ministerios/${doOtto}/convites`],
      ['DELETE', `/ministerios/${doOtto}/convites/${daMusica.id}`],
    ] as const) {
      expect((await req(m, caminho, p['ada']!, m === 'POST' ? {} : undefined)).statusCode).toBe(404)
    }
    // Otto não alcança a Central.
    expect((await req('GET', `/ministerios/${musica}/convites`, p['otto']!)).statusCode).toBe(404)
    expect(
      (await req('DELETE', `/ministerios/${musica}/convites/${daMusica.id}`, p['otto']!))
        .statusCode,
    ).toBe(404)
    expect(await usos(daMusica.id)).toBe(0)
    const revogado = await b.su.query('select revogado_em from uj.convites where id = $1', [
      daMusica.id,
    ])
    expect(revogado.rows[0]!.revogado_em).toBeNull()
    // Pela RLS: Otto, no contexto da Vizinha, não lê convites da Central.
    expect(
      await b.comoApi(
        { contaId: p['otto']!.id, comunidadeId: outra },
        'select id from uj.convites where id = $1',
        [daMusica.id],
      ),
    ).toEqual([])
  })
})

describe('aceitar', () => {
  it('(a) quem já é da comunidade entra no ministério e recebe o aviso', async () => {
    const l = await link(p['lia']!, musica, { usosMaximos: 5 })
    const r = await aceitar(p['beto']!, l.token)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toEqual({
      resultado: 'entrou',
      comunidadeId: com,
      ministerioId: musica,
      vinculoId: v['beto'],
    })
    expect(await funcaoNoMinisterio(p['beto']!.id, musica)).toBe('membro')
    expect(await avisos(p['beto']!.id)).toContain('Você agora faz parte do ministério Música.')
    expect(await usos(l.id)).toBe(1)
    // De novo: já participava, nada muda e o convite não gasta uso.
    const de = await aceitar(p['beto']!, l.token)
    expect(de.json()).toMatchObject({ resultado: 'ja_participava', ministerioId: musica })
    expect(await usos(l.id)).toBe(1)
  })

  it('(a) membro do ministério com convite de líder vira líder; a auditoria guarda quem nomeou', async () => {
    const l = await link(p['olga']!, musica, { funcao: 'lider' })
    const r = await aceitar(p['caio']!, l.token)
    expect(r.json()).toMatchObject({ resultado: 'entrou', ministerioId: musica })
    expect(await funcaoNoMinisterio(p['caio']!.id, musica)).toBe('lider')
    expect(await avisos(p['caio']!.id)).toContain('Você agora é líder do ministério Música.')
    const { rows } = await b.su.query<{ detalhes: Record<string, unknown> }>(
      "select detalhes from uj.auditoria where acao = 'convite.aceito' and recurso_id = $1",
      [l.id],
    )
    expect(rows[0]!.detalhes).toMatchObject({ nomeado_por: p['olga']!.id, funcao: 'lider' })
  })

  it('(b) quem não é da comunidade entra direto quando quem convidou é admin', async () => {
    const nina = await pessoaNova('Nina')
    const l = await link(p['ada']!, recepcao)
    const r = await aceitar(nina, l.token)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toMatchObject({
      resultado: 'entrou',
      comunidadeId: com,
      ministerioId: recepcao,
    })
    const vinculo = await vinculoDe(nina.id)
    expect(vinculo).toMatchObject({ papel: 'membro', estado: 'ativo', convite_id: l.id })
    expect(r.json().vinculoId).toBe(vinculo!.id)
    expect(await funcaoNoMinisterio(nina.id, recepcao)).toBe('membro')
    // O consentimento sobre a fé (TC-03) ficou no vínculo novo.
    const tc03 = await b.su.query(
      "select 1 from uj.consentimentos where vinculo_id = $1 and texto_id = 'TC-03'",
      [vinculo!.id],
    )
    expect(tc03.rowCount).toBe(1)
    expect(await avisos(nina.id)).toContain('Você agora faz parte do ministério Recepção.')
  })

  it('(c) convite de organizador vira pedido; aprovado, a pessoa entra já como líder', async () => {
    const nico = await pessoaNova('Nico')
    const l = await link(p['olga']!, recepcao, { funcao: 'lider' })
    const r = await aceitar(nico, l.token)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toEqual({
      resultado: 'pedido_enviado',
      comunidadeId: com,
      ministerioId: recepcao,
      vinculoId: null,
    })
    expect(await vinculoDe(nico.id)).toBeUndefined()
    expect(await usos(l.id)).toBe(1)
    const lista = (await req('GET', '/pedidos', p['ada']!)).json().pedidos as {
      id: string
      nome: string
      origem: string
      ministerio: unknown
    }[]
    const pedido = lista.find((x) => x.nome === 'Nico')!
    expect(pedido).toMatchObject({
      origem: 'convite',
      ministerio: { id: recepcao, nome: 'Recepção', funcao: 'lider' },
    })
    // A liderança ficou sabendo do pedido (aviso genérico, sem nome).
    const avisoDoPedido = await b.su.query(
      "select 1 from uj.notificacoes where conta_id = $1 and tipo = 'pedido_de_entrada'",
      [p['ada']!.id],
    )
    expect(avisoDoPedido.rowCount).toBeGreaterThan(0)
    const ok = await req('POST', `/pedidos/${pedido.id}/aceitar`, p['ada']!)
    expect(ok.statusCode, ok.body).toBe(200)
    expect(ok.json()).toMatchObject({
      estado: 'aceito',
      ministerio: { id: recepcao, nome: 'Recepção', funcao: 'lider' },
    })
    expect((await vinculoDe(nico.id))!.papel).toBe('membro')
    expect(await funcaoNoMinisterio(nico.id, recepcao)).toBe('lider')
    expect(await avisos(nico.id)).toContain('Você agora é líder do ministério Recepção.')
  })

  it('(c) convite do líder vira pedido; aprovado pela organização, entra como membro', async () => {
    const neto = await pessoaNova('Neto')
    const l = await link(p['lia']!, musica)
    expect((await aceitar(neto, l.token)).json().resultado).toBe('pedido_enviado')
    const pedido = (
      await b.su.query<{ id: string; funcao_no_ministerio: string }>(
        'select id, funcao_no_ministerio from uj.pedidos_de_entrada where conta_id = $1',
        [neto.id],
      )
    ).rows[0]!
    expect(pedido.funcao_no_ministerio).toBe('membro')
    expect((await req('POST', `/pedidos/${pedido.id}/aceitar`, p['olga']!)).statusCode).toBe(200)
    expect(await funcaoNoMinisterio(neto.id, musica)).toBe('membro')
  })

  it('líder criado por organizador pelo link passa; o líder do ministério não cria convite de líder', async () => {
    // Beto (membro da comunidade, já na Música como membro) vira líder pelo link da Olga.
    const l = await link(p['olga']!, musica, { funcao: 'lider' })
    expect((await aceitar(p['beto']!, l.token)).json().resultado).toBe('entrou')
    expect(await funcaoNoMinisterio(p['beto']!.id, musica)).toBe('lider')
    // E agora Beto, líder, não cria convite de líder.
    const r = await req('POST', `/ministerios/${musica}/convites`, p['beto']!, { funcao: 'lider' })
    expect(r.statusCode).toBe(403)
  })

  it('o aceite antigo não aceita convite de ministério (não vira atalho para entrar direto)', async () => {
    const l = await link(p['olga']!, recepcao)
    const nova = await criarConta(b, 'Atalho')
    await expect(
      b.auth.query('select uj.aceitar_convite($1, $2)', [
        hmacDeToken(l.token, config.CONVITE_SEGREDO),
        nova,
      ]),
    ).rejects.toMatchObject({ code: 'UJ001' })
    // E a API não deixa o `uj_api` chamar o aceite novo.
    await expect(
      b.comoApi(
        { contaId: nova },
        "select * from uj.aceitar_convite_de_ministerio($1, $2, 3, 'ios', null, true)",
        [hmacDeToken(l.token, config.CONVITE_SEGREDO), nova],
      ),
    ).rejects.toThrow(/permission denied/)
    expect(await usos(l.id)).toBe(0)
  })
})

describe('convite que deixou de valer', () => {
  it('revogado', async () => {
    const l = await link(p['olga']!, recepcao)
    await req('DELETE', `/ministerios/${recepcao}/convites/${l.id}`, p['olga']!)
    expect(await consultar(l.token)).toMatchObject({
      situacao: 'revogado',
      comunidade: { nome: null },
      ministerio: { nome: null, funcao: 'membro' },
    })
    const r = await aceitar(await pessoaNova(), l.token)
    expect(r.statusCode).toBe(409)
    expect(r.json()).toMatchObject({ erro: 'convite_indisponivel', situacao: 'revogado' })
  })

  it('vencido', async () => {
    const l = await link(p['ada']!, recepcao)
    await b.su.query(
      `update uj.convites set criado_em = now() - interval '8 days',
              expira_em = now() - interval '1 day' where id = $1`,
      [l.id],
    )
    expect((await consultar(l.token)).situacao).toBe('expirado')
    const r = await aceitar(await pessoaNova(), l.token)
    expect(r.json()).toMatchObject({ erro: 'convite_indisponivel', situacao: 'expirado' })
  })

  it('usos esgotados', async () => {
    const l = await link(p['ada']!, recepcao, { usosMaximos: 2 })
    expect((await aceitar(await pessoaNova(), l.token)).json().resultado).toBe('entrou')
    expect((await aceitar(await pessoaNova(), l.token)).json().resultado).toBe('entrou')
    expect((await consultar(l.token)).situacao).toBe('usado')
    const r = await aceitar(await pessoaNova(), l.token)
    expect(r.json()).toMatchObject({ erro: 'convite_indisponivel', situacao: 'usado' })
    expect(await usos(l.id)).toBe(2)
  })

  it('ministério arquivado depois de criado o convite (mensagem humana)', async () => {
    const id = (await req('POST', '/ministerios', p['olga']!, { nome: 'Coral' })).json().id
    const l = await link(p['olga']!, id)
    const versao = (await req('GET', `/ministerios/${id}`, p['olga']!)).json().versao
    await req('PATCH', `/ministerios/${id}`, p['olga']!, { versao, arquivado: true })
    // Sem os nomes: o convite que não vale não conta de onde ele é.
    expect(await consultar(l.token)).toMatchObject({
      situacao: 'indisponivel',
      comunidade: { nome: null },
      ministerio: { nome: null, funcao: 'membro' },
    })
    const r = await aceitar(p['caio']!, l.token)
    expect(r.statusCode).toBe(409)
    expect(r.json().mensagem).toMatch(/convite do ministério não vale mais/)
    // A função do banco, chamada direto, diz o motivo.
    await expect(
      b.auth.query("select * from uj.aceitar_convite_de_ministerio($1, $2, 3, 'ios', null, true)", [
        hmacDeToken(l.token, config.CONVITE_SEGREDO),
        p['caio']!.id,
      ]),
    ).rejects.toMatchObject({ code: 'UJ111' })
    expect(await funcaoNoMinisterio(p['caio']!.id, id)).toBeNull()
  })

  it('vínculo desativado não volta por link de ministério', async () => {
    const eva = await pessoaNova('Eva')
    await vincular(b, eva.id, com, 'membro')
    await b.su.query(
      "update uj.vinculos set estado = 'desativado' where conta_id = $1 and comunidade_id = $2",
      [eva.id, com],
    )
    const l = await link(p['ada']!, recepcao)
    const r = await aceitar(eva, l.token)
    expect(r.statusCode).toBe(409)
    expect(r.json().erro).toBe('vinculo_desativado')
    expect((await vinculoDe(eva.id))!.estado).toBe('desativado')
  })
})

describe('ninguém se nomeia líder por este caminho', () => {
  it('quem criou o convite de líder não o usa em si mesmo', async () => {
    const l = await link(p['olga']!, recepcao, { funcao: 'lider' })
    const r = await aceitar(p['olga']!, l.token)
    expect(r.statusCode).toBe(403)
    expect(r.json().erro).toBe('proprio_convite_de_lider')
    expect(await funcaoNoMinisterio(p['olga']!.id, recepcao)).toBeNull()
    expect(await usos(l.id)).toBe(0)
  })

  it('o link de líder morre se quem criou deixa de ser da organização', async () => {
    const otavio = await pessoaNova('Otávio')
    const vOtavio = await vincular(b, otavio.id, com, 'organizador')
    const l = await link(otavio, recepcao, { funcao: 'lider' })
    await b.su.query("update uj.vinculos set papel = 'membro' where id = $1", [vOtavio])
    expect((await consultar(l.token)).situacao).toBe('indisponivel')
    const r = await aceitar(p['caio']!, l.token)
    expect(r.json()).toMatchObject({ erro: 'convite_indisponivel', situacao: 'indisponivel' })
    expect(await funcaoNoMinisterio(p['caio']!.id, recepcao)).toBeNull()
  })

  it('o link de membro do líder morre se ele deixa de liderar', async () => {
    const lara = await pessoaNova('Lara')
    const vLara = await vincular(b, lara.id, com, 'membro')
    expect(
      (await req('PUT', `/ministerios/${recepcao}/lideres/${vLara}`, p['ada']!)).statusCode,
    ).toBe(200)
    const l = await link(lara, recepcao)
    expect(
      (await req('DELETE', `/ministerios/${recepcao}/lideres/${vLara}`, p['ada']!)).statusCode,
    ).toBe(200)
    expect((await consultar(l.token)).situacao).toBe('indisponivel')
  })

  it('quem tem pedido com liderança e virou organização não aprova o próprio pedido', async () => {
    const ivo = await pessoaNova('Ivo')
    const l = await link(p['olga']!, recepcao, { funcao: 'lider' })
    expect((await aceitar(ivo, l.token)).json().resultado).toBe('pedido_enviado')
    const pedido = (
      await b.su.query<{ id: string }>('select id from uj.pedidos_de_entrada where conta_id = $1', [
        ivo.id,
      ])
    ).rows[0]!.id
    // Ivo entra por outro caminho, já como organizador, com o pedido ainda pendente.
    await vincular(b, ivo.id, com, 'organizador')
    const r = await req('POST', `/pedidos/${pedido}/aceitar`, ivo)
    expect(r.statusCode).toBe(403)
    expect(await funcaoNoMinisterio(ivo.id, recepcao)).toBeNull()
  })
})

describe('rodinhas (comunidade nova, até 30 pessoas)', () => {
  let nova: string
  let adminNova: Pessoa
  let orgNova: Pessoa
  let ministerioNovo: string
  let membroNovo: Pessoa

  beforeAll(async () => {
    nova = (
      await b.su.query<{ id: string }>(
        "insert into uj.comunidades (nome, verificacao) values ('Igreja Nova', 'nova') returning id",
      )
    ).rows[0]!.id
    adminNova = await pessoaNova('Admin da Nova')
    await vincular(b, adminNova.id, nova, 'admin')
    orgNova = await pessoaNova('Org da Nova')
    await vincular(b, orgNova.id, nova, 'organizador')
    membroNovo = await pessoaNova('Membro da Nova')
    await vincular(b, membroNovo.id, nova, 'membro')
    for (let i = 0; i < 27; i++) {
      await vincular(b, await criarConta(b, `Gente ${i}`), nova, 'membro')
    }
    const r = await req('POST', '/ministerios', adminNova, { nome: 'Louvor' }, nova)
    ministerioNovo = r.json().id
  })

  it('cheia: o admin não põe a 31ª pessoa pelo link; o pedido aprovado também não passa', async () => {
    const direto = await link(adminNova, ministerioNovo, {}, nova)
    const r = await aceitar(await pessoaNova(), direto.token)
    expect(r.statusCode).toBe(409)
    expect(r.json().erro).toBe('limite_de_participantes')
    expect(await usos(direto.id)).toBe(0)

    const pedidoLink = await link(orgNova, ministerioNovo, {}, nova)
    const quem = await pessoaNova()
    expect((await aceitar(quem, pedidoLink.token)).json().resultado).toBe('pedido_enviado')
    const pedido = (
      await b.su.query<{ id: string }>('select id from uj.pedidos_de_entrada where conta_id = $1', [
        quem.id,
      ])
    ).rows[0]!.id
    const ok = await req('POST', `/pedidos/${pedido}/aceitar`, adminNova, undefined, nova)
    expect(ok.statusCode).toBe(409)
    expect(ok.json().erro).toBe('limite_de_participantes')
  })

  it('cheia: quem já é da comunidade continua entrando no ministério', async () => {
    const l = await link(adminNova, ministerioNovo, {}, nova)
    expect((await aceitar(membroNovo, l.token)).json().resultado).toBe('entrou')
    expect(await funcaoNoMinisterio(membroNovo.id, ministerioNovo)).toBe('membro')
  })
})

describe('conta nova pelo link', () => {
  it('cadastro simplificado: conta e pedido na mesma transação, com o resultado na resposta', async () => {
    const l = await link(p['lia']!, musica)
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
    expect(r.json().convite).toMatchObject({ resultado: 'pedido_enviado', ministerioId: musica })
    const pedido = await b.su.query(
      `select x.origem, x.consentimento_versao from uj.pedidos_de_entrada x
         join uj.contas a on a.id = x.conta_id where a.email = $1`,
      [email],
    )
    expect(pedido.rows[0]).toMatchObject({ origem: 'convite' })
  })

  it('cadastro com código por e-mail: link do admin põe a conta nova na comunidade e no ministério', async () => {
    const l = await link(p['ada']!, musica)
    const email = `sara.${Date.now()}@exemplo.test`
    const ini = await req('POST', '/api/auth/convite/iniciar', null, {
      token: l.token,
      nome: 'Sara Nova',
      email,
    })
    expect(ini.statusCode, ini.body).toBe(200)
    const codigo = caixa.at(-1)!.corpo.match(/código de verificação é (\d{6})/)![1]
    const fim = await req('POST', '/api/auth/convite/concluir', null, {
      ...NOVO,
      token: l.token,
      verificacaoId: ini.json().verificacaoId,
      codigo,
      nome: 'Sara Nova',
      senha: 'uma senha bem comprida 2026',
      plataforma: 'ios',
      faixaEtaria: '18_mais',
      aceiteTermos: true,
      consentimentoFe: true,
    })
    expect(fim.statusCode, fim.body).toBe(200)
    expect(fim.json().acesso).toBeTruthy()
    expect(fim.json().convite).toMatchObject({
      resultado: 'entrou',
      comunidadeId: com,
      ministerioId: musica,
    })
    const conta = (
      await b.su.query<{ id: string }>('select id from uj.contas where email = $1', [email])
    ).rows[0]!.id
    expect(await funcaoNoMinisterio(conta, musica)).toBe('membro')
  })
})

describe('consentimento só quando o aceite cria vínculo ou pedido', () => {
  const SEM_TC03 = { consentimentoFe: false, responsavelCiente: false }

  it('membro ativo aceita convite de ministério sem repetir o TC-03 (nada novo gravado)', async () => {
    const tito = await pessoaNova('Tito')
    await vincular(b, tito.id, com, 'membro')
    const antes = await consentimentosDe(tito.id)
    const l = await link(p['olga']!, recepcao)
    const r = await aceitar(tito, l.token, SEM_TC03)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toMatchObject({ resultado: 'entrou', ministerioId: recepcao })
    expect(await funcaoNoMinisterio(tito.id, recepcao)).toBe('membro')
    expect(await consentimentosDe(tito.id)).toBe(antes)
  })

  it('quem não é da comunidade, sem o TC-03, é recusado (entrada direta e pedido)', async () => {
    for (const quem of [p['ada']!, p['olga']!]) {
      const fora = await pessoaNova()
      const l = await link(quem, recepcao)
      const r = await aceitar(fora, l.token, SEM_TC03)
      expect(r.statusCode).toBe(400)
      expect(r.json()).toMatchObject({
        erro: 'dados_invalidos',
        mensagem: MENSAGEM_SEM_CONSENTIMENTO_DE_FE,
      })
      expect(await vinculoDe(fora.id)).toBeUndefined()
      const pedidos = await b.su.query('select 1 from uj.pedidos_de_entrada where conta_id = $1', [
        fora.id,
      ])
      expect(pedidos.rowCount).toBe(0)
      expect(await usos(l.id)).toBe(0)
    }
  })

  it('16 e 17 anos: já membro passa sem o responsável; quem vai entrar, não', async () => {
    const jovem = await pessoaNova('Jovem Membro')
    await vincular(b, jovem.id, com, 'membro')
    await b.su.query("update uj.contas set faixa_etaria = '16_17' where id = $1", [jovem.id])
    const l = await link(p['ada']!, recepcao, { usosMaximos: 5 })
    const r = await req('POST', '/api/auth/convite/aceitar', jovem, {
      token: l.token,
      ...SEM_TC03,
      ...NOVO,
    })
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json().resultado).toBe('entrou')

    const novo = await pessoaNova('Jovem Novo')
    await b.su.query("update uj.contas set faixa_etaria = '16_17' where id = $1", [novo.id])
    const sem = await req('POST', '/api/auth/convite/aceitar', novo, {
      token: l.token,
      consentimentoFe: true,
      ...NOVO,
    })
    expect(sem.statusCode).toBe(422)
    expect(sem.json().erro).toBe('responsavel_necessario')
    expect(await vinculoDe(novo.id)).toBeUndefined()
    const com_ = await req('POST', '/api/auth/convite/aceitar', novo, {
      token: l.token,
      consentimentoFe: true,
      responsavelCiente: true,
      ...NOVO,
    })
    expect(com_.statusCode, com_.body).toBe(200)
    expect(com_.json().resultado).toBe('entrou')
  })

  it('convite comum continua exigindo o TC-03', async () => {
    const r = await req('POST', '/convites', p['ada']!, { papel: 'membro' })
    const token = tokenDoLink(r.json().link)
    // Nem quem já é da comunidade passa sem ele (a resposta é a de antes).
    for (const quem of [await pessoaNova(), p['beto']!]) {
      const x = await aceitar(quem, token, SEM_TC03)
      expect(x.statusCode).toBe(400)
      expect(x.json()).toMatchObject({
        erro: 'dados_invalidos',
        mensagem: MENSAGEM_SEM_CONSENTIMENTO_DE_FE,
      })
    }
    const sem = await req('POST', '/api/auth/convite/aceitar', await pessoaNova(), { token })
    expect(sem.statusCode).toBe(400)
  })
})

describe('convite de coordenador (organizador) da comunidade', () => {
  it('continua só do admin, a prévia diz o papel e o aceite dá o papel', async () => {
    const r = await req('POST', '/convites', p['ada']!, { papel: 'organizador' })
    expect(r.statusCode, r.body).toBe(200)
    const token = tokenDoLink(r.json().link)
    expect(await consultar(token)).toMatchObject({
      situacao: 'valido',
      papel: 'organizador',
      ministerio: null,
    })
    expect((await req('POST', '/convites', p['olga']!, { papel: 'organizador' })).statusCode).toBe(
      403,
    )
    const zeca = await pessoaNova('Zeca')
    const aceite = await aceitar(zeca, token)
    expect(aceite.statusCode, aceite.body).toBe(200)
    expect(aceite.json()).toMatchObject({
      resultado: 'entrou',
      comunidadeId: com,
      ministerioId: null,
    })
    expect((await vinculoDe(zeca.id))!.papel).toBe('organizador')
  })
})

// ================================================================ revisão de 30/11/2026

const hmac = (token: string) => hmacDeToken(token, config.CONVITE_SEGREDO)

async function pedidoDe(contaId: string) {
  return (
    await b.su.query<{ id: string; funcao_no_ministerio: string | null }>(
      `select id, funcao_no_ministerio from uj.pedidos_de_entrada
        where conta_id = $1 order by criado_em desc limit 1`,
      [contaId],
    )
  ).rows[0]!
}

const diasAte = (quando: string) => (new Date(quando).getTime() - Date.now()) / 86_400_000

describe('convite de líder vale para uma pessoa', () => {
  it('usos 1, validade padrão de 2 dias (1 a 7 se pedir), e o banco segura o mesmo', async () => {
    const lider = await req('POST', `/ministerios/${recepcao}/convites`, p['olga']!, {
      funcao: 'lider',
    })
    expect(lider.statusCode, lider.body).toBe(200)
    expect(lider.json().usosMaximos).toBe(1)
    expect(diasAte(lider.json().expiraEm)).toBeGreaterThan(1.9)
    expect(diasAte(lider.json().expiraEm)).toBeLessThanOrEqual(2)
    const cinco = await req('POST', `/ministerios/${recepcao}/convites`, p['olga']!, {
      funcao: 'lider',
      validadeDias: 5,
    })
    expect(diasAte(cinco.json().expiraEm)).toBeGreaterThan(4.9)
    const membro = await req('POST', `/ministerios/${recepcao}/convites`, p['olga']!, {})
    expect(diasAte(membro.json().expiraEm)).toBeGreaterThan(6.9)
    const ruim = await req('POST', `/ministerios/${recepcao}/convites`, p['olga']!, {
      funcao: 'lider',
      usosMaximos: 3,
    })
    expect(ruim.statusCode).toBe(400)
    expect(ruim.json().mensagem).toMatch(/uma pessoa só/)
    await expect(
      b.su.query('update uj.convites set usos_maximos = 5 where id = $1', [lider.json().id]),
    ).rejects.toMatchObject({ code: '23514' })
  })
})

describe('pedido com liderança prometida', () => {
  it('link de líder vazado: dez pedidos, revogados os links, aprovados: todos entram como membro', async () => {
    const vazados: { pedido: string; conta: string; link: string }[] = []
    for (let i = 0; i < 10; i++) {
      const l = await link(p['olga']!, recepcao, { funcao: 'lider' })
      const quem = await pessoaNova(`Vazado ${i}`)
      expect((await aceitar(quem, l.token)).json().resultado).toBe('pedido_enviado')
      vazados.push({ pedido: (await pedidoDe(quem.id)).id, conta: quem.id, link: l.id })
    }
    // Antes de revogar: a promessa de liderança e quem convidou aparecem para quem decide.
    const antes = (await req('GET', '/pedidos', p['ada']!)).json().pedidos as {
      id: string
      ministerio: { funcao: string } | null
      convidadoPor: { nome: string } | null
    }[]
    const primeiro = antes.find((x) => x.id === vazados[0]!.pedido)!
    expect(primeiro).toMatchObject({
      ministerio: { funcao: 'lider' },
      convidadoPor: { nome: 'Olga' },
    })
    for (const v of vazados) {
      const r = await req('DELETE', `/ministerios/${recepcao}/convites/${v.link}`, p['olga']!)
      expect(r.statusCode).toBe(200)
    }
    // Revogar rebaixou a promessa dos pedidos pendentes.
    for (const v of vazados) expect((await pedidoDe(v.conta)).funcao_no_ministerio).toBe('membro')
    for (const v of vazados) {
      const ok = await req('POST', `/pedidos/${v.pedido}/aceitar`, p['ada']!)
      expect(ok.statusCode, ok.body).toBe(200)
      expect(ok.json().ministerio).toEqual({ id: recepcao, nome: 'Recepção', funcao: 'membro' })
      expect(await funcaoNoMinisterio(v.conta, recepcao)).toBe('membro')
    }
  })

  it('quem criou foi rebaixado (sem revogar): aprovado, entra como membro; a auditoria diz quem convidou', async () => {
    const orlando = await pessoaNova('Orlando')
    const vOrlando = await vincular(b, orlando.id, com, 'organizador')
    const l = await link(orlando, musica, { funcao: 'lider' })
    const paula = await pessoaNova('Paula')
    expect((await aceitar(paula, l.token)).json().resultado).toBe('pedido_enviado')
    await b.su.query("update uj.vinculos set papel = 'membro' where id = $1", [vOrlando])
    const pedido = (await pedidoDe(paula.id)).id
    const ok = await req('POST', `/pedidos/${pedido}/aceitar`, p['ada']!)
    expect(ok.json().ministerio).toEqual({ id: musica, nome: 'Música', funcao: 'membro' })
    expect(await funcaoNoMinisterio(paula.id, musica)).toBe('membro')
    const { rows } = await b.su.query<{ detalhes: Record<string, unknown> }>(
      "select detalhes from uj.auditoria where acao = 'pedido_entrada.aceito' and recurso_id = $1",
      [pedido],
    )
    expect(rows[0]!.detalhes).toEqual({
      ministerioId: musica,
      funcao: 'membro',
      nomeadoPor: orlando.id,
    })
  })

  it('convite válido: entra como líder; a auditoria guarda a função e quem nomeou', async () => {
    const l = await link(p['olga']!, musica, { funcao: 'lider' })
    const quem = await pessoaNova('Quitéria')
    expect((await aceitar(quem, l.token)).json().resultado).toBe('pedido_enviado')
    const pedido = (await pedidoDe(quem.id)).id
    const ok = await req('POST', `/pedidos/${pedido}/aceitar`, p['ada']!)
    expect(ok.json()).toMatchObject({
      estado: 'aceito',
      ministerio: { id: musica, nome: 'Música', funcao: 'lider' },
    })
    const { rows } = await b.su.query<{ detalhes: Record<string, unknown> }>(
      "select detalhes from uj.auditoria where acao = 'pedido_entrada.aceito' and recurso_id = $1",
      [pedido],
    )
    expect(rows[0]!.detalhes).toEqual({
      ministerioId: musica,
      funcao: 'lider',
      nomeadoPor: p['olga']!.id,
    })
  })

  it('ministério arquivado entre o pedido e a aprovação: entra só na igreja (ministerio null)', async () => {
    const id = (await req('POST', '/ministerios', p['olga']!, { nome: 'Dança' })).json().id
    const l = await link(p['olga']!, id)
    const quem = await pessoaNova('Rita')
    expect((await aceitar(quem, l.token)).json().resultado).toBe('pedido_enviado')
    const versao = (await req('GET', `/ministerios/${id}`, p['olga']!)).json().versao
    await req('PATCH', `/ministerios/${id}`, p['olga']!, { versao, arquivado: true })
    const ok = await req('POST', `/pedidos/${(await pedidoDe(quem.id)).id}/aceitar`, p['ada']!)
    expect(ok.statusCode, ok.body).toBe(200)
    expect(ok.json().ministerio).toBeNull()
    expect((await vinculoDe(quem.id))!.estado).toBe('ativo')
    expect(await funcaoNoMinisterio(quem.id, id)).toBeNull()
  })
})

describe('corrida e conta nova', () => {
  it('dois links de admin abertos ao mesmo tempo pela mesma conta: os dois entram, um vínculo só', async () => {
    const quem = await pessoaNova('Corrida')
    await b.su.query("update uj.contas set faixa_etaria = '18_mais' where id = $1", [quem.id])
    const a = await link(p['ada']!, musica)
    const c = await link(p['ada']!, recepcao)
    const [r1, r2] = await Promise.all([aceitar(quem, a.token), aceitar(quem, c.token)])
    expect([r1.statusCode, r2.statusCode], `${r1.body} ${r2.body}`).toEqual([200, 200])
    const vinculos = await b.su.query(
      'select 1 from uj.vinculos where conta_id = $1 and comunidade_id = $2',
      [quem.id, com],
    )
    expect(vinculos.rowCount).toBe(1)
    expect(await funcaoNoMinisterio(quem.id, musica)).toBe('membro')
    expect(await funcaoNoMinisterio(quem.id, recepcao)).toBe('membro')
  })

  it('criar_conta_por_convite confere a situação do convite antes de criar a conta', async () => {
    const l = await link(p['olga']!, recepcao)
    await req('DELETE', `/ministerios/${recepcao}/convites/${l.id}`, p['olga']!)
    const email = `fantasma.${Date.now()}@exemplo.test`
    await expect(
      b.auth.query("select * from uj.criar_conta_por_convite($1, 'Fantasma', $2, null, 'x')", [
        hmac(l.token),
        email,
      ]),
    ).rejects.toMatchObject({ code: 'UJ001' })
    const contas = await b.su.query('select 1 from uj.contas where email = $1', [email])
    expect(contas.rowCount).toBe(0)
  })
})

describe('convite de coordenador ou admin morre com o rebaixamento de quem criou', () => {
  it('prévia indisponível, aceite recusado; o de membro continua valendo', async () => {
    const alice = await pessoaNova('Alice')
    const vAlice = await vincular(b, alice.id, com, 'admin')
    const criar = async (papel: string) =>
      tokenDoLink((await req('POST', '/convites', alice, { papel })).json().link)
    const organizador = await criar('organizador')
    const admin = await criar('admin')
    const membro = await criar('membro')
    expect(await consultar(organizador)).toMatchObject({
      situacao: 'valido',
      comunidade: { nome: 'Igreja Central' },
    })
    await b.su.query("update uj.vinculos set papel = 'membro' where id = $1", [vAlice])
    for (const token of [organizador, admin]) {
      expect(await consultar(token)).toMatchObject({
        situacao: 'indisponivel',
        comunidade: { nome: null },
      })
      const quem = await pessoaNova()
      const r = await aceitar(quem, token)
      expect(r.statusCode).toBe(409)
      expect(r.json()).toMatchObject({ erro: 'convite_indisponivel', situacao: 'indisponivel' })
      expect(r.json().mensagem).toMatch(/quem administra a comunidade/)
      expect(await vinculoDe(quem.id)).toBeUndefined()
    }
    // O aceite atômico recusa do mesmo jeito.
    await expect(
      b.auth.query('select uj.aceitar_convite($1, $2)', [
        hmac(organizador),
        await criarConta(b, 'Atalho do Coordenador'),
      ]),
    ).rejects.toMatchObject({ code: 'UJ001' })
    expect((await consultar(membro)).situacao).toBe('valido')
  })
})

describe('app antigo das lojas (sem entendeMinisterio)', () => {
  const ANTIGO = { entendeMinisterio: undefined }
  const MENSAGEM = `Atualize o ${NOME_DO_APP} para entrar no ministério.`

  it('prévia indisponível; aceite 409 atualize_o_app sem criar nada', async () => {
    const l = await link(p['ada']!, recepcao)
    const previa = await req('POST', '/api/auth/convite/consultar', null, { token: l.token })
    expect(previa.json()).toMatchObject({
      situacao: 'indisponivel',
      comunidade: { nome: null },
      ministerio: { nome: null },
    })
    // Com `false` explícito, o mesmo.
    expect(
      (
        await req('POST', '/api/auth/convite/consultar', null, {
          token: l.token,
          entendeMinisterio: false,
        })
      ).json().situacao,
    ).toBe('indisponivel')
    for (const quem of [await pessoaNova('Antigo'), p['beto']!]) {
      const r = await aceitar(quem, l.token, ANTIGO)
      expect(r.statusCode).toBe(409)
      expect(r.json()).toEqual({ erro: 'atualize_o_app', mensagem: MENSAGEM })
    }
    expect(await usos(l.id)).toBe(0)
  })

  it('cadastro simplificado e com código: 409 atualize_o_app, nenhuma conta criada', async () => {
    const l = await link(p['ada']!, recepcao)
    const email = `antigo.${Date.now()}@exemplo.test`
    const criar = await req('POST', '/api/auth/convite/criar', null, {
      token: l.token,
      nome: 'Antigo Simples',
      email,
      senha: 'uma senha bem comprida 2026',
      faixaEtaria: '18_mais',
      aceites: { termos: true },
      consentimentoFe: true,
      plataforma: 'ios',
    })
    expect(criar.statusCode).toBe(409)
    expect(criar.json()).toEqual({ erro: 'atualize_o_app', mensagem: MENSAGEM })

    const outro = `antigo.codigo.${Date.now()}@exemplo.test`
    const ini = await req('POST', '/api/auth/convite/iniciar', null, {
      token: l.token,
      nome: 'Antigo Codigo',
      email: outro,
    })
    expect(ini.statusCode, ini.body).toBe(200)
    const codigo = caixa.at(-1)!.corpo.match(/código de verificação é (\d{6})/)![1]
    const fim = await req('POST', '/api/auth/convite/concluir', null, {
      token: l.token,
      verificacaoId: ini.json().verificacaoId,
      codigo,
      nome: 'Antigo Codigo',
      senha: 'uma senha bem comprida 2026',
      plataforma: 'ios',
      faixaEtaria: '18_mais',
      aceiteTermos: true,
      consentimentoFe: true,
    })
    expect(fim.statusCode).toBe(409)
    expect(fim.json()).toEqual({ erro: 'atualize_o_app', mensagem: MENSAGEM })
    const contas = await b.su.query('select 1 from uj.contas where email = any($1)', [
      [email, outro],
    ])
    expect(contas.rowCount).toBe(0)
    expect(await usos(l.id)).toBe(0)
  })

  it('convite comum não muda nada', async () => {
    const token = tokenDoLink(
      (await req('POST', '/convites', p['ada']!, { papel: 'membro' })).json().link,
    )
    const previa = await req('POST', '/api/auth/convite/consultar', null, { token })
    expect(previa.json()).toMatchObject({
      situacao: 'valido',
      comunidade: { nome: 'Igreja Central' },
      ministerio: null,
    })
    const r = await aceitar(await pessoaNova('Comum Antigo'), token, ANTIGO)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json().resultado).toBe('entrou')
  })
})

describe('igreja só para consulta (cobrança) ou suspensa', () => {
  let igreja: string
  let admin: Pessoa
  let membro: Pessoa
  let ministerio: string

  beforeAll(async () => {
    igreja = await criarComunidade(b, 'Igreja em Consulta')
    admin = await pessoaNova('Admin da Consulta')
    await vincular(b, admin.id, igreja, 'admin')
    membro = await pessoaNova('Membro da Consulta')
    await vincular(b, membro.id, igreja, 'membro')
    const r = await req('POST', '/ministerios', admin, { nome: 'Louvor' }, igreja)
    expect(r.statusCode, r.body).toBe(200)
    ministerio = r.json().id
  })

  async function nadaCriado(conviteId: string, fora: Pessoa) {
    expect(await usos(conviteId)).toBe(0)
    expect(await vinculoDe(fora.id, igreja)).toBeUndefined()
    const pedidos = await b.su.query('select 1 from uj.pedidos_de_entrada where conta_id = $1', [
      fora.id,
    ])
    expect(pedidos.rowCount).toBe(0)
    expect(await funcaoNoMinisterio(membro.id, ministerio)).toBeNull()
  }

  const possoConvidar = async () =>
    (await req('GET', `/ministerios/${ministerio}`, admin, undefined, igreja)).json().possoConvidar

  it('só consulta: prévia indisponível, aceite recusado, nada criado; possoConvidar falso', async () => {
    const l = await link(admin, ministerio, { usosMaximos: 5 }, igreja)
    expect(await possoConvidar()).toBe(true)
    await b.dono.query(
      'update uj.configuracao_da_cobranca set ativa = true, ligada_por = $1 where id = 1',
      [admin.id],
    )
    try {
      await b.su.query(
        "update uj.assinaturas set situacao = 'so_leitura' where comunidade_id = $1",
        [igreja],
      )
      expect(await consultar(l.token)).toMatchObject({
        situacao: 'indisponivel',
        comunidade: { nome: null },
      })
      const fora = await pessoaNova('Fora da Consulta')
      for (const quem of [fora, membro]) {
        const r = await aceitar(quem, l.token)
        expect(r.statusCode).toBe(409)
        expect(r.json()).toMatchObject({ erro: 'convite_indisponivel', situacao: 'indisponivel' })
      }
      await expect(
        b.auth.query(
          "select * from uj.aceitar_convite_de_ministerio($1, $2, 3, 'ios', null, true)",
          [hmac(l.token), membro.id],
        ),
      ).rejects.toMatchObject({ code: 'UJ001' })
      await nadaCriado(l.id, fora)
      expect(await possoConvidar()).toBe(false)
    } finally {
      await b.su.query("update uj.assinaturas set situacao = 'teste' where comunidade_id = $1", [
        igreja,
      ])
      await b.dono.query(
        'update uj.configuracao_da_cobranca set ativa = false, desligada_por = $1 where id = 1',
        [admin.id],
      )
    }
    expect((await consultar(l.token)).situacao).toBe('valido')
  })

  it('suspensa: prévia indisponível, aceite recusado, nada criado; possoConvidar falso', async () => {
    const l = await link(admin, ministerio, { usosMaximos: 5 }, igreja)
    await b.dono.query("update uj.comunidades set estado = 'suspensa' where id = $1", [igreja])
    try {
      expect((await consultar(l.token)).situacao).toBe('indisponivel')
      const fora = await pessoaNova('Fora da Suspensa')
      for (const quem of [fora, membro]) {
        const r = await aceitar(quem, l.token)
        expect(r.statusCode).toBe(409)
        expect(r.json().erro).toBe('convite_indisponivel')
      }
      await nadaCriado(l.id, fora)
      expect(await possoConvidar()).toBe(false)
    } finally {
      await b.dono.query("update uj.comunidades set estado = 'ativa' where id = $1", [igreja])
    }
  })
})

describe('possoConvidar no detalhe do ministério', () => {
  it('organização em todos; líder só no dele; membro e arquivado, não', async () => {
    const pode = async (quem: Pessoa, m: string) =>
      (await req('GET', `/ministerios/${m}`, quem)).json().possoConvidar
    expect(await pode(p['olga']!, recepcao)).toBe(true)
    expect(await pode(p['ada']!, musica)).toBe(true)
    expect(await pode(p['lia']!, musica)).toBe(true)
    expect(await pode(p['lia']!, recepcao)).toBe(false)
    const zuleica = await pessoaNova('Zuleica')
    await vincular(b, zuleica.id, com, 'membro')
    expect(await pode(zuleica, musica)).toBe(false)
    const id = (await req('POST', '/ministerios', p['olga']!, { nome: 'Guardado' })).json().id
    const versao = (await req('GET', `/ministerios/${id}`, p['olga']!)).json().versao
    await req('PATCH', `/ministerios/${id}`, p['olga']!, { versao, arquivado: true })
    expect(await pode(p['olga']!, id)).toBe(false)
  })
})

describe('avisos a quem criou o convite', () => {
  type Item = {
    tipo: string
    titulo: string
    texto: string
    assunto: string | null
    destino: unknown
  }
  const doSino = async (quem: Pessoa) =>
    (await req('GET', '/api/v1/eu/notificacoes/caixa', quem)).json().notificacoes as Item[]
  async function daFila(contaId: string, recursoTipo: string) {
    return (
      await b.su.query<{ titulo: string; corpo: string }>(
        `select titulo, corpo from uj.notificacoes
          where conta_id = $1 and tipo = 'ministerios' and recurso_tipo = $2`,
        [contaId, recursoTipo],
      )
    ).rows
  }

  it('entrou pelo link: o aparelho sem o nome da pessoa, o sino com o nome', async () => {
    const dalva = await pessoaNova('Dalva')
    await vincular(b, dalva.id, com, 'admin')
    const l = await link(dalva, recepcao)
    const tereza = await pessoaNova('Tereza')
    expect((await aceitar(tereza, l.token)).json().resultado).toBe('entrou')
    const texto = 'Uma pessoa entrou no ministério Recepção pelo seu convite.'
    expect(await daFila(dalva.id, 'ministerio_convite_entrada')).toEqual([
      { titulo: 'Ministérios', corpo: texto },
    ])
    const item = (await doSino(dalva)).find((x) => x.texto === texto)
    expect(item).toMatchObject({
      tipo: 'ministerios',
      assunto: 'Tereza entrou no ministério Recepção pelo seu convite.',
      destino: { tela: 'ministerio', comunidadeId: com, ministerioId: recepcao },
    })
  })

  it('pedido pelo link do líder e a aprovação: quem criou fica sabendo das duas', async () => {
    const leo = await pessoaNova('Leo')
    const vLeo = await vincular(b, leo.id, com, 'membro')
    expect((await req('PUT', `/ministerios/${musica}/lideres/${vLeo}`, p['ada']!)).statusCode).toBe(
      200,
    )
    const l = await link(leo, musica)
    const ursula = await pessoaNova('Ursula')
    expect((await aceitar(ursula, l.token)).json().resultado).toBe('pedido_enviado')
    const pediu =
      'Uma pessoa pediu para entrar na igreja pelo seu convite. A organização vai avaliar.'
    expect(await daFila(leo.id, 'ministerio_convite_pedido')).toEqual([
      { titulo: 'Ministérios', corpo: pediu },
    ])
    expect((await doSino(leo)).find((x) => x.texto === pediu)).toMatchObject({
      assunto: 'Ursula pediu para entrar na igreja pelo seu convite. A organização vai avaliar.',
    })
    const ok = await req('POST', `/pedidos/${(await pedidoDe(ursula.id)).id}/aceitar`, p['olga']!)
    expect(ok.statusCode, ok.body).toBe(200)
    const entrou = 'Uma pessoa entrou no ministério Música.'
    expect(await daFila(leo.id, 'ministerio_convite_aprovado')).toEqual([
      { titulo: 'Ministérios', corpo: entrou },
    ])
    expect((await doSino(leo)).find((x) => x.texto === entrou)).toMatchObject({
      assunto: 'Ursula entrou no ministério Música.',
      destino: { tela: 'ministerio', comunidadeId: com, ministerioId: musica },
    })
    // O nome da pessoa nunca vai para o texto do aparelho.
    const corpos = await b.su.query<{ corpo: string }>(
      'select corpo from uj.notificacoes where conta_id = $1',
      [leo.id],
    )
    expect(corpos.rows.some((r) => r.corpo.includes('Ursula'))).toBe(false)
  })
})
