import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { emTransacao } from '../../src/banco/contexto.ts'
import { ErroHttp, traduzirErroDoBanco } from '../../src/http.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * Revisão independente dos Ministérios (migração 0038). Elenco, todos na Igreja Central:
 *   Ada (admin), Olga (organizadora), Lia (membro, líder da Música), Léo (membro, líder da
 *   Recepção), Caio (membro da Música), Beto, Ana, Duda, Eva, Gil e Hugo (membros). Otto é
 *   admin de outra igreja.
 * Um bloco por item da revisão: PDF da música do líder, repetição que o líder não vê, troca de
 * ministério da repetição (datas editadas e um aviso só), liderança guardada de desativado, UUID
 * em maiúsculas, 404 antes de 403, excluir repetição com data escondida, a marca da divisão,
 * inscrições sem contato para o líder, "Quero participar" de novo e "ficou sem líder".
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

/** Próximo sábado (data local) a partir de hoje, com folga de `semanas` semanas. */
function sabadoFuturo(semanas = 1): string {
  const hoje = new Date()
  const d = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), hoje.getUTCDate()))
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7) + 7 * semanas)
  return d.toISOString().slice(0, 10)
}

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
}

/** Uma repetição semanal (sábados), como `quem`, com as datas que a janela já criou. */
async function serieNova(quem: Pessoa, extra: object = {}) {
  const r = await req('POST', '/series', quem, {
    regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [6] },
    horaLocal: '16:00',
    inicioEm: sabadoFuturo(),
    titulo: 'Ensaio de sábado',
    categoria: 'Outra',
    ...extra,
  })
  expect(r.statusCode, r.body).toBe(200)
  const id = r.json().id as string
  const datas = (
    await b.su.query<{ id: string }>(
      'select id from uj.eventos where serie_id = $1 order by inicio',
      [id],
    )
  ).rows.map((x) => x.id)
  expect(datas.length).toBeGreaterThan(3)
  return { id, datas }
}

async function versaoDoEvento(eventoId: string) {
  return (
    await b.su.query<{ versao: number }>('select versao from uj.eventos where id = $1', [eventoId])
  ).rows[0]!.versao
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

async function ministerioNovo(nome: string, lider?: string, areas: string[] = []) {
  const r = await req('POST', '/ministerios', p['olga']!, { nome, areas })
  expect(r.statusCode, r.body).toBe(200)
  const id = r.json().id as string
  if (lider) {
    expect((await req('PUT', `/ministerios/${id}/lideres/${lider}`, p['olga']!)).statusCode).toBe(
      200,
    )
  }
  return id
}

const SEM_LIDER = (nome: string) => `O ministério ${nome} ficou sem líder.`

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
    ['gil', 'Gil', 'membro'],
    ['hugo', 'Hugo', 'membro'],
  ] as const) {
    p[chave] = await pessoaComSessao(b, app, config, nome)
    v[chave] = await vincular(b, p[chave].id, com, papel)
  }
  p['otto'] = await pessoaComSessao(b, app, config, 'Otto')
  v['otto'] = await vincular(b, p['otto'].id, outra, 'admin')
  musica = await ministerioNovo('Música', v['lia'], ['musica_tocar', 'musica_cantar'])
  recepcao = await ministerioNovo('Recepção', v['leo'], ['recepcao'])
  expect(
    (await req('POST', `/ministerios/${musica}/membros`, p['lia']!, { vinculoId: v['caio'] }))
      .statusCode,
  ).toBe(200)
})

