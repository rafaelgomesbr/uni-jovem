import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { executarCicloDeCobranca } from '../../src/cobranca/ciclo.ts'
import { carregarConfig } from '../../src/config.ts'
import type { Correio, Mensagem } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Cobrança ligada igreja por igreja (D120): o interruptor geral é só a trava; o Criador escolhe em
 * quais igrejas a cobrança vale, e o teste só conta com as duas chaves ligadas. Tirar da cobrança
 * só vale no teste; depois, o caminho é a isenção.
 */

const config = carregarConfig(
  envDeTeste({ GATEWAY_AVISO_SEGREDO: 'segredo-do-aviso-de-teste-com-mais-de-32-caracteres' }),
)
const DIA = 24 * 60 * 60_000

let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
const enviados: Mensagem[] = []
const correio: Correio = {
  modo: 'arquivo',
  async enviar(m) {
    enviados.push(m)
  },
}

let criador: Pessoa
let admin: Pessoa
let ligada: string
let fora: string

const cobranca = (com: string, quem: Pessoa, corpo: object) =>
  app.inject({
    method: 'POST',
    url: `/api/v1/plataforma/assinaturas/${com}/cobranca`,
    headers: quem.auth,
    payload: corpo,
  })

async function assinatura(com: string) {
  return (
    await b.su.query<{
      situacao: string
      cobranca_ligada_em: Date | null
      cobranca_ligada_por: string | null
      teste_desde: Date | null
      teste_ate: Date | null
    }>(
      `select situacao, cobranca_ligada_em, cobranca_ligada_por, teste_desde, teste_ate
         from uj.assinaturas where comunidade_id = $1`,
      [com],
    )
  ).rows[0]!
}

const cobrancasDe = async (com: string) =>
  (
    await b.su.query<{ situacao: string; motivo_do_cancelamento: string | null }>(
      `select situacao, motivo_do_cancelamento from uj.cobrancas where comunidade_id = $1
        order by criada_em`,
      [com],
    )
  ).rows

const auditoria = async (acao: string, com: string) =>
  (
    await b.su.query<{ conta_id: string }>(
      'select conta_id from uj.auditoria where acao = $1 and recurso_id = $2',
      [acao, com],
    )
  ).rows

