import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import type { Correio, Mensagem } from '../../src/correio/correio.ts'
import { TrabalhadorDePush } from '../../src/notificacoes/trabalhador.ts'
import { transporteEmArquivo, type MensagemPush } from '../../src/notificacoes/transportes.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * F25-E02 (D102, migração 0044): o servidor fala o idioma de quem recebe.
 *
 * - Push: o da conta; sem escolha na conta, o do aparelho (gravado do `Accept-Language` no
 *   registro do token); sem nenhum, português. O texto continua genérico.
 * - Caixa do sino: no idioma do app (`Accept-Language`).
 * - E-mail: o da conta; sem escolha, o do pedido.
 * - Página aberta do evento: o do navegador, com o que a organização escreveu intacto.
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let org: Pessoa
const p: Record<string, Pessoa> = {}
let pasta: string
let arquivo: string
let trabalhador: TrabalhadorDePush
const caixaDeEmail: Mensagem[] = []
const correio: Correio = {
  modo: 'arquivo',
  async enviar(m) {
    caixaDeEmail.push(m)
  },
}

type Metodo = 'GET' | 'POST' | 'PUT'
const req = (
  metodo: Metodo,
  url: string,
  quem: Pessoa,
  corpo?: object,
  cabecalhos: Record<string, string> = {},
) =>
  app.inject({
    method: metodo,
    url,
    headers: { ...quem.auth, ...cabecalhos },
    ...(corpo ? { payload: corpo } : {}),
  })

async function enviados(): Promise<(MensagemPush & { token: string })[]> {
  await trabalhador.processarUmaVez()
  try {
    return (await readFile(arquivo, 'utf8'))
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l) as MensagemPush & { token: string })
  } catch {
    return []
  }
}

const TOKEN = {
  ingles: 'fcm-token-da-conta-em-ingles-01',
  espanholNoAparelho: 'fcm-token-do-aparelho-em-es-01',
  semNada: 'fcm-token-sem-idioma-nenhum-01',
  contaPtAparelhoEs: 'fcm-token-conta-pt-aparelho-es1',
}

beforeAll(async () => {
  b = await novoBanco()
  app = criarServidor(config, { api: b.api, auth: b.auth, correio, fatorDeLimitePorIp: 100 })
  await app.ready()
  com = await criarComunidade(b, 'Igreja Central')
  org = await pessoaComSessao(b, app, config, 'Organizadora')
  await vincular(b, org.id, com, 'admin')
  for (const nome of ['Ingles', 'Espanhol', 'Nada', 'Portugues']) {
    p[nome] = await pessoaComSessao(b, app, config, nome)
    await vincular(b, p[nome].id, com, 'membro')
  }
  await b.su.query(`update uj.contas set idioma = 'en' where id = $1`, [p['Ingles']!.id])
  await b.su.query(`update uj.contas set idioma = 'pt-BR' where id = $1`, [p['Portugues']!.id])
  pasta = await mkdtemp(join(tmpdir(), 'uj-push-idioma-'))
  arquivo = join(pasta, 'push.jsonl')
  trabalhador = new TrabalhadorDePush(b.auth, transporteEmArquivo(arquivo))
  const registrar = (quem: Pessoa, token: string, idioma?: string) =>
    req(
      'PUT',
      '/api/v1/eu/notificacoes/aparelho',
      quem,
      { plataforma: 'android', token },
      idioma ? { 'accept-language': idioma } : {},
    )
  expect((await registrar(p['Ingles']!, TOKEN.ingles, 'pt-BR')).statusCode).toBe(200)
  expect(
    (await registrar(p['Espanhol']!, TOKEN.espanholNoAparelho, 'es-MX,es;q=0.9')).statusCode,
  ).toBe(200)
  expect((await registrar(p['Nada']!, TOKEN.semNada)).statusCode).toBe(200)
  expect((await registrar(p['Portugues']!, TOKEN.contaPtAparelhoEs, 'es')).statusCode).toBe(200)
})

afterAll(async () => {
  await trabalhador.parar()
  await app.close()
  await b.encerrar()
  await rm(pasta, { recursive: true, force: true })
})

beforeEach(async () => {
  await rm(arquivo, { force: true })
})

