import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, SENHA_PADRAO, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Idioma de cada pessoa (D102, migração 0043): `GET /api/v1/eu` devolve, `PATCH /api/v1/eu` grava,
 * `null` volta a seguir o celular, só os três idiomas do app passam (na API e no banco), ninguém
 * mexe no idioma de outra pessoa, e excluir a conta apaga a escolha.
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
const p: Record<string, Pessoa> = {}

type Metodo = 'GET' | 'PATCH' | 'POST'
const req = (metodo: Metodo, caminho: string, quem: Pessoa, corpo?: object) =>
  app.inject({
    method: metodo,
    url: caminho,
    headers: quem.auth,
    ...(corpo ? { payload: corpo } : {}),
  })

const idiomaNoGet = async (quem: Pessoa) =>
  (await req('GET', '/api/v1/eu', quem)).json().conta.idioma as string | null

async function codigoDoErro(promessa: Promise<unknown>): Promise<string | undefined> {
  try {
    await promessa
  } catch (e) {
    return (e as { code?: string }).code
  }
  throw new Error('era para falhar')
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
  const com = await criarComunidade(b, 'Igreja Central')
  for (const nome of ['Ada', 'Beto', 'Caio', 'Dora']) {
    const chave = nome.toLowerCase()
    p[chave] = await pessoaComSessao(b, app, config, nome)
    await vincular(b, p[chave].id, com, chave === 'ada' ? 'admin' : 'membro')
  }
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('idioma da conta (/api/v1/eu)', () => {
  it('começa nulo (segue o celular); a pessoa grava cada um dos três e o GET devolve', async () => {
    expect(await idiomaNoGet(p['beto']!)).toBeNull()
    for (const idioma of ['en', 'es', 'pt-BR'] as const) {
      const r = await req('PATCH', '/api/v1/eu', p['beto']!, { idioma })
      expect(r.statusCode, r.body).toBe(200)
      expect(r.json()).toEqual({ ok: true, idioma })
      expect(await idiomaNoGet(p['beto']!)).toBe(idioma)
    }
  })

  it('null volta a seguir o celular; mexer no nome não apaga o idioma', async () => {
    await req('PATCH', '/api/v1/eu', p['caio']!, { idioma: 'es' })
    const nome = await req('PATCH', '/api/v1/eu', p['caio']!, { nome: 'Caio Lima' })
    expect(nome.statusCode, nome.body).toBe(200)
    expect(nome.json()).toEqual({ ok: true })
    expect(await idiomaNoGet(p['caio']!)).toBe('es')
    const r = await req('PATCH', '/api/v1/eu', p['caio']!, { idioma: null })
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toEqual({ ok: true, idioma: null })
    expect(await idiomaNoGet(p['caio']!)).toBeNull()
  })

  it('fora da lista não passa, e a mensagem é humana', async () => {
    await req('PATCH', '/api/v1/eu', p['ada']!, { idioma: 'en' })
    for (const ruim of ['fr', 'pt', 'EN', 'en-US', '', 1, true]) {
      const r = await req('PATCH', '/api/v1/eu', p['ada']!, { idioma: ruim })
      expect(r.statusCode, JSON.stringify(ruim)).toBe(400)
      expect(r.json().mensagem).toBe('Escolha um dos idiomas da lista.')
    }
    expect(await idiomaNoGet(p['ada']!)).toBe('en')
  })

  it('o banco segura sozinho: idioma fora da lista e conta de outra pessoa', async () => {
    const comoApi = (quem: Pessoa, sql: string, params: unknown[]) =>
      b.comoApi({ contaId: quem.id, comunidadeId: null }, sql, params)
    expect(
      await codigoDoErro(
        comoApi(p['dora']!, "update uj.contas set idioma = 'fr' where id = $1", [p['dora']!.id]),
      ),
    ).toBe('23514')
    // RLS: a pessoa não grava nem lê o idioma de outra conta.
    expect(
      await comoApi(p['dora']!, "update uj.contas set idioma = 'es' where id = $1 returning id", [
        p['ada']!.id,
      ]),
    ).toEqual([])
    expect(
      await comoApi(p['dora']!, 'select idioma from uj.contas where id = $1', [p['ada']!.id]),
    ).toEqual([])
    expect(await idiomaNoGet(p['ada']!)).toBe('en')
  })

  it('exportar os dados traz o idioma escolhido', async () => {
    await req('PATCH', '/api/v1/eu', p['dora']!, { idioma: 'es' })
    const r = await req('GET', '/api/v1/eu/exportar', p['dora']!)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json().conta.idioma).toBe('es')
  })

  it('excluir a conta apaga a escolha do idioma', async () => {
    const r = await req('POST', '/api/v1/eu/excluir-conta', p['dora']!, { senha: SENHA_PADRAO })
    expect(r.statusCode, r.body).toBe(200)
    const { rows } = await b.su.query('select idioma, estado from uj.contas where id = $1', [
      p['dora']!.id,
    ])
    expect(rows[0]).toEqual({ idioma: null, estado: 'anonimizada' })
  })
})
