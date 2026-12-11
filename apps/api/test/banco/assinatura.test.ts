import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { executarTarefasDiarias } from '../../src/cli/tarefas-diarias.ts'
import { executarCicloDeCobranca, type DependenciasDaCobranca } from '../../src/cobranca/ciclo.ts'
import { CABECALHO_DO_SEGREDO } from '../../src/cobranca/simulado.ts'
import { carregarConfig } from '../../src/config.ts'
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
import { pessoaComSessao, SENHA_PADRAO, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Assinatura por igreja (ADR 0011), no Postgres de verdade: o interruptor desligado não muda
 * nada; ligado, o ciclo inteiro com o relógio controlado (teste, cobrança, atraso, tolerância,
 * só consulta, pagamento pelo aviso); idempotência; isenta; "só consultar" na RLS sem a API; os
 * direitos que continuam valendo; isolamento; painel do Criador; página simulada fora da produção.
 */

const SEGREDO = 'segredo-do-aviso-de-teste-com-mais-de-32-caracteres'
const config = carregarConfig(envDeTeste({ GATEWAY_AVISO_SEGREDO: SEGREDO }))
const MENSAGEM_SO_LEITURA = 'Esta comunidade está só para consulta. Fale com o administrador.'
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

const ciclo = (agora?: Date) => {
  const d: DependenciasDaCobranca = { correio, config, ...(agora ? { agora } : {}) }
  return executarCicloDeCobranca(b.dono, d)
}

type Metodo = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
const pedir = (metodo: Metodo, url: string, quem: Pessoa | null, corpo?: object) =>
  app.inject({
    method: metodo,
    url,
    headers: quem ? quem.auth : {},
    ...(corpo ? { payload: corpo } : {}),
  })

const aviso = (corpo: object, segredo: string | null = SEGREDO) =>
  app.inject({
    method: 'POST',
    url: '/api/v1/gateway/aviso',
    headers: segredo === null ? {} : { [CABECALHO_DO_SEGREDO]: segredo },
    payload: corpo,
  })

interface Assinatura {
  situacao: string
  plano: string
  ciclo: string
  piloto: boolean
  fundador: boolean
  preco_travado_ate: string | null
  teste_desde: Date | null
  teste_ate: Date | null
  pago_ate: Date | null
  tolerancia_ate: Date | null
}

async function assinatura(com: string): Promise<Assinatura> {
  return (
    await b.su.query<Assinatura>(
      `select situacao, plano, ciclo, piloto, fundador, preco_travado_ate::text, teste_desde,
              teste_ate, pago_ate, tolerancia_ate
         from uj.assinaturas where comunidade_id = $1`,
      [com],
    )
  ).rows[0]!
}

async function cobrancas(com: string) {
  return (
    await b.su.query<{
      id: string
      situacao: string
      motivo_do_cancelamento: string | null
      plano: string
      valor_centavos: number
      vencimento: Date
      id_externo: string
      link: string
    }>(
      `select id, situacao, motivo_do_cancelamento, plano, valor_centavos, vencimento, id_externo,
              link
         from uj.cobrancas where comunidade_id = $1 order by criada_em`,
      [com],
    )
  ).rows
}

/** Cobrança gravada direto (como o dono faria), para montar um cenário sem o relógio do ciclo. */
async function cobrancaDireta(
  com: string,
  situacao: 'pendente' | 'vencida',
  vencimento: string,
): Promise<string> {
  const { rows } = await b.su.query<{ id: string }>(
    `insert into uj.cobrancas (comunidade_id, plano, valor_centavos, ciclo, vencimento, situacao,
                               id_externo, link)
     values ($1, 'igreja', 14900, 'mensal', now() + $2::interval, $3,
             'sim_dir_' || gen_random_uuid(), 'http://localhost/pagar/x')
     returning id`,
    [com, vencimento, situacao],
  )
  return rows[0]!.id
}

/** O mesmo Criador, entrando de novo sem a prova do autenticador. */
async function semProva(p: Pessoa): Promise<Pessoa> {
  const login = await app.inject({
    method: 'POST',
    url: '/api/auth/entrar',
    payload: { email: p.email, senha: SENHA_PADRAO, plataforma: 'ios' },
  })
  const acesso = login.json().acesso as string | undefined
  if (!acesso) throw new Error(`falha ao entrar sem prova: ${login.body}`)
  return { ...p, acesso, auth: { authorization: `Bearer ${acesso}` } }
}

const emailsPara = (email: string) => enviados.filter((m) => m.para === email)

/** Liga a cobrança de uma igreja, como o Criador no painel (D120). */
async function ligarIgreja(com: string, quem: Pessoa = criador) {
  const r = await pedir('POST', `/api/v1/plataforma/assinaturas/${com}/cobranca`, quem, {
    ligada: true,
  })
  if (r.statusCode !== 200) throw new Error(`falha ao ligar a igreja: ${r.body}`)
}

/**
 * O interruptor geral. Antes, o Criador liga a cobrança das igrejas que já existem (D120): é o
 * cenário das suítes abaixo, escritas quando ligar o geral ligava todas.
 */
async function ligar(criadorId: string) {
  await b.dono.query(
    'update uj.assinaturas set cobranca_ligada_em = now(), cobranca_ligada_por = $1',
    [criadorId],
  )
  await b.dono.query(
    'update uj.configuracao_da_cobranca set ativa = true, ligada_por = $1 where id = 1',
    [criadorId],
  )
}

let criador: Pessoa
// Ciclo completo
let comC: string
let adminC: Pessoa
let membroC: Pessoa
// Isenta
let comI: string
// Piloto
let comP: string
// Só consultar: direitos
let comS: string
let adminS: Pessoa
let saiS: Pessoa
let excluiS: Pessoa
// Isolamento
let comB: string
let adminB: string
// Desligado
let comD: string
let adminD: Pessoa

beforeAll(async () => {
  b = await novoBanco()
  app = criarServidor(config, {
    api: b.api,
    auth: b.auth,
    correio,
    fatorDeLimitePorIp: 100,
  })
  await app.ready()
  criador = await pessoaComSessao(b, app, config, 'Criador da Cobranca', { criador: true })

  comC = await criarComunidade(b, 'Igreja do Ciclo')
  adminC = await pessoaComSessao(b, app, config, 'Admin do Ciclo')
  await vincular(b, adminC.id, comC, 'admin')
  membroC = await pessoaComSessao(b, app, config, 'Membro do Ciclo')
  await vincular(b, membroC.id, comC, 'membro')

  comI = await criarComunidade(b, 'Igreja Modelo')
  await vincular(b, await criarConta(b, 'Admin Modelo'), comI, 'admin')
  comP = await criarComunidade(b, 'Igreja do Piloto')

  comS = await criarComunidade(b, 'Igreja Sem Pagamento')
  adminS = await pessoaComSessao(b, app, config, 'Admin Sem Pagamento')
  await vincular(b, adminS.id, comS, 'admin')
  saiS = await pessoaComSessao(b, app, config, 'Quem Sai')
  await vincular(b, saiS.id, comS, 'membro')
  excluiS = await pessoaComSessao(b, app, config, 'Quem Exclui a Conta')
  await vincular(b, excluiS.id, comS, 'membro')

  comB = await criarComunidade(b, 'Igreja B')
  adminB = await criarConta(b, 'Admin B')
  await vincular(b, adminB, comB, 'admin')

  comD = await criarComunidade(b, 'Igreja Desligada')
  adminD = await pessoaComSessao(b, app, config, 'Admin Desligada')
  await vincular(b, adminD.id, comD, 'admin')
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('interruptor desligado (o protótipo não sobe)', () => {
  it('toda comunidade tem assinatura em teste, sem prazo, e o interruptor nasce desligado', async () => {
    const conf = await b.su.query('select ativa, gateway from uj.configuracao_da_cobranca')
    expect(conf.rows).toEqual([{ ativa: false, gateway: 'simulado' }])
    const semAssinatura = await b.su.query(
      `select id from uj.comunidades m
        where not exists (select 1 from uj.assinaturas a where a.comunidade_id = m.id)`,
    )
    expect(semAssinatura.rows).toEqual([])
    expect(await assinatura(comD)).toMatchObject({
      situacao: 'teste',
      plano: 'igreja',
      ciclo: 'mensal',
      piloto: false,
      teste_ate: null,
      pago_ate: null,
    })
  })

  it('nem com a situação "so_leitura" gravada algo muda: escreve, sem aviso no app', async () => {
    await b.su.query("update uj.assinaturas set situacao = 'so_leitura' where comunidade_id = $1", [
      comD,
    ])
    const nivel = await b.comoApi<{ n: number }>(
      { contaId: adminD.id, comunidadeId: comD },
      'select uj.nivel_gravavel_no_contexto() as n',
    )
    expect(nivel[0]!.n).toBe(30)
    const local = await pedir('POST', `/api/v1/c/${comD}/locais`, adminD, {
      nome: 'Salão',
      tipo: 'interno',
    })
    expect(local.statusCode).toBe(200)
    const com = await pedir('GET', `/api/v1/c/${comD}`, adminD)
    expect(com.statusCode).toBe(200)
    expect(com.json()).toMatchObject({ soLeitura: false, assinaturaPrecisaDeAtencao: false })
    for (const proibido of ['preco', 'plano', 'link', 'valor', 'ciclo']) {
      expect(Object.keys(com.json())).not.toContain(proibido)
    }
  })

  it('o ciclo não cria cobrança nem envia e-mail, mesmo no futuro distante', async () => {
    expect(await ciclo(new Date(Date.now() + 400 * DIA))).toEqual({ ligada: false })
    const n = await b.su.query<{ n: number }>('select count(*)::int as n from uj.cobrancas')
    expect(n.rows[0]!.n).toBe(0)
    expect(enviados).toEqual([])
    const tarefas = await executarTarefasDiarias(b.dono)
    expect(tarefas['cobranca']).toEqual({ ligada: false })
    await b.su.query("update uj.assinaturas set situacao = 'teste' where comunidade_id = $1", [
      comD,
    ])
  })

  it('desligado, o painel mostra a chave e mudar a assinatura não pede o autenticador (ADR 0007)', async () => {
    const sem = await semProva(criador)
    const painel = await pedir('GET', '/api/v1/plataforma/assinaturas', sem)
    expect(painel.statusCode).toBe(200)
    expect(painel.json().cobrancaAtiva).toBe(false)
    const r = await pedir('PATCH', `/api/v1/plataforma/assinaturas/${comD}`, sem, {
      ciclo: 'mensal',
    })
    expect(r.statusCode).toBe(200)
  })
})

describe('ligar o interruptor', () => {
  it('dá o prazo inteiro às que estão em teste (90 no piloto) e fica na auditoria', async () => {
    await b.su.query('update uj.assinaturas set piloto = true where comunidade_id = $1', [comP])
    const antes = Date.now()
    await ligar(criador.id)
    const c = await assinatura(comC)
    expect(c.teste_ate!.getTime() - c.teste_desde!.getTime()).toBe(60 * DIA)
    expect(c.teste_ate!.getTime()).toBeGreaterThanOrEqual(antes + 60 * DIA - 60_000)
    const p = await assinatura(comP)
    expect(p.teste_ate!.getTime() - p.teste_desde!.getTime()).toBe(90 * DIA)
    const aud = await b.su.query(
      `select conta_id, comunidade_id, detalhes from uj.auditoria
        where acao = 'plataforma.cobranca_ligada'`,
    )
    expect(aud.rows).toEqual([
      {
        conta_id: criador.id,
        comunidade_id: null,
        detalhes: expect.objectContaining({
          antes: false,
          depois: true,
          papel: expect.any(String),
        }),
      },
    ])
  })

  it('na primeira vez, toda comunidade que já existe vira fundadora, com o preço travado por 24 meses', async () => {
    const { d: hoje24, meses } = (
      await b.su.query<{ d: string; meses: number }>(
        `select d::text as d,
                (extract(year from age(d, h)) * 12 + extract(month from age(d, h)))::int as meses
           from (select uj.preco_travado_a_partir_de_hoje() as d,
                        (now() at time zone 'America/Sao_Paulo')::date as h) x`,
      )
    ).rows[0]!
    expect(meses).toBe(24)
    for (const com of [comC, comP, comD, comI]) {
      expect(await assinatura(com)).toMatchObject({ fundador: true, preco_travado_ate: hoje24 })
    }
    // Piloto não mexe no preço: é só o teste de 90 dias (o piloto também é fundador).
    expect(await assinatura(comP)).toMatchObject({ piloto: true, fundador: true })
  })

  it('comunidade nova nasce fora da cobrança; o Criador liga e o teste de 60 dias começa, sem ser fundadora', async () => {
    const nova = await criarComunidade(b, 'Igreja Nova')
    expect(await assinatura(nova)).toMatchObject({ situacao: 'teste', teste_ate: null })
    const paraCobrar = await b.dono.query(
      `select comunidade_id from uj.assinaturas_para_cobrar(now() + interval '400 days', '7 days')
        where comunidade_id = $1`,
      [nova],
    )
    expect(paraCobrar.rows).toEqual([])
    const antes = Date.now()
    await ligarIgreja(nova)
    const a = await assinatura(nova)
    expect(a.teste_ate!.getTime() - a.teste_desde!.getTime()).toBe(60 * DIA)
    expect(a.teste_desde!.getTime()).toBeGreaterThanOrEqual(antes - 60_000)
    expect(a).toMatchObject({ fundador: false, preco_travado_ate: null })
  })
})

describe('isenta nunca recebe cobrança', () => {
  it('o Criador marca a igreja-modelo como isenta, com auditoria; o ciclo não a cobra', async () => {
    const r = await pedir('PATCH', `/api/v1/plataforma/assinaturas/${comI}`, criador, {
      isenta: true,
    })
    expect(r.statusCode).toBe(200)
    expect(r.json()).toMatchObject({ ok: true, situacao: 'isenta' })
    await ciclo(new Date(Date.now() + 300 * DIA))
    expect(await cobrancas(comI)).toEqual([])
    expect((await assinatura(comI)).situacao).toBe('isenta')
    // Nem a função do banco aceita gravar cobrança para ela.
    const direto = await b.dono.query<{ id: string | null }>(
      `select uj.registrar_cobranca($1, 'igreja', 100, 'mensal', now(), 'x-isenta', 'http://x',
                                    null) as id`,
      [comI],
    )
    expect(direto.rows[0]!.id).toBeNull()
    const aud = await b.su.query(
      `select detalhes from uj.auditoria where acao = 'plataforma.assinatura_alterada'
          and recurso_id = $1`,
      [comI],
    )
    expect(aud.rows[0]!.detalhes).toMatchObject({
      antes: { situacao: 'teste' },
      depois: { situacao: 'isenta' },
    })
  })
})

describe('ciclo completo com o relógio controlado', () => {
  let fimDoTeste: Date
  let cobranca: Awaited<ReturnType<typeof cobrancas>>[number]

  it('oito dias antes do fim do teste, nada; sete dias antes, a cobrança e o e-mail ao admin', async () => {
    // As execuções do describe anterior (300 dias à frente) já cobraram todo mundo: esta igreja
    // recomeça limpa, com o teste terminando em 30 dias.
    await b.su.query('delete from uj.cobrancas where comunidade_id = $1', [comC])
    // Sem o preço de fundador aqui: este bloco confere a tabela do plano (o fundador tem o seu).
    await b.su.query(
      `update uj.assinaturas set situacao = 'teste', teste_desde = now() - interval '30 days',
              teste_ate = now() + interval '30 days', pago_ate = null, tolerancia_ate = null,
              fundador = false, preco_travado_ate = null
        where comunidade_id = $1`,
      [comC],
    )
    enviados.length = 0
    fimDoTeste = (await assinatura(comC)).teste_ate!
    await ciclo(new Date(fimDoTeste.getTime() - 8 * DIA))
    expect(await cobrancas(comC)).toEqual([])

    await ciclo(new Date(fimDoTeste.getTime() - 7 * DIA + 1000))
    const lista = await cobrancas(comC)
    expect(lista).toHaveLength(1)
    cobranca = lista[0]!
    expect(cobranca).toMatchObject({ situacao: 'pendente', valor_centavos: 149_00 })
    expect(cobranca.id_externo).toMatch(/^sim_/)
    // O link leva ao token, nunca ao id da cobrança.
    expect(cobranca.link).toMatch(/\/pagar\/[A-Za-z0-9_-]{22}$/)
    expect(cobranca.link).not.toContain(cobranca.id)
    const emails = emailsPara(adminC.email)
    expect(emails).toHaveLength(1)
    expect(emails[0]!.corpo).toContain('R$ 149,00')
    expect(emails[0]!.corpo).toContain('plano Igreja, mensal')
    expect(emails[0]!.corpo).toContain(cobranca.link)
    expect(emails[0]!.corpo).not.toContain('—')
    expect(emailsPara(membroC.email)).toEqual([])
  })

  it('rodar de novo no mesmo dia não duplica cobrança nem e-mail', async () => {
    await ciclo(new Date(fimDoTeste.getTime() - 7 * DIA + 2000))
    await ciclo(new Date(fimDoTeste.getTime() - 6 * DIA))
    expect(await cobrancas(comC)).toHaveLength(1)
    expect(emailsPara(adminC.email)).toHaveLength(1)
  })

  it('vencida: em atraso, 15 dias de tolerância, e-mails no dia 1, 7 e 14', async () => {
    const venc = cobranca.vencimento.getTime()
    await ciclo(new Date(venc + DIA + 1000))
    const a = await assinatura(comC)
    expect(a.situacao).toBe('em_atraso')
    expect(a.tolerancia_ate!.getTime()).toBe(venc + 15 * DIA)
    expect((await cobrancas(comC))[0]!.situacao).toBe('vencida')
    await ciclo(new Date(venc + DIA + 5000))
    await ciclo(new Date(venc + 7 * DIA + 1000))
    await ciclo(new Date(venc + 14 * DIA + 1000))
    await ciclo(new Date(venc + 14 * DIA + 9000))
    const tipos = (
      await b.su.query<{ tipo: string }>(
        'select tipo from uj.avisos_de_cobranca where cobranca_id = $1 order by enviado_em, tipo',
        [cobranca.id],
      )
    ).rows.map((r) => r.tipo)
    expect(tipos).toEqual(['criada', 'atraso_1', 'atraso_7', 'atraso_14'])
    expect(emailsPara(adminC.email)).toHaveLength(4)

    // Em atraso ainda grava; só a administração vê o aviso (sem dinheiro no app).
    const doAdmin = (await pedir('GET', `/api/v1/c/${comC}`, adminC)).json()
    expect(doAdmin).toMatchObject({ soLeitura: false, assinaturaPrecisaDeAtencao: true })
    const doMembro = (await pedir('GET', `/api/v1/c/${comC}`, membroC)).json()
    expect(doMembro).toMatchObject({ soLeitura: false, assinaturaPrecisaDeAtencao: false })
  })

  it('passou a tolerância: só consulta, com e-mail; a API responde 409 comunidade_so_leitura', async () => {
    const tolerancia = (await assinatura(comC)).tolerancia_ate!.getTime()
    await ciclo(new Date(tolerancia + 1000))
    expect((await assinatura(comC)).situacao).toBe('so_leitura')
    expect(emailsPara(adminC.email).at(-1)!.corpo).toContain('ficou só para consulta')
    expect(emailsPara(adminC.email)).toHaveLength(5)

    const r = await pedir('POST', `/api/v1/c/${comC}/locais`, adminC, {
      nome: 'Salão',
      tipo: 'interno',
    })
    expect(r.statusCode).toBe(409)
    expect(r.json()).toEqual({ erro: 'comunidade_so_leitura', mensagem: MENSAGEM_SO_LEITURA })
    // Ler continua.
    expect((await pedir('GET', `/api/v1/c/${comC}/locais`, membroC)).statusCode).toBe(200)
    const doMembro = (await pedir('GET', `/api/v1/c/${comC}`, membroC)).json()
    expect(doMembro).toMatchObject({ soLeitura: true, assinaturaPrecisaDeAtencao: false })
    const doAdmin = (await pedir('GET', `/api/v1/c/${comC}`, adminC)).json()
    expect(doAdmin).toMatchObject({ soLeitura: true, assinaturaPrecisaDeAtencao: true })
  })

  it('só consulta é do banco: a RLS recusa a escrita direta, sem passar pela API', async () => {
    const ctx = { contaId: adminC.id, comunidadeId: comC }
    const nivel = await b.comoApi<{ n: number }>(ctx, 'select uj.nivel_gravavel_no_contexto() as n')
    expect(nivel[0]!.n).toBe(0)
    await expect(
      b.comoApi(
        ctx,
        "insert into uj.locais (comunidade_id, nome, tipo) values ($1, 'X1', 'interno')",
        [comC],
      ),
    ).rejects.toThrow(/row-level security/)
    const nome = await b.comoApi(
      ctx,
      "update uj.comunidades set nome = 'Tomada' where id = $1 returning id",
      [comC],
    )
    expect(nome).toEqual([])
  })

  it('segredo errado ou ausente: 401 e nada muda', async () => {
    for (const segredo of ['segredo-errado-com-o-mesmo-tamanho-de-um-segredo-ok', '', null]) {
      const r = await aviso(
        { id: `av-ruim-${segredo}`, tipo: 'pagamento_confirmado', cobranca: cobranca.id_externo },
        segredo,
      )
      expect(r.statusCode).toBe(401)
      expect(r.json().erro).toBe('aviso_recusado')
    }
    expect((await assinatura(comC)).situacao).toBe('so_leitura')
    const avisos = await b.su.query('select count(*)::int as n from uj.avisos_do_gateway')
    expect(avisos.rows[0]).toEqual({ n: 0 })
  })

  it('o aviso de pagamento volta a ativa na hora, com o período somado a partir do vencimento', async () => {
    const r = await aviso({
      id: 'av-1',
      tipo: 'pagamento_confirmado',
      cobranca: cobranca.id_externo,
    })
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual({ ok: true, resultado: 'pago' })
    const a = await assinatura(comC)
    expect(a.situacao).toBe('ativa')
    expect(a.tolerancia_ate).toBeNull()
    const esperado = await b.su.query<{ d: Date }>(
      "select vencimento + interval '1 month' as d from uj.cobrancas where id = $1",
      [cobranca.id],
    )
    expect(a.pago_ate).toEqual(esperado.rows[0]!.d)
    expect((await cobrancas(comC))[0]!.situacao).toBe('paga')
    const local = await pedir('POST', `/api/v1/c/${comC}/locais`, adminC, {
      nome: 'Salão de volta',
      tipo: 'interno',
    })
    expect(local.statusCode).toBe(200)
    expect((await pedir('GET', `/api/v1/c/${comC}`, adminC)).json()).toMatchObject({
      soLeitura: false,
      assinaturaPrecisaDeAtencao: false,
    })
  })

  it('o mesmo aviso de novo não paga duas vezes; outro aviso da mesma cobrança também não', async () => {
    const pagoAte = (await assinatura(comC)).pago_ate
    const repetido = await aviso({
      id: 'av-1',
      tipo: 'pagamento_confirmado',
      cobranca: cobranca.id_externo,
    })
    expect(repetido.json()).toEqual({ ok: true, resultado: 'repetido' })
    const outro = await aviso({
      id: 'av-2',
      tipo: 'pagamento_confirmado',
      cobranca: cobranca.id_externo,
    })
    expect(outro.json()).toEqual({ ok: true, resultado: 'ja_paga' })
    const outroTipo = await aviso({ id: 'av-3', tipo: 'estorno', cobranca: cobranca.id_externo })
    expect(outroTipo.json()).toEqual({ ok: true, resultado: 'ignorado' })
    expect((await assinatura(comC)).pago_ate).toEqual(pagoAte)
    // Do aviso fica só o identificador, o tipo e a cobrança: nunca o corpo.
    const colunas = await b.su.query<{ column_name: string }>(
      `select column_name from information_schema.columns
        where table_schema = 'uj' and table_name = 'avisos_do_gateway' order by 1`,
    )
    expect(colunas.rows.map((c) => c.column_name)).toEqual([
      'cobranca_id',
      'id_externo',
      'processado_em',
      'recebido_em',
      'tipo',
    ])
  })

  it('sete dias antes do fim do período pago, a próxima cobrança, no plano e ciclo atuais', async () => {
    await b.su.query("update uj.assinaturas set ciclo = 'anual' where comunidade_id = $1", [comC])
    const pagoAte = (await assinatura(comC)).pago_ate!
    await ciclo(new Date(pagoAte.getTime() - 7 * DIA + 1000))
    const lista = await cobrancas(comC)
    expect(lista).toHaveLength(2)
    expect(lista[1]).toMatchObject({ situacao: 'pendente', valor_centavos: 1_490_00 })
  })
})

describe('só consultar: os direitos que não dependem de pagamento', () => {
  let membroS: Pessoa
  let vinculoDoMembro: string
  let ministerio: string
  // Pedidos de oração visíveis à comunidade: um do membro para denunciar, um do admin para o
  // membro bloquear a autora, e outro do membro para mudar quem vê e apagar.
  let paraDenunciar: string
  let doAdmin: string
  let meuPedido: string

  beforeAll(async () => {
    membroS = await pessoaComSessao(b, app, config, 'Membro Sem Pagamento')
    vinculoDoMembro = await vincular(b, membroS.id, comS, 'membro')
    ministerio = (
      await b.su.query<{ id: string }>(
        "insert into uj.ministerios (comunidade_id, nome) values ($1, 'Louvor') returning id",
        [comS],
      )
    ).rows[0]!.id
    await b.su.query(
      `insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id)
       values ($1, $2, $3)`,
      [comS, ministerio, vinculoDoMembro],
    )
    // Gravados antes de a comunidade ficar só para consulta.
    await b.su.query("update uj.assinaturas set situacao = 'ativa' where comunidade_id = $1", [
      comS,
    ])
    const pedidoDeOracao = async (quem: Pessoa, texto: string) => {
      const r = await pedir('POST', `/api/v1/c/${comS}/oracao`, quem, {
        texto,
        visibilidade: 'comunidade',
      })
      expect(r.statusCode, r.body).toBe(200)
      return r.json().id as string
    }
    paraDenunciar = await pedidoDeOracao(membroS, 'Pedido que alguém vai denunciar')
    doAdmin = await pedidoDeOracao(adminS, 'Pedido da administração')
    meuPedido = await pedidoDeOracao(membroS, 'Pedido que vou esconder e apagar')
    // O código nasce no primeiro pedido (é gravação): já existe quando a assinatura trava.
    expect((await pedir('GET', `/api/v1/c/${comS}/codigo`, adminS)).statusCode).toBe(200)
    await b.su.query("update uj.assinaturas set situacao = 'so_leitura' where comunidade_id = $1", [
      comS,
    ])
  })

  it('leitura nunca é recusada, nem quando a porta da rota é uma ação de escrita (GET)', async () => {
    expect((await pedir('GET', `/api/v1/c/${comS}`, membroS)).json().soLeitura).toBe(true)
    // `ver_codigo` e `configurar_proprias` são portas de escrita em rotas que só leem.
    expect((await pedir('GET', `/api/v1/c/${comS}/codigo`, adminS)).statusCode).toBe(200)
    expect((await pedir('GET', `/api/v1/c/${comS}/notificacoes`, membroS)).statusCode).toBe(200)
    expect((await pedir('GET', `/api/v1/c/${comS}/oracao`, membroS)).statusCode).toBe(200)
  })

  it('denunciar e resolver a denúncia continuam (API e banco)', async () => {
    const d = await pedir('POST', `/api/v1/c/${comS}/denuncias`, adminS, {
      recursoTipo: 'pedido_oracao',
      recursoId: paraDenunciar,
      motivo: 'outro',
    })
    expect(d.statusCode, d.body).toBe(200)
    const r = await pedir('PATCH', `/api/v1/c/${comS}/denuncias/${d.json().id}`, adminS, {
      estado: 'improcedente',
    })
    expect(r.statusCode, r.body).toBe(200)
  })

  it('bloquear e desbloquear continuam', async () => {
    const r = await pedir('POST', `/api/v1/c/${comS}/bloqueios`, membroS, {
      recursoTipo: 'pedido_oracao',
      recursoId: doAdmin,
    })
    expect(r.statusCode, r.body).toBe(200)
    const desfazer = await pedir('DELETE', `/api/v1/c/${comS}/bloqueios/${r.json().id}`, membroS)
    expect(desfazer.statusCode, desfazer.body).toBe(200)
  })

  it('o próprio pedido de oração: mudar quem vê e apagar continuam; editar não', async () => {
    const editar = await pedir('PATCH', `/api/v1/c/${comS}/oracao/${meuPedido}`, membroS, {
      texto: 'Texto novo',
    })
    expect(editar.statusCode).toBe(409)
    expect(editar.json().erro).toBe('comunidade_so_leitura')
    // O banco recusa sozinho as colunas de conteúdo, sem passar pela API.
    await expect(
      b.comoApi(
        { contaId: membroS.id, comunidadeId: comS },
        'update uj.pedidos_oracao set respondido_em = now() where id = $1',
        [meuPedido],
      ),
    ).rejects.toThrow(/so para consulta/)
    const ver = await pedir('PUT', `/api/v1/c/${comS}/oracao/${meuPedido}/visibilidade`, membroS, {
      de: 'comunidade',
      para: 'somente_eu',
    })
    expect(ver.statusCode, ver.body).toBe(200)
    const apagar = await pedir('DELETE', `/api/v1/c/${comS}/oracao/${meuPedido}`, membroS)
    expect(apagar.statusCode, apagar.body).toBe(200)
  })

  it('sair de um ministério e escolher as próprias notificações continuam', async () => {
    const sair = await pedir(
      'DELETE',
      `/api/v1/c/${comS}/ministerios/${ministerio}/membros/${vinculoDoMembro}`,
      membroS,
    )
    expect(sair.statusCode, sair.body).toBe(200)
    const pref = await pedir('PUT', `/api/v1/c/${comS}/notificacoes/preferencias`, membroS, {
      todas: false,
    })
    expect(pref.statusCode, pref.body).toBe(200)
  })

  it('gravar é recusado (409), mas aceitar o termo do admin continua', async () => {
    const r = await pedir('POST', `/api/v1/c/${comS}/locais`, adminS, {
      nome: 'Salão',
      tipo: 'interno',
    })
    expect(r.statusCode).toBe(409)
    expect(r.json().erro).toBe('comunidade_so_leitura')
    const termo = await pedir('POST', `/api/v1/c/${comS}/termo-do-admin`, adminS, {
      aceite: true,
    })
    expect(termo.statusCode).toBe(200)
  })

  it('a exportação da organização continua (nunca perde os dados)', async () => {
    const r = await pedir('POST', `/api/v1/c/${comS}/exportacoes`, adminS, {
      tipo: 'membros',
      comContatos: true,
    })
    expect(r.statusCode).toBe(200)
  })

  it('as rotinas internas continuam: a série da comunidade só consulta é materializada', async () => {
    const serie = (
      await b.dono.query<{ id: string }>(
        `insert into uj.series (comunidade_id, regra, hora_local, fuso, duracao_min, inicio_em, titulo,
                                categoria, criado_por)
         values ($1, '{"frequencia":"semanal","intervaloSemanas":1,"diasDaSemana":[6]}', '16:00',
                 'America/Sao_Paulo', 60, current_date, 'Sábado', 'Outra', $2) returning id`,
        [comS, adminS.id],
      )
    ).rows[0]!.id
    await executarTarefasDiarias(b.dono, { correio, config })
    const n = await b.su.query<{ n: number }>(
      'select count(*)::int as n from uj.eventos where serie_id = $1',
      [serie],
    )
    expect(n.rows[0]!.n).toBeGreaterThan(0)
  })

  it('sair da comunidade continua', async () => {
    const r = await pedir('POST', `/api/v1/c/${comS}/sair`, saiS)
    expect(r.statusCode).toBe(200)
  })

  it('exportar e excluir os próprios dados continuam', async () => {
    const exp = await pedir('GET', '/api/v1/eu/exportar', excluiS)
    expect(exp.statusCode).toBe(200)
    const exc = await pedir('POST', '/api/v1/eu/excluir-conta', excluiS, { senha: SENHA_PADRAO })
    expect(exc.statusCode).toBe(200)
  })

  it('a administração ainda exclui a comunidade', async () => {
    const r = await pedir('POST', `/api/v1/c/${comS}/excluir`, adminS, {
      nome: 'Igreja Sem Pagamento',
      confirmo: true,
    })
    expect(r.statusCode).toBe(200)
    expect(r.json().estado).toBe('exclusao_agendada')
  })

  it('suspensa por moderação continua com a resposta da suspensão (pagar não tira suspensão)', async () => {
    const com = await criarComunidade(b, 'Igreja Suspensa')
    const admin = await pessoaComSessao(b, app, config, 'Admin Suspensa')
    await vincular(b, admin.id, com, 'admin')
    await b.su.query("update uj.assinaturas set situacao = 'so_leitura' where comunidade_id = $1", [
      com,
    ])
    await b.dono.query("update uj.comunidades set estado = 'suspensa' where id = $1", [com])
    const r = await pedir('POST', `/api/v1/c/${com}/locais`, admin, {
      nome: 'Salão',
      tipo: 'interno',
    })
    expect(r.statusCode).toBe(409)
    expect(r.json().erro).toBe('comunidade_suspensa')
    // Leitura nunca é recusada, nem na suspensa: notificações usam uma ação de escrita como porta.
    expect((await pedir('GET', `/api/v1/c/${com}/notificacoes`, admin)).statusCode).toBe(200)
    const pref = await pedir('PUT', `/api/v1/c/${com}/notificacoes/preferencias`, admin, {
      todas: false,
    })
    expect(pref.statusCode).toBe(409)
    expect(pref.json().erro).toBe('comunidade_suspensa')
    // Sem código ainda: frase clara em vez de 404.
    const codigo = await pedir('GET', `/api/v1/c/${com}/codigo`, admin)
    expect(codigo.statusCode).toBe(409)
    expect(codigo.json().erro).toBe('codigo_ainda_nao_criado')
  })

  it('só consulta, comunidade que nunca gerou o código: 409 com a frase, não 404', async () => {
    const com = await criarComunidade(b, 'Igreja Sem Codigo')
    const admin = await pessoaComSessao(b, app, config, 'Admin Sem Codigo')
    await vincular(b, admin.id, com, 'admin')
    await b.su.query("update uj.assinaturas set situacao = 'so_leitura' where comunidade_id = $1", [
      com,
    ])
    const r = await pedir('GET', `/api/v1/c/${com}/codigo`, admin)
    expect(r.statusCode).toBe(409)
    expect(r.json()).toEqual({
      erro: 'codigo_ainda_nao_criado',
      mensagem:
        'O código ainda não foi criado. Ele aparece quando a comunidade voltar a funcionar normalmente.',
    })
  })
})

describe('isolamento da assinatura', () => {
  it('o admin lê a própria; o admin de outra comunidade e o membro não leem nada', async () => {
    const propria = await b.comoApi<{ comunidade_id: string }>(
      { contaId: adminB, comunidadeId: comB },
      'select comunidade_id from uj.assinaturas',
    )
    expect(propria).toEqual([{ comunidade_id: comB }])
    // Admin de B com o id de C no contexto (sem vínculo em C): nada.
    for (const sql of [
      'select comunidade_id from uj.assinaturas',
      'select id from uj.cobrancas',
      'select uj.so_leitura_no_contexto() as x where uj.so_leitura_no_contexto()',
      'select 1 as x where uj.assinatura_precisa_de_atencao_no_contexto()',
    ]) {
      expect(await b.comoApi({ contaId: adminB, comunidadeId: comC }, sql)).toEqual([])
    }
    expect(
      await b.comoApi({ contaId: membroC.id, comunidadeId: comC }, 'select * from uj.assinaturas'),
    ).toEqual([])
    // Com a comunidade de B no contexto, o admin de C não lê a de B.
    expect(
      await b.comoApi({ contaId: adminC.id, comunidadeId: comB }, 'select * from uj.assinaturas'),
    ).toEqual([])
  })

  it('a API não grava nas tabelas da cobrança (só as funções do banco)', async () => {
    const ctx = { contaId: adminC.id, comunidadeId: comC }
    for (const sql of [
      "update uj.assinaturas set situacao = 'ativa'",
      "insert into uj.cobrancas (comunidade_id, valor_centavos, ciclo, vencimento, id_externo, link) values ('" +
        comC +
        "', 1, 'mensal', now(), 'x', 'y')",
      'update uj.configuracao_da_cobranca set ativa = false',
      "insert into uj.avisos_do_gateway (id_externo, tipo) values ('z', 'pagamento_confirmado')",
    ]) {
      await expect(b.comoApi(ctx, sql), sql).rejects.toThrow(/permission denied/)
    }
  })
})

describe('painel do Criador', () => {
  it('lista com a chave, situação, plano, ciclo, piloto, fundador, datas e a última cobrança, sem valor; recusa quem não é o Criador', async () => {
    const r = await pedir('GET', '/api/v1/plataforma/assinaturas', criador)
    expect(r.statusCode).toBe(200)
    expect(r.json()).toMatchObject({
      gateway: 'simulado',
      cobrancaAtiva: true,
      simulacaoDisponivel: true,
    })
    // O painel vive no app das lojas: nenhum valor em dinheiro.
    expect(r.body).not.toMatch(/valor|centavos|reais/i)
    const lista = r.json().assinaturas as { comunidade: { id: string } }[]
    const c = lista.find((x) => x.comunidade.id === comC)
    expect(c).toMatchObject({
      situacao: 'ativa',
      isenta: false,
      plano: 'igreja',
      ciclo: 'anual',
      piloto: false,
      fundador: false,
      podeSimular: true,
      ultimaCobranca: { situacao: 'pendente' },
    })
    // Sem cobrança em aberto, nada a simular.
    expect(lista.find((x) => x.comunidade.id === comI)).toMatchObject({
      isenta: true,
      fundador: true,
      podeSimular: false,
    })
    // A comunidade em exclusão agendada também aparece.
    expect(lista.find((x) => x.comunidade.id === comS)).toMatchObject({
      comunidade: { estado: 'exclusao_agendada', exclusaoAgendadaPara: expect.any(String) },
    })
    for (const quem of [adminC, membroC]) {
      expect((await pedir('GET', '/api/v1/plataforma/assinaturas', quem)).statusCode).toBe(403)
      expect(
        (await pedir('PATCH', `/api/v1/plataforma/assinaturas/${comC}`, quem, { piloto: true }))
          .statusCode,
      ).toBe(403)
    }
  })

  it('piloto recalcula o teste para 90 dias e volta para 60; plano e ciclo mudam', async () => {
    const nova = await criarComunidade(b, 'Igreja que Vira Piloto')
    await ligarIgreja(nova)
    const r = await pedir('PATCH', `/api/v1/plataforma/assinaturas/${nova}`, criador, {
      piloto: true,
      plano: 'congregacao',
      ciclo: 'anual',
    })
    expect(r.statusCode).toBe(200)
    let a = await assinatura(nova)
    expect(a).toMatchObject({ piloto: true, plano: 'congregacao', ciclo: 'anual' })
    expect(a.teste_ate!.getTime() - a.teste_desde!.getTime()).toBe(90 * DIA)
    await pedir('PATCH', `/api/v1/plataforma/assinaturas/${nova}`, criador, { piloto: false })
    a = await assinatura(nova)
    expect(a.teste_ate!.getTime() - a.teste_desde!.getTime()).toBe(60 * DIA)
    const invalido = await pedir('PATCH', `/api/v1/plataforma/assinaturas/${nova}`, criador, {
      plano: 'distrito',
    })
    expect(invalido.statusCode).toBe(400)
    const vazio = await pedir('PATCH', `/api/v1/plataforma/assinaturas/${nova}`, criador, {})
    expect(vazio.statusCode).toBe(400)
    const inexistente = await pedir(
      'PATCH',
      '/api/v1/plataforma/assinaturas/00000000-0000-4000-8000-000000000000',
      criador,
      { piloto: true },
    )
    expect(inexistente.statusCode).toBe(404)
  })

  it('sair da isenção volta ao teste de antes, com o prazo de antes', async () => {
    const r = await pedir('PATCH', `/api/v1/plataforma/assinaturas/${comI}`, criador, {
      isenta: false,
    })
    expect(r.statusCode).toBe(200)
    const a = await assinatura(comI)
    expect(a.situacao).toBe('teste')
    expect(a.teste_ate!.getTime() - a.teste_desde!.getTime()).toBe(60 * DIA)
    expect(a.teste_ate!.getTime()).toBeGreaterThan(Date.now() + 59 * DIA)
  })

  it('simular pagamento (fora da produção, gateway simulado), com auditoria', async () => {
    const r = await pedir(
      'POST',
      `/api/v1/plataforma/assinaturas/${comC}/simular-pagamento`,
      criador,
    )
    expect(r.statusCode).toBe(200)
    expect(r.json()).toEqual({ ok: true, resultado: 'pago' })
    expect((await cobrancas(comC)).every((c) => c.situacao === 'paga')).toBe(true)
    const deNovo = await pedir(
      'POST',
      `/api/v1/plataforma/assinaturas/${comC}/simular-pagamento`,
      criador,
    )
    expect(deNovo.statusCode).toBe(409)
    expect(
      (await pedir('POST', `/api/v1/plataforma/assinaturas/${comC}/simular-pagamento`, adminC))
        .statusCode,
    ).toBe(403)
    const aud = await b.su.query(
      "select count(*)::int as n from uj.auditoria where acao = 'plataforma.pagamento_simulado'",
    )
    expect(aud.rows[0]).toEqual({ n: 1 })
  })
})

describe('página simulada de pagamento', () => {
  it('o link do e-mail abre a página e "Simular pagamento" paga uma vez só', async () => {
    const pagoAte = (await assinatura(comC)).pago_ate!
    await ciclo(new Date(pagoAte.getTime() - 7 * DIA + 1000))
    const aberta = (await cobrancas(comC)).find((c) => c.situacao === 'pendente')!
    const caminho = new URL(aberta.link).pathname
    const pagina = await app.inject({ method: 'GET', url: caminho })
    expect(pagina.statusCode).toBe(200)
    expect(pagina.headers['content-type']).toContain('text/html')
    expect(pagina.body).toContain('Simular pagamento')
    expect(pagina.body).toContain('Igreja do Ciclo')
    const pagar = await app.inject({ method: 'POST', url: caminho })
    expect(pagar.statusCode).toBe(200)
    expect(pagar.body).toContain('voltou a ficar em dia')
    const deNovo = await app.inject({ method: 'POST', url: caminho })
    expect(deNovo.body).toContain('já estava paga')
    expect((await assinatura(comC)).pago_ate!.getTime()).toBeGreaterThan(pagoAte.getTime())
  })

  it('token inválido ou desconhecido: 404', async () => {
    for (const url of ['/pagar/curto', `/pagar/${'A'.repeat(22)}`]) {
      expect((await app.inject({ method: 'GET', url })).statusCode).toBe(404)
      expect((await app.inject({ method: 'POST', url })).statusCode).toBe(404)
    }
  })

  it('em produção: /pagar e o simular do Criador não existem (404), e o aviso simulado é recusado', async () => {
    const producao = carregarConfig(
      envDeTeste({
        UJ_AMBIENTE: 'producao',
        URL_PUBLICA: 'https://unijovem.exemplo.test',
        TURNSTILE_SEGREDO: 'turnstile-de-teste',
        ANDROID_SHA256_IMPRESSOES: Array(32).fill('AA').join(':'),
        SUPORTE_EMAIL: 'suporte@exemplo.test',
        GATEWAY_AVISO_SEGREDO: SEGREDO,
      }),
    )
    const prod = criarServidor(producao, { api: b.api, auth: b.auth, correio })
    await prod.ready()
    try {
      const aberta = (await cobrancas(comC)).at(-1)!
      const caminho = new URL(aberta.link).pathname
      expect((await prod.inject({ method: 'GET', url: caminho })).statusCode).toBe(404)
      expect((await prod.inject({ method: 'POST', url: caminho })).statusCode).toBe(404)
      expect(
        (
          await prod.inject({
            method: 'POST',
            url: `/api/v1/plataforma/assinaturas/${comC}/simular-pagamento`,
          })
        ).statusCode,
      ).toBe(404)
      const r = await prod.inject({
        method: 'POST',
        url: '/api/v1/gateway/aviso',
        headers: { [CABECALHO_DO_SEGREDO]: SEGREDO },
        payload: { id: 'av-prod', tipo: 'pagamento_confirmado', cobranca: aberta.id_externo },
      })
      expect(r.statusCode).toBe(401)
      // O ciclo também não cobra com o gateway simulado em produção.
      const rel = await executarCicloDeCobranca(b.dono, { correio, config: producao })
      expect(rel).toMatchObject({ erro: 'gateway_simulado_em_producao' })
    } finally {
      await prod.close()
    }
  })
})

describe('isenção marcada por engano e desfeita', () => {
  it('em atraso: volta a em atraso, com a mesma tolerância e a mesma cobrança vencida', async () => {
    const com = await criarComunidade(b, 'Igreja Isenta por Engano')
    await b.su.query(
      `update uj.assinaturas set situacao = 'em_atraso', tolerancia_ate = now() + interval '5 days',
              teste_desde = now() - interval '70 days', teste_ate = now() - interval '10 days'
        where comunidade_id = $1`,
      [com],
    )
    const cob = await cobrancaDireta(com, 'vencida', '-10 days')
    const antes = await assinatura(com)

    const marcar = await pedir('PATCH', `/api/v1/plataforma/assinaturas/${com}`, criador, {
      isenta: true,
    })
    expect(marcar.statusCode).toBe(200)
    expect((await assinatura(com)).situacao).toBe('isenta')
    expect(await cobrancas(com)).toMatchObject([
      { id: cob, situacao: 'cancelada', motivo_do_cancelamento: 'isencao' },
    ])
    // Isenta, o ciclo não cobra nem avisa.
    await ciclo()
    expect(await cobrancas(com)).toHaveLength(1)

    const desfazer = await pedir('PATCH', `/api/v1/plataforma/assinaturas/${com}`, criador, {
      isenta: false,
    })
    expect(desfazer.statusCode).toBe(200)
    expect(await assinatura(com)).toEqual(antes)
    expect(await cobrancas(com)).toMatchObject([
      { id: cob, situacao: 'vencida', motivo_do_cancelamento: null },
    ])
  })

  it('em teste com cobrança a vencer: a mesma cobrança volta a ficar em aberto', async () => {
    const com = await criarComunidade(b, 'Igreja em Teste Isenta por Engano')
    const cob = await cobrancaDireta(com, 'pendente', '5 days')
    const antes = await assinatura(com)
    await pedir('PATCH', `/api/v1/plataforma/assinaturas/${com}`, criador, { isenta: true })
    await pedir('PATCH', `/api/v1/plataforma/assinaturas/${com}`, criador, { isenta: false })
    expect(await assinatura(com)).toEqual(antes)
    expect(await cobrancas(com)).toMatchObject([{ id: cob, situacao: 'pendente' }])
  })

  it('a tolerância passou durante a isenção: a antiga fica cancelada e o ciclo cobra de novo, a partir de hoje', async () => {
    const com = await criarComunidade(b, 'Igreja Isenta Tempo Demais')
    await ligarIgreja(com)
    await b.su.query(
      `update uj.assinaturas set situacao = 'em_atraso', tolerancia_ate = now() - interval '1 day'
        where comunidade_id = $1`,
      [com],
    )
    const cob = await cobrancaDireta(com, 'vencida', '-16 days')
    await pedir('PATCH', `/api/v1/plataforma/assinaturas/${com}`, criador, { isenta: true })
    await pedir('PATCH', `/api/v1/plataforma/assinaturas/${com}`, criador, { isenta: false })
    expect((await assinatura(com)).situacao).toBe('em_atraso')
    expect((await cobrancas(com))[0]).toMatchObject({ id: cob, situacao: 'cancelada' })
    const agora = new Date()
    await ciclo(agora)
    const lista = await cobrancas(com)
    expect(lista).toHaveLength(2)
    expect(lista[1]!.situacao).toBe('pendente')
    expect(lista[1]!.vencimento.getTime()).toBe(agora.getTime() + 7 * DIA)
  })
})

describe('fundador, mudança de plano com cobrança em aberto e o e-mail da própria cobrança', () => {
  let com: string
  let email: string

  beforeAll(async () => {
    com = await criarComunidade(b, 'Igreja Fundadora Depois')
    await ligarIgreja(com)
    const admin = await pessoaComSessao(b, app, config, 'Admin Fundadora')
    await vincular(b, admin.id, com, 'admin')
    email = admin.email
    await b.su.query(
      "update uj.assinaturas set teste_ate = now() + interval '3 days' where comunidade_id = $1",
      [com],
    )
  })

  const aberta = async () =>
    (await cobrancas(com)).find((c) => c.situacao === 'pendente' || c.situacao === 'vencida')

  it('o Criador marca fundador (preço travado por 24 meses): a cobrança sai com R$ 100', async () => {
    const r = await pedir('PATCH', `/api/v1/plataforma/assinaturas/${com}`, criador, {
      fundador: true,
    })
    expect(r.statusCode).toBe(200)
    expect(r.json()).toMatchObject({ fundador: true })
    const hoje24 = (
      await b.su.query<{ d: string }>('select uj.preco_travado_a_partir_de_hoje()::text as d')
    ).rows[0]!.d
    expect(await assinatura(com)).toMatchObject({ fundador: true, preco_travado_ate: hoje24 })
    enviados.length = 0
    await ciclo()
    expect(await aberta()).toMatchObject({ valor_centavos: 100_00, plano: 'igreja' })
    expect(emailsPara(email)[0]!.corpo).toContain('R$ 100,00')
  })

  it('mudar o plano com a cobrança a vencer cancela a aberta; a nova sai com o plano e o valor certos', async () => {
    const antiga = (await aberta())!
    await pedir('PATCH', `/api/v1/plataforma/assinaturas/${com}`, criador, {
      plano: 'congregacao',
    })
    expect((await cobrancas(com)).find((c) => c.id === antiga.id)).toMatchObject({
      situacao: 'cancelada',
      motivo_do_cancelamento: 'mudanca',
    })
    await ciclo()
    expect(await aberta()).toMatchObject({ valor_centavos: 100_00, plano: 'congregacao' })

    await pedir('PATCH', `/api/v1/plataforma/assinaturas/${com}`, criador, { fundador: false })
    expect(await assinatura(com)).toMatchObject({ fundador: false, preco_travado_ate: null })
    enviados.length = 0
    await ciclo()
    expect(await aberta()).toMatchObject({ valor_centavos: 119_00, plano: 'congregacao' })
    const corpo = emailsPara(email)[0]!.corpo
    expect(corpo).toContain('plano Congregação, mensal')
    expect(corpo).toContain('R$ 119,00')
  })

  it('cobrança já vencida não é cancelada por mudança', async () => {
    const atual = (await aberta())!
    await b.su.query("update uj.cobrancas set situacao = 'vencida' where id = $1", [atual.id])
    await pedir('PATCH', `/api/v1/plataforma/assinaturas/${com}`, criador, { ciclo: 'anual' })
    expect((await cobrancas(com)).find((c) => c.id === atual.id)!.situacao).toBe('vencida')
  })
})

describe('estado da comunidade: suspensa e em exclusão ficam fora do ciclo', () => {
  it('suspensa: sem cobrança nova, sem vencer, sem só consulta e sem e-mail', async () => {
    const aVencer = await criarComunidade(b, 'Igreja Suspensa com Cobranca')
    await ligarIgreja(aVencer)
    const adminA = await criarConta(b, 'Admin Suspensa A')
    await vincular(b, adminA, aVencer, 'admin')
    const cob = await cobrancaDireta(aVencer, 'pendente', '1 day')
    const semCobranca = await criarComunidade(b, 'Igreja Suspensa sem Cobranca')
    await ligarIgreja(semCobranca)
    await b.su.query(
      "update uj.assinaturas set teste_ate = now() - interval '1 day' where comunidade_id = $1",
      [semCobranca],
    )
    const emAtraso = await criarComunidade(b, 'Igreja Suspensa em Atraso')
    await ligarIgreja(emAtraso)
    await b.su.query(
      `update uj.assinaturas set situacao = 'em_atraso', tolerancia_ate = now() + interval '1 day'
        where comunidade_id = $1`,
      [emAtraso],
    )
    await cobrancaDireta(emAtraso, 'vencida', '-14 days')
    await b.dono.query("update uj.comunidades set estado = 'suspensa' where id = any($1)", [
      [aVencer, semCobranca, emAtraso],
    ])
    enviados.length = 0
    await ciclo(new Date(Date.now() + 30 * DIA))
    expect(await cobrancas(aVencer)).toMatchObject([{ id: cob, situacao: 'pendente' }])
    expect((await assinatura(aVencer)).situacao).toBe('teste')
    expect(await cobrancas(semCobranca)).toEqual([])
    expect((await assinatura(emAtraso)).situacao).toBe('em_atraso')
    const avisos = await b.su.query(
      'select count(*)::int as n from uj.avisos_de_cobranca where cobranca_id = $1',
      [cob],
    )
    expect(avisos.rows[0]).toEqual({ n: 0 })
  })

  it('a exclusão agendada cancela a cobrança aberta; desfazer não a reabre e o ciclo segue a partir do dia', async () => {
    const com = await criarComunidade(b, 'Igreja que Quase Saiu')
    await ligarIgreja(com)
    const admin = await pessoaComSessao(b, app, config, 'Admin que Quase Saiu')
    await vincular(b, admin.id, com, 'admin')
    await b.su.query(
      `update uj.assinaturas set situacao = 'em_atraso', tolerancia_ate = now() + interval '3 days'
        where comunidade_id = $1`,
      [com],
    )
    const antiga = await cobrancaDireta(com, 'vencida', '-12 days')
    const excluir = await pedir('POST', `/api/v1/c/${com}/excluir`, admin, {
      nome: 'Igreja que Quase Saiu',
      confirmo: true,
    })
    expect(excluir.statusCode, excluir.body).toBe(200)
    expect(await cobrancas(com)).toMatchObject([
      { id: antiga, situacao: 'cancelada', motivo_do_cancelamento: 'exclusao' },
    ])
    const painel = (await pedir('GET', '/api/v1/plataforma/assinaturas', criador)).json()
    expect(
      (painel.assinaturas as { comunidade: { id: string } }[]).find((x) => x.comunidade.id === com),
    ).toMatchObject({ comunidade: { estado: 'exclusao_agendada' }, podeSimular: false })
    await ciclo()
    expect(await cobrancas(com)).toHaveLength(1)

    const desfazer = await pedir('POST', `/api/v1/c/${com}/exclusao/desfazer`, admin)
    expect(desfazer.statusCode, desfazer.body).toBe(200)
    expect(await assinatura(com)).toMatchObject({ situacao: 'ativa', tolerancia_ate: null })
    const agora = new Date()
    await ciclo(agora)
    const lista = await cobrancas(com)
    expect(lista).toHaveLength(2)
    expect(lista[0]).toMatchObject({ id: antiga, situacao: 'cancelada' })
    expect(lista[1]!.situacao).toBe('pendente')
    expect(lista[1]!.vencimento.getTime()).toBe(agora.getTime() + 7 * DIA)
  })
})

describe('com a cobrança ligada, o painel pede o autenticador para mudar', () => {
  it('sem a prova: 403 segundo_fator_necessario no PATCH e no simular; a lista continua', async () => {
    const sem = await semProva(criador)
    expect((await pedir('GET', '/api/v1/plataforma/assinaturas', sem)).statusCode).toBe(200)
    const patch = await pedir('PATCH', `/api/v1/plataforma/assinaturas/${comD}`, sem, {
      plano: 'congregacao',
    })
    expect(patch.statusCode).toBe(403)
    expect(patch.json().erro).toBe('segundo_fator_necessario')
    const simular = await pedir(
      'POST',
      `/api/v1/plataforma/assinaturas/${comD}/simular-pagamento`,
      sem,
    )
    expect(simular.statusCode).toBe(403)
    expect(simular.json().erro).toBe('segundo_fator_necessario')
    expect((await assinatura(comD)).plano).toBe('igreja')
    // O banco confere de novo, sem a API.
    await expect(
      b.comoApi(
        { contaId: criador.id },
        "select uj.alterar_assinatura($1, null, null, null, 'congregacao', null)",
        [comD],
      ),
    ).rejects.toThrow(/exclusivo do proprietario/)
    // Com a prova, passa.
    const com = await pedir('PATCH', `/api/v1/plataforma/assinaturas/${comD}`, criador, {
      plano: 'congregacao',
    })
    expect(com.statusCode).toBe(200)
  })
})

describe('desligar e religar', () => {
  let emAtraso: string
  let soLeitura: string
  let adminR: Pessoa
  let cobEmAtraso: string

  beforeAll(async () => {
    emAtraso = await criarComunidade(b, 'Igreja Religada em Atraso')
    adminR = await pessoaComSessao(b, app, config, 'Admin Religada')
    await vincular(b, adminR.id, emAtraso, 'admin')
    await b.su.query(
      `update uj.assinaturas set situacao = 'em_atraso', tolerancia_ate = now() + interval '2 days'
        where comunidade_id = $1`,
      [emAtraso],
    )
    cobEmAtraso = await cobrancaDireta(emAtraso, 'vencida', '-13 days')
    await b.su.query(
      `insert into uj.avisos_de_cobranca (cobranca_id, tipo, conta_id)
       values ($1, 'criada', $2), ($1, 'atraso_1', $2), ($1, 'atraso_7', $2)`,
      [cobEmAtraso, adminR.id],
    )
    soLeitura = await criarComunidade(b, 'Igreja Religada Só Consulta')
    await vincular(b, adminR.id, soLeitura, 'admin')
    await b.su.query(
      `update uj.assinaturas set situacao = 'so_leitura', tolerancia_ate = now() - interval '5 days'
        where comunidade_id = $1`,
      [soLeitura],
    )
    await cobrancaDireta(soLeitura, 'vencida', '-20 days')
  })

  it('desligar registra quem desligou e o papel do banco; não apaga situação; o painel mostra a chave', async () => {
    await b.dono.query(
      'update uj.configuracao_da_cobranca set ativa = false, desligada_por = $1 where id = 1',
      [criador.id],
    )
    const conf = await b.su.query(
      'select desligada_em, desligada_por from uj.configuracao_da_cobranca',
    )
    expect(conf.rows[0]).toMatchObject({
      desligada_em: expect.any(Date),
      desligada_por: criador.id,
    })
    const aud = await b.su.query(
      "select conta_id, detalhes from uj.auditoria where acao = 'plataforma.cobranca_desligada'",
    )
    expect(aud.rows).toEqual([
      {
        conta_id: criador.id,
        detalhes: expect.objectContaining({
          antes: true,
          depois: false,
          papel: expect.any(String),
        }),
      },
    ])
    expect((await assinatura(soLeitura)).situacao).toBe('so_leitura')
    expect((await pedir('GET', `/api/v1/c/${soLeitura}`, adminR)).json().soLeitura).toBe(false)
    expect(
      (await pedir('GET', '/api/v1/plataforma/assinaturas', criador)).json().cobrancaAtiva,
    ).toBe(false)
  })

  it('religar: em atraso ganha 15 dias a partir de agora, só consulta volta a em atraso, os avisos recomeçam do dia 1; só o piloto vira fundador', async () => {
    const duranteAPausa = await criarComunidade(b, 'Igreja da Pausa')
    const pilotoDaPausa = await criarComunidade(b, 'Igreja Piloto da Pausa')
    await b.su.query('update uj.assinaturas set piloto = true where comunidade_id = $1', [
      pilotoDaPausa,
    ])
    const antes = Date.now()
    await ligar(criador.id)
    for (const com of [emAtraso, soLeitura]) {
      const a = await assinatura(com)
      expect(a.situacao).toBe('em_atraso')
      expect(a.tolerancia_ate!.getTime()).toBeGreaterThanOrEqual(antes + 15 * DIA - 60_000)
    }
    expect(await assinatura(duranteAPausa)).toMatchObject({ fundador: false })
    expect(await assinatura(pilotoDaPausa)).toMatchObject({
      fundador: true,
      preco_travado_ate: expect.any(String),
    })
    const marcas = await b.su.query<{ tipo: string }>(
      'select tipo from uj.avisos_de_cobranca where cobranca_id = $1',
      [cobEmAtraso],
    )
    expect(marcas.rows.map((r) => r.tipo)).toEqual(['criada'])

    enviados.length = 0
    await ciclo(new Date(Date.now() + DIA + 60_000))
    const tipos = (
      await b.su.query<{ tipo: string }>(
        'select tipo from uj.avisos_de_cobranca where cobranca_id = $1 order by tipo',
        [cobEmAtraso],
      )
    ).rows.map((r) => r.tipo)
    expect(tipos).toEqual(['atraso_1', 'criada'])
    expect(
      emailsPara(adminR.email).some((m) => m.corpo.includes('ainda não aparece como paga')),
    ).toBe(true)
  })
})

describe('e-mail por administrador', () => {
  it('o envio ao segundo admin falha: o primeiro não recebe de novo, o segundo recebe no dia seguinte', async () => {
    const com = await criarComunidade(b, 'Igreja de Dois Admins')
    await ligarIgreja(com)
    const primeiro = await pessoaComSessao(b, app, config, 'Primeiro Admin')
    const segundo = await pessoaComSessao(b, app, config, 'Segundo Admin')
    await vincular(b, primeiro.id, com, 'admin')
    await vincular(b, segundo.id, com, 'admin')
    await b.su.query(
      "update uj.assinaturas set teste_ate = now() + interval '2 days' where comunidade_id = $1",
      [com],
    )
    const recebidos: Mensagem[] = []
    const comFalha: Correio = {
      modo: 'arquivo',
      async enviar(m) {
        if (m.para === segundo.email) throw new Error('caixa do segundo admin indisponível')
        recebidos.push(m)
      },
    }
    const r = await executarCicloDeCobranca(b.dono, { correio: comFalha, config })
    expect(r).toMatchObject({ falhas_de_email: expect.any(Number) })
    expect(recebidos.filter((m) => m.para === primeiro.email)).toHaveLength(1)

    enviados.length = 0
    await ciclo()
    expect(emailsPara(primeiro.email)).toEqual([])
    expect(emailsPara(segundo.email)).toHaveLength(1)
    const marcas = await b.su.query(
      `select count(*)::int as n from uj.avisos_de_cobranca v join uj.cobrancas c on c.id = v.cobranca_id
        where c.comunidade_id = $1 and v.tipo = 'criada'`,
      [com],
    )
    expect(marcas.rows[0]).toEqual({ n: 2 })

    // O painel conta o envio (D120): o tipo, o primeiro envio e quantos admins, sem endereço.
    const painel = (await pedir('GET', '/api/v1/plataforma/assinaturas', criador)).json()
    const linha = painel.assinaturas.find(
      (a: { comunidade: { id: string } }) => a.comunidade.id === com,
    )
    expect(linha).toMatchObject({
      cobrancaLigadaEm: expect.any(String),
      cobrancaLigadaPor: 'Criador da Cobranca',
      envios: [{ tipo: 'criada', enviadoEm: expect.any(String), administradores: 2 }],
    })
    expect(JSON.stringify(linha)).not.toContain(primeiro.email)
  })
})

describe('aviso que chegou antes da cobrança', () => {
  it('desconhecida da primeira vez; reenviado depois que a cobrança existe, paga (e só uma vez)', async () => {
    const com = await criarComunidade(b, 'Igreja do Aviso Adiantado')
    const primeiro = await aviso({
      id: 'av-adiantado',
      tipo: 'pagamento_confirmado',
      cobranca: 'sim_tardia',
    })
    expect(primeiro.json()).toEqual({ ok: true, resultado: 'desconhecida' })
    await b.su.query(
      `insert into uj.cobrancas (comunidade_id, plano, valor_centavos, ciclo, vencimento,
                                 id_externo, link)
       values ($1, 'igreja', 14900, 'mensal', now() + interval '3 days', 'sim_tardia',
               'http://localhost/pagar/y')`,
      [com],
    )
    const deNovo = await aviso({
      id: 'av-adiantado',
      tipo: 'pagamento_confirmado',
      cobranca: 'sim_tardia',
    })
    expect(deNovo.json()).toEqual({ ok: true, resultado: 'pago' })
    expect((await assinatura(com)).situacao).toBe('ativa')
    const terceiro = await aviso({
      id: 'av-adiantado',
      tipo: 'pagamento_confirmado',
      cobranca: 'sim_tardia',
    })
    expect(terceiro.json()).toEqual({ ok: true, resultado: 'repetido' })
  })
})
