import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { runInNewContext } from 'node:vm'
import Fastify from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig, type Config } from '../src/config.ts'
import { caminhoSemConsulta } from '../src/log.ts'
import { ESTILO } from '../src/publico/html.ts'
import {
  conferirPaginasPublicas,
  marcadoresPendentes,
  PAGINAS_PUBLICAS,
  registrarDocumentosPublicos,
} from '../src/publico/documentos.ts'
import { frasesDaFuncao, quandoDoEncontro } from '../src/publico/paginaDoConvite.ts'
import { criarServidor } from '../src/servidor.ts'
import { envDeTeste } from './apoio/config.ts'

/**
 * B1: nenhuma página pública com [PREENCHER] em produção (a partida recusa;
 * em homologação, só o aviso no log). M3: página inicial e "não encontrado".
 */

const IMPRESSAO = Array.from({ length: 32 }, () => 'AB').join(':')

/** Configuração de produção completa, com valores fictícios. */
const producao = carregarConfig(
  envDeTeste({
    UJ_AMBIENTE: 'producao',
    URL_PUBLICA: 'https://unijovem.exemplo.test',
    TURNSTILE_SEGREDO: 'ts',
    SUPORTE_EMAIL: 'suporte@exemplo.test',
    ANDROID_SHA256_IMPRESSOES: IMPRESSAO,
  }),
)

function servidorDasPaginas(config: Config, pasta?: string) {
  const app = Fastify()
  registrarDocumentosPublicos(app, { config, ...(pasta ? { pasta } : {}) })
  return app
}

const DOCUMENTO_COMPLETO = `# Política de Privacidade

> Cabeçalho interno do rascunho.

## 1. Quem somos

Texto completo, sem pendência.
`

const PAGINA_DE_EXCLUSAO = `# Exclusão de conta

## 10. Conteúdo da página (rascunho)

> No app, abra Perfil e toque em Excluir conta.
`

let pastaCompleta: string
let pastaPendente: string

beforeAll(async () => {
  pastaCompleta = await mkdtemp(join(tmpdir(), 'uj-docs-ok-'))
  pastaPendente = await mkdtemp(join(tmpdir(), 'uj-docs-pendente-'))
  for (const pasta of [pastaCompleta, pastaPendente]) {
    await writeFile(
      join(pasta, 'termos-de-uso.md'),
      DOCUMENTO_COMPLETO.replace('Política de Privacidade', 'Termos de Uso'),
    )
    await writeFile(join(pasta, 'exclusao-de-conta.md'), PAGINA_DE_EXCLUSAO)
    for (const [arquivo, titulo] of [
      ['contrato-de-assinatura.md', 'Contrato de Assinatura'],
      ['politica-de-cookies.md', 'Política de Cookies'],
      ['sobre.md', 'Sobre o app'],
    ] as const) {
      await writeFile(
        join(pasta, arquivo),
        DOCUMENTO_COMPLETO.replace('Política de Privacidade', titulo),
      )
    }
  }
  await writeFile(join(pastaCompleta, 'politica-de-privacidade.md'), DOCUMENTO_COMPLETO)
  await writeFile(
    join(pastaPendente, 'politica-de-privacidade.md'),
    DOCUMENTO_COMPLETO.replace(
      'Texto completo, sem pendência.',
      'Controlador: [PREENCHER: razão social]. Contato: [PREENCHER: e-mail do encarregado].',
    ),
  )
})

afterAll(async () => {
  await Promise.all(
    [pastaCompleta, pastaPendente].map((p) => rm(p, { recursive: true, force: true })),
  )
})

