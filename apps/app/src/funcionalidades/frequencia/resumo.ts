import type { ResumoDoMes } from '@/servicos/contratoDaFrequencia'
import { NOMES_DOS_MESES, type DataLocal } from '@/utilidades/datas'

/** "2026-11" de uma data local. */
export function mesDaData(data: DataLocal): string {
  return data.slice(0, 7)
}

export function mesValido(texto: string | null | undefined): texto is string {
  if (!texto || !/^\d{4}-\d{2}$/.test(texto)) return false
  const m = Number(texto.slice(5, 7))
  return m >= 1 && m <= 12
}

/** Soma (ou tira) meses de um "AAAA-MM". */
export function somarMes(mes: string, quantos: number): string {
  const ano = Number(mes.slice(0, 4))
  const indice = ano * 12 + Number(mes.slice(5, 7)) - 1 + quantos
  const novoAno = Math.floor(indice / 12)
  return `${novoAno}-${String((indice % 12) + 1).padStart(2, '0')}`
}

/** "novembro de 2026" */
export function nomeDoMes(mes: string): string {
  return `${NOMES_DOS_MESES[Number(mes.slice(5, 7)) - 1] ?? ''} de ${mes.slice(0, 4)}`
}

/** "novembro" */
export function nomeCurtoDoMes(mes: string): string {
  return NOMES_DOS_MESES[Number(mes.slice(5, 7)) - 1] ?? ''
}

export function comMaiuscula(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/** Nos 7 primeiros dias do mês, o mês anterior tem o resumo pronto; depois, nada. */
export function mesDoResumoPronto(hoje: DataLocal): string | null {
  const dia = Number(hoje.slice(8, 10))
  return dia <= 7 ? somarMes(mesDaData(hoje), -1) : null
}

export function semEncontros(r: ResumoDoMes): boolean {
  return r.encontrosRealizados === 0 && r.encontrosCancelados === 0
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/**
 * Os ministérios que entram na tela e no texto: o Geral sem encontro no mês não entra (a API nova
 * nem manda; a antiga mandava com 0).
 */
export function ministeriosDoResumo(r: ResumoDoMes): ResumoDoMes['porMinisterio'] {
  return r.porMinisterio.filter((m) => !(m.ministerioId === null && m.encontros === 0))
}

/**
 * Os números do mês em palavras, na ordem da tela e do texto de compartilhar. "Sumidas" é de HOJE:
 * só no mês atual (`noMesAtual`) e quando a API manda o número; num mês que passou, a linha sai.
 */
export function numerosDoResumo(
  r: ResumoDoMes,
  noMesAtual: boolean,
): { valor: number; rotulo: string }[] {
  const so = (n: number, um: string, varios: string) => ({
    valor: n,
    rotulo: plural(n, um, varios).replace(/^\d+ /, ''),
  })
  return [
    so(r.encontrosRealizados, 'encontro feito', 'encontros feitos'),
    so(r.encontrosCancelados, 'encontro cancelado', 'encontros cancelados'),
    so(r.presencasRegistradas, 'presença marcada', 'presenças marcadas'),
    so(r.pessoasPresentes, 'pessoa veio', 'pessoas vieram'),
    so(r.pessoasQueServiram, 'pessoa serviu', 'pessoas serviram'),
    so(r.pessoasNovas, 'pessoa nova', 'pessoas novas'),
    ...(noMesAtual && typeof r.sumidas === 'number'
      ? [so(r.sumidas, 'pessoa sumida hoje', 'pessoas sumidas hoje')]
      : []),
    so(r.aniversariantesDoMes, 'aniversariante', 'aniversariantes'),
  ]
}

export interface LinhaDaConvocacao {
  chave: 'confirmadas' | 'recusadas' | 'pediramTroca' | 'semResposta'
  rotulo: string
  valor: number
}

/** As linhas das convocações; "Pediram troca" entra quando a API manda (as partes somam o total). */
export function linhasDasConvocacoes(c: ResumoDoMes['convocacoes']): LinhaDaConvocacao[] {
  return [
    { chave: 'confirmadas', rotulo: 'Confirmadas', valor: c.confirmadas },
    { chave: 'recusadas', rotulo: 'Recusadas', valor: c.recusadas },
    ...(typeof c.pediramTroca === 'number'
      ? [{ chave: 'pediramTroca' as const, rotulo: 'Pediram troca', valor: c.pediramTroca }]
      : []),
    { chave: 'semResposta', rotulo: 'Sem resposta', valor: c.semResposta },
  ]
}

/**
 * O texto que o pastor manda à comissão: só números, nunca o nome de uma pessoa. Os ministérios
 * entram pelo nome do grupo (não é dado pessoal). No mês atual, o título diz "até hoje".
 */
export function textoParaCompartilhar(
  r: ResumoDoMes,
  nomeDaComunidade: string,
  noMesAtual: boolean,
): string {
  const c = r.convocacoes
  const partes = linhasDasConvocacoes(c).map((l) => `${l.valor} ${l.rotulo.toLowerCase()}`)
  const ministerios = ministeriosDoResumo(r)
  const linhas = [
    `Resumo de ${nomeDoMes(r.mes)}${noMesAtual ? ' (até hoje)' : ''}: ${nomeDaComunidade}`,
    '',
    ...numerosDoResumo(r, noMesAtual).map((n) => `${n.valor} ${n.rotulo}`),
    '',
    `Convocações: ${c.total} no total, ${partes.join(', ')}`,
  ]
  if (ministerios.length > 0) {
    linhas.push(
      '',
      'Por ministério:',
      ...ministerios.map(
        (m) =>
          `${m.ministerioId === null ? 'Geral' : m.nome}: ${plural(m.encontros, 'encontro', 'encontros')}, ${plural(m.presencas, 'presença', 'presenças')}`,
      ),
    )
  }
  return linhas.join('\n')
}
