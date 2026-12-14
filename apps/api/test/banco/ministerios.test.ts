import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Ministérios (ADR 0010, migração 0034). Elenco, todos na mesma igreja:
 *   Ada (admin), Olga (organizadora), Lia (membro, líder da Música), Léo (membro, líder da
 *   Recepção), Caio (membro da Música), Beto (membro comum) e Ana (quer ajudar). Otto é de outra
 *   igreja.
 * O líder faz tudo o que é do encontro, mas só nos encontros do ministério dele; não mexe no de
 * outro ministério nem no Geral, não troca o ministério do encontro para fora dos seus, e o banco
 * segura o mesmo sem a API. Membro comum continua sem escrever; organizador e admin, com tudo.
 */

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let outra: string
const p: Record<string, Pessoa> = {}
const v: Record<string, string> = {}
let musica: string
let recepcao: string

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
const req = (metodo: Metodo, caminho: string, quem: Pessoa, corpo?: object, c = com) =>
  app.inject({
    method: metodo,
    url: caminho.startsWith('/api/') ? caminho : `/api/v1/c/${c}${caminho}`,
    headers: quem.auth,
    ...(corpo ? { payload: corpo } : {}),
  })

const comoApi = <T = Record<string, unknown>>(quem: Pessoa, sql: string, params: unknown[] = []) =>
  b.comoApi<T>({ contaId: quem.id, comunidadeId: com }, sql, params)

let dia = 0
/** Um encontro novo pela API, em dias diferentes (no futuro), como `quem`. */
async function encontro(quem: Pessoa, extra: object = {}) {
  dia++
  const r = await req('POST', '/eventos', quem, {
    titulo: `Encontro ${dia}`,
    categoria: 'Outra',
    inicio: `2027-03-${String(dia).padStart(2, '0')}T19:00:00-03:00`,
    duracaoMin: 60,
    ...extra,
  })
  return r
}

async function criado(quem: Pessoa, extra: object = {}) {
  const r = await encontro(quem, extra)
  expect(r.statusCode, r.body).toBe(200)
  return r.json() as { id: string; versao: number }
}