describe('push no idioma de quem recebe', () => {
  it('conta em inglês, aparelho em espanhol, nada escolhido e conta em português', async () => {
    const r = await req('POST', `/api/v1/c/${com}/avisos`, org, {
      titulo: 'Oração pela saúde da Maria',
      texto: 'Texto sigiloso do aviso',
      publicar: true,
    })
    expect(r.statusCode).toBe(200)
    // O transporte em arquivo só guarda o fim do token.
    const lidos = new Map((await enviados()).map((m) => [m.token, m]))
    const porToken = { get: (token: string) => lidos.get(`…${token.slice(-6)}`) }
    expect(lidos.size).toBe(4)

    // A escolha da conta vale mais que o idioma do aparelho.
    expect(porToken.get(TOKEN.ingles)).toMatchObject({
      titulo: 'New announcement',
      corpo: 'There is a new announcement in your community. Open the app to read it.',
    })
    // Conta seguindo o celular: vale o idioma do aparelho.
    expect(porToken.get(TOKEN.espanholNoAparelho)).toMatchObject({
      titulo: 'Nuevo aviso',
      corpo: 'Hay un aviso nuevo en tu comunidad. Abre la app para leerlo.',
    })
    // Sem idioma em lugar nenhum: português, como sempre.
    expect(porToken.get(TOKEN.semNada)).toMatchObject({
      titulo: 'Novo aviso',
      corpo: 'Há um aviso novo na sua comunidade. Abra o app para ler.',
    })
    expect(porToken.get(TOKEN.contaPtAparelhoEs)?.titulo).toBe('Novo aviso')
    // O texto continua genérico em todos os idiomas: nada do aviso vai ao aparelho.
    for (const m of lidos.values()) {
      expect(JSON.stringify(m)).not.toMatch(/Oração|Maria|sigiloso/)
    }
  })

  it('o banco grava em português; a tradução é só na saída', async () => {
    const { rows } = await b.su.query<{ titulo: string; idioma: string | null }>(
      `select n.titulo, a.idioma from uj.notificacoes n
         join uj.aparelhos_push a on a.conta_id = n.conta_id
        where n.conta_id = $1`,
      [p['Espanhol']!.id],
    )
    expect(rows[0]).toEqual({ titulo: 'Novo aviso', idioma: 'es' })
  })

  it('navegador num idioma que o app não tem: o aparelho fica em português', async () => {
    const r = await req(
      'PUT',
      '/api/v1/eu/notificacoes/aparelho',
      p['Nada']!,
      { plataforma: 'android', token: TOKEN.semNada },
      { 'accept-language': 'fr-FR,de;q=0.8' },
    )
    expect(r.statusCode).toBe(200)
    const { rows } = await b.su.query<{ idioma: string | null }>(
      'select idioma from uj.aparelhos_push where token = $1',
      [TOKEN.semNada],
    )
    // Nenhum idioma conhecido no cabeçalho: o app usaria português, e é o que fica.
    expect(rows[0]!.idioma).toBe('pt-BR')
  })
})

describe('caixa do sino no idioma do app', () => {
  it('o mesmo aviso aparece em inglês, espanhol ou português conforme o Accept-Language', async () => {
    const caixa = async (idioma: string) =>
      (
        await req('GET', '/api/v1/eu/notificacoes/caixa', p['Nada']!, undefined, {
          'accept-language': idioma,
        })
      ).json().notificacoes as { titulo: string; texto: string; assunto: string | null }[]
    expect((await caixa('en'))[0]).toMatchObject({
      titulo: 'New announcement',
      // O assunto (título real do aviso, D66) é o que a organização escreveu: não muda.
      assunto: 'Oração pela saúde da Maria',
    })
    expect((await caixa('es-AR'))[0]!.titulo).toBe('Nuevo aviso')
    expect((await caixa('pt-BR'))[0]!.titulo).toBe('Novo aviso')
    const lista = await req('GET', `/api/v1/c/${com}/notificacoes`, p['Nada']!, undefined, {
      'accept-language': 'es',
    })
    expect(lista.json().notificacoes[0].titulo).toBe('Nuevo aviso')
  })
})

