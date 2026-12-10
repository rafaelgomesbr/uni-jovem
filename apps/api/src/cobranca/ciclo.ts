import type pg from 'pg'
import { IDIOMA_PADRAO, type Idioma } from '@uj/dominio'
import type { Correio } from '../correio/correio.ts'
import { dataDoEmail, textoDoEmail as t } from '../correio/textos.ts'
import { idiomaDe } from '../idiomas/traducao.ts'
import { escolherGateway, type ConfigDoGateway } from './escolher.ts'
import type { GatewayDePagamento, NomeDoGateway } from './gateway.ts'
import { emReais, valorDaCobranca, type Ciclo, type Plano } from './precos.ts'

/**
 * Ciclo da assinatura por igreja (ADR 0011), dentro das tarefas diárias, com o papel dono.
 * SÓ roda com o interruptor ligado (`uj.configuracao_da_cobranca.ativa`); desligado, devolve
 * `{ ligada: false }` e não toca em nada. Ligado sem o segredo do aviso ou sem e-mail, também não
 * toca em nada e devolve o que falta. Só comunidades `ativa` entram (suspensa e em exclusão não).
 *
 *  1. Sete dias antes do fim do teste ou do período pago: cria a cobrança no gateway e grava.
 *  2. Vencida: cobrança `vencida`, assinatura `em_atraso`, tolerância de 15 dias.
 *  3. Passou a tolerância: `so_leitura`.
 *  4. E-mails a cada admin: cobrança criada, atraso no dia 1, 7 e 14, e só consulta.
 *
 * Idempotente: uma cobrança aberta por comunidade (índice único no banco) e um e-mail por
 * cobrança, tipo e admin (`uj.avisos_de_cobranca`, gravado na mesma transação do envio). O
 * relatório só tem contagens, nunca nome, e-mail ou valor de uma igreja.
 */

export const ANTECEDENCIA_DA_COBRANCA_DIAS = 7

export interface DependenciasDaCobranca {
  correio: Correio
  config: ConfigDoGateway
  /** Só testes: o relógio do ciclo (padrão: agora). */
  agora?: Date
  /** Só testes: outro gateway no lugar do configurado. */
  gateway?: GatewayDePagamento
  /** Só testes: o `fetch` das chamadas ao gateway real. */
  buscarDoGateway?: typeof fetch
}

type TipoDeAviso = 'criada' | 'atraso_1' | 'atraso_7' | 'atraso_14' | 'so_leitura'

interface CobrancaParaAvisar {
  id: string
  comunidade_id: string
  nome: string
  valor_centavos: number
  vencimento: Date
  link: string
  plano: Plano
  ciclo: Ciclo
  tolerancia_ate: Date | null
}

export const NOME_DO_PLANO = { igreja: 'Igreja', congregacao: 'Congregação' } as const
export const NOME_DO_CICLO = { mensal: 'mensal', anual: 'anual' } as const

/**
 * Texto puro, sem travessão, com valor e link (fora do app pode falar de preço). No idioma do
 * admin que recebe (D102); o valor fica em reais, como a cobrança.
 */
