import { randomUUID } from 'node:crypto'
import type { InjectOptions } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Pontas dos Ministérios (migração 0037, ADR 0010, D89 a D92). Elenco, todos na Igreja Central:
 *   Ada (admin), Olga (organizadora), Lia (membro, líder da Música), Léo (membro, líder da
 *   Recepção), Caio (membro da Música), Beto, Ana, Duda e Eva (membros). Otto é de outra igreja.
 * Cobre: avisos a quem cuida do encontro (recusa, substituição), desativar sem apagar, cópia de
 * encontro de ministério arquivado, arquivar levando os futuros para o Geral, sair sozinho,
 * WhatsApp para o líder, trazer fecha o acompanhamento, inscrição e check-in do líder, música e
 * modelos para o líder, avisos do caminho de volta, log de sincronização do líder, e os itens da
 * revisão de segurança (S1, S2, S4, S5, S6, S7).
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
/** Um encontro novo (rascunho) pela API, em dias diferentes de 2027, como `quem`. */
async function criado(quem: Pessoa, extra: object = {}) {
  dia++
  const r = await req('POST', '/eventos', quem, {
    titulo: `Encontro ${dia}`,
    categoria: 'Outra',
    inicio: `2027-${String(1 + Math.floor(dia / 28)).padStart(2, '0')}-${String(1 + (dia % 28)).padStart(2, '0')}T19:00:00-03:00`,
    duracaoMin: 60,
    ...extra,
  })
  expect(r.statusCode, r.body).toBe(200)
  return r.json() as { id: string; versao: number }
}

async function publicar(quem: Pessoa, eventoId: string) {
  const r = await req('POST', `/eventos/${eventoId}/status`, quem, { status: 'publicado' })
  expect(r.statusCode, r.body).toBe(200)
}

async function convocar(quem: Pessoa, eventoId: string, vinculos: string[]) {
  const r = await req('POST', `/eventos/${eventoId}/atribuicoes/lote`, quem, {
    funcao: 'Voz',
    vinculoIds: vinculos,
  })
  expect(r.statusCode, r.body).toBe(200)
  return Object.fromEntries(
    (r.json().criadas as { id: string; vinculoId: string }[]).map((a) => [a.vinculoId, a.id]),
  )
}

async function avisos(quem: Pessoa, tipo: string, recursoId?: string) {
  return (
    await b.su.query<{ titulo: string; corpo: string; recurso_tipo: string; recurso_id: string }>(
      `select titulo, corpo, recurso_tipo, recurso_id from uj.notificacoes
        where conta_id = $1 and tipo = $2 and ($3::uuid is null or recurso_id = $3)
        order by criado_em`,
      [quem.id, tipo, recursoId ?? null],
    )
  ).rows
}

async function participacoes(vinculo: string) {
  return (
    await b.su.query('select 1 from uj.ministerio_participantes where vinculo_id = $1', [vinculo])
  ).rowCount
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
    ['duda', 'Duda', 'membro'],
    ['eva', 'Eva', 'membro'],
  ] as const) {
    p[chave] = await pessoaComSessao(b, app, config, nome)
    v[chave] = await vincular(b, p[chave].id, com, papel)
  }
  p['otto'] = await pessoaComSessao(b, app, config, 'Otto')
  v['otto'] = await vincular(b, p['otto'].id, outra, 'admin')
  const m1 = await req('POST', '/ministerios', p['olga']!, {
    nome: 'Música',
    areas: ['musica_tocar', 'musica_cantar'],
  })
  musica = m1.json().id
  recepcao = (
    await req('POST', '/ministerios', p['olga']!, { nome: 'Recepção', areas: ['recepcao'] })
  ).json().id
  expect(
    (await req('PUT', `/ministerios/${musica}/lideres/${v['lia']}`, p['olga']!)).statusCode,
  ).toBe(200)
  expect(
    (await req('PUT', `/ministerios/${recepcao}/lideres/${v['leo']}`, p['ada']!)).statusCode,
  ).toBe(200)
  expect(
    (await req('POST', `/ministerios/${musica}/membros`, p['lia']!, { vinculoId: v['caio'] }))
      .statusCode,
  ).toBe(200)
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

describe('S1: ninguém se nomeia líder', () => {
  it('a organizadora não se nomeia (403), e o banco recusa o mesmo sem a API', async () => {
    // Um ministério só deste teste: os avisos daqui não atrapalham a deduplicação dos outros.
    const apoio = (await req('POST', '/ministerios', p['olga']!, { nome: 'Apoio' })).json()
      .id as string
    const r = await req('PUT', `/ministerios/${apoio}/lideres/${v['olga']}`, p['olga']!)
    expect(r.statusCode).toBe(403)
    await expect(
      comoApi(
        p['olga']!,
        `insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id, funcao)
         values ($1, $2, $3, 'lider')`,
        [com, apoio, v['olga']],
      ),
    ).rejects.toThrow(/ninguem se nomeia lider/)
    // Entrar como membro pode; promover a si mesma, não.
    await comoApi(
      p['olga']!,
      `insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id)
       values ($1, $2, $3)`,
      [com, apoio, v['olga']],
    )
    await expect(
      comoApi(
        p['olga']!,
        "update uj.ministerio_participantes set funcao = 'lider' where vinculo_id = $1",
        [v['olga']],
      ),
    ).rejects.toThrow(/ninguem se nomeia lider/)
    // Outra pessoa da organização nomeia (é o caminho certo).
    expect(
      (await req('PUT', `/ministerios/${apoio}/lideres/${v['olga']}`, p['ada']!)).statusCode,
    ).toBe(200)
    await req('DELETE', `/ministerios/${apoio}/lideres/${v['olga']}`, p['ada']!)
    await req('DELETE', `/ministerios/${apoio}/membros/${v['olga']}`, p['ada']!)
    expect(await participacoes(v['olga']!)).toBe(0)
  })
})

