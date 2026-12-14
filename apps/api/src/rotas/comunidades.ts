import type { FastifyInstance } from 'fastify'
import type pg from 'pg'
import { z } from 'zod'
import {
  IDIOMAS,
  LIMITES_DA_COMUNIDADE_NOVA,
  modoDeEntradaHabilitado,
  MODOS_DE_ENTRADA,
  PAPEIS,
  podeConcederPapel,
} from '@uj/dominio'
import { ehCorDoAvatar, ehIconeDoAvatar } from '@uj/tokens'
import { gerarToken, hmacDeToken } from '../autenticacao/cripto.ts'
import { sortearCodigo } from '../autenticacao/codigoDaComunidade.ts'
import type { Config } from '../config.ts'
import type { Correio } from '../correio/correio.ts'
import { emailConviteParaComunidade } from '../correio/textos.ts'
import { idiomaDoPedido } from '../idiomas/traducao.ts'
import { ErroHttp, NAO_ENCONTRADO, SEM_PERMISSAO, traduzirErroDoBanco, validar } from '../http.ts'
import {
  nome as campoNome,
  whatsapp as campoWhatsapp,
  email as campoEmail,
} from './autenticacao.ts'
import { auditar, exigir, idDoCaminho, naComunidade, podeEmTodos } from './contexto.ts'
import { emTransacao } from '../banco/contexto.ts'
import { versaoDoHash } from '../imagens/processar.ts'
import { VERSAO_DO_TEXTO } from '../privacidade/consentimentos.ts'

export interface DependenciasComunidades {
  config: Config
  api: pg.Pool
  correio: Correio
  emSegundoPlano: (trabalho: Promise<unknown>) => void
}

export const VALIDADE_MAXIMA_CONVITE_DIAS = 7

export const fusoValido = z
  .string()
  .max(64)
  .refine((f) => {
    try {
      new Intl.DateTimeFormat('pt-BR', { timeZone: f })
      return true
    } catch {
      return false
    }
  }, 'Fuso horário desconhecido.')
const cor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Cor no formato #RRGGBB.')
const papel = z.enum(PAPEIS)

/** Link do convite: token no FRAGMENTO, que não vai para log de servidor nem Referer. */
export function linkDoConvite(config: Config, token: string): string {
  return new URL(`/convite#t=${token}`, config.URL_PUBLICA).toString()
}

export async function criarConvite(
  c: pg.PoolClient,
  config: Config,
  dados: {
    comunidadeId: string
    papel: string
    email: string | null
    validadeDias: number
    criadoPor: string
    /** D97: convite de ministério (o papel na comunidade é sempre membro). */
    ministerio?: { id: string; funcao: 'membro' | 'lider' }
    /**
     * D101: convite de convocação (uma pessoa, papel de membro). O banco encurta a validade até o
     * fim do encontro, se ele vier antes.
     */
    convocacao?: { eventoId: string; funcao: string }
    usosMaximos?: number
  },
): Promise<{ id: string; token: string; expiraEm: Date; usosMaximos: number }> {
  const token = gerarToken()
  const { rows } = await c.query<{ id: string; expira_em: Date; usos_maximos: number }>(
    `insert into uj.convites (comunidade_id, papel, email_destino, token_hmac, expira_em, criado_por,
                              ministerio_id, funcao_no_ministerio, usos_maximos, evento_id, funcao)
     values ($1, $2, $3, $4, now() + make_interval(days => $5), $6, $7, $8, $9, $10, $11)
     returning id, expira_em, usos_maximos`,
    [
      dados.comunidadeId,
      dados.papel,
      dados.email,
      hmacDeToken(token, config.CONVITE_SEGREDO),
      dados.validadeDias,
      dados.criadoPor,
      dados.ministerio?.id ?? null,
      dados.ministerio?.funcao ?? null,
      dados.usosMaximos ?? 1,
      dados.convocacao?.eventoId ?? null,
      dados.convocacao?.funcao ?? null,
    ],
  )
  return {
    id: rows[0]!.id,
    token,
    expiraEm: rows[0]!.expira_em,
    usosMaximos: rows[0]!.usos_maximos,
  }
}

/** `{ icone, cor }` ou `null` (sem avatar escolhido: o app mostra as iniciais). */
export function avatarDaLinha(linha: {
  avatar_icone: string | null
  avatar_cor: string | null
}): { icone: string; cor: string } | null {
  return linha.avatar_icone && linha.avatar_cor
    ? { icone: linha.avatar_icone, cor: linha.avatar_cor }
    : null
}

/** Dia e mês válidos (29/02 aceito; o ano nunca entra). O banco confere de novo. */
function dataDeAniversarioValida(o: { dia: number; mes: number }): boolean {
  const ultimo = o.mes === 2 ? 29 : [4, 6, 9, 11].includes(o.mes) ? 30 : 31
  return o.dia <= ultimo
}

/**
 * Aniversário (D94): só dia e mês, nunca o ano; opcional; a própria pessoa preenche. `mostrar`
 * liga a lista de aniversariantes das comunidades dela (o padrão do banco é desligado).
 */
