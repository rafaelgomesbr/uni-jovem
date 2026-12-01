import type { FastifyInstance } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import type { Config } from '../config.ts'
import { ErroHttp, NAO_ENCONTRADO, traduzirErroDoBanco, validar } from '../http.ts'
import { VALIDADE_MAXIMA_CONVITE_DIAS, criarConvite, linkDoConvite } from './comunidades.ts'
import {
  auditar,
  exigirEmAlgumMinisterio,
  exigirNoEncontro,
  idDoCaminho,
  naComunidade,
  podeEmTodos,
} from './contexto.ts'

/**
 * Encontro em rascunho, cancelado, encerrado ou que já terminou não ganha convite: o rascunho
 * ninguém vê (o título iria para uma página pública), e o resto não tem mais para que convocar.
 */
export const ENCONTRO_INDISPONIVEL_PARA_CONVITE = () =>
  new ErroHttp(
    'encontro_indisponivel',
    409,
    'Só dá para convidar para um encontro publicado que ainda não aconteceu.',
  )

/**
 * Convocar quem ainda não tem o app (ADR 0012, D101, migração 0042): o link de convite de uma
 * pessoa só, para este encontro e esta função. Quem abre o link instala o app, cria a conta e já
 * fica convocado (e entra na comunidade como membro, se ainda não era dela). A permissão é a de
 * convocar (`escala.atribuir`): a organização em qualquer encontro, o líder nos do ministério que
 * lidera. O token aparece só nesta resposta; o banco guarda o HMAC, e a RLS confere o mesmo.
 */
export function registrarRotasDeConvitesDeConvocacao(
  app: FastifyInstance,
  api: pg.Pool,
  config: Config,
): void {
  const naCom = { preHandler: app.comComunidade }

  app.post(
    '/api/v1/c/:comunidadeId/eventos/:eventoId/convites-de-convocacao',
    naCom,
    async (pedido) => {
      exigirEmAlgumMinisterio(pedido, 'escala', 'atribuir')
      const eventoId = idDoCaminho(pedido, 'eventoId')
      const corpo = validar(
        z.object({ funcao: z.string().trim().min(2).max(60) }).strict(),
        pedido.body ?? {},
      )
      const convite = await naComunidade(api, pedido, async (c) => {
        try {
          // Encontro de outra comunidade, inexistente ou de outro ministério: 404 ou 403, como
          // em toda rota de encontro.
          await exigirNoEncontro(c, pedido, 'escala', 'atribuir', eventoId)
          const { rows } = await c.query<{ aberto: boolean }>(
            `select status in ('publicado', 'adiado')
                    and inicio + make_interval(mins => duracao_min) > now() as aberto
               from uj.eventos where id = $1 and comunidade_id = $2`,
            [eventoId, pedido.comunidade!.id],
          )
          if (!rows[0]) throw NAO_ENCONTRADO()
          if (!rows[0].aberto) throw ENCONTRO_INDISPONIVEL_PARA_CONVITE()
          const novo = await criarConvite(c, config, {
            comunidadeId: pedido.comunidade!.id,
            papel: 'membro',
            email: null,
            validadeDias: VALIDADE_MAXIMA_CONVITE_DIAS,
            criadoPor: pedido.sessao!.contaId,
            convocacao: { eventoId, funcao: corpo.funcao },
            usosMaximos: 1,
          })
          // A função vai para a auditoria; o token, nunca.
          await auditar(
            c,
            pedido,
            'convite.criado',
            { tipo: 'convite', id: novo.id },
            { eventoId, funcao: corpo.funcao, convocacao: true },
          )
          return novo
        } catch (e) {
          if (e instanceof ErroHttp) throw e
          const codigo = (e as { code?: string }).code
          if (codigo === 'UJ113') throw ENCONTRO_INDISPONIVEL_PARA_CONVITE()
          if (codigo === '23503') throw NAO_ENCONTRADO()
          traduzirErroDoBanco(e)
        }
      })
      return {
        id: convite.id,
        link: linkDoConvite(config, convite.token),
        expiraEm: convite.expiraEm,
      }
    },
  )

  /**
   * Cancelar o link (revisão de 01/12/2026): quem mandou para a pessoa errada não precisa esperar
   * o encontro passar nem pedir à administração. A organização cancela qualquer link de
   * convocação do encontro; o líder, só os que ele criou nos encontros do ministério que lidera.
   * Convite de outra pessoa, de outro encontro, de outra comunidade ou já cancelado: 404 (nunca
   * 403, para não confirmar que existe). A RLS (0042) confere o mesmo.
   */
  app.delete(
    '/api/v1/c/:comunidadeId/eventos/:eventoId/convites-de-convocacao/:conviteId',
    naCom,
    async (pedido) => {
      exigirEmAlgumMinisterio(pedido, 'escala', 'atribuir')
      const eventoId = idDoCaminho(pedido, 'eventoId')
      const conviteId = idDoCaminho(pedido, 'conviteId')
      return naComunidade(api, pedido, async (c) => {
        await exigirNoEncontro(c, pedido, 'escala', 'atribuir', eventoId)
        const { rowCount } = await c.query(
          `update uj.convites set revogado_em = now()
            where id = $1 and comunidade_id = $2 and evento_id = $3 and revogado_em is null
              and ($4 or criado_por = $5)`,
          [
            conviteId,
            pedido.comunidade!.id,
            eventoId,
            podeEmTodos(pedido, 'escala', 'atribuir'),
            pedido.sessao!.contaId,
          ],
        )
        if (!rowCount) throw NAO_ENCONTRADO()
        await auditar(
          c,
          pedido,
          'convite.revogado',
          { tipo: 'convite', id: conviteId },
          { eventoId, convocacao: true },
        )
        return { ok: true }
      })
    },
  )
}
