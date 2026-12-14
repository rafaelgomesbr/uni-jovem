import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import { criarComunidade, novoBanco, vincular, type BancoDeTeste } from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

const config = carregarConfig(envDeTeste())
let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let com: string
let org: Pessoa
let ana: Pessoa
let bia: Pessoa
let caio: Pessoa
const v: Record<string, string> = {}

type Metodo = 'GET' | 'POST' | 'PUT' | 'DELETE'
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
  org = await pessoaComSessao(b, app, config, 'Organizadora')
  ana = await pessoaComSessao(b, app, config, 'Ana')
  bia = await pessoaComSessao(b, app, config, 'Bia')
  caio = await pessoaComSessao(b, app, config, 'Caio')
  await vincular(b, org.id, com, 'organizador')
  v['ana'] = await vincular(b, ana.id, com, 'membro')
  v['bia'] = await vincular(b, bia.id, com, 'membro')
  v['caio'] = await vincular(b, caio.id, com, 'membro')
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

async function escalaDaAna(): Promise<{ eventoId: string; atribuicaoId: string }> {
  const amanha = new Date(Date.now() + 2 * 86_400_000).toISOString()
  const eventoId = (
    await req('POST', '/eventos', org, {
      titulo: 'Sábado',
      categoria: 'Programação de sábado',
      inicio: amanha,
      modelo: 'sabado_padrao',
    })
  ).json().id
  await req('POST', `/eventos/${eventoId}/status`, org, { status: 'publicado' })
  const etapa = (await req('GET', `/eventos/${eventoId}`, org)).json().etapas[1].id
  const atribuicaoId = (
    await req('POST', `/eventos/${eventoId}/atribuicoes`, org, {
      vinculoId: v['ana'],
      etapaId: etapa,
      funcao: 'violão',
    })
  ).json().id
  return { eventoId, atribuicaoId }
}

describe('escalas', () => {
  it('a pessoa vê a própria escala e confirma; outra pessoa não consegue', async () => {
    const { atribuicaoId } = await escalaDaAna()
    const minhas = (await req('GET', '/minhas-escalas', ana)).json().escalas
    expect(minhas[0]).toMatchObject({
      id: atribuicaoId,
      funcao: 'violão',
      estado: 'pendente',
      etapaTitulo: 'Louvor',
    })
    expect((await req('POST', `/atribuicoes/${atribuicaoId}/confirmar`, bia)).statusCode).toBe(404)
    const ok = await req('POST', `/atribuicoes/${atribuicaoId}/confirmar`, ana)
    expect(ok.json()).toEqual({ estado: 'confirmada' })
  })

  it('a lista de encontros diz quantos foram chamados e quantos confirmaram (D126)', async () => {
    const { eventoId, atribuicaoId } = await escalaDaAna()
    const etapa = (await req('GET', `/eventos/${eventoId}`, org)).json().etapas[1].id
    const daBia = (
      await req('POST', `/eventos/${eventoId}/atribuicoes`, org, {
        vinculoId: v['bia'],
        etapaId: etapa,
        funcao: 'vocal',
      })
    ).json().id
    const doEncontro = async (p: Pessoa) =>
      (await req('GET', '/eventos', p))
        .json()
        .eventos.find((e: { id: string }) => e.id === eventoId)
    expect(await doEncontro(org)).toMatchObject({ convocados: 2, confirmados: 0 })
    await req('POST', `/atribuicoes/${atribuicaoId}/confirmar`, ana)
    // Quem recusa sai da conta dos chamados; o membro vê as mesmas contagens (nunca os nomes).
    await req('POST', `/atribuicoes/${daBia}/recusar`, bia, {})
    expect(await doEncontro(caio)).toMatchObject({ convocados: 1, confirmados: 1 })
  })

  it('substituição aberta: outra pessoa assume, e o registro diz quem substituiu quem', async () => {
    const { atribuicaoId } = await escalaDaAna()
    const pedido = await req('POST', `/atribuicoes/${atribuicaoId}/substituicao`, ana, {
      motivo: 'Viagem',
    })
    const substituicaoId = pedido.json().substituicaoId
    const listaDaBia = (await req('GET', '/substituicoes', bia)).json().substituicoes
    expect(listaDaBia.find((s: { id: string }) => s.id === substituicaoId)).toMatchObject({
      pedidaPor: 'Ana',
      possoAssumir: true,
      motivo: 'Viagem',
    })
    // Não dá para responder enquanto a substituição está aberta.
    expect((await req('POST', `/atribuicoes/${atribuicaoId}/confirmar`, ana)).statusCode).toBe(409)
    expect((await req('POST', `/substituicoes/${substituicaoId}/assumir`, ana)).statusCode).toBe(
      409,
    )
    expect((await req('POST', `/substituicoes/${substituicaoId}/assumir`, bia)).statusCode).toBe(
      200,
    )
    const { rows } = await b.su.query(
      'select vinculo_id, estado from uj.atribuicoes where id = $1',
      [atribuicaoId],
    )
    expect(rows).toEqual([{ vinculo_id: v['bia'], estado: 'confirmada' }])
    const aud = await b.su.query(
      "select detalhes from uj.auditoria where acao = 'escala.substituicao_assumida' order by id desc limit 1",
    )
    expect(aud.rows[0].detalhes).toEqual({ de: v['ana'], para: v['bia'] })
    // Ninguém assume duas vezes.
    expect((await req('POST', `/substituicoes/${substituicaoId}/assumir`, caio)).statusCode).toBe(
      409,
    )
  })

  it('substituição dirigida: só a pessoa indicada assume', async () => {
    const { atribuicaoId } = await escalaDaAna()
    const id = (
      await req('POST', `/atribuicoes/${atribuicaoId}/substituicao`, ana, {
        paraVinculoId: v['caio'],
      })
    ).json().substituicaoId
    expect((await req('POST', `/substituicoes/${id}/assumir`, bia)).statusCode).toBe(409)
    expect((await req('POST', `/substituicoes/${id}/assumir`, caio)).statusCode).toBe(200)
  })

  it('cancelar o pedido volta a escala para pendente', async () => {
    const { atribuicaoId } = await escalaDaAna()
    const id = (await req('POST', `/atribuicoes/${atribuicaoId}/substituicao`, ana, {})).json()
      .substituicaoId
    expect((await req('POST', `/substituicoes/${id}/cancelar`, bia)).statusCode).toBe(409)
    expect((await req('POST', `/substituicoes/${id}/cancelar`, ana)).statusCode).toBe(200)
    const { rows } = await b.su.query('select estado from uj.atribuicoes where id = $1', [
      atribuicaoId,
    ])
    expect(rows).toEqual([{ estado: 'pendente' }])
  })
})

