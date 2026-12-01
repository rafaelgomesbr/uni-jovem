import { LIMITES_DE_PEDIDOS, NOME_DO_APP } from '@uj/dominio'
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto'
import type pg from 'pg'
import type { Config } from '../config.ts'
import type { Correio } from '../correio/correio.ts'
import { ErroHttp } from '../http.ts'
import {
  cifrar,
  decifrar,
  gastarTempoDeVerificacao,
  gerarCodigoNumerico,
  gerarToken,
  hashDeCodigo,
  hashDeSenha,
  hashDeToken,
  hmacDeToken,
  iguais,
  senhaConfere,
} from './cripto.ts'
import { emitirAcesso, emitirDesafio, verificarDesafio } from './jwt.ts'
import type { IdentidadeDoProvedor } from './provedores.ts'
import { MENSAGEM_DO_PROBLEMA, problemasDaSenha } from './senha.ts'
import {
  MENSAGEM_MENOR_DE_16,
  MENSAGEM_SEM_CONSENTIMENTO_DE_FE,
  MENSAGEM_SEM_RESPONSAVEL,
  VERSAO_DO_TEXTO,
  type FaixaEtaria,
} from '../privacidade/consentimentos.ts'
import { base32, gerarSegredoTotp, uriDeConfiguracao, verificarTotp } from './totp.ts'

/**
 * Regras de autenticação. Tudo aqui usa o pool `uj_auth` (identidade). Nenhuma
 * função devolve ou registra senha, token cru de terceiros, código ou segredo
 * de 2FA em log. Revisado em 14/11/2026 após revisão de segurança (D14).
 */

export type Plataforma = 'ios' | 'android' | 'web'

export interface DependenciasAuth {
  config: Config
  auth: pg.Pool
  correio: Correio
  /** Trabalho que roda depois da resposta (ex.: e-mail de recuperação). */
  emSegundoPlano: (trabalho: Promise<unknown>) => void
}

/** Erro da autenticação: um ErroHttp com nome próprio, para leitura de log. */
export class ErroDeAuth extends ErroHttp {
  constructor(codigo: string, status: number, mensagem: string) {
    super(codigo, status, mensagem)
    this.name = 'ErroDeAuth'
  }
}

const CREDENCIAIS = () =>
  new ErroDeAuth('credenciais_invalidas', 401, 'E-mail ou senha incorretos.')
const SESSAO_INVALIDA = () =>
  new ErroDeAuth('sessao_invalida', 401, 'Sua sessão terminou. Entre de novo.')
const CODIGO_2FA_INVALIDO = () =>
  new ErroDeAuth('codigo_invalido', 401, 'Código incorreto ou já usado.')
const BLOQUEIO_2FA = () =>
  new ErroDeAuth(
    'segundo_fator_bloqueado',
    429,
    'Muitos códigos errados. Por segurança, espere 15 minutos e tente de novo.',
  )

export const DURACAO_SESSAO_DIAS = 90
/** Teto absoluto de uma família de sessões (o aparelho), mesmo usada todo dia. */
export const VIDA_MAXIMA_DA_FAMILIA_DIAS = 365
const VALIDADE_RECUPERACAO_MIN = 30
export const VALIDADE_CODIGO_MIN = 10
export const TENTATIVAS_CODIGO = 5
const VALIDADE_PROVA_MIN = 10
/** Falhas de segundo fator por conta antes do bloqueio, e a duração do bloqueio. */
export const FALHAS_2FA_ANTES_DO_BLOQUEIO = 5
const BLOQUEIO_2FA_MIN = 15
/** Validade da prova de reautenticação gravada para a exclusão de conta. */
const VALIDADE_REAUTENTICACAO_MIN = 5

export function normalizarEmail(email: string): string {
  return email.trim().toLowerCase()
}

/** Para mostrar a quem tem o convite, sem revelar o endereço inteiro. */
export function mascararEmail(email: string): string {
  const [usuario = '', dominio = ''] = email.split('@')
  return `${usuario.slice(0, 1)}${'•'.repeat(Math.max(1, usuario.length - 1))}@${dominio}`
}

/** Marca curta da senha vigente (não reversível); muda quando a senha muda. */
export function versaoDaSenha(senhaHash: string): string {
  return createHash('sha256').update(senhaHash).digest('base64url').slice(0, 16)
}

export function exigirSenhaBoa(senha: string, dados: { nome?: string; email?: string }): void {
  const problemas = problemasDaSenha(senha, dados)
  if (problemas.length > 0) {
    throw new ErroDeAuth(
      'senha_fraca',
      422,
      problemas.map((p) => MENSAGEM_DO_PROBLEMA[p]).join(' '),
    )
  }
}

export async function emTx<T>(
  pool: pg.Pool,
  trabalho: (c: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const r = await trabalho(c)
    await c.query('commit')
    return r
  } catch (e) {
    await c.query('rollback').catch(() => undefined)
    throw e
  } finally {
    c.release()
  }
}

export async function auditar(
  c: pg.PoolClient | pg.Pool,
  contaId: string | null,
  acao: string,
  detalhes: Record<string, unknown> = {},
): Promise<void> {
  await c.query('insert into uj.auditoria (conta_id, acao, detalhes) values ($1, $2, $3)', [
    contaId,
    acao,
    JSON.stringify(detalhes),
  ])
}

/**
 * Cotas diárias de e-mail (o plano gratuito do Resend tem teto de 100/dia).
 * Cada finalidade tem a sua função no banco, com o limite lá: o papel não
 * escolhe chave nem limite (uj.consumir_cota não é executável pelo app).
 */
export async function cotaDeEmail(
  c: pg.PoolClient | pg.Pool,
  sql:
    | 'select uj.cota_email_recuperacao() as ok'
    | 'select uj.cota_email_convite($1) as ok'
    | 'select uj.cota_email_cadastro() as ok',
  params: unknown[] = [],
) {
  const { rows } = await c.query<{ ok: boolean }>(sql, params)
  return rows[0]?.ok === true
}

// ------------------------------------------------------------ sessões

export interface SessaoAberta {
  acesso: string
  refresh: string
  sessaoId: string
  contaId: string
  segundoFator: false
}

export async function abrirSessao(
  d: DependenciasAuth,
  c: pg.PoolClient | pg.Pool,
  contaId: string,
  opcoes: {
    aparelho: string | null
    plataforma: Plataforma
    familia?: string
    familiaCriadaEm?: Date
    mfaEm?: number | null
    prova?: string | null
  },
): Promise<SessaoAberta> {
  const refresh = gerarToken()
  const { rows } = await c.query<{ id: string }>(
    `insert into uj.sessoes (conta_id, familia, refresh_hash, aparelho, plataforma, expira_em,
                             familia_criada_em)
     values ($1, $2, $3, $4, $5, now() + make_interval(days => $6), coalesce($7, now()))
     returning id`,
    [
      contaId,
      opcoes.familia ?? randomUUID(),
      hashDeToken(refresh),
      opcoes.aparelho?.slice(0, 80) ?? null,
      opcoes.plataforma,
      DURACAO_SESSAO_DIAS,
      opcoes.familiaCriadaEm ?? null,
    ],
  )
  const sessaoId = rows[0]!.id
  const acesso = await emitirAcesso(d.config.JWT_SEGREDO, {
    contaId,
    sessaoId,
    mfaEm: opcoes.mfaEm ?? null,
    prova: opcoes.prova ?? null,
  })
  return { acesso, refresh, sessaoId, contaId, segundoFator: false }
}

/** Sessão válida para pedidos autenticados: não revogada, não vencida, conta ativa. */
export async function sessaoValida(
  d: Pick<DependenciasAuth, 'auth'>,
  sessaoId: string,
  contaId: string,
): Promise<boolean> {
  const { rows } = await d.auth.query(
    `select 1 from uj.sessoes s join uj.contas a on a.id = s.conta_id
      where s.id = $1 and s.conta_id = $2 and s.revogada_em is null
        and s.expira_em > now() and a.estado = 'ativa'`,
    [sessaoId, contaId],
  )
  return rows.length === 1
}

// ------------------------------------------------------------ entrar

export type ResultadoDeEntrada = SessaoAberta | { segundoFator: true; desafio: string }

export interface ContaQueEntra {
  id: string
  senha_hash: string
  totp_ativado_em: Date | null
  plataforma_proprietario: boolean
}

/**
 * Depois da credencial certa (senha ou provedor): desafio de segundo fator
 * para quem LIGOU o 2FA por vontade própria, sessão direta para os demais.
 *
 * O Criador entra como qualquer conta, sem o código no login (pedido do
 * dono). O TOTP dele continua obrigatório e configurado (CHECK de 0001), mas
 * é cobrado onde importa: cada ação de plataforma exige a prova de 2FA
 * recente (D12), pedida na hora por `/api/auth/2fa/provar`. A sessão aberta
 * aqui não traz prova, então o banco não reconhece poder de plataforma nela.
 */
