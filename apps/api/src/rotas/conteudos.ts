import type { FastifyInstance, FastifyRequest } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import {
  conferirLinkDeMusica,
  MAXIMO_DE_LINKS_DA_MUSICA,
  MAXIMO_DO_NOME_DO_LINK,
  nomeDoTom,
} from '@uj/dominio'
import { ErroHttp, NAO_ENCONTRADO, traduzirErroDoBanco, validar } from '../http.ts'
import { auditar, exigir, exigirEmAlgumMinisterio, idDoCaminho, naComunidade } from './contexto.ts'
import { podeAnexarPdf, RESUMO_DO_PDF, TEM_PDF } from './musica-pdf.ts'

/**
 * Conteúdos da comunidade (F15): músicas (com quem toca), músicos,
 * palestrantes e dinâmicas. Membro lê; organizador para cima cadastra, edita
 * e exclui. Cada tipo tem rotas próprias (literais), geradas da tabela abaixo:
 * as colunas vêm de listas fixas, nunca do pedido.
 */

const texto = (max: number) => z.string().trim().max(max)
/**
 * Link do Google Drive ou do YouTube (D80): a regra é a de `packages/dominio` (só https, só esses
 * endereços, sem usuário e senha, sem javascript: nem data:), e o banco confere de novo (0031).
 * A mensagem de recusa já vem em palavras.
 */
const link = z
  .string()
  .trim()
  .superRefine((v, ctx) => {
    const r = conferirLinkDeMusica(v)
    if (!r.ok) ctx.addIssue({ code: 'custom', message: r.motivo })
  })

// eslint-disable-next-line no-control-regex
const COM_CONTROLE = new RegExp('[\\u0000-\\u001f\\u007f-\\u009f]')

/** Até 3 links, cada um com o nome opcional. O nome vazio some; o resto do corpo é ignorado. */
const links = z
  .array(
    z.object({
      url: link,
      rotulo: z
        .string()
        .trim()
        .max(
          MAXIMO_DO_NOME_DO_LINK,
          `O nome do link pode ter até ${MAXIMO_DO_NOME_DO_LINK} letras.`,
        )
        .refine(
          (v) => !COM_CONTROLE.test(v),
          'O nome do link tem um caractere que não dá para usar.',
        )
        .nullish()
        .transform((v) => (v ? v : undefined)),
    }),
    'Os links vão como uma lista.',
  )
  .max(MAXIMO_DE_LINKS_DA_MUSICA, `Use até ${MAXIMO_DE_LINKS_DA_MUSICA} links por música.`)
  .transform((lista) =>
    lista.map((l) => (l.rotulo === undefined ? { url: l.url } : { url: l.url, rotulo: l.rotulo })),
  )

/** Tom no formato do app (G, Am, F#m, Bb); vazio apaga. Aceita ♯ e ♭ e devolve ASCII. */
const tom = z
  .string()
  .trim()
  .max(12)
  .refine((v) => v === '' || nomeDoTom(v) !== null, 'Use um tom como G, Am ou F#m.')
  .transform((v) => (v === '' ? null : nomeDoTom(v)))

const MENSAGEM_DE_DIREITOS =
  'Confirme que a sua comunidade pode usar esta letra e esta cifra antes de salvar.'

interface TipoDeConteudo {
  caminho: string
  tabela: string
  parametro: string
  /** campo da API → coluna */
  colunas: Record<string, string>
  /** Colunas `jsonb`: o valor vai como texto JSON (o `pg` serializaria a lista como array do Postgres). */
  jsonb?: readonly string[]
  /** Colunas longas que não vão na lista (só no detalhe). */
  soNoDetalhe: string[]
  /** Colunas calculadas que entram na lista e no detalhe (sem o texto longo). */
  calculadas?: string[]
  /** Campos só de edição (arquivar, desativar). */
  soNaEdicao: Record<string, z.ZodType>
  criar: z.ZodObject
  ordem: string
}

