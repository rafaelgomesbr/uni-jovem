import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import {
  podeVerPedidoDeOracao,
  QUEM_VE_O_PEDIDO,
  TIPOS_DE_ORACAO,
  VISIBILIDADE_PADRAO_DE_ORACAO,
  VISIBILIDADES_DE_ORACAO,
  type TipoDeOracao,
  type VisibilidadeDeOracao,
} from '@uj/dominio'
import { cifrar, decifrar } from '../autenticacao/cripto.ts'
import type { Config } from '../config.ts'
import { ErroHttp, NAO_ENCONTRADO, traduzirErroDoBanco, validar } from '../http.ts'
import {
  auditar,
  exigir,
  idDoCaminho,
  naComunidade,
  comLimiteDeEscrita,
  ESCRITAS_POR_HORA,
} from './contexto.ts'

/**
 * Pedidos de oração (F15) e agradecimentos (D121): a mesma rota, o mesmo dado, as mesmas garantias.
 *
 * Garantias (plano, seção 9):
 * - O texto é cifrado aqui (AES-256-GCM, ORACAO_CHAVE, dado autenticado
 *   `oracao:<id>`) e nunca chega em claro ao banco, à auditoria, ao log de
 *   mudanças nem ao log do servidor. Nada nesta rota registra o corpo.
 * - Quem lê é decidido pela RLS de `uj.pedidos_oracao` e, de novo aqui, por
 *   `podeVerPedidoDeOracao`. Ser admin ou Criador não abre pedido de ninguém.
 * - Sem armazenamento offline e sem notificação com conteúdo.
 * - Anônimo (D55, mesma regra das sugestões): `uj_api` nem lê `autor_conta_id`.
 *   A autoria chega por `autor_publico` (nula no anônimo) e "é meu?" por
 *   `uj.meus_pedidos_de_oracao()`. Para todos, exceto a autora, o pedido
 *   anônimo sai com `autorNome: null`; ninguém mais descobre quem escreveu.
 *
 * Limite honesto (L02): não é ponta a ponta; quem opera o servidor e tem a
 * chave consegue decifrar.
 */

const visibilidade = z.enum(VISIBILIDADES_DE_ORACAO)
const textoDoPedido = z
  .string()
  .trim()
  .min(1, 'Escreva o que você quer publicar.')
  .max(2000, 'O texto pode ter até 2.000 caracteres.')

interface LinhaDoPedido {
  id: string
  tipo: TipoDeOracao
  minha: boolean
  textoCifrado: Buffer
  visibilidade: VisibilidadeDeOracao
  anonimo: boolean
  autorNome: string | null
  respondidoEm: Date | null
  criadoEm: Date
  atualizadoEm: Date
  versao: number
  orandoTotal: number
  euEstouOrando: boolean
  orando: string[]
}

// Nomes saem de pessoas_da_comunidade (uj_api não lê `contas` de terceiros).
// Quem a pessoa bloqueou (D35) some também da lista de quem está orando; o
// pedido dela a RLS já esconde (o anônimo não, para não revelar a autoria).
// O nome da autora: o próprio para quem escreveu; `autor_publico` para os
// demais, que é nulo no pedido anônimo (D55).
const CONSULTA = `
  with pessoas as materialized (
    select conta_id, nome from uj.pessoas_da_comunidade()
     where estado = 'ativo' and not (conta_id = any (uj.contas_bloqueadas_no_contexto()))
  ),
  meus as materialized (select uj.meus_pedidos_de_oracao() as id),
  eu as materialized (select nome from uj.pessoas_da_comunidade() where conta_id = $2)
  select p.id, p.tipo, p.id in (select id from meus) as minha, p.texto_cifrado as "textoCifrado",
         p.visibilidade, p.anonimo,
         case when p.id in (select id from meus) then (select nome from eu) else a.nome end
           as "autorNome",
         p.respondido_em as "respondidoEm",
         p.criado_em as "criadoEm", p.atualizado_em as "atualizadoEm", p.versao,
         (select count(*)::int from uj.intercessoes i where i.pedido_id = p.id) as "orandoTotal",
         exists (select 1 from uj.intercessoes i where i.pedido_id = p.id and i.conta_id = $2)
           as "euEstouOrando",
         coalesce((select array_agg(x.nome order by x.nome)
                     from uj.intercessoes i join pessoas x on x.conta_id = i.conta_id
                    where i.pedido_id = p.id), '{}') as orando
    from uj.pedidos_oracao p
    left join pessoas a on a.conta_id = p.autor_publico
   where p.comunidade_id = $1`