export async function concluirEntrada(
  d: DependenciasAuth,
  conta: ContaQueEntra,
  pedido: { aparelho: string | null; plataforma: Plataforma },
): Promise<ResultadoDeEntrada> {
  if (conta.totp_ativado_em && !conta.plataforma_proprietario) {
    const desafio = await emitirDesafio(d.config.JWT_SEGREDO, {
      contaId: conta.id,
      aparelho: pedido.aparelho,
      plataforma: pedido.plataforma,
      versaoDaSenha: versaoDaSenha(conta.senha_hash),
    })
    return { segundoFator: true, desafio }
  }
  return abrirSessao(d, d.auth, conta.id, pedido)
}

export async function entrar(
  d: DependenciasAuth,
  pedido: { email: string; senha: string; aparelho: string | null; plataforma: Plataforma },
): Promise<ResultadoDeEntrada> {
  const { rows } = await d.auth.query<{
    id: string
    senha_hash: string | null
    estado: string
    totp_ativado_em: Date | null
    plataforma_proprietario: boolean
  }>(
    `select id, senha_hash, estado, totp_ativado_em, plataforma_proprietario
       from uj.contas where email = $1`,
    [normalizarEmail(pedido.email)],
  )
  const conta = rows[0]
  if (!conta || !conta.senha_hash || conta.estado !== 'ativa') {
    await gastarTempoDeVerificacao(pedido.senha)
    throw CREDENCIAIS()
  }
  if (!(await senhaConfere(conta.senha_hash, pedido.senha))) throw CREDENCIAIS()
  return concluirEntrada(d, { ...conta, senha_hash: conta.senha_hash }, pedido)
}

// ------------------------------------------------------------ segundo fator

function hashDoCodigoDeRecuperacao(d: DependenciasAuth, contaId: string, codigo: string): Buffer {
  // HMAC com chave fora do banco: um backup vazado não permite força bruta offline.
  return createHmac('sha256', Buffer.from(d.config.TOTP_CHAVE, 'base64'))
    .update(`recuperacao:${contaId}:${codigo.replace(/[\s-]/g, '').toUpperCase()}`)
    .digest()
}

type ResultadoDoSegundoFator = 'ok' | 'falhou' | 'bloqueado'

/**
 * Confere TOTP ou código de recuperação, sem reuso, com contador de falhas POR
 * CONTA no banco (5 falhas = 15 min de bloqueio). A falha é gravada mesmo que
 * quem chama lance erro depois: por isso devolve o resultado em vez de lançar.
 */
async function conferirSegundoFator(
  d: DependenciasAuth,
  c: pg.PoolClient,
  contaId: string,
  codigo: string,
): Promise<ResultadoDoSegundoFator> {
  const { rows } = await c.query<{
    email: string
    totp_segredo_cifrado: Buffer | null
    totp_ativado_em: Date | null
    totp_ultimo_contador: string | null
    falhas_2fa: number
    bloqueado: boolean
  }>(
    `select email, totp_segredo_cifrado, totp_ativado_em, totp_ultimo_contador, falhas_2fa,
            coalesce(bloqueio_2fa_ate > now(), false) as bloqueado
       from uj.contas where id = $1 for update`,
    [contaId],
  )
  const conta = rows[0]
  if (!conta?.totp_segredo_cifrado || !conta.totp_ativado_em) return 'falhou'
  if (conta.bloqueado) return 'bloqueado'

  const limpo = codigo.replace(/\s/g, '')
  let certo = false
  if (/^\d{6}$/.test(limpo)) {
    const segredo = decifrar(
      Buffer.from(d.config.TOTP_CHAVE, 'base64'),
      conta.totp_segredo_cifrado,
      `totp:${contaId}`,
    )
    const ultimo = conta.totp_ultimo_contador === null ? null : Number(conta.totp_ultimo_contador)
    const aceito = verificarTotp(segredo, limpo, ultimo)
    if (aceito !== null) {
      await c.query('update uj.contas set totp_ultimo_contador = $2 where id = $1', [
        contaId,
        aceito,
      ])
      certo = true
    }
  } else {
    const r = await c.query(
      `update uj.codigos_recuperacao set usado_em = now()
        where conta_id = $1 and codigo_hash = $2 and usado_em is null`,
      [contaId, hashDoCodigoDeRecuperacao(d, contaId, limpo)],
    )
    if (r.rowCount === 1) {
      await auditar(c, contaId, 'conta.codigo_recuperacao_usado')
      certo = true
    }
  }

  if (certo) {
    if (conta.falhas_2fa > 0) {
      await c.query('update uj.contas set falhas_2fa = 0 where id = $1', [contaId])
    }
    return 'ok'
  }

  const falhas = conta.falhas_2fa + 1
  if (falhas >= FALHAS_2FA_ANTES_DO_BLOQUEIO) {
    await c.query(
      `update uj.contas set falhas_2fa = 0, bloqueio_2fa_ate = now() + make_interval(mins => $2)
        where id = $1`,
      [contaId, BLOQUEIO_2FA_MIN],
    )
    await auditar(c, contaId, 'conta.segundo_fator_bloqueado')
    d.emSegundoPlano(
      d.correio.enviar({
        para: conta.email,
        assunto: `Alerta de segurança do ${NOME_DO_APP}`,
        corpo: [
          'Houve várias tentativas de código de verificação erradas na sua conta.',
          `Por segurança, o código extra ao entrar ficou bloqueado por ${BLOQUEIO_2FA_MIN} minutos.`,
          '',
          'Se não foi você, alguém pode conhecer a sua senha: troque-a assim que puder,',
          'em Perfil > Segurança ou pela opção "Esqueci a senha".',
        ].join('\n'),
      }),
    )
  } else {
    await c.query('update uj.contas set falhas_2fa = $2 where id = $1', [contaId, falhas])
  }
  return 'falhou'
}

function lancarSeNaoOk(r: ResultadoDoSegundoFator): void {
  if (r === 'bloqueado') throw BLOQUEIO_2FA()
  if (r === 'falhou') throw CODIGO_2FA_INVALIDO()
}

/**
 * Prova de 2FA recente, gravada só como hash. Para o Criador ela habilita os
 * poderes de plataforma no banco; para as demais contas só serve ao aceite de
 * transferência de propriedade (uj.tem_prova_recente). Sem 2FA, não há prova.
 */
async function gravarProva(c: pg.PoolClient, contaId: string): Promise<string> {
  const prova = gerarToken()
  await c.query(
    `insert into uj.provas_de_plataforma (prova_hash, conta_id, expira_em)
     values ($1, $2, now() + make_interval(mins => $3))`,
    [hashDeToken(prova), contaId, VALIDADE_PROVA_MIN],
  )
  return prova
}

export async function concluirSegundoFator(
  d: DependenciasAuth,
  pedido: { desafio: string; codigo: string },
): Promise<SessaoAberta> {
  const desafio = await verificarDesafio(d.config.JWT_SEGREDO, pedido.desafio)
  if (!desafio) {
    throw new ErroDeAuth('desafio_invalido', 401, 'O tempo para o código acabou. Entre de novo.')
  }
  const r = await emTx(d.auth, async (c) => {
    const { rows } = await c.query<{ senha_hash: string | null; ativa: boolean }>(
      "select senha_hash, estado = 'ativa' as ativa from uj.contas where id = $1",
      [desafio.contaId],
    )
    const conta = rows[0]
    // Senha trocada depois do desafio (ou conta desativada): o desafio não vale mais.
    if (
      !conta?.ativa ||
      !conta.senha_hash ||
      versaoDaSenha(conta.senha_hash) !== desafio.versaoDaSenha
    ) {
      return { resultado: 'desafio_invalido' as const }
    }
    const resultado = await conferirSegundoFator(d, c, desafio.contaId, pedido.codigo)
    if (resultado !== 'ok') return { resultado }
    const prova = await gravarProva(c, desafio.contaId)
    const sessao = await abrirSessao(d, c, desafio.contaId, {
      aparelho: desafio.aparelho,
      plataforma: desafio.plataforma,
      mfaEm: Math.floor(Date.now() / 1000),
      prova,
    })
    return { resultado: 'ok' as const, sessao }
  })
  if (r.resultado === 'desafio_invalido') {
    throw new ErroDeAuth('desafio_invalido', 401, 'O tempo para o código acabou. Entre de novo.')
  }
  lancarSeNaoOk(r.resultado)
  return r.sessao!
}