describe('A2: recusa e substituição avisam quem cuida do encontro', () => {
  it('encontro do ministério: a líder é avisada, a organização não', async () => {
    const ev = await criado(p['lia']!)
    const ids = await convocar(p['lia']!, ev.id, [v['caio']!, v['lia']!])
    await publicar(p['lia']!, ev.id)
    expect(
      (await req('POST', `/atribuicoes/${ids[v['caio']!]}/recusar`, p['caio']!)).statusCode,
    ).toBe(200)
    expect(await avisos(p['lia']!, 'escalas', ev.id)).toContainEqual(
      expect.objectContaining({ titulo: 'Convocação recusada' }),
    )
    expect(await avisos(p['olga']!, 'escalas', ev.id)).toEqual([])
    expect(await avisos(p['ada']!, 'escalas', ev.id)).toEqual([])
    // A própria líder recusa: ela não se avisa; sendo a única líder, sobe para a organização.
    expect(
      (await req('POST', `/atribuicoes/${ids[v['lia']!]}/recusar`, p['lia']!)).statusCode,
    ).toBe(200)
    expect(await avisos(p['olga']!, 'escalas', ev.id)).toEqual([
      expect.objectContaining({ titulo: 'Convocação recusada' }),
    ])
  })

  it('encontro Geral: a organização é avisada, a líder não', async () => {
    const ev = await criado(p['olga']!)
    const ids = await convocar(p['olga']!, ev.id, [v['caio']!])
    await publicar(p['olga']!, ev.id)
    await req('POST', `/atribuicoes/${ids[v['caio']!]}/recusar`, p['caio']!)
    expect(await avisos(p['olga']!, 'escalas', ev.id)).toHaveLength(1)
    expect(await avisos(p['ada']!, 'escalas', ev.id)).toHaveLength(1)
    expect(await avisos(p['lia']!, 'escalas', ev.id)).toEqual([])
  })

  it('substituição sem equipe: o líder do ministério do encontro é avisado, a organização não', async () => {
    const ev = await criado(p['leo']!)
    const ids = await convocar(p['leo']!, ev.id, [v['beto']!])
    await publicar(p['leo']!, ev.id)
    const r = await req('POST', `/atribuicoes/${ids[v['beto']!]}/substituicao`, p['beto']!, {})
    expect(r.statusCode, r.body).toBe(200)
    const id = r.json().substituicaoId as string
    expect(await avisos(p['leo']!, 'substituicoes', id)).toHaveLength(1)
    expect(await avisos(p['olga']!, 'substituicoes', id)).toEqual([])
  })
})

describe('A4: cópia de encontro de ministério arquivado nasce no Geral', () => {
  let coral: { id: string; versao: number }
  let doCoral: { id: string; versao: number }

  it('arquiva o Coral com um encontro dele; a líder do Coral não recebe mais o log (S6)', async () => {
    coral = (await req('POST', '/ministerios', p['olga']!, { nome: 'Coral' })).json()
    await req('PUT', `/ministerios/${coral.id}/lideres/${v['eva']}`, p['olga']!)
    doCoral = await criado(p['olga']!, { ministerioId: coral.id })
    const arquivar = await req('PATCH', `/ministerios/${coral.id}`, p['olga']!, {
      versao: coral.versao,
      arquivado: true,
    })
    expect(arquivar.statusCode, arquivar.body).toBe(200)
    // O rascunho do Coral muda: a líder (agora de ministério arquivado) não recebe a linha.
    await b.su.query("update uj.eventos set titulo = 'Ensaio do coral' where id = $1", [doCoral.id])
    const linhas = await comoApi(
      p['eva']!,
      "select 1 from uj.mudancas where tabela = 'eventos' and registro_id = $1 and conta_alvo is not null",
      [doCoral.id],
    )
    const antes = (
      await b.su.query(
        "select count(*)::int as n from uj.mudancas where tabela = 'eventos' and registro_id = $1 and conta_alvo = $2",
        [doCoral.id, p['eva']!.id],
      )
    ).rows[0].n as number
    // A linha de antes do arquivamento existe (criação); a da mudança depois, não.
    expect(antes).toBe(linhas.length)
    expect(antes).toBe(1)
  })

  it('duplicar e "Igual ao último": a organização copia, a cópia fica no Geral e a resposta avisa', async () => {
    const dup = await req('POST', `/eventos/${doCoral.id}/duplicar`, p['olga']!, {
      inicio: '2027-11-05T19:00:00-03:00',
    })
    expect(dup.statusCode, dup.body).toBe(200)
    expect(dup.json().ministerioArquivado).toEqual({ nome: 'Coral' })
    const copia = await req('POST', `/eventos/${doCoral.id}/copiar`, p['olga']!, {
      data: '2027-11-12',
      hora: '19:00',
    })
    expect(copia.statusCode, copia.body).toBe(200)
    expect(copia.json().ministerioArquivado).toEqual({ nome: 'Coral' })
    const { rows } = await b.su.query<{ ministerio_id: string | null }>(
      'select ministerio_id from uj.eventos where id = any ($1::uuid[])',
      [[dup.json().id, copia.json().id]],
    )
    expect(rows.map((r) => r.ministerio_id)).toEqual([null, null])
    // De ministério ativo, a cópia continua nele e sem o aviso.
    const daMusica = await criado(p['lia']!)
    const normal = await req('POST', `/eventos/${daMusica.id}/duplicar`, p['lia']!, {
      inicio: '2027-11-06T19:00:00-03:00',
    })
    expect(normal.statusCode).toBe(200)
    expect(normal.json().ministerioArquivado).toBeUndefined()
  })
})

describe('M2: arquivar com encontros futuros', () => {
  it('o detalhe conta os futuros; arquivar com `futurosParaOGeral` leva encontros e repetições', async () => {
    const jovens = (await req('POST', '/ministerios', p['olga']!, { nome: 'Jovens' })).json()
    const a = await criado(p['olga']!, { ministerioId: jovens.id })
    const bb = await criado(p['olga']!, { ministerioId: jovens.id })
    await publicar(p['olga']!, bb.id)
    // Um encontro que já passou fica com a etiqueta.
    const passado = (
      await b.su.query<{ id: string }>(
        `insert into uj.eventos (comunidade_id, titulo, categoria, inicio, duracao_min, fuso, status,
           ministerio_id, criado_por)
         values ($1, 'Antigo', 'Outra', now() - interval '30 days', 60, 'America/Sao_Paulo',
           'publicado', $2, $3)
         returning id`,
        [com, jovens.id, p['olga']!.id],
      )
    ).rows[0]!.id
    const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
    const serie = await req('POST', '/series', p['olga']!, {
      regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [3] },
      horaLocal: '19:30',
      inicioEm: amanha,
      titulo: 'Reunião dos jovens',
      categoria: 'Outra',
      ministerioId: jovens.id,
    })
    expect(serie.statusCode, serie.body).toBe(200)
    const futuros = (
      await b.su.query<{ n: number }>(
        `select count(*)::int as n from uj.eventos where ministerio_id = $1 and inicio > now()
           and status in ('rascunho', 'publicado', 'adiado')`,
        [jovens.id],
      )
    ).rows[0]!.n
    expect(futuros).toBeGreaterThan(2)
    const detalhe = (await req('GET', `/ministerios/${jovens.id}`, p['olga']!)).json()
    expect(detalhe.encontrosFuturos).toBe(futuros)
    // Só a opção, sem outra mudança, não é pedido válido.
    expect(
      (
        await req('PATCH', `/ministerios/${jovens.id}`, p['olga']!, {
          versao: jovens.versao,
          futurosParaOGeral: true,
        })
      ).statusCode,
    ).toBe(400)
    const r = await req('PATCH', `/ministerios/${jovens.id}`, p['olga']!, {
      versao: jovens.versao,
      arquivado: true,
      futurosParaOGeral: true,
    })
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toMatchObject({ encontrosParaOGeral: futuros, seriesParaOGeral: 1 })
    const depois = (
      await b.su.query<{ id: string; ministerio_id: string | null }>(
        'select id, ministerio_id from uj.eventos where id = any ($1::uuid[])',
        [[a.id, bb.id, passado]],
      )
    ).rows
    expect(Object.fromEntries(depois.map((x) => [x.id, x.ministerio_id]))).toEqual({
      [a.id]: null,
      [bb.id]: null,
      [passado]: jovens.id,
    })
    const s = await b.su.query<{ ministerio_id: string | null }>(
      'select ministerio_id from uj.series where id = $1',
      [serie.json().id],
    )
    expect(s.rows[0]!.ministerio_id).toBeNull()
  })
})

