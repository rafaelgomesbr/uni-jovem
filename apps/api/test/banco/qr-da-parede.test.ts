import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * QR da parede do ministério (D123, migração 0054). Elenco, na mesma igreja: Ada (admin), Lia
 * (membro, líder da Música), Caio (membro da Música), Beto (membro comum). Nina e Rui ainda não
 * são da igreja. Otto é admin de outra igreja.
 *
 * O QR nunca põe ninguém direto, nem o criado pela admin: quem é de fora faz o pedido de entrada
 * (com o ministério), quem é da igreja faz o pedido ao ministério e quem já está nele só fica
 * sabendo.
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let outra: string
const p: Record<string, Pessoa> = {}
const v: Record<string, string> = {}
let musica: string

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
const req = (metodo: Metodo, caminho: string, quem: Pessoa | null, corpo?: object, c = com) =>
  app.inject({
    method: metodo,
    url: caminho.startsWith('/api/') ? caminho : `/api/v1/c/${c}${caminho}`,
    ...(quem ? { headers: quem.auth } : {}),
    ...(corpo ? { payload: corpo } : {}),
  })

const ENTRADA = { consentimentoFe: true, faixaEtaria: '18_mais' }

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
    ['lia', 'Lia', 'membro'],
    ['caio', 'Caio', 'membro'],
    ['beto', 'Beto', 'membro'],
  ] as const) {
    p[chave] = await pessoaComSessao(b, app, config, nome)
    v[chave] = await vincular(b, p[chave].id, com, papel)
  }
  p.nina = await pessoaComSessao(b, app, config, 'Nina')
  p.rui = await pessoaComSessao(b, app, config, 'Rui')
  p.otto = await pessoaComSessao(b, app, config, 'Otto')
  await vincular(b, p.otto.id, outra, 'admin')
  const r = await req('POST', '/ministerios', p.ada!, { nome: 'Música' })
  expect(r.statusCode, r.body).toBe(200)
  musica = r.json().id
  expect((await req('PUT', `/ministerios/${musica}/lideres/${v.lia}`, p.ada!)).statusCode).toBe(200)
  expect(
    (await req('POST', `/ministerios/${musica}/membros`, p.lia!, { vinculoId: v.caio })).statusCode,
  ).toBe(200)
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

async function qrDaMusica(quem: Pessoa = p.lia!): Promise<string> {
  const r = await req('PUT', `/ministerios/${musica}/qr-da-parede`, quem)
  expect(r.statusCode, r.body).toBe(200)
  return r.json().codigo as string
}