/** Reprova o segundo fator numa sessão já aberta (antes de ações de plataforma). */
export async function provarSegundoFator(
  d: DependenciasAuth,
  pedido: { contaId: string; sessaoId: string; codigo: string },
): Promise<{ acesso: string }> {
  const r = await emTx(d.auth, async (c) => {
    const resultado = await conferirSegundoFator(d, c, pedido.contaId, pedido.codigo)
    if (resultado !== 'ok') return { resultado }
    const prova = await gravarProva(c, pedido.contaId)
    const acesso = await emitirAcesso(d.config.JWT_SEGREDO, {
      contaId: pedido.contaId,
      sessaoId: pedido.sessaoId,
      mfaEm: Math.floor(Date.now() / 1000),
      prova,
    })
    return { resultado, acesso }
  })
  lancarSeNaoOk(r.resultado)
  return { acesso: r.acesso! }
}

// ------------------------------------------------------------ renovar e sair

/**
 * Refresh rotativo. Um refresh já substituído que reaparece indica cópia do
 * token: a família inteira (o aparelho) é derrubada. O cliente deve renovar
 * uma vez por vez (fila única no app; Web Locks na web). Ver ADR 0003.
 */
export async function renovar(d: DependenciasAuth, refresh: string): Promise<SessaoAberta> {
  const resultado = await emTx(d.auth, async (c) => {
    const { rows } = await c.query<{
      id: string
      conta_id: string
      familia: string
      familia_criada_em: Date
      aparelho: string | null
      plataforma: Plataforma
      expirada: boolean
      velha_demais: boolean
      substituida_em: Date | null
      revogada_em: Date | null
      conta_ativa: boolean
    }>(
      `select s.id, s.conta_id, s.familia, s.familia_criada_em, s.aparelho, s.plataforma,
              s.substituida_em, s.revogada_em, s.expira_em <= now() as expirada,
              s.familia_criada_em <= now() - make_interval(days => $2) as velha_demais,
              a.estado = 'ativa' as conta_ativa
         from uj.sessoes s join uj.contas a on a.id = s.conta_id
        where s.refresh_hash = $1 for update of s`,
      [hashDeToken(refresh), VIDA_MAXIMA_DA_FAMILIA_DIAS],
    )
    const s = rows[0]
    if (!s || s.revogada_em || s.expirada || s.velha_demais || !s.conta_ativa) {
      return { tipo: 'invalida' as const }
    }
    if (s.substituida_em) {
      await c.query(
        `update uj.sessoes set revogada_em = now(), motivo_revogacao = 'reuso_de_refresh'
          where familia = $1 and revogada_em is null`,
        [s.familia],
      )
      await c.query('select uj.descartar_provas($1)', [s.conta_id])
      await auditar(c, s.conta_id, 'sessao.reuso_de_refresh', { familia: s.familia })
      return { tipo: 'reuso' as const }
    }
    await c.query(
      'update uj.sessoes set substituida_em = now(), ultimo_uso_em = now() where id = $1',
      [s.id],
    )
    const nova = await abrirSessao(d, c, s.conta_id, {
      aparelho: s.aparelho,
      plataforma: s.plataforma,
      familia: s.familia,
      familiaCriadaEm: s.familia_criada_em,
    })
    return { tipo: 'ok' as const, nova }
  })
  if (resultado.tipo !== 'ok') throw SESSAO_INVALIDA()
  return resultado.nova
}

/** Sai do aparelho: revoga a família da sessão e descarta as provas de 2FA. */
export async function sair(d: DependenciasAuth, sessaoId: string, contaId: string): Promise<void> {
  await emTx(d.auth, async (c) => {
    await c.query(
      `update uj.sessoes set revogada_em = now(), motivo_revogacao = 'saiu'
        where familia = (select familia from uj.sessoes where id = $1) and revogada_em is null`,
      [sessaoId],
    )
    await c.query('select uj.descartar_provas($1)', [contaId])
  })
}

// ------------------------------------------------------------ recuperação de senha

/**
 * Sempre "aceito": a resposta não revela se o e-mail tem conta. O trabalho
 * (procurar a conta, gravar o link, enviar) roda depois da resposta, para que
 * o tempo de resposta também não revele.
 */
export function pedirRecuperacao(d: DependenciasAuth, email: string): void {
  d.emSegundoPlano(
    (async () => {
      const token = gerarToken()
      const conta = await emTx(d.auth, async (c) => {
        const { rows } = await c.query<{ id: string; email: string }>(
          // Conta criada por Google ou Apple (sem senha) também cria a primeira
          // senha por aqui. O Criador sem senha só pelo primeiro acesso.
          `select id, email from uj.contas
            where email = $1 and estado = 'ativa'
              and (senha_hash is not null or not plataforma_proprietario)`,
          [normalizarEmail(email)],
        )
        const a = rows[0]
        if (!a) return null
        if (!(await cotaDeEmail(c, 'select uj.cota_email_recuperacao() as ok'))) return null
        await c.query(
          `update uj.recuperacoes_senha set usado_em = now()
            where conta_id = $1 and finalidade = 'senha' and usado_em is null`,
          [a.id],
        )
        await c.query(
          `insert into uj.recuperacoes_senha (conta_id, finalidade, token_hash, expira_em)
           values ($1, 'senha', $2, now() + make_interval(mins => $3))`,
          [a.id, hashDeToken(token), VALIDADE_RECUPERACAO_MIN],
        )
        return a
      })
      if (!conta) return
      const link = new URL(`/redefinir-senha#t=${token}`, d.config.URL_PUBLICA).toString()
      await d.correio.enviar({
        para: conta.email,
        assunto: `Redefinição de senha do ${NOME_DO_APP}`,
        corpo: [
          `Recebemos um pedido para redefinir a senha da sua conta no ${NOME_DO_APP}.`,
          '',
          `Para criar uma senha nova, abra este link em até ${VALIDADE_RECUPERACAO_MIN} minutos:`,
          link,
          '',
          'Se não foi você, ignore esta mensagem. Sua senha atual continua valendo.',
        ].join('\n'),
      })
    })(),
  )
}

export async function redefinirSenha(
  d: DependenciasAuth,
  pedido: { token: string; senha: string },
): Promise<void> {
  await emTx(d.auth, async (c) => {
    const { rows } = await c.query<{ rid: string; conta_id: string; nome: string; email: string }>(
      `select r.id as rid, a.id as conta_id, a.nome, a.email
         from uj.recuperacoes_senha r join uj.contas a on a.id = r.conta_id
        where r.token_hash = $1 and r.finalidade = 'senha' and r.usado_em is null
          and r.expira_em > now() and a.estado = 'ativa'
        for update of r`,
      [hashDeToken(pedido.token)],
    )
    const r = rows[0]
    if (!r) {
      throw new ErroDeAuth(
        'link_invalido',
        401,
        'Este link não vale mais. Peça um novo na tela de recuperação.',
      )
    }
    exigirSenhaBoa(pedido.senha, r)
    await c.query('update uj.contas set senha_hash = $2 where id = $1', [
      r.conta_id,
      await hashDeSenha(pedido.senha),
    ])
    await c.query('update uj.recuperacoes_senha set usado_em = now() where id = $1', [r.rid])
    await c.query(
      `update uj.sessoes set revogada_em = now(), motivo_revogacao = 'senha_redefinida'
        where conta_id = $1 and revogada_em is null`,
      [r.conta_id],
    )
    await c.query('select uj.descartar_provas($1)', [r.conta_id])
    await auditar(c, r.conta_id, 'conta.senha_redefinida')
  })
}

// ------------------------------------------------------------ convites

export type FuncaoNoConvite = 'membro' | 'lider'

export interface SituacaoDoConvite {
  situacao: 'valido' | 'expirado' | 'revogado' | 'usado' | 'indisponivel' | 'inexistente'
  /** O nome só quando o convite vale (`situacao: 'valido'`); senão nulo. */
  comunidade?: { nome: string | null; cor: string }
  papel?: string
  emailDestinoMascarado?: string | null
  /**
   * D97: convite de ministério (o nome do ministério é o departamento, que todo membro vê). O
   * nome só quando o convite vale; senão nulo.
   */
  ministerio?: { nome: string | null; funcao: FuncaoNoConvite } | null
  /**
   * D101: convite de convocação (o encontro e a função). Só quando o convite vale (e para o app
   * que manda `entendeConvocacao`); senão `null`.
   */
  convocacao?: {
    eventoId: string
    titulo: string | null
    inicio: Date | null
    fuso: string | null
    funcao: string
  } | null
}

/**
 * D97, compatibilidade: o app das lojas de antes do convite de ministério (build 18 e a web
 * `/app` antiga) não sabe mostrar nem aceitar convite de ministério. O app novo manda
 * `entendeMinisterio: true`; sem isso, a prévia do convite de ministério responde `indisponivel`
 * (que o app antigo já conhece) e o aceite e os cadastros, 409 `atualize_o_app`.
 */
export const ATUALIZE_O_APP = () =>
  new ErroDeAuth('atualize_o_app', 409, `Atualize o ${NOME_DO_APP} para entrar no ministério.`)

