import type pg from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Acompanhamento de quem quer ajudar (D86, migração 0033): a liderança recebe aviso quando alguém
 * ACRESCENTA área (uma por pessoa por hora, texto genérico no aparelho, o nome e as áreas só no
 * sino), marca "Vou falar com a pessoa" (a pessoa é avisada) e "Já conversamos", e tira da lista
 * quem já foi atendido sem apagar o que a pessoa marcou. Membro não acompanha ninguém, nem pela
 * API nem direto no banco; e nada disso alcança outra comunidade.
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let outra: string
let ada: Pessoa
let olga: Pessoa
let ana: Pessoa
let beto: Pessoa
let orgOutra: Pessoa
const v: Record<string, string> = {}

type Metodo = 'GET' | 'PUT' | 'POST'
const req = (metodo: Metodo, caminho: string, p: Pessoa, corpo?: object, c = com) =>
  app.inject({
    method: metodo,
    url: caminho.startsWith('/api/') ? caminho : `/api/v1/c/${c}${caminho}`,
    headers: p.auth,
    ...(corpo ? { payload: corpo } : {}),
  })

const acompanhar = (p: Pessoa, vinculoId: string, estado: string, c = com) =>
  req('PUT', `/interesses/${vinculoId}/acompanhamento`, p, { estado }, c)

async function notificacoesDe(p: Pessoa) {
  return (
    await b.su.query<{ titulo: string; corpo: string; recurso_tipo: string; tipo: string }>(
      `select titulo, corpo, recurso_tipo, tipo from uj.notificacoes
        where conta_id = $1 and tipo = 'interesses' order by criado_em`,
      [p.id],
    )
  ).rows
}

interface PessoaDaLista {
  vinculoId: string
  nome: string
  papel: string
  desde: string
  whatsapp: string | null
  areas: string[]
  areasNovas: string[]
  acompanhamento: { estado: string; porNome: string | null; porMim: boolean; em: string | null }
}