describe('M4 e M6: "Quem quer ajudar" para o líder', () => {
  it('a líder vê o WhatsApp só de quem marcou área do ministério dela; nada de e-mail', async () => {
    await b.su.query("update uj.contas set whatsapp = '+5511999990001' where id = $1", [
      p['ana']!.id,
    ])
    await b.su.query("update uj.contas set whatsapp = '+5511999990002' where id = $1", [
      p['beto']!.id,
    ])
    expect(
      (await req('PUT', '/interesses/meus', p['ana']!, { areas: ['musica_tocar'] })).statusCode,
    ).toBe(200)
    expect(
      (await req('PUT', '/interesses/meus', p['beto']!, { areas: ['cozinha'] })).statusCode,
    ).toBe(200)
    const lia = (await req('GET', '/interesses', p['lia']!)).json().pessoas as Record<
      string,
      unknown
    >[]
    expect(lia.map((x) => x['vinculoId'])).toEqual([v['ana']])
    expect(lia[0]!['whatsapp']).toBe('+5511999990001')
    expect(Object.keys(lia[0]!)).not.toContain('email')
    expect((await req('GET', '/interesses', p['leo']!)).json().pessoas).toEqual([])
    // A organização continua vendo todos, com o WhatsApp.
    const olga = (await req('GET', '/interesses', p['olga']!)).json().pessoas as {
      vinculoId: string
      whatsapp: string | null
    }[]
    expect(olga.find((x) => x.vinculoId === v['beto'])?.whatsapp).toBe('+5511999990002')
  })

  it('trazer fecha "Vou falar" como "Já conversamos" por quem trouxe; área de fora fica como está', async () => {
    await req('PUT', `/interesses/${v['ana']}/acompanhamento`, p['lia']!, { estado: 'vou_falar' })
    expect(
      (await req('POST', `/ministerios/${musica}/membros`, p['olga']!, { vinculoId: v['ana'] }))
        .statusCode,
    ).toBe(200)
    expect(
      (await req('POST', `/ministerios/${musica}/membros`, p['olga']!, { vinculoId: v['beto'] }))
        .statusCode,
    ).toBe(200)
    const { rows } = await b.su.query<{
      vinculo_id: string
      acompanhamento: string
      acompanhado_por: string | null
    }>(
      'select vinculo_id, acompanhamento, acompanhado_por from uj.interesses where comunidade_id = $1',
      [com],
    )
    const porPessoa = Object.fromEntries(rows.map((r) => [r.vinculo_id, r]))
    expect(porPessoa[v['ana']!]).toMatchObject({
      acompanhamento: 'conversamos',
      acompanhado_por: v['olga'],
    })
    expect(porPessoa[v['beto']!]).toMatchObject({ acompanhamento: 'novo', acompanhado_por: null })
  })
})

describe('M3: a pessoa sai do ministério sozinha', () => {
  it('o membro sai; quem não lidera não tira outra pessoa; quem sai não é avisado', async () => {
    expect(
      (await req('DELETE', `/ministerios/${musica}/membros/${v['ana']}`, p['beto']!)).statusCode,
    ).toBe(403)
    const r = await req('DELETE', `/ministerios/${musica}/membros/${v['ana']}`, p['ana']!)
    expect(r.statusCode, r.body).toBe(200)
    expect(
      (await avisos(p['ana']!, 'ministerios')).filter((n) => n.corpo.includes('não faz mais')),
    ).toEqual([])
    // No banco: apagar a própria participação passa; a de outra pessoa, não.
    expect(
      await comoApi(
        p['beto']!,
        'delete from uj.ministerio_participantes where vinculo_id = $1 returning id',
        [v['caio']],
      ),
    ).toEqual([])
    expect(
      await comoApi(
        p['beto']!,
        'delete from uj.ministerio_participantes where vinculo_id = $1 returning id',
        [v['beto']],
      ),
    ).toHaveLength(1)
  })

  it('o último líder sai: a organização é avisada (preferência "Ministérios")', async () => {
    const r = await req('DELETE', `/ministerios/${recepcao}/membros/${v['leo']}`, p['leo']!)
    expect(r.statusCode, r.body).toBe(200)
    for (const quem of ['olga', 'ada']) {
      expect(await avisos(p[quem]!, 'ministerios', recepcao)).toContainEqual(
        expect.objectContaining({ corpo: 'O ministério Recepção ficou sem líder.' }),
      )
    }
    expect((await req('GET', '', p['leo']!)).json().ministeriosQueLidero).toEqual([])
    // Volta para os próximos testes.
    expect(
      (await req('PUT', `/ministerios/${recepcao}/lideres/${v['leo']}`, p['ada']!)).statusCode,
    ).toBe(200)
  })
})