/**
 * D101, a mesma compatibilidade para o convite de convocação: o app de antes dele não sabe
 * mostrar o encontro nem levar a pessoa a ele. O app novo manda `entendeConvocacao: true`.
 */
export const ATUALIZE_O_APP_PARA_A_CONVOCACAO = () =>
  new ErroDeAuth('atualize_o_app', 409, `Atualize o ${NOME_DO_APP} para responder à convocação.`)

/**
 * O que o aceite fez (D97). `vinculoId` nulo quando virou pedido de entrada. D101: no convite de
 * convocação, `eventoId` é o encontro em que a pessoa ficou convocada (confirmada).
 */
export interface ResultadoDoAceite {
  resultado: 'entrou' | 'pedido_enviado' | 'ja_participava'
  comunidadeId: string
  ministerioId: string | null
  vinculoId: string | null
  eventoId?: string | null
}

function hmacDoConvite(d: DependenciasAuth, token: string): Buffer {
  return hmacDeToken(token, d.config.CONVITE_SEGREDO)
}

interface LinhaDoConvite {
  convite_id: string
  comunidade_id: string
  /** Nulo quando o convite não vale (0041). */
  comunidade_nome: string | null
  comunidade_cor: string
  papel: string
  email_destino: string | null
  situacao: SituacaoDoConvite['situacao']
  ministerio_id: string | null
  ministerio_nome: string | null
  funcao_no_ministerio: FuncaoNoConvite | null
  /** D101 (0042): convite de convocação. Título, início e fuso nulos quando o convite não vale. */
  evento_id: string | null
  evento_titulo: string | null
  evento_inicio: Date | null
  evento_fuso: string | null
  /** Nula quando o convite não vale (0042). */
  funcao: string | null
  usos_maximos: number
}

async function lerConvite(
  c: pg.PoolClient | pg.Pool,
  d: DependenciasAuth,
  token: string,
): Promise<LinhaDoConvite | undefined> {
  return (
    await c.query<LinhaDoConvite>('select * from uj.consultar_convite($1)', [
      hmacDoConvite(d, token),
    ])
  ).rows[0]
}

export async function consultarConvite(
  d: DependenciasAuth,
  token: string,
  entendeMinisterio = false,
  entendeConvocacao = false,
): Promise<SituacaoDoConvite> {
  const c = await lerConvite(d.auth, d, token)
  if (!c) return { situacao: 'inexistente' }
  // App antigo com convite de ministério ou de convocação: `indisponivel`, sem os nomes (como
  // todo convite que não vale para quem pergunta).
  const paraAppAntigo =
    (c.ministerio_id !== null && !entendeMinisterio) || (c.evento_id !== null && !entendeConvocacao)
  const situacao = paraAppAntigo ? 'indisponivel' : c.situacao
  const vale = situacao === 'valido'
  return {
    situacao,
    comunidade: { nome: vale ? c.comunidade_nome : null, cor: c.comunidade_cor },
    papel: c.papel,
    emailDestinoMascarado: c.email_destino ? mascararEmail(c.email_destino) : null,
    ministerio:
      c.ministerio_id && c.funcao_no_ministerio
        ? { nome: vale ? c.ministerio_nome : null, funcao: c.funcao_no_ministerio }
        : null,
    // Só o convite que vale diz o encontro e a função: o link vencido, usado ou cancelado (e o
    // que o app antigo não entende) não conta para quem o tem de que encontro era.
    convocacao:
      vale && c.evento_id && c.funcao
        ? {
            eventoId: c.evento_id,
            titulo: c.evento_titulo,
            inicio: c.evento_inicio,
            fuso: c.evento_fuso,
            funcao: c.funcao,
          }
        : null,
  }
}

const MENSAGEM_DO_CONVITE: Record<string, string> = {
  UJ001: 'Este convite não vale mais. Peça um novo a quem convidou você.',
  // Dois aceites ao mesmo tempo esbarraram (a conta travada evita quase sempre; isto é a rede).
  '23505': 'Recebemos dois pedidos ao mesmo tempo. Abra o convite de novo para conferir.',
  UJ002: 'Este convite foi enviado para outro e-mail.',
  UJ003: 'Você já participa desta comunidade.',
  UJ004: 'Sua conta não está ativa.',
  UJ005: 'Este e-mail já tem conta. Entre com ela para aceitar o convite.',
  UJ080:
    'Esta comunidade chegou ao limite de 30 participantes enquanto não é verificada. Fale com quem convidou você.',
  UJ084: `Você já tem ${LIMITES_DE_PEDIDOS.pendentesPorConta} pedidos de entrada esperando resposta. Espere uma resposta ou desista de um deles em "Meus pedidos".`,
  UJ085: `Seu pedido para esta comunidade não foi aprovado há pouco tempo. Você pode pedir de novo ${LIMITES_DE_PEDIDOS.diasDepoisDeRecusa} dias depois da resposta.`,
  UJ088: 'Sua participação nesta comunidade está pausada pela liderança. Fale com ela para voltar.',
  // D101: quem saiu ou foi removido só volta por link de um admin (0042).
  UJ114: 'Você não pode entrar nesta comunidade por este link. Fale com a liderança.',
  UJ111: 'Este ministério foi arquivado pela liderança. Peça um convite novo a quem convidou você.',
  // D101: o encontro do convite de convocação foi cancelado, encerrado ou já aconteceu.
  UJ113: 'Este encontro foi cancelado ou já aconteceu. Fale com quem convidou você.',
  // O aceite do convite de ministério ia criar vínculo ou pedido sem o TC-03 ou sem o responsável.
  UJ112: MENSAGEM_SEM_CONSENTIMENTO_DE_FE,
  UJ087: MENSAGEM_SEM_RESPONSAVEL,
  // Quem criou um convite de líder tentou usá-lo em si mesmo (0041).
  NINGUEM_SE_NOMEIA:
    'Este convite é para outra pessoa: ninguém se torna líder pelo próprio convite.',
}
const CODIGO_DO_CONVITE: Record<string, string> = {
  UJ001: 'convite_indisponivel',
  '23505': 'conflito',
  UJ002: 'convite_de_outro_email',
  UJ003: 'ja_participa',
  UJ004: 'conta_inativa',
  UJ005: 'conta_existente',
  UJ080: 'limite_de_participantes',
  UJ084: 'limite_de_pedidos',
  UJ085: 'pedido_recusado_recentemente',
  UJ088: 'vinculo_desativado',
  UJ114: 'vinculo_removido',
  UJ111: 'ministerio_arquivado',
  UJ113: 'encontro_indisponivel',
  // Os mesmos códigos e respostas da validação de hoje (rota e serviço do convite comum).
  UJ112: 'dados_invalidos',
  UJ087: 'responsavel_necessario',
  NINGUEM_SE_NOMEIA: 'proprio_convite_de_lider',
}
const STATUS_DO_CONVITE: Record<string, number> = {
  UJ112: 400,
  UJ087: 422,
  NINGUEM_SE_NOMEIA: 403,
}

/** Sem o TC-03: a mesma resposta que a validação da rota dava antes (400, `dados_invalidos`). */
const SEM_CONSENTIMENTO_DE_FE = () =>
  new ErroHttp('dados_invalidos', 400, MENSAGEM_SEM_CONSENTIMENTO_DE_FE)

export function traduzirErroDeConvite(e: unknown): never {
  const erro = e as { code?: string; message?: string }
  const codigo =
    erro.code === '42501' && erro.message?.includes('ninguem se nomeia lider')
      ? 'NINGUEM_SE_NOMEIA'
      : erro.code
  if (codigo && MENSAGEM_DO_CONVITE[codigo]) {
    throw new ErroDeAuth(
      CODIGO_DO_CONVITE[codigo]!,
      STATUS_DO_CONVITE[codigo] ?? 409,
      MENSAGEM_DO_CONVITE[codigo]!,
    )
  }
  throw e
}

/**
 * Aceite na transação de quem chama, pela conta dada (existente ou recém-criada). O convite de
 * ministério (D97, 0041) vai por `uj.aceitar_convite_de_ministerio`, que já grava o TC-03 (no
 * vínculo novo ou no pedido de entrada) e decide entre entrar e pedir; o de comunidade, pelo
 * aceite de sempre, com o TC-03 em seguida. `responsavel` é a ciência do responsável (16 e 17);
 * `consentimento`, o TC-03 marcado na tela. No convite de ministério, quem já é membro ativo da
 * comunidade passa sem os dois (a função decide, com o vínculo travado); no comum, o TC-03 é
 * sempre exigido.
 */