describe('páginas públicas com [PREENCHER] (B1)', () => {
  it('acha o marcador em cada página e conta as ocorrências', async () => {
    const app = servidorDasPaginas(producao, pastaPendente)
    expect(await marcadoresPendentes(app)).toEqual([
      { caminho: '/privacidade', status: 200, ocorrencias: 2 },
    ])
    // Sem e-mail de suporte (só fora de produção a configuração aceita), o /suporte também.
    const semSuporte = servidorDasPaginas(carregarConfig(envDeTeste()), pastaCompleta)
    expect(await marcadoresPendentes(semSuporte)).toEqual([
      { caminho: '/suporte', status: 200, ocorrencias: 1 },
    ])
  })

  it('o aviso de rascunho não conta como pendência', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    const r = await app.inject({ method: 'GET', url: '/privacidade' })
    expect(r.body).toContain('Rascunho em revisão jurídica')
    expect(await marcadoresPendentes(app)).toEqual([])
  })

  it('produção não sobe com página pendente; homologação só avisa', async () => {
    const app = servidorDasPaginas(producao, pastaPendente)
    await expect(conferirPaginasPublicas(app, 'producao')).rejects.toThrow(/\/privacidade/)
    expect(await conferirPaginasPublicas(app, 'homologacao')).toMatch(/PREENCHER.*\/privacidade/)
    expect(
      await conferirPaginasPublicas(servidorDasPaginas(producao, pastaCompleta), 'producao'),
    ).toBeNull()
  })

  it('/contrato e /cookies são textos jurídicos em rascunho; /sobre é apresentação, sem o aviso', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    for (const [url, titulo] of [
      ['/contrato', 'Contrato de Assinatura'],
      ['/cookies', 'Política de Cookies'],
    ] as const) {
      const r = await app.inject({ method: 'GET', url })
      expect(r.statusCode, url).toBe(200)
      expect(r.body, url).toContain(`<h1 lang="pt-BR">${titulo}</h1>`)
      expect(r.body, url).toContain('Rascunho em revisão jurídica')
      expect(r.body, url).not.toContain('Cabeçalho interno do rascunho')
      expect(r.body, url).not.toContain('noindex')
      expect(r.headers['content-security-policy'], url).toContain("default-src 'self'")
    }
    const sobre = await app.inject({ method: 'GET', url: '/sobre' })
    expect(sobre.statusCode).toBe(200)
    expect(sobre.body).toContain('<h1 lang="pt-BR">Sobre o app</h1>')
    expect(sobre.body).not.toContain('Rascunho em revisão jurídica')
    expect(sobre.body).not.toContain('rascunho em revisão')
    expect(sobre.body).not.toContain('<script')
  })

  it('documentos reais: /contrato, /cookies e /sobre saem sem nota interna e sem travessão', async () => {
    const app = servidorDasPaginas(producao)
    for (const url of ['/contrato', '/cookies', '/sobre']) {
      const r = await app.inject({ method: 'GET', url })
      expect(r.statusCode, url).toBe(200)
      expect(r.body, url).not.toContain('REVISÃO JURÍDICA')
      expect(r.body, url).not.toContain('IMPLEMENTAÇÃO:')
      expect(r.body, url).not.toContain('Rascunho para publicar')
      expect(r.body, url).not.toContain('\u2014')
    }
  })

  it('documento ausente (página fora do ar) também impede a produção', async () => {
    const vazia = await mkdtemp(join(tmpdir(), 'uj-docs-vazia-'))
    try {
      const app = servidorDasPaginas(producao, vazia)
      await expect(conferirPaginasPublicas(app, 'producao')).rejects.toThrow(/\/termos \(503\)/)
    } finally {
      await rm(vazia, { recursive: true, force: true })
    }
  })

  it('documentos reais: nenhuma página pública com [PREENCHER] quando UJ_AMBIENTE=producao', async () => {
    // Falha só no ensaio de produção (UJ_AMBIENTE=producao npx vitest run): os
    // dados que faltam vêm do dono (PH-11). Fora dele, a regra é só avisar.
    const app = servidorDasPaginas(producao)
    const pendentes = await marcadoresPendentes(app)
    if (process.env['UJ_AMBIENTE'] === 'producao') {
      expect(pendentes).toEqual([])
    } else {
      expect(pendentes.every((p) => p.status === 200)).toBe(true)
      const aviso = await conferirPaginasPublicas(app, 'homologacao')
      expect(aviso === null || aviso.includes('[PREENCHER]')).toBe(true)
    }
  })
})

describe('página inicial e "não encontrado" (M3)', () => {
  it('/ é SSR, indexável, com CSP estrita, sem script e com os links legais', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    const r = await app.inject({ method: 'GET', url: '/' })
    expect(r.statusCode).toBe(200)
    expect(r.headers['content-type']).toContain('text/html')
    expect(r.headers['content-security-policy']).toContain("default-src 'self'")
    expect(r.headers['content-security-policy']).toContain("frame-ancestors 'none'")
    expect(r.body).toContain('<h1>Chega de escala em planilha e roteiro perdido no WhatsApp</h1>')
    // A CSP não aceita estilo embutido: nada de atributo style nem de bloco <style>.
    expect(r.body).not.toMatch(/ style=|<style/)
    expect(r.body).toContain('<link rel="stylesheet" href="/publico/inicio.css" />')
    expect(r.body).not.toContain('<script')
    expect(r.body).not.toContain('noindex')
    expect(r.body).toContain('<meta property="og:url" content="https://unijovem.exemplo.test/" />')
    // Quem já usa acha o app: App Store (no ar) e web; o Google Play ainda não está aberto.
    expect(r.body).toContain('href="https://apps.apple.com/app/id6835004481"')
    expect(r.body).toContain('No Android, por enquanto, use pela web.')
    expect(r.body).not.toContain('play.google.com')
    for (const caminho of PAGINAS_PUBLICAS.filter((c) => c !== '/')) {
      expect(r.body).toContain(`href="${caminho}"`)
    }
  })

  it('a vitrine serve o próprio estilo e a Figtree, sem depender de outro site', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    const css = await app.inject({ method: 'GET', url: '/publico/inicio.css' })
    expect(css.statusCode).toBe(200)
    expect(css.headers['content-type']).toContain('text/css')
    expect(css.body).toContain('url(/publico/figtree-400.woff2)')
    expect(css.body).not.toMatch(/https?:\/\//)
    // Os mesmos atalhos de acessibilidade do app: transparência, contraste e movimento.
    for (const consulta of [
      'prefers-reduced-transparency',
      'prefers-contrast',
      'prefers-reduced-motion',
    ]) {
      expect(css.body).toContain(consulta)
    }
    for (const peso of ['400', '600']) {
      const fonte = await app.inject({ method: 'GET', url: `/publico/figtree-${peso}.woff2` })
      expect(fonte.statusCode).toBe(200)
      expect(fonte.headers['content-type']).toBe('font/woff2')
      expect(fonte.rawPayload.subarray(0, 4).toString()).toBe('wOF2')
    }
  })

  it('o texto acompanha o tamanho de fonte que a pessoa escolheu no navegador', () => {
    // Tamanho em px ignora a fonte grande de quem enxerga pouco; só `rem` e `em`.
    expect(ESTILO).toContain('font:1rem/1.5')
    expect(ESTILO).not.toMatch(/font(-size)?:\d+px/)
    expect(ESTILO).toContain('overflow-wrap:break-word')
  })

  it('endereço inexistente: JSON em pt-BR na API, página HTML no resto', async () => {
    const app = criarServidor(carregarConfig(envDeTeste()))
    const api = await app.inject({ method: 'GET', url: '/api/v1/nada-aqui?x=1' })
    expect(api.statusCode).toBe(404)
    expect(api.headers['content-type']).toContain('application/json')
    expect(api.json()).toEqual({
      erro: 'nao_encontrado',
      mensagem: 'Não encontramos este endereço. Confira o link ou atualize o app.',
    })
    const pagina = await app.inject({ method: 'GET', url: '/pagina/que/nao/existe' })
    expect(pagina.statusCode).toBe(404)
    expect(pagina.headers['content-type']).toContain('text/html')
    expect(pagina.headers['content-security-policy']).toContain("default-src 'self'")
    expect(pagina.headers['cache-control']).toBe('no-store')
    expect(pagina.body).toContain('Página não encontrada')
    expect(pagina.body).toContain('noindex')
    // O caminho pedido nunca volta na página (nada a refletir).
    const refletido = await app.inject({ method: 'GET', url: '/%3Cscript%3Ealert(1)%3C/script%3E' })
    expect(refletido.body).not.toContain('<script>')
    await app.close()
  })
})

