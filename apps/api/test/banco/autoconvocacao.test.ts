import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Autoconvocação (D86, migração 0033): quem organiza (nível 20 ou mais) e convoca a si mesmo já
 * está confirmado, em qualquer forma de convocar (uma pessoa, em lote, copiar o encontro), sem
 * "aguardando resposta" e sem aviso para si. Quem é convocado por outra pessoa, membro ou
 * organizador, continua aguardando resposta. Ao publicar o rascunho, só quem não respondeu é avisado.
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let ada: Pessoa
let olga: Pessoa
let beto: Pessoa
const v: Record<string, string> = {}

type Metodo = 'GET' | 'POST'
const req = (metodo: Metodo, caminho: string, p: Pessoa, corpo?: object) =>
  app.inject({
    method: metodo,
    url: `/api/v1/c/${com}${caminho}`,
    headers: p.auth,
    ...(corpo ? { payload: corpo } : {}),
  })

let dias = 3
async function novoEvento(publicar = true): Promise<string> {
  const r = await req('POST', '/eventos', olga, {
    titulo: 'Sábado com a juventude',
    categoria: 'Outra',
    inicio: new Date(Date.now() + dias++ * 86_400_000).toISOString(),
    duracaoMin: 120,
  })
  expect(r.statusCode).toBe(200)
  const id = r.json().id as string
  if (publicar) {
    expect(
      (await req('POST', `/eventos/${id}/status`, olga, { status: 'publicado' })).statusCode,
    ).toBe(200)
  }
  return id
}

async function estados(eventoId: string) {
  const { rows } = await b.su.query<{ vinculo_id: string; estado: string }>(
    'select vinculo_id, estado from uj.atribuicoes where evento_id = $1',
    [eventoId],
  )
  return Object.fromEntries(rows.map((r) => [r.vinculo_id, r.estado]))
}

async function convocacoesDe(p: Pessoa, eventoId: string) {
  const { rows } = await b.su.query(
    `select 1 from uj.notificacoes n
      where n.conta_id = $1 and n.titulo = 'Nova convocação'
        and n.recurso_id in (select id from uj.atribuicoes where evento_id = $2)`,
    [p.id, eventoId],
  )
  return rows.length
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
  com = await criarComunidade(b, 'Jovens do Vale')
  ada = await pessoaComSessao(b, app, config, 'Ada')
  olga = await pessoaComSessao(b, app, config, 'Olga')
  beto = await pessoaComSessao(b, app, config, 'Beto')
  v['ada'] = await vincular(b, ada.id, com, 'admin')
  v['olga'] = await vincular(b, olga.id, com, 'organizador')
  v['beto'] = await vincular(b, beto.id, com, 'membro')
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('quem organiza e se convoca já está confirmado', () => {
  it('convocar uma pessoa: a organizadora a si mesma nasce confirmada; o membro, aguardando', async () => {
    const eventoId = await novoEvento()
    const propria = await req('POST', `/eventos/${eventoId}/atribuicoes`, olga, {
      vinculoId: v['olga'],
      funcao: 'Bateria',
    })
    expect(propria.statusCode).toBe(200)
    expect(propria.json().estado).toBe('confirmada')
    const doBeto = await req('POST', `/eventos/${eventoId}/atribuicoes`, olga, {
      vinculoId: v['beto'],
      funcao: 'Violão',
    })
    expect(doBeto.json().estado).toBe('pendente')
    expect(await convocacoesDe(olga, eventoId)).toBe(0)
    expect(await convocacoesDe(beto, eventoId)).toBe(1)
  })

  it('a admin que convoca a organizadora: a organizadora continua aguardando', async () => {
    const eventoId = await novoEvento()
    const r = await req('POST', `/eventos/${eventoId}/atribuicoes`, ada, {
      vinculoId: v['olga'],
      funcao: 'Recepção',
    })
    expect(r.json().estado).toBe('pendente')
    expect(await convocacoesDe(olga, eventoId)).toBe(1)
  })

  it('convocar em lote: a própria pessoa confirmada, as outras aguardando', async () => {
    const eventoId = await novoEvento()
    const r = await req('POST', `/eventos/${eventoId}/atribuicoes/lote`, ada, {
      funcao: 'Vocal',
      vinculoIds: [v['ada'], v['beto']],
    })
    expect(r.statusCode).toBe(200)
    const porPessoa = Object.fromEntries(
      (r.json().criadas as { vinculoId: string; estado: string }[]).map((c) => [
        c.vinculoId,
        c.estado,
      ]),
    )
    expect(porPessoa).toEqual({ [v['ada']!]: 'confirmada', [v['beto']!]: 'pendente' })
    expect(await convocacoesDe(ada, eventoId)).toBe(0)
  })

  it('rascunho publicado por outra pessoa: só quem não respondeu recebe "Nova convocação"', async () => {
    const eventoId = await novoEvento(false)
    await req('POST', `/eventos/${eventoId}/atribuicoes`, olga, { vinculoId: v['olga'] })
    await req('POST', `/eventos/${eventoId}/atribuicoes`, olga, { vinculoId: v['beto'] })
    expect(
      (await req('POST', `/eventos/${eventoId}/status`, ada, { status: 'publicado' })).statusCode,
    ).toBe(200)
    expect(await convocacoesDe(olga, eventoId)).toBe(0)
    expect(await convocacoesDe(beto, eventoId)).toBe(1)
  })

  it('copiar o encontro: quem copia volta confirmado; o resto aguardando; o aviso conta só os outros', async () => {
    const origem = await novoEvento()
    await req('POST', `/eventos/${origem}/atribuicoes`, ada, { vinculoId: v['olga'] })
    await req('POST', `/eventos/${origem}/atribuicoes`, ada, { vinculoId: v['beto'] })
    const r = await req('POST', `/eventos/${origem}/copiar`, olga, {})
    expect(r.statusCode).toBe(200)
    const novo = r.json().id as string
    expect(await estados(novo)).toEqual({ [v['olga']!]: 'confirmada', [v['beto']!]: 'pendente' })
    expect(r.json().resumo.avisariaAoPublicar).toBe(1)
  })

  it('membro não convoca ninguém, nem a si mesmo (403)', async () => {
    const eventoId = await novoEvento()
    const r = await req('POST', `/eventos/${eventoId}/atribuicoes`, beto, { vinculoId: v['beto'] })
    expect(r.statusCode).toBe(403)
  })

  it('direto no banco (sem a API), o gatilho confirma a autoconvocação de quem organiza', async () => {
    const eventoId = await novoEvento()
    const [linha] = await b.comoApi<{ estado: string }>(
      { contaId: olga.id, comunidadeId: com },
      `insert into uj.atribuicoes (comunidade_id, evento_id, vinculo_id, funcao)
       values ($1, $2, $3, 'Som') returning estado`,
      [com, eventoId, v['olga']],
    )
    expect(linha!.estado).toBe('confirmada')
    // Sem contexto de conta (semente, rotina), nada muda.
    const { rows } = await b.dono.query<{ estado: string }>(
      `insert into uj.atribuicoes (comunidade_id, evento_id, vinculo_id, funcao)
       values ($1, $2, $3, 'Luz') returning estado`,
      [com, eventoId, v['olga']],
    )
    expect(rows[0]!.estado).toBe('pendente')
  })
})