export async function aceitarNaTransacao(
  c: pg.PoolClient,
  d: DependenciasAuth,
  pedido: {
    token: string
    contaId: string
    forma: Plataforma
    responsavel: boolean | null
    consentimento: boolean
    /** D97: o app sabe lidar com convite de ministério (o app antigo não manda). */
    entendeMinisterio: boolean
    /** D101: o app sabe lidar com convite de convocação (o app antigo não manda). */
    entendeConvocacao?: boolean
  },
): Promise<ResultadoDoAceite> {
  const hmac = hmacDoConvite(d, pedido.token)
  const convite = await lerConvite(c, d, pedido.token)
  if (convite?.ministerio_id && !pedido.entendeMinisterio) throw ATUALIZE_O_APP()
  if (convite?.evento_id && !pedido.entendeConvocacao) throw ATUALIZE_O_APP_PARA_A_CONVOCACAO()
  if (convite?.evento_id) {
    // D101 (0042): convoca e, para quem ainda não é da comunidade, cria o vínculo de membro com o
    // TC-03 (a função decide, com o vínculo travado, se o consentimento é exigido).
    try {
      const { rows } = await c.query<{
        resultado: 'entrou' | 'ja_participava'
        comunidade_id: string
        evento_id: string
        vinculo_id: string
      }>(
        `select resultado, comunidade_id, evento_id, vinculo_id
           from uj.aceitar_convite_de_convocacao($1, $2, $3, $4, $5, $6)`,
        [
          hmac,
          pedido.contaId,
          VERSAO_DO_TEXTO['TC-03'],
          pedido.forma,
          pedido.responsavel,
          pedido.consentimento,
        ],
      )
      const r = rows[0]!
      return {
        resultado: r.resultado,
        comunidadeId: r.comunidade_id,
        ministerioId: null,
        vinculoId: r.vinculo_id,
        eventoId: r.evento_id,
      }
    } catch (e) {
      traduzirErroDeConvite(e)
    }
  }
  if (convite?.ministerio_id) {
    try {
      const { rows } = await c.query<{
        resultado: ResultadoDoAceite['resultado']
        comunidade_id: string
        ministerio_id: string
        vinculo_id: string | null
      }>(
        `select resultado, comunidade_id, ministerio_id, vinculo_id
           from uj.aceitar_convite_de_ministerio($1, $2, $3, $4, $5, $6)`,
        [
          hmac,
          pedido.contaId,
          VERSAO_DO_TEXTO['TC-03'],
          pedido.forma,
          pedido.responsavel,
          pedido.consentimento,
        ],
      )
      const r = rows[0]!
      return {
        resultado: r.resultado,
        comunidadeId: r.comunidade_id,
        ministerioId: r.ministerio_id,
        vinculoId: r.vinculo_id,
      }
    } catch (e) {
      traduzirErroDeConvite(e)
    }
  }
  if (!pedido.consentimento) throw SEM_CONSENTIMENTO_DE_FE()
  let vinculoId: string
  try {
    const { rows } = await c.query<{ v: string }>('select uj.aceitar_convite($1, $2) as v', [
      hmac,
      pedido.contaId,
    ])
    vinculoId = rows[0]!.v
  } catch (e) {
    traduzirErroDeConvite(e)
  }
  await registrarConsentimento(
    c,
    pedido.contaId,
    vinculoId,
    'TC-03',
    pedido.forma,
    pedido.responsavel,
  )
  return {
    resultado: 'entrou',
    comunidadeId: convite!.comunidade_id,
    ministerioId: null,
    vinculoId,
  }
}

/** Por que o convite não vale, em linguagem de gente (mesmas situações de consultar_convite). */
const MENSAGEM_DA_SITUACAO: Record<string, string> = {
  revogado: 'Este convite foi cancelado por quem convidou. Peça um novo.',
  expirado: 'Este convite venceu. Peça um novo a quem convidou você.',
  usado: 'Este convite já foi usado. Peça um novo a quem convidou você.',
  indisponivel: 'Esta comunidade não está recebendo novas pessoas agora.',
  inexistente: MENSAGEM_DO_CONVITE['UJ001']!,
}

/**
 * Convite que não vale: o código continua `convite_indisponivel` (o mesmo do
 * aceite atômico) e a `situacao` diz o motivo, para a tela explicar.
 */
function conviteIndisponivel(
  situacao: string,
  deMinisterio = false,
  papel = 'membro',
  deConvocacao = false,
): ErroDeAuth {
  // D97: o convite de ministério "indisponível" é o ministério arquivado, quem convidou que não
  // pode mais dar aquilo ou a igreja que não recebe gente agora; o convite de coordenador ou
  // admin, também quem o criou ter deixado de administrar a comunidade (0041). D101: o de
  // convocação, o encontro cancelado, encerrado ou que já aconteceu, ou quem convidou sem poder
  // mais convocar (0042).
  const mensagem =
    situacao !== 'indisponivel'
      ? MENSAGEM_DA_SITUACAO[situacao]
      : deConvocacao
        ? 'Este convite para o encontro não vale mais. Fale com quem convidou você.'
        : deMinisterio
          ? 'Este convite do ministério não vale mais. Peça um convite novo a quem convidou você.'
          : papel !== 'membro'
            ? 'Este convite não vale mais. Peça um novo a quem administra a comunidade.'
            : MENSAGEM_DA_SITUACAO[situacao]
  const erro = new ErroDeAuth(
    'convite_indisponivel',
    409,
    mensagem ?? MENSAGEM_DO_CONVITE['UJ001']!,
  ) as ErroDeAuth & { extra?: Record<string, unknown> }
  erro.extra = { situacao: situacao in MENSAGEM_DA_SITUACAO ? situacao : 'inexistente' }
  return erro
}

export const MENOR_DE_16 = () => new ErroDeAuth('menor_de_16', 422, MENSAGEM_MENOR_DE_16)

const COTA_ESGOTADA = () =>
  new ErroDeAuth(
    'cota_de_envio',
    429,
    'Muitos envios de e-mail hoje. Tente de novo amanhã ou peça ajuda a quem convidou você.',
  )

/**
 * Passo 1 da conta nova: confere o convite e manda o código ao e-mail.
 *
 * A resposta é a MESMA quando o e-mail já tem conta: nesse caso a mensagem
 * enviada diz "você já tem conta, entre para aceitar", e o identificador
 * devolvido não corresponde a nenhuma verificação. Assim o link de convite não
 * vira um verificador de quem tem conta.
 */
export async function iniciarCadastroPorConvite(
  d: DependenciasAuth,
  pedido: {
    token: string
    nome: string
    email: string
    whatsapp: string | null
    faixaEtaria?: FaixaEtaria | 'menos_16' | undefined
  },
): Promise<{ verificacaoId: string }> {
  // TC-01: menor de 16 para aqui, sem gravar nada e sem consumir o convite.
  if (pedido.faixaEtaria === 'menos_16') throw MENOR_DE_16()
  if (d.correio.modo === 'desligado') {
    throw new ErroDeAuth(
      'cadastro_indisponivel',
      503,
      'O envio de códigos por e-mail está indisponível agora. Tente de novo mais tarde.',
    )
  }
  const email = normalizarEmail(pedido.email)
  const primeiroNome = pedido.nome.trim().split(/\s+/)[0]
  const { rows } = await d.auth.query<{
    convite_id: string
    email_destino: string | null
    situacao: string
  }>('select convite_id, email_destino, situacao from uj.consultar_convite($1)', [
    hmacDoConvite(d, pedido.token),
  ])
  const convite = rows[0]
  if (!convite || convite.situacao !== 'valido') traduzirErroDeConvite({ code: 'UJ001' })
  // Quem tem o link já vê o e-mail mascarado do destino; confirmar a divergência não vaza nada novo.
  if (convite.email_destino && convite.email_destino !== email) {
    traduzirErroDeConvite({ code: 'UJ002' })
  }

  if (!(await cotaDeEmail(d.auth, 'select uj.cota_email_convite($1) as ok', [convite.convite_id])))
    throw COTA_ESGOTADA()

  const verificacaoId = randomUUID()
  const existe = await d.auth.query('select 1 from uj.contas where email = $1', [email])
  if (existe.rows.length > 0) {
    await d.correio.enviar({
      para: email,
      assunto: `Seu convite para o ${NOME_DO_APP}`,
      corpo: [
        `Olá, ${primeiroNome}!`,
        '',
        `Você recebeu um convite, mas este e-mail já tem conta no ${NOME_DO_APP}.`,
        'Entre com a sua conta e abra o link do convite de novo para aceitar.',
        '',
        'Se você não pediu isto, ignore esta mensagem.',
      ].join('\n'),
      chaveDeIdempotencia: verificacaoId,
    })
    return { verificacaoId }
  }

  const codigo = gerarCodigoNumerico()
  await d.auth.query(
    `insert into uj.verificacoes_email (id, email, codigo_hash, finalidade, convite_id, expira_em)
     values ($1, $2, $3, 'convite', $4, now() + make_interval(mins => $5))`,
    [
      verificacaoId,
      email,
      hashDeCodigo(codigo, verificacaoId),
      convite.convite_id,
      VALIDADE_CODIGO_MIN,
    ],
  )
  await d.correio.enviar({
    para: email,
    // O código não vai no assunto: ele apareceria na notificação da tela bloqueada.
    assunto: `Seu código de verificação do ${NOME_DO_APP}`,
    corpo: [
      `Olá, ${primeiroNome}!`,
      '',
      `Seu código de verificação é ${codigo}.`,
      `Ele vale por ${VALIDADE_CODIGO_MIN} minutos.`,
      '',
      'Se você não pediu este código, ignore esta mensagem.',
    ].join('\n'),
    chaveDeIdempotencia: verificacaoId,
  })
  return { verificacaoId }
}