const aniversario = z
  .object({
    dia: z.number().int().min(1).max(31),
    mes: z.number().int().min(1).max(12),
    mostrar: z.boolean(),
  })
  .strict()
  .refine(dataDeAniversarioValida, { message: 'Essa data não existe.', path: ['dia'] })
  .nullable()
  .optional()

/**
 * Idioma da pessoa (D102): um dos três do app, ou `null` para seguir o idioma do celular; ausente,
 * não mexe. O banco confere a mesma lista.
 */
const idioma = z
  .enum(IDIOMAS, { message: 'Escolha um dos idiomas da lista.' })
  .nullable()
  .optional()

/** `{ dia, mes, mostrar }` ou `null` (sem aniversário cadastrado). */
export function aniversarioDaLinha(linha: {
  aniversario_dia: number | null
  aniversario_mes: number | null
  mostrar_aniversario: boolean
}): { dia: number; mes: number; mostrar: boolean } | null {
  return linha.aniversario_dia !== null && linha.aniversario_mes !== null
    ? { dia: linha.aniversario_dia, mes: linha.aniversario_mes, mostrar: linha.mostrar_aniversario }
    : null
}

export function registrarRotasDeComunidade(app: FastifyInstance, d: DependenciasComunidades): void {
  const { api } = d

  // ================================================================ a própria conta

  app.get('/api/v1/eu', { preHandler: app.exigirSessao }, async (pedido) => {
    const s = pedido.sessao!
    return emTransacao(
      api,
      { contaId: s.contaId, comunidadeId: null, prova: s.prova },
      async (c) => {
        const conta = (
          await c.query<{
            id: string
            nome: string
            email: string
            whatsapp: string | null
            criador: boolean
            dois_fatores: boolean
            avatar_icone: string | null
            avatar_cor: string | null
            foto_hash: string | null
            faixa_etaria: string | null
            aniversario_dia: number | null
            aniversario_mes: number | null
            mostrar_aniversario: boolean
            idioma: string | null
            tem_senha: boolean
            termos_atuais: boolean
            termos_do_app_aberto: boolean
          }>(
            `select a.id, a.nome, a.email, a.whatsapp, a.plataforma_proprietario as criador,
                  a.totp_ativado_em is not null as dois_fatores, a.avatar_icone, a.avatar_cor,
                  encode(f.hash, 'hex') as foto_hash, a.faixa_etaria,
                  a.aniversario_dia, a.aniversario_mes, a.mostrar_aniversario, a.idioma,
                  a.senha_hash is not null as tem_senha,
                  exists (select 1 from uj.consentimentos t
                           where t.conta_id = a.id and t.texto_id = 'TC-02' and t.versao >= $2
                             and t.revogado_em is null) as termos_atuais,
                  exists (select 1 from uj.consentimentos t
                           where t.conta_id = a.id and t.texto_id = 'TC-02' and t.versao >= 2
                             and t.revogado_em is null) as termos_do_app_aberto
             from uj.contas a left join uj.fotos_contas f on f.conta_id = a.id
            where a.id = $1`,
            [s.contaId, VERSAO_DO_TEXTO['TC-02']],
          )
        ).rows[0]
        // ADR 0010: os ministérios ativos de que a pessoa participa em cada comunidade, com a
        // função (o app usa para mostrar os botões de quem lidera).
        const ministerios = (
          await c.query<{
            comunidade_id: string
            ministerio_id: string
            nome: string
            funcao: string
          }>('select comunidade_id, ministerio_id, nome, funcao from uj.meus_ministerios()')
        ).rows
        const comunidades = (
          await c.query<{ id: string }>(
            `select c.id, c.nome, c.cor, c.estado, v.papel, v.designacoes,
                    l.hash is not null as "temLogo",
                    left(encode(l.hash, 'hex'), 16) as "logoVersao"
             from uj.vinculos v join uj.comunidades c on c.id = v.comunidade_id
             left join uj.logos_comunidades l on l.comunidade_id = c.id
            where v.conta_id = $1 and v.estado = 'ativo'
            order by c.nome`,
            [s.contaId],
          )
        ).rows.map((com) => ({
          ...com,
          ministerios: ministerios
            .filter((m) => m.comunidade_id === com.id)
            .map((m) => ({ id: m.ministerio_id, nome: m.nome, funcao: m.funcao })),
        }))
        if (!conta) throw NAO_ENCONTRADO()
        return {
          conta: {
            id: conta.id,
            nome: conta.nome,
            email: conta.email,
            whatsapp: conta.whatsapp,
            criador: conta.criador,
            doisFatores: conta.dois_fatores,
            avatar: avatarDaLinha(conta),
            // A foto, quando há, tem precedência sobre o avatar (D33).
            temFoto: conta.foto_hash !== null,
            fotoVersao: versaoDoHash(conta.foto_hash),
            // Criar comunidade pede 18 anos (o app pergunta antes); excluir a conta só pede a
            // senha de quem tem senha (quem entra com Google ou Apple não tem).
            faixaEtaria: conta.faixa_etaria,
            aniversario: aniversarioDaLinha(conta),
            // D102: 'pt-BR', 'en' ou 'es'; `null` = o app segue o idioma do celular.
            idioma: conta.idioma,
            temSenha: conta.tem_senha,
            // Quem já aceitou os Termos e a Política vigentes (TC-02 na versão atual) não vê
            // o aviso de mudança no Início.
            termosEmDia: conta.termos_atuais,
            // Só para os apps já instalados (até a F25), que comparam com '0.3': continuam
            // sem mostrar o aviso antigo a quem aceitou a 0.3 ou uma versão mais nova.
            versaoDosTermosAceita: conta.termos_do_app_aberto ? '0.3' : null,
          },
          comunidades,
        }
      },
    )
  })

  /** Comunidades em carência que a própria pessoa (administradora) ainda pode desfazer (D77). */
  app.get(
    '/api/v1/eu/comunidades-em-exclusao',
    { preHandler: app.exigirSessao },
    async (pedido) => {
      const s = pedido.sessao!
      return emTransacao(
        api,
        { contaId: s.contaId, comunidadeId: null, prova: s.prova },
        async (c) => {
          const { rows } = await c.query(
            `select id, nome, exclusao_agendada_para as "apagadaEm", pedida_em as "pedidaEm"
             from uj.minhas_comunidades_em_exclusao()`,
          )
          return { comunidades: rows }
        },
      )
    },
  )

  app.patch('/api/v1/eu', { preHandler: app.exigirSessao }, async (pedido) => {
    const corpo = validar(
      z
        .object({ nome: campoNome.optional(), whatsapp: campoWhatsapp, aniversario, idioma })
        .refine(
          (o) =>
            o.nome !== undefined ||
            o.whatsapp !== undefined ||
            o.aniversario !== undefined ||
            o.idioma !== undefined,
          'Nada para alterar.',
        ),
      pedido.body,
    )
    const s = pedido.sessao!
    // `aniversario: null` apaga dia e mês e desliga o "mostrar"; ausente, não mexe.
    const niver = corpo.aniversario
    await emTransacao(api, { contaId: s.contaId, comunidadeId: null }, async (c) => {
      try {
        await c.query(
          `update uj.contas set nome = coalesce($2, nome),
                  whatsapp = case when $3::boolean then $4 else whatsapp end,
                  aniversario_dia = case when $5::boolean then $6 else aniversario_dia end,
                  aniversario_mes = case when $5::boolean then $7 else aniversario_mes end,
                  mostrar_aniversario = case when $5::boolean then $8 else mostrar_aniversario end,
                  idioma = case when $9::boolean then $10 else idioma end
            where id = $1`,
          [
            s.contaId,
            corpo.nome ?? null,
            corpo.whatsapp !== undefined,
            corpo.whatsapp ?? null,
            niver !== undefined,
            niver?.dia ?? null,
            niver?.mes ?? null,
            niver?.mostrar ?? false,
            corpo.idioma !== undefined,
            corpo.idioma ?? null,
          ],
        )
      } catch (e) {
        traduzirErroDoBanco(e)
      }
    })
    return {
      ok: true,
      ...(niver !== undefined ? { aniversario: niver } : {}),
      ...(corpo.idioma !== undefined ? { idioma: corpo.idioma } : {}),
    }
  })

  /**
   * Avatar: ícone e cor de listas fechadas (packages/tokens/src/avatar.ts; o
   * banco confere de novo). `null` nos dois volta ao avatar com as iniciais.
   */
  app.put('/api/v1/eu/avatar', { preHandler: app.exigirSessao }, async (pedido) => {
    const corpo = validar(
      z.union([
        z.object({
          icone: z.string().refine(ehIconeDoAvatar, 'Escolha um dos ícones da lista.'),
          cor: z.string().refine(ehCorDoAvatar, 'Escolha uma das cores da lista.'),
        }),
        z.object({ icone: z.null(), cor: z.null() }),
      ]),
      pedido.body,
    )
    const s = pedido.sessao!
    await emTransacao(api, { contaId: s.contaId, comunidadeId: null }, async (c) => {
      try {
        await c.query('update uj.contas set avatar_icone = $2, avatar_cor = $3 where id = $1', [
          s.contaId,
          corpo.icone,
          corpo.cor,
        ])
      } catch (e) {
        traduzirErroDoBanco(e)
      }
    })
    return { avatar: avatarDaLinha({ avatar_icone: corpo.icone, avatar_cor: corpo.cor }) }
  })

  app.get('/api/v1/eu/aparelhos', { preHandler: app.exigirSessao }, async (pedido) => {
    const s = pedido.sessao!
    return emTransacao(api, { contaId: s.contaId, comunidadeId: null }, async (c) => {
      const { rows } = await c.query(
        `with vivas as (
           select distinct on (familia) familia, aparelho, plataforma, criado_em, ultimo_uso_em
             from uj.sessoes
            where conta_id = $1 and revogada_em is null and substituida_em is null
              and expira_em > now()
            order by familia, criado_em desc)
         select familia as id, aparelho, plataforma, ultimo_uso_em as "ultimoUso",
                familia = (select familia from uj.sessoes where id = $2) as atual
           from vivas order by ultimo_uso_em desc`,
        [s.contaId, s.sessaoId],
      )
      return { aparelhos: rows }
    })
  })

  app.delete('/api/v1/eu/aparelhos/:familia', { preHandler: app.exigirSessao }, async (pedido) => {
    const familia = idDoCaminho(pedido, 'familia')
    const s = pedido.sessao!
    const r = await emTransacao(api, { contaId: s.contaId, comunidadeId: null }, (c) =>
      c.query(
        `update uj.sessoes set revogada_em = now(), motivo_revogacao = 'revogada_pelo_usuario'
          where familia = $1 and revogada_em is null`,
        [familia],
      ),
    )
    if (!r.rowCount) throw NAO_ENCONTRADO()
    return { ok: true }
  })

  // ================================================================ comunidade

  const naCom = { preHandler: app.comComunidade }

  app.get('/api/v1/c/:comunidadeId', naCom, async (pedido) => {
    exigir(pedido, 'comunidade', 'ler')
    return naComunidade(api, pedido, async (c) => {
      const { rows } = await c.query(
        `select c.id, c.nome, c.cor, c.fuso, c.estado,
                c.validade_offline_dias as "validadeOfflineDias",
                c.retencao_inscricoes_dias as "retencaoInscricoesDias", c.versao,
                l.hash is not null as "temLogo", left(encode(l.hash, 'hex'), 16) as "logoVersao",
                c.cidade, c.modo_entrada as "modoEntrada", c.encontravel, c.verificacao,
                c.id_publico as "idPublico",
                json_build_object('fonte', c.versiculo_fonte, 'texto', c.versiculo_texto,
                                  'referencia', c.versiculo_referencia,
                                  'noInicio', c.versiculo_no_inicio) as versiculo,
                (select count(*)::int from uj.vinculos v
                  where v.comunidade_id = c.id and v.estado = 'ativo') as "membrosAtivos"
           from uj.comunidades c left join uj.logos_comunidades l on l.comunidade_id = c.id
          where c.id = $1`,
        [pedido.comunidade!.id],
      )
      if (!rows[0]) throw NAO_ENCONTRADO()
      // TC-16 (ADR 0007): admin promovido depois, ou versão nova do termo.
      const termo = await c.query<{ precisa: boolean }>(
        'select uj.precisa_aceitar_termo_do_admin($1) as precisa',
        [VERSAO_DO_TEXTO['TC-16']],
      )
      const { membrosAtivos, ...comunidade } = rows[0] as Record<string, unknown> & {
        membrosAtivos: number
        verificacao: string
      }
      const nova = comunidade.verificacao === 'nova'
      // ADR 0010: os ministérios ativos de que a pessoa participa aqui, com a função.
      const meusMinisterios = (
        await c.query<{ id: string; nome: string; funcao: string }>(
          `select m.id, m.nome, p.funcao from uj.ministerio_participantes p
             join uj.ministerios m on m.id = p.ministerio_id and m.arquivado_em is null
            where p.vinculo_id = (select uj.vinculo_da_conta_no_contexto())
            order by lower(m.nome)`,
        )
      ).rows
      return {
        ...comunidade,
        // Rodinhas (ADR 0007): somem quando a comunidade é verificada.
        limites: {
          membrosAtivos: nova ? LIMITES_DA_COMUNIDADE_NOVA.vinculosAtivos : null,
          eventoPublico: !nova,
        },
        uso: { membrosAtivos },
        precisaAceitarTermoDoAdmin: termo.rows[0]?.precisa === true,
        meuPapel: pedido.comunidade!.papel,
        meusMinisterios,
        ministeriosQueLidero: pedido.comunidade!.ministeriosQueLidera,
        // ADR 0011: nada de dinheiro no app (sem preço, plano nem link). `soLeitura` só com o
        // interruptor da cobrança ligado; o aviso de atenção só para a administração.
        soLeitura: pedido.comunidade!.soLeitura,
        assinaturaPrecisaDeAtencao: podeEmTodos(pedido, 'assinatura', 'ver')
          ? (
              await c.query<{ atencao: boolean }>(
                'select uj.assinatura_precisa_de_atencao_no_contexto() as atencao',
              )
            ).rows[0]?.atencao === true
          : false,
      }
    })
  })

  app.patch('/api/v1/c/:comunidadeId', naCom, async (pedido) => {
    exigir(pedido, 'comunidade', 'configurar')
    const corpo = validar(
      z.object({
        nome: z.string().trim().min(2).max(80).optional(),
        cor: cor.optional(),
        fuso: fusoValido.optional(),
        validadeOfflineDias: z.number().int().min(3).max(30).optional(),
        retencaoInscricoesDias: z.number().int().min(30).max(365).optional(),
        // ADR 0007: como se entra, aparecer na busca e a cidade (null apaga).
        modoEntrada: z.enum(MODOS_DE_ENTRADA, { error: 'Escolha um modo de entrada.' }).optional(),
        encontravel: z.boolean().optional(),
        cidade: z
          .string()
          .trim()
          .min(2, 'Confira a cidade: tem poucos caracteres.')
          .max(80)
          .nullable()
          .optional(),
        // D138: o versículo do Início, sorteado da lista pronta ou escolhido pela liderança.
        versiculo: z
          .object({
            fonte: z.enum(['sorteado', 'escolhido']).optional(),
            texto: z
              .string()
              .trim()
              .min(3, 'Escreva o versículo.')
              .max(600, 'O versículo pode ter até 600 caracteres.')
              .optional(),
            referencia: z
              .string()
              .trim()
              .min(2, 'Escreva de onde é o versículo, como Salmos 119:105.')
              .max(60)
              .optional(),
            noInicio: z.boolean().optional(),
          })
          .optional(),
      }),
      pedido.body,
    )
    const versiculo = corpo.versiculo
    if (versiculo?.fonte === 'escolhido' && (!versiculo.texto || !versiculo.referencia)) {
      throw new ErroHttp(
        'versiculo_incompleto',
        422,
        'Para a liderança escolher, escreva o versículo e de onde ele é.',
      )
    }
    if (corpo.modoEntrada !== undefined && !modoDeEntradaHabilitado(corpo.modoEntrada)) {
      throw new ErroHttp(
        'modo_nao_habilitado',
        422,
        'Este modo de entrada ainda não está disponível. Escolha convite ou código.',
      )
    }
    // Quem passa a entrar por código ganha um código, se ainda não tinha.
    const codigo = sortearCodigo(d.config.CONVITE_SEGREDO)
    return naComunidade(api, pedido, async (c) => {
      try {
        const { rows } = await c.query<{ versao: number }>(
          `update uj.comunidades set
              nome = coalesce($2, nome), cor = coalesce($3, cor), fuso = coalesce($4, fuso),
              validade_offline_dias = coalesce($5, validade_offline_dias),
              retencao_inscricoes_dias = coalesce($6, retencao_inscricoes_dias),
              modo_entrada = coalesce($7, modo_entrada),
              encontravel = coalesce($8, encontravel),
              cidade = case when $9::boolean then $10 else cidade end,
              codigo_semente = case when coalesce($7, modo_entrada) <> 'convite'
                                    then coalesce(codigo_semente, $11) else codigo_semente end,
              codigo_hmac = case when coalesce($7, modo_entrada) <> 'convite'
                                 then coalesce(codigo_hmac, $12) else codigo_hmac end,
              codigo_gerado_em = case when coalesce($7, modo_entrada) <> 'convite'
                                      then coalesce(codigo_gerado_em, now())
                                      else codigo_gerado_em end,
              versiculo_fonte = coalesce($13, versiculo_fonte),
              versiculo_texto = coalesce($14, versiculo_texto),
              versiculo_referencia = coalesce($15, versiculo_referencia),
              versiculo_no_inicio = coalesce($16, versiculo_no_inicio)
            where id = $1 returning versao`,
          [
            pedido.comunidade!.id,
            corpo.nome ?? null,
            corpo.cor ?? null,
            corpo.fuso ?? null,
            corpo.validadeOfflineDias ?? null,
            corpo.retencaoInscricoesDias ?? null,
            corpo.modoEntrada ?? null,
            corpo.encontravel ?? null,
            corpo.cidade !== undefined,
            corpo.cidade ?? null,
            codigo.semente,
            codigo.hmac,
            versiculo?.fonte ?? null,
            versiculo?.texto ?? null,
            versiculo?.referencia ?? null,
            versiculo?.noInicio ?? null,
          ],
        )
        if (!rows[0]) throw SEM_PERMISSAO()
        await auditar(
          c,
          pedido,
          'comunidade.configurada',
          { tipo: 'comunidade', id: pedido.comunidade!.id },
          {
            campos: Object.keys(corpo),
          },
        )
        return { versao: rows[0].versao }
      } catch (e) {
        if (e instanceof ErroHttp) throw e
        traduzirErroDoBanco(e)
      }
    })
  })

  // ---------------------------------------------------------------- membros

  app.get('/api/v1/c/:comunidadeId/membros', naCom, async (pedido) => {
    exigir(pedido, 'vinculo', 'listar')
    return naComunidade(api, pedido, async (c) => {
      // ADR 0010: cada pessoa com os ministérios ativos dela (a convocação mostra primeiro os do
      // ministério do encontro). Desativada, a pessoa guarda as participações (reativar devolve),
      // e elas não valem (0037). 0038: quem gerencia pessoas vê essas participações, marcadas
      // `guardada: true`, para tirar a liderança antes de reativar; os demais, a lista vazia.
      const verGuardadas = podeEmTodos(pedido, 'ministerio', 'nomear_lider')
      const { rows } = await c.query(
        `select p.vinculo_id as "vinculoId", p.conta_id as "contaId", p.nome, p.papel, p.estado,
                p.designacoes, p.email, p.whatsapp, p.eh_proprietario as "criador", p.desde,
                p.avatar_icone, p.avatar_cor, p.foto_versao,
                coalesce((select json_agg(case when p.estado = 'ativo'
                                            then json_build_object('id', m.id, 'nome', m.nome,
                                                                   'funcao', x.funcao)
                                            else json_build_object('id', m.id, 'nome', m.nome,
                                                                   'funcao', x.funcao,
                                                                   'guardada', true) end
                                          order by lower(m.nome))
                            from uj.ministerio_participantes x
                            join uj.ministerios m on m.id = x.ministerio_id and m.arquivado_em is null
                           where x.vinculo_id = p.vinculo_id
                             and (p.estado = 'ativo' or $1::boolean)), '[]')
                  as ministerios
           from uj.pessoas_da_comunidade() p order by p.nome`,
        [verGuardadas],
      )
      return {
        membros: rows.map(({ avatar_icone, avatar_cor, foto_versao, ...membro }) => ({
          ...membro,
          avatar: avatarDaLinha({ avatar_icone, avatar_cor }),
          // Foto em GET /c/:comunidadeId/pessoas/:vinculoId/foto (só de vínculo ativo).
          temFoto: foto_versao !== null,
          fotoVersao: foto_versao,
        })),
      }
    })
  })

  /**
   * "Uma pessoa" (versão C, D135): onde ela serve nos próximos 60 dias, o que sabe fazer (as
   * funções em que confirmou de 12 meses para cá, as mais frequentes primeiro) e os dias em que
   * avisou que não pode.
   * A RLS decide o que cada um vê: encontros só os visíveis a quem pede; os dias, só a
   * organização (ou a própria pessoa). Pessoa de outra comunidade: 404.
   */
  app.get('/api/v1/c/:comunidadeId/membros/:vinculoId/perfil', naCom, async (pedido) => {
    const vinculoId = idDoCaminho(pedido, 'vinculoId')
    exigir(pedido, 'vinculo', 'listar')
    return naComunidade(api, pedido, async (c) => {
      const existe = await c.query(
        'select 1 from uj.pessoas_da_comunidade() where vinculo_id = $1',
        [vinculoId],
      )
      if (!existe.rowCount) throw NAO_ENCONTRADO()
      const serve = await c.query(
        `select e.id as "eventoId", e.titulo, e.inicio,
                array_agg(distinct a.funcao order by a.funcao) as funcoes,
                bool_and(a.estado = 'confirmada') as "confirmou"
           from uj.atribuicoes a join uj.eventos e on e.id = a.evento_id
          where a.vinculo_id = $1 and a.estado in ('pendente', 'confirmada')
            and e.inicio >= now() and e.inicio < now() + interval '60 days'
            -- Rascunho ainda não chamou ninguém; adiado e cancelado não acontecem nessa data.
            and e.status = 'publicado'
          group by e.id, e.titulo, e.inicio order by e.inicio limit 20`,
        [vinculoId],
      )
      const sabe = await c.query<{ funcao: string }>(
        `select a.funcao from uj.atribuicoes a join uj.eventos e on e.id = a.evento_id
          where a.vinculo_id = $1 and a.estado = 'confirmada'
            and e.inicio > now() - interval '12 months' and a.funcao <> 'integrante'
          group by a.funcao order by count(*) desc, a.funcao limit 8`,
        [vinculoId],
      )
      const naoPode = await c.query(
        `select data::text as data, observacao, atualizado_em as "avisouEm"
           from uj.disponibilidades
          where vinculo_id = $1 and not disponivel and data >= current_date
          order by data limit 30`,
        [vinculoId],
      )
      // "Todo domingo de manhã" (D141): a RLS só mostra à organização e à própria pessoa.
      const naoPodeNaSemana = await c.query(
        `select dia_semana as "diaSemana", periodo from uj.indisponibilidades_semanais
          where vinculo_id = $1 order by dia_semana, periodo`,
        [vinculoId],
      )
      return {
        serve: serve.rows,
        sabeFazer: sabe.rows.map((r) => r.funcao),
        naoPode: naoPode.rows,
        naoPodeNaSemana: naoPodeNaSemana.rows,
      }
    })
  })

  app.patch('/api/v1/c/:comunidadeId/membros/:vinculoId', naCom, async (pedido) => {
    const vinculoId = idDoCaminho(pedido, 'vinculoId')
    const corpo = validar(
      z
        .object({
          papel: papel.optional(),
          estado: z.enum(['ativo', 'desativado', 'removido']).optional(),
          equipeDeOracao: z.boolean().optional(),
        })
        .refine((o) => Object.keys(o).length > 0, 'Nada para alterar.'),
      pedido.body,
    )
    if (corpo.papel) {
      exigir(pedido, 'vinculo', 'alterar_papel')
      if (!podeConcederPapel(pedido.comunidade!.papel, corpo.papel)) throw SEM_PERMISSAO()
    }
    if (corpo.estado === 'desativado' || corpo.estado === 'ativo')
      exigir(pedido, 'vinculo', 'desativar')
    if (corpo.estado === 'removido') exigir(pedido, 'vinculo', 'remover')
    if (corpo.equipeDeOracao !== undefined) exigir(pedido, 'vinculo', 'designar_equipe_oracao')

    return naComunidade(api, pedido, async (c) => {
      try {
        const antes = (
          await c.query<{ conta_id: string; papel: string; estado: string; designacoes: string[] }>(
            'select conta_id, papel, estado, designacoes from uj.vinculos where id = $1 and comunidade_id = $2',
            [vinculoId, pedido.comunidade!.id],
          )
        ).rows[0]
        if (!antes) throw NAO_ENCONTRADO()
        if (antes.conta_id === pedido.sessao!.contaId) {
          throw new ErroHttp(
            'proprio_vinculo',
            403,
            'Para sair da comunidade, use "Sair da comunidade".',
          )
        }
        const designacoes =
          corpo.equipeDeOracao === undefined
            ? antes.designacoes
            : corpo.equipeDeOracao
              ? ['equipe_oracao']
              : []
        const { rows } = await c.query(
          `update uj.vinculos set papel = $3, estado = $4, designacoes = $5
            where id = $1 and comunidade_id = $2
            returning id, papel, estado, designacoes`,
          [
            vinculoId,
            pedido.comunidade!.id,
            corpo.papel ?? antes.papel,
            corpo.estado ?? antes.estado,
            designacoes,
          ],
        )
        if (!rows[0]) throw NAO_ENCONTRADO()
        await auditar(
          c,
          pedido,
          'vinculo.alterado',
          { tipo: 'vinculo', id: vinculoId },
          {
            antes: {
              papel: antes.papel,
              estado: antes.estado,
              equipeDeOracao: antes.designacoes.length > 0,
            },
            depois: {
              papel: rows[0].papel,
              estado: rows[0].estado,
              equipeDeOracao: designacoes.length > 0,
            },
          },
        )
        return rows[0]
      } catch (e) {
        if (e instanceof ErroHttp) throw e
        traduzirErroDoBanco(e)
      }
    })
  })

  app.post('/api/v1/c/:comunidadeId/sair', naCom, async (pedido) => {
    exigir(pedido, 'vinculo', 'sair', { proprio: true })
    return naComunidade(api, pedido, async (c) => {
      try {
        const r = await c.query(
          `update uj.vinculos set estado = 'removido'
            where conta_id = $1 and comunidade_id = $2 and estado = 'ativo' returning id`,
          [pedido.sessao!.contaId, pedido.comunidade!.id],
        )
        if (!r.rowCount) throw NAO_ENCONTRADO()
        // Art. 16 (exclusao-de-conta.md, caso 2): oração, disponibilidade e escalas
        // futuras saem, e o histórico daqui passa a ser de "Pessoa removida".
        await c.query('select uj.efeitos_da_saida()')
        await auditar(c, pedido, 'vinculo.saiu', { tipo: 'vinculo', id: r.rows[0].id as string })
        return { ok: true }
      } catch (e) {
        if (e instanceof ErroHttp) throw e
        traduzirErroDoBanco(e)
      }
    })
  })

  // ---------------------------------------------------------------- excluir a comunidade (D77, ADR 0009)

  /**
   * A administração pede a exclusão da PRÓPRIA comunidade. Não apaga na hora: a comunidade
   * vai para `exclusao_agendada` (some das listas e não aceita acessos) e fica 30 dias
   * assim; a rotina diária de retenção apaga de vez. O nome vem da tela (a pessoa viu
   * o nome escrito antes de confirmar): se a comunidade foi renomeada nesse meio tempo,
   * a confirmação não vale. As contas das pessoas continuam; só o vínculo e os dados
   * da comunidade saem. O banco (função `agendar_exclusao_da_comunidade`) confere o
   * papel de novo e é o único caminho para o administrador mudar o estado.
   */
  app.post('/api/v1/c/:comunidadeId/excluir', naCom, async (pedido) => {
    exigir(pedido, 'comunidade', 'excluir')
    const corpo = validar(
      z.object({
        nome: z.string().trim().min(1, 'Confirme o nome da comunidade.').max(80),
        confirmo: z.literal(true, { error: 'Confirme que quer excluir a comunidade.' }),
      }),
      pedido.body,
    )
    return naComunidade(api, pedido, async (c) => {
      try {
        const atual = (
          await c.query<{ nome: string }>('select nome from uj.comunidades where id = $1', [
            pedido.comunidade!.id,
          ])
        ).rows[0]
        if (!atual) throw NAO_ENCONTRADO()
        if (corpo.nome !== atual.nome) {
          throw new ErroHttp(
            'confirmacao_necessaria',
            422,
            'O nome não confere com o da comunidade. Volte e confira antes de excluir.',
          )
        }
        // Antes da função: depois dela a comunidade deixa de ser contexto e a auditoria não entra.
        await auditar(c, pedido, 'comunidade.exclusao_agendada', {
          tipo: 'comunidade',
          id: pedido.comunidade!.id,
        })
        const r = await c.query<{ fim: Date | null }>(
          'select uj.agendar_exclusao_da_comunidade() as fim',
        )
        const fim = r.rows[0]?.fim
        if (!fim) throw NAO_ENCONTRADO()
        return { ok: true, estado: 'exclusao_agendada', apagadaEm: fim }
      } catch (e) {
        if (e instanceof ErroHttp) throw e
        traduzirErroDoBanco(e)
      }
    })
  })

  /**
   * Desfaz a exclusão dentro da carência. Não usa `comComunidade`: a comunidade em exclusão
   * não é mais contexto de ninguém. Quem responde é a função do banco, que só aceita a
   * administradora ativa e só o pedido que a própria administração fez; qualquer outro
   * caso (outra comunidade, outro papel, prazo vencido) é 404, sem dizer que ela existe.
   */
  app.post(
    '/api/v1/c/:comunidadeId/exclusao/desfazer',
    { preHandler: app.exigirSessao },
    async (pedido) => {
      const comunidadeId = idDoCaminho(pedido, 'comunidadeId')
      const s = pedido.sessao!
      return emTransacao(api, { contaId: s.contaId, comunidadeId, prova: s.prova }, async (c) => {
        const r = await c.query<{ ok: boolean }>(
          'select uj.desfazer_exclusao_da_comunidade($1) as ok',
          [comunidadeId],
        )
        if (!r.rows[0]?.ok) throw NAO_ENCONTRADO()
        await auditar(
          c,
          pedido,
          'comunidade.exclusao_desfeita',
          { tipo: 'comunidade', id: comunidadeId },
          {},
          comunidadeId,
        )
        return { ok: true, estado: 'ativa' }
      })
    },
  )

  // ---------------------------------------------------------------- convites

  app.get('/api/v1/c/:comunidadeId/convites', naCom, async (pedido) => {
    exigir(pedido, 'convite', 'listar')
    return naComunidade(api, pedido, async (c) => {
      const { rows } = await c.query(
        `select id, papel, email_destino as "emailDestino", criado_em as "criadoEm",
                expira_em as "expiraEm", criado_por as "criadoPor",
                case when revogado_em is not null then 'revogado'
                     when usos >= usos_maximos then 'usado'
                     when expira_em <= now() then 'expirado'
                     else 'valido' end as situacao
           from uj.convites
          -- Os de ministério (D97) ficam na tela do ministério; os de convocação (D101), no
          -- encontro (são de uma pessoa e vencem com ele).
          where comunidade_id = $1 and ministerio_id is null and evento_id is null
          order by criado_em desc limit 200`,
        [pedido.comunidade!.id],
      )
      return { convites: rows }
    })
  })

  app.post('/api/v1/c/:comunidadeId/convites', naCom, async (pedido) => {
    exigir(pedido, 'convite', 'criar')
    const corpo = validar(
      z.object({
        papel,
        email: campoEmail.nullish(),
        validadeDias: z.number().int().min(1).max(VALIDADE_MAXIMA_CONVITE_DIAS).default(7),
        enviarPorEmail: z.boolean().default(false),
      }),
      pedido.body,
    )
    if (!podeConcederPapel(pedido.comunidade!.papel, corpo.papel)) throw SEM_PERMISSAO()
    const emailDestino = corpo.email ? corpo.email.trim().toLowerCase() : null
    const convite = await naComunidade(api, pedido, async (c) => {
      try {
        const novo = await criarConvite(c, d.config, {
          comunidadeId: pedido.comunidade!.id,
          papel: corpo.papel,
          email: emailDestino,
          validadeDias: corpo.validadeDias,
          criadoPor: pedido.sessao!.contaId,
        })
        await auditar(
          c,
          pedido,
          'convite.criado',
          { tipo: 'convite', id: novo.id },
          {
            papel: corpo.papel,
            dirigido: emailDestino !== null,
          },
        )
        return novo
      } catch (e) {
        traduzirErroDoBanco(e)
      }
    })
    const link = linkDoConvite(d.config, convite.token)
    if (emailDestino && corpo.enviarPorEmail) {
      // Quem recebe ainda não tem conta: o e-mail sai no idioma de quem convidou (D102).
      d.emSegundoPlano(
        d.correio.enviar({
          para: emailDestino,
          ...emailConviteParaComunidade(idiomaDoPedido(pedido), {
            link,
            expiraEm: convite.expiraEm,
          }),
          chaveDeIdempotencia: convite.id,
        }),
      )
    }
    return { id: convite.id, link, expiraEm: convite.expiraEm }
  })

  app.post('/api/v1/c/:comunidadeId/convites/:conviteId/revogar', naCom, async (pedido) => {
    exigir(pedido, 'convite', 'revogar')
    const conviteId = idDoCaminho(pedido, 'conviteId')
    return naComunidade(api, pedido, async (c) => {
      const r = await c.query(
        `update uj.convites set revogado_em = now()
          where id = $1 and comunidade_id = $2 and revogado_em is null returning id`,
        [conviteId, pedido.comunidade!.id],
      )
      if (!r.rowCount) throw NAO_ENCONTRADO()
      await auditar(c, pedido, 'convite.revogado', { tipo: 'convite', id: conviteId })
      return { ok: true }
    })
  })

  // ---------------------------------------------------------------- auditoria

  app.get('/api/v1/c/:comunidadeId/auditoria', naCom, async (pedido) => {
    exigir(pedido, 'auditoria', 'ler')
    const q = validar(
      z.object({
        antes: z.coerce.number().int().positive().optional(),
        limite: z.coerce.number().int().min(1).max(100).default(50),
      }),
      pedido.query,
    )
    return naComunidade(api, pedido, async (c) => {
      const { rows } = await c.query(
        `select id, momento, conta_id as "contaId", acao, recurso_tipo as "recursoTipo",
                recurso_id as "recursoId", detalhes
           from uj.auditoria
          where comunidade_id = $1 and ($2::bigint is null or id < $2)
          order by id desc limit $3`,
        [pedido.comunidade!.id, q.antes ?? null, q.limite],
      )
      return { registros: rows }
    })
  })
}