describe('e-mail no idioma da conta ou do pedido', () => {
  const recuperar = (email: string, idioma?: string) =>
    app.inject({
      method: 'POST',
      url: '/api/auth/recuperar',
      headers: idioma ? { 'accept-language': idioma } : {},
      payload: { email },
    })

  it('a conta em inglês recebe em inglês, mesmo com o navegador em espanhol', async () => {
    caixaDeEmail.length = 0
    expect((await recuperar(p['Ingles']!.email, 'es')).statusCode).toBe(202)
    await app.emAndamento()
    const m = caixaDeEmail.at(-1)!
    expect(m.para).toBe(p['Ingles']!.email)
    expect(m.assunto).toBe('Reset your Uni Jovem password')
    expect(m.corpo).toContain('To create a new password, open this link within')
    expect(m.corpo).toContain('/redefinir-senha#t=')
    expect(m.corpo).not.toMatch(/—|–/)
  })

  it('a conta que segue o celular recebe no idioma do pedido; sem cabeçalho, português', async () => {
    caixaDeEmail.length = 0
    await recuperar(p['Espanhol']!.email, 'es-MX')
    await app.emAndamento()
    expect(caixaDeEmail.at(-1)!.assunto).toBe('Cambio de contraseña de Uni Jovem')
    await recuperar(p['Nada']!.email)
    await app.emAndamento()
    expect(caixaDeEmail.at(-1)!.assunto).toBe('Redefinição de senha do Uni Jovem')
    expect(caixaDeEmail.at(-1)!.corpo).toContain(
      'Recebemos um pedido para redefinir a senha da sua conta no Uni Jovem.',
    )
  })

  it('convite por e-mail sai no idioma de quem convidou', async () => {
    caixaDeEmail.length = 0
    const r = await req(
      'POST',
      `/api/v1/c/${com}/convites`,
      org,
      { papel: 'membro', email: 'convidada.es@exemplo.test', enviarPorEmail: true },
      { 'accept-language': 'es' },
    )
    expect(r.statusCode).toBe(200)
    await app.emAndamento()
    const m = caixaDeEmail.at(-1)!
    expect(m.assunto).toBe('Te invitaron a Uni Jovem')
    expect(m.corpo).toContain(r.json().link)
    expect(m.corpo).toMatch(/vale hasta el \d{2}\/\d{2}\/\d{4}/)
  })
})

describe('página aberta do evento no idioma do navegador', () => {
  it('rótulos traduzidos, lang certo, Vary; o que a organização escreveu fica igual', async () => {
    const base = `/api/v1/c/${com}`
    const id = (
      await req('POST', `${base}/eventos`, org, {
        titulo: 'Luau de louvor',
        categoria: 'Luau',
        inicio: new Date(Date.now() + 7 * 86_400_000).toISOString(),
        duracaoMin: 120,
        visibilidade: 'publica',
      })
    ).json().id as string
    await req('POST', `${base}/eventos/${id}/status`, org, { status: 'publicado' })
    const idPublico = (await req('GET', `${base}/eventos/${id}`, org)).json().idPublico as string

    const en = await app.inject({
      method: 'GET',
      url: `/e/${idPublico}`,
      headers: { 'accept-language': 'en-US,en;q=0.9' },
    })
    expect(en.statusCode).toBe(200)
    expect(en.body).toContain('<html lang="en">')
    expect(en.headers['content-language']).toBe('en')
    expect(en.headers['vary']).toContain('Accept-Language')
    expect(en.headers['content-security-policy']).toContain("default-src 'self'")
    expect(en.body).toContain('noindex')
    expect(en.body).toContain('Luau de louvor')
    expect(en.body).toContain('Name of the person who will attend')
    expect(en.body).toContain('Confirm sign-up')
    expect(en.body).not.toContain('Confirmar inscrição')

    const es = await app.inject({
      method: 'POST',
      url: `/e/${idPublico}/inscricao`,
      headers: {
        'content-type': 'application/x-www-form-urlencoded',
        'accept-language': 'es',
      },
      payload: new URLSearchParams({ consentimento: 'sim', idade: 'sim', nome: '' }).toString(),
    })
    expect(es.statusCode).toBe(400)
    expect(es.body).toContain('<html lang="es">')
    expect(es.body).toContain('Escribe el nombre de quien va a participar.')

    const pt = await app.inject({ method: 'GET', url: `/e/${idPublico}` })
    expect(pt.body).toContain('<html lang="pt-BR">')
    expect(pt.body).toContain('Confirmar inscrição')
  })
})