// A cota diária de avisos por pessoa (30) não pode calar um aviso que o teste confere.
beforeEach(async () => {
  await b.su.query('delete from uj.cotas_diarias')
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

// ================================================================ item 1

describe('1: PDF da música que o líder cadastrou', () => {
  const PDF = Buffer.from(
    '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n',
    'latin1',
  )
  const enviar = (quem: Pessoa, musicaId: string, c = com) =>
    app.inject({
      method: 'PUT',
      url: `/api/v1/c/${c}/conteudos/musicas/${musicaId}/pdf?direitosConfirmados=true&nome=cifra.pdf`,
      headers: { ...quem.auth, 'content-type': 'application/pdf' },
      payload: PDF,
    })
  const tirar = (quem: Pessoa, musicaId: string) =>
    req('DELETE', `/conteudos/musicas/${musicaId}/pdf`, quem)
  const detalhe = async (quem: Pessoa, musicaId: string) =>
    (await req('GET', `/conteudos/musicas/${musicaId}`, quem)).json() as {
      possoAnexarPdf: boolean
      criado_por?: unknown
    }

  let daLia: string
  let daOlga: string

  beforeAll(async () => {
    const r1 = await req('POST', '/conteudos/musicas', p['lia']!, { titulo: 'Canção da Lia' })
    expect(r1.statusCode, r1.body).toBe(200)
    daLia = r1.json().id
    daOlga = (await req('POST', '/conteudos/musicas', p['olga']!, { titulo: 'Hino' })).json().id
  })

  it('o detalhe da música diz quem pode anexar (`possoAnexarPdf`), sem expor quem cadastrou', async () => {
    expect(await detalhe(p['lia']!, daLia)).toMatchObject({ possoAnexarPdf: true })
    expect(await detalhe(p['lia']!, daOlga)).toMatchObject({ possoAnexarPdf: false })
    expect(await detalhe(p['olga']!, daLia)).toMatchObject({ possoAnexarPdf: true })
    expect(await detalhe(p['beto']!, daLia)).toMatchObject({ possoAnexarPdf: false })
    expect((await detalhe(p['lia']!, daLia)).criado_por).toBeUndefined()
  })

  it('a líder anexa, troca e tira o PDF da música dela; da música de outra pessoa, 403', async () => {
    const r = await enviar(p['lia']!, daLia)
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json().temPdf).toBe(true)
    expect((await enviar(p['lia']!, daLia)).statusCode).toBe(200)
    expect((await tirar(p['lia']!, daLia)).statusCode).toBe(200)
    expect((await enviar(p['lia']!, daOlga)).statusCode).toBe(403)
    expect((await tirar(p['lia']!, daOlga)).statusCode).toBe(403)
    // Membro comum: 403 antes de o corpo ser lido. A organização, em qualquer música.
    expect((await enviar(p['beto']!, daLia)).statusCode).toBe(403)
    expect((await enviar(p['olga']!, daLia)).statusCode).toBe(200)
    // Música inexistente (ou de outra igreja): 404, antes do 403.
    expect((await enviar(p['lia']!, randomUUID())).statusCode).toBe(404)
  })

  it('no banco, sem a API: a líder só grava o PDF da música que ela cadastrou', async () => {
    await expect(
      comoApi(
        p['lia']!,
        `insert into uj.musica_pdfs (comunidade_id, musica_id, nome, conteudo, tamanho, hash,
           direito_confirmado_em)
         values ($1, $2, 'x.pdf', $3, octet_length($3::bytea), sha256($3::bytea), now())`,
        [com, daOlga, PDF],
      ),
    ).rejects.toThrow(/row-level security/)
    // Quem não lidera nada, nem na música que ele mesmo cadastrou (a organização a cadastrou
    // em nome dele aqui, como dona, para o teste).
    await b.su.query('update uj.musicas set criado_por = $1 where id = $2', [p['beto']!.id, daOlga])
    await expect(
      comoApi(
        p['beto']!,
        `insert into uj.musica_pdfs (comunidade_id, musica_id, nome, conteudo, tamanho, hash,
           direito_confirmado_em)
         values ($1, $2, 'x.pdf', $3, octet_length($3::bytea), sha256($3::bytea), now())`,
        [com, daOlga, PDF],
      ),
    ).rejects.toThrow(/row-level security/)
  })
})

// ================================================================ item 2

describe('2: `possoGerenciarSerie` no detalhe do encontro', () => {
  it('data de repetição Geral passada para o ministério da líder: ela organiza a data, não a repetição', async () => {
    const geral = await serieNova(p['olga']!, { titulo: 'Culto de sábado' })
    const data = geral.datas[0]!
    const r = await req('PATCH', `/eventos/${data}`, p['olga']!, {
      versao: await versaoDoEvento(data),
      ministerioId: musica,
    })
    expect(r.statusCode, r.body).toBe(200)
    const daLia = (await req('GET', `/eventos/${data}`, p['lia']!)).json()
    expect(daLia).toMatchObject({
      serieId: geral.id,
      possoOrganizar: true,
      possoGerenciarSerie: false,
    })
    const daOlga = (await req('GET', `/eventos/${data}`, p['olga']!)).json()
    expect(daOlga).toMatchObject({ possoOrganizar: true, possoGerenciarSerie: true })
    // A série escondida dela continua 404 (o app não oferece o caminho).
    expect((await req('GET', `/series/${geral.id}`, p['lia']!)).statusCode).toBe(404)
  })

  it('repetição do ministério da líder: verdadeiro para ela; membro comum e encontro avulso, falso', async () => {
    const daMusica = await serieNova(p['lia']!)
    const data = daMusica.datas[0]!
    expect((await req('GET', `/eventos/${data}`, p['lia']!)).json().possoGerenciarSerie).toBe(true)
    expect((await req('GET', `/eventos/${data}`, p['leo']!)).statusCode).toBe(404)
    await publicar(p['lia']!, data)
    expect((await req('GET', `/eventos/${data}`, p['beto']!)).json().possoGerenciarSerie).toBe(
      false,
    )
    expect((await req('GET', `/eventos/${data}`, p['leo']!)).json().possoGerenciarSerie).toBe(false)
    const avulso = await criado(p['olga']!)
    expect((await req('GET', `/eventos/${avulso.id}`, p['olga']!)).json().possoGerenciarSerie).toBe(
      false,
    )
  })
})

// ================================================================ itens 3 e 4

describe('3 e 4: trocar o ministério da repetição', () => {
  it('as datas futuras editadas também mudam; a passada avulsa para outro ministério, não; um aviso só por líder', async () => {
    const serie = await serieNova(p['olga']!, { ministerioId: musica, titulo: 'Louvor' })
    const [primeira, segunda, terceira, quarta] = serie.datas as [string, string, string, string]
    // Gente convocada em várias datas: antes da 0038, cada uma gerava um aviso.
    for (const data of [primeira, segunda, quarta]) await convocar(p['olga']!, data, [v['caio']!])
    // A segunda é editada uma a uma (o título); a terceira passa avulsa para outro ministério.
    expect(
      (
        await req('PATCH', `/eventos/${segunda}`, p['olga']!, {
          versao: await versaoDoEvento(segunda),
          titulo: 'Louvor especial',
        })
      ).statusCode,
    ).toBe(200)
    const apoio = await ministerioNovo('Apoio do louvor')
    expect(
      (
        await req('PATCH', `/eventos/${terceira}`, p['olga']!, {
          versao: await versaoDoEvento(terceira),
          ministerioId: apoio,
        })
      ).statusCode,
    ).toBe(200)
    const versao = (await req('GET', `/series/${serie.id}`, p['olga']!)).json().versao
    const r = await req('PATCH', `/series/${serie.id}`, p['olga']!, {
      versao,
      escopo: 'serie',
      mudancas: { ministerioId: recepcao },
    })
    expect(r.statusCode, r.body).toBe(200)
    const depois = Object.fromEntries(
      (
        await b.su.query<{ id: string; ministerio_id: string | null; editado: boolean }>(
          `select id, ministerio_id, editado_individualmente as editado from uj.eventos
            where serie_id = $1`,
          [serie.id],
        )
      ).rows.map((x) => [x.id, x]),
    )
    expect(depois[segunda]).toMatchObject({ ministerio_id: recepcao, editado: true })
    expect(depois[terceira]!.ministerio_id).toBe(apoio)
    for (const data of serie.datas.filter((d) => d !== terceira)) {
      expect(depois[data]!.ministerio_id).toBe(recepcao)
    }
    // Léo lidera o destino: um aviso só, apontando para a próxima data com gente convocada.
    const doLeo = (await avisos(p['leo']!, 'ministerios')).filter((a) =>
      serie.datas.includes(a.recurso_id),
    )
    expect(doLeo).toHaveLength(1)
    expect(doLeo[0]).toMatchObject({ recurso_tipo: 'evento', recurso_id: primeira })
    expect(doLeo[0]!.corpo).toContain('Recepção')
    // A marca da troca não sobra para a próxima transação: o encontro avulso avisa como antes.
    const avulso = await criado(p['olga']!, { ministerioId: musica })
    await convocar(p['olga']!, avulso.id, [v['caio']!])
    expect(
      (
        await req('PATCH', `/eventos/${avulso.id}`, p['olga']!, {
          versao: await versaoDoEvento(avulso.id),
          ministerioId: recepcao,
        })
      ).statusCode,
    ).toBe(200)
    expect(await avisos(p['leo']!, 'ministerios', avulso.id)).toHaveLength(1)
  })

  it('"esta e as próximas": a editada antes do corte fica; a editada depois muda', async () => {
    const serie = await serieNova(p['olga']!, { ministerioId: musica, titulo: 'Ensaio geral' })
    const [primeira, segunda, terceira] = serie.datas as [string, string, string]
    for (const data of [primeira, terceira]) {
      expect(
        (
          await req('PATCH', `/eventos/${data}`, p['olga']!, {
            versao: await versaoDoEvento(data),
            titulo: 'Editado',
          })
        ).statusCode,
      ).toBe(200)
    }
    const versao = (await req('GET', `/series/${serie.id}`, p['olga']!)).json().versao
    const r = await req('PATCH', `/series/${serie.id}`, p['olga']!, {
      versao,
      escopo: 'a_partir_de',
      aPartirDoEvento: segunda,
      mudancas: { ministerioId: recepcao },
    })
    expect(r.statusCode, r.body).toBe(200)
    const ministerio = async (id: string) =>
      (await b.su.query('select ministerio_id from uj.eventos where id = $1', [id])).rows[0]!
        .ministerio_id
    expect(await ministerio(primeira)).toBe(musica)
    expect(await ministerio(segunda)).toBe(recepcao)
    expect(await ministerio(terceira)).toBe(recepcao)
  })
})

// ================================================================ itens 5 e 12

describe('5 e 12: liderança guardada e "ficou sem líder"', () => {
  it('desativar a única líder avisa a organização (menos quem desativou); a administração vê e tira a liderança guardada', async () => {
    const cozinha = await ministerioNovo('Cozinha', v['duda'])
    const des = await req('PATCH', `/membros/${v['duda']}`, p['ada']!, { estado: 'desativado' })
    expect(des.statusCode, des.body).toBe(200)
    expect(await avisos(p['olga']!, 'ministerios', cozinha)).toContainEqual(
      expect.objectContaining({ corpo: SEM_LIDER('Cozinha') }),
    )
    expect(
      (await avisos(p['ada']!, 'ministerios', cozinha)).filter(
        (a) => a.corpo === SEM_LIDER('Cozinha'),
      ),
    ).toEqual([])

    // Lista de pessoas: a administração vê a participação guardada, marcada.
    const membros = (await req('GET', '/membros', p['ada']!)).json().membros as {
      vinculoId: string
      ministerios: { id: string; funcao: string; guardada?: boolean }[]
    }[]
    expect(membros.find((m) => m.vinculoId === v['duda'])!.ministerios).toEqual([
      { id: cozinha, nome: 'Cozinha', funcao: 'lider', guardada: true },
    ])
    // Ativos continuam sem o campo.
    expect(membros.find((m) => m.vinculoId === v['lia'])!.ministerios[0]).not.toHaveProperty(
      'guardada',
    )

    // Detalhe do ministério: a lista separada `guardados`, só para quem nomeia líder.
    const detalhe = (await req('GET', `/ministerios/${cozinha}`, p['ada']!)).json()
    expect(detalhe.lideres).toEqual([])
    expect(detalhe.guardados).toEqual([{ vinculoId: v['duda'], nome: 'Duda', funcao: 'lider' }])
    expect((await req('GET', `/ministerios/${cozinha}`, p['beto']!)).json().guardados).toEqual([])

    // Tirar a liderança guardada (antes da 0038: 404).
    const tira = await req('DELETE', `/ministerios/${cozinha}/lideres/${v['duda']}`, p['ada']!)
    expect(tira.statusCode, tira.body).toBe(200)
    expect((await req('GET', `/ministerios/${cozinha}`, p['ada']!)).json().guardados).toEqual([
      { vinculoId: v['duda'], nome: 'Duda', funcao: 'membro' },
    ])
    // Reativada, volta como membro, sem liderança.
    expect(
      (await req('PATCH', `/membros/${v['duda']}`, p['ada']!, { estado: 'ativo' })).statusCode,
    ).toBe(200)
    const lista = (await req('GET', '/ministerios', p['duda']!)).json()
    expect(lista.euLidero).toEqual([])
    expect(lista.euParticipo).toContain(cozinha)
  })

  it('tirar do ministério a participação guardada também passa', async () => {
    const horta = await ministerioNovo('Horta', v['eva'])
    await req('PATCH', `/membros/${v['eva']}`, p['ada']!, { estado: 'desativado' })
    const r = await req('DELETE', `/ministerios/${horta}/membros/${v['eva']}`, p['ada']!)
    expect(r.statusCode, r.body).toBe(200)
    expect(
      (
        await b.su.query('select 1 from uj.ministerio_participantes where vinculo_id = $1', [
          v['eva'],
        ])
      ).rowCount,
    ).toBe(0)
    await req('PATCH', `/membros/${v['eva']}`, p['ada']!, { estado: 'ativo' })
  })

  it('tirada pela organização (do ministério ou da liderança) ou removida: a outra parte da organização é avisada', async () => {
    const limpeza = await ministerioNovo('Limpeza', v['gil'])
    expect(
      (await req('DELETE', `/ministerios/${limpeza}/membros/${v['gil']}`, p['olga']!)).statusCode,
    ).toBe(200)
    expect(await avisos(p['ada']!, 'ministerios', limpeza)).toContainEqual(
      expect.objectContaining({ corpo: SEM_LIDER('Limpeza') }),
    )
    expect(
      (await avisos(p['olga']!, 'ministerios', limpeza)).filter(
        (a) => a.corpo === SEM_LIDER('Limpeza'),
      ),
    ).toEqual([])

    const som = await ministerioNovo('Som', v['gil'])
    expect(
      (await req('DELETE', `/ministerios/${som}/lideres/${v['gil']}`, p['olga']!)).statusCode,
    ).toBe(200)
    expect(await avisos(p['ada']!, 'ministerios', som)).toContainEqual(
      expect.objectContaining({ corpo: SEM_LIDER('Som') }),
    )

    // Com outra líder ativa, nada de "ficou sem líder".
    const luz = await ministerioNovo('Luz', v['gil'])
    await req('PUT', `/ministerios/${luz}/lideres/${v['hugo']}`, p['olga']!)
    await req('DELETE', `/ministerios/${luz}/lideres/${v['gil']}`, p['olga']!)
    expect(
      (await avisos(p['ada']!, 'ministerios', luz)).filter((a) => a.corpo === SEM_LIDER('Luz')),
    ).toEqual([])

    // Removida da comunidade pela administração: a organizadora é avisada.
    const video = await ministerioNovo('Vídeo', v['hugo'])
    const rem = await req('PATCH', `/membros/${v['hugo']}`, p['ada']!, { estado: 'removido' })
    expect(rem.statusCode, rem.body).toBe(200)
    expect(await avisos(p['olga']!, 'ministerios', video)).toContainEqual(
      expect.objectContaining({ corpo: SEM_LIDER('Vídeo') }),
    )
    // O Luz ficou com o Hugo como único líder, e ele saiu: avisa também.
    expect(await avisos(p['olga']!, 'ministerios', luz)).toContainEqual(
      expect.objectContaining({ corpo: SEM_LIDER('Luz') }),
    )
  })
})

// ================================================================ item 6

describe('6: UUID do caminho em maiúsculas', () => {
  it('a organizadora não se nomeia líder nem com o próprio id em maiúsculas (403, não 500)', async () => {
    const apoio = await ministerioNovo('Apoio')
    const r = await req(
      'PUT',
      `/ministerios/${apoio}/lideres/${v['olga']!.toUpperCase()}`,
      p['olga']!,
    )
    expect(r.statusCode, r.body).toBe(403)
    // Sair com o próprio id em maiúsculas é sair (não "tirar outra pessoa").
    await req('POST', `/ministerios/${apoio}/membros`, p['olga']!, { vinculoId: v['beto'] })
    const sai = await req(
      'DELETE',
      `/ministerios/${apoio}/membros/${v['beto']!.toUpperCase()}`,
      p['beto']!,
    )
    expect(sai.statusCode, sai.body).toBe(200)
  })

  it('o erro do banco "ninguem se nomeia lider" vira 403', () => {
    let erro: unknown
    try {
      traduzirErroDoBanco({ code: '42501', message: 'ninguem se nomeia lider' })
    } catch (e) {
      erro = e
    }
    expect(erro).toBeInstanceOf(ErroHttp)
    expect((erro as ErroHttp).status).toBe(403)
  })
})

// ================================================================ item 7

describe('7: o recurso do caminho antes do ministério do corpo (404 antes de 403)', () => {
  it('líder com id inexistente ou de outra igreja no caminho e ministério alheio no corpo: 404', async () => {
    const serieVizinha = (
      await req(
        'POST',
        '/series',
        p['otto']!,
        {
          regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [6] },
          horaLocal: '16:00',
          inicioEm: sabadoFuturo(),
          titulo: 'Da vizinha',
          categoria: 'Outra',
        },
        outra,
      )
    ).json().id as string
    const eventoVizinho = (
      await b.su.query<{ id: string }>('select id from uj.eventos where serie_id = $1 limit 1', [
        serieVizinha,
      ])
    ).rows[0]!.id
    for (const serieId of [randomUUID(), serieVizinha]) {
      const r = await req('PATCH', `/series/${serieId}`, p['lia']!, {
        versao: 1,
        escopo: 'serie',
        mudancas: { ministerioId: recepcao },
      })
      expect(r.statusCode, r.body).toBe(404)
    }
    for (const eventoId of [randomUUID(), eventoVizinho]) {
      const r = await req('PATCH', `/eventos/${eventoId}`, p['lia']!, {
        versao: 1,
        ministerioId: recepcao,
      })
      expect(r.statusCode, r.body).toBe(404)
    }
    // Com o recurso dela no caminho, o ministério alheio no corpo continua 403.
    const dela = await criado(p['lia']!)
    expect(
      (
        await req('PATCH', `/eventos/${dela.id}`, p['lia']!, {
          versao: dela.versao,
          ministerioId: recepcao,
        })
      ).statusCode,
    ).toBe(403)
  })
})