async function lista(p: Pessoa) {
  const r = await req('GET', '/interesses', p)
  expect(r.statusCode).toBe(200)
  return r.json() as { pessoas: PessoaDaLista[]; foraDaLista: number }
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
  outra = await criarComunidade(b, 'Outra Igreja')
  ada = await pessoaComSessao(b, app, config, 'Ada')
  olga = await pessoaComSessao(b, app, config, 'Olga')
  ana = await pessoaComSessao(b, app, config, 'Ana')
  beto = await pessoaComSessao(b, app, config, 'Beto')
  orgOutra = await pessoaComSessao(b, app, config, 'Otto')
  v['ada'] = await vincular(b, ada.id, com, 'admin')
  v['olga'] = await vincular(b, olga.id, com, 'organizador')
  v['ana'] = await vincular(b, ana.id, com, 'membro')
  v['beto'] = await vincular(b, beto.id, com, 'membro')
  v['otto'] = await vincular(b, orgOutra.id, outra, 'organizador')
  await b.su.query(`update uj.contas set whatsapp = '+5511912345678' where id = $1`, [ana.id])
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('aviso à liderança quando alguém quer ajudar', () => {
  it('Ana marca áreas: organizadora e admin recebem, texto genérico; Ana e o membro Beto não', async () => {
    expect(
      (await req('PUT', '/interesses/meus', ana, { areas: ['cozinha', 'musica_tocar'] }))
        .statusCode,
    ).toBe(200)
    for (const lider of [olga, ada]) {
      const n = await notificacoesDe(lider)
      expect(n).toEqual([
        {
          titulo: 'Quem quer ajudar',
          corpo: 'Uma pessoa marcou áreas em que quer ajudar. Toque para ver.',
          recurso_tipo: 'interesse',
          tipo: 'interesses',
        },
      ])
      // Tela bloqueada sem nome nem área (NOT-02).
      expect(JSON.stringify(n)).not.toMatch(/Ana|Cozinha|Música/)
    }
    expect(await notificacoesDe(ana)).toEqual([])
    expect(await notificacoesDe(beto)).toEqual([])
    expect(await notificacoesDe(orgOutra)).toEqual([])
  })

  it('no sino, a liderança vê quem e em quê, e o toque abre "Quem quer ajudar"', async () => {
    const r = await req('GET', '/api/v1/eu/notificacoes/caixa', olga)
    expect(r.statusCode).toBe(200)
    const item = (r.json().notificacoes as { tipo: string; assunto: string; destino: unknown }[])[0]
    expect(item).toMatchObject({
      tipo: 'interesses',
      assunto: 'Ana quer ajudar em Música: tocar e Cozinha',
      destino: { tela: 'quem_quer_ajudar', comunidadeId: com },
    })
  })

  it('acrescentar de novo na mesma hora não repete o aviso, e o sino junta as áreas novas', async () => {
    await req('PUT', '/interesses/meus', ana, { areas: ['cozinha', 'musica_tocar', 'recepcao'] })
    expect(await notificacoesDe(olga)).toHaveLength(1)
    const r = await req('GET', '/api/v1/eu/notificacoes/caixa', olga)
    expect(r.json().notificacoes[0].assunto).toBe(
      'Ana quer ajudar em Música: tocar, Recepção e Cozinha',
    )
  })

  it('no idioma do app (Accept-Language): frase e áreas em inglês e espanhol (01/12/2026)', async () => {
    const assunto = async (idioma: string) => {
      const r = await app.inject({
        method: 'GET',
        url: '/api/v1/eu/notificacoes/caixa',
        headers: { ...olga.auth, 'accept-language': idioma },
      })
      expect(r.statusCode).toBe(200)
      return r.json().notificacoes[0].assunto as string
    }
    expect(await assunto('en-US')).toBe(
      'Ana wants to help with Music: playing, Welcome team and Kitchen',
    )
    expect(await assunto('es-419')).toBe('Ana quiere ayudar en Música: tocar, Recepción y Cocina')
    expect(await assunto('pt-BR')).toBe('Ana quer ajudar em Música: tocar, Recepção e Cozinha')
  })

  it('só tirar área ou mudar o recado não avisa ninguém', async () => {
    const antes = (await b.su.query('select count(*)::int as n from uj.notificacoes')).rows[0].n
    await req('PUT', '/interesses/meus', ana, {
      areas: ['cozinha', 'musica_tocar'],
      observacao: 'Toco violão',
    })
    const depois = (await b.su.query('select count(*)::int as n from uj.notificacoes')).rows[0].n
    expect(depois).toBe(antes)
  })

  it('quem desligou "Quem quer ajudar" nas preferências não recebe', async () => {
    const r = await req('PUT', '/notificacoes/preferencias', olga, {
      tipos: { interesses: false },
    })
    expect(r.statusCode).toBe(200)
    expect(
      (r.json().tipos as { tipo: string; ativo: boolean }[]).find((t) => t.tipo === 'interesses'),
    ).toEqual({ tipo: 'interesses', ativo: false })
    await req('PUT', '/interesses/meus', beto, { areas: ['saude'] })
    const deBeto = async (p: Pessoa) =>
      (
        await b.su.query(
          `select 1 from uj.notificacoes n join uj.interesses i on i.id = n.recurso_id
            where n.conta_id = $1 and i.vinculo_id = $2`,
          [p.id, v['beto']],
        )
      ).rowCount
    expect(await deBeto(olga)).toBe(0)
    expect(await deBeto(ada)).toBe(1)
    await req('PUT', '/notificacoes/preferencias', olga, { tipos: { interesses: true } })
  })
})

describe('acompanhamento', () => {
  it('a lista traz quem é a pessoa, o WhatsApp (só para quem vê contato) e "Novo"', async () => {
    const { pessoas, foraDaLista } = await lista(olga)
    expect(foraDaLista).toBe(0)
    const daAna = pessoas.find((p) => p.nome === 'Ana')!
    expect(daAna).toMatchObject({
      vinculoId: v['ana'],
      papel: 'membro',
      whatsapp: '+5511912345678',
      areas: ['musica_tocar', 'cozinha'],
      areasNovas: ['musica_tocar', 'cozinha'],
      acompanhamento: { estado: 'novo', porNome: null, porMim: false, em: null },
    })
    expect(daAna.desde).toBeTruthy()
  })

  it('membro não acompanha ninguém nem limpa a lista (403)', async () => {
    expect((await acompanhar(beto, v['ana']!, 'vou_falar')).statusCode).toBe(403)
    expect(
      (await req('POST', '/interesses/limpar', beto, { vinculoIds: [v['ana']] })).statusCode,
    ).toBe(403)
  })

  it('estado fora da lista é recusado (400)', async () => {
    expect((await acompanhar(olga, v['ana']!, 'esquecido')).statusCode).toBe(400)
  })

  it('"Vou falar com a pessoa": guarda quem assumiu e avisa a pessoa', async () => {
    const r = await acompanhar(olga, v['ana']!, 'vou_falar')
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual({ vinculoId: v['ana'], estado: 'vou_falar' })

    const daOlga = (await lista(olga)).pessoas.find((p) => p.nome === 'Ana')!
    expect(daOlga.acompanhamento).toMatchObject({
      estado: 'vou_falar',
      porNome: 'Olga',
      porMim: true,
    })
    expect(daOlga.areasNovas).toEqual([])
    const daAda = (await lista(ada)).pessoas.find((p) => p.nome === 'Ana')!
    expect(daAda.acompanhamento).toMatchObject({
      estado: 'vou_falar',
      porNome: 'Olga',
      porMim: false,
    })

    expect(await notificacoesDe(ana)).toEqual([
      {
        titulo: 'Sobre o seu interesse',
        corpo: 'A liderança viu seu interesse em ajudar e vai falar com você.',
        recurso_tipo: 'interesse',
        tipo: 'interesses',
      },
    ])
    const caixa = await req('GET', '/api/v1/eu/notificacoes/caixa', ana)
    expect(caixa.json().notificacoes[0]).toMatchObject({
      assunto: 'Olga viu seu interesse em Música: tocar e Cozinha e vai falar com você',
      destino: { tela: 'tenho_interesse', comunidadeId: com },
    })
    for (const [idioma, esperado] of [
      ['en', 'Olga saw your interest in Music: playing and Kitchen and will talk to you'],
      ['es', 'Olga vio tu interés en Música: tocar y Cocina y va a hablar contigo'],
    ] as const) {
      const r = await app.inject({
        method: 'GET',
        url: '/api/v1/eu/notificacoes/caixa',
        headers: { ...ana.auth, 'accept-language': idioma },
      })
      expect(r.json().notificacoes[0]).toMatchObject({
        titulo: idioma === 'en' ? 'About your offer to help' : expect.any(String),
        assunto: esperado,
      })
    }
    const meus = (await req('GET', '/interesses/meus', ana)).json()
    expect(meus.acompanhamento).toEqual({ estado: 'vou_falar', quemVaiFalar: 'Olga' })
  })

  it('a pessoa que desligou "Quem quer ajudar" não recebe o aviso', async () => {
    await req('PUT', '/notificacoes/preferencias', beto, { tipos: { interesses: false } })
    expect((await acompanhar(olga, v['beto']!, 'vou_falar')).statusCode).toBe(200)
    expect(await notificacoesDe(beto)).toEqual([])
  })

  it('"Limpar a lista" tira só quem já conversou; a pessoa continua com o que marcou', async () => {
    expect((await acompanhar(olga, v['ana']!, 'conversamos')).statusCode).toBe(200)
    const r = await req('POST', '/interesses/limpar', olga, { vinculoIds: [v['ana'], v['beto']] })
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual({ tiradas: [v['ana']] })
    const depois = await lista(olga)
    expect(depois.pessoas.map((p) => p.nome)).toEqual(['Beto'])
    expect(depois.foraDaLista).toBe(1)
    expect((await req('GET', '/interesses/meus', ana)).json().areas).toEqual([
      'musica_tocar',
      'cozinha',
    ])
  })

  it('quem foi tirado volta como "Novo" ao acrescentar área, com só a área nova em destaque', async () => {
    await req('PUT', '/interesses/meus', ana, { areas: ['cozinha', 'musica_tocar', 'saude'] })
    const daAna = (await lista(olga)).pessoas.find((p) => p.nome === 'Ana')!
    expect(daAna.acompanhamento.estado).toBe('novo')
    expect(daAna.areasNovas).toEqual(['saude'])
    expect((await lista(olga)).foraDaLista).toBe(0)
  })

  it('pessoa sem interesse, inexistente ou de outra comunidade: 404', async () => {
    expect((await acompanhar(olga, v['ada']!, 'vou_falar')).statusCode).toBe(404)
    expect((await acompanhar(olga, v['otto']!, 'vou_falar')).statusCode).toBe(404)
    expect(
      (await req('POST', '/interesses/limpar', olga, { vinculoIds: [v['otto']] })).statusCode,
    ).toBe(404)
    // E a organizadora da outra comunidade não alcança Ana trocando o id.
    expect((await acompanhar(orgOutra, v['ana']!, 'conversamos', outra)).statusCode).toBe(404)
    expect((await lista(olga)).pessoas.find((p) => p.nome === 'Ana')!.acompanhamento.estado).toBe(
      'novo',
    )
  })
})

describe('RLS sem a API', () => {
  const comoApi = async <T>(
    contaId: string,
    trabalho: (c: pg.PoolClient) => Promise<T>,
  ): Promise<T> => {
    const c = await b.api.connect()
    try {
      await c.query('begin')
      await c.query(`select set_config('app.conta_id', $1, true)`, [contaId])
      await c.query(`select set_config('app.comunidade_id', $1, true)`, [com])
      return await trabalho(c)
    } finally {
      await c.query('rollback')
      c.release()
    }
  }

  it('o membro não muda o acompanhamento da própria linha nem chama a função da liderança', async () => {
    await comoApi(ana.id, async (c) => {
      await c.query('savepoint s')
      await expect(
        c.query(`update uj.interesses set acompanhamento = 'conversamos'`),
      ).rejects.toThrow(/permission denied/)
      await c.query('rollback to savepoint s')
      await expect(
        c.query('select uj.acompanhar_interesse($1, $2)', [v['ana'], 'conversamos']),
      ).rejects.toThrow(/sem permissao/)
      await c.query('rollback to savepoint s')
      await expect(
        c.query('select uj.limpar_interesses_atendidos($1::uuid[])', [[v['ana']]]),
      ).rejects.toThrow(/sem permissao/)
    })
  })

  it('a liderança não troca as áreas de outra pessoa direto no banco', async () => {
    const n = await comoApi(olga.id, async (c) => {
      const r = await c.query(
        `update uj.interesses set areas = '{decoracao}' where vinculo_id = $1`,
        [v['ana']],
      )
      return r.rowCount
    })
    expect(n).toBe(0)
  })

  it('a função de acompanhar não alcança outra comunidade', async () => {
    const c = await b.api.connect()
    try {
      await c.query('begin')
      await c.query(`select set_config('app.conta_id', $1, true)`, [orgOutra.id])
      await c.query(`select set_config('app.comunidade_id', $1, true)`, [outra])
      const r = await c.query<{ ok: boolean }>('select uj.acompanhar_interesse($1, $2) as ok', [
        v['ana'],
        'conversamos',
      ])
      expect(r.rows[0]!.ok).toBe(false)
      const l = await c.query('select uj.limpar_interesses_atendidos($1::uuid[])', [[v['ana']]])
      expect(l.rowCount).toBe(0)
    } finally {
      await c.query('rollback')
      c.release()
    }
  })
})