const TIPOS: TipoDeConteudo[] = [
  {
    caminho: 'musicas',
    tabela: 'musicas',
    parametro: 'musicaId',
    colunas: {
      titulo: 'titulo',
      artista: 'artista',
      tom: 'tom',
      link: 'link',
      links: 'links',
      cifra: 'cifra',
      andamentoBpm: 'andamento_bpm',
      duracaoSeg: 'duracao_seg',
      observacoes: 'observacoes',
      arquivada: 'arquivada',
    },
    jsonb: ['links'],
    soNoDetalhe: ['cifra'],
    // A lista mostra o selo "Sem cifra" sem trazer o texto da cifra, e o selo "PDF" sem trazer os
    // bytes do arquivo (D76): só o resumo (nome, tamanho e a versão, que é o SHA-256 em hexadecimal).
    calculadas: [
      `(cifra is not null and btrim(cifra) <> '') as "temCifra"`,
      RESUMO_DO_PDF('musicas.id'),
      TEM_PDF('musicas.id'),
    ],
    soNaEdicao: { arquivada: z.boolean().optional() },
    criar: z.object({
      titulo: z.string().trim().min(1, 'Informe o título da música.').max(120),
      artista: texto(120).nullish(),
      tom: tom.nullish(),
      // O link antigo (um só) segue aceito, mas só com a mesma regra dos `links` (D80).
      link: link.nullish(),
      links: links.nullish(),
      cifra: texto(20000).nullish(),
      andamentoBpm: z.number().int().min(30).max(300).nullish(),
      duracaoSeg: z.number().int().min(10).max(3600).nullish(),
      observacoes: texto(2000).nullish(),
      // Confirmação do aviso de direitos: pedida quando a cifra é nova ou mudou. Não é coluna.
      direitosConfirmados: z.boolean().optional(),
    }),
    ordem: 'arquivada, titulo',
  },
  {
    caminho: 'musicos',
    tabela: 'musicos',
    parametro: 'musicoId',
    colunas: {
      nome: 'nome',
      instrumentos: 'instrumentos',
      vinculoId: 'vinculo_id',
      observacoes: 'observacoes',
      ativo: 'ativo',
    },
    soNoDetalhe: [],
    soNaEdicao: { ativo: z.boolean().optional() },
    criar: z.object({
      nome: z.string().trim().min(2, 'Informe o nome.').max(120),
      instrumentos: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
      vinculoId: z.uuid().nullish(),
      observacoes: texto(2000).nullish(),
    }),
    ordem: 'ativo desc, nome',
  },
  {
    caminho: 'palestrantes',
    tabela: 'palestrantes',
    parametro: 'palestranteId',
    colunas: {
      nome: 'nome',
      temas: 'temas',
      origem: 'origem',
      vinculoId: 'vinculo_id',
      observacoes: 'observacoes',
      ativo: 'ativo',
    },
    soNoDetalhe: [],
    soNaEdicao: { ativo: z.boolean().optional() },
    criar: z.object({
      nome: z.string().trim().min(2, 'Informe o nome.').max(120),
      temas: texto(500).nullish(),
      origem: texto(120).nullish(),
      vinculoId: z.uuid().nullish(),
      observacoes: texto(2000).nullish(),
    }),
    ordem: 'ativo desc, nome',
  },
  {
    caminho: 'dinamicas',
    tabela: 'dinamicas',
    parametro: 'dinamicaId',
    colunas: {
      titulo: 'titulo',
      objetivo: 'objetivo',
      instrucoes: 'instrucoes',
      duracaoMin: 'duracao_min',
      materiais: 'materiais',
      arquivada: 'arquivada',
    },
    soNoDetalhe: ['instrucoes'],
    soNaEdicao: { arquivada: z.boolean().optional() },
    criar: z.object({
      titulo: z.string().trim().min(2, 'Dê um título à dinâmica.').max(120),
      objetivo: texto(500).nullish(),
      instrucoes: texto(10000).nullish(),
      duracaoMin: z.number().int().min(1).max(600).nullish(),
      materiais: texto(2000).nullish(),
    }),
    ordem: 'arquivada, titulo',
  },
]

const temTexto = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

const direitosNaoConfirmados = () =>
  new ErroHttp('direitos_nao_confirmados', 400, MENSAGEM_DE_DIREITOS)

/** Segunda camada: o banco recusou um link fora da regra (gatilho UJ103 de 0031). */
export const LINK_FORA_DA_REGRA = () =>
  new ErroHttp(
    'link_invalido',
    400,
    'Só dá para usar links do Google Drive ou do YouTube, que comecem com https://.',
  )

/** Traduz o que só o banco sabe (link fora da regra) e deixa o resto para o tradutor comum. */
export function traduzirErroDeConteudo(e: unknown): never {
  if (e instanceof ErroHttp) throw e
  if ((e as { code?: string }).code === 'UJ103') throw LINK_FORA_DA_REGRA()
  traduzirErroDoBanco(e)
}

