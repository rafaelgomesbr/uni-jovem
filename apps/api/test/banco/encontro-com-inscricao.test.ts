import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * "As pessoas precisam se inscrever?" (D118, migração 0050). O culto comum não fala de inscrição; o
 * retiro, sim. O app antigo não conhece a pergunta e precisa continuar funcionando.
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let olga: Pessoa
let beto: Pessoa

type Metodo = 'GET' | 'POST' | 'PATCH'
const req = (metodo: Metodo, caminho: string, quem: Pessoa, corpo?: object) =>
  app.inject({
    method: metodo,
    url: `/api/v1/c/${com}${caminho}`,
    headers: quem.auth,
    ...(corpo ? { payload: corpo } : {}),
  })
const ok = async (r: ReturnType<typeof req>) => {
  const resposta = await r
  expect(resposta.statusCode, resposta.body).toBe(200)
  return resposta.json()
}

let dia = 0
async function publicado(extra: object = {}): Promise<string> {
  dia++
  const e = await ok(
    req('POST', '/eventos', olga, {
      titulo: `Encontro ${dia}`,
      categoria: 'Culto',
      inicio: `2027-04-${String(dia).padStart(2, '0')}T19:00:00-03:00`,
      duracaoMin: 60,
      ...extra,
    }),
  )
  await ok(req('POST', `/eventos/${e.id}/status`, olga, { status: 'publicado' }))
  return e.id
}
const ler = (id: string, quem = olga) => ok(req('GET', `/eventos/${id}`, quem))
const mudar = async (id: string, mudancas: object) =>
  req('PATCH', `/eventos/${id}`, olga, { versao: (await ler(id)).versao, ...mudancas })
const inscrever = (id: string) => req('POST', `/eventos/${id}/inscricoes/eu`, beto)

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
  olga = await pessoaComSessao(b, app, config, 'Olga')
  beto = await pessoaComSessao(b, app, config, 'Beto')
  await vincular(b, olga.id, com, 'organizador')
  await vincular(b, beto.id, com, 'membro')
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('a resposta fica guardada no encontro', () => {
  it('o padrão é não precisar de inscrição', async () => {
    expect((await ler(await publicado())).comInscricao).toBe(false)
  })

  it('pede inscrição mesmo sem limite de vagas (o almoço de domingo)', async () => {
    const e = await ler(await publicado({ comInscricao: true }), beto)
    expect(e).toMatchObject({ comInscricao: true, capacidade: null, inscricaoAte: null })
  })

  it('ligar e desligar depois; desligar apaga vagas, prazo e espera', async () => {
    const id = await publicado()
    await ok(
      mudar(id, {
        comInscricao: true,
        capacidade: 30,
        listaDeEspera: true,
        inscricaoAte: '2027-03-01T12:00:00-03:00',
      }),
    )
    expect(await ler(id)).toMatchObject({ comInscricao: true, capacidade: 30 })
    await ok(mudar(id, { comInscricao: false }))
    expect(await ler(id)).toMatchObject({
      comInscricao: false,
      capacidade: null,
      inscricaoAte: null,
      listaDeEspera: false,
    })
  })

  it('com gente inscrita não desliga, e diz o que fazer', async () => {
    const id = await publicado({ comInscricao: true })
    const { inscricaoId } = await ok(inscrever(id))
    const r = await mudar(id, { comInscricao: false })
    expect(r.statusCode).toBe(409)
    expect(r.json().erro).toBe('ha_inscritos')
    expect((await ler(id)).comInscricao).toBe(true)
    await ok(req('POST', `/inscricoes/${inscricaoId}/cancelar`, beto))
    await ok(mudar(id, { comInscricao: false }))
  })

  it('a cópia, os vários dias e a repetição levam a resposta', async () => {
    const id = await publicado({ comInscricao: true })
    const copia = await ok(
      req('POST', `/eventos/${id}/duplicar`, olga, { inicio: '2027-06-01T19:00:00-03:00' }),
    )
    expect((await ler(copia.id)).comInscricao).toBe(true)

    const dias = [{ data: '2027-06-10', hora: '19:00' }]
    const base = { categoria: 'Culto', duracaoMin: 60, dias }
    const sem = await ok(req('POST', '/eventos/em-lote', olga, base))
    const comInscricao = await ok(
      req('POST', '/eventos/em-lote', olga, { ...base, comInscricao: true }),
    )
    expect((await ler(sem.eventos[0].id)).comInscricao).toBe(false)
    expect((await ler(comInscricao.eventos[0].id)).comInscricao).toBe(true)

    for (const resposta of [true, false]) {
      const titulo = `Repete ${resposta}`
      await ok(
        req('POST', '/series', olga, {
          titulo,
          categoria: 'Culto',
          regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [6] },
          horaLocal: '19:00',
          duracaoMin: 60,
          inicioEm: '2027-01-02',
          fimEm: '2027-01-31',
          comInscricao: resposta,
        }),
      )
      const { rows } = await b.su.query<{ com_inscricao: boolean }>(
        'select com_inscricao from uj.eventos where comunidade_id = $1 and titulo = $2',
        [com, titulo],
      )
      expect(rows.length).toBeGreaterThan(0)
      expect(new Set(rows.map((l) => l.com_inscricao))).toEqual(new Set([resposta]))
    }
  })
})

