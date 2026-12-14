import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { RelogioDaVez } from '../../src/notificacoes/relogioDaVez.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let org1: Pessoa
let org2: Pessoa
let membro: Pessoa
let vinculoDoMembro: string

type Metodo = 'GET' | 'POST' | 'PATCH'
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
  com = await criarComunidade(b, 'Jovens Central')
  org1 = await pessoaComSessao(b, app, config, 'Org Um')
  org2 = await pessoaComSessao(b, app, config, 'Org Dois')
  membro = await pessoaComSessao(b, app, config, 'Membro')
  await vincular(b, org1.id, com, 'organizador')
  await vincular(b, org2.id, com, 'organizador')
  vinculoDoMembro = await vincular(b, membro.id, com, 'membro')
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

async function eventoPublicado(
  inicio = new Date(Date.now() - 10 * 60_000).toISOString(),
): Promise<string> {
  const id = (
    await req('POST', '/eventos', org1, {
      titulo: 'Sábado',
      categoria: 'Programação de sábado',
      inicio,
      modelo: 'sabado_padrao',
    })
  ).json().id
  await req('POST', `/eventos/${id}/status`, org1, { status: 'publicado' })
  return id
}

const cmd = (id: string, p: Pessoa, corpo: object) =>
  req('POST', `/eventos/${id}/ao-vivo`, p, corpo)