describe('B4 e M10: avisos do caminho de volta', () => {
  it('quem é tirado por outra pessoa e quem perde a liderança fica sabendo', async () => {
    expect(
      (await req('DELETE', `/ministerios/${musica}/membros/${v['caio']}`, p['lia']!)).statusCode,
    ).toBe(200)
    expect(await avisos(p['caio']!, 'ministerios')).toContainEqual(
      expect.objectContaining({
        corpo: 'Você não faz mais parte do ministério Música.',
        recurso_tipo: 'ministerio_saida',
      }),
    )
    await req('PUT', `/ministerios/${musica}/lideres/${v['duda']}`, p['olga']!)
    expect(
      (await req('DELETE', `/ministerios/${musica}/lideres/${v['duda']}`, p['olga']!)).statusCode,
    ).toBe(200)
    expect(await avisos(p['duda']!, 'ministerios')).toContainEqual(
      expect.objectContaining({ corpo: 'Você não é mais líder do ministério Música.' }),
    )
    // Na caixa, o de "não faz mais parte" não abre nada; o de liderança abre o ministério.
    const caixa = (await req('GET', '/api/v1/eu/notificacoes/caixa', p['caio']!)).json()
    const saida = caixa.notificacoes.find((n: { texto: string }) =>
      n.texto.includes('não faz mais'),
    )
    expect(saida.destino).toBeNull()
    await req('POST', `/ministerios/${musica}/membros`, p['lia']!, { vinculoId: v['caio'] })
  })

  it('encontro com convocados passa para outro ministério: os líderes de destino são avisados', async () => {
    const ev = await criado(p['olga']!)
    await convocar(p['olga']!, ev.id, [v['beto']!])
    await publicar(p['olga']!, ev.id)
    const atual = (await req('GET', `/eventos/${ev.id}`, p['olga']!)).json()
    const r = await req('PATCH', `/eventos/${ev.id}`, p['olga']!, {
      versao: atual.versao,
      ministerioId: recepcao,
    })
    expect(r.statusCode, r.body).toBe(200)
    expect(await avisos(p['leo']!, 'ministerios', ev.id)).toEqual([
      expect.objectContaining({
        corpo: 'Um encontro com pessoas convocadas passou para o ministério Recepção.',
        recurso_tipo: 'evento',
      }),
    ])
    expect(await avisos(p['lia']!, 'ministerios', ev.id)).toEqual([])
    const caixa = (await req('GET', '/api/v1/eu/notificacoes/caixa', p['leo']!)).json()
    const n = caixa.notificacoes.find((x: { texto: string }) => x.texto.includes('passou para'))
    expect(n.destino).toEqual({ tela: 'evento', eventoId: ev.id })
  })
})

describe('M8: inscrições, presença e check-in do encontro do ministério', () => {
  let doLia: { id: string; versao: number }
  let geral: { id: string }
  let daRecepcao: { id: string }

  beforeAll(async () => {
    doLia = await criado(p['lia']!)
    await publicar(p['lia']!, doLia.id)
    const atual = (await req('GET', `/eventos/${doLia.id}`, p['lia']!)).json()
    const cap = await req('PATCH', `/eventos/${doLia.id}`, p['lia']!, {
      versao: atual.versao,
      capacidade: 30,
      listaDeEspera: true,
    })
    expect(cap.statusCode, cap.body).toBe(200)
    expect((await req('POST', `/eventos/${doLia.id}/inscricoes/eu`, p['beto']!)).statusCode).toBe(
      200,
    )
    await b.su.query(
      `insert into uj.inscricoes (comunidade_id, evento_id, origem, nome, telefone, email, estado, consentimento_em)
       values ($1, $2, 'publica', 'Visitante', '+5511988887777', 'visitante@exemplo.test', 'confirmada', now())`,
      [com, doLia.id],
    )
    geral = await criado(p['olga']!)
    await publicar(p['olga']!, geral.id)
    daRecepcao = await criado(p['leo']!)
  })

  it('a líder vê a lista (contato da inscrição pública mascarado), faz check-in e vê presenças', async () => {
    const lista = await req('GET', `/eventos/${doLia.id}/inscricoes`, p['lia']!)
    expect(lista.statusCode, lista.body).toBe(200)
    const inscricoes = lista.json().inscricoes as {
      nome: string
      telefone: string | null
      email: string | null
      codigoCheckin: string
    }[]
    expect(inscricoes).toHaveLength(2)
    const visitante = inscricoes.find((i) => i.nome === 'Visitante')!
    expect(visitante.telefone).not.toBe('+5511988887777')
    expect(visitante.email).toBeNull()
    const daOrganizacao = (await req('GET', `/eventos/${doLia.id}/inscricoes`, p['olga']!)).json()
    expect(
      daOrganizacao.inscricoes.find((i: { nome: string }) => i.nome === 'Visitante').email,
    ).toBe('visitante@exemplo.test')
    expect((await req('GET', `/eventos/${doLia.id}/checkin`, p['lia']!)).statusCode).toBe(200)
    const presenca = await req('POST', `/eventos/${doLia.id}/presencas`, p['lia']!, {
      chaveIdempotencia: randomUUID(),
      origem: 'manual',
      codigo: visitante.codigoCheckin,
    })
    expect(presenca.statusCode, presenca.body).toBe(200)
    const presencas = await req('GET', `/eventos/${doLia.id}/presencas`, p['lia']!)
    expect(presencas.json().total).toBe(1)
    expect(
      (await req('DELETE', `/eventos/${doLia.id}/presencas/${presenca.json().id}`, p['lia']!))
        .statusCode,
    ).toBe(200)
    // Sem internet, pela fila: no encontro dela passa; no Geral, não.
    const op = (eventoId: string) => ({
      chave: randomUUID(),
      vinculoId: v['lia'],
      criadaEm: new Date().toISOString(),
      tipo: 'presenca.registrar',
      dados: { eventoId, nomeAvulso: 'Visitante da rua' },
    })
    const fila = await req('POST', '/sync/operacoes', p['lia']!, {
      operacoes: [op(doLia.id), op(geral.id)],
    })
    expect(fila.statusCode).toBe(200)
    expect(fila.json().resultados.map((x: { status: string }) => x.status)).toEqual([
      'aceita',
      'rejeitada',
    ])
  })

  it('outro ministério e Geral: 403; rascunho que não vê: 404; membro comum: 403', async () => {
    for (const rota of ['inscricoes', 'checkin', 'presencas']) {
      expect((await req('GET', `/eventos/${doLia.id}/${rota}`, p['leo']!)).statusCode).toBe(403)
      expect((await req('GET', `/eventos/${geral.id}/${rota}`, p['lia']!)).statusCode).toBe(403)
      expect((await req('GET', `/eventos/${daRecepcao.id}/${rota}`, p['lia']!)).statusCode).toBe(
        404,
      )
      expect((await req('GET', `/eventos/${doLia.id}/${rota}`, p['beto']!)).statusCode).toBe(403)
    }
    expect(
      (
        await req('POST', `/eventos/${geral.id}/presencas`, p['lia']!, {
          chaveIdempotencia: randomUUID(),
          origem: 'manual',
          nomeAvulso: 'Alguém',
        })
      ).statusCode,
    ).toBe(403)
  })

  it('no banco, sem a API: a líder lê e grava só no encontro do ministério dela', async () => {
    // 0038: a líder lê pela função sem contato; a tabela (com contato) não lhe dá a linha.
    expect(
      await comoApi(p['lia']!, 'select id from uj.inscricoes_do_encontro($1)', [doLia.id]),
    ).toHaveLength(2)
    expect(
      await comoApi(p['lia']!, 'select id from uj.inscricoes where evento_id = $1', [doLia.id]),
    ).toEqual([])
    expect(
      await comoApi(p['leo']!, 'select id from uj.inscricoes_do_encontro($1)', [doLia.id]),
    ).toEqual([])
    await expect(
      comoApi(
        p['lia']!,
        `insert into uj.presencas (comunidade_id, evento_id, nome_avulso, origem, registrada_por, chave_idempotencia)
         values ($1, $2, 'X', 'manual', $3, gen_random_uuid())`,
        [com, geral.id, v['lia']],
      ),
    ).rejects.toThrow(/row-level security/)
  })

  it('o pacote offline do encontro traz o ministério, `possoOrganizar` e o check-in para a líder (S7)', async () => {
    const lia = (await req('GET', `/eventos/${doLia.id}/pacote-offline`, p['lia']!)).json()
    expect(lia.evento).toMatchObject({ ministerioId: musica, possoOrganizar: true })
    expect(lia.checkin).not.toBeNull()
    const beto = (await req('GET', `/eventos/${doLia.id}/pacote-offline`, p['beto']!)).json()
    expect(beto.evento).toMatchObject({ ministerioId: musica, possoOrganizar: false })
    expect(beto.checkin).toBeNull()
    const noGeral = (await req('GET', `/eventos/${geral.id}/pacote-offline`, p['lia']!)).json()
    expect(noGeral.evento).toMatchObject({ ministerioId: null, possoOrganizar: false })
  })
})