const NL = String.fromCharCode(10)

describe('app aberto nas páginas públicas (ADR 0007)', () => {
  it('/ pede acesso para a igreja (ADR 0013); /suporte explica o pedido e a denúncia', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    const inicio = await app.inject({ method: 'GET', url: '/' })
    expect(inicio.body).not.toMatch(/só por convite/i)
    expect(inicio.body).toContain('Pedir acesso para a minha igreja')
    expect(inicio.body).not.toContain('crie uma comunidade')
    const suporte = await app.inject({ method: 'GET', url: '/suporte' })
    expect(suporte.body).toContain('Como levar o Blesseven para a sua igreja')
    expect(suporte.body).toContain('<a href="/#pedir-acesso">página inicial</a>')
    expect(suporte.body).not.toContain('Criar comunidade')
    expect(suporte.body).toContain('Como denunciar uma comunidade')
    expect(suporte.body).toContain('href="/termos#administrador"')
  })

  it('/termos anexa o Termo do Administrador em #administrador, sem notas internas', async () => {
    const pasta = await mkdtemp(join(tmpdir(), 'uj-docs-termo-'))
    try {
      await writeFile(
        join(pasta, 'termos-de-uso.md'),
        '# Termos de Uso' + NL + NL + '## 1. Uso' + NL + NL + 'Texto.' + NL,
      )
      const app = servidorDasPaginas(producao, pasta)
      // Sem o arquivo do termo: a página continua respondendo.
      const sem = await app.inject({ method: 'GET', url: '/termos' })
      expect(sem.statusCode).toBe(200)
      expect(sem.body).not.toContain('id="administrador"')
      await writeFile(
        join(pasta, 'termo-do-administrador.md'),
        [
          '# Termo do Administrador da Comunidade',
          '',
          '> Cabeçalho interno do rascunho.',
          '',
          '## A1. Para quem vale',
          '',
          'Texto do termo. [REVISÃO JURÍDICA: dúvida para o advogado.]',
          '',
        ].join(NL),
      )
      const com = await app.inject({ method: 'GET', url: '/termos' })
      expect(com.statusCode).toBe(200)
      expect(com.body).toContain('id="administrador"')
      expect(com.body).toContain('A1. Para quem vale')
      expect(com.body).not.toContain('REVISÃO JURÍDICA')
    } finally {
      await rm(pasta, { recursive: true, force: true })
    }
  })

  it('/termos com os documentos reais: o termo aparece, sem revisão jurídica nem anexo', async () => {
    const app = servidorDasPaginas(producao)
    const r = await app.inject({ method: 'GET', url: '/termos' })
    expect(r.statusCode).toBe(200)
    expect(r.body).toContain('id="administrador"')
    expect(r.body).not.toContain('REVISÃO JURÍDICA')
    expect(r.body).not.toContain('Anexo')
  })

  it('links universais incluem /entrar/*; o log não guarda o código da comunidade', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    const aasa = await app.inject({ method: 'GET', url: '/.well-known/apple-app-site-association' })
    expect(JSON.stringify(aasa.json())).toContain('/entrar/*')
    expect(caminhoSemConsulta('/entrar/ABCD2345?x=1')).toBe('/entrar/[codigo]')
    expect(caminhoSemConsulta('/app/entrar/ABCD2345')).toBe('/app/entrar/[codigo]')
    expect(caminhoSemConsulta('/api/v1/entrada')).toBe('/api/v1/entrada')
  })
})