/** Passo 2 da conta nova: confere o código, cria conta e vínculo, abre a sessão. */
export async function concluirCadastroPorConvite(
  d: DependenciasAuth,
  pedido: {
    token: string
    verificacaoId: string
    codigo: string
    nome: string
    whatsapp: string | null
    senha: string
    aparelho: string | null
    plataforma: Plataforma
    /** TC-01 (a rota já recusou menos de 16), TC-02 e TC-03 aceitos na tela. */
    faixaEtaria: FaixaEtaria
    responsavelCiente: boolean
    entendeMinisterio: boolean
    /** D101: o app sabe lidar com convite de convocação. */
    entendeConvocacao?: boolean
  },
): Promise<SessaoAberta & { convite: ResultadoDoAceite }> {
  // Primeiro o código, numa transação curta (a tentativa errada precisa ficar gravada).
  const email = await emTx(d.auth, async (c) => {
    const { rows } = await c.query<{
      email: string
      codigo_hash: Buffer
      tentativas: number
      vencida: boolean
      consumido_em: Date | null
    }>(
      `select email, codigo_hash, tentativas, expira_em <= now() as vencida, consumido_em
         from uj.verificacoes_email where id = $1 and finalidade = 'convite' for update`,
      [pedido.verificacaoId],
    )
    const v = rows[0]
    if (!v || v.consumido_em || v.vencida || v.tentativas >= TENTATIVAS_CODIGO) return null
    if (!iguais(v.codigo_hash, hashDeCodigo(pedido.codigo.trim(), pedido.verificacaoId))) {
      await c.query('update uj.verificacoes_email set tentativas = tentativas + 1 where id = $1', [
        pedido.verificacaoId,
      ])
      return 'errado' as const
    }
    return v.email
  })
  if (email === null) {
    throw new ErroDeAuth('codigo_vencido', 410, 'Este código venceu. Peça um novo.')
  }
  if (email === 'errado') {
    throw new ErroDeAuth(
      'codigo_invalido',
      422,
      'Código incorreto. Confira o e-mail e tente de novo.',
    )
  }

  exigirSenhaBoa(pedido.senha, { nome: pedido.nome, email })
  const senhaHash = await hashDeSenha(pedido.senha)

  return emTx(d.auth, async (c) => {
    const consumida = await c.query<{ convite_id: string }>(
      `update uj.verificacoes_email set consumido_em = now()
        where id = $1 and consumido_em is null returning convite_id`,
      [pedido.verificacaoId],
    )
    if (consumida.rowCount !== 1) {
      throw new ErroDeAuth('codigo_vencido', 410, 'Este código já foi usado. Peça um novo.')
    }
    // O e-mail foi verificado para ESTE convite; outro token não aproveita a verificação.
    const doToken = await lerConvite(c, d, pedido.token)
    if (doToken?.convite_id !== consumida.rows[0]!.convite_id) {
      traduzirErroDeConvite({ code: 'UJ001' })
    }
    // Antes de criar a conta: o app antigo não leva a pessoa ao ministério (a transação desfaz
    // inclusive o uso do código, que continua valendo depois de atualizar o app).
    if (doToken!.ministerio_id && !pedido.entendeMinisterio) throw ATUALIZE_O_APP()
    if (doToken!.evento_id && !pedido.entendeConvocacao) throw ATUALIZE_O_APP_PARA_A_CONVOCACAO()
    let contaId: string
    let vinculoId: string | null
    try {
      // Com convite de ministério ou de convocação, só a conta nasce aqui (vínculo nulo); o
      // aceite vem abaixo.
      const { rows } = await c.query<{ conta_id: string; vinculo_id: string | null }>(
        'select conta_id, vinculo_id from uj.criar_conta_por_convite($1, $2, $3, $4, $5)',
        [hmacDoConvite(d, pedido.token), pedido.nome, email, pedido.whatsapp, senhaHash],
      )
      contaId = rows[0]!.conta_id
      vinculoId = rows[0]!.vinculo_id
    } catch (e) {
      traduzirErroDeConvite(e)
    }
    // Registro versionado: idade (TC-01), termos (TC-02) e fé na comunidade (TC-03).
    await c.query('select uj.declarar_faixa_etaria($1, $2, $3, $4)', [
      contaId,
      pedido.faixaEtaria,
      VERSAO_DO_TEXTO['TC-01'],
      pedido.plataforma,
    ])
    await registrarConsentimento(c, contaId, null, 'TC-02', pedido.plataforma, null)
    const responsavel = pedido.faixaEtaria === '16_17' ? pedido.responsavelCiente : null
    let convite: ResultadoDoAceite
    if (vinculoId === null) {
      // A rota já exigiu o TC-03 e, para 16 e 17, o responsável.
      convite = await aceitarNaTransacao(c, d, {
        token: pedido.token,
        contaId,
        forma: pedido.plataforma,
        responsavel,
        consentimento: true,
        entendeMinisterio: pedido.entendeMinisterio,
        entendeConvocacao: pedido.entendeConvocacao === true,
      })
    } else {
      await registrarConsentimento(c, contaId, vinculoId, 'TC-03', pedido.plataforma, responsavel)
      convite = {
        resultado: 'entrou',
        comunidadeId: doToken!.comunidade_id,
        ministerioId: null,
        vinculoId,
      }
    }
    const sessao = await abrirSessao(d, c, contaId, {
      aparelho: pedido.aparelho,
      plataforma: pedido.plataforma,
    })
    return { ...sessao, convite }
  })
}

async function registrarConsentimento(
  c: pg.PoolClient,
  contaId: string,
  vinculoId: string | null,
  texto: 'TC-02' | 'TC-03',
  forma: Plataforma,
  confirmacao: boolean | null,
): Promise<void> {
  await c.query('select uj.registrar_consentimento($1, null, $2, $3, $4, $5, null, $6)', [
    contaId,
    vinculoId,
    texto,
    VERSAO_DO_TEXTO[texto],
    forma,
    confirmacao,
  ])
}

/**
 * Conta existente aceita o convite (já autenticada), com o consentimento sobre
 * a fé daquela comunidade (TC-03). Conta criada antes da F18 declara a idade
 * aqui (TC-01); 16 e 17 anos confirmam a ciência do responsável. D97: no convite
 * de ministério, quem já é membro ativo da comunidade não repete o TC-03 nem a
 * ciência do responsável (`uj.aceitar_convite_de_ministerio` decide e recusa
 * só quando vai criar vínculo ou pedido).
 */