// ================================================================ item 8

describe('8: excluir a repetição com data que a líder não vê', () => {
  it('409 explicativo (não 500), e nada é apagado', async () => {
    const serie = await serieNova(p['lia']!, { titulo: 'Ensaio da banda' })
    const escondida = serie.datas[1]!
    expect(
      (
        await req('PATCH', `/eventos/${escondida}`, p['olga']!, {
          versao: await versaoDoEvento(escondida),
          ministerioId: recepcao,
        })
      ).statusCode,
    ).toBe(200)
    const r = await req('DELETE', `/series/${serie.id}`, p['lia']!)
    expect(r.statusCode, r.body).toBe(409)
    expect(r.json().erro).toBe('serie_com_datas_de_outro_ministerio')
    const sobram = (await b.su.query('select 1 from uj.eventos where serie_id = $1', [serie.id]))
      .rowCount
    expect(sobram).toBe(serie.datas.length)
    // A função só conta, e só da comunidade do contexto.
    expect(
      await comoApi(p['lia']!, 'select * from uj.ocorrencias_restantes_da_serie($1)', [serie.id]),
    ).toEqual([{ publicadas: 0, rascunhos: serie.datas.length }])
    expect(
      await b.comoApi(
        { contaId: p['otto']!.id, comunidadeId: outra },
        'select * from uj.ocorrencias_restantes_da_serie($1)',
        [serie.id],
      ),
    ).toEqual([{ publicadas: 0, rascunhos: 0 }])
  })
})