describe('link do código da comunidade: /entrar/:codigo (D58)', () => {
  it('código válido: mostra o código formatado e as três ações, sem script embutido', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    const r = await app.inject({ method: 'GET', url: '/entrar/XPHVYHFS' })
    expect(r.statusCode).toBe(200)
    expect(r.headers['content-type']).toContain('text/html')
    expect(r.headers['x-robots-tag']).toBe('noindex, nofollow')
    expect(r.headers['content-security-policy']).toContain("script-src 'self'")
    expect(r.body).toContain('noindex')
    expect(r.body).toContain('Você foi convidado(a) para uma comunidade no Blesseven')
    expect(r.body).toContain('XPHV YHFS')
    expect(r.body).toContain('href="unijovem://entrar/XPHVYHFS"')
    expect(r.body).toContain('>Abrir no app<')
    expect(r.body).toContain('href="/app/tenho-um-codigo?codigo=XPHVYHFS"')
    expect(r.body).toContain('Continuar no navegador')
    expect(r.body).toContain('Copiar código')
    expect(r.body).toContain('<script src="/publico/codigo.js" defer>')
    // Nenhum script inline: a CSP não deixaria rodar.
    expect(r.body.replace(/<script src="[^"]*" defer><\/script>/g, '')).not.toContain('<script')
  })

  it('aceita minúsculas, espaço e hífen, e usa o esquema do ambiente', async () => {
    const hml = servidorDasPaginas(
      carregarConfig(
        envDeTeste({
          UJ_AMBIENTE: 'homologacao',
          URL_PUBLICA: 'https://unijovem-hml.exemplo.test',
          TURNSTILE_SEGREDO: 'ts',
        }),
      ),
      pastaCompleta,
    )
    const r = await hml.inject({ method: 'GET', url: '/entrar/xphv-yhfs' })
    expect(r.statusCode).toBe(200)
    expect(r.body).toContain('XPHV YHFS')
    expect(r.body).toContain('href="unijovem-hml://entrar/XPHVYHFS"')
  })

  it('formato inválido: 404 amigável, sem refletir o que veio na URL', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    for (const ruim of [
      'ABC',
      'XPHVYHFSX',
      'XPHVYHF0', // 0 não existe no alfabeto
      'XPHVYHFO', // O também não
      'XPHVYHF1',
      '%3Cscript%3Ealert(1)%3C%2Fscript%3E',
      'A'.repeat(90),
    ]) {
      const r = await app.inject({ method: 'GET', url: `/entrar/${ruim}` })
      expect(r.statusCode, ruim).toBe(404)
      expect(r.headers['x-robots-tag']).toBe('noindex, nofollow')
      expect(r.body).toContain('Código não reconhecido')
      expect(r.body).not.toContain('<script>')
      expect(r.body).not.toContain('Abrir no app')
    }
    const vazio = await app.inject({ method: 'GET', url: '/entrar/' })
    expect(vazio.statusCode).toBe(404)
  })

  it('não consulta o banco: resposta igual para qualquer código de formato válido', async () => {
    // O servidor das páginas nem tem banco: se a rota consultasse, falharia aqui.
    const app = servidorDasPaginas(producao, pastaCompleta)
    const a = await app.inject({ method: 'GET', url: '/entrar/ABCD2345' })
    const b = await app.inject({ method: 'GET', url: '/entrar/ZZZZ9999' })
    expect(a.statusCode).toBe(200)
    expect(b.statusCode).toBe(200)
    // Nada de nome de comunidade: só o código muda entre as duas páginas.
    expect(
      a.body
        .replaceAll('ABCD2345', 'X')
        .replaceAll('ABCD 2345', 'Y')
        .replaceAll('A B C D 2 3 4 5', 'Z'),
    ).toBe(
      b.body
        .replaceAll('ZZZZ9999', 'X')
        .replaceAll('ZZZZ 9999', 'Y')
        .replaceAll('Z Z Z Z 9 9 9 9', 'Z'),
    )
  })

  it('o script de copiar é servido como JavaScript e só lê o atributo do botão', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    const r = await app.inject({ method: 'GET', url: '/publico/codigo.js' })
    expect(r.statusCode).toBe(200)
    expect(r.headers['content-type']).toContain('text/javascript')
    expect(r.body).toContain("getAttribute('data-codigo')")
    expect(r.body).not.toContain('location')
  })
})

/**
 * Um DOM mínimo, montado do HTML servido, para rodar o script do convite como o navegador rodaria:
 * só os elementos com `id` e os botões das lojas, com os atributos de verdade da página.
 */
interface ElementoFalso {
  hidden: boolean
  textContent: string
  getAttribute(nome: string): string | null
  setAttribute(nome: string, valor: string): void
  removeAttribute(nome: string): void
}

function domDaPagina(html: string) {
  const porId = new Map<string, ElementoFalso>()
  const lojas: ElementoFalso[] = []
  for (const tag of html.matchAll(/<[a-z0-9]+\s([^>]*)>/gi)) {
    const atributos = new Map<string, string>()
    for (const a of tag[1]!.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
      atributos.set(a[1]!, (a[2] ?? '').replaceAll('&amp;', '&'))
    }
    const id = atributos.get('id')
    if (!id && !atributos.has('data-loja')) continue
    const el: ElementoFalso = {
      hidden: atributos.has('hidden'),
      textContent: '',
      getAttribute: (nome) => atributos.get(nome) ?? null,
      setAttribute: (nome, valor) => void atributos.set(nome, valor),
      removeAttribute: (nome) => void atributos.delete(nome),
    }
    if (id) porId.set(id, el)
    if (atributos.has('data-loja')) lojas.push(el)
  }
  return { porId, lojas }
}