function conflito(atual: unknown): ErroHttp & { atual?: unknown } {
  const e = new ErroHttp(
    'conflito',
    409,
    'Este pedido mudou enquanto você editava. Confira a versão atual antes de salvar de novo.',
  ) as ErroHttp & { atual?: unknown }
  e.atual = atual
  return e
}

export function registrarRotasDeOracao(
  app: FastifyInstance,
  d: { api: pg.Pool; config: Config },
): void {
  const { api } = d
  const chave = Buffer.from(d.config.ORACAO_CHAVE, 'base64')
  const naCom = { preHandler: app.comComunidade }
  const escrita = comLimiteDeEscrita(app, ESCRITAS_POR_HORA.oracao)
  const base = '/api/v1/c/:comunidadeId/oracao'
  const tx = <T>(pedido: FastifyRequest, trabalho: (c: pg.PoolClient) => Promise<T>) =>
    naComunidade(api, pedido, async (c) => {
      try {
        return await trabalho(c)
      } catch (e) {
        if (e instanceof ErroHttp) throw e
        traduzirErroDoBanco(e)
      }
    })

  /** Segunda camada: mesmo que a RLS falhasse, a regra do domínio filtra de novo. */
  function visivel(pedido: FastifyRequest, linha: LinhaDoPedido): boolean {
    const c = pedido.comunidade!
    const contaId = pedido.sessao!.contaId
    // A API não sabe a autoria de pedido alheio (D55): basta saber se é da própria pessoa.
    return podeVerPedidoDeOracao(
      { autorContaId: linha.minha ? contaId : '', visibilidade: linha.visibilidade },
      { contaId, papel: c.papel, designacoes: c.designacoes },
    )
  }

  function apresentar(pedido: FastifyRequest, linha: LinhaDoPedido) {
    let texto: string | null
    try {
      texto = decifrar(chave, linha.textoCifrado, `oracao:${linha.id}`)
    } catch {
      // Texto adulterado ou chave trocada: o pedido aparece sem o texto, sem derrubar a lista.
      texto = null
    }
    return {
      id: linha.id,
      tipo: linha.tipo,
      texto,
      visibilidade: linha.visibilidade,
      quemVe: QUEM_VE_O_PEDIDO[linha.visibilidade],
      minha: linha.minha,
      anonimo: linha.anonimo,
      // Anônimo e de outra pessoa: nulo para todos, inclusive equipe e liderança.
      autorNome: linha.anonimo && !linha.minha ? null : linha.autorNome,
      respondidoEm: linha.respondidoEm,
      criadoEm: linha.criadoEm,
      atualizadoEm: linha.atualizadoEm,
      versao: linha.versao,
      orando: {
        total: linha.orandoTotal,
        euEstouOrando: linha.euEstouOrando,
        pessoas: linha.orando,
      },
    }
  }

  async function lerPedido(c: pg.PoolClient, pedido: FastifyRequest, pedidoId: string) {
    const { rows } = await c.query<LinhaDoPedido>(`${CONSULTA} and p.id = $3`, [
      pedido.comunidade!.id,
      pedido.sessao!.contaId,
      pedidoId,
    ])
    const linha = rows[0]
    if (!linha || !visivel(pedido, linha)) throw NAO_ENCONTRADO()
    return linha
  }

  /** O pedido é visível (senão 404) e é da própria pessoa (senão 403 da matriz). */
  async function lerMeuPedido(
    c: pg.PoolClient,
    pedido: FastifyRequest,
    pedidoId: string,
    acao: 'editar' | 'excluir' | 'mudar_visibilidade' | 'marcar_respondido',
  ) {
    const linha = await lerPedido(c, pedido, pedidoId)
    exigir(pedido, 'pedido_oracao', acao, { proprio: linha.minha })
    return linha
  }

  app.get(base, naCom, async (pedido) => {
    exigir(pedido, 'comunidade', 'ler')
    const q = validar(
      z.object({
        filtro: z.enum(['todos', 'meus', 'outros']).default('todos'),
        respondidos: z.enum(['incluir', 'ocultar', 'somente']).default('incluir'),
        tipo: z.enum(['todos', ...TIPOS_DE_ORACAO]).default('todos'),
      }),
      pedido.query,
    )
    return tx(pedido, async (c) => {
      const { rows } = await c.query<LinhaDoPedido>(
        `${CONSULTA}
           and ($3 = 'todos' or ($3 = 'meus') = (p.id in (select id from meus)))
           and ($4 = 'incluir' or ($4 = 'somente') = (p.respondido_em is not null))
           and ($5 = 'todos' or p.tipo = $5)
         order by p.respondido_em is not null, p.criado_em desc
         limit 200`,
        [pedido.comunidade!.id, pedido.sessao!.contaId, q.filtro, q.respondidos, q.tipo],
      )
      return {
        pedidos: rows.filter((r) => visivel(pedido, r)).map((r) => apresentar(pedido, r)),
      }
    })
  })

  app.post(base, escrita, async (pedido) => {
    exigir(pedido, 'pedido_oracao', 'criar')
    const p = validar(
      z.object({
        tipo: z.enum(TIPOS_DE_ORACAO).default('pedido'),
        texto: textoDoPedido,
        visibilidade: visibilidade.default(VISIBILIDADE_PADRAO_DE_ORACAO),
        anonimo: z.boolean().default(false),
      }),
      pedido.body,
    )
    const id = randomUUID()
    return tx(pedido, async (c) => {
      const { rows } = await c.query<{ versao: number; criadoEm: Date }>(
        `insert into uj.pedidos_oracao (id, comunidade_id, texto_cifrado, visibilidade, anonimo,
                                        tipo)
         values ($1, $2, $3, $4, $5, $6) returning versao, criado_em as "criadoEm"`,
        [
          id,
          pedido.comunidade!.id,
          cifrar(chave, p.texto, `oracao:${id}`),
          p.visibilidade,
          p.anonimo,
          p.tipo,
        ],
      )
      await auditar(
        c,
        pedido,
        'oracao.criado',
        { tipo: 'pedido_oracao', id },
        { tipo: p.tipo, visibilidade: p.visibilidade, anonimo: p.anonimo },
      )
      return {
        id,
        tipo: p.tipo,
        visibilidade: p.visibilidade,
        anonimo: p.anonimo,
        quemVe: QUEM_VE_O_PEDIDO[p.visibilidade],
        versao: rows[0]!.versao,
        criadoEm: rows[0]!.criadoEm,
      }
    })
  })

  app.get(`${base}/:pedidoId`, naCom, async (pedido) => {
    exigir(pedido, 'comunidade', 'ler')
    const pedidoId = idDoCaminho(pedido, 'pedidoId')
    return tx(pedido, async (c) => apresentar(pedido, await lerPedido(c, pedido, pedidoId)))
  })

  /**
   * Editar o texto e/ou o anonimato (só a autora: a matriz e a RLS). A
   * visibilidade muda só pela rota própria, de forma explícita.
   */
  app.patch(`${base}/:pedidoId`, escrita, async (pedido) => {
    const pedidoId = idDoCaminho(pedido, 'pedidoId')
    const p = validar(
      z
        .object({
          texto: textoDoPedido.optional(),
          anonimo: z.boolean().optional(),
          versao: z.number().int().min(1).optional(),
        })
        .refine((v) => v.texto !== undefined || v.anonimo !== undefined, {
          message: 'Diga o que mudar: o texto ou o anonimato.',
        }),
      pedido.body,
    )
    return tx(pedido, async (c) => {
      const atual = await lerMeuPedido(c, pedido, pedidoId, 'editar')
      if (p.versao !== undefined && p.versao !== atual.versao) {
        throw conflito({ versao: atual.versao })
      }
      const anonimo = p.anonimo ?? atual.anonimo
      const { rows } = await c.query<{ versao: number }>(
        `update uj.pedidos_oracao
            set texto_cifrado = coalesce($3, texto_cifrado), anonimo = $5
          where id = $1 and comunidade_id = $2 and versao = $4 returning versao`,
        [
          pedidoId,
          pedido.comunidade!.id,
          p.texto === undefined ? null : cifrar(chave, p.texto, `oracao:${pedidoId}`),
          atual.versao,
          anonimo,
        ],
      )
      if (!rows[0]) throw conflito({ versao: atual.versao })
      if (p.texto !== undefined) {
        await auditar(c, pedido, 'oracao.editado', { tipo: 'pedido_oracao', id: pedidoId })
      }
      if (anonimo !== atual.anonimo) {
        await auditar(
          c,
          pedido,
          'oracao.anonimato_alterado',
          { tipo: 'pedido_oracao', id: pedidoId },
          { anonimo },
        )
      }
      return { id: pedidoId, versao: rows[0].versao, anonimo }
    })
  })

  /**
   * Mudança explícita de público: o app manda o público que a pessoa VIU (`de`)
   * e o novo (`para`). Se outra tela já tinha mudado, 409 em vez de mudar às cegas.
   */
  app.put(`${base}/:pedidoId/visibilidade`, escrita, async (pedido) => {
    const pedidoId = idDoCaminho(pedido, 'pedidoId')
    const p = validar(z.object({ de: visibilidade, para: visibilidade }), pedido.body)
    return tx(pedido, async (c) => {
      const atual = await lerMeuPedido(c, pedido, pedidoId, 'mudar_visibilidade')
      if (atual.visibilidade !== p.de) {
        const e = new ErroHttp(
          'visibilidade_mudou',
          409,
          'Quem vê este pedido já tinha sido alterado. Confira antes de mudar de novo.',
        ) as ErroHttp & { atual?: unknown }
        e.atual = { visibilidade: atual.visibilidade, quemVe: QUEM_VE_O_PEDIDO[atual.visibilidade] }
        throw e
      }
      let versao = atual.versao
      if (p.de !== p.para) {
        const { rows } = await c.query<{ versao: number }>(
          `update uj.pedidos_oracao set visibilidade = $3
            where id = $1 and comunidade_id = $2 returning versao`,
          [pedidoId, pedido.comunidade!.id, p.para],
        )
        versao = rows[0]!.versao
        await auditar(
          c,
          pedido,
          'oracao.visibilidade_alterada',
          { tipo: 'pedido_oracao', id: pedidoId },
          { de: p.de, para: p.para },
        )
      }
      return { id: pedidoId, visibilidade: p.para, quemVe: QUEM_VE_O_PEDIDO[p.para], versao }
    })
  })

  app.post(`${base}/:pedidoId/respondido`, escrita, async (pedido) => {
    const pedidoId = idDoCaminho(pedido, 'pedidoId')
    const p = validar(z.object({ respondido: z.boolean() }), pedido.body)
    return tx(pedido, async (c) => {
      const atual = await lerMeuPedido(c, pedido, pedidoId, 'marcar_respondido')
      if (atual.tipo === 'agradecimento') {
        throw new ErroHttp(
          'sem_resposta',
          400,
          'Um agradecimento não precisa ser marcado como respondido.',
        )
      }
      const { rows } = await c.query<{ respondidoEm: Date | null; versao: number }>(
        `update uj.pedidos_oracao
            set respondido_em = case when $3 then coalesce(respondido_em, now()) end
          where id = $1 and comunidade_id = $2
          returning respondido_em as "respondidoEm", versao`,
        [pedidoId, pedido.comunidade!.id, p.respondido],
      )
      await auditar(
        c,
        pedido,
        'oracao.respondido',
        { tipo: 'pedido_oracao', id: pedidoId },
        { respondido: p.respondido },
      )
      return { id: pedidoId, ...rows[0]! }
    })
  })

  async function contagem(c: pg.PoolClient, pedidoId: string) {
    const { rows } = await c.query<{ total: number }>(
      'select count(*)::int as total from uj.intercessoes where pedido_id = $1',
      [pedidoId],
    )
    return rows[0]!.total
  }

  app.post(`${base}/:pedidoId/orando`, escrita, async (pedido) => {
    exigir(pedido, 'pedido_oracao', 'orar')
    const pedidoId = idDoCaminho(pedido, 'pedidoId')
    return tx(pedido, async (c) => {
      await lerPedido(c, pedido, pedidoId)
      await c.query(
        `insert into uj.intercessoes (comunidade_id, pedido_id) values ($1, $2)
         on conflict (pedido_id, conta_id) do nothing`,
        [pedido.comunidade!.id, pedidoId],
      )
      return { euEstouOrando: true, total: await contagem(c, pedidoId) }
    })
  })

  app.delete(`${base}/:pedidoId/orando`, escrita, async (pedido) => {
    exigir(pedido, 'pedido_oracao', 'orar')
    const pedidoId = idDoCaminho(pedido, 'pedidoId')
    return tx(pedido, async (c) => {
      await lerPedido(c, pedido, pedidoId)
      await c.query(
        'delete from uj.intercessoes where pedido_id = $1 and comunidade_id = $2 and conta_id = $3',
        [pedidoId, pedido.comunidade!.id, pedido.sessao!.contaId],
      )
      return { euEstouOrando: false, total: await contagem(c, pedidoId) }
    })
  })

  app.delete(`${base}/:pedidoId`, escrita, async (pedido) => {
    const pedidoId = idDoCaminho(pedido, 'pedidoId')
    return tx(pedido, async (c) => {
      await lerMeuPedido(c, pedido, pedidoId, 'excluir')
      const r = await c.query(
        'delete from uj.pedidos_oracao where id = $1 and comunidade_id = $2',
        [pedidoId, pedido.comunidade!.id],
      )
      if (!r.rowCount) throw NAO_ENCONTRADO()
      await auditar(c, pedido, 'oracao.excluido', { tipo: 'pedido_oracao', id: pedidoId })
      return { ok: true }
    })
  })
}
