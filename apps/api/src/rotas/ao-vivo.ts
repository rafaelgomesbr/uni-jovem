import type { FastifyInstance, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import {
  aplicarComando,
  atrasoEmMinutos,
  calcularHorarios,
  CONCESSAO_DE_CONDUCAO_S,
  type ComandoAoVivo,
  type EstadoAoVivo,
} from '@uj/dominio'
import { ErroHttp, NAO_ENCONTRADO, traduzirErroDoBanco, validar } from '../http.ts'
import {
  auditar,
  exigir,
  exigirEmAlgumMinisterio,
  exigirNoEncontro,
  idDoCaminho,
  naComunidade,
} from './contexto.ts'

/**
 * Acompanhamento ao vivo (F11). Atualização quase em tempo real por LONG
 * POLLING (D20): `GET ...?depoisDaVersao=N` segura a resposta até 25 s ou até
 * a versão mudar. Um condutor por vez; comando com versão antiga recebe 409
 * com o estado atual.
 */

export const ESPERA_MAXIMA_MS = 25_000
const INTERVALO_DE_CONSULTA_MS = 500

interface Linha {
  situacao: EstadoAoVivo['situacao']
  etapa_atual_id: string | null
  etapa_iniciada_em: Date | null
  iniciado_em: Date | null
  pausado_em: Date | null
  encerrado_em: Date | null
  condutor_vinculo_id: string | null
  condutor_ate: Date | null
  versao: number
}

const iso = (d: Date | null) => (d ? d.toISOString() : null)

function paraEstado(l: Linha | undefined): EstadoAoVivo & { versao: number } {
  return {
    situacao: l?.situacao ?? 'nao_iniciado',
    etapaAtualId: l?.etapa_atual_id ?? null,
    etapaIniciadaEm: iso(l?.etapa_iniciada_em ?? null),
    iniciadoEm: iso(l?.iniciado_em ?? null),
    pausadoEm: iso(l?.pausado_em ?? null),
    encerradoEm: iso(l?.encerrado_em ?? null),
    versao: l?.versao ?? 0,
  }
}

export async function montarRetrato(c: pg.PoolClient, comunidadeId: string, eventoId: string) {
  const evento = (
    await c.query<{ inicio: Date; titulo: string; status: string; aviso_da_vez_min: number }>(
      'select inicio, titulo, status, aviso_da_vez_min from uj.eventos where id = $1 and comunidade_id = $2',
      [eventoId, comunidadeId],
    )
  ).rows[0]
  if (!evento) throw NAO_ENCONTRADO()
  const etapas = (
    await c.query<{ id: string; titulo: string; duracaoMin: number; deFora: string | null }>(
      `select id, titulo, duracao_min as "duracaoMin", responsavel_de_fora as "deFora"
         from uj.etapas where evento_id = $1 order by ordem`,
      [eventoId],
    )
  ).rows
  const linha = (
    await c.query<Linha>('select * from uj.andamentos where evento_id = $1', [eventoId])
  ).rows[0]
  const estado = paraEstado(linha)
  const horarios = calcularHorarios(evento.inicio, etapas)
  // Início real de cada etapa: a última vez que ela virou a atual.
  const reais = new Map<string, string>()
  for (const r of (
    await c.query<{ etapa_id: string; ocorrido_em: Date }>(
      `select etapa_id, ocorrido_em from uj.andamento_comandos
        where evento_id = $1 and etapa_id is not null and comando in ('iniciar', 'avancar', 'voltar', 'ir_para')
        order by id`,
      [eventoId],
    )
  ).rows) {
    reais.set(r.etapa_id, r.ocorrido_em.toISOString())
  }
  const indiceAtual = etapas.findIndex((e) => e.id === estado.etapaAtualId)
  const eu = (await c.query<{ v: string | null }>('select uj.vinculo_da_conta_no_contexto() as v'))
    .rows[0]?.v
  // Quem conduz cada etapa (o primeiro nome, como no roteiro) e se é a pessoa que olha (D131):
  // o cartão do ao vivo fala com ela e só ela vê "Comecei agora" e "Terminei".
  const pessoas = new Map<string, string[]>()
  const minhas = new Set<string>()
  for (const l of (
    await c.query<{ etapa_id: string; nome: string; vinculo_id: string }>(
      `select t.etapa_id, p.nome, t.vinculo_id
         from uj.atribuicoes t join uj.pessoas_da_comunidade() p on p.vinculo_id = t.vinculo_id
        where t.evento_id = $1 and t.etapa_id is not null and t.estado <> 'recusada'
        order by t.criado_em`,
      [eventoId],
    )
  ).rows) {
    const nome = l.nome.trim().split(/\s+/)[0] ?? l.nome
    pessoas.set(l.etapa_id, [...(pessoas.get(l.etapa_id) ?? []), nome])
    if (l.vinculo_id === eu) minhas.add(l.etapa_id)
  }
  const condutorValido =
    linha?.condutor_vinculo_id && linha.condutor_ate && linha.condutor_ate > new Date()
      ? linha.condutor_vinculo_id
      : null
  let condutorNome: string | null = null
  if (condutorValido) {
    condutorNome =
      (
        await c.query<{ nome: string }>(
          'select nome from uj.pessoas_da_comunidade() where vinculo_id = $1',
          [condutorValido],
        )
      ).rows[0]?.nome ?? null
  }
  return {
    evento: { id: eventoId, titulo: evento.titulo, status: evento.status, inicio: evento.inicio },
    ...estado,
    condutor: condutorValido
      ? { vinculoId: condutorValido, nome: condutorNome, ate: linha!.condutor_ate }
      : null,
    souCondutor: condutorValido !== null && condutorValido === eu,
    avisoDaVezMin: evento.aviso_da_vez_min,
    atrasoMin: atrasoEmMinutos(estado, indiceAtual >= 0 ? horarios[indiceAtual]!.inicio : null),
    etapas: etapas.map(({ deFora, ...e }, i) => ({
      ...e,
      pessoas: pessoas.get(e.id) ?? [],
      deFora: deFora?.trim() || null,
      minha: minhas.has(e.id),
      inicioPrevisto: horarios[i]!.inicio,
      fimPrevisto: horarios[i]!.fim,
      inicioReal: reais.get(e.id) ?? null,
      // Encerrado no meio (QA de 29/11/2026): o que veio até a etapa em curso aconteceu; o resto
      // fica "pulada", e o histórico não diz "7 de 7" quando foram 2.
      situacao:
        estado.situacao === 'encerrado'
          ? indiceAtual < 0 || i <= indiceAtual
            ? 'concluida'
            : 'pulada'
          : i < indiceAtual
            ? 'concluida'
            : i === indiceAtual
              ? 'atual'
              : 'proxima',
    })),
    agora: new Date().toISOString(),
  }
}

const comando = z.discriminatedUnion('comando', [
  z.object({
    comando: z.literal('assumir'),
    versao: z.number().int().min(0),
    forcar: z.boolean().default(false),
  }),
  z.object({ comando: z.literal('liberar'), versao: z.number().int().min(0) }),
  z.object({ comando: z.literal('iniciar'), versao: z.number().int().min(0) }),
  z.object({ comando: z.literal('avancar'), versao: z.number().int().min(0) }),
  z.object({ comando: z.literal('voltar'), versao: z.number().int().min(0) }),
  z.object({ comando: z.literal('ir_para'), versao: z.number().int().min(0), etapaId: z.uuid() }),
  z.object({ comando: z.literal('pausar'), versao: z.number().int().min(0) }),
  z.object({ comando: z.literal('retomar'), versao: z.number().int().min(0) }),
  z.object({ comando: z.literal('encerrar'), versao: z.number().int().min(0) }),
  // "Comecei agora" e "Terminei" de quem conduz a etapa (D131): a etapa é a de agora que a pessoa
  // viu; se já mudou, 409 com o estado atual.
  z.object({
    comando: z.literal('passar_a_vez'),
    versao: z.number().int().min(0),
    etapaId: z.uuid(),
  }),
])

export function registrarRotasAoVivo(app: FastifyInstance, api: pg.Pool): void {
  const naCom = { preHandler: app.comComunidade }
  const url = '/api/v1/c/:comunidadeId/eventos/:eventoId/ao-vivo'

  const ler = (pedido: FastifyRequest, eventoId: string) =>
    naComunidade(api, pedido, (c) => montarRetrato(c, pedido.comunidade!.id, eventoId))

  app.get(url, naCom, async (pedido) => {
    exigir(pedido, 'ao_vivo', 'acompanhar')
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const q = validar(
      z.object({ depoisDaVersao: z.coerce.number().int().min(0).optional() }),
      pedido.query,
    )
    let retrato = await ler(pedido, eventoId)
    if (q.depoisDaVersao === undefined) return retrato
    const limite = Date.now() + ESPERA_MAXIMA_MS
    while (retrato.versao <= q.depoisDaVersao && Date.now() < limite && !pedido.raw.destroyed) {
      await new Promise((r) => setTimeout(r, INTERVALO_DE_CONSULTA_MS))
      retrato = await ler(pedido, eventoId)
    }
    return retrato
  })

  app.post(url, naCom, async (pedido) => {
    const eventoId = idDoCaminho(pedido, 'eventoId')
    const cmd = validar(comando, pedido.body)
    if (cmd.comando === 'passar_a_vez') {
      // Quem só acompanha passa a vez da própria etapa; a função do banco confere a escala.
      exigir(pedido, 'ao_vivo', 'acompanhar')
      return naComunidade(api, pedido, async (c) => {
        const comunidadeId = pedido.comunidade!.id
        await montarRetrato(c, comunidadeId, eventoId) // 404 para o encontro que não se vê
        const r = (
          await c.query<{ r: string }>('select uj.passar_a_vez($1, $2) as r', [
            eventoId,
            cmd.etapaId,
          ])
        ).rows[0]!.r
        if (r === 'nao_e_sua') {
          throw new ErroHttp(
            'proibido',
            403,
            'Só quem conduz a etapa de agora ou a seguinte marca a própria vez.',
          )
        }
        if (r === 'mudou') {
          const e = new ErroHttp(
            'conflito',
            409,
            'O andamento já mudou. Confira a etapa de agora.',
          ) as ErroHttp & { atual?: unknown }
          e.atual = await montarRetrato(c, comunidadeId, eventoId)
          throw e
        }
        return montarRetrato(c, comunidadeId, eventoId)
      })
    }
    exigirEmAlgumMinisterio(pedido, 'ao_vivo', 'conduzir')
    return naComunidade(api, pedido, async (c) => {
      try {
        // ADR 0010: o líder conduz os encontros do ministério dele.
        await exigirNoEncontro(c, pedido, 'ao_vivo', 'conduzir', eventoId)
        const comunidadeId = pedido.comunidade!.id
        const evento = (
          await c.query<{ status: string }>(
            'select status from uj.eventos where id = $1 and comunidade_id = $2',
            [eventoId, comunidadeId],
          )
        ).rows[0]
        if (!evento) throw NAO_ENCONTRADO()
        if (evento.status !== 'publicado') {
          throw new ErroHttp(
            'evento_nao_publicado',
            409,
            'Só eventos publicados podem ser conduzidos ao vivo.',
          )
        }
        await c.query(
          'insert into uj.andamentos (evento_id, comunidade_id) values ($1, $2) on conflict (evento_id) do nothing',
          [eventoId, comunidadeId],
        )
        const linha = (
          await c.query<Linha>('select * from uj.andamentos where evento_id = $1 for update', [
            eventoId,
          ])
        ).rows[0]!
        const eu = (await c.query<{ v: string }>('select uj.vinculo_da_conta_no_contexto() as v'))
          .rows[0]!.v
        const conflito = async (mensagem: string, codigo = 'conflito') => {
          const e = new ErroHttp(codigo, 409, mensagem) as ErroHttp & { atual?: unknown }
          e.atual = await montarRetrato(c, comunidadeId, eventoId)
          return e
        }
        if (cmd.versao !== linha.versao) {
          throw await conflito(
            'O andamento mudou desde a sua última atualização. Confira o estado atual.',
          )
        }
        const agora = new Date()
        const conducaoAtiva =
          linha.condutor_vinculo_id && linha.condutor_ate && linha.condutor_ate > agora
        const outroConduz = conducaoAtiva && linha.condutor_vinculo_id !== eu

        let condutor = linha.condutor_vinculo_id
        let novo: EstadoAoVivo = paraEstado(linha)
        if (cmd.comando === 'assumir') {
          if (outroConduz && !cmd.forcar) {
            throw await conflito(
              'Outra pessoa está conduzindo agora. Para assumir, confirme.',
              'conduzido_por_outra_pessoa',
            )
          }
          condutor = eu
        } else if (cmd.comando === 'liberar') {
          if (linha.condutor_vinculo_id !== eu)
            throw await conflito('Você não está conduzindo este evento.')
          condutor = null
        } else {
          if (outroConduz) {
            throw await conflito(
              'Outra pessoa está conduzindo agora. Assuma a condução para mudar o andamento.',
              'conduzido_por_outra_pessoa',
            )
          }
          condutor = eu // quem comanda passa a conduzir (ou renova a concessão)
          const etapas = (
            await c.query<{ id: string }>(
              'select id from uj.etapas where evento_id = $1 order by ordem',
              [eventoId],
            )
          ).rows.map((e) => e.id)
          const r = aplicarComando(
            novo,
            (cmd.comando === 'ir_para'
              ? { tipo: 'ir_para', etapaId: cmd.etapaId }
              : { tipo: cmd.comando }) as ComandoAoVivo,
            etapas,
            agora,
          )
          if (!r.ok) throw new ErroHttp('comando_invalido', 409, r.motivo)
          novo = r.estado
        }
        const versao = linha.versao + 1
        await c.query(
          `update uj.andamentos set situacao = $2, etapa_atual_id = $3, etapa_iniciada_em = $4,
                  iniciado_em = $5, pausado_em = $6, encerrado_em = $7, condutor_vinculo_id = $8,
                  condutor_ate = case when $8::uuid is null then null else now() + make_interval(secs => $9) end,
                  versao = $10
            where evento_id = $1`,
          [
            eventoId,
            novo.situacao,
            novo.etapaAtualId,
            novo.etapaIniciadaEm,
            novo.iniciadoEm,
            novo.pausadoEm,
            novo.encerradoEm,
            condutor,
            CONCESSAO_DE_CONDUCAO_S,
            versao,
          ],
        )
        await c.query(
          `insert into uj.andamento_comandos (comunidade_id, evento_id, comando, etapa_id, vinculo_id, ocorrido_em, versao_resultante)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [comunidadeId, eventoId, cmd.comando, novo.etapaAtualId, eu, agora, versao],
        )
        if (cmd.comando === 'assumir' && outroConduz) {
          await auditar(
            c,
            pedido,
            'ao_vivo.conducao_assumida',
            { tipo: 'evento', id: eventoId },
            {
              de: linha.condutor_vinculo_id,
            },
          )
        }
        return montarRetrato(c, comunidadeId, eventoId)
      } catch (e) {
        if (e instanceof ErroHttp) throw e
        traduzirErroDoBanco(e)
      }
    })
  })
}
