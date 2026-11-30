import type { FastifyInstance, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import { ErroHttp, NAO_ENCONTRADO, SEM_PERMISSAO, traduzirErroDoBanco, validar } from '../http.ts'
import { exigir, exigirEmAlgumMinisterio, idDoCaminho, naComunidade } from './contexto.ts'

/**
 * Aniversários, frequência por pessoa e resumo do mês (D94, migração 0039).
 *
 * - Aniversariantes: qualquer vínculo ativo vê quem faz aniversário nos próximos dias, só entre
 *   quem ligou "mostrar" e sem quem ele bloqueou (D35). Só dia e mês: o ano não existe no banco.
 * - Frequência: contam só os encontros do Geral ou de um ministério da pessoa (para o líder, só
 *   os dos ministérios que ele lidera). A organização vê todos; o líder, quem está nos ministérios
 *   que ele lidera; a própria pessoa, a sua. Membro comum na lista: 403. Lista e ficha saem do
 *   mesmo cálculo no banco, então os números de uma pessoa batem nas duas.
 * - Resumo do mês: só a organização, só números, de `primeiroMes` (criação da comunidade) até o
 *   mês atual.
 *
 * As funções do banco conferem de novo comunidade, nível e liderança (SECURITY DEFINER), e é
 * delas que sai o recorte: a API não monta filtro de pessoa nenhum.
 */

const ENCONTROS_PADRAO = 8
const quantosEncontros = z.object({
  encontros: z.coerce.number().int().min(1).max(20).default(ENCONTROS_PADRAO),
})

/** Os erros das funções de 0039 na língua da API. */
function traduzir(e: unknown): never {
  if (e instanceof ErroHttp) throw e
  const codigo = (e as { code?: string }).code
  if (codigo === '42501') throw SEM_PERMISSAO()
  if (codigo === 'P0002') throw NAO_ENCONTRADO()
  if (codigo === '22023') {
    throw new ErroHttp('dados_invalidos', 400, 'Confira os dados e tente de novo.')
  }
  traduzirErroDoBanco(e)
}

interface LinhaDeFrequencia {
  vinculo_id: string
  nome: string
  presencas: number
  encontros: number
  ultima_presenca: Date | null
  sumida: boolean
}

export function registrarRotasDeFrequenciaAniversariosResumo(
  app: FastifyInstance,
  api: pg.Pool,
): void {
  const naCom = { preHandler: app.comComunidade }
  const base = '/api/v1/c/:comunidadeId'

  const tx = <T>(pedido: FastifyRequest, trabalho: (c: pg.PoolClient) => Promise<T>) =>
    naComunidade(api, pedido, async (c) => {
      try {
        return await trabalho(c)
      } catch (e) {
        traduzir(e)
      }
    })

  // ---------------------------------------------------------------- aniversariantes

  app.get(`${base}/aniversariantes`, naCom, async (pedido) => {
    exigir(pedido, 'aniversario', 'ver')
    const { dias } = validar(
      z.object({ dias: z.coerce.number().int().min(1).max(31).default(7) }),
      pedido.query ?? {},
    )
    return tx(pedido, async (c) => {
      const { rows } = await c.query<{
        vinculo_id: string
        nome: string
        dia: number
        mes: number
        em_dias: number
        data: string
      }>('select vinculo_id, nome, dia, mes, em_dias, data from uj.aniversariantes($1)', [dias])
      return {
        aniversariantes: rows.map((r) => ({
          vinculoId: r.vinculo_id,
          nome: r.nome,
          dia: r.dia,
          mes: r.mes,
          ehHoje: r.em_dias === 0,
          emDias: r.em_dias,
          // A próxima ocorrência (AAAA-MM-DD) no fuso da comunidade; texto, para não virar Date.
          data: r.data,
        })),
      }
    })
  })

  // ---------------------------------------------------------------- frequência (lista)

  app.get(`${base}/frequencia`, naCom, async (pedido) => {
    // A organização e quem lidera algum ministério; o recorte do líder vem do banco.
    exigirEmAlgumMinisterio(pedido, 'frequencia', 'ver')
    const { encontros } = validar(quantosEncontros, pedido.query ?? {})
    return tx(pedido, async (c) => {
      const considerados = (
        await c.query<{ n: number }>(
          'select count(*)::int as n from uj.encontros_considerados($1)',
          [encontros],
        )
      ).rows[0]!.n
      const { rows } = await c.query<LinhaDeFrequencia>(
        `select vinculo_id, nome, presencas, encontros, ultima_presenca, sumida
           from uj.frequencia_das_pessoas($1)`,
        [encontros],
      )
      return {
        encontrosConsiderados: considerados,
        pessoas: rows.map((r) => ({
          vinculoId: r.vinculo_id,
          nome: r.nome,
          presencas: r.presencas,
          encontros: r.encontros,
          ultimaPresenca: r.ultima_presenca,
          sumida: r.sumida,
        })),
      }
    })
  })

  // ---------------------------------------------------------------- frequência (uma pessoa)

  app.get(`${base}/membros/:vinculoId/frequencia`, naCom, async (pedido) => {
    const vinculoId = idDoCaminho(pedido, 'vinculoId')
    const { encontros } = validar(quantosEncontros, pedido.query ?? {})
    return tx(pedido, async (c) => {
      // 404 antes de 403: a pessoa precisa ser desta comunidade e aparecer nas listas de quem pede.
      const existe = await c.query(
        'select 1 from uj.pessoas_da_comunidade() where vinculo_id = $1',
        [vinculoId],
      )
      if (!existe.rowCount) throw NAO_ENCONTRADO()
      const eu = (
        await c.query<{ id: string | null }>('select uj.vinculo_da_conta_no_contexto() as id')
      ).rows[0]?.id
      const ministerioIds = (
        await c.query<{ ministerio_id: string }>(
          `select ministerio_id from uj.ministerio_participantes
            where vinculo_id = $1 and comunidade_id = $2`,
          [vinculoId, pedido.comunidade!.id],
        )
      ).rows.map((r) => r.ministerio_id)
      exigir(pedido, 'frequencia', 'ver', { proprio: vinculoId === eu, ministerioIds })
      const lista = (
        await c.query<{ evento_id: string; titulo: string; inicio: Date; presente: boolean }>(
          'select evento_id, titulo, inicio, presente from uj.frequencia_da_pessoa($1, $2)',
          [vinculoId, encontros],
        )
      ).rows
      const resumo = (
        await c.query<LinhaDeFrequencia>(
          `select presencas, ultima_presenca, sumida from uj.frequencia_das_pessoas($2, $1)`,
          [vinculoId, encontros],
        )
      ).rows[0]
      return {
        encontros: lista.map((e) => ({
          eventoId: e.evento_id,
          titulo: e.titulo,
          inicio: e.inicio,
          presente: e.presente,
        })),
        presencas: resumo?.presencas ?? 0,
        // Os encontros que contam para ela (o mesmo número que a lista mostra na linha dela).
        encontrosConsiderados: lista.length,
        ultimaPresenca: resumo?.ultima_presenca ?? null,
        sumida: resumo?.sumida ?? false,
      }
    })
  })

  // ---------------------------------------------------------------- resumo do mês

  app.get(`${base}/resumo`, naCom, async (pedido) => {
    exigir(pedido, 'resumo', 'ver')
    const q = validar(
      z.object({
        mes: z
          .string()
          .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês no formato AAAA-MM.')
          .optional(),
      }),
      pedido.query ?? {},
    )
    return tx(pedido, async (c) => {
      // "Este mês", "o mês passado" e o mês em que a comunidade foi criada, no fuso dela (o
      // padrão é America/Sao_Paulo). Comunidade criada este mês: o padrão é este mês, porque o
      // anterior ainda não existia para ela.
      const meses = (
        await c.query<{ atual: string; anterior: string; primeiro: string }>(
          `select to_char(now() at time zone fuso, 'YYYY-MM') as atual,
                  to_char((now() at time zone fuso) - interval '1 month', 'YYYY-MM') as anterior,
                  to_char(criado_em at time zone fuso, 'YYYY-MM') as primeiro
             from uj.comunidades where id = $1`,
          [pedido.comunidade!.id],
        )
      ).rows[0]
      if (!meses) throw NAO_ENCONTRADO()
      const mes = q.mes ?? (meses.anterior < meses.primeiro ? meses.primeiro : meses.anterior)
      if (mes > meses.atual) {
        throw new ErroHttp('mes_futuro', 400, 'Escolha este mês ou um mês que já passou.')
      }
      if (mes < meses.primeiro) {
        throw new ErroHttp(
          'mes_antes_da_comunidade',
          400,
          'Escolha um mês a partir de quando a comunidade começou no app.',
        )
      }
      const numeros = (
        await c.query<{ r: Record<string, unknown> }>('select uj.resumo_do_mes($1::date) as r', [
          `${mes}-01`,
        ])
      ).rows[0]!.r
      return { mes, ...numeros }
    })
  })
}