async function rodarScriptDoConvite(o: {
  html: string
  script: string
  hash: string
  userAgent: string
  previa: object | null
}) {
  const { porId, lojas } = domDaPagina(o.html)
  const pedidos: unknown[] = []
  runInNewContext(o.script, {
    document: {
      getElementById: (id: string) => porId.get(id) ?? null,
      querySelectorAll: (seletor: string) => (seletor === '[data-loja]' ? lojas : []),
    },
    location: { hash: o.hash, pathname: '/convite', origin: 'https://unijovem.exemplo.test' },
    history: { replaceState: () => {} },
    navigator: { userAgent: o.userAgent },
    fetch: async (url: string, opcoes: unknown) => {
      pedidos.push({ url, opcoes })
      return { ok: true, json: async () => o.previa }
    },
    encodeURIComponent,
    JSON,
  })
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0))
  return { el: (id: string) => porId.get(id)!, lojas, pedidos }
}

const TOKEN_DE_TESTE = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/131.0 Mobile'
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'
const PLAY = 'https://play.google.com/store/apps/details?id=com.solerte.unijovem'

describe('script da página do convite, rodando (ADR 0012, revisão de 01/12/2026)', () => {
  async function pagina() {
    const app = servidorDasPaginas(producao, pastaCompleta)
    const html = (await app.inject({ method: 'GET', url: '/convite' })).body
    const script = (await app.inject({ method: 'GET', url: '/publico/convite.js' })).body
    return { html, script }
  }
  const link = `https://unijovem.exemplo.test/convite#t=${TOKEN_DE_TESTE}`

  it('convocação de uma pessoa no Android: referenciador no Play e "abrir" só para o pacote', async () => {
    const { el, lojas } = await rodarScriptDoConvite({
      ...(await pagina()),
      hash: `#t=${TOKEN_DE_TESTE}`,
      userAgent: ANDROID,
      previa: {
        tipo: 'convocacao',
        comunidade: 'Igreja Central',
        encontro: { titulo: 'Sábado Jovem', quando: 'sábado, 5/12, às 19h' },
        funcao: 'como Violão',
        podeIrNaLoja: true,
      },
    })
    expect(el('loja-android').getAttribute('href')).toBe(
      `${PLAY}&referrer=${encodeURIComponent(link)}`,
    )
    expect(el('abrir').getAttribute('href')).toBe(
      `intent://convite?t=${TOKEN_DE_TESTE}#Intent;scheme=unijovem;package=com.solerte.unijovem;` +
        `S.browser_fallback_url=${encodeURIComponent(PLAY)};end`,
    )
    expect(el('nao-pode-ir').hidden).toBe(false)
    expect(el('passos').hidden).toBe(false)
    expect(el('passo-loja').textContent).toBe('Toque em "Baixar no Google Play" e instale.')
    expect(el('convite-titulo').textContent).toBe('Você foi convocado para Sábado Jovem')
    expect(lojas.every((l) => l.getAttribute('data-copiar') === link)).toBe(true)
  })

  it('convite de várias pessoas (ou de admin, ou com e-mail): o link não vai ao Google Play', async () => {
    const { el, lojas } = await rodarScriptDoConvite({
      ...(await pagina()),
      hash: `#t=${TOKEN_DE_TESTE}`,
      userAgent: ANDROID,
      previa: {
        tipo: 'ministerio',
        comunidade: 'Igreja Central',
        ministerio: 'Música',
        podeIrNaLoja: false,
      },
    })
    expect(el('loja-android').getAttribute('href')).toBe(PLAY)
    expect(el('nao-pode-ir').hidden).toBe(true)
    // A cópia continua: quem instala ainda usa o convite em "Usar o convite".
    expect(lojas.every((l) => l.getAttribute('data-copiar') === link)).toBe(true)
  })

  it('no iPhone, "abrir" continua pelo esquema do app, com o token no fragmento', async () => {
    const { el } = await rodarScriptDoConvite({
      ...(await pagina()),
      hash: `#t=${TOKEN_DE_TESTE}`,
      userAgent: IPHONE,
      previa: { tipo: 'comunidade', comunidade: 'Igreja Central', podeIrNaLoja: true },
    })
    expect(el('abrir').getAttribute('href')).toBe(`unijovem://convite#t=${TOKEN_DE_TESTE}`)
    expect(el('passo-loja').textContent).toBe('Toque em "Baixar na App Store" e instale.')
  })

  it('convite que não vale: some abrir, navegador, passos e a cópia nas lojas', async () => {
    const { el, lojas } = await rodarScriptDoConvite({
      ...(await pagina()),
      hash: `#t=${TOKEN_DE_TESTE}`,
      userAgent: ANDROID,
      previa: { tipo: null },
    })
    for (const id of ['abrir', 'navegador', 'passos', 'nao-pode-ir']) {
      expect(el(id).hidden, id).toBe(true)
    }
    expect(lojas.some((l) => l.getAttribute('data-copiar') !== null)).toBe(false)
    expect(el('loja-android').getAttribute('href')).toBe(PLAY)
    expect(el('convite-titulo').textContent).toBe('Este convite não vale mais')
  })

  it('sem token: nada é pedido à API e nada leva o convite adiante', async () => {
    const { el, lojas, pedidos } = await rodarScriptDoConvite({
      ...(await pagina()),
      hash: '',
      userAgent: ANDROID,
      previa: null,
    })
    expect(pedidos).toEqual([])
    expect(el('passos').hidden).toBe(true)
    expect(lojas.some((l) => l.getAttribute('data-copiar') !== null)).toBe(false)
  })
})