describe('A1 e B9: música e modelos para o líder', () => {
  it('a líder cadastra música (rota da biblioteca e "Cadastrar direto"), mas não edita nem apaga', async () => {
    const r = await req('POST', '/conteudos/musicas', p['lia']!, { titulo: 'Canção nova' })
    expect(r.statusCode, r.body).toBe(200)
    const musicaId = r.json().id as string
    expect(
      (await req('PATCH', `/conteudos/musicas/${musicaId}`, p['lia']!, { versao: 1, titulo: 'X' }))
        .statusCode,
    ).toBe(403)
    expect((await req('DELETE', `/conteudos/musicas/${musicaId}`, p['lia']!)).statusCode).toBe(403)
    expect(
      (await req('POST', '/conteudos/palestrantes', p['lia']!, { nome: 'Pastor' })).statusCode,
    ).toBe(403)
    expect((await req('POST', '/conteudos/musicas', p['beto']!, { titulo: 'X' })).statusCode).toBe(
      403,
    )
    const ev = await criado(p['lia']!)
    const direto = await req('POST', `/eventos/${ev.id}/repertorio/nova-musica`, p['lia']!, {
      titulo: 'Outra canção',
    })
    expect(direto.statusCode, direto.body).toBe(200)
    const geral = await criado(p['olga']!)
    await publicar(p['olga']!, geral.id)
    expect(
      (await req('POST', `/eventos/${geral.id}/repertorio/nova-musica`, p['lia']!, { titulo: 'Y' }))
        .statusCode,
    ).toBe(403)
    // No banco: insere em nome próprio; não altera.
    expect(
      await comoApi(
        p['lia']!,
        "update uj.musicas set titulo = 'Tomada' where id = $1 returning id",
        [musicaId],
      ),
    ).toEqual([])
    await expect(
      comoApi(p['beto']!, "insert into uj.musicas (comunidade_id, titulo) values ($1, 'Beto')", [
        com,
      ]),
    ).rejects.toThrow(/row-level security/)
  })

  it('a líder lê os modelos e cria o encontro com um deles; gerenciar continua da organização', async () => {
    const m = await req('POST', '/modelos', p['olga']!, {
      nome: 'Ensaio padrão',
      categoria: 'Ensaio',
      etapas: [{ titulo: 'Aquecimento', duracaoMin: 15 }],
    })
    expect(m.statusCode, m.body).toBe(200)
    const modeloId = m.json().id as string
    const lista = await req('GET', '/modelos', p['lia']!)
    expect(lista.statusCode).toBe(200)
    expect(lista.json().daComunidade.map((x: { id: string }) => x.id)).toContain(modeloId)
    expect((await req('GET', '/modelos', p['beto']!)).statusCode).toBe(403)
    expect(
      (await req('POST', '/modelos', p['lia']!, { nome: 'Meu', categoria: 'Outra', etapas: [] }))
        .statusCode,
    ).toBe(403)
    expect((await req('DELETE', `/modelos/${modeloId}`, p['lia']!)).statusCode).toBe(403)
    const ev = await criado(p['lia']!, { modelo: modeloId })
    const etapas = (await req('GET', `/eventos/${ev.id}`, p['lia']!)).json().etapas
    expect(etapas.map((e: { titulo: string }) => e.titulo)).toEqual(['Aquecimento'])
    // O log de sincronização leva o modelo à líder (e não ao membro comum).
    const linhas = (quem: Pessoa) =>
      comoApi(quem, "select 1 from uj.mudancas where tabela = 'modelos' and registro_id = $1", [
        modeloId,
      ])
    expect((await linhas(p['lia']!)).length).toBeGreaterThan(0)
    expect(await linhas(p['beto']!)).toEqual([])
  })
})