async function notificacoesDe(quem: Pessoa, tipo = 'ministerios') {
  return (
    await b.su.query<{ titulo: string; corpo: string; recurso_tipo: string }>(
      `select titulo, corpo, recurso_tipo from uj.notificacoes
        where conta_id = $1 and tipo = $2 order by criado_em`,
      [quem.id, tipo],
    )
  ).rows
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
  outra = await criarComunidade(b, 'Igreja Vizinha')
  for (const [chave, nome, papel] of [
    ['ada', 'Ada', 'admin'],
    ['olga', 'Olga', 'organizador'],
    ['lia', 'Lia', 'membro'],
    ['leo', 'Léo', 'membro'],
    ['caio', 'Caio', 'membro'],
    ['beto', 'Beto', 'membro'],
    ['ana', 'Ana', 'membro'],
  ] as const) {
    p[chave] = await pessoaComSessao(b, app, config, nome)
    v[chave] = await vincular(b, p[chave].id, com, papel)
  }
  p['otto'] = await pessoaComSessao(b, app, config, 'Otto')
  v['otto'] = await vincular(b, p['otto'].id, outra, 'admin')
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('a organização monta os ministérios', () => {
  it('organizadora cria; membro não; nome repetido e área fora do catálogo são recusados', async () => {
    const r = await req('POST', '/ministerios', p['olga']!, {
      nome: '  Música  ',
      descricao: 'Louvor dos sábados',
      areas: ['musica_tocar', 'musica_cantar'],
    })
    expect(r.statusCode, r.body).toBe(200)
    musica = r.json().id
    const r2 = await req('POST', '/ministerios', p['ada']!, {
      nome: 'Recepção',
      areas: ['recepcao'],
    })
    expect(r2.statusCode).toBe(200)
    recepcao = r2.json().id
    expect((await req('POST', '/ministerios', p['beto']!, { nome: 'Meu' })).statusCode).toBe(403)
    const repetido = await req('POST', '/ministerios', p['olga']!, { nome: 'música' })
    expect(repetido.statusCode).toBe(409)
    expect(repetido.json().erro).toBe('nome_repetido')
    expect(
      (await req('POST', '/ministerios', p['olga']!, { nome: 'X', areas: ['inventada'] }))
        .statusCode,
    ).toBe(400)
    const lista = await req('GET', '/ministerios', p['beto']!)
    expect(lista.statusCode).toBe(200)
    expect(lista.json().ministerios.map((m: { nome: string }) => m.nome)).toEqual([
      'Música',
      'Recepção',
    ])
  })

  it('só a organização nomeia líder; a pessoa é avisada (preferência "Ministérios")', async () => {
    expect(
      (await req('PUT', `/ministerios/${musica}/lideres/${v['lia']}`, p['olga']!)).statusCode,
    ).toBe(200)
    expect(
      (await req('PUT', `/ministerios/${recepcao}/lideres/${v['leo']}`, p['ada']!)).statusCode,
    ).toBe(200)
    // Ninguém se torna líder sozinho, nem nomeia outro líder.
    expect(
      (await req('PUT', `/ministerios/${musica}/lideres/${v['beto']}`, p['lia']!)).statusCode,
    ).toBe(403)
    expect(
      (await req('PUT', `/ministerios/${musica}/lideres/${v['beto']}`, p['beto']!)).statusCode,
    ).toBe(403)
    expect(await notificacoesDe(p['lia']!)).toEqual([
      {
        titulo: 'Ministérios',
        corpo: 'Você agora é líder do ministério Música.',
        recurso_tipo: 'ministerio_lider',
      },
    ])
    // O sino abre o ministério.
    const caixa = await req('GET', '/api/v1/eu/notificacoes/caixa', p['lia']!)
    const n = caixa.json().notificacoes.find((x: { tipo: string }) => x.tipo === 'ministerios')
    expect(n.destino).toEqual({ tela: 'ministerio', comunidadeId: com, ministerioId: musica })
  })

  it('GET /eu e o detalhe da comunidade dizem o que a pessoa lidera', async () => {
    const eu = await req('GET', '/api/v1/eu', p['lia']!)
    expect(eu.json().comunidades[0].ministerios).toEqual([
      { id: musica, nome: 'Música', funcao: 'lider' },
    ])
    const c = await req('GET', '', p['lia']!)
    expect(c.json().ministeriosQueLidero).toEqual([musica])
    expect(c.json().meusMinisterios).toEqual([{ id: musica, nome: 'Música', funcao: 'lider' }])
    expect((await req('GET', '', p['beto']!)).json().ministeriosQueLidero).toEqual([])
  })
})

describe('o líder acrescenta e tira membros do próprio ministério', () => {
  it('acrescenta (a pessoa é avisada), repetir não duplica; outro ministério, não', async () => {
    const r = await req('POST', `/ministerios/${musica}/membros`, p['lia']!, {
      vinculoId: v['caio'],
    })
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toEqual({ vinculoId: v['caio'], funcao: 'membro', jaParticipava: false })
    const de2 = await req('POST', `/ministerios/${musica}/membros`, p['lia']!, {
      vinculoId: v['caio'],
    })
    expect(de2.json().jaParticipava).toBe(true)
    expect(await notificacoesDe(p['caio']!)).toEqual([
      {
        titulo: 'Ministérios',
        corpo: 'Você agora faz parte do ministério Música.',
        recurso_tipo: 'ministerio',
      },
    ])
    expect(
      (await req('POST', `/ministerios/${recepcao}/membros`, p['lia']!, { vinculoId: v['beto'] }))
        .statusCode,
    ).toBe(403)
    expect(
      (await req('POST', `/ministerios/${musica}/membros`, p['beto']!, { vinculoId: v['beto'] }))
        .statusCode,
    ).toBe(403)
  })

  it('tira membro; não tira líder (é da organização)', async () => {
    expect(
      (await req('PUT', `/ministerios/${musica}/lideres/${v['leo']}`, p['olga']!)).statusCode,
    ).toBe(200)
    expect(
      (await req('DELETE', `/ministerios/${musica}/membros/${v['leo']}`, p['lia']!)).statusCode,
    ).toBe(403)
    // A organização tira a liderança (Léo fica como membro) e depois tira do ministério.
    const tirar = await req('DELETE', `/ministerios/${musica}/lideres/${v['leo']}`, p['olga']!)
    expect(tirar.json()).toEqual({ vinculoId: v['leo'], funcao: 'membro' })
    expect(
      (await req('DELETE', `/ministerios/${musica}/membros/${v['leo']}`, p['lia']!)).statusCode,
    ).toBe(200)
    expect(
      (await req('DELETE', `/ministerios/${musica}/membros/${v['leo']}`, p['lia']!)).statusCode,
    ).toBe(404)
  })

  it('detalhe: líderes, membros e o que cada um pode', async () => {
    const r = await req('GET', `/ministerios/${musica}`, p['lia']!)
    expect(r.statusCode).toBe(200)
    const d = r.json()
    expect(d.lideres.map((x: { nome: string }) => x.nome)).toEqual(['Lia'])
    expect(d.membros.map((x: { nome: string }) => x.nome)).toEqual(['Caio'])
    expect(d).toMatchObject({
      minhaFuncao: 'lider',
      possoGerenciar: false,
      possoNomearLider: false,
      possoGerenciarMembros: true,
      possoCriarEncontro: true,
    })
    const beto = (await req('GET', `/ministerios/${musica}`, p['beto']!)).json()
    expect(beto).toMatchObject({
      minhaFuncao: null,
      possoGerenciarMembros: false,
      possoCriarEncontro: false,
    })
  })

  it('no banco, sem a API: o líder não grava líder, não mexe em outro ministério nem tira líder', async () => {
    await expect(
      comoApi(
        p['lia']!,
        `insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id, funcao)
         values ($1, $2, $3, 'lider')`,
        [com, musica, v['beto']],
      ),
    ).rejects.toThrow(/row-level security/)
    await expect(
      comoApi(
        p['lia']!,
        `insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id)
         values ($1, $2, $3)`,
        [com, recepcao, v['beto']],
      ),
    ).rejects.toThrow(/row-level security/)
    expect(
      await comoApi(
        p['lia']!,
        'delete from uj.ministerio_participantes where ministerio_id = $1 and vinculo_id = $2 returning id',
        // O próprio registro ela pode apagar (é "sair do ministério", M3, em ministerios-pontas).
        [recepcao, v['leo']],
      ),
    ).toEqual([])
    // Promover um membro a líder: a linha nova não passa.
    await expect(
      comoApi(
        p['lia']!,
        "update uj.ministerio_participantes set funcao = 'lider' where vinculo_id = $1",
        [v['caio']],
      ),
    ).rejects.toThrow(/row-level security/)
    // Membro comum não grava participação; ninguém cria ministério sem ser da organização.
    await expect(
      comoApi(
        p['beto']!,
        'insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id) values ($1, $2, $3)',
        [com, musica, v['beto']],
      ),
    ).rejects.toThrow(/row-level security/)
    await expect(
      comoApi(p['lia']!, "insert into uj.ministerios (comunidade_id, nome) values ($1, 'Outro')", [
        com,
      ]),
    ).rejects.toThrow(/row-level security/)
  })
})

describe('encontros do ministério', () => {
  let doLia: { id: string; versao: number }
  let daRecepcao: { id: string; versao: number }
  let geral: { id: string; versao: number }

  beforeAll(async () => {
    daRecepcao = await criado(p['olga']!, { ministerioId: recepcao })
    geral = await criado(p['olga']!)
  })

  it('a líder cria (já marcado com o único ministério dela), publica, edita, monta e convoca', async () => {
    doLia = await criado(p['lia']!)
    const detalhe = (await req('GET', `/eventos/${doLia.id}`, p['lia']!)).json()
    expect(detalhe.ministerio).toEqual({ id: musica, nome: 'Música', arquivado: false })
    expect(detalhe.possoOrganizar).toBe(true)
    // O rascunho é dela: a líder vê, o membro comum não (só a organização vê rascunho de todos).
    expect((await req('GET', `/eventos/${doLia.id}`, p['beto']!)).statusCode).toBe(404)
    expect((await req('GET', `/eventos/${doLia.id}`, p['olga']!)).statusCode).toBe(200)

    const editar = await req('PATCH', `/eventos/${doLia.id}`, p['lia']!, {
      versao: doLia.versao,
      titulo: 'Ensaio do louvor',
    })
    expect(editar.statusCode, editar.body).toBe(200)
    const etapa = await req('POST', `/eventos/${doLia.id}/etapas`, p['lia']!, {
      titulo: 'Louvor',
      duracaoMin: 30,
    })
    expect(etapa.statusCode, etapa.body).toBe(200)
    for (const [rota, corpo] of [
      ['tarefas', { titulo: 'Levar as partituras' }],
      ['materiais', { nome: 'Cabos' }],
      ['checklist', { tipo: 'preparacao', texto: 'Afinar' }],
      ['notas', { texto: 'Lembrar do teclado' }],
      ['anexos', { titulo: 'Playlist', url: 'https://exemplo.test/playlist' }],
    ] as const) {
      const r = await req('POST', `/eventos/${doLia.id}/${rota}`, p['lia']!, corpo)
      expect(r.statusCode, `${rota}: ${r.body}`).toBe(200)
    }
    // Convoca qualquer pessoa da igreja, inclusive quem não é do ministério; e a si mesma
    // (já confirmada, como a organização).
    const convocar = await req('POST', `/eventos/${doLia.id}/atribuicoes/lote`, p['lia']!, {
      funcao: 'Teclado',
      vinculoIds: [v['caio'], v['beto'], v['lia']],
    })
    expect(convocar.statusCode, convocar.body).toBe(200)
    const estados = Object.fromEntries(
      (convocar.json().criadas as { vinculoId: string; estado: string }[]).map((a) => [
        a.vinculoId,
        a.estado,
      ]),
    )
    expect(estados).toEqual({
      [v['caio']!]: 'pendente',
      [v['beto']!]: 'pendente',
      [v['lia']!]: 'confirmada',
    })
    const um = await req('POST', `/eventos/${doLia.id}/atribuicoes`, p['lia']!, {
      vinculoId: v['ana'],
      funcao: 'Voz',
    })
    expect(um.statusCode).toBe(200)
    expect(
      (await req('DELETE', `/eventos/${doLia.id}/atribuicoes/${um.json().id}`, p['lia']!))
        .statusCode,
    ).toBe(200)
    // A líder vê as notas internas do encontro dela.
    expect((await req('GET', `/eventos/${doLia.id}`, p['lia']!)).json().notas).toHaveLength(1)
    expect((await req('GET', `/eventos/${doLia.id}`, p['olga']!)).json().notas).toHaveLength(1)

    const publicar = await req('POST', `/eventos/${doLia.id}/status`, p['lia']!, {
      status: 'publicado',
    })
    expect(publicar.statusCode, publicar.body).toBe(200)
    // Publicado, o membro comum vê; as notas internas, não.
    const beto = await req('GET', `/eventos/${doLia.id}`, p['beto']!)
    expect(beto.statusCode).toBe(200)
    expect(beto.json()).toMatchObject({ possoOrganizar: false, notas: [] })
    expect(
      (await req('POST', `/eventos/${doLia.id}/lembrar-pendentes`, p['lia']!)).statusCode,
    ).toBe(200)
    const sugestoes = await req(
      'GET',
      `/eventos/${doLia.id}/sugestoes-de-convocacao?funcao=Bateria`,
      p['lia']!,
    )
    expect(sugestoes.statusCode).toBe(200)
    expect(sugestoes.json().ministerio).toEqual({ id: musica, nome: 'Música' })
    expect(new Set(sugestoes.json().doMinisterio)).toEqual(new Set([v['lia'], v['caio']]))
  })

  it('a líder edita tarefa, material e item do próprio encontro (título, responsável)', async () => {
    const base = `/eventos/${doLia.id}`
    const tarefa = (await req('POST', `${base}/tarefas`, p['lia']!, { titulo: 'Afinar' })).json()
    const material = (
      await req('POST', `${base}/materiais`, p['lia']!, { nome: 'Pedestal' })
    ).json()
    const item = (
      await req('POST', `${base}/checklist`, p['lia']!, { tipo: 'preparacao', texto: 'Ligar' })
    ).json()
    for (const [rota, corpo] of [
      [`tarefas/${tarefa.id}`, { titulo: 'Afinar o violão', responsavelVinculoId: v['caio'] }],
      [`materiais/${material.id}`, { nome: 'Dois pedestais' }],
      [`checklist/${item.id}`, { texto: 'Ligar a mesa' }],
    ] as const) {
      const r = await req('PATCH', `${base}/${rota}`, p['lia']!, corpo)
      expect(r.statusCode, `${rota}: ${r.body}`).toBe(200)
    }
    // O membro comum continua sem editar o que não é dele.
    expect(
      (await req('PATCH', `${base}/tarefas/${tarefa.id}`, p['beto']!, { titulo: 'Outro' }))
        .statusCode,
    ).not.toBe(200)
  })

  it('não cria no ministério de outro, nem Geral; com dois ministérios, precisa escolher', async () => {
    expect((await encontro(p['lia']!, { ministerioId: recepcao })).statusCode).toBe(403)
    expect((await encontro(p['lia']!, { ministerioId: null })).statusCode).toBe(403)
    expect((await encontro(p['beto']!)).statusCode).toBe(403)
    expect((await encontro(p['beto']!, { ministerioId: musica })).statusCode).toBe(403)
    // Lia passa a liderar também a Recepção: sem dizer qual, a API pede para escolher.
    await req('PUT', `/ministerios/${recepcao}/lideres/${v['lia']}`, p['olga']!)
    const sem = await encontro(p['lia']!)
    expect(sem.statusCode).toBe(400)
    expect(sem.json().mensagem).toBe('Escolha o ministério do encontro.')
    await req('DELETE', `/ministerios/${recepcao}/lideres/${v['lia']}`, p['olga']!)
    await req('DELETE', `/ministerios/${recepcao}/membros/${v['lia']}`, p['olga']!)
  })

  it('não mexe no encontro de outro ministério nem no Geral (403 em tudo que é do encontro)', async () => {
    for (const ev of [daRecepcao, geral]) {
      const tentativas: [Metodo, string, object | undefined][] = [
        ['PATCH', `/eventos/${ev.id}`, { versao: ev.versao, titulo: 'Tomado' }],
        ['POST', `/eventos/${ev.id}/status`, { status: 'publicado' }],
        ['DELETE', `/eventos/${ev.id}`, undefined],
        ['POST', `/eventos/${ev.id}/duplicar`, { inicio: '2027-05-01T10:00:00-03:00' }],
        ['POST', `/eventos/${ev.id}/etapas`, { titulo: 'X', duracaoMin: 5 }],
        ['POST', `/eventos/${ev.id}/atribuicoes`, { vinculoId: v['caio'], funcao: 'Voz' }],
        ['POST', `/eventos/${ev.id}/atribuicoes/lote`, { funcao: 'Voz', vinculoIds: [v['caio']] }],
        ['POST', `/eventos/${ev.id}/tarefas`, { titulo: 'Tarefa' }],
        ['POST', `/eventos/${ev.id}/notas`, { texto: 'Nota' }],
        ['POST', `/eventos/${ev.id}/anexos`, { titulo: 'L', url: 'https://exemplo.test/x' }],
        ['POST', `/eventos/${ev.id}/copiar`, {}],
      ]
      for (const [metodo, rota, corpo] of tentativas) {
        // O rascunho de outro ministério nem aparece para a líder (404); o resto, 403.
        const r = await req(metodo, rota, p['lia']!, corpo)
        expect([403, 404], `${metodo} ${rota}: ${r.statusCode}`).toContain(r.statusCode)
      }
    }
    // Publicado, o encontro da Recepção é visto pela líder da Música, e ela continua sem mexer.
    await req('POST', `/eventos/${daRecepcao.id}/status`, p['olga']!, { status: 'publicado' })
    const atual = (await req('GET', `/eventos/${daRecepcao.id}`, p['lia']!)).json()
    expect(atual.possoOrganizar).toBe(false)
    expect(
      (
        await req('PATCH', `/eventos/${daRecepcao.id}`, p['lia']!, {
          versao: atual.versao,
          titulo: 'Tomado',
        })
      ).statusCode,
    ).toBe(403)
    expect(
      (
        await req('POST', `/eventos/${daRecepcao.id}/ao-vivo`, p['lia']!, {
          comando: 'assumir',
          versao: 0,
        })
      ).statusCode,
    ).toBe(403)
  })

  it('não troca o ministério do encontro para fora dos seus (nem Geral); a organização troca', async () => {
    const atual = (await req('GET', `/eventos/${doLia.id}`, p['lia']!)).json()
    for (const ministerioId of [recepcao, null]) {
      const r = await req('PATCH', `/eventos/${doLia.id}`, p['lia']!, {
        versao: atual.versao,
        ministerioId,
      })
      expect(r.statusCode).toBe(403)
    }
    const r = await req('PATCH', `/eventos/${doLia.id}`, p['olga']!, {
      versao: atual.versao,
      ministerioId: null,
    })
    expect(r.statusCode, r.body).toBe(200)
    // Agora é Geral: a líder perdeu o encontro.
    const depois = (await req('GET', `/eventos/${doLia.id}`, p['lia']!)).json()
    expect(depois.ministerio).toBeNull()
    expect(
      (
        await req('PATCH', `/eventos/${doLia.id}`, p['lia']!, {
          versao: depois.versao,
          titulo: 'Tomado',
        })
      ).statusCode,
    ).toBe(403)
    // A admin devolve à Música.
    expect(
      (
        await req('PATCH', `/eventos/${doLia.id}`, p['ada']!, {
          versao: depois.versao,
          ministerioId: musica,
        })
      ).statusCode,
    ).toBe(200)
  })

  it('no banco, sem a API: a líder grava só no próprio ministério e não leva o encontro para fora', async () => {
    const inserir = (ministerioId: string | null) =>
      comoApi<{ id: string }>(
        p['lia']!,
        `insert into uj.eventos (comunidade_id, titulo, categoria, inicio, duracao_min, fuso, ministerio_id)
         values ($1, 'Direto', 'Outra', now() + interval '30 days', 60, 'America/Sao_Paulo', $2)
         returning id`,
        [com, ministerioId],
      )
    const [meu] = await inserir(musica)
    expect(meu?.id).toBeDefined()
    await expect(inserir(recepcao)).rejects.toThrow(/row-level security/)
    await expect(inserir(null)).rejects.toThrow(/row-level security/)
    // Trocar para fora dos seus: a linha nova não passa.
    await expect(
      comoApi(p['lia']!, 'update uj.eventos set ministerio_id = $2 where id = $1', [
        meu!.id,
        recepcao,
      ]),
    ).rejects.toThrow(/row-level security/)
    await expect(
      comoApi(p['lia']!, 'update uj.eventos set ministerio_id = null where id = $1', [meu!.id]),
    ).rejects.toThrow(/row-level security/)
    // Encontro de outro ministério e Geral: nenhuma linha muda; filhos não entram.
    for (const ev of [daRecepcao, geral]) {
      expect(
        await comoApi(
          p['lia']!,
          "update uj.eventos set titulo = 'Tomado' where id = $1 returning id",
          [ev.id],
        ),
      ).toEqual([])
      await expect(
        comoApi(
          p['lia']!,
          "insert into uj.etapas (comunidade_id, evento_id, ordem, titulo, duracao_min) values ($1, $2, 9, 'X', 5)",
          [com, ev.id],
        ),
      ).rejects.toThrow(/row-level security/)
      await expect(
        comoApi(
          p['lia']!,
          'insert into uj.atribuicoes (comunidade_id, evento_id, vinculo_id) values ($1, $2, $3)',
          [com, ev.id, v['caio']],
        ),
      ).rejects.toThrow(/row-level security/)
    }
    // No dela, os filhos entram.
    expect(
      await comoApi(
        p['lia']!,
        "insert into uj.etapas (comunidade_id, evento_id, ordem, titulo, duracao_min) values ($1, $2, 0, 'Louvor', 15) returning id",
        [com, meu!.id],
      ),
    ).toHaveLength(1)
    // Membro comum não escreve em encontro nenhum, nem no da Música.
    await expect(
      comoApi(
        p['beto']!,
        `insert into uj.eventos (comunidade_id, titulo, categoria, inicio, duracao_min, fuso, ministerio_id)
         values ($1, 'Beto', 'Outra', now() + interval '30 days', 60, 'America/Sao_Paulo', $2)`,
        [com, musica],
      ),
    ).rejects.toThrow(/row-level security/)
    expect(
      await comoApi(p['beto']!, "update uj.eventos set titulo = 'X' where id = $1 returning id", [
        meu!.id,
      ]),
    ).toEqual([])
    // A organização e a admin seguem com tudo, inclusive o Geral.
    expect(
      await comoApi(
        p['olga']!,
        "update uj.eventos set titulo = 'Geral' where id = $1 returning id",
        [geral.id],
      ),
    ).toHaveLength(1)
  })

  it('a Agenda filtra por ministério e pelo Geral', async () => {
    const soMusica = (await req('GET', `/eventos?ministerio=${musica}`, p['beto']!)).json().eventos
    expect(soMusica.length).toBeGreaterThan(0)
    for (const e of soMusica) expect(e.ministerio.id).toBe(musica)
    const soGeral = (await req('GET', '/eventos?ministerio=geral', p['olga']!)).json().eventos
    expect(soGeral.map((e: { id: string }) => e.id)).toContain(geral.id)
    for (const e of soGeral) expect(e.ministerio).toBeNull()
    expect((await req('GET', '/eventos?ministerio=qualquer', p['beto']!)).statusCode).toBe(400)
    // Ministério de outra igreja no filtro: 404, como um id trocado no caminho.
    const deLa = await req('POST', '/ministerios', p['otto']!, { nome: 'Coral' }, outra)
    expect(deLa.statusCode).toBe(200)
    expect((await req('GET', `/eventos?ministerio=${deLa.json().id}`, p['beto']!)).statusCode).toBe(
      404,
    )
  })

  it('o rascunho do ministério chega à líder pelo log de sincronização (e não ao membro comum)', async () => {
    const novo = await criado(p['lia']!)
    // Direto na política de `uj.mudancas` (a rota segue a marca d'água do cluster inteiro, que
    // outros arquivos de teste seguram; ver o projeto 'banco-marca-dagua').
    const linhas = (quem: Pessoa) =>
      comoApi(
        quem,
        "select registro_id from uj.mudancas where tabela = 'eventos' and registro_id = $1",
        [novo.id],
      )
    expect((await linhas(p['lia']!)).length).toBeGreaterThan(0)
    expect(await linhas(p['beto']!)).toEqual([])
    expect((await linhas(p['olga']!)).length).toBeGreaterThan(0)
  })
})

describe('a página do ministério da versão C (D135)', () => {
  it('o próximo encontro diz onde é e quem falta responder; cada pessoa, o que costuma fazer', async () => {
    const local = (
      await b.su.query<{ id: string }>(
        `insert into uj.locais (comunidade_id, nome, tipo) values ($1, 'Salão da igreja', 'interno')
         returning id`,
        [com],
      )
    ).rows[0]!.id
    const proximo = await criado(p['olga']!, {
      ministerioId: musica,
      inicio: '2027-01-10T19:30:00-03:00',
    })
    const passado = await criado(p['olga']!, { ministerioId: musica })
    await b.su.query('update uj.eventos set local_id = $2 where id = $1', [proximo.id, local])
    await b.su.query(
      "update uj.eventos set inicio = now() - interval '30 days', status = 'encerrado' where id = $1",
      [passado.id],
    )
    const escalar = (evento: string, vinculo: string, funcao: string, estado: string) =>
      b.su.query(
        `insert into uj.atribuicoes (comunidade_id, evento_id, vinculo_id, funcao, estado)
         values ($1, $2, $3, $4, $5)`,
        [com, evento, vinculo, funcao, estado],
      )
    await escalar(proximo.id, v['caio']!, 'Violão', 'pendente')
    await escalar(proximo.id, v['lia']!, 'Vocal', 'confirmada')
    await escalar(passado.id, v['caio']!, 'Violão', 'confirmada')
    await escalar(passado.id, v['caio']!, 'integrante', 'confirmada')
    for (const [titulo, arquivada] of [
      ['Hino da manhã', false],
      ['Canção antiga', true],
    ] as const) {
      await b.su.query(
        `insert into uj.musicas (comunidade_id, titulo, arquivada, criado_por) values ($1, $2, $3, $4)`,
        [com, titulo, arquivada, p['olga']!.id],
      )
    }

    const d = (await req('GET', `/ministerios/${musica}`, p['olga']!)).json()
    expect(d.proximosEncontros[0]).toMatchObject({
      id: proximo.id,
      localNome: 'Salão da igreja',
      escalados: 2,
      semResposta: 1,
    })
    const caio = d.membros.find((x: { nome: string }) => x.nome === 'Caio')
    // "integrante" não é função de etiqueta; o encontro passado conta, o futuro sem resposta não.
    expect(caio.funcaoMaisFeita).toBe('Violão')
    // Lia já confirmou Teclado em outro encontro deste arquivo: a etiqueta é a mais feita.
    expect(typeof d.lideres[0].funcaoMaisFeita).toBe('string')
    expect(d.musicas).toBe(1)
    // A Recepção não toca nem canta: nada de músicas.
    expect((await req('GET', `/ministerios/${recepcao}`, p['olga']!)).json().musicas).toBeNull()
  })
})

describe('repetições (séries) do ministério (D92)', () => {
  const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  const serie = (extra: object = {}) => ({
    regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [3] },
    horaLocal: '19:30',
    inicioEm: amanha,
    titulo: 'Ensaio da semana',
    categoria: 'Ensaio',
    ...extra,
  })
  const ministeriosDasOcorrencias = async (serieId: string) =>
    (
      await b.su.query<{ ministerio_id: string | null }>(
        'select distinct ministerio_id from uj.eventos where serie_id = $1',
        [serieId],
      )
    ).rows.map((l) => l.ministerio_id)
  let daLia: string

  it('a líder cria a repetição já no ministério dela, e cada ocorrência nasce nele', async () => {
    const r = await req('POST', '/series', p['lia']!, serie())
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json().ocorrencias).toBeGreaterThan(0)
    daLia = r.json().id
    expect(await ministeriosDasOcorrencias(daLia)).toEqual([musica])
    const detalhe = await req('GET', `/series/${daLia}`, p['lia']!)
    expect(detalhe.statusCode).toBe(200)
    expect(detalhe.json().ministerio_id).toBe(musica)
  })

  it('não cria no Geral nem em outro ministério; membro comum, nada', async () => {
    expect(
      (await req('POST', '/series', p['lia']!, serie({ ministerioId: null }))).statusCode,
    ).toBe(403)
    expect(
      (await req('POST', '/series', p['lia']!, serie({ ministerioId: recepcao }))).statusCode,
    ).toBe(403)
    expect((await req('POST', '/series', p['beto']!, serie())).statusCode).toBe(403)
  })

  it('outro líder não vê nem mexe na repetição (404); membro comum leva 403', async () => {
    expect((await req('GET', `/series/${daLia}`, p['leo']!)).statusCode).toBe(404)
    expect(
      (
        await req('POST', `/series/${daLia}/encerrar`, p['leo']!, {
          aPartirDe: amanha,
          motivo: 'Teste de acesso',
        })
      ).statusCode,
    ).toBe(404)
    expect((await req('GET', `/series/${daLia}`, p['beto']!)).statusCode).toBe(403)
    const geral = await req('POST', '/series', p['olga']!, serie({ titulo: 'Culto de quarta' }))
    expect(geral.statusCode).toBe(200)
    expect(await ministeriosDasOcorrencias(geral.json().id)).toEqual([null])
    expect((await req('GET', `/series/${geral.json().id}`, p['lia']!)).statusCode).toBe(404)
  })

  it('a líder edita a série toda; não a leva para fora; a organização leva', async () => {
    const atual = (await req('GET', `/series/${daLia}`, p['lia']!)).json()
    const editar = await req('PATCH', `/series/${daLia}`, p['lia']!, {
      versao: atual.versao,
      escopo: 'serie',
      mudancas: { titulo: 'Ensaio da banda' },
    })
    expect(editar.statusCode, editar.body).toBe(200)
    const depois = (await req('GET', `/series/${daLia}`, p['lia']!)).json()
    expect(
      (
        await req('PATCH', `/series/${daLia}`, p['lia']!, {
          versao: depois.versao,
          escopo: 'serie',
          mudancas: { ministerioId: recepcao },
        })
      ).statusCode,
    ).toBe(403)
    const mover = await req('PATCH', `/series/${daLia}`, p['olga']!, {
      versao: depois.versao,
      escopo: 'serie',
      mudancas: { ministerioId: recepcao },
    })
    expect(mover.statusCode, mover.body).toBe(200)
    expect(await ministeriosDasOcorrencias(daLia)).toEqual([recepcao])
    expect((await req('GET', `/series/${daLia}`, p['lia']!)).statusCode).toBe(404)
    expect((await req('GET', `/series/${daLia}`, p['leo']!)).statusCode).toBe(200)
  })

  it('o líder encerra a repetição do ministério dele', async () => {
    const r = await req('POST', `/series/${daLia}/encerrar`, p['leo']!, {
      aPartirDe: amanha,
      motivo: 'Fim dos ensaios',
    })
    expect(r.statusCode, r.body).toBe(200)
  })

  it('ministério arquivado: a ocorrência nova da repetição ainda nasce nele (tarefa noturna)', async () => {
    const cozinha = (await req('POST', '/ministerios', p['olga']!, { nome: 'Cozinha' })).json()
    const s = await req('POST', '/series', p['olga']!, serie({ ministerioId: cozinha.id }))
    expect(s.statusCode, s.body).toBe(200)
    const arquivar = await req('PATCH', `/ministerios/${cozinha.id}`, p['olga']!, {
      versao: cozinha.versao,
      arquivado: true,
    })
    expect(arquivar.statusCode, arquivar.body).toBe(200)
    // Como a materialização faz: sem `ministerio_id`, herdado da série pelo banco.
    const { rows } = await b.su.query<{ ministerio_id: string }>(
      `insert into uj.eventos (comunidade_id, serie_id, ocorrencia_original, titulo, categoria,
         inicio, duracao_min, fuso, status, criado_por)
       values ($1, $2, '2030-01-02T22:30:00Z', 'Ensaio', 'Ensaio', '2030-01-02T22:30:00Z', 60,
         'America/Sao_Paulo', 'rascunho', $3)
       returning ministerio_id`,
      [com, s.json().id, p['olga']!.id],
    )
    expect(rows[0]!.ministerio_id).toBe(cozinha.id)
    // Encontro avulso novo nele continua recusado.
    expect((await encontro(p['olga']!, { ministerioId: cozinha.id })).statusCode).toBe(409)
    // Dividir a repetição ("esta e as próximas") não esbarra no arquivado: a parte nova fica nele.
    const ocorrencia = (
      await b.su.query<{ id: string }>(
        `select id from uj.eventos where serie_id = $1 and inicio > now() order by inicio
          offset 1 limit 1`,
        [s.json().id],
      )
    ).rows[0]!
    const atual = (await req('GET', `/series/${s.json().id}`, p['olga']!)).json()
    const dividir = await req('PATCH', `/series/${s.json().id}`, p['olga']!, {
      versao: atual.versao,
      escopo: 'a_partir_de',
      aPartirDoEvento: ocorrencia.id,
      mudancas: { titulo: 'Ensaio novo' },
    })
    expect(dividir.statusCode, dividir.body).toBe(200)
    expect(await ministeriosDasOcorrencias(dividir.json().serieId)).toEqual([cozinha.id])
    // Reativa: os testes de arquivar, adiante, contam os arquivados.
    const reativar = await req('PATCH', `/ministerios/${cozinha.id}`, p['olga']!, {
      versao: arquivar.json().versao,
      arquivado: false,
    })
    expect(reativar.statusCode, reativar.body).toBe(200)
  })
})