describe('páginas de instalação: /convite, /baixar e as lojas no /entrar (ADR 0012)', () => {
  it('/convite: página única para todo convite, prévia do WhatsApp genérica, sem script embutido', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    const r = await app.inject({ method: 'GET', url: '/convite' })
    expect(r.statusCode).toBe(200)
    expect(r.headers['x-robots-tag']).toBe('noindex, nofollow')
    expect(r.headers['content-security-policy']).toContain("script-src 'self'")
    expect(r.headers['cache-control']).toBe('no-store')
    expect(r.body).toContain('<meta name="referrer" content="no-referrer" />')
    expect(r.body).toContain('noindex')
    // A prévia (og) não diz igreja, encontro nem pessoa.
    expect(r.body).toContain('<meta property="og:title" content="Convite para o Blesseven" />')
    expect(r.body).toContain('Toque para ver o convite e baixar o app.')
    expect(r.body).toContain('href="https://apps.apple.com/app/id6835004481"')
    expect(r.body).toContain(
      'href="https://play.google.com/store/apps/details?id=com.solerte.unijovem"',
    )
    expect(r.body).toContain('href="unijovem://convite"')
    expect(r.body).toContain('data-pacote="com.solerte.unijovem"')
    expect(r.body).toContain('href="/app/convite">Usar sem baixar o app</a>')
    expect(r.body).not.toContain('Continuar no navegador')
    // Os passos vêm ANTES dos botões das lojas.
    const passos = r.body.indexOf('<ol id="passos">')
    expect(passos).toBeGreaterThan(0)
    expect(passos).toBeLessThan(r.body.indexOf('id="loja-ios"'))
    expect(r.body).toContain('Se o celular perguntar, toque em "Permitir')
    expect(r.body).toContain('Não pode ir? É só avisar quem mandou o link.')
    // O servidor nunca põe o referenciador: só o script, quando a prévia permite.
    expect(r.body).not.toContain('referrer=')
    expect(r.body).toContain('Usar o convite')
    expect(r.body).toContain('<script src="/publico/lojas.js" defer>')
    expect(r.body).toContain('<script src="/publico/convite.js" defer>')
    expect(r.body.replace(/<script src="[^"]*" defer><\/script>/g, '')).not.toContain('<script')
    // O mesmo HTML com qualquer consulta: o servidor nunca vê o token (fica no fragmento).
    const outra = await app.inject({ method: 'GET', url: '/convite?x=1' })
    expect(outra.body).toBe(r.body)
  })

  it('o script do convite lê o fragmento, apaga da barra e só escreve texto (nunca HTML)', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    const r = await app.inject({ method: 'GET', url: '/publico/convite.js' })
    expect(r.headers['content-type']).toContain('text/javascript')
    expect(r.body).toContain('location.hash')
    expect(r.body).toContain('history.replaceState')
    expect(r.body).toContain("'/api/auth/convite/previa'")
    expect(r.body).toContain("referrerPolicy:'no-referrer'")
    expect(r.body).toContain('&referrer=')
    expect(r.body).toContain('textContent')
    expect(r.body).not.toContain('innerHTML')
    const lojas = await app.inject({ method: 'GET', url: '/publico/lojas.js' })
    expect(lojas.body).toContain("getAttribute('data-copiar')")
    expect(lojas.body).not.toContain('innerHTML')
  })

  it('/baixar: as duas lojas, com o pacote do ambiente', async () => {
    const hml = servidorDasPaginas(
      carregarConfig(
        envDeTeste({
          UJ_AMBIENTE: 'homologacao',
          URL_PUBLICA: 'https://unijovem-hml.exemplo.test',
          TURNSTILE_SEGREDO: 'ts',
        }),
      ),
      pastaCompleta,
    )
    const r = await hml.inject({ method: 'GET', url: '/baixar' })
    expect(r.statusCode).toBe(200)
    expect(r.body).toContain('Baixe o Blesseven')
    expect(r.body).toContain('você precisa de um convite da liderança')
    expect(r.body).not.toContain('ou crie uma')
    expect(r.body).toContain('Baixar na App Store')
    expect(r.body).toContain(
      'href="https://play.google.com/store/apps/details?id=com.solerte.unijovem.hml"',
    )
    expect(r.headers['x-robots-tag']).toBe('noindex, nofollow')
  })

  it('/entrar/:codigo: as lojas copiam o link do código, mas ele não vai ao Google Play', async () => {
    const app = servidorDasPaginas(producao, pastaCompleta)
    const r = await app.inject({ method: 'GET', url: '/entrar/XPHVYHFS' })
    const link = 'https://unijovem.exemplo.test/entrar/XPHVYHFS'
    expect(r.body).toContain(`data-copiar="${link}"`)
    // O código vale para muita gente e não vence: o Google não o recebe no referenciador.
    expect(r.body).not.toContain('referrer=')
    expect(r.body).toContain(
      'href="https://play.google.com/store/apps/details?id=com.solerte.unijovem"',
    )
    expect(r.body).toContain('Baixar no Google Play')
    expect(r.body).toContain('<script src="/publico/lojas.js" defer>')
    expect(r.body).toContain('Usar o convite')
  })
})