// ================================================================ item 9

describe('9: a marca da divisão da repetição não sobra na transação', () => {
  it('dividir a repetição de ministério arquivado funciona; sem a marca, a guarda recusa', async () => {
    const coral = await ministerioNovo('Coral')
    const serie = await serieNova(p['olga']!, { ministerioId: coral, titulo: 'Coral' })
    const m = (await req('GET', `/ministerios/${coral}`, p['olga']!)).json()
    expect(
      (
        await req('PATCH', `/ministerios/${coral}`, p['olga']!, {
          versao: m.versao,
          arquivado: true,
        })
      ).statusCode,
    ).toBe(200)
    const versao = (await req('GET', `/series/${serie.id}`, p['olga']!)).json().versao
    const r = await req('PATCH', `/series/${serie.id}`, p['olga']!, {
      versao,
      escopo: 'a_partir_de',
      aPartirDoEvento: serie.datas[1],
      mudancas: { titulo: 'Coral (novo horário)' },
    })
    expect(r.statusCode, r.body).toBe(200)
    // O mesmo caminho no banco: com a marca, a parte nova nasce no arquivado; limpa a marca, a
    // próxima gravação na mesma transação não herda a exceção.
    await expect(
      emTransacao(b.api, { contaId: p['olga']!.id, comunidadeId: com, prova: null }, async (c) => {
        const copia = `insert into uj.series (comunidade_id, regra, hora_local, fuso, duracao_min,
            inicio_em, titulo, categoria, ministerio_id)
          select comunidade_id, regra, hora_local, fuso, duracao_min, inicio_em, titulo, categoria,
                 ministerio_id from uj.series where id = $1`
        await c.query("select set_config('app.serie_dividida', $1, true)", [serie.id])
        await c.query(copia, [serie.id])
        await c.query("select set_config('app.serie_dividida', '', true)")
        await c.query(copia, [serie.id])
      }),
    ).rejects.toThrow(/ministerio arquivado/)
  })
})

