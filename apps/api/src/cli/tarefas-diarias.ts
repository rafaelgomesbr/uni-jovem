/**
 * Tarefas diárias do servidor, com o papel DONO do banco (job sem usuário):
 *   1. retenção (uj.executar_retencao): comunidades com a carência de 30 dias
 *      vencida apagadas (a auditoria fica sem identificação), vínculos
 *      desativados há 12 meses virando remoção, expurgo de 2 anos da auditoria
 *      e dos consentimentos revogados, inscrições e presenças avulsas
 *      vencidas anonimizadas, exportações vencidas, sessões, links e códigos
 *      expirados, e-mail de convites encerrados, cotas, disponibilidades
 *      antigas, notificações, idempotência offline, remoções de vínculo
 *      vencidas (efeito do art. 16) e bloqueios órfãos;
 *   2. materialização das séries recorrentes (materializarTodas);
 *   3. poda do log de mudanças com mais de 90 dias, só abaixo da marca
 *      d'água (o cursor nunca perde linha que ainda não viu);
 *   4. ciclo da assinatura por igreja (ADR 0011, cobranca/ciclo.ts), só com o
 *      interruptor ligado no banco; desligado, não toca em nada.
 *
 * O relatório vai para a saída padrão e só tem contagens (PRIV-05).
 *
 * O ciclo da cobrança envia e-mail e monta o link de pagamento, então lê a
 * configuração da API (`.env`); sem ela (ou sem o segredo do aviso ou o
 * e-mail), as outras tarefas rodam, o ciclo não toca em nada e, com o
 * interruptor ligado, uma linha no erro padrão diz o que falta (sem valores).
 *
 * Uso (no servidor, com o .env do ambiente carregado):
 *   DATABASE_URL_DONO=... node --import tsx apps/api/src/cli/tarefas-diarias.ts
 */
import pg from 'pg'
import { executarCicloDeCobranca, type DependenciasDaCobranca } from '../cobranca/ciclo.ts'
import { carregarConfig, ConfigInvalida } from '../config.ts'
import { criarCorreio } from '../correio/do-ambiente.ts'
import { materializarTodas } from '../rotas/series.ts'

export const DIAS_DO_LOG_DE_MUDANCAS = 90

export async function executarTarefasDiarias(
  dono: pg.Pool,
  cobranca?: DependenciasDaCobranca,
): Promise<Record<string, unknown>> {
  const relatorio: Record<string, unknown> = { inicio: new Date().toISOString() }
  const retencao = await dono.query<{ r: Record<string, number> }>(
    'select uj.executar_retencao() as r',
  )
  relatorio['retencao'] = retencao.rows[0]!.r
  relatorio['ocorrencias_materializadas'] = await materializarTodas(dono)
  const poda = await dono.query<{ n: number }>('select uj.podar_mudancas($1) as n', [
    DIAS_DO_LOG_DE_MUDANCAS,
  ])
  relatorio['mudancas_podadas'] = poda.rows[0]!.n
  try {
    relatorio['cobranca'] = await executarCicloDeCobranca(dono, cobranca)
  } catch (e) {
    // Falha no ciclo não desfaz as rotinas acima; a mensagem do banco não leva parâmetros.
    relatorio['cobranca'] = { erro: (e as Error).message }
  }
  relatorio['fim'] = new Date().toISOString()
  return relatorio
}

/**
 * A linha que a tarefa escreve no erro padrão quando a cobrança está LIGADA e o ciclo não rodou
 * por falta de configuração (segredo do aviso, e-mail ou o próprio `.env`). Só nomes de chave,
 * nunca valores. Desligada ou rodando, nada.
 */
export function linhaSobreACobranca(cobranca: unknown, problemasDaConfig: string[]): string | null {
  const r = cobranca as { ligada?: boolean; erro?: string; faltas?: string[] } | undefined
  if (!r?.erro) return null
  // Exceção no meio do ciclo (a mensagem do banco não leva parâmetros).
  if (r.ligada === undefined) return `O ciclo da cobrança falhou: ${r.erro}.`
  if (!r.ligada) return null
  if (r.erro === 'sem_configuracao') {
    const motivo = problemasDaConfig.length > 0 ? `: ${problemasDaConfig.join('; ')}` : ''
    return `Cobrança ligada, mas o ciclo não rodou: configuração da API inválida${motivo}.`
  }
  if (r.erro === 'configuracao_incompleta') {
    return `Cobrança ligada, mas o ciclo não rodou: falta ${(r.faltas ?? []).join(' e ')} no .env.`
  }
  return `Cobrança ligada, mas o ciclo não rodou: ${r.erro}.`
}

const executadoDireto = process.argv[1]?.replace(/\\/g, '/').endsWith('cli/tarefas-diarias.ts')
if (executadoDireto) {
  const url = process.env['DATABASE_URL_DONO']
  if (!url) {
    console.error('Defina DATABASE_URL_DONO no ambiente.')
    process.exit(1)
  }
  const dono = new pg.Pool({ connectionString: url, max: 2 })
  let cobranca: DependenciasDaCobranca | undefined
  let problemasDaConfig: string[] = []
  try {
    const config = carregarConfig(process.env)
    cobranca = { correio: criarCorreio(config), config }
  } catch (e) {
    // As mensagens de `ConfigInvalida` só citam nomes de chave, nunca valores.
    problemasDaConfig = e instanceof ConfigInvalida ? e.problemas : [(e as Error).message]
    cobranca = undefined
  }
  try {
    const relatorio = await executarTarefasDiarias(dono, cobranca)
    process.stdout.write(`${JSON.stringify(relatorio)}\n`)
    const linha = linhaSobreACobranca(relatorio['cobranca'], problemasDaConfig)
    if (linha) console.error(linha)
  } catch (e) {
    // Mensagem do banco, sem parâmetros: as consultas daqui não levam dado pessoal.
    console.error(`Tarefas diárias falharam: ${(e as Error).message}`)
    process.exitCode = 1
  } finally {
    await dono.end()
  }
}