describe('o app que ainda não conhece a pergunta', () => {
  it('vagas ou prazo sem a resposta ligam a inscrição', async () => {
    expect((await ler(await publicado({ capacidade: 20 }))).comInscricao).toBe(true)
    const id = await publicado()
    await ok(mudar(id, { inscricaoAte: '2027-03-01T12:00:00-03:00' }))
    expect((await ler(id)).comInscricao).toBe(true)
  })

  it('aberto ao público sem a resposta continua com o formulário', async () => {
    expect((await ler(await publicado({ visibilidade: 'publica' }))).comInscricao).toBe(true)
    const id = await publicado()
    await ok(mudar(id, { visibilidade: 'publica' }))
    expect((await ler(id)).comInscricao).toBe(true)
  })

  it('quem se inscreve num encontro comum consegue, e a lista aparece para a organização', async () => {
    const id = await publicado()
    expect((await ok(inscrever(id))).estado).toBe('confirmada')
    expect((await ler(id)).comInscricao).toBe(true)
  })
})

describe('a página aberta', () => {
  const pagina = (idPublico: string) => app.inject({ method: 'GET', url: `/e/${idPublico}` })

  it('sem inscrição é só o convite, e o envio do formulário é recusado', async () => {
    const id = await publicado({ visibilidade: 'publica', comInscricao: false })
    const { idPublico } = await ler(id)
    const r = await pagina(idPublico)
    expect(r.statusCode).toBe(200)
    expect(r.body).toContain('Encontro ')
    expect(r.body).not.toMatch(/inscri(ção|ções)/i)
    const envio = await app.inject({
      method: 'POST',
      url: `/e/${idPublico}/inscricao`,
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      payload: new URLSearchParams({
        nome: 'Visitante',
        telefone: '11988887777',
        consentimento: 'sim',
        idade: 'sim',
      }).toString(),
    })
    expect(envio.statusCode).toBe(409)
    const { rows } = await b.su.query('select 1 from uj.inscricoes where evento_id = $1', [id])
    expect(rows).toHaveLength(0)
  })

  it('com inscrição mostra o formulário', async () => {
    const id = await publicado({ visibilidade: 'publica', comInscricao: true })
    expect((await pagina((await ler(id)).idPublico)).body).toContain('id="inscricao"')
  })
})

describe('o Início', () => {
  it('só fala de inscrição no encontro que pede', async () => {
    const amanha = new Date(Date.now() + 20 * 3_600_000).toISOString()
    const e = await ok(
      req('POST', '/eventos', olga, {
        titulo: 'Amanhã',
        categoria: 'Culto',
        inicio: amanha,
        duracaoMin: 60,
      }),
    )
    await ok(req('POST', `/eventos/${e.id}/status`, olga, { status: 'publicado' }))
    expect((await ok(req('GET', '/inicio', beto))).momento.inscricao.situacao).toBe('nao_se_aplica')
    await ok(mudar(e.id, { comInscricao: true }))
    expect((await ok(req('GET', '/inicio', beto))).momento.inscricao.situacao).toBe('aberta')
  })
})