/** O valor de uma coluna como o `pg` precisa: lista `jsonb` vai como texto JSON, vazio vira nulo. */
function paraOBanco(t: TipoDeConteudo, campo: string, valor: unknown): unknown {
  if (t.jsonb?.includes(campo)) return JSON.stringify(valor ?? [])
  return valor ?? null
}

const marcaDoTipo = (t: TipoDeConteudo, campo: string) =>
  t.jsonb?.includes(campo) ? '::jsonb' : ''

/**
 * Cria um conteúdo na comunidade do pedido, dentro da transação `c`. Música com cifra exige o aviso
 * de direitos confirmado (e fica registrado). Usada pela rota de criar e pela "música nova direto
 * no repertório" (`repertorio.ts`): uma regra só.
 */
export async function inserirConteudo(
  c: pg.PoolClient,
  pedido: FastifyRequest,
  t: TipoDeConteudo,
  dados: Record<string, unknown>,
): Promise<{ id: string; versao: number }> {
  const campos = Object.keys(dados).filter((k) => t.colunas[k] !== undefined)
  const comCifra = t.tabela === 'musicas' && temTexto(dados['cifra'])
  if (comCifra && dados['direitosConfirmados'] !== true) throw direitosNaoConfirmados()
  const colunas = campos.map((k) => t.colunas[k]!)
  const valores = campos.map((k, i) => `$${i + 2}${marcaDoTipo(t, k)}`)
  if (comCifra) {
    colunas.push('direito_confirmado_em')
    valores.push('now()')
  }
  const { rows } = await c.query<{ id: string; versao: number }>(
    `insert into uj.${t.tabela} (comunidade_id, ${colunas.join(', ')})
     values ($1, ${valores.join(', ')}) returning id, versao`,
    [pedido.comunidade!.id, ...campos.map((k) => paraOBanco(t, k, dados[k]))],
  )
  await auditar(c, pedido, 'conteudo.criado', { tipo: t.tabela, id: rows[0]!.id })
  return rows[0]!
}

/** O tipo "músicas", para quem cria música fora das rotas de conteúdo. */
export const TIPO_MUSICAS = () => TIPOS.find((t) => t.tabela === 'musicas')!

function selecao(t: TipoDeConteudo, detalhe: boolean): string {
  const campos = Object.entries(t.colunas)
    .filter(([, coluna]) => detalhe || !t.soNoDetalhe.includes(coluna))
    .map(([campo, coluna]) => `${coluna} as "${campo}"`)
  return [
    'id',
    ...campos,
    ...(t.calculadas ?? []),
    'versao',
    'criado_em as "criadoEm"',
    'atualizado_em as "atualizadoEm"',
  ].join(', ')
}

function conflito(atual: unknown): ErroHttp & { atual?: unknown } {
  const e = new ErroHttp(
    'conflito',
    409,
    'Outra pessoa alterou isto enquanto você editava. Confira a versão atual antes de salvar de novo.',
  ) as ErroHttp & { atual?: unknown }
  e.atual = atual
  return e
}