beforeAll(async () => {
  b = await novoBanco()
  app = criarServidor(config, { api: b.api, auth: b.auth, correio, fatorDeLimitePorIp: 100 })
  await app.ready()
  criador = await pessoaComSessao(b, app, config, 'Criador Por Igreja', { criador: true })
  ligada = await criarComunidade(b, 'Igreja Ligada')
  admin = await pessoaComSessao(b, app, config, 'Admin Ligada')
  await vincular(b, admin.id, ligada, 'admin')
  fora = await criarComunidade(b, 'Igreja Fora')
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('cobrança por igreja (D120)', () => {
  it('só o Criador liga; comunidade desconhecida é 404 e corpo inválido é 400', async () => {
    expect((await cobranca(ligada, admin, { ligada: true })).statusCode).toBe(403)
    const desconhecida = await cobranca('00000000-0000-4000-8000-000000000000', criador, {
      ligada: true,
    })
    expect(desconhecida.statusCode).toBe(404)
    expect((await cobranca(ligada, criador, { ligada: 'sim' })).statusCode).toBe(400)
    expect((await cobranca(ligada, criador, {})).statusCode).toBe(400)
    expect((await assinatura(ligada)).cobranca_ligada_em).toBeNull()
  })

  it('com o geral desligado, ligar grava quando e quem, sem começar o teste; repetir não audita de novo', async () => {
    const r = await cobranca(ligada, criador, { ligada: true })
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual({ ok: true, ligada: true, testeAte: null })
    expect(await assinatura(ligada)).toMatchObject({
      situacao: 'teste',
      cobranca_ligada_em: expect.any(Date),
      cobranca_ligada_por: criador.id,
      teste_ate: null,
    })
    expect((await cobranca(ligada, criador, { ligada: true })).statusCode).toBe(200)
    expect(await auditoria('plataforma.cobranca_da_igreja_ligada', ligada)).toEqual([
      { conta_id: criador.id },
    ])
  })

  it('ao ligar o geral, só a igreja ligada começa o teste; a outra fica sem prazo e fora do ciclo', async () => {
    const antes = Date.now()
    await b.dono.query(
      'update uj.configuracao_da_cobranca set ativa = true, ligada_por = $1 where id = 1',
      [criador.id],
    )
    const l = await assinatura(ligada)
    expect(l.teste_ate!.getTime() - l.teste_desde!.getTime()).toBe(60 * DIA)
    expect(l.teste_desde!.getTime()).toBeGreaterThanOrEqual(antes - 60_000)
    expect((await assinatura(fora)).teste_ate).toBeNull()

    // Sete dias antes do fim do teste: só a ligada recebe a cobrança e o e-mail.
    const relatorio = await executarCicloDeCobranca(b.dono, {
      correio,
      config,
      // Um minuto de folga: o banco guarda microssegundos e a data do JavaScript, milissegundos.
      agora: new Date(l.teste_ate!.getTime() - 7 * DIA + 60_000),
    })
    expect(relatorio).toMatchObject({ cobrancas_criadas: 1, emails_enviados: 1 })
    expect(await cobrancasDe(ligada)).toEqual([
      { situacao: 'pendente', motivo_do_cancelamento: null },
    ])
    expect(await cobrancasDe(fora)).toEqual([])
    expect(enviados.map((m) => m.para)).toEqual([admin.email])
  })

  it('o painel mostra quem está fora, quando e por quem a outra foi ligada, e o e-mail enviado', async () => {
    const r = await app.inject({
      method: 'GET',
      url: '/api/v1/plataforma/assinaturas',
      headers: criador.auth,
    })
    const porId = (id: string) =>
      r.json().assinaturas.find((a: { comunidade: { id: string } }) => a.comunidade.id === id)
    expect(porId(fora)).toMatchObject({
      cobrancaLigadaEm: null,
      cobrancaLigadaPor: null,
      envios: [],
    })
    expect(porId(ligada)).toMatchObject({
      cobrancaLigadaEm: expect.any(String),
      cobrancaLigadaPor: 'Criador Por Igreja',
      envios: [{ tipo: 'criada', administradores: 1 }],
    })
  })

  it('tirar da cobrança no teste: o prazo some, a cobrança aberta é cancelada e fica na auditoria', async () => {
    const r = await cobranca(ligada, criador, { ligada: false })
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual({ ok: true, ligada: false, testeAte: null })
    expect(await assinatura(ligada)).toMatchObject({
      situacao: 'teste',
      cobranca_ligada_em: null,
      teste_desde: null,
      teste_ate: null,
    })
    expect(await cobrancasDe(ligada)).toEqual([
      { situacao: 'cancelada', motivo_do_cancelamento: 'desligada' },
    ])
    expect(await auditoria('plataforma.cobranca_da_igreja_desligada', ligada)).toHaveLength(1)
  })

  it('ligar de novo com o geral ligado começa o teste inteiro na hora', async () => {
    const antes = Date.now()
    const r = await cobranca(ligada, criador, { ligada: true })
    expect(r.json()).toMatchObject({ ligada: true, testeAte: expect.any(String) })
    const l = await assinatura(ligada)
    expect(l.teste_ate!.getTime() - l.teste_desde!.getTime()).toBe(60 * DIA)
    expect(l.teste_desde!.getTime()).toBeGreaterThanOrEqual(antes - 60_000)
  })

  it('depois do teste, tirar é recusado com 409 fora_do_teste (o caminho é a isenção)', async () => {
    await b.su.query(
      `update uj.assinaturas set situacao = 'ativa', pago_ate = now() + interval '20 days'
        where comunidade_id = $1`,
      [ligada],
    )
    const r = await cobranca(ligada, criador, { ligada: false })
    expect(r.statusCode).toBe(409)
    expect(r.json().erro).toBe('fora_do_teste')
    expect((await assinatura(ligada)).cobranca_ligada_em).not.toBeNull()
  })
})