describe('"Quem quer ajudar" para o líder', () => {
  it('Ana marca Música e Cozinha: a líder da Música é avisada; o da Recepção, não', async () => {
    const r = await req('PUT', '/interesses/meus', p['ana']!, {
      areas: ['cozinha', 'musica_tocar'],
    })
    expect(r.statusCode).toBe(200)
    expect(await notificacoesDe(p['lia']!, 'interesses')).toHaveLength(1)
    expect(await notificacoesDe(p['leo']!, 'interesses')).toEqual([])
    // No sino da líder, só as áreas da Música (a Cozinha não é da conta dela).
    const caixa = (await req('GET', '/api/v1/eu/notificacoes/caixa', p['lia']!)).json()
    const n = caixa.notificacoes.find((x: { tipo: string }) => x.tipo === 'interesses')
    expect(n.assunto).toContain('Ana quer ajudar em')
    expect(n.assunto).toContain('Música')
    expect(n.assunto).not.toContain('Cozinha')
  })

  it('a líder vê só quem é das áreas dela, e só essas áreas; o líder da Recepção, ninguém', async () => {
    const lia = await req('GET', '/interesses', p['lia']!)
    expect(lia.statusCode).toBe(200)
    const pessoas = lia.json().pessoas as {
      vinculoId: string
      areas: string[]
      ministerios: { id: string; jaParticipa: boolean }[]
    }[]
    expect(pessoas.map((x) => x.vinculoId)).toEqual([v['ana']])
    expect(pessoas[0]!.areas).toEqual(['musica_tocar'])
    expect(pessoas[0]!.ministerios).toEqual([{ id: musica, nome: 'Música', jaParticipa: false }])
    expect((await req('GET', '/interesses', p['leo']!)).json().pessoas).toEqual([])
    expect((await req('GET', '/interesses', p['beto']!)).statusCode).toBe(403)
    // A organização continua vendo tudo.
    const olga = (await req('GET', '/interesses', p['olga']!)).json().pessoas
    expect(olga[0].areas).toEqual(['musica_tocar', 'cozinha'])
    // No banco: a líder lê a linha; o líder da Recepção, não.
    expect(await comoApi(p['lia']!, 'select id from uj.interesses')).toHaveLength(1)
    expect(await comoApi(p['leo']!, 'select id from uj.interesses')).toEqual([])
  })

  it('a líder acompanha e traz a pessoa para o ministério; o outro líder leva 404', async () => {
    const r = await req('PUT', `/interesses/${v['ana']}/acompanhamento`, p['lia']!, {
      estado: 'vou_falar',
    })
    expect(r.statusCode, r.body).toBe(200)
    expect(
      (
        await req('PUT', `/interesses/${v['ana']}/acompanhamento`, p['leo']!, {
          estado: 'conversamos',
        })
      ).statusCode,
    ).toBe(404)
    expect(
      (
        await req('PUT', `/interesses/${v['ana']}/acompanhamento`, p['beto']!, {
          estado: 'conversamos',
        })
      ).statusCode,
    ).toBe(403)
    const trazer = await req('POST', `/ministerios/${musica}/membros`, p['lia']!, {
      vinculoId: v['ana'],
    })
    expect(trazer.statusCode).toBe(200)
    const pessoa = (await req('GET', '/interesses', p['lia']!)).json().pessoas[0]
    expect(pessoa.ministerios).toEqual([{ id: musica, nome: 'Música', jaParticipa: true }])
    // M6: trazer fecha o acompanhamento ("Já conversamos"), por quem trouxe.
    expect(pessoa.acompanhamento).toMatchObject({ estado: 'conversamos', porMim: true })
  })
})

