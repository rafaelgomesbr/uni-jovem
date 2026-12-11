import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Quem pode ver o encontro (ADR 0014, migração 0049). Todos na mesma igreja: Olga (organizadora),
 * Lia (líder da Música), Caio (membro da Música), Léo (líder da Recepção) e Beto (membro comum).
 * Com "só o ministério", quem é de fora não vê o encontro em lugar nenhum, nem pelo id.
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
const p = {} as Record<'olga' | 'lia' | 'caio' | 'leo' | 'beto', Pessoa>
const v = {} as Record<keyof typeof p, string>
let musica: string
let recepcao: string

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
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
/** Um encontro publicado, só do ministério da Música (ou com `extra`). */
async function publicado(quem: Pessoa, extra: object = {}): Promise<string> {
  dia++
  const e = await ok(
    req('POST', '/eventos', quem, {
      titulo: `Ensaio ${dia}`,
      categoria: 'Ensaio',
      inicio: `2027-04-${String(dia).padStart(2, '0')}T19:00:00-03:00`,
      duracaoMin: 60,
      ministerioId: musica,
      soMinisterio: true,
      ...extra,
    }),
  )
  await ok(req('POST', `/eventos/${e.id}/status`, quem, { status: 'publicado' }))
  return e.id
}

const ve = async (quem: Pessoa, id: string) => {
  const [detalhe, lista] = [
    await req('GET', `/eventos/${id}`, quem),
    await ok(req('GET', '/eventos?limite=200', quem)),
  ]
  const naLista = (lista.eventos as { id: string }[]).some((e) => e.id === id)
  expect(detalhe.statusCode === 200, 'o detalhe e a lista precisam concordar').toBe(naLista)
  if (!naLista) expect(detalhe.statusCode).toBe(404)
  return naLista
}
const mudar = async (quem: Pessoa, id: string, mudancas: object) => {
  const { versao } = await ok(req('GET', `/eventos/${id}`, p.olga))
  return req('PATCH', `/eventos/${id}`, quem, { versao, ...mudancas })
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
  com = await criarComunidade(b, 'Igreja Central')
  for (const [chave, nome, papel] of [
    ['olga', 'Olga', 'organizador'],
    ['lia', 'Lia', 'membro'],
    ['caio', 'Caio', 'membro'],
    ['leo', 'Léo', 'membro'],
    ['beto', 'Beto', 'membro'],
  ] as const) {
    p[chave] = await pessoaComSessao(b, app, config, nome)
    v[chave] = await vincular(b, p[chave].id, com, papel)
  }
  musica = (await ok(req('POST', '/ministerios', p.olga, { nome: 'Música' }))).id
  recepcao = (await ok(req('POST', '/ministerios', p.olga, { nome: 'Recepção' }))).id
  await ok(req('PUT', `/ministerios/${musica}/lideres/${v.lia}`, p.olga))
  await ok(req('PUT', `/ministerios/${recepcao}/lideres/${v.leo}`, p.olga))
  await ok(req('POST', `/ministerios/${musica}/membros`, p.lia, { vinculoId: v.caio }))
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('só o ministério vê', () => {
  it('o padrão continua sendo a igreja toda', async () => {
    const id = await publicado(p.lia, { soMinisterio: undefined })
    expect((await ok(req('GET', `/eventos/${id}`, p.beto))).soMinisterio).toBe(false)
    expect(await ve(p.beto, id)).toBe(true)
  })

  it('veem o ministério e a organização; o resto da igreja, não, nem pelo id', async () => {
    const id = await publicado(p.lia)
    expect((await ok(req('GET', `/eventos/${id}`, p.caio))).soMinisterio).toBe(true)
    expect(await ve(p.lia, id)).toBe(true)
    expect(await ve(p.caio, id)).toBe(true)
    expect(await ve(p.olga, id)).toBe(true)
    expect(await ve(p.beto, id)).toBe(false)
    expect(await ve(p.leo, id)).toBe(false)
  })

  it('o que está dentro do encontro também some para quem é de fora', async () => {
    const id = await publicado(p.lia)
    await ok(req('POST', `/eventos/${id}/etapas`, p.lia, { titulo: 'Louvor', duracaoMin: 30 }))
    await ok(req('POST', `/eventos/${id}/tarefas`, p.lia, { titulo: 'Levar as partituras' }))
    const linhas = (quem: Pessoa, tabela: string) =>
      b.comoApi(
        { contaId: quem.id, comunidadeId: com },
        `select id from uj.${tabela} where evento_id = $1`,
        [id],
      )
    for (const tabela of ['etapas', 'tarefas']) {
      expect(await linhas(p.caio, tabela), tabela).toHaveLength(1)
      expect(await linhas(p.beto, tabela), tabela).toHaveLength(0)
    }
    for (const caminho of ['ao-vivo', 'pacote-offline', 'repertorio']) {
      expect((await req('GET', `/eventos/${id}/${caminho}`, p.beto)).statusCode, caminho).toBe(404)
    }
    expect((await req('POST', `/eventos/${id}/inscricoes/eu`, p.beto)).statusCode).toBe(404)
    expect((await req('POST', `/eventos/${id}/inscricoes/eu`, p.caio)).statusCode).toBe(200)
  })

  it('quem é de fora e foi convocado vê; ao sair da escala, deixa de ver', async () => {
    const id = await publicado(p.lia)
    const r = await ok(
      req('POST', `/eventos/${id}/atribuicoes/lote`, p.lia, {
        funcao: 'Teclado',
        vinculoIds: [v.beto],
      }),
    )
    expect(await ve(p.beto, id)).toBe(true)
    await ok(req('DELETE', `/eventos/${id}/atribuicoes/${r.criadas[0].id}`, p.lia))
    expect(await ve(p.beto, id)).toBe(false)
  })

  it('quem ficou com uma tarefa vê onde ela é', async () => {
    const id = await publicado(p.lia)
    await ok(
      req('POST', `/eventos/${id}/tarefas`, p.lia, {
        titulo: 'Abrir a igreja',
        responsavelVinculoId: v.beto,
      }),
    )
    expect(await ve(p.beto, id)).toBe(true)
  })

  it('pedido de troca: aberto a todos só chega ao ministério; dirigido, chega à pessoa', async () => {
    const id = await publicado(p.lia)
    const r = await ok(
      req('POST', `/eventos/${id}/atribuicoes/lote`, p.lia, {
        funcao: 'Vocal',
        vinculoIds: [v.caio],
      }),
    )
    const trocar = `/atribuicoes/${r.criadas[0].id}/substituicao`
    const aberta = (await ok(req('POST', trocar, p.caio, {}))).substituicaoId
    const visiveis = async (quem: Pessoa) =>
      ((await ok(req('GET', '/substituicoes', quem))).substituicoes as { id: string }[]).map(
        (s) => s.id,
      )
    expect(await visiveis(p.lia)).toContain(aberta)
    expect(await visiveis(p.beto)).not.toContain(aberta)
    expect((await req('POST', `/substituicoes/${aberta}/assumir`, p.beto)).statusCode).toBe(404)
    await ok(req('POST', `/substituicoes/${aberta}/cancelar`, p.caio))
    const dirigida = (await ok(req('POST', trocar, p.caio, { paraVinculoId: v.beto })))
      .substituicaoId
    expect(await ve(p.beto, id)).toBe(true)
    await ok(req('POST', `/substituicoes/${dirigida}/assumir`, p.beto))
    expect(await ve(p.beto, id)).toBe(true)
  })

  it('arquivar o ministério não some com o encontro de quem já o via', async () => {
    const coral = await ok(req('POST', '/ministerios', p.olga, { nome: 'Coral' }))
    await ok(req('POST', `/ministerios/${coral.id}/membros`, p.olga, { vinculoId: v.caio }))
    const id = await publicado(p.olga, { ministerioId: coral.id })
    const { versao } = await ok(req('GET', `/ministerios/${coral.id}`, p.olga))
    await ok(req('PATCH', `/ministerios/${coral.id}`, p.olga, { versao, arquivado: true }))
    expect(await ve(p.caio, id)).toBe(true)
    expect(await ve(p.beto, id)).toBe(false)
  })
})

describe('mudar quem vê depois de criado, sem excluir', () => {
  it('a organização e a líder mudam; quem não cuida do encontro, não', async () => {
    const id = await publicado(p.lia, { soMinisterio: false })
    expect((await mudar(p.beto, id, { soMinisterio: true })).statusCode).toBe(403)
    expect((await mudar(p.leo, id, { soMinisterio: true })).statusCode).toBe(403)
    await ok(mudar(p.lia, id, { soMinisterio: true }))
    expect(await ve(p.beto, id)).toBe(false)
    await ok(mudar(p.olga, id, { soMinisterio: false }))
    expect(await ve(p.beto, id)).toBe(true)
    // O pedido do dono: o encontro era de toda a igreja e passa a ser só de um ministério.
    const geral = await publicado(p.olga, { ministerioId: null, soMinisterio: false })
    await ok(mudar(p.olga, geral, { ministerioId: musica, soMinisterio: true }))
    expect(await ve(p.caio, geral)).toBe(true)
    expect(await ve(p.beto, geral)).toBe(false)
    // Outro ministério: muda quem vê.
    await ok(mudar(p.olga, geral, { ministerioId: recepcao }))
    expect(await ve(p.leo, geral)).toBe(true)
    expect(await ve(p.caio, geral)).toBe(false)
  })

  it('sem ministério ou aberto ao público, "só o ministério" é recusado com explicação', async () => {
    const base = { titulo: 'Culto', categoria: 'Culto', inicio: '2027-05-01T19:00:00-03:00' }
    for (const extra of [
      { ministerioId: null, soMinisterio: true },
      { ministerioId: musica, soMinisterio: true, visibilidade: 'publica' },
    ]) {
      const r = await req('POST', '/eventos', p.olga, { ...base, ...extra })
      expect(r.statusCode).toBe(400)
      expect(r.json().erro).toBe('ministerio_necessario')
    }
    const geral = await publicado(p.olga, { ministerioId: null, soMinisterio: false })
    expect((await mudar(p.olga, geral, { soMinisterio: true })).statusCode).toBe(400)
    expect((await ok(req('GET', `/eventos/${geral}`, p.olga))).soMinisterio).toBe(false)
  })

  it('passar para o Geral ou abrir ao público desliga a restrição', async () => {
    const a = await publicado(p.olga)
    await ok(mudar(p.olga, a, { ministerioId: null }))
    expect((await ok(req('GET', `/eventos/${a}`, p.beto))).soMinisterio).toBe(false)
    const c = await publicado(p.olga)
    await ok(mudar(p.olga, c, { visibilidade: 'publica' }))
    expect((await ok(req('GET', `/eventos/${c}`, p.beto))).soMinisterio).toBe(false)
  })

  it('as cópias (duplicar, igual ao último e vários dias) nascem com a mesma escolha', async () => {
    const id = await publicado(p.lia)
    const copia = await ok(
      req('POST', `/eventos/${id}/duplicar`, p.lia, { inicio: '2027-05-08T19:00:00-03:00' }),
    )
    expect((await ok(req('GET', `/eventos/${copia.id}`, p.lia))).soMinisterio).toBe(true)
    const lote = await ok(
      req('POST', '/eventos/em-lote', p.lia, {
        titulo: 'Ensaio extra',
        categoria: 'Ensaio',
        soMinisterio: true,
        publicar: true,
        dias: [
          { data: '2027-05-10', hora: '19:00' },
          { data: '2027-05-11', hora: '19:00' },
        ],
      }),
    )
    for (const e of lote.eventos) expect(await ve(p.beto, e.id)).toBe(false)
  })
})

describe('repetição', () => {
  const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  const vistas = async (quem: Pessoa, serieId: string) =>
    (
      (await ok(req('GET', '/eventos?limite=200', quem))).eventos as { serieId: string | null }[]
    ).filter((e) => e.serieId === serieId).length

  it('nasce só do ministério e muda depois, inclusive nas datas editadas à parte', async () => {
    const s = await ok(
      req('POST', '/series', p.lia, {
        regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [3] },
        horaLocal: '19:30',
        inicioEm: amanha,
        titulo: 'Ensaio da semana',
        categoria: 'Ensaio',
        soMinisterio: true,
        publicar: true,
      }),
    )
    const todas = await vistas(p.caio, s.id)
    expect(todas).toBeGreaterThan(2)
    expect(await vistas(p.beto, s.id)).toBe(0)

    const detalhe = await ok(req('GET', `/series/${s.id}`, p.lia))
    expect(detalhe.so_ministerio).toBe(true)
    await ok(mudar(p.lia, detalhe.ocorrencias[1].id, { titulo: 'Ensaio geral' }))
    const mudarSerie = async (mudancas: object, extra: object = {}) => {
      const { versao } = await ok(req('GET', `/series/${s.id}`, p.lia))
      return ok(
        req('PATCH', `/series/${s.id}`, p.lia, { versao, escopo: 'serie', mudancas, ...extra }),
      )
    }
    await mudarSerie({ soMinisterio: false })
    expect(await vistas(p.beto, s.id)).toBe(todas)
    await mudarSerie({ soMinisterio: true })
    expect(await vistas(p.beto, s.id)).toBe(0)
    // Mudar a hora recria as datas: continuam só do ministério.
    await mudarSerie({ horaLocal: '20:00' })
    expect(await vistas(p.beto, s.id)).toBe(0)
    expect(await vistas(p.caio, s.id)).toBeGreaterThan(2)
  })
})