// ================================================================ item 10

describe('10: inscrições sem contato para o líder', () => {
  let doLia: string

  beforeAll(async () => {
    doLia = (await criado(p['lia']!)).id
    await publicar(p['lia']!, doLia)
    const atual = (await req('GET', `/eventos/${doLia}`, p['lia']!)).json()
    await req('PATCH', `/eventos/${doLia}`, p['lia']!, { versao: atual.versao, capacidade: 30 })
    expect((await req('POST', `/eventos/${doLia}/inscricoes/eu`, p['beto']!)).statusCode).toBe(200)
    await b.su.query(
      `insert into uj.inscricoes (comunidade_id, evento_id, origem, nome, telefone, email, estado, consentimento_em)
       values ($1, $2, 'publica', 'Visitante', '+5511988887777', 'visitante@exemplo.test', 'confirmada', now())`,
      [com, doLia],
    )
  })

  it('regressão: como líder, `select email, telefone from uj.inscricoes` não devolve contato', async () => {
    const linhas = await comoApi<{ email: string | null; telefone: string | null }>(
      p['lia']!,
      'select email, telefone from uj.inscricoes',
    )
    expect(linhas.filter((l) => l.email !== null || l.telefone !== null)).toEqual([])
    const pelaFuncao = await comoApi<{
      nome: string
      email: string | null
      telefone: string | null
    }>(p['lia']!, 'select nome, email, telefone from uj.inscricoes_do_encontro($1) order by nome', [
      doLia,
    ])
    expect(pelaFuncao).toHaveLength(2)
    expect(pelaFuncao.every((l) => l.email === null)).toBe(true)
    expect(pelaFuncao.find((l) => l.nome === 'Visitante')!.telefone).toBe('•••• 7777')
    // Quem não lidera o encontro não lê nada pela função; a organização lê (sem contato também).
    expect(
      await comoApi(p['leo']!, 'select id from uj.inscricoes_do_encontro($1)', [doLia]),
    ).toEqual([])
    expect(
      await comoApi(p['beto']!, 'select id from uj.inscricoes_do_encontro($1)', [doLia]),
    ).toEqual([])
    expect(
      await comoApi(p['olga']!, 'select id from uj.inscricoes_do_encontro($1)', [doLia]),
    ).toHaveLength(2)
    // A própria pessoa continua lendo a própria inscrição na tabela.
    expect(
      await comoApi(p['beto']!, 'select id from uj.inscricoes where evento_id = $1', [doLia]),
    ).toHaveLength(1)
  })

  it('lista, check-in, presenças e pacote offline da líder funcionam sem contato', async () => {
    const lista = (await req('GET', `/eventos/${doLia}/inscricoes`, p['lia']!)).json()
    const visitante = lista.inscricoes.find((i: { nome: string }) => i.nome === 'Visitante')
    expect(visitante).toMatchObject({ telefone: '•••• 7777', email: null })
    expect(lista.contagem).toMatchObject({ confirmadas: 2 })
    const daOrganizacao = (await req('GET', `/eventos/${doLia}/inscricoes`, p['olga']!)).json()
    expect(
      daOrganizacao.inscricoes.find((i: { nome: string }) => i.nome === 'Visitante'),
    ).toMatchObject({ telefone: '+5511988887777', email: 'visitante@exemplo.test' })

    const checkin = (await req('GET', `/eventos/${doLia}/checkin`, p['lia']!)).json()
    expect(checkin.inscritos).toHaveLength(2)
    expect(checkin.inscritos.find((i: { nome: string }) => i.nome === 'Visitante').telefone).toBe(
      '•••• 7777',
    )
    const presenca = await req('POST', `/eventos/${doLia}/presencas`, p['lia']!, {
      chaveIdempotencia: randomUUID(),
      origem: 'qr',
      codigo: visitante.codigoCheckin,
    })
    expect(presenca.statusCode, presenca.body).toBe(200)
    const presencas = (await req('GET', `/eventos/${doLia}/presencas`, p['lia']!)).json()
    expect(presencas.presencas.map((x: { nome: string }) => x.nome)).toEqual(['Visitante'])
    const pacote = (await req('GET', `/eventos/${doLia}/pacote-offline`, p['lia']!)).json()
    expect(
      pacote.checkin.inscritos.find((i: { nome: string }) => i.nome === 'Visitante'),
    ).toMatchObject({ telefone: '•••• 7777', presente: true })
    expect(JSON.stringify(pacote)).not.toContain('visitante@exemplo.test')
  })
})