describe('12: o líder sem internet recebe pelo log o que é do encontro dele', () => {
  it('notas internas, repertório do rascunho, inscrições, presenças e repetição chegam à líder', async () => {
    const ev = await criado(p['lia']!)
    const nota = await req('POST', `/eventos/${ev.id}/notas`, p['lia']!, { texto: 'Chegar cedo' })
    expect(nota.statusCode).toBe(200)
    const musicaId = (
      await req('POST', '/conteudos/musicas', p['olga']!, { titulo: 'Hino' })
    ).json().id
    const item = await req('POST', `/eventos/${ev.id}/repertorio`, p['olga']!, { musicaId })
    expect(item.statusCode, item.body).toBe(200)
    const amanha = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
    const serie = await req('POST', '/series', p['lia']!, {
      regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [4] },
      horaLocal: '20:00',
      inicioEm: amanha,
      titulo: 'Ensaio da quinta',
      categoria: 'Ensaio',
    })
    expect(serie.statusCode, serie.body).toBe(200)
    const chega = async (quem: Pessoa, tabela: string, id: string) =>
      (
        await comoApi(quem, 'select 1 from uj.mudancas where tabela = $1 and registro_id = $2', [
          tabela,
          id,
        ])
      ).length > 0
    for (const [tabela, id] of [
      ['notas_internas', nota.json().id],
      ['repertorio_itens', item.json().id],
      ['series', serie.json().id],
    ] as const) {
      expect(await chega(p['lia']!, tabela, id), `${tabela} para a líder`).toBe(true)
      expect(await chega(p['beto']!, tabela, id), `${tabela} para o membro`).toBe(false)
      expect(await chega(p['leo']!, tabela, id), `${tabela} para o líder de outro`).toBe(false)
      expect(await chega(p['olga']!, tabela, id), `${tabela} para a organização`).toBe(true)
    }
    // Inscrições e presenças (do encontro publicado dela, no bloco M8).
    const insc = (
      await b.su.query<{ id: string }>(
        `select i.id from uj.inscricoes i join uj.eventos e on e.id = i.evento_id
          where e.ministerio_id = $1 limit 1`,
        [musica],
      )
    ).rows[0]!.id
    expect(await chega(p['lia']!, 'inscricoes', insc)).toBe(true)
    expect(await chega(p['leo']!, 'inscricoes', insc)).toBe(false)
  })
})

describe('A3: desativar guarda a participação; reativar devolve; remover apaga', () => {
  it('desativada, a líder some do ministério e não lidera; reativada, volta tudo', async () => {
    const teatro = (await req('POST', '/ministerios', p['olga']!, { nome: 'Teatro' })).json()
    await req('PUT', `/ministerios/${teatro.id}/lideres/${v['duda']}`, p['olga']!)
    await req('POST', `/ministerios/${teatro.id}/membros`, p['duda']!, { vinculoId: v['eva'] })
    expect(
      (await req('PATCH', `/membros/${v['duda']}`, p['ada']!, { estado: 'desativado' })).statusCode,
    ).toBe(200)
    // Duda continua membro da Música (do teste de avisos) e lidera o Teatro: as duas ficam.
    expect(await participacoes(v['duda']!)).toBe(2)
    const detalhe = (await req('GET', `/ministerios/${teatro.id}`, p['olga']!)).json()
    expect(detalhe.lideres).toEqual([])
    const lista = (await req('GET', '/ministerios', p['olga']!)).json().ministerios
    expect(lista.find((m: { id: string }) => m.id === teatro.id)).toMatchObject({
      pessoas: 1,
      lideres: [],
    })
    // 0038: a administração vê as participações guardadas, marcadas (não valem até reativar).
    const membros = (await req('GET', '/membros', p['ada']!)).json().membros
    const guardadas = membros.find(
      (m: { vinculoId: string }) => m.vinculoId === v['duda'],
    ).ministerios
    expect(guardadas).toHaveLength(2)
    expect(guardadas.every((x: { guardada?: boolean }) => x.guardada === true)).toBe(true)
    // A liderança não vale no banco enquanto desativada (o vínculo nem dá contexto).
    expect(
      (await b.su.query(`select 1 from uj.lideres_ativos(array[$1]::uuid[])`, [teatro.id]))
        .rowCount,
    ).toBe(0)
    expect(
      (await req('PATCH', `/membros/${v['duda']}`, p['ada']!, { estado: 'ativo' })).statusCode,
    ).toBe(200)
    expect((await req('GET', '', p['duda']!)).json().ministeriosQueLidero).toEqual([teatro.id])
    expect(
      (await req('GET', `/ministerios/${teatro.id}`, p['olga']!))
        .json()
        .lideres.map((x: { vinculoId: string }) => x.vinculoId),
    ).toEqual([v['duda']])
    await criado(p['duda']!)
    // Remover apaga.
    expect(
      (await req('PATCH', `/membros/${v['duda']}`, p['ada']!, { estado: 'removido' })).statusCode,
    ).toBe(200)
    expect(await participacoes(v['duda']!)).toBe(0)
  })
})

describe('S2: o Início do líder', () => {
  it('o rascunho do ministério chega como cartão só a quem o organiza, com `possoOrganizar`', async () => {
    const pequena = await criarComunidade(b, 'Igreja Pequena')
    const vin: Record<string, string> = {}
    for (const [chave, papel] of [
      ['olga', 'organizador'],
      ['lia', 'membro'],
      ['beto', 'membro'],
    ] as const) {
      vin[chave] = await vincular(b, p[chave]!.id, pequena, papel)
    }
    const louvor = (
      await req('POST', '/ministerios', p['olga']!, { nome: 'Louvor' }, pequena)
    ).json()
    await req(
      'PUT',
      `/ministerios/${louvor.id}/lideres/${vin['lia']}`,
      p['olga']!,
      undefined,
      pequena,
    )
    const rascunho = await req(
      'POST',
      '/eventos',
      p['lia']!,
      {
        titulo: 'Ensaio',
        categoria: 'Ensaio',
        inicio: '2027-01-10T19:00:00-03:00',
        duracaoMin: 60,
      },
      pequena,
    )
    expect(rascunho.statusCode, rascunho.body).toBe(200)
    const momento = async (quem: Pessoa) =>
      (await req('GET', '/inicio', quem, undefined, pequena)).json().momento
    const daLia = await momento(p['lia']!)
    expect(daLia.evento).toMatchObject({ id: rascunho.json().id, possoOrganizar: true })
    expect(daLia.lider).not.toBeNull()
    expect((await momento(p['olga']!)).evento).toMatchObject({ possoOrganizar: true })
    const doBeto = await momento(p['beto']!)
    expect(doBeto.evento).toBeNull()
  })
})