export function textoDoAviso(
  tipo: TipoDeAviso,
  c: CobrancaParaAvisar,
  idioma: Idioma = IDIOMA_PADRAO,
): { assunto: string; corpo: string } {
  const valor = emReais(c.valor_centavos)
  const vencimento = dataDoEmail(c.vencimento, idioma)
  const comunidade = c.nome
  const fim = [
    '',
    t(idioma, 'Para pagar (Pix, boleto ou cartão), use este link: {{link}}', { link: c.link }),
    '',
    t(idioma, 'O pagamento é feito fora do app. Se a igreja já pagou, desconsidere esta mensagem.'),
    t(idioma, 'Equipe {{app}}'),
  ]
  if (tipo === 'criada') {
    return {
      assunto: t(idioma, '{{app}}: assinatura de {{comunidade}}', { comunidade }),
      corpo: [
        t(idioma, 'Olá,'),
        '',
        t(
          idioma,
          'A assinatura do {{app}} da comunidade {{comunidade}} (plano {{plano}}, {{ciclo}}) tem uma cobrança de {{valor}}, com vencimento em {{vencimento}}.',
          {
            comunidade,
            plano: t(idioma, NOME_DO_PLANO[c.plano]),
            ciclo: t(idioma, NOME_DO_CICLO[c.ciclo]),
            valor,
            vencimento,
          },
        ),
        ...fim,
      ].join('\n'),
    }
  }
  if (tipo === 'so_leitura') {
    return {
      assunto: t(idioma, '{{app}}: {{comunidade}} está só para consulta', { comunidade }),
      corpo: [
        t(idioma, 'Olá,'),
        '',
        t(
          idioma,
          'A comunidade {{comunidade}} ficou só para consulta, porque a cobrança de {{valor}} (vencida em {{vencimento}}) não foi paga.',
          { comunidade, valor, vencimento },
        ),
        t(
          idioma,
          'Nada foi apagado: todos continuam vendo encontros, escalas e repertório, e cada pessoa continua podendo exportar ou excluir os próprios dados. Só não dá para criar nem editar.',
        ),
        t(idioma, 'Assim que o pagamento for confirmado, tudo volta ao normal na hora.'),
        ...fim,
      ].join('\n'),
    }
  }
  const prazo = c.tolerancia_ate ? dataDoEmail(c.tolerancia_ate, idioma) : ''
  return {
    assunto: t(idioma, '{{app}}: cobrança de {{comunidade}} em aberto', { comunidade }),
    corpo: [
      t(idioma, 'Olá,'),
      '',
      t(
        idioma,
        'A cobrança de {{valor}} da comunidade {{comunidade}} venceu em {{vencimento}} e ainda não aparece como paga.',
        { comunidade, valor, vencimento },
      ),
      t(
        idioma,
        'Até {{prazo}}, tudo continua funcionando. Depois disso, a comunidade fica só para consulta: ninguém perde dados e todos continuam vendo tudo, mas não dá para criar nem editar.',
        { prazo },
      ),
      ...fim,
    ].join('\n'),
  }
}

/** Em que aviso de atraso a cobrança está, pelos dias desde o vencimento. */
export function avisoDeAtraso(dias: number): TipoDeAviso | null {
  if (dias >= 14) return 'atraso_14'
  if (dias >= 7) return 'atraso_7'
  if (dias >= 1) return 'atraso_1'
  return null
}

const DIA_MS = 24 * 60 * 60_000

/**
 * O que falta na configuração para o ciclo rodar com a cobrança ligada. Só nomes de chave, nunca
 * valores. Sem o segredo do aviso, o pagamento nunca seria confirmado (a igreja pagaria e ficaria
 * só para consulta); sem e-mail, nenhum aviso sairia e a igreja chegaria a só consulta sem ter
 * recebido a cobrança; com o Asaas e sem a chave da API, a página de assinatura não abriria o
 * pagamento (a igreja receberia um link que não paga).
 */
export function faltasDaConfiguracao(
  d: DependenciasDaCobranca,
  gateway: NomeDoGateway = 'simulado',
): string[] {
  const faltas: string[] = []
  if (!d.config.GATEWAY_AVISO_SEGREDO) faltas.push('GATEWAY_AVISO_SEGREDO')
  if (d.correio.modo === 'desligado') faltas.push('EMAIL_MODO')
  if (gateway === 'asaas' && !d.gateway && !d.config.ASAAS_CHAVE) faltas.push('ASAAS_CHAVE')
  return faltas
}

