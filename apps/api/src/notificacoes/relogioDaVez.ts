import type pg from 'pg'

/**
 * Relógio do aviso da vez (D131, migração 0055): a cada `intervaloMs` pergunta ao banco se alguma
 * etapa em curso está a poucos minutos do fim e avisa quem conduz a seguinte (`uj.avisar_a_vez`,
 * papel uj_auth). O aviso entra na caixa de notificações e na fila de push; havendo aviso novo, o
 * trabalhador do push é acordado na hora.
 *
 * Roda no próprio processo da API, como o trabalhador do push. Com mais de um processo, o
 * `skip locked` da função garante um aviso por etapa.
 */
export class RelogioDaVez {
  private timer: NodeJS.Timeout | null = null
  private rodada: Promise<number> | null = null

  constructor(
    private readonly pool: pg.Pool,
    private readonly aoAvisar: () => void,
    private readonly opcoes: {
      intervaloMs?: number
      /** Só código e contagem, nunca texto. */
      aoRegistrar?: (evento: string, detalhes: Record<string, unknown>) => void
    } = {},
  ) {}

  iniciar(): void {
    if (this.timer) return
    this.timer = setInterval(() => {
      if (this.rodada) return
      this.rodada = this.umaVez().finally(() => {
        this.rodada = null
      })
    }, this.opcoes.intervaloMs ?? 15_000)
    this.timer.unref()
  }

  async parar(): Promise<void> {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    await this.rodada
  }

  /** Uma passada; devolve quantos avisos entraram na fila. */
  async umaVez(): Promise<number> {
    try {
      const { rows } = await this.pool.query<{ n: number }>('select uj.avisar_a_vez() as n')
      const n = rows[0]?.n ?? 0
      if (n > 0) this.aoAvisar()
      return n
    } catch (e) {
      this.opcoes.aoRegistrar?.('aviso_da_vez_falhou', { erro: (e as Error).message })
      return 0
    }
  }
}