export async function aceitarConviteComConta(
  d: DependenciasAuth,
  pedido: {
    contaId: string
    sessaoId: string
    token: string
    faixaEtaria: FaixaEtaria | 'menos_16' | undefined
    responsavelCiente: boolean
    consentimentoFe: boolean
    entendeMinisterio: boolean
    /** D101: o app sabe lidar com convite de convocação. */
    entendeConvocacao?: boolean
  },
): Promise<ResultadoDoAceite> {
  if (pedido.faixaEtaria === 'menos_16') throw MENOR_DE_16()
  const declarada: FaixaEtaria | undefined = pedido.faixaEtaria
  return emTx(d.auth, async (c) => {
    const conta = (
      await c.query<{
        email: string
        faixa_etaria: FaixaEtaria | null
        plataforma: Plataforma | null
      }>(
        `select a.email, a.faixa_etaria,
                (select plataforma from uj.sessoes where id = $2) as plataforma
           from uj.contas a where a.id = $1`,
        [pedido.contaId, pedido.sessaoId],
      )
    ).rows[0]
    // Primeiro o convite (existe, não revogado, no prazo, com uso, comunidade
    // ativa, e-mail certo); só depois a idade. Pedir a faixa de idade para um
    // convite que não vale faria a pessoa responder à toa. O aceite atômico
    // (uj.aceitar_convite) confere tudo de novo, com o convite travado.
    const convite = await lerConvite(c, d, pedido.token)
    if (convite?.ministerio_id && !pedido.entendeMinisterio) throw ATUALIZE_O_APP()
    if (convite?.evento_id && !pedido.entendeConvocacao) throw ATUALIZE_O_APP_PARA_A_CONVOCACAO()
    if (!convite || convite.situacao !== 'valido') {
      throw conviteIndisponivel(
        convite?.situacao ?? 'inexistente',
        !!convite?.ministerio_id,
        convite?.papel,
        !!convite?.evento_id,
      )
    }
    if (convite.email_destino !== null && convite.email_destino !== conta?.email) {
      traduzirErroDeConvite({ code: 'UJ002' })
    }
    // Convite de ministério (D97) e de convocação (D101): quem já é membro não repete o TC-03 nem
    // a ciência do responsável; a função do banco decide, com o vínculo travado.
    const deMinisterio = convite.ministerio_id !== null || convite.evento_id !== null
    // Convite comum: o TC-03 continua obrigatório, como sempre.
    if (!deMinisterio && !pedido.consentimentoFe) throw SEM_CONSENTIMENTO_DE_FE()
    const forma = conta?.plataforma ?? 'web'
    let faixa = conta?.faixa_etaria ?? null
    if (!faixa) {
      if (!declarada) {
        throw new ErroDeAuth(
          'faixa_etaria_necessaria',
          422,
          'Antes de entrar na comunidade, informe a sua faixa de idade.',
        )
      }
      faixa = declarada
      await c.query('select uj.declarar_faixa_etaria($1, $2, $3, $4)', [
        pedido.contaId,
        faixa,
        VERSAO_DO_TEXTO['TC-01'],
        forma,
      ])
    }
    if (!deMinisterio && faixa === '16_17' && !pedido.responsavelCiente) {
      throw new ErroDeAuth('responsavel_necessario', 422, MENSAGEM_SEM_RESPONSAVEL)
    }
    return aceitarNaTransacao(c, d, {
      token: pedido.token,
      contaId: pedido.contaId,
      forma,
      responsavel: faixa === '16_17' ? pedido.responsavelCiente : null,
      consentimento: pedido.consentimentoFe,
      entendeMinisterio: pedido.entendeMinisterio,
      entendeConvocacao: pedido.entendeConvocacao === true,
    })
  })
}

// ------------------------------------------------------------ reautenticação e exclusão

/**
 * Confere senha e, se ligado, o segundo fator, para ações irreversíveis da
 * própria conta (excluir conta). Mesma resposta genérica do login para senha
 * errada; a falha de código conta no bloqueio por conta (falhas_2fa).
 */
export async function reautenticar(
  d: DependenciasAuth,
  pedido: { contaId: string; senha: string; codigo: string | null },
): Promise<void> {
  const conta = (
    await d.auth.query<{ senha_hash: string | null; totp_ativado_em: Date | null }>(
      "select senha_hash, totp_ativado_em from uj.contas where id = $1 and estado = 'ativa'",
      [pedido.contaId],
    )
  ).rows[0]
  if (!conta?.senha_hash) {
    await gastarTempoDeVerificacao(pedido.senha)
    throw CREDENCIAIS()
  }
  if (!(await senhaConfere(conta.senha_hash, pedido.senha))) throw CREDENCIAIS()
  if (!conta.totp_ativado_em) return
  if (!pedido.codigo) {
    throw new ErroDeAuth(
      'segundo_fator_necessario',
      401,
      'Informe o código do seu autenticador para continuar.',
    )
  }
  const codigo = pedido.codigo
  const r = await emTx(d.auth, (c) => conferirSegundoFator(d, c, pedido.contaId, codigo))
  lancarSeNaoOk(r)
}

/**
 * Reautenticação por Google ou Apple (conta criada só pelo provedor não tem
 * senha). O token novo, já conferido no provedor, precisa ser da conta do
 * provedor LIGADA a esta conta; com o 2FA ligado, o código também vale.
 */
export async function reautenticarPorProvedor(
  d: DependenciasAuth,
  pedido: { contaId: string; identidade: IdentidadeDoProvedor; codigo: string | null },
): Promise<void> {
  const conta = (
    await d.auth.query<{ totp_ativado_em: Date | null }>(
      `select a.totp_ativado_em from uj.contas a
         join uj.contas_provedores p on p.conta_id = a.id
        where a.id = $1 and a.estado = 'ativa' and p.provedor = $2 and p.sub = $3
          and p.desconectado_em is null`,
      [pedido.contaId, pedido.identidade.provedor, pedido.identidade.sub],
    )
  ).rows[0]
  if (!conta) {
    throw new ErroDeAuth(
      'reautenticacao_invalida',
      401,
      'Esta não é a conta Google ou Apple ligada à sua conta. Entre com a conta certa ou use a senha.',
    )
  }
  if (!conta.totp_ativado_em) return
  if (!pedido.codigo) {
    throw new ErroDeAuth(
      'segundo_fator_necessario',
      401,
      'Informe o código do seu autenticador para continuar.',
    )
  }
  const codigo = pedido.codigo
  const r = await emTx(d.auth, (c) => conferirSegundoFator(d, c, pedido.contaId, codigo))
  lancarSeNaoOk(r)
}

/**
 * Prova de que a reautenticação acabou de acontecer, de uso único e válida por
 * poucos minutos. Só o hash fica no banco; `uj.excluir_conta` exige e consome a
 * prova, então a função não age só com um id de conta (padrão das provas de 2FA).
 */
async function gravarProvaDeReautenticacao(d: DependenciasAuth, contaId: string): Promise<string> {
  const prova = gerarToken()
  await d.auth.query(
    `insert into uj.provas_de_reautenticacao (prova_hash, conta_id, finalidade, expira_em)
     values ($1, $2, 'excluir_conta', now() + make_interval(mins => $3))`,
    [hashDeToken(prova), contaId, VALIDADE_REAUTENTICACAO_MIN],
  )
  return prova
}

export interface ComunidadeSemOutroAdmin {
  id: string
  nome: string
}

/**
 * A comunidade não fica sem administrador, mas a exclusão não pode travar sem
 * saída: a resposta diz o que fazer e leva as comunidades (com o id, para o
 * app abrir a lista de membros e oferecer "nomear administrador").
 */
export class ErroUnicoAdmin extends ErroDeAuth {
  constructor(public readonly comunidades: ComunidadeSemOutroAdmin[]) {
    super(
      'unico_admin',
      409,
      `Você é a única pessoa administradora de ${comunidades.map((c) => c.nome).join(', ')}. ` +
        'Antes de excluir a conta, abra a lista de membros e nomeie outra pessoa como administradora.',
    )
    this.name = 'ErroUnicoAdmin'
  }

  get extra() {
    return { acao: 'nomear_admin', comunidades: this.comunidades }
  }
}

async function comunidadesSemOutroAdmin(
  d: DependenciasAuth,
  contaId: string,
): Promise<ComunidadeSemOutroAdmin[]> {
  return (
    await d.auth.query<ComunidadeSemOutroAdmin>(
      'select id, nome from uj.comunidades_em_que_e_unico_admin($1)',
      [contaId],
    )
  ).rows
}

/**
 * Exclusão de conta (docs/privacidade/exclusao-de-conta.md, caso 1): depois
 * da reautenticação, `uj.excluir_conta` faz tudo numa transação. O e-mail
 * antigo volta só para o aviso de confirmação, enviado depois da resposta.
 */
export async function excluirConta(
  d: DependenciasAuth,
  pedido: {
    contaId: string
    senha: string | null
    codigo: string | null
    /** Reautenticação por Google ou Apple: identidade já conferida no provedor. */
    identidade?: IdentidadeDoProvedor | null
  },
): Promise<void> {
  if (pedido.identidade) {
    await reautenticarPorProvedor(d, {
      contaId: pedido.contaId,
      identidade: pedido.identidade,
      codigo: pedido.codigo,
    })
  } else {
    await reautenticar(d, {
      contaId: pedido.contaId,
      senha: pedido.senha ?? '',
      codigo: pedido.codigo,
    })
  }
  const unicas = await comunidadesSemOutroAdmin(d, pedido.contaId)
  if (unicas.length > 0) throw new ErroUnicoAdmin(unicas)
  const prova = await gravarProvaDeReautenticacao(d, pedido.contaId)
  let emailAntigo: string
  try {
    emailAntigo = (
      await d.auth.query<{ email: string }>('select uj.excluir_conta($1, $2) as email', [
        pedido.contaId,
        prova,
      ])
    ).rows[0]!.email
  } catch (e) {
    const codigo = (e as { code?: string }).code
    if (codigo === 'UJ040') {
      throw new ErroDeAuth(
        'conta_do_criador',
        409,
        `Você é o Criador do ${NOME_DO_APP}. Transfira a propriedade antes de excluir sua conta.`,
      )
    }
    if (codigo === 'UJ041')
      throw new ErroUnicoAdmin(await comunidadesSemOutroAdmin(d, pedido.contaId))
    if (codigo === 'UJ004' || codigo === 'UJ042') throw SESSAO_INVALIDA()
    throw e
  }
  d.emSegundoPlano(
    d.correio.enviar({
      para: emailAntigo,
      assunto: `Sua conta no ${NOME_DO_APP} foi excluída`,
      corpo: [
        'Olá!',
        '',
        `Sua conta no ${NOME_DO_APP} foi excluída, como você pediu. Seus dados pessoais foram apagados`,
        'e, onde você aparecia, agora aparece "Pessoa removida".',
        '',
        'Se não foi você, responda a este e-mail o quanto antes.',
      ].join('\n'),
    }),
  )
}