export async function executarCicloDeCobranca(
  dono: pg.Pool,
  d?: DependenciasDaCobranca,
): Promise<Record<string, unknown>> {
  const conf = (
    await dono.query<{ ativa: boolean; gateway: NomeDoGateway; ligada_em: Date | null }>(
      'select ativa, gateway, ligada_em from uj.configuracao_da_cobranca where id = 1',
    )
  ).rows[0]
  if (!conf?.ativa) return { ligada: false }
  if (!d) return { ligada: true, erro: 'sem_configuracao' }
  if (conf.gateway === 'simulado' && d.config.UJ_AMBIENTE === 'producao') {
    // Em produção o link da página simulada não existe: não cobra ninguém com ele.
    return { ligada: true, gateway: conf.gateway, erro: 'gateway_simulado_em_producao' }
  }
  const faltas = faltasDaConfiguracao(d, conf.gateway)
  if (faltas.length > 0) {
    // Nada muda (nem cobrança nova, nem atraso, nem só consulta) até a configuração ficar
    // completa: a tarefa diária registra a linha com o que falta.
    return { ligada: true, gateway: conf.gateway, erro: 'configuracao_incompleta', faltas }
  }
  const gateway =
    d.gateway ??
    escolherGateway(conf.gateway, d.config, d.buscarDoGateway ? { buscar: d.buscarDoGateway } : {})
  const agora = d.agora ?? new Date()
  const relatorio = {
    ligada: true,
    gateway: gateway.nome,
    cobrancas_criadas: 0,
    falhas_ao_criar: 0,
    cobrancas_vencidas: 0,
    canceladas_no_gateway: 0,
    falhas_ao_cancelar: 0,
    comunidades_so_leitura: 0,
    emails_enviados: 0,
    falhas_de_email: 0,
  }

  // 1. Cobranças novas.
  const aCobrar = (
    await dono.query<{
      comunidade_id: string
      nome: string
      plano: Plano
      ciclo: Ciclo
      fundador: boolean
      preco_travado_ate: string | null
      vencimento: Date
      sequencia: number
    }>(
      `select p.comunidade_id, m.nome, p.plano, p.ciclo, p.fundador, p.preco_travado_ate,
              p.vencimento, p.sequencia
         from uj.assinaturas_para_cobrar($1, make_interval(days => $2)) p
         join uj.comunidades m on m.id = p.comunidade_id`,
      [agora, ANTECEDENCIA_DA_COBRANCA_DIAS],
    )
  ).rows
  for (const a of aCobrar) {
    try {
      const valor = valorDaCobranca(
        {
          plano: a.plano,
          ciclo: a.ciclo,
          fundador: a.fundador,
          precoTravadoAte: a.preco_travado_ate,
        },
        a.vencimento,
      )
      const criada = await gateway.criarCobranca({
        comunidadeId: a.comunidade_id,
        nomeDaComunidade: a.nome,
        valorEmCentavos: valor,
        ciclo: a.ciclo,
        vencimento: a.vencimento,
        // Sem o vencimento (ele muda se a tarefa atrasar um dia): a mesma cobrança da igreja tem
        // a mesma chave até ser registrada; cancelada, a próxima ganha outro número.
        chaveDeIdempotencia: `${a.comunidade_id}:${a.sequencia}`,
      })
      const r = await dono.query<{ id: string | null }>(
        'select uj.registrar_cobranca($1, $2, $3, $4, $5, $6, $7, $8) as id',
        [
          a.comunidade_id,
          a.plano,
          valor,
          a.ciclo,
          a.vencimento,
          criada.idExterno,
          criada.link,
          criada.tokenHash,
        ],
      )
      if (r.rows[0]?.id) relatorio.cobrancas_criadas++
    } catch {
      // Sem detalhe no relatório (a mensagem do gateway pode citar a igreja); tenta amanhã.
      relatorio.falhas_ao_criar++
    }
  }

  // 1.b Cobrança cancelada aqui (isenção, exclusão, mudança de plano, substituída) com pagamento
  // já aberto no gateway: cancela lá também, para a igreja não pagar uma cobrança que não vale.
  // Se pagar mesmo assim, o aviso ainda confirma o pagamento (o dinheiro entrou).
  if (gateway.cancelarCobranca) {
    const aCancelar = (
      await dono.query<{ id: string; id_externo: string }>(
        `select id, id_externo from uj.cobrancas
          where situacao = 'cancelada' and pagamento_aberto_em is not null
            and cancelada_no_gateway_em is null
          order by criada_em limit 200`,
      )
    ).rows
    for (const c of aCancelar) {
      try {
        await gateway.cancelarCobranca(c.id_externo)
        await dono.query('update uj.cobrancas set cancelada_no_gateway_em = $2 where id = $1', [
          c.id,
          agora,
        ])
        relatorio.canceladas_no_gateway++
      } catch {
        relatorio.falhas_ao_cancelar++
      }
    }
  }

  // 2 e 3. Atraso e só consulta.
  relatorio.cobrancas_vencidas = (
    await dono.query<{ n: number }>('select uj.vencer_cobrancas($1) as n', [agora])
  ).rows[0]!.n
  relatorio.comunidades_so_leitura = (
    await dono.query('select * from uj.passar_para_so_leitura($1)', [agora])
  ).rowCount!

  // 4. E-mails. A lista sai do banco: um e-mail que falhou ontem vai de novo hoje. Só comunidades
  // `ativa` (suspensa e em exclusão ficam fora do ciclo). O atraso conta do vencimento ou, se a
  // cobrança foi religada depois dele, de quando religou (os avisos recomeçam do dia 1).
  const abertas = (
    await dono.query<CobrancaParaAvisar & { situacao_assinatura: string; inicio_do_atraso: Date }>(
      `select c.id, c.comunidade_id, m.nome, c.valor_centavos, c.vencimento, c.link, c.plano,
              c.ciclo, a.tolerancia_ate, a.situacao as situacao_assinatura,
              greatest(c.vencimento, $1::timestamptz) as inicio_do_atraso
         from uj.cobrancas c
         join uj.assinaturas a on a.comunidade_id = c.comunidade_id
         join uj.comunidades m on m.id = c.comunidade_id and m.estado = 'ativa'
        where c.situacao in ('pendente', 'vencida') and a.situacao <> 'isenta'
        order by c.criada_em`,
      [conf.ligada_em],
    )
  ).rows
  for (const c of abertas) {
    const tipos: TipoDeAviso[] = ['criada']
    if (c.situacao_assinatura === 'em_atraso') {
      const dias = Math.floor((agora.getTime() - c.inicio_do_atraso.getTime()) / DIA_MS)
      const atraso = avisoDeAtraso(dias)
      if (atraso) tipos.push(atraso)
    }
    if (c.situacao_assinatura === 'so_leitura') tipos.push('so_leitura')
    for (const tipo of tipos) {
      const r = await enviarAviso(dono, d.correio, c, tipo)
      relatorio.emails_enviados += r.enviados
      relatorio.falhas_de_email += r.falhas
    }
  }
  return relatorio
}