describe('páginas públicas no idioma do navegador (D102, F25-E02)', () => {
  const comIdioma = (url: string, idioma: string) =>
    servidorDasPaginas(producao, pastaCompleta).inject({
      method: 'GET',
      url,
      headers: { 'accept-language': idioma },
    })

  it('/convite em espanhol: lang, cabeçalhos, CSP, noindex e no-referrer mantidos', async () => {
    const r = await comIdioma('/convite', 'es-AR,es;q=0.9,en;q=0.5')
    expect(r.statusCode).toBe(200)
    expect(r.body).toContain('<html lang="es">')
    expect(r.headers['content-language']).toBe('es')
    expect(r.headers['vary']).toContain('Accept-Language')
    expect(r.headers['content-security-policy']).toContain("default-src 'self'")
    expect(r.headers['x-robots-tag']).toBe('noindex, nofollow')
    expect(r.headers['cache-control']).toBe('no-store')
    expect(r.body).toContain('noindex')
    expect(r.body).toContain('<meta name="referrer" content="no-referrer" />')
    expect(r.body).toContain('<meta property="og:title" content="Invitación a Blesseven" />')
    expect(r.body).toContain('Recibiste una invitación a Blesseven')
    expect(r.body).toContain('Descargar en la App Store')
    expect(r.body).toContain('href="/app/convite">Usar sin descargar la app</a>')
    expect(r.body).toContain('<script src="/publico/convite.es.js" defer>')
    expect(r.body).not.toContain('Você recebeu um convite')
    // Ainda sem script embutido: CSP sem 'unsafe-inline'.
    expect(r.body.replace(/<script src="[^"]*" defer><\/script>/g, '')).not.toContain('<script')
  })

  it('o script do convite em espanhol escreve os textos em espanhol', async () => {
    const html = (await comIdioma('/convite', 'es')).body
    const app = servidorDasPaginas(producao, pastaCompleta)
    const script = (await app.inject({ method: 'GET', url: '/publico/convite.es.js' })).body
    expect(script).not.toContain('innerHTML')
    const convocado = await rodarScriptDoConvite({
      html,
      script,
      hash: `#t=${TOKEN_DE_TESTE}`,
      userAgent: ANDROID,
      previa: {
        tipo: 'convocacao',
        comunidade: 'Igreja Central',
        encontro: { titulo: 'Sábado Jovem $&', quando: 'sábado, 5/12, a las 19:00' },
        funcao: 'como Violão',
        podeIrNaLoja: true,
      },
    })
    expect(convocado.el('passo-loja').textContent).toBe(
      'Toca "Descargar en Google Play" e instala.',
    )
    // O título do encontro entra literal (sem virar padrão de troca do replace).
    expect(convocado.el('convite-titulo').textContent).toBe('Te convocaron para Sábado Jovem $&')
    const vencido = await rodarScriptDoConvite({
      html,
      script,
      hash: `#t=${TOKEN_DE_TESTE}`,
      userAgent: ANDROID,
      previa: { tipo: null },
    })
    expect(vencido.el('convite-titulo').textContent).toBe('Esta invitación ya no vale')
  })

  it('/entrar/:codigo e o script de copiar em inglês', async () => {
    const r = await comIdioma('/entrar/XPHVYHFS', 'en-US,en;q=0.9')
    expect(r.body).toContain('<html lang="en">')
    expect(r.body).toContain('You are invited to a community on Blesseven')
    expect(r.body).toContain('>Open in the app<')
    expect(r.body).toContain('Get it on Google Play')
    expect(r.body).toContain('aria-label="Code: X P H V Y H F S"')
    expect(r.body).toContain('<script src="/publico/codigo.en.js" defer>')
    const app = servidorDasPaginas(producao, pastaCompleta)
    const js = await app.inject({ method: 'GET', url: '/publico/codigo.en.js' })
    expect(js.headers['content-type']).toContain('text/javascript')
    expect(js.body).toContain('Code copied.')
    expect(js.body).not.toContain('location')
    const pt = await app.inject({ method: 'GET', url: '/publico/codigo.js' })
    expect(pt.body).toContain('Código copiado.')
  })

  it('/baixar, / e /suporte em inglês e espanhol; o link no meio da frase continua link', async () => {
    expect((await comIdioma('/baixar', 'en')).body).toContain('<h1>Download Blesseven</h1>')
    // O site do produto abre em português mesmo com o navegador em inglês (D127); o inglês vem
    // pelo link do rodapé.
    const naoMuda = await comIdioma('/', 'en')
    expect(naoMuda.body).toContain('<html lang="pt-BR">')
    expect(naoMuda.body).toContain('<a href="/?idioma=en" lang="en" hreflang="en"')
    const inicio = await comIdioma('/?idioma=en', 'pt-BR')
    expect(inicio.body).toContain('<html lang="en">')
    expect(inicio.body).toContain('Ask for access for my church')
    expect(inicio.body).toContain('<a href="/privacidade">Privacy Policy</a>')
    expect(inicio.body).toContain('action="/pedir-acesso?idioma=en"')
    expect((await comIdioma('/?idioma=fr', 'en')).body).toContain('<html lang="pt-BR">')
    const suporte = await comIdioma('/suporte', 'es')
    expect(suporte.body).toContain('Cómo denunciar una comunidad')
    expect(suporte.body).toContain('<a href="/termos#administrador">Términos del Administrador</a>')
    expect(suporte.body).toContain('<a href="mailto:suporte@exemplo.test">')
    expect(suporte.body).toContain('Borrador en revisión jurídica.')
  })

  it('documento legal: aviso de que só existe em português e o trecho marcado pt-BR', async () => {
    const r = await comIdioma('/privacidade', 'en')
    expect(r.body).toContain('<html lang="en">')
    expect(r.body).toContain('This document is only available in Portuguese.')
    expect(r.body).toContain('<div class="documento" lang="pt-BR">')
    expect(r.body).toContain('Texto completo, sem pendência.')
    const pt = await comIdioma('/privacidade', 'pt-BR')
    expect(pt.body).not.toContain('disponível só em português')
  })

  it('página não encontrada em espanhol; idioma desconhecido cai no português', async () => {
    const app = criarServidor(carregarConfig(envDeTeste()))
    const es = await app.inject({
      method: 'GET',
      url: '/nao/existe',
      headers: { 'accept-language': 'es' },
    })
    expect(es.statusCode).toBe(404)
    expect(es.body).toContain('Página no encontrada')
    const fr = await app.inject({
      method: 'GET',
      url: '/nao/existe',
      headers: { 'accept-language': 'fr-FR' },
    })
    expect(fr.body).toContain('<html lang="pt-BR">')
    expect(fr.body).toContain('Página não encontrada')
    await app.close()
  })

  it('prévia do convite: "quando" e a função no idioma pedido', () => {
    const instante = new Date('2026-12-05T22:00:00Z')
    expect(quandoDoEncontro(instante, 'America/Sao_Paulo')).toBe('sábado, 5/12, às 19h')
    expect(quandoDoEncontro(instante, 'America/Sao_Paulo', 'en')).toBe('Saturday, 5/12, at 19:00')
    expect(quandoDoEncontro(instante, 'America/Sao_Paulo', 'es')).toBe('sábado, 5/12, a las 19:00')
    expect(frasesDaFuncao('responsável', 'en')).toBe('to lead')
    expect(frasesDaFuncao('integrante', 'es')).toBe('para ayudar')
    expect(frasesDaFuncao('Violão', 'en')).toBe('as Violão')
    expect(frasesDaFuncao('Violão')).toBe('como Violão')
  })
})

describe('compartilhar o link e ser achado na busca', () => {
  const app = () => servidorDasPaginas(producao, pastaCompleta)

  it('toda página pública leva a imagem de compartilhamento, com endereço completo', async () => {
    const servidor = app()
    for (const url of ['/', '/suporte', '/privacidade', '/convite', '/baixar']) {
      const r = await servidor.inject({ method: 'GET', url })
      expect(r.body, url).toContain(
        '<meta property="og:image" content="https://unijovem.exemplo.test/publico/compartilhar.jpg" />',
      )
      expect(r.body, url).toContain('<meta name="twitter:card" content="summary_large_image" />')
      expect(r.body, url).toContain('<link rel="apple-touch-icon" href="/publico/icone.png" />')
    }
  })

  it('serve a imagem (leve o bastante para o WhatsApp) e o ícone', async () => {
    const servidor = app()
    const imagem = await servidor.inject({ method: 'GET', url: '/publico/compartilhar.jpg' })
    expect(imagem.statusCode).toBe(200)
    expect(imagem.headers['content-type']).toBe('image/jpeg')
    expect(imagem.rawPayload.length).toBeGreaterThan(10_000)
    expect(imagem.rawPayload.length).toBeLessThan(300_000)
    for (const url of ['/publico/icone.png', '/favicon.ico']) {
      const icone = await servidor.inject({ method: 'GET', url })
      expect(icone.statusCode, url).toBe(200)
      expect(icone.headers['content-type'], url).toBe('image/png')
    }
  })

  it('robots aponta o mapa do site, que só lista páginas que podem aparecer na busca', async () => {
    const servidor = app()
    const robots = await servidor.inject({ method: 'GET', url: '/robots.txt' })
    expect(robots.body).toContain('Sitemap: https://unijovem.exemplo.test/sitemap.xml')
    // Os robôs em geral só ficam fora da API; os de treino de IA, fora de tudo (D109).
    const [geral, treinoDeIa] = robots.body.split('\n\n')
    expect(geral).toBe('User-agent: *\nDisallow: /api/')
    for (const robo of ['GPTBot', 'ClaudeBot', 'CCBot', 'Google-Extended', 'Bytespider']) {
      expect(treinoDeIa, robo).toContain(`User-agent: ${robo}\n`)
    }
    expect(treinoDeIa).toMatch(/\nDisallow: \/$/)
    // Os de busca que citam a fonte não entram na lista: é por eles que a igreja acha o site.
    expect(robots.body).not.toMatch(/OAI-SearchBot|PerplexityBot|Googlebot/)
    const mapa = await servidor.inject({ method: 'GET', url: '/sitemap.xml' })
    expect(mapa.headers['content-type']).toContain('application/xml')
    const enderecos = [...mapa.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
    expect(enderecos).toEqual(
      [
        '/',
        '/como-funciona',
        '/sobre',
        '/privacidade',
        '/termos',
        '/contrato',
        '/cookies',
        '/suporte',
        '/excluir-conta',
      ].map((c) => `https://unijovem.exemplo.test${c}`),
    )
  })

  it('fora da produção nada entra na busca', async () => {
    const hml = servidorDasPaginas(carregarConfig(envDeTeste()), pastaCompleta)
    const robots = await hml.inject({ method: 'GET', url: '/robots.txt' })
    expect(robots.body).toMatch(/^Disallow: \/$/m)
    expect((await hml.inject({ method: 'GET', url: '/sitemap.xml' })).statusCode).toBe(404)
    const inicio = await hml.inject({ method: 'GET', url: '/' })
    expect(inicio.body).not.toContain('href="/como-funciona"')
  })

  it('a página inicial diz o que o app é e leva ao Como funciona', async () => {
    const r = await app().inject({ method: 'GET', url: '/' })
    expect(r.body).toContain('<title>Blesseven: ministérios e encontros da igreja</title>')
    expect(r.body).toContain('href="/como-funciona"')
  })
})