// ================================================================ item 11

describe('11: "Quero participar" de novo (`POST /interesses/lembrar`)', () => {
  const lembrar = (quem: Pessoa, areas: string[]) =>
    req('POST', '/interesses/lembrar', quem, { areas })
  async function linha(vinculo: string) {
    return (
      await b.su.query<{ id: string; acompanhamento: string; areas_novas: string[] }>(
        'select id, acompanhamento, areas_novas from uj.interesses where vinculo_id = $1',
        [vinculo],
      )
    ).rows[0]!
  }
  /** Simula o tempo passando: os avisos e a última vez que a liderança soube ficam no passado. */
  async function passar(vinculo: string, horas: number) {
    const i = await linha(vinculo)
    await b.su.query(
      `update uj.interesses
          set avisos_por_area = (select coalesce(jsonb_object_agg(k, now() - make_interval(hours => $2)), '{}')
                                   from jsonb_object_keys(avisos_por_area) k)
        where id = $1`,
      [i.id, horas],
    )
    await b.su.query(
      `update uj.notificacoes set criado_em = criado_em - make_interval(hours => $2),
                                  chave_dedup = chave_dedup || ':passado'
        where recurso_id = $1`,
      [i.id, horas],
    )
  }

  it('sem área nova, a pessoa lembra a liderança: volta a "Novo" e o líder e a organização são avisados', async () => {
    expect(
      (
        await req('PUT', '/interesses/meus', p['ana']!, {
          areas: ['recepcao', 'cozinha'],
          observacao: 'Recado secreto da Ana',
        })
      ).statusCode,
    ).toBe(200)
    const i = await linha(v['ana']!)
    expect(await avisos(p['leo']!, 'interesses', i.id)).toHaveLength(1)
    // Logo depois de marcar, a liderança já sabe: nada de novo aviso.
    let r = await lembrar(p['ana']!, ['recepcao'])
    expect(r.statusCode, r.body).toBe(200)
    expect(r.json()).toEqual({ avisados: false })
    // A líder conversa com ela ("Já conversamos"); um dia depois, ela quer participar de novo.
    await req('PUT', `/interesses/${v['ana']}/acompanhamento`, p['leo']!, { estado: 'conversamos' })
    expect((await linha(v['ana']!)).acompanhamento).toBe('conversamos')
    await passar(v['ana']!, 25)
    r = await lembrar(p['ana']!, ['recepcao'])
    expect(r.json()).toEqual({ avisados: true })
    expect(await linha(v['ana']!)).toMatchObject({
      acompanhamento: 'novo',
      areas_novas: ['recepcao'],
    })
    const doLeo = await avisos(p['leo']!, 'interesses', i.id)
    expect(doLeo).toHaveLength(2)
    expect((await avisos(p['olga']!, 'interesses', i.id)).length).toBe(2)
    // O recado livre nunca vai no aviso.
    for (const a of [...doLeo, ...(await avisos(p['olga']!, 'interesses', i.id))]) {
      expect(`${a.titulo} ${a.corpo}`).not.toContain('Recado secreto')
    }
    // A mesma área de novo, no mesmo dia: 200, sem aviso.
    r = await lembrar(p['ana']!, ['recepcao'])
    expect(r.json()).toEqual({ avisados: false })
    expect(await avisos(p['leo']!, 'interesses', i.id)).toHaveLength(2)
    // Área que ela não marcou é ignorada.
    expect((await lembrar(p['ana']!, ['musica_tocar'])).json()).toEqual({ avisados: false })
    // A outra área (cozinha, sem ministério) ainda pode: só a organização recebe.
    await b.su.query(
      `update uj.notificacoes set criado_em = criado_em - interval '2 hours',
              chave_dedup = chave_dedup || ':antes' where recurso_id = $1`,
      [i.id],
    )
    expect((await lembrar(p['ana']!, ['cozinha', 'recepcao'])).json()).toEqual({ avisados: true })
    expect(await avisos(p['leo']!, 'interesses', i.id)).toHaveLength(2)
    expect((await avisos(p['olga']!, 'interesses', i.id)).length).toBe(3)
  })

  it('quem não marcou nada: 200 sem aviso; área desconhecida: 400; outra igreja: 404', async () => {
    expect((await lembrar(p['caio']!, ['recepcao'])).json()).toEqual({ avisados: false })
    expect((await lembrar(p['caio']!, ['nao_existe'])).statusCode).toBe(400)
    expect((await lembrar(p['caio']!, [])).statusCode).toBe(400)
    expect(
      (await req('POST', '/interesses/lembrar', p['otto']!, { areas: ['recepcao'] })).statusCode,
    ).toBe(404)
  })
})