/**
 * Um e-mail por administrador, cada um na sua transação: marca o aviso daquele admin e envia; se o
 * envio falha, a marca volta e o e-mail sai na próxima execução, sem repetir para quem já recebeu.
 */
async function enviarAviso(
  dono: pg.Pool,
  correio: Correio,
  c: CobrancaParaAvisar,
  tipo: TipoDeAviso,
): Promise<{ enviados: number; falhas: number }> {
  const resultado = { enviados: 0, falhas: 0 }
  const admins = (
    await dono.query<{ id: string; email: string; idioma: string | null }>(
      `select a.id, a.email, a.idioma from uj.vinculos v join uj.contas a on a.id = v.conta_id
        where v.comunidade_id = $1 and v.papel = 'admin' and v.estado = 'ativo'
          and a.estado = 'ativa'
        order by a.id`,
      [c.comunidade_id],
    )
  ).rows
  for (const admin of admins) {
    // Cada admin no seu idioma (D102); sem escolha na conta, português.
    const { assunto, corpo } = textoDoAviso(tipo, c, idiomaDe(admin.idioma))
    const cliente = await dono.connect()
    try {
      await cliente.query('begin')
      const novo = await cliente.query(
        `insert into uj.avisos_de_cobranca (cobranca_id, tipo, conta_id) values ($1, $2, $3)
         on conflict do nothing returning cobranca_id`,
        [c.id, tipo, admin.id],
      )
      if (!novo.rowCount) {
        await cliente.query('rollback')
        continue
      }
      await correio.enviar({
        para: admin.email,
        assunto,
        corpo,
        chaveDeIdempotencia: `cobranca:${c.id}:${tipo}:${admin.id}`,
      })
      await cliente.query('commit')
      resultado.enviados++
    } catch {
      // Sem detalhe (a mensagem do envio pode citar o endereço); tenta de novo amanhã.
      await cliente.query('rollback').catch(() => undefined)
      resultado.falhas++
    } finally {
      cliente.release()
    }
  }
  return resultado
}
