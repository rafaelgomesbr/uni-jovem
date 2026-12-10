import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import type { Correio, Mensagem } from '../../src/correio/correio.ts'
import { DIAS_DE_TESTE_NO_SITE } from '../../src/publico/paginaInicial.ts'
import { criarServidor } from '../../src/servidor.ts'
import { novoBanco, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, SENHA_PADRAO, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Acesso por pedido (ADR 0013): a conta comum não cria comunidade; a igreja pede acesso pelo app
 * ou pelo site; a fila é só do Criador; atender cria a comunidade com o convite de administrador;
 * o pedido some com a conta, entra na cópia dos dados e vence em 12 meses.
 */

const SUPORTE = 'suporte@exemplo.test'
const config = carregarConfig(envDeTeste({ SUPORTE_EMAIL: SUPORTE }))
const caixa: Mensagem[] = []
const correio: Correio = {
  modo: 'arquivo',
  async enviar(m) {
    caixa.push(m)
  },
}

let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let criador: Pessoa

type Metodo = 'GET' | 'POST' | 'PATCH' | 'DELETE'
const req = (metodo: Metodo, url: string, p: Pessoa | null, corpo?: object) =>
  app.inject({
    method: metodo,
    url,
    ...(p ? { headers: p.auth } : {}),
    ...(corpo ? { payload: corpo } : {}),
  })

const formulario = (campos: Record<string, string>) =>
  app.inject({
    method: 'POST',
    url: '/pedir-acesso',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    payload: new URLSearchParams(campos).toString(),
  })

const doSite = (email: string, extra: Record<string, string> = {}) => ({
  nome: 'Marta Lima',
  email,
  igreja: 'Igreja do Site',
  cidade: 'Recife, PE',
  ...extra,
})

const linhas = async (sql: string, params: unknown[] = []) => (await b.su.query(sql, params)).rows

beforeAll(async () => {
  b = await novoBanco()
  app = criarServidor(config, { api: b.api, auth: b.auth, correio, fatorDeLimitePorIp: 100 })
  await app.ready()
  criador = await pessoaComSessao(b, app, config, 'Criador', { criador: true })
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('quem cria comunidade (ADR 0013)', () => {
  it('a conta comum não cria e recebe o caminho do pedido de acesso', async () => {
    const ana = await pessoaComSessao(b, app, config, 'Ana Cria')
    await b.su.query("update uj.contas set faixa_etaria = '18_mais' where id = $1", [ana.id])
    const r = await req('POST', '/api/v1/comunidades', ana, {
      nome: 'Igreja da Ana',
      cor: '#5B4BDB',
      aceiteDoTermoDoAdmin: true,
      consentimentoFe: true,
    })
    expect(r.statusCode).toBe(403)
    expect(r.json().erro).toBe('criacao_nao_habilitada')
    expect(r.json().mensagem).toContain('Levar para a minha igreja')
    expect(await linhas("select 1 from uj.comunidades where nome = 'Igreja da Ana'")).toEqual([])
  })
})

describe('pedido de acesso pelo app', () => {
  it('pede, acompanha, repetir não duplica nem avisa de novo, e só a própria pessoa cancela', async () => {
    const bia = await pessoaComSessao(b, app, config, 'Bia Pede')
    const outra = await pessoaComSessao(b, app, config, 'Outra Conta')
    expect((await req('GET', '/api/v1/eu/pedido-de-acesso', bia)).json()).toEqual({ pedido: null })

    const antes = caixa.length
    const r = await req('POST', '/api/v1/eu/pedido-de-acesso', bia, {
      igreja: '  Igreja Central  ',
      cidade: 'Campinas, SP',
      whatsapp: '(19) 91234-5678',
      recado: 'Somos 80 jovens e 6 anciãos.',
    })
    expect(r.statusCode).toBe(201)
    const pedido = r.json().pedido
    expect(pedido).toEqual({
      id: expect.any(String),
      igreja: 'Igreja Central',
      cidade: 'Campinas, SP',
      estado: 'novo',
      criadoEm: expect.any(String),
    })
    await app.emAndamento()
    // O aviso vai só para o suporte e não leva dado de quem pediu.
    expect(caixa.length).toBe(antes + 1)
    const aviso = caixa.at(-1)!
    expect(aviso.para).toBe(SUPORTE)
    for (const dado of ['Igreja Central', 'Bia', bia.email, 'Campinas', '80 jovens', '91234']) {
      expect(`${aviso.assunto}\n${aviso.corpo}`).not.toContain(dado)
    }

    const gravado = await linhas('select * from uj.pedidos_de_acesso where id = $1', [pedido.id])
    expect(gravado[0]).toMatchObject({
      origem: 'app',
      conta_id: bia.id,
      nome: 'Bia Pede',
      email: bia.email,
      whatsapp: '+5519912345678',
      recado: 'Somos 80 jovens e 6 anciãos.',
      estado: 'novo',
    })
    // A auditoria registra o pedido sem conteúdo.
    const auditoria = await linhas(
      "select detalhes from uj.auditoria where acao = 'acesso.pedido' and recurso_id = $1",
      [pedido.id],
    )
    expect(auditoria).toEqual([{ detalhes: { origem: 'app' } }])

    const repetido = await req('POST', '/api/v1/eu/pedido-de-acesso', bia, {
      igreja: 'Igreja Central de novo',
      cidade: 'Campinas, SP',
    })
    expect(repetido.statusCode).toBe(200)
    expect(repetido.json().pedido.id).toBe(pedido.id)
    await app.emAndamento()
    expect(caixa.length).toBe(antes + 1)

    expect((await req('GET', '/api/v1/eu/pedido-de-acesso', outra)).json().pedido).toBeNull()
    const alheio = await req('DELETE', `/api/v1/eu/pedido-de-acesso/${pedido.id}`, outra)
    expect(alheio.statusCode).toBe(404)
    expect((await req('DELETE', `/api/v1/eu/pedido-de-acesso/${pedido.id}`, bia)).statusCode).toBe(
      200,
    )
    expect((await req('GET', '/api/v1/eu/pedido-de-acesso', bia)).json().pedido).toBeNull()
  })

  it('recusa WhatsApp inválido, campos curtos e quem não tem sessão', async () => {
    const caio = await pessoaComSessao(b, app, config, 'Caio Erra')
    const corpo = { igreja: 'Igreja X', cidade: 'Natal, RN' }
    const telefone = await req('POST', '/api/v1/eu/pedido-de-acesso', caio, {
      ...corpo,
      whatsapp: '123',
    })
    expect(telefone.statusCode).toBe(422)
    expect(telefone.json().erro).toBe('whatsapp_invalido')
    const curto = await req('POST', '/api/v1/eu/pedido-de-acesso', caio, { ...corpo, igreja: 'X' })
    expect(curto.statusCode).toBe(400)
    expect((await req('POST', '/api/v1/eu/pedido-de-acesso', null, corpo)).statusCode).toBe(401)
    expect((await req('GET', '/api/v1/eu/pedido-de-acesso', null)).statusCode).toBe(401)
    expect(
      await linhas('select 1 from uj.pedidos_de_acesso where conta_id = $1', [caio.id]),
    ).toEqual([])
  })
})

describe('pedido de acesso pelo site', () => {
  it('a página inicial pede acesso, mostra os planos e não manda criar comunidade', async () => {
    const r = await app.inject({ method: 'GET', url: '/' })
    expect(r.statusCode).toBe(200)
    expect(r.body).toContain('Pedir acesso para a minha igreja')
    expect(r.body).toContain('action="/pedir-acesso"')
    expect(r.body).toContain('R$ 149 por mês')
    expect(r.body).toContain('R$ 1.200 por ano')
    expect(r.body).toContain(`${DIAS_DE_TESTE_NO_SITE} dias para testar`)
    expect(r.body).not.toContain('crie uma comunidade')
    // O número de dias da página é o do banco.
    const dias = await linhas('select uj.dias_de_teste(false) as dias')
    expect(dias[0].dias).toBe(DIAS_DE_TESTE_NO_SITE)
    const direto = await app.inject({ method: 'GET', url: '/pedir-acesso' })
    expect(direto.statusCode).toBe(200)
    expect(direto.body).toContain('action="/pedir-acesso"')
    expect(direto.body).toContain('noindex')
  })

  it('grava o pedido, responde igual ao repetido sem duplicar e ignora o robô', async () => {
    const antes = caixa.length
    const r = await formulario(
      doSite('Marta@Exemplo.Test', { whatsapp: '81 91234-5678', recado: 'Recado só do site.' }),
    )
    expect(r.statusCode).toBe(200)
    expect(r.body).toContain('Recebemos o seu pedido')
    const gravado = await linhas(
      "select * from uj.pedidos_de_acesso where email = 'marta@exemplo.test'",
    )
    expect(gravado).toHaveLength(1)
    expect(gravado[0]).toMatchObject({
      origem: 'site',
      conta_id: null,
      nome: 'Marta Lima',
      igreja: 'Igreja do Site',
      whatsapp: '+5581912345678',
      idioma: 'pt-BR',
      estado: 'novo',
    })
    await app.emAndamento()
    expect(caixa.length).toBe(antes + 1)
    expect(caixa.at(-1)!.para).toBe(SUPORTE)
    expect(caixa.at(-1)!.corpo).not.toContain('Recado só do site')
    expect(caixa.at(-1)!.corpo).not.toContain('marta')

    const repetido = await formulario(doSite('marta@exemplo.test'))
    expect(repetido.statusCode).toBe(200)
    expect(repetido.body).toContain('Recebemos o seu pedido')
    expect(
      await linhas("select 1 from uj.pedidos_de_acesso where email = 'marta@exemplo.test'"),
    ).toHaveLength(1)
    await app.emAndamento()
    expect(caixa.length).toBe(antes + 1)

    const robo = await formulario(doSite('robo@exemplo.test', { site: 'http://spam.test' }))
    expect(robo.statusCode).toBe(200)
    expect(
      await linhas("select 1 from uj.pedidos_de_acesso where email = 'robo@exemplo.test'"),
    ).toEqual([])
  })

  it('erro volta com o que a pessoa digitou e a explicação', async () => {
    const r = await formulario(doSite('sem-arroba', { igreja: 'Igreja <b>da</b> Vila' }))
    expect(r.statusCode).toBe(400)
    expect(r.body).toContain('O e-mail não parece válido.')
    expect(r.body).toContain('value="Igreja &lt;b&gt;da&lt;/b&gt; Vila"')
    expect(r.body).not.toContain('<b>da</b>')
    const telefone = await formulario(doSite('tel@exemplo.test', { whatsapp: '12' }))
    expect(telefone.statusCode).toBe(400)
    const longo = await formulario(doSite('longo@exemplo.test', { recado: 'x'.repeat(501) }))
    expect(longo.statusCode).toBe(400)
    expect(
      await linhas(
        "select 1 from uj.pedidos_de_acesso where email in ('tel@exemplo.test', 'longo@exemplo.test')",
      ),
    ).toEqual([])
  })

  it('em inglês, a página e a resposta saem em inglês e o idioma fica no pedido', async () => {
    const pagina = await app.inject({
      method: 'GET',
      url: '/',
      headers: { 'accept-language': 'en' },
    })
    expect(pagina.body).toContain('Ask for access for my church')
    const r = await app.inject({
      method: 'POST',
      url: '/pedir-acesso',
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        'accept-language': 'en',
      },
      payload: new URLSearchParams(doSite('john@exemplo.test')).toString(),
    })
    expect(r.body).toContain('We got your request')
    expect(
      await linhas("select idioma from uj.pedidos_de_acesso where email = 'john@exemplo.test'"),
    ).toEqual([{ idioma: 'en' }])
  })
})

describe('fila do Criador', () => {
  it('só o Criador lê e decide; o papel da API não alcança a tabela', async () => {
    const dani = await pessoaComSessao(b, app, config, 'Dani Curiosa')
    await formulario(doSite('fila@exemplo.test'))
    const negado = await req('GET', '/api/v1/plataforma/pedidos-de-acesso', dani)
    expect(negado.statusCode).toBe(403)
    expect((await req('GET', '/api/v1/plataforma/pedidos-de-acesso', null)).statusCode).toBe(401)
    await expect(
      b.comoApi({ contaId: dani.id }, 'select id from uj.pedidos_de_acesso'),
    ).rejects.toMatchObject({ code: '42501' })
    expect(
      await b.comoApi(
        { contaId: dani.id },
        'select id from uj.pedidos_de_acesso_da_plataforma(null, null)',
      ),
    ).toEqual([])
    const alvo = await linhas(
      "select id from uj.pedidos_de_acesso where email = 'fila@exemplo.test'",
    )
    await expect(
      b.comoApi({ contaId: dani.id }, 'select uj.decidir_pedido_de_acesso($1, $2, null, null)', [
        alvo[0].id,
        'recusado',
      ]),
    ).rejects.toMatchObject({ code: '42501' })
    const patch = await req('PATCH', `/api/v1/plataforma/pedidos-de-acesso/${alvo[0].id}`, dani, {
      estado: 'recusado',
    })
    expect(patch.statusCode).toBe(403)

    const fila = await req('GET', '/api/v1/plataforma/pedidos-de-acesso', criador)
    expect(fila.statusCode).toBe(200)
    const item = fila.json().pedidos.find((p: { email: string }) => p.email === 'fila@exemplo.test')
    expect(item).toMatchObject({
      origem: 'site',
      nome: 'Marta Lima',
      igreja: 'Igreja do Site',
      cidade: 'Recife, PE',
      estado: 'novo',
      anotacao: null,
      comunidade: null,
      temConta: false,
    })
  })

  it('em conversa, não seguir e reabrir; a anotação nunca chega a quem pediu', async () => {
    const eva = await pessoaComSessao(b, app, config, 'Eva Espera')
    const pedido = (
      await req('POST', '/api/v1/eu/pedido-de-acesso', eva, {
        igreja: 'Igreja da Eva',
        cidade: 'Belém, PA',
      })
    ).json().pedido
    const rota = `/api/v1/plataforma/pedidos-de-acesso/${pedido.id}`
    const conversa = await req('PATCH', rota, criador, {
      estado: 'em_conversa',
      anotacao: 'Ligar na quinta para o pastor.',
    })
    expect(conversa.statusCode).toBe(200)
    const visto = await req('GET', '/api/v1/eu/pedido-de-acesso', eva)
    expect(visto.json().pedido.estado).toBe('em_conversa')
    expect(visto.body).not.toContain('Ligar na quinta')
    expect(visto.json().pedido).not.toHaveProperty('anotacao')
    const naFila = (await req('GET', '/api/v1/plataforma/pedidos-de-acesso', criador))
      .json()
      .pedidos.find((p: { id: string }) => p.id === pedido.id)
    expect(naFila).toMatchObject({ anotacao: 'Ligar na quinta para o pastor.', temConta: true })

    expect((await req('PATCH', rota, criador, { estado: 'recusado' })).statusCode).toBe(200)
    expect((await req('GET', '/api/v1/eu/pedido-de-acesso', eva)).json().pedido.estado).toBe(
      'recusado',
    )
    // Pedido encerrado não é mais cancelável por quem pediu, mas ela pode pedir de novo.
    expect((await req('DELETE', `/api/v1/eu/pedido-de-acesso/${pedido.id}`, eva)).statusCode).toBe(
      404,
    )
    const novo = await req('POST', '/api/v1/eu/pedido-de-acesso', eva, {
      igreja: 'Igreja da Eva',
      cidade: 'Belém, PA',
    })
    expect(novo.statusCode).toBe(201)
    expect(novo.json().pedido.id).not.toBe(pedido.id)
    // Reabrir o antigo com outro em aberto: recusa clara, nada muda.
    const reabrir = await req('PATCH', rota, criador, { estado: 'em_conversa' })
    expect(reabrir.statusCode).toBe(409)
    expect(reabrir.json().erro).toBe('pedido_em_aberto')

    const inexistente = await req(
      'PATCH',
      '/api/v1/plataforma/pedidos-de-acesso/018f0000-0000-7000-8000-000000000000',
      criador,
      { estado: 'recusado' },
    )
    expect(inexistente.statusCode).toBe(404)
    // Atender não passa pelo PATCH (tem rota própria, que cria a comunidade).
    expect((await req('PATCH', rota, criador, { estado: 'atendido' })).statusCode).toBe(400)
    // A auditoria da plataforma guarda a decisão sem a anotação.
    const auditoria = await linhas(
      "select detalhes from uj.auditoria where acao = 'plataforma.pedido_de_acesso_decidido' and recurso_id = $1 order by id",
      [pedido.id],
    )
    expect(auditoria).toEqual([
      { detalhes: { estado: 'em_conversa' } },
      { detalhes: { estado: 'recusado' } },
    ])
  })

  it('atender cria a comunidade com o convite de admin, manda o e-mail e não repete', async () => {
    const fabio = await pessoaComSessao(b, app, config, 'Fabio Pastor')
    const pedido = (
      await req('POST', '/api/v1/eu/pedido-de-acesso', fabio, {
        igreja: 'Igreja do Fabio',
        cidade: 'Curitiba, PR',
      })
    ).json().pedido
    await app.emAndamento()
    const antes = caixa.length
    const rota = `/api/v1/plataforma/pedidos-de-acesso/${pedido.id}`
    const negado = await req('POST', `${rota}/atender`, fabio, { nome: 'Igreja do Fabio' })
    expect(negado.statusCode).toBe(403)

    const r = await req('POST', `${rota}/atender`, criador, {
      nome: 'Igreja do Fabio',
      anotacao: 'Fechado por telefone.',
    })
    expect(r.statusCode).toBe(200)
    const { comunidade, convite, emailEnviado } = r.json()
    expect(emailEnviado).toBe(true)
    expect(convite.link).toContain('/convite')

    const criada = await linhas(
      'select nome, verificacao, estado from uj.comunidades where id = $1',
      [comunidade.id],
    )
    expect(criada).toEqual([
      { nome: 'Igreja do Fabio', verificacao: 'verificada', estado: 'ativa' },
    ])
    const convites = await linhas(
      'select papel, email_destino from uj.convites where comunidade_id = $1',
      [comunidade.id],
    )
    expect(convites).toEqual([{ papel: 'admin', email_destino: fabio.email }])
    // A comunidade nasce em teste. Com a cobrança desligada, o prazo só começa a contar quando o
    // dono ligar (migração 0040).
    const assinatura = await linhas(
      'select situacao, teste_ate from uj.assinaturas where comunidade_id = $1',
      [comunidade.id],
    )
    expect(assinatura).toEqual([{ situacao: 'teste', teste_ate: null }])

    await app.emAndamento()
    expect(caixa.length).toBe(antes + 1)
    expect(caixa.at(-1)!.para).toBe(fabio.email)
    expect(caixa.at(-1)!.corpo).toContain(convite.link)

    const visto = (await req('GET', '/api/v1/eu/pedido-de-acesso', fabio)).json().pedido
    expect(visto.estado).toBe('atendido')
    const naFila = (
      await req('GET', '/api/v1/plataforma/pedidos-de-acesso?estado=atendido', criador)
    )
      .json()
      .pedidos.find((p: { id: string }) => p.id === pedido.id)
    expect(naFila).toMatchObject({
      estado: 'atendido',
      anotacao: 'Fechado por telefone.',
      comunidade: { id: comunidade.id, nome: 'Igreja do Fabio' },
    })

    // Atender de novo não cria outra comunidade; pedido atendido não muda mais.
    const deNovo = await req('POST', `${rota}/atender`, criador, { nome: 'Igreja do Fabio' })
    expect(deNovo.statusCode).toBe(409)
    expect(deNovo.json().erro).toBe('pedido_ja_atendido')
    expect(
      await linhas("select 1 from uj.comunidades where nome = 'Igreja do Fabio'"),
    ).toHaveLength(1)
    const mudar = await req('PATCH', rota, criador, { estado: 'recusado' })
    expect(mudar.statusCode).toBe(409)
  })
})

describe('dado pessoal do pedido de acesso', () => {
  it('a cópia dos dados leva o pedido sem a anotação, e excluir a conta apaga o pedido', async () => {
    const gil = await pessoaComSessao(b, app, config, 'Gil Sai')
    const pedido = (
      await req('POST', '/api/v1/eu/pedido-de-acesso', gil, {
        igreja: 'Igreja do Gil',
        cidade: 'Manaus, AM',
        recado: 'Recado do Gil.',
      })
    ).json().pedido
    await req('PATCH', `/api/v1/plataforma/pedidos-de-acesso/${pedido.id}`, criador, {
      estado: 'em_conversa',
      anotacao: 'Anotação interna.',
    })
    const copia = await req('GET', '/api/v1/eu/exportar', gil)
    expect(copia.json().pedidosDeAcesso).toEqual([
      expect.objectContaining({
        igreja: 'Igreja do Gil',
        cidade: 'Manaus, AM',
        recado: 'Recado do Gil.',
        estado: 'em_conversa',
      }),
    ])
    expect(copia.body).not.toContain('Anotação interna')

    const excluir = await req('POST', '/api/v1/eu/excluir-conta', gil, { senha: SENHA_PADRAO })
    expect(excluir.statusCode).toBe(200)
    expect(await linhas('select 1 from uj.pedidos_de_acesso where id = $1', [pedido.id])).toEqual(
      [],
    )
  })

  it('a retenção apaga o pedido 12 meses depois de encerrado (ou de criado, sem resposta)', async () => {
    await formulario(doSite('velho@exemplo.test'))
    await formulario(doSite('encerrado@exemplo.test'))
    await formulario(doSite('recente@exemplo.test'))
    await b.su.query(
      "update uj.pedidos_de_acesso set criado_em = now() - interval '13 months' where email = 'velho@exemplo.test'",
    )
    await b.su.query(
      `update uj.pedidos_de_acesso
          set criado_em = now() - interval '20 months', estado = 'recusado',
              decidido_em = now() - interval '13 months'
        where email = 'encerrado@exemplo.test'`,
    )
    const r = await linhas('select uj.retencao_da_abertura() as r')
    expect(r[0].r.pedidos_de_acesso_apagados).toBe(2)
    const restam = await linhas(
      "select email from uj.pedidos_de_acesso where email in ('velho@exemplo.test', 'encerrado@exemplo.test', 'recente@exemplo.test')",
    )
    expect(restam).toEqual([{ email: 'recente@exemplo.test' }])
  })
})
