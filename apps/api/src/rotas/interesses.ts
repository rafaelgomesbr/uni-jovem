import type { FastifyInstance, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import {
  areasEmOrdem,
  IDS_DAS_AREAS_DE_INTERESSE,
  LIMITE_DO_RECADO_DE_INTERESSE,
} from '@uj/dominio'
import { traduzirErroDoBanco, validar } from '../http.ts'
import { avatarDaLinha } from './comunidades.ts'
import { exigir, naComunidade } from './contexto.ts'

/**
 * "Tenho interesse" (D85): cada pessoa marca as áreas da igreja em que gostaria
 * de servir; organizador e admin veem quem quer ajudar em quê. A RLS de
 * `uj.interesses` (0032) é a segunda camada: membro lê e grava só a própria linha.
 */
export function registrarRotasDeInteresses(app: FastifyInstance, api: pg.Pool): void {
  const naCom = { preHandler: app.comComunidade }
  const base = '/api/v1/c/:comunidadeId'
  const tx = <T>(pedido: FastifyRequest, trabalho: (c: pg.PoolClient) => Promise<T>) =>
    naComunidade(api, pedido, async (c) => {
      try {
        return await trabalho(c)
      } catch (e) {
        traduzirErroDoBanco(e)
      }
    })

  app.get(`${base}/interesses/meus`, naCom, async (pedido) => {
    exigir(pedido, 'interesse', 'ler', { proprio: true })
    return tx(pedido, async (c) => {
      const { rows } = await c.query<{
        areas: string[]
        observacao: string | null
        atualizado_em: Date
      }>(
        `select areas, observacao, atualizado_em from uj.interesses
          where comunidade_id = $1 and vinculo_id = (select uj.vinculo_da_conta_no_contexto())`,
        [pedido.comunidade!.id],
      )
      const linha = rows[0]
      return {
        areas: linha ? areasEmOrdem(linha.areas) : [],
        observacao: linha?.observacao ?? null,
        atualizadoEm: linha?.atualizado_em ?? null,
      }
    })
  })

  app.put(`${base}/interesses/meus`, naCom, async (pedido) => {
    exigir(pedido, 'interesse', 'informar', { proprio: true })
    const corpo = validar(
      z.object({
        areas: z.array(z.enum(IDS_DAS_AREAS_DE_INTERESSE)).max(IDS_DAS_AREAS_DE_INTERESSE.length),
        observacao: z.string().trim().max(LIMITE_DO_RECADO_DE_INTERESSE).nullish(),
      }),
      pedido.body,
    )
    const areas = areasEmOrdem(corpo.areas)
    const observacao = corpo.observacao ? corpo.observacao : null
    return tx(pedido, async (c) => {
      if (areas.length === 0 && !observacao) {
        // Nada marcado: a linha some, para a pessoa não aparecer na lista da liderança.
        await c.query(
          `delete from uj.interesses
            where comunidade_id = $1 and vinculo_id = (select uj.vinculo_da_conta_no_contexto())`,
          [pedido.comunidade!.id],
        )
      } else {
        await c.query(
          `insert into uj.interesses (comunidade_id, vinculo_id, areas, observacao)
           values ($1, (select uj.vinculo_da_conta_no_contexto()), $2, $3)
           on conflict (vinculo_id) do update set areas = excluded.areas,
              observacao = excluded.observacao`,
          [pedido.comunidade!.id, areas, observacao],
        )
      }
      return { areas, observacao }
    })
  })

  app.get(`${base}/interesses`, naCom, async (pedido) => {
    exigir(pedido, 'interesse', 'ler')
    return tx(pedido, async (c) => {
      // Só vínculos ativos aparecem (quem saiu já teve a linha apagada pelo gatilho de 0032).
      const { rows } = await c.query<{
        vinculoId: string
        nome: string
        areas: string[]
        observacao: string | null
        atualizadoEm: Date
        avatar_icone: string | null
        avatar_cor: string | null
        foto_versao: string | null
      }>(
        `select p.vinculo_id as "vinculoId", p.nome, i.areas, i.observacao,
                i.atualizado_em as "atualizadoEm", p.avatar_icone, p.avatar_cor, p.foto_versao
           from uj.interesses i
           join uj.pessoas_da_comunidade() p on p.vinculo_id = i.vinculo_id
          where i.comunidade_id = $1 and p.estado = 'ativo'
          order by p.nome`,
        [pedido.comunidade!.id],
      )
      return {
        pessoas: rows.map(({ avatar_icone, avatar_cor, foto_versao, areas, ...pessoa }) => ({
          ...pessoa,
          areas: areasEmOrdem(areas),
          avatar: avatarDaLinha({ avatar_icone, avatar_cor }),
          temFoto: foto_versao !== null,
          fotoVersao: foto_versao,
        })),
      }
    })
  })
}