describe('início', () => {
  it('mostra próximos eventos, escalas e tarefas da pessoa e substituições que ela pode assumir', async () => {
    const { eventoId, atribuicaoId } = await escalaDaAna()
    await req('POST', `/eventos/${eventoId}/tarefas`, org, {
      titulo: 'Levar cabo P10',
      responsavelVinculoId: v['ana'],
    })
    await req('POST', `/atribuicoes/${atribuicaoId}/substituicao`, ana, {})
    const daAna = (await req('GET', '/inicio', ana)).json()
    expect(daAna.proximosEventos.length).toBeGreaterThan(0)
    expect(daAna.minhasEscalas.some((e: { id: string }) => e.id === atribuicaoId)).toBe(true)
    expect(daAna.minhasTarefas.some((t: { titulo: string }) => t.titulo === 'Levar cabo P10')).toBe(
      true,
    )
    // O próprio pedido não conta para a Ana; conta para a Bia.
    const daBia = (await req('GET', '/inicio', bia)).json()
    // (Os pedidos dos testes anteriores já foram assumidos ou cancelados.)
    expect(daAna.substituicoesAbertas).toBe(0)
    expect(daBia.substituicoesAbertas).toBe(1)
    expect(daBia.minhasTarefas).toEqual([])
  })
})

describe('uma pessoa (D135)', () => {
  it('Serve em, Sabe fazer e Dias em que não pode; os dias só para a organização e a própria pessoa', async () => {
    const { eventoId, atribuicaoId } = await escalaDaAna()
    await req('POST', `/atribuicoes/${atribuicaoId}/confirmar`, ana)
    const daqui45 = new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10)
    expect(
      (await req('PUT', `/disponibilidade/${daqui45}`, ana, { disponivel: false })).statusCode,
    ).toBe(200)
    const pelaOrganizacao = (await req('GET', `/membros/${v['ana']}/perfil`, org)).json()
    expect(pelaOrganizacao.serve).toContainEqual(
      expect.objectContaining({ eventoId, titulo: 'Sábado', funcoes: ['violão'], confirmou: true }),
    )
    expect(pelaOrganizacao.sabeFazer).toContain('violão')
    expect(pelaOrganizacao.naoPode).toEqual([expect.objectContaining({ data: daqui45 })])
    // Outro membro vê onde ela serve, mas não os dias dela.
    const pelaBia = (await req('GET', `/membros/${v['ana']}/perfil`, bia)).json()
    expect(pelaBia.serve.map((s: { eventoId: string }) => s.eventoId)).toContain(eventoId)
    expect(pelaBia.naoPode).toEqual([])
    // A própria pessoa vê os dela.
    expect((await req('GET', `/membros/${v['ana']}/perfil`, ana)).json().naoPode).toHaveLength(1)
    // Id que não é desta comunidade: 404.
    expect(
      (await req('GET', '/membros/00000000-0000-4000-8000-000000000000/perfil', org)).statusCode,
    ).toBe(404)
  })

  it('rascunho não entra em "Serve em": ninguém foi chamado de verdade ainda', async () => {
    const rascunho = (
      await req('POST', '/eventos', org, {
        titulo: 'Rascunho do sábado',
        categoria: 'Programação de sábado',
        inicio: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      })
    ).json().id
    expect(
      (
        await req('POST', `/eventos/${rascunho}/atribuicoes`, org, {
          vinculoId: v['ana'],
          funcao: 'violão',
        })
      ).statusCode,
    ).toBe(200)
    const perfil = (await req('GET', `/membros/${v['ana']}/perfil`, org)).json()
    expect(perfil.serve.map((s: { eventoId: string }) => s.eventoId)).not.toContain(rascunho)
  })
})