describe('QR da parede (D123)', () => {
  it('quem convida cria, vê e troca o QR; membro comum e outra igreja não', async () => {
    expect((await req('GET', `/ministerios/${musica}/qr-da-parede`, p.lia!)).json()).toEqual({
      qr: null,
    })
    const r = await req('PUT', `/ministerios/${musica}/qr-da-parede`, p.lia!)
    expect(r.statusCode, r.body).toBe(200)
    const { codigo, link } = r.json() as { codigo: string; link: string }
    expect(codigo).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(link).toBe(new URL(`/entrar/m/${codigo}`, config.URL_PUBLICA).toString())
    // A admin vê o mesmo QR (é um por ministério, e reimprimir dá o mesmo cartaz).
    expect((await req('GET', `/ministerios/${musica}/qr-da-parede`, p.ada!)).json().qr.codigo).toBe(
      codigo,
    )
    expect((await req('GET', `/ministerios/${musica}/qr-da-parede`, p.beto!)).statusCode).toBe(403)
    expect((await req('PUT', `/ministerios/${musica}/qr-da-parede`, p.caio!)).statusCode).toBe(403)
    expect(
      (await req('GET', `/ministerios/${musica}/qr-da-parede`, p.otto!, undefined, outra))
        .statusCode,
    ).toBe(404)

    // Trocar: o cartaz antigo para de valer.
    const novo = await qrDaMusica(p.ada!)
    expect(novo).not.toBe(codigo)
    expect((await req('POST', '/api/auth/qr/previa', null, { codigo })).statusCode).toBe(404)
    expect((await req('POST', '/api/auth/qr/previa', null, { codigo: novo })).statusCode).toBe(200)
  })

  it('a prévia pública mostra só a igreja e o ministério; com a conta, a relação', async () => {
    const codigo = await qrDaMusica()
    const publica = (await req('POST', '/api/auth/qr/previa', null, { codigo })).json()
    expect(publica).toEqual({
      comunidade: { nome: 'Igreja Central', cor: expect.any(String), id: null },
      ministerio: { nome: 'Música', id: null },
      relacao: null,
    })
    const previa = async (quem: Pessoa) =>
      (await req('POST', '/api/v1/qr/previa', quem, { codigo })).json()
    expect((await previa(p.nina!)).relacao).toBe('fora')
    expect((await previa(p.nina!)).comunidade.id).toBeNull()
    expect((await previa(p.beto!)).relacao).toBe('membro')
    expect((await previa(p.beto!)).ministerio.id).toBe(musica)
    expect((await previa(p.caio!)).relacao).toBe('participa')
    expect((await previa(p.lia!)).relacao).toBe('participa')
    expect(
      (await req('POST', '/api/auth/qr/previa', null, { codigo: 'x'.repeat(22) })).statusCode,
    ).toBe(404)
    expect((await req('POST', '/api/auth/qr/previa', null, { codigo: 'curto' })).statusCode).toBe(
      400,
    )
  })

  it('quem é da igreja pede ao ministério; a líder vê, é avisada e aceita', async () => {
    const codigo = await qrDaMusica()
    const r = await req('POST', '/api/v1/qr/pedir', p.beto!, { codigo })
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toEqual({
      resultado: 'pedido_ao_ministerio',
      comunidade: { nome: 'Igreja Central', id: com },
      ministerio: { nome: 'Música', id: musica },
    })
    // Repetir não cria outro pedido nem avisa de novo.
    await req('POST', '/api/v1/qr/pedir', p.beto!, { codigo })
    const avisos = (
      await b.su.query<{ corpo: string }>(
        `select corpo from uj.notificacoes where conta_id = $1 and corpo like '%pediu para entrar no ministério%'`,
        [p.lia!.id],
      )
    ).rows
    expect(avisos).toEqual([{ corpo: 'Uma pessoa pediu para entrar no ministério Música.' }])
    expect((await req('POST', '/api/v1/qr/previa', p.beto!, { codigo })).json().relacao).toBe(
      'pediu',
    )

    // Beto vê só que o dele espera; a líder vê a fila.
    const doBeto = (await req('GET', `/ministerios/${musica}`, p.beto!)).json()
    expect(doBeto.pediParaEntrar).toBe(true)
    expect(doBeto.pedidosParaEntrar).toEqual([])
    const daLia = (await req('GET', `/ministerios/${musica}`, p.lia!)).json()
    expect(daLia.pedidosParaEntrar).toHaveLength(1)
    expect(daLia.pedidosParaEntrar[0]).toMatchObject({ vinculoId: v.beto, nome: 'Beto' })

    // Membro comum não decide; outra igreja não acha.
    const id = daLia.pedidosParaEntrar[0].id as string
    expect(
      (await req('POST', `/ministerios/${musica}/pedidos/${id}/aceitar`, p.caio!)).statusCode,
    ).toBe(403)
    expect(
      (await req('POST', `/ministerios/${musica}/pedidos/${id}/aceitar`, p.otto!, undefined, outra))
        .statusCode,
    ).toBe(404)
    const aceito = await req('POST', `/ministerios/${musica}/pedidos/${id}/aceitar`, p.lia!)
    expect(aceito.statusCode, aceito.body).toBe(200)
    const depois = (await req('GET', `/ministerios/${musica}`, p.lia!)).json()
    expect(depois.pedidosParaEntrar).toEqual([])
    expect(depois.membros.map((x: { nome: string }) => x.nome)).toContain('Beto')
    expect((await req('POST', '/api/v1/qr/pedir', p.beto!, { codigo })).json().resultado).toBe(
      'ja_participa',
    )
  })

  it('recusar tira da fila; pedir de novo volta para a fila', async () => {
    const codigo = await qrDaMusica()
    const ministerio = (await req('POST', '/ministerios', p.ada!, { nome: 'Recepção' })).json()
      .id as string
    const qr = (await req('PUT', `/ministerios/${ministerio}/qr-da-parede`, p.ada!)).json()
      .codigo as string
    expect(codigo).not.toBe(qr)
    await req('POST', '/api/v1/qr/pedir', p.caio!, { codigo: qr })
    // Sem líder, quem é avisada é a organização.
    const paraAda = await b.su.query(
      `select 1 from uj.notificacoes where conta_id = $1 and corpo = 'Uma pessoa pediu para entrar no ministério Recepção.'`,
      [p.ada!.id],
    )
    expect(paraAda.rowCount).toBe(1)
    const fila = (await req('GET', `/ministerios/${ministerio}`, p.ada!)).json().pedidosParaEntrar
    expect(fila).toHaveLength(1)
    // A líder da Música não decide pedido da Recepção.
    expect(
      (await req('DELETE', `/ministerios/${ministerio}/pedidos/${fila[0].id}`, p.lia!)).statusCode,
    ).toBe(403)
    expect(
      (await req('DELETE', `/ministerios/${ministerio}/pedidos/${fila[0].id}`, p.ada!)).statusCode,
    ).toBe(200)
    expect(
      (await req('GET', `/ministerios/${ministerio}`, p.ada!)).json().pedidosParaEntrar,
    ).toEqual([])
    await req('POST', '/api/v1/qr/pedir', p.caio!, { codigo: qr })
    expect(
      (await req('GET', `/ministerios/${ministerio}`, p.ada!)).json().pedidosParaEntrar,
    ).toHaveLength(1)
  })

  it('quem é de fora faz o pedido de entrada com o ministério, mesmo com o QR da admin', async () => {
    const codigo = await qrDaMusica(p.ada!)
    // Sem o consentimento sobre a fé, nada acontece.
    expect(
      (await req('POST', '/api/v1/qr/pedir', p.nina!, { codigo, faixaEtaria: '18_mais' }))
        .statusCode,
    ).toBe(422)
    const r = await req('POST', '/api/v1/qr/pedir', p.nina!, { codigo, ...ENTRADA })
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toEqual({
      resultado: 'pedido_de_entrada',
      comunidade: { nome: 'Igreja Central', id: null },
      ministerio: { nome: 'Música', id: null },
    })
    const pedidos = (
      await b.su.query<{ origem: string; ministerio_id: string; funcao_no_ministerio: string }>(
        `select origem, ministerio_id, funcao_no_ministerio from uj.pedidos_de_entrada
          where conta_id = $1 and estado = 'pendente'`,
        [p.nina!.id],
      )
    ).rows
    expect(pedidos).toEqual([
      { origem: 'qr', ministerio_id: musica, funcao_no_ministerio: 'membro' },
    ])
    // Ninguém entrou direto.
    const vinculos = await b.su.query('select 1 from uj.vinculos where conta_id = $1', [p.nina!.id])
    expect(vinculos.rowCount).toBe(0)
    expect((await req('POST', '/api/v1/qr/previa', p.nina!, { codigo })).json().relacao).toBe(
      'pedido_de_entrada',
    )

    // A organização aceita: Nina entra na igreja e já no ministério.
    const lista = (await req('GET', '/pedidos', p.ada!)).json()
    const daNina = (lista.pedidos as { id: string; nome: string }[]).find((x) => x.nome === 'Nina')!
    const aceito = await req('POST', `/pedidos/${daNina.id}/aceitar`, p.ada!)
    expect(aceito.statusCode, aceito.body).toBe(200)
    const ministerio = (await req('GET', `/ministerios/${musica}`, p.ada!)).json()
    expect(ministerio.membros.map((x: { nome: string }) => x.nome)).toContain('Nina')
  })

  it('a página do QR e o cartaz para imprimir; código trocado dá não encontrado', async () => {
    const codigo = await qrDaMusica()
    const pagina = await app.inject({ method: 'GET', url: `/entrar/m/${codigo}` })
    expect(pagina.statusCode).toBe(200)
    expect(pagina.headers['x-robots-tag']).toBe('noindex, nofollow')
    expect(pagina.body).toContain(`/app/entrar/m/${codigo}`)
    expect(pagina.body).toContain(`://entrar/m/${codigo}`)
    // A página do link não consulta o banco: não mostra a igreja.
    expect(pagina.body).not.toContain('Igreja Central')
    expect((await app.inject({ method: 'GET', url: '/entrar/m/curto' })).statusCode).toBe(404)

    const cartaz = await app.inject({ method: 'GET', url: `/entrar/m/${codigo}/cartaz` })
    expect(cartaz.statusCode).toBe(200)
    expect(cartaz.body).toContain('Igreja Central')
    expect(cartaz.body).toContain('Ministério Música')
    expect(cartaz.body).toContain('<svg')
    expect(cartaz.body).toContain('Imprimir o cartaz')
    expect(cartaz.body).toContain('<script src="/publico/imprimir.js" defer>')
    expect(cartaz.body.replace(/<script src="[^"]*" defer><\/script>/g, '')).not.toContain(
      '<script',
    )
    const js = await app.inject({ method: 'GET', url: '/publico/imprimir.js' })
    expect(js.statusCode).toBe(200)
    expect(js.headers['content-type']).toContain('javascript')

    await qrDaMusica()
    const velho = await app.inject({ method: 'GET', url: `/entrar/m/${codigo}/cartaz` })
    expect(velho.statusCode).toBe(404)
    expect(velho.body).not.toContain('Música')
  })

  it('desligar o QR: o cartaz para de valer; ministério arquivado também', async () => {
    const codigo = await qrDaMusica()
    expect((await req('DELETE', `/ministerios/${musica}/qr-da-parede`, p.lia!)).statusCode).toBe(
      200,
    )
    expect((await req('POST', '/api/v1/qr/pedir', p.rui!, { codigo, ...ENTRADA })).statusCode).toBe(
      404,
    )
    expect((await req('DELETE', `/ministerios/${musica}/qr-da-parede`, p.lia!)).statusCode).toBe(
      404,
    )

    const outro = (await req('POST', '/ministerios', p.ada!, { nome: 'Cozinha' })).json()
    const qr = (await req('PUT', `/ministerios/${outro.id}/qr-da-parede`, p.ada!)).json().codigo
    const arquivar = await req('PATCH', `/ministerios/${outro.id}`, p.ada!, {
      versao: outro.versao,
      arquivado: true,
    })
    expect(arquivar.statusCode, arquivar.body).toBe(200)
    expect((await req('POST', '/api/auth/qr/previa', null, { codigo: qr })).statusCode).toBe(404)
  })

  it('sair da igreja apaga o pedido que esperava', async () => {
    const codigo = await qrDaMusica()
    const ze = await pessoaComSessao(b, app, config, 'Ze')
    const vz = await vincular(b, ze.id, com, 'membro')
    await req('POST', '/api/v1/qr/pedir', ze, { codigo })
    await b.su.query(`update uj.vinculos set estado = 'removido' where id = $1`, [vz])
    const sobrou = await b.su.query(
      'select 1 from uj.pedidos_de_ministerio where vinculo_id = $1',
      [vz],
    )
    expect(sobrou.rowCount).toBe(0)
  })
})
