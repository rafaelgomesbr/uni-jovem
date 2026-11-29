import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * "Tenho interesse" (D85, migração 0032): a pessoa marca as áreas em que quer servir, lê e troca
 * só as suas; organizador e admin veem quem quer ajudar em quê; membro não vê a lista dos outros;
 * área fora do catálogo é recusada em palavras; nada marcado apaga a linha; quem sai da
 * comunidade some da lista; e a exportação de dados leva os interesses.
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let org: Pessoa
let ana: Pessoa
let beto: Pessoa

type Metodo = 'GET' | 'PUT' | 'POST'
const req = (metodo: Metodo, caminho: string, p: Pessoa, corpo?: object) =>
  app.inject({
    method: metodo,
    url: `/api/v1/c/${com}${caminho}`,
    headers: p.auth,
    ...(corpo ? { payload: corpo } : {}),
  })

beforeAll(async () => {
  b = await novoBanco()
  app = criarServidor(config, {
    api: b.api,
    auth: b.auth,
    correio: correioDesligado(),
    fatorDeLimitePorIp: 100,
  })
  await app.ready()
  com = await criarComunidade(b, 'Jovens do Vale')
  org = await pessoaComSessao(b, app, config, 'Olga')
  ana = await pessoaComSessao(b, app, config, 'Ana')
  beto = await pessoaComSessao(b, app, config, 'Beto')
  await vincular(b, org.id, com, 'organizador')
  await vincular(b, ana.id, com, 'membro')
  await vincular(b, beto.id, com, 'membro')
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('Tenho interesse', () => {
  it('começa vazio para quem nunca marcou', async () => {
    const r = await req('GET', '/interesses/meus', ana)
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual({
      areas: [],
      observacao: null,
      atualizadoEm: null,
      acompanhamento: null,
    })
  })

  it('a pessoa marca as áreas e o recado, e lê de volta na ordem do catálogo', async () => {
    const r = await req('PUT', '/interesses/meus', ana, {
      areas: ['cozinha', 'desbravadores', 'cozinha'],
      observacao: '  Posso ajudar aos domingos  ',
    })
    expect(r.statusCode).toBe(200)
    const meus = (await req('GET', '/interesses/meus', ana)).json()
    expect(meus.areas).toEqual(['desbravadores', 'cozinha'])
    expect(meus.observacao).toBe('Posso ajudar aos domingos')
    expect(meus.atualizadoEm).not.toBeNull()
  })

  it('área fora do catálogo é recusada (400), e nada muda', async () => {
    const r = await req('PUT', '/interesses/meus', ana, { areas: ['hackear'] })
    expect(r.statusCode).toBe(400)
    expect((await req('GET', '/interesses/meus', ana)).json().areas).toEqual([
      'desbravadores',
      'cozinha',
    ])
  })

  it('recado acima do limite é recusado (400)', async () => {
    const r = await req('PUT', '/interesses/meus', ana, {
      areas: ['cozinha'],
      observacao: 'x'.repeat(301),
    })
    expect(r.statusCode).toBe(400)
  })

  it('membro não vê a lista de todos (403); organizador vê quem quer ajudar em quê', async () => {
    await req('PUT', '/interesses/meus', beto, { areas: ['musica_tocar', 'cozinha'] })
    expect((await req('GET', '/interesses', ana)).statusCode).toBe(403)
    const r = await req('GET', '/interesses', org)
    expect(r.statusCode).toBe(200)
    const pessoas = r.json().pessoas as { nome: string; areas: string[] }[]
    expect(pessoas.map((p) => p.nome)).toEqual(['Ana', 'Beto'])
    expect(pessoas.find((p) => p.nome === 'Beto')?.areas).toEqual(['musica_tocar', 'cozinha'])
  })

  it('a RLS segura o membro mesmo sem a API: ele só enxerga a própria linha', async () => {
    const { rows } = await b.su.query<{ id: string }>(
      `select v.id from uj.vinculos v where v.conta_id = $1 and v.comunidade_id = $2`,
      [ana.id, com],
    )
    const c = await b.api.connect()
    try {
      await c.query('begin')
      await c.query(`select set_config('app.conta_id', $1, true)`, [ana.id])
      await c.query(`select set_config('app.comunidade_id', $1, true)`, [com])
      const visiveis = await c.query('select vinculo_id from uj.interesses')
      expect(visiveis.rows.map((r) => r.vinculo_id)).toEqual([rows[0]!.id])
      await c.query('rollback')
    } finally {
      c.release()
    }
  })

  it('desmarcar tudo tira a pessoa da lista da liderança', async () => {
    expect((await req('PUT', '/interesses/meus', beto, { areas: [] })).statusCode).toBe(200)
    const pessoas = (await req('GET', '/interesses', org)).json().pessoas as { nome: string }[]
    expect(pessoas.map((p) => p.nome)).toEqual(['Ana'])
  })

  it('a exportação de dados leva os interesses', async () => {
    const c = await b.su.connect()
    try {
      await c.query(`select set_config('app.conta_id', $1, false)`, [ana.id])
      const r = await c.query<{ dados: { interesses: { areas: string[] }[] } }>(
        'select uj.exportar_meus_dados() as dados',
      )
      expect(r.rows[0]!.dados.interesses).toEqual([
        expect.objectContaining({ areas: ['desbravadores', 'cozinha'] }),
      ])
    } finally {
      await c.query(`select set_config('app.conta_id', '', false)`)
      c.release()
    }
  })

  it('quem sai da comunidade some da lista', async () => {
    expect((await req('POST', '/sair', ana)).statusCode).toBe(200)
    const pessoas = (await req('GET', '/interesses', org)).json().pessoas as unknown[]
    expect(pessoas).toEqual([])
    const { rows } = await b.su.query('select count(*)::int as n from uj.interesses')
    expect(rows[0]!.n).toBe(0)
  })
})

describe('Início: "Sua semana" com a escala (D85)', () => {
  it('traz os encontros dos próximos 7 dias com quem faz o quê; recusa não entra; a própria parte vem marcada', async () => {
    const criar = async (titulo: string, dias: number) => {
      const r = await req('POST', '/eventos', org, {
        titulo,
        categoria: 'Outra',
        inicio: new Date(Date.now() + dias * 86_400_000).toISOString(),
        duracaoMin: 60,
      })
      const id = r.json().id as string
      await req('POST', `/eventos/${id}/status`, org, { status: 'publicado' })
      return id
    }
    const naSemana = await criar('Culto Jovem', 2)
    await criar('Retiro', 10)
    const vinculo = async (p: Pessoa) =>
      (
        await b.su.query<{ id: string }>(
          'select id from uj.vinculos where conta_id = $1 and comunidade_id = $2',
          [p.id, com],
        )
      ).rows[0]!.id
    for (const [p, funcao, estado] of [
      [org, 'coordenação', 'confirmada'],
      [beto, 'violão', 'recusada'],
    ] as const) {
      await b.su.query(
        `insert into uj.atribuicoes (comunidade_id, evento_id, vinculo_id, funcao, estado)
         values ($1, $2, $3, $4, $5)`,
        [com, naSemana, await vinculo(p), funcao, estado],
      )
    }
    const semana = (await req('GET', '/inicio', beto)).json().semana as {
      titulo: string
      escala: { nome: string; funcao: string; eu: boolean }[]
    }[]
    expect(semana.map((e) => e.titulo)).toEqual(['Culto Jovem'])
    expect(semana[0]!.escala).toEqual([
      expect.objectContaining({ nome: 'Olga', funcao: 'coordenação', eu: false }),
    ])
    const daOlga = (await req('GET', '/inicio', org)).json().semana as {
      escala: { eu: boolean }[]
    }[]
    expect(daOlga[0]!.escala[0]!.eu).toBe(true)
  })
})