describe('disponibilidade', () => {
  it('cada um informa a sua; membro vê só a sua, organizador vê a de todos', async () => {
    expect(
      (
        await req('PUT', '/disponibilidade/2026-12-05', ana, {
          disponivel: false,
          observacao: 'Viagem',
        })
      ).statusCode,
    ).toBe(200)
    await req('PUT', '/disponibilidade/2026-12-05', bia, { disponivel: true })
    // Atualizar a mesma data não duplica.
    await req('PUT', '/disponibilidade/2026-12-05', ana, { disponivel: true })
    const daAna = (await req('GET', '/disponibilidade?de=2026-12-01&ate=2026-12-31', ana)).json()
      .disponibilidade
    expect(daAna).toEqual([
      expect.objectContaining({ data: '2026-12-05', disponivel: true, nome: 'Ana' }),
    ])
    const doOrg = (await req('GET', '/disponibilidade?de=2026-12-01&ate=2026-12-31', org)).json()
      .disponibilidade
    expect(doOrg).toHaveLength(2)
  })

  it('data inválida é recusada', async () => {
    expect(
      (await req('PUT', '/disponibilidade/2026-02-30', ana, { disponivel: true })).statusCode,
    ).toBe(400)
  })

  it('desmarcar apaga só o dia da própria pessoa (D140)', async () => {
    await req('PUT', '/disponibilidade/2026-12-12', ana, { disponivel: false })
    await req('PUT', '/disponibilidade/2026-12-12', bia, { disponivel: false })
    expect((await req('DELETE', '/disponibilidade/2026-12-12', ana)).statusCode).toBe(200)
    const doOrg = (await req('GET', '/disponibilidade?de=2026-12-12&ate=2026-12-12', org)).json()
      .disponibilidade as { nome: string }[]
    expect(doOrg.map((d) => d.nome)).toEqual(['Bia'])
    // Apagar o que não existe não é erro: o dia já está neutro.
    expect((await req('DELETE', '/disponibilidade/2026-12-12', ana)).statusCode).toBe(200)
    expect((await req('DELETE', '/disponibilidade/2026-13-01', ana)).statusCode).toBe(400)
  })
})

describe('"Todo domingo de manhã" (D141)', () => {
  it('a pessoa liga e desliga a própria regra; outra pessoa não vê', async () => {
    const regra = { diaSemana: 0, periodo: 'manha', naoPosso: true }
    expect((await req('PUT', '/disponibilidade/semanal', ana, regra)).statusCode).toBe(200)
    // Ligar de novo não duplica.
    expect((await req('PUT', '/disponibilidade/semanal', ana, regra)).statusCode).toBe(200)
    expect((await req('GET', '/disponibilidade/semanal', ana)).json().regras).toEqual([
      { diaSemana: 0, periodo: 'manha' },
    ])
    expect((await req('GET', '/disponibilidade/semanal', bia)).json().regras).toEqual([])
    await req('PUT', '/disponibilidade/semanal', ana, { ...regra, naoPosso: false })
    expect((await req('GET', '/disponibilidade/semanal', ana)).json().regras).toEqual([])
  })

  it('dia ou período fora do lugar é recusado', async () => {
    for (const corpo of [
      { diaSemana: 7, periodo: 'manha', naoPosso: true },
      { diaSemana: 1, periodo: 'madrugada', naoPosso: true },
      { diaSemana: 1, periodo: 'manha' },
    ]) {
      expect((await req('PUT', '/disponibilidade/semanal', ana, corpo)).statusCode).toBe(400)
    }
  })

  it('os horários vêm dos encontros da comunidade, no fuso dela', async () => {
    const { eventoId } = await escalaDaAna()
    const esperado = (
      await b.su.query<{ diaSemana: number; periodo: string }>(
        `select extract(dow from inicio at time zone fuso)::int as "diaSemana",
                uj.periodo_no_fuso(inicio, fuso) as periodo
           from uj.eventos where id = $1`,
        [eventoId],
      )
    ).rows[0]
    const { horarios } = (await req('GET', '/disponibilidade/semanal', caio)).json()
    expect(horarios).toContainEqual(esperado)
  })

  it('o período segue a hora no fuso: manhã antes das 12h, tarde até as 18h, noite depois', async () => {
    const { rows } = await b.su.query<{ m: string; t: string; n: string }>(
      `select uj.periodo_no_fuso('2026-12-13 14:59:00+00', 'America/Sao_Paulo') as m,
              uj.periodo_no_fuso('2026-12-13 15:00:00+00', 'America/Sao_Paulo') as t,
              uj.periodo_no_fuso('2026-12-13 21:00:00+00', 'America/Sao_Paulo') as n`,
    )
    expect(rows[0]).toEqual({ m: 'manha', t: 'tarde', n: 'noite' })
  })
})