export function registrarRotasDeConteudos(app: FastifyInstance, api: pg.Pool): void {
  const naCom = { preHandler: app.comComunidade }
  const raiz = '/api/v1/c/:comunidadeId/conteudos'
  const tx = <T>(pedido: FastifyRequest, trabalho: (c: pg.PoolClient) => Promise<T>) =>
    naComunidade(api, pedido, async (c) => {
      try {
        return await trabalho(c)
      } catch (e) {
        traduzirErroDeConteudo(e)
      }
    })

  /**
   * Quem toca cada música (para a lista e o detalhe de músicas). O músico ligado a alguém da
   * comunidade aparece com o nome atual do perfil (D100), lido de `pessoas_da_comunidade()`, que só
   * mostra os vínculos da comunidade do pedido e que quem pede pode ver.
   */
  async function musicosDas(c: pg.PoolClient, musicaIds: string[]) {
    if (musicaIds.length === 0) return new Map<string, { id: string; nome: string }[]>()
    const { rows } = await c.query<{ musicaId: string; id: string; nome: string }>(
      `select mm.musica_id as "musicaId", m.id, coalesce(pc.nome, m.nome) as nome
         from uj.musica_musicos mm join uj.musicos m on m.id = mm.musico_id
         left join uj.pessoas_da_comunidade() pc on pc.vinculo_id = m.vinculo_id
        where mm.musica_id = any ($1::uuid[]) order by 3`,
      [musicaIds],
    )
    const mapa = new Map<string, { id: string; nome: string }[]>()
    for (const r of rows) {
      const lista = mapa.get(r.musicaId) ?? []
      lista.push({ id: r.id, nome: r.nome })
      mapa.set(r.musicaId, lista)
    }
    return mapa
  }

  /**
   * Músico e palestrante ligados a alguém da comunidade (D100): o nome atual do perfil vai em
   * `nomeDoMembro`, para a tela não mostrar o nome escrito no dia do cadastro. Vem de
   * `pessoas_da_comunidade()` (a comunidade do pedido, com a visibilidade de quem pede): vínculo
   * que a pessoa não pode ver fica sem nome, e nunca sai nome de outra comunidade.
   */
  async function comNomeDoMembro<T extends object>(
    c: pg.PoolClient,
    itens: T[],
  ): Promise<(T & { nomeDoMembro: string | null })[]> {
    const vinculoDe = (i: T) => {
      const v = (i as { vinculoId?: unknown }).vinculoId
      return typeof v === 'string' && v ? v : null
    }
    const vinculos = [...new Set(itens.map(vinculoDe).filter((v): v is string => v !== null))]
    const nomes = new Map<string, string>()
    if (vinculos.length) {
      const { rows } = await c.query<{ vinculoId: string; nome: string }>(
        `select vinculo_id as "vinculoId", nome from uj.pessoas_da_comunidade()
          where vinculo_id = any ($1::uuid[])`,
        [vinculos],
      )
      for (const r of rows) nomes.set(r.vinculoId, r.nome)
    }
    return itens.map((i) => {
      const v = vinculoDe(i)
      return { ...i, nomeDoMembro: (v && nomes.get(v)) || null }
    })
  }

  for (const t of TIPOS) {
    const base = `${raiz}/${t.caminho}`
    const doItem = `${base}/:${t.parametro}`
    const ehMusica = t.tabela === 'musicas'
    const ehPessoa = t.tabela === 'musicos' || t.tabela === 'palestrantes'

    app.get(base, naCom, async (pedido) => {
      exigir(pedido, 'conteudo', 'ler')
      return tx(pedido, async (c) => {
        const { rows } = await c.query<{ id: string }>(
          `select ${selecao(t, false)} from uj.${t.tabela}
            where comunidade_id = $1 order by ${t.ordem} limit 1000`,
          [pedido.comunidade!.id],
        )
        if (ehPessoa) return { itens: await comNomeDoMembro(c, rows) }
        if (!ehMusica) return { itens: rows }
        const mapa = await musicosDas(
          c,
          rows.map((r) => r.id),
        )
        return { itens: rows.map((r) => ({ ...r, musicos: mapa.get(r.id) ?? [] })) }
      })
    })

    app.post(base, naCom, async (pedido) => {
      // A1: música nova também por quem lidera algum ministério (para o repertório do encontro
      // dele); os outros tipos e editar ou apagar continuam da organização.
      if (ehMusica) exigirEmAlgumMinisterio(pedido, 'conteudo', 'cadastrar')
      else exigir(pedido, 'conteudo', 'gerenciar')

      const dados = validar(t.criar, pedido.body) as Record<string, unknown>
      // Cifra nova: o aviso de direitos autorais precisa ter sido confirmado (e fica registrado).
      return tx(pedido, (c) => inserirConteudo(c, pedido, t, dados))
    })

    app.get(doItem, naCom, async (pedido) => {
      exigir(pedido, 'conteudo', 'ler')
      const id = idDoCaminho(pedido, t.parametro)
      return tx(pedido, async (c) => {
        const { rows } = await c.query<{ id: string; criado_por?: string }>(
          `select ${selecao(t, true)}${ehMusica ? ', criado_por' : ''}
             from uj.${t.tabela} where id = $1 and comunidade_id = $2`,
          [id, pedido.comunidade!.id],
        )
        if (!rows[0]) throw NAO_ENCONTRADO()
        if (ehPessoa) return (await comNomeDoMembro(c, [rows[0]]))[0]
        if (!ehMusica) return rows[0]
        // Quem cadastrou não vai para o app; só a resposta "posso anexar o PDF" (0038).
        const { criado_por: criadoPor, ...musica } = rows[0]
        return {
          ...musica,
          musicos: (await musicosDas(c, [id])).get(id) ?? [],
          possoAnexarPdf: podeAnexarPdf(pedido, criadoPor ?? ''),
        }
      })
    })

    const editar = t.criar.partial().extend({
      ...t.soNaEdicao,
      versao: z.number().int().min(1),
    })
    app.patch(doItem, naCom, async (pedido) => {
      exigir(pedido, 'conteudo', 'gerenciar')
      const id = idDoCaminho(pedido, t.parametro)
      const dados = validar(editar, pedido.body) as Record<string, unknown>
      const campos = Object.keys(dados).filter(
        (k) => t.colunas[k] !== undefined && dados[k] !== undefined,
      )
      const versao = dados['versao'] as number
      return tx(pedido, async (c) => {
        const atual = (
          await c.query<{ versao: number; cifra?: string | null }>(
            `select versao${ehMusica ? ', cifra' : ''} from uj.${t.tabela}
              where id = $1 and comunidade_id = $2`,
            [id, pedido.comunidade!.id],
          )
        ).rows[0]
        if (!atual) throw NAO_ENCONTRADO()
        if (atual.versao !== versao) throw conflito({ versao: atual.versao })
        if (campos.length === 0) return { id, versao }
        // Só a cifra que mudou pede a confirmação de direitos de novo.
        const cifraMudou =
          ehMusica && temTexto(dados['cifra']) && dados['cifra'] !== (atual.cifra ?? null)
        if (cifraMudou && dados['direitosConfirmados'] !== true) throw direitosNaoConfirmados()
        const atribuicoes = [
          ...campos.map((k, i) => `${t.colunas[k]} = $${i + 4}${marcaDoTipo(t, k)}`),
          ...(cifraMudou ? ['direito_confirmado_em = now()'] : []),
        ]
        const { rows } = await c.query(
          `update uj.${t.tabela}
              set ${atribuicoes.join(', ')}
            where id = $1 and comunidade_id = $2 and versao = $3 returning id, versao`,
          [id, pedido.comunidade!.id, versao, ...campos.map((k) => paraOBanco(t, k, dados[k]))],
        )
        if (!rows[0]) throw conflito({ versao: atual.versao })
        await auditar(c, pedido, 'conteudo.editado', { tipo: t.tabela, id }, { campos })
        return rows[0]
      })
    })

    app.delete(doItem, naCom, async (pedido) => {
      exigir(pedido, 'conteudo', 'gerenciar')
      const id = idDoCaminho(pedido, t.parametro)
      return tx(pedido, async (c) => {
        const r = await c.query(`delete from uj.${t.tabela} where id = $1 and comunidade_id = $2`, [
          id,
          pedido.comunidade!.id,
        ])
        if (!r.rowCount) throw NAO_ENCONTRADO()
        await auditar(c, pedido, 'conteudo.excluido', { tipo: t.tabela, id })
        return { ok: true }
      })
    })
  }

  /** Define quem toca a música (substitui a lista inteira). */
  app.put(`${raiz}/musicas/:musicaId/musicos`, naCom, async (pedido) => {
    exigir(pedido, 'conteudo', 'gerenciar')
    const musicaId = idDoCaminho(pedido, 'musicaId')
    const { musicoIds } = validar(z.object({ musicoIds: z.array(z.uuid()).max(30) }), pedido.body)
    const unicos = [...new Set(musicoIds)]
    return tx(pedido, async (c) => {
      const existe = await c.query(
        'select 1 from uj.musicas where id = $1 and comunidade_id = $2',
        [musicaId, pedido.comunidade!.id],
      )
      if (!existe.rowCount) throw NAO_ENCONTRADO()
      await c.query(
        `delete from uj.musica_musicos
          where musica_id = $1 and comunidade_id = $2 and not (musico_id = any ($3::uuid[]))`,
        [musicaId, pedido.comunidade!.id, unicos],
      )
      for (const musicoId of unicos) {
        await c.query(
          `insert into uj.musica_musicos (comunidade_id, musica_id, musico_id) values ($1, $2, $3)
           on conflict (musica_id, musico_id) do nothing`,
          [pedido.comunidade!.id, musicaId, musicoId],
        )
      }
      await auditar(c, pedido, 'conteudo.musicos_definidos', { tipo: 'musicas', id: musicaId })
      return { musicos: (await musicosDas(c, [musicaId])).get(musicaId) ?? [] }
    })
  })
}