describe('S4 e S5: o líder fora do ministério dele', () => {
  /** Rotas do encontro que qualquer membro usa (leitura, a própria inscrição). */
  const LIVRES = new Set([
    'GET /api/v1/c/:comunidadeId/eventos/:eventoId',
    'GET /api/v1/c/:comunidadeId/eventos/:eventoId/ao-vivo',
    'GET /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio',
    'GET /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/pacote',
    'GET /api/v1/c/:comunidadeId/eventos/:eventoId/pacote-offline',
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/inscricoes/eu',
  ])
  const ZERO = '00000000-0000-4000-8000-000000000000'
  /**
   * Inventário das rotas do encontro (como a suíte de isolamento): rota nova sem caso aqui quebra
   * o teste. Corpo válido, para a validação não responder antes da permissão.
   */
  const CASOS: Record<string, Record<string, unknown> | undefined> = {
    'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId': { versao: 1, titulo: 'Tomado' },
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId': undefined,
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/status': { status: 'publicado' },
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/duplicar': {
      inicio: '2027-12-01T10:00:00-03:00',
    },
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/etapas': { titulo: 'Etapa', duracaoMin: 5 },
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/etapas/modelo': { modelo: 'sabado_padrao' },
    'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId/etapas/:etapaId': { titulo: 'Tomada' },
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/etapas': undefined,
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/etapas/:etapaId': undefined,
    'PUT /api/v1/c/:comunidadeId/eventos/:eventoId/etapas/ordem': { ids: [ZERO] },
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/atribuicoes': { vinculoId: ZERO },
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/atribuicoes/:atribuicaoId': undefined,
    // D101: convocar quem ainda não tem o app é convocar (só nos encontros do ministério dele).
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/convites-de-convocacao': { funcao: 'Voz' },
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/convites-de-convocacao/:conviteId': undefined,
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/tarefas': { titulo: 'Tarefa' },
    'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId/tarefas/:tarefaId': { titulo: 'Tomada' },
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/tarefas/:tarefaId': undefined,
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/materiais': { nome: 'Material' },
    'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId/materiais/:materialId': { nome: 'Tomado' },
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/materiais/:materialId': undefined,
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/checklist': {
      tipo: 'preparacao',
      texto: 'Item',
    },
    'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId/checklist/:itemId': { texto: 'Tomado' },
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/checklist/:itemId': undefined,
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/notas': { texto: 'Nota' },
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/notas/:notaId': undefined,
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/anexos': {
      titulo: 'Link',
      url: 'https://exemplo.test/x',
    },
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/anexos/:anexoId': undefined,
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/ao-vivo': { comando: 'assumir', versao: 0 },
    'GET /api/v1/c/:comunidadeId/eventos/:eventoId/inscricoes': undefined,
    'GET /api/v1/c/:comunidadeId/eventos/:eventoId/checkin': undefined,
    'GET /api/v1/c/:comunidadeId/eventos/:eventoId/presencas': undefined,
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/presencas': {
      chaveIdempotencia: '00000000-0000-4000-8000-000000000001',
      origem: 'manual',
      nomeAvulso: 'Invasor',
    },
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/presencas/:presencaId': undefined,
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio': { musicaId: ZERO },
    'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/:repertorioItemId': {
      tomDoDia: 'A',
    },
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/nova-musica': { titulo: 'Tomada' },
    'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/:repertorioItemId': undefined,
    'PUT /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/ordem': { ids: [ZERO] },
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/avisar': undefined,
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/copiar': { incluirMusicas: false },
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/atribuicoes/lote': {
      funcao: 'Bateria',
      vinculoIds: [ZERO],
    },
    'GET /api/v1/c/:comunidadeId/eventos/:eventoId/sugestoes-de-convocacao': undefined,
    'POST /api/v1/c/:comunidadeId/eventos/:eventoId/lembrar-pendentes': undefined,
  }

  /** Um encontro publicado com um registro de cada tipo, montado pela organização. */
  async function encontroCompleto(ministerioId: string | null) {
    const ev = await criado(p['olga']!, { ministerioId })
    const base = `/eventos/${ev.id}`
    const id = async (rota: string, corpo: object) => {
      const r = await req('POST', `${base}/${rota}`, p['olga']!, corpo)
      expect(r.statusCode, `${rota}: ${r.body}`).toBe(200)
      return r.json().id as string
    }
    const musicaId = (
      await req('POST', '/conteudos/musicas', p['olga']!, { titulo: 'Salmo' })
    ).json().id
    const ids: Record<string, string> = {
      eventoId: ev.id,
      etapaId: await id('etapas', { titulo: 'Abertura', duracaoMin: 10 }),
      atribuicaoId: await id('atribuicoes', { vinculoId: v['caio'], funcao: 'Voz' }),
      tarefaId: await id('tarefas', { titulo: 'Arrumar', responsavelVinculoId: v['caio'] }),
      materialId: await id('materiais', { nome: 'Cabos' }),
      itemId: await id('checklist', { tipo: 'preparacao', texto: 'Ligar' }),
      notaId: await id('notas', { texto: 'Lembrete' }),
      anexoId: await id('anexos', { titulo: 'Link', url: 'https://exemplo.test/a' }),
      repertorioItemId: await id('repertorio', { musicaId }),
      presencaId: await id('presencas', {
        chaveIdempotencia: randomUUID(),
        origem: 'manual',
        nomeAvulso: 'Visitante',
      }),
    }
    await publicar(p['olga']!, ev.id)
    // O link de convocação só nasce em encontro publicado.
    ids['conviteId'] = await id('convites-de-convocacao', { funcao: 'Voz' })
    return ids
  }

  async function retrato(eventoIds: string[]) {
    const { rows } = await b.su.query(
      `select (select json_agg(row(titulo, status, versao, ministerio_id) order by id) from uj.eventos where id = any ($1)) as e,
              (select json_agg(row(titulo, ordem, versao) order by id) from uj.etapas where evento_id = any ($1)) as et,
              (select json_agg(row(vinculo_id, estado) order by id) from uj.atribuicoes where evento_id = any ($1)) as a,
              (select json_agg(row(titulo, versao) order by id) from uj.tarefas where evento_id = any ($1)) as t,
              (select json_agg(row(nome, versao) order by id) from uj.materiais where evento_id = any ($1)) as m,
              (select json_agg(row(texto, versao) order by id) from uj.checklist_itens where evento_id = any ($1)) as c,
              (select count(*) from uj.notas_internas where evento_id = any ($1)) as n,
              (select count(*) from uj.anexos where evento_id = any ($1)) as an,
              (select json_agg(row(ordem, tom_do_dia, versao) order by id) from uj.repertorio_itens where evento_id = any ($1)) as r,
              (select count(*) from uj.presencas where evento_id = any ($1)) as p,
              (select count(*) from uj.andamentos where evento_id = any ($1)) as av,
              (select json_agg(row(revogado_em) order by id) from uj.convites where evento_id = any ($1)) as cv,
              (select count(*) from uj.eventos where comunidade_id = $2) as total`,
      [eventoIds, com],
    )
    return rows[0]
  }

  const rotasDoEncontro = () =>
    app.rotas().filter((r) => r.url.startsWith('/api/v1/c/:comunidadeId/eventos/:eventoId'))

  it('inventário: toda rota do encontro tem caso (ou é de leitura de todo membro)', () => {
    const semCaso = rotasDoEncontro()
      .map((r) => `${r.metodo} ${r.url}`)
      .filter((chave) => !(chave in CASOS) && !LIVRES.has(chave))
    expect(semCaso).toEqual([])
  })

  it('a líder da Música leva 403 em tudo que é do encontro da Recepção e do Geral, e nada muda', async () => {
    const alvos = [await encontroCompleto(recepcao), await encontroCompleto(null)]
    const antes = await retrato(alvos.map((a) => a.eventoId!))
    for (const ids of alvos) {
      for (const r of rotasDoEncontro()) {
        const chave = `${r.metodo} ${r.url}`
        if (LIVRES.has(chave)) continue
        const opcoes: InjectOptions = {
          method: r.metodo as 'GET',
          url: r.url
            .replace(':comunidadeId', com)
            .replace(/:(\w+)/g, (_, nome: string) => ids[nome] ?? `faltou-${nome}`),
          headers: p['lia']!.auth,
        }
        const corpo = CASOS[chave]
        if (corpo) opcoes.payload = corpo
        const resposta = await app.inject(opcoes)
        expect(resposta.statusCode, `${chave}: ${resposta.body}`).toBe(403)
      }
      for (const corpo of [
        { status: 'cancelado', motivo: 'Chuva forte' },
        { status: 'adiado', motivo: 'Chuva forte' },
      ]) {
        const r = await req('POST', `/eventos/${ids['eventoId']}/status`, p['lia']!, corpo)
        expect(r.statusCode, r.body).toBe(403)
      }
    }
    // Em lote no Geral ou em outro ministério: 403.
    for (const ministerioId of [null, recepcao]) {
      const r = await req('POST', '/eventos/em-lote', p['lia']!, {
        categoria: 'Outra',
        ministerioId,
        dias: [{ data: '2027-12-20', hora: '19:00' }],
      })
      expect(r.statusCode, r.body).toBe(403)
    }
    expect(await retrato(alvos.map((a) => a.eventoId!))).toEqual(antes)
  })

  it('S5: ministério de outra igreja no corpo dá 404 (não 403) ao criar, em lote, editar e na série', async () => {
    const deLa = (await req('POST', '/ministerios', p['otto']!, { nome: 'Coral' }, outra)).json().id
    const doLia = await criado(p['lia']!)
    const tentativas: [Metodo, string, object][] = [
      [
        'POST',
        '/eventos',
        {
          titulo: 'Invasão',
          categoria: 'Outra',
          inicio: '2027-12-21T19:00:00-03:00',
          ministerioId: deLa,
        },
      ],
      [
        'POST',
        '/eventos/em-lote',
        { categoria: 'Outra', ministerioId: deLa, dias: [{ data: '2027-12-22', hora: '19:00' }] },
      ],
      ['PATCH', `/eventos/${doLia.id}`, { versao: doLia.versao, ministerioId: deLa }],
      [
        'POST',
        '/series',
        {
          regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [5] },
          horaLocal: '19:00',
          inicioEm: '2027-12-01',
          titulo: 'Invasão',
          categoria: 'Outra',
          ministerioId: deLa,
        },
      ],
    ]
    for (const [metodo, rota, corpo] of tentativas) {
      const r = await req(metodo, rota, p['lia']!, corpo)
      expect(r.statusCode, `${metodo} ${rota}: ${r.body}`).toBe(404)
    }
  })

  it('positivos da líder no encontro dela: ao vivo, pacote, fila do ao vivo e concluir tarefa de outra pessoa', async () => {
    const ev = await criado(p['lia']!)
    const tarefa = await req('POST', `/eventos/${ev.id}/tarefas`, p['lia']!, {
      titulo: 'Afinar',
      responsavelVinculoId: v['caio'],
    })
    expect(tarefa.statusCode).toBe(200)
    await req('POST', `/eventos/${ev.id}/etapas`, p['lia']!, { titulo: 'Louvor', duracaoMin: 20 })
    await publicar(p['lia']!, ev.id)

    expect((await req('GET', `/eventos/${ev.id}/repertorio/pacote`, p['lia']!)).statusCode).toBe(
      200,
    )
    const envio = (tipo: string, dados: object) => ({
      chave: randomUUID(),
      vinculoId: v['lia'],
      criadaEm: new Date().toISOString(),
      tipo,
      dados,
    })
    const fila = await req('POST', '/sync/operacoes', p['lia']!, {
      operacoes: [
        envio('ao_vivo.proposta', {
          eventoId: ev.id,
          versaoBase: 0,
          comandos: [{ comando: 'iniciar', ocorridoEm: new Date().toISOString() }],
        }),
        envio('tarefa.concluir', { tarefaId: tarefa.json().id, concluida: true }),
      ],
    })
    expect(fila.statusCode).toBe(200)
    expect(fila.json().resultados.map((x: { status: string }) => x.status)).toEqual([
      'aceita',
      'aceita',
    ])
    const aoVivo = await req('POST', `/eventos/${ev.id}/ao-vivo`, p['lia']!, {
      comando: 'pausar',
      versao: 1,
    })
    expect(aoVivo.statusCode, aoVivo.body).toBe(200)
  })

  it('tirada a liderança, o ex-líder leva 403 no encontro que era dele', async () => {
    await req('PUT', `/ministerios/${recepcao}/lideres/${v['beto']}`, p['olga']!)
    const ev = await criado(p['beto']!, { ministerioId: recepcao })
    await req('DELETE', `/ministerios/${recepcao}/lideres/${v['beto']}`, p['olga']!)
    expect(
      (await req('PATCH', `/eventos/${ev.id}`, p['beto']!, { versao: ev.versao, titulo: 'Meu' }))
        .statusCode,
    ).toBe(403)
  })

  it('comunidade suspensa: o líder consulta, mas não altera (409)', async () => {
    const ev = await criado(p['lia']!)
    await b.dono.query("update uj.comunidades set estado = 'suspensa' where id = $1", [com])
    try {
      const r = await req('PATCH', `/eventos/${ev.id}`, p['lia']!, {
        versao: ev.versao,
        titulo: 'Suspenso',
      })
      expect(r.statusCode).toBe(409)
      expect(r.json().erro).toBe('comunidade_suspensa')
      expect((await req('GET', `/eventos/${ev.id}`, p['lia']!)).statusCode).toBe(200)
    } finally {
      await b.dono.query("update uj.comunidades set estado = 'ativa' where id = $1", [com])
    }
  })
})