describe('ao vivo', () => {
  it('conduzir: iniciar e avançar; atraso calculado contra o previsto', async () => {
    const id = await eventoPublicado()
    let r = await cmd(id, org1, { comando: 'iniciar', versao: 0 })
    expect(r.statusCode).toBe(200)
    expect(r.json()).toMatchObject({ situacao: 'em_andamento', versao: 1, souCondutor: true })
    expect(r.json().etapas[0].situacao).toBe('atual')
    // Começou cerca de 10 minutos depois do previsto.
    expect(r.json().atrasoMin).toBeGreaterThanOrEqual(9)
    expect(r.json().atrasoMin).toBeLessThanOrEqual(11)
    r = await cmd(id, org1, { comando: 'avancar', versao: 1 })
    expect(r.json()).toMatchObject({ versao: 2 })
    expect(
      r
        .json()
        .etapas.map((e: { situacao: string }) => e.situacao)
        .slice(0, 3),
    ).toEqual(['concluida', 'atual', 'proxima'])
    expect(r.json().etapas[1].inicioReal).not.toBeNull()
  })

  it('encerrar no meio: o que aconteceu fica concluído, o resto fica "pulada" (não "7 de 7")', async () => {
    const id = await eventoPublicado()
    await cmd(id, org1, { comando: 'iniciar', versao: 0 })
    await cmd(id, org1, { comando: 'avancar', versao: 1 })
    const r = await cmd(id, org1, { comando: 'encerrar', versao: 2 })
    expect(r.statusCode).toBe(200)
    const situacoes = r.json().etapas.map((e: { situacao: string }) => e.situacao) as string[]
    expect(situacoes.slice(0, 2)).toEqual(['concluida', 'concluida'])
    expect(situacoes.length).toBeGreaterThan(2)
    expect(situacoes.slice(2).every((x) => x === 'pulada')).toBe(true)
  })

  it('outro organizador não comanda; só assume confirmando, e fica registrado', async () => {
    const id = await eventoPublicado()
    await cmd(id, org1, { comando: 'iniciar', versao: 0 })
    const tentativa = await cmd(id, org2, { comando: 'avancar', versao: 1 })
    expect(tentativa.statusCode).toBe(409)
    expect(tentativa.json()).toMatchObject({
      erro: 'conduzido_por_outra_pessoa',
      atual: { condutor: { nome: 'Org Um' } },
    })
    expect((await cmd(id, org2, { comando: 'assumir', versao: 1 })).statusCode).toBe(409)
    const assumiu = await cmd(id, org2, { comando: 'assumir', versao: 1, forcar: true })
    expect(assumiu.json()).toMatchObject({ souCondutor: true, condutor: { nome: 'Org Dois' } })
    const aud = await b.su.query(
      "select count(*)::int as n from uj.auditoria where acao = 'ao_vivo.conducao_assumida'",
    )
    expect(aud.rows[0].n).toBeGreaterThan(0)
  })

  it('versão antiga recebe 409 com o estado atual, e o estado não se corrompe', async () => {
    const id = await eventoPublicado()
    await cmd(id, org1, { comando: 'iniciar', versao: 0 })
    const antiga = await cmd(id, org1, { comando: 'avancar', versao: 0 })
    expect(antiga.statusCode).toBe(409)
    expect(antiga.json().atual.versao).toBe(1)
  })

  it('dois comandos simultâneos com a mesma versão: só um vale', async () => {
    const id = await eventoPublicado()
    await cmd(id, org1, { comando: 'iniciar', versao: 0 })
    const [a, c] = await Promise.all([
      cmd(id, org1, { comando: 'avancar', versao: 1 }),
      cmd(id, org1, { comando: 'avancar', versao: 1 }),
    ])
    expect([a.statusCode, c.statusCode].sort()).toEqual([200, 409])
    const estado = (await req('GET', `/eventos/${id}/ao-vivo`, org1)).json()
    expect(estado.versao).toBe(2)
    expect(estado.etapas[1].situacao).toBe('atual')
  })

  it('membro acompanha, mas não conduz; rascunho não vai ao vivo', async () => {
    const id = await eventoPublicado()
    expect((await req('GET', `/eventos/${id}/ao-vivo`, membro)).statusCode).toBe(200)
    expect((await cmd(id, membro, { comando: 'iniciar', versao: 0 })).statusCode).toBe(403)
    const rascunho = (
      await req('POST', '/eventos', org1, {
        titulo: 'Rascunho',
        categoria: 'Outra',
        inicio: new Date().toISOString(),
        duracaoMin: 30,
      })
    ).json().id
    expect((await cmd(rascunho, org1, { comando: 'iniciar', versao: 0 })).json().erro).toBe(
      'evento_nao_publicado',
    )
  })

  it('long polling: quem espera recebe a mudança assim que ela acontece', async () => {
    const id = await eventoPublicado()
    await cmd(id, org1, { comando: 'iniciar', versao: 0 })
    const inicio = Date.now()
    const espera = req('GET', `/eventos/${id}/ao-vivo?depoisDaVersao=1`, membro)
    setTimeout(() => void cmd(id, org1, { comando: 'avancar', versao: 1 }), 300)
    const r = await espera
    expect(r.json().versao).toBe(2)
    expect(Date.now() - inicio).toBeLessThan(5_000)
  })

  describe('a vez de quem conduz (D131)', () => {
    /** Publica, escala o membro na 2ª etapa e começa; devolve as etapas. */
    async function comAVezDoMembro(): Promise<{ id: string; etapas: string[] }> {
      const id = await eventoPublicado()
      const etapas = (await req('GET', `/eventos/${id}`, org1))
        .json()
        .etapas.map((e: { id: string }) => e.id) as string[]
      const r = await req('POST', `/eventos/${id}/atribuicoes`, org1, {
        vinculoId: vinculoDoMembro,
        etapaId: etapas[1],
      })
      expect(r.statusCode).toBe(200)
      await cmd(id, org1, { comando: 'iniciar', versao: 0 })
      return { id, etapas }
    }

    it('o retrato diz quem conduz cada etapa, qual é a minha e o aviso escolhido', async () => {
      const { id } = await comAVezDoMembro()
      const r = (await req('GET', `/eventos/${id}/ao-vivo`, membro)).json()
      expect(r.avisoDaVezMin).toBe(2)
      expect(r.etapas[1]).toMatchObject({ pessoas: ['Membro'], minha: true })
      expect(r.etapas[0]).toMatchObject({ pessoas: [], minha: false })
    })

    it('o aviso da vez sai uma vez, alguns minutos antes, só para quem conduz a seguinte', async () => {
      const { id, etapas } = await comAVezDoMembro()
      const contar = async () =>
        (
          await b.su.query<{ n: number }>(
            `select count(*)::int as n from uj.notificacoes
              where recurso_id = $1 and titulo = 'Sua vez está chegando'`,
            [etapas[1]],
          )
        ).rows[0]!.n
      // Ainda longe do fim da primeira etapa: nada.
      await b.auth.query('select uj.avisar_a_vez()')
      expect(await contar()).toBe(0)
      // A primeira etapa "começou" há tempo: falta menos de 2 min para a vez do membro.
      await b.su.query(
        `update uj.andamentos a set etapa_iniciada_em = now()
            - make_interval(mins => (select duracao_min from uj.etapas where id = a.etapa_atual_id) - 1)
          where evento_id = $1`,
        [id],
      )
      // O relógio da API (papel uj_auth) põe o aviso na fila e acorda o trabalhador do push.
      let acordou = 0
      expect(await new RelogioDaVez(b.auth, () => acordou++).umaVez()).toBe(1)
      expect(acordou).toBe(1)
      expect(await contar()).toBe(1)
      const corpo = (
        await b.su.query<{ corpo: string; conta_id: string }>(
          'select corpo, conta_id from uj.notificacoes where recurso_id = $1',
          [etapas[1]],
        )
      ).rows[0]!
      expect(corpo.conta_id).toBe(membro.id)
      expect(corpo.corpo).toBe(
        'Em 2 min começa a sua parte no encontro. Abra o app para ver o cronômetro.',
      )
      // Uma vez só.
      await b.auth.query('select uj.avisar_a_vez()')
      expect(await contar()).toBe(1)
    })

    it('o roteiro escolhe 1, 2 ou 5 minutos; outro número é recusado', async () => {
      const id = await eventoPublicado()
      const versao = (await req('GET', `/eventos/${id}`, org1)).json().versao
      const ok = await req('PATCH', `/eventos/${id}`, org1, { versao, avisoDaVezMin: 5 })
      expect(ok.statusCode).toBe(200)
      expect((await req('GET', `/eventos/${id}`, org1)).json().avisoDaVezMin).toBe(5)
      const ruim = await req('PATCH', `/eventos/${id}`, org1, {
        versao: versao + 1,
        avisoDaVezMin: 3,
      })
      expect(ruim.statusCode).toBe(400)
    })

    it('"Comecei agora": quem conduz a seguinte passa a vez, sem tirar a condução de ninguém', async () => {
      const { id, etapas } = await comAVezDoMembro()
      const r = await cmd(id, membro, { comando: 'passar_a_vez', versao: 1, etapaId: etapas[0] })
      expect(r.statusCode).toBe(200)
      expect(r.json()).toMatchObject({
        etapaAtualId: etapas[1],
        versao: 2,
        condutor: { nome: 'Org Um' },
      })
      // O segundo toque (ou o de outra pessoa) com a etapa velha não pula mais uma.
      const de_novo = await cmd(id, membro, {
        comando: 'passar_a_vez',
        versao: 2,
        etapaId: etapas[0],
      })
      expect(de_novo.statusCode).toBe(409)
      expect(de_novo.json().atual.etapaAtualId).toBe(etapas[1])
    })

    it('"Terminei": quem conduz a de agora passa para a seguinte', async () => {
      const { id, etapas } = await comAVezDoMembro()
      await cmd(id, org1, { comando: 'avancar', versao: 1 })
      const r = await cmd(id, membro, { comando: 'passar_a_vez', versao: 2, etapaId: etapas[1] })
      expect(r.statusCode).toBe(200)
      expect(r.json().etapaAtualId).toBe(etapas[2])
    })

    it('quem não está escalado nem na de agora nem na seguinte não passa a vez', async () => {
      const { id, etapas } = await comAVezDoMembro()
      await cmd(id, org1, { comando: 'avancar', versao: 1 })
      await cmd(id, org1, { comando: 'avancar', versao: 2 })
      // Agora é a 3ª; o membro está na 2ª.
      const r = await cmd(id, membro, { comando: 'passar_a_vez', versao: 3, etapaId: etapas[2] })
      expect(r.statusCode).toBe(403)
    })
  })
})