/** Declaração de idade de conta já existente (TC-01). */
export async function declararFaixaEtaria(
  d: DependenciasAuth,
  pedido: { contaId: string; sessaoId: string; faixa: FaixaEtaria | 'menos_16' },
): Promise<void> {
  if (pedido.faixa === 'menos_16') throw MENOR_DE_16()
  await emTx(d.auth, async (c) => {
    const forma =
      (
        await c.query<{ plataforma: Plataforma }>(
          'select plataforma from uj.sessoes where id = $1',
          [pedido.sessaoId],
        )
      ).rows[0]?.plataforma ?? 'web'
    await c.query('select uj.declarar_faixa_etaria($1, $2, $3, $4)', [
      pedido.contaId,
      pedido.faixa,
      VERSAO_DO_TEXTO['TC-01'],
      forma,
    ])
  })
}

// ------------------------------------------------------------ 2FA (TOTP)

function chaveTotp(d: DependenciasAuth): Buffer {
  return Buffer.from(d.config.TOTP_CHAVE, 'base64')
}

/**
 * Gera o segredo (ainda não ativado) e devolve o que o autenticador lê. Exige
 * a senha atual: uma sessão roubada não consegue trancar a dona fora da conta
 * cadastrando o autenticador de outra pessoa.
 */
export async function iniciarTotp(
  d: DependenciasAuth,
  contaId: string,
  senhaAtual: string,
): Promise<{ uri: string; segredo: string }> {
  const { rows } = await d.auth.query<{
    email: string
    senha_hash: string | null
    totp_ativado_em: Date | null
  }>('select email, senha_hash, totp_ativado_em from uj.contas where id = $1', [contaId])
  const conta = rows[0]
  if (!conta?.senha_hash) throw SESSAO_INVALIDA()
  if (!(await senhaConfere(conta.senha_hash, senhaAtual))) {
    throw new ErroDeAuth('senha_incorreta', 401, 'Senha atual incorreta.')
  }
  if (conta.totp_ativado_em) {
    throw new ErroDeAuth('totp_ja_ativo', 409, 'O código extra ao entrar já está ligado.')
  }
  const segredo = gerarSegredoTotp()
  await d.auth.query('update uj.contas set totp_segredo_cifrado = $2 where id = $1', [
    contaId,
    cifrar(chaveTotp(d), segredo, `totp:${contaId}`),
  ])
  return { uri: uriDeConfiguracao(segredo, conta.email, NOME_DO_APP), segredo }
}

function gerarCodigosDeRecuperacao(): string[] {
  return Array.from({ length: 10 }, () => {
    const s = base32(randomBytes(5))
    return `${s.slice(0, 4)}-${s.slice(4, 8)}`
  })
}

async function gravarCodigosDeRecuperacao(
  d: DependenciasAuth,
  c: pg.PoolClient,
  contaId: string,
): Promise<string[]> {
  const codigos = gerarCodigosDeRecuperacao()
  await c.query('delete from uj.codigos_recuperacao where conta_id = $1', [contaId])
  for (const codigo of codigos) {
    await c.query('insert into uj.codigos_recuperacao (conta_id, codigo_hash) values ($1, $2)', [
      contaId,
      hashDoCodigoDeRecuperacao(d, contaId, codigo),
    ])
  }
  return codigos
}

/** Confirma com um código do autenticador; devolve os códigos de recuperação (uma vez). */
export async function confirmarTotp(
  d: DependenciasAuth,
  contaId: string,
  codigo: string,
): Promise<{ codigosDeRecuperacao: string[] }> {
  return emTx(d.auth, async (c) => {
    const { rows } = await c.query<{
      totp_segredo_cifrado: Buffer | null
      totp_ativado_em: Date | null
    }>('select totp_segredo_cifrado, totp_ativado_em from uj.contas where id = $1 for update', [
      contaId,
    ])
    const conta = rows[0]
    if (!conta?.totp_segredo_cifrado || conta.totp_ativado_em) {
      throw new ErroDeAuth('totp_nao_iniciado', 409, 'Comece a configuração de novo.')
    }
    const segredo = decifrar(chaveTotp(d), conta.totp_segredo_cifrado, `totp:${contaId}`)
    const aceito = verificarTotp(segredo, codigo.trim(), null)
    if (aceito === null) {
      throw new ErroDeAuth(
        'codigo_invalido',
        422,
        'Código incorreto. Confira o relógio do celular.',
      )
    }
    await c.query(
      'update uj.contas set totp_ativado_em = now(), totp_ultimo_contador = $2 where id = $1',
      [contaId, aceito],
    )
    const codigos = await gravarCodigosDeRecuperacao(d, c, contaId)
    await auditar(c, contaId, 'conta.totp_ativado')
    return { codigosDeRecuperacao: codigos }
  })
}

// ------------------------------------------------------------ primeiro acesso do Criador

/**
 * O comando `criador:iniciar` cria a conta proprietária sem senha e um link de
 * uso único (finalidade 'primeiro_acesso'). O primeiro acesso define senha E
 * 2FA juntos: a conta proprietária nunca existe com senha e sem 2FA (CHECK).
 */
export async function iniciarPrimeiroAcesso(
  d: DependenciasAuth,
  token: string,
): Promise<{ uri: string; segredo: string }> {
  return emTx(d.auth, async (c) => {
    const conta = await contaDoPrimeiroAcesso(c, token)
    const segredo = gerarSegredoTotp()
    await c.query('update uj.contas set totp_segredo_cifrado = $2 where id = $1', [
      conta.id,
      cifrar(chaveTotp(d), segredo, `totp:${conta.id}`),
    ])
    return { uri: uriDeConfiguracao(segredo, conta.email, NOME_DO_APP), segredo }
  })
}

async function contaDoPrimeiroAcesso(
  c: pg.PoolClient,
  token: string,
): Promise<{ id: string; email: string; nome: string; rid: string }> {
  const { rows } = await c.query<{ id: string; email: string; nome: string; rid: string }>(
    `select a.id, a.email, a.nome, r.id as rid
       from uj.recuperacoes_senha r join uj.contas a on a.id = r.conta_id
      where r.token_hash = $1 and r.finalidade = 'primeiro_acesso' and r.usado_em is null
        and r.expira_em > now()
        and a.plataforma_proprietario and a.senha_hash is null and a.estado = 'ativa'
      for update of r`,
    [hashDeToken(token)],
  )
  const conta = rows[0]
  if (!conta) {
    throw new ErroDeAuth('link_invalido', 401, 'Este link não vale mais. Gere outro no servidor.')
  }
  return conta
}

export async function concluirPrimeiroAcesso(
  d: DependenciasAuth,
  pedido: { token: string; senha: string; codigo: string },
): Promise<{ codigosDeRecuperacao: string[] }> {
  return emTx(d.auth, async (c) => {
    const conta = await contaDoPrimeiroAcesso(c, pedido.token)
    exigirSenhaBoa(pedido.senha, conta)
    const { rows } = await c.query<{ totp_segredo_cifrado: Buffer | null }>(
      'select totp_segredo_cifrado from uj.contas where id = $1 for update',
      [conta.id],
    )
    const cifrado = rows[0]?.totp_segredo_cifrado
    if (!cifrado) throw new ErroDeAuth('totp_nao_iniciado', 409, 'Comece a configuração de novo.')
    const aceito = verificarTotp(
      decifrar(chaveTotp(d), cifrado, `totp:${conta.id}`),
      pedido.codigo.trim(),
      null,
    )
    if (aceito === null) {
      throw new ErroDeAuth(
        'codigo_invalido',
        422,
        'Código incorreto. Confira o relógio do celular.',
      )
    }
    await c.query(
      `update uj.contas set senha_hash = $2, totp_ativado_em = now(), totp_ultimo_contador = $3
        where id = $1`,
      [conta.id, await hashDeSenha(pedido.senha), aceito],
    )
    await c.query('update uj.recuperacoes_senha set usado_em = now() where id = $1', [conta.rid])
    const codigos = await gravarCodigosDeRecuperacao(d, c, conta.id)
    await auditar(c, conta.id, 'criador.primeiro_acesso')
    return { codigosDeRecuperacao: codigos }
  })
}