describe('arquivar, sair da comunidade, exportar e preferência', () => {
  it('arquivado: some da lista e a liderança deixa de valer; reativar devolve', async () => {
    const atual = (await req('GET', `/ministerios/${musica}`, p['olga']!)).json()
    expect(
      (
        await req('PATCH', `/ministerios/${musica}`, p['lia']!, {
          versao: atual.versao,
          arquivado: true,
        })
      ).statusCode,
    ).toBe(403)
    const arquivar = await req('PATCH', `/ministerios/${musica}`, p['olga']!, {
      versao: atual.versao,
      arquivado: true,
    })
    expect(arquivar.statusCode, arquivar.body).toBe(200)
    expect(
      (await req('GET', '/ministerios', p['beto']!))
        .json()
        .ministerios.map((m: { id: string }) => m.id),
    ).not.toContain(musica)
    expect(
      (await req('GET', '/ministerios?arquivados=sim', p['olga']!)).json().ministerios,
    ).toHaveLength(1)
    expect((await req('GET', '/ministerios?arquivados=sim', p['beto']!)).statusCode).toBe(403)
    expect((await encontro(p['lia']!, { ministerioId: musica })).statusCode).toBe(403)
    expect((await encontro(p['olga']!, { ministerioId: musica })).statusCode).toBe(409)
    const reativar = await req('PATCH', `/ministerios/${musica}`, p['olga']!, {
      versao: arquivar.json().versao,
      arquivado: false,
    })
    expect(reativar.statusCode).toBe(200)
    expect((await encontro(p['lia']!, { ministerioId: musica })).statusCode).toBe(200)
  })

  it('ministério arquivado: a organização ainda tira a liderança (e não nomeia líder novo)', async () => {
    const r = await req('POST', '/ministerios', p['olga']!, { nome: 'Teatro' })
    const teatro = r.json().id as string
    expect(
      (await req('PUT', `/ministerios/${teatro}/lideres/${v['ada']}`, p['olga']!)).statusCode,
    ).toBe(200)
    const atual = (await req('GET', `/ministerios/${teatro}`, p['olga']!)).json()
    expect(
      (
        await req('PATCH', `/ministerios/${teatro}`, p['olga']!, {
          versao: atual.versao,
          arquivado: true,
        })
      ).statusCode,
    ).toBe(200)
    const tirar = await req('DELETE', `/ministerios/${teatro}/lideres/${v['ada']}`, p['olga']!)
    expect(tirar.statusCode, tirar.body).toBe(200)
    const { rows } = await b.su.query<{ funcao: string }>(
      'select funcao from uj.ministerio_participantes where ministerio_id = $1 and vinculo_id = $2',
      [teatro, v['ada']],
    )
    expect(rows.map((x) => x.funcao)).toEqual(['membro'])
    expect(
      (await req('PUT', `/ministerios/${teatro}/lideres/${v['beto']}`, p['olga']!)).statusCode,
    ).toBe(409)
  })

  it('a preferência "Ministérios" desligada cala o aviso', async () => {
    await req('PUT', '/notificacoes/preferencias', p['beto']!, { tipos: { ministerios: false } })
    await req('POST', `/ministerios/${recepcao}/membros`, p['leo']!, { vinculoId: v['beto'] })
    expect(await notificacoesDe(p['beto']!)).toEqual([])
    expect(
      (await req('GET', '/notificacoes/preferencias', p['beto']!)).json().tipos,
    ).toContainEqual({ tipo: 'ministerios', ativo: false })
  })

  it('exportar meus dados traz as participações', async () => {
    const r = await req('GET', '/api/v1/eu/exportar', p['lia']!)
    expect(r.statusCode).toBe(200)
    expect(r.json().ministerios).toEqual([
      expect.objectContaining({
        comunidadeId: com,
        ministerio: 'Música',
        funcao: 'lider',
        arquivado: false,
      }),
    ])
  })

  it('sair da comunidade ou ser removido apaga as participações; desativar guarda (0037)', async () => {
    const participacoes = async (vinculo: string) =>
      (
        await b.su.query('select 1 from uj.ministerio_participantes where vinculo_id = $1', [
          vinculo,
        ])
      ).rowCount
    expect(await participacoes(v['caio']!)).toBe(1)
    expect((await req('POST', '/sair', p['caio']!)).statusCode).toBe(200)
    expect(await participacoes(v['caio']!)).toBe(0)
    expect(await participacoes(v['ana']!)).toBe(1)
    expect(
      (await req('PATCH', `/membros/${v['ana']}`, p['ada']!, { estado: 'desativado' })).statusCode,
    ).toBe(200)
    // Desativada: a participação fica guardada, mas some do ministério.
    expect(await participacoes(v['ana']!)).toBe(1)
    const membros = (await req('GET', `/ministerios/${musica}`, p['olga']!)).json().membros
    expect(membros.map((x: { vinculoId: string }) => x.vinculoId)).not.toContain(v['ana'])
    expect(
      (await req('PATCH', `/membros/${v['ana']}`, p['ada']!, { estado: 'removido' })).statusCode,
    ).toBe(200)
    expect(await participacoes(v['ana']!)).toBe(0)
    // E quem saiu não volta a ser acrescentado.
    expect(
      (await req('POST', `/ministerios/${musica}/membros`, p['olga']!, { vinculoId: v['caio'] }))
        .statusCode,
    ).toBe(404)
  })

  it('outra igreja não vê nem mexe nos ministérios desta (404)', async () => {
    expect(
      (await req('GET', `/ministerios/${musica}`, p['otto']!, undefined, outra)).statusCode,
    ).toBe(404)
    expect((await req('GET', '/ministerios', p['otto']!)).statusCode).toBe(404)
    expect(
      (
        await req(
          'POST',
          `/ministerios/${musica}/membros`,
          p['otto']!,
          { vinculoId: v['otto'] },
          outra,
        )
      ).statusCode,
    ).toBe(404)
  })
})
