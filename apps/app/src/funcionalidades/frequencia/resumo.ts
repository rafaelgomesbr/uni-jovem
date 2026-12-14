import type { Idioma } from '@uj/dominio'

import { idiomaAtivo, paraTraduzir, traduzirAgora, type Traduzir } from '@/i18n'
import type { ResumoDoMes } from '@/servicos/contratoDaFrequencia'
import { nomesDosMeses, type DataLocal } from '@/utilidades/datas'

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

/** "novembro de 2026" · "November 2026" · "noviembre de 2026" */
export function nomeDoMes(mes: string, idioma: Idioma = idiomaAtivo()): string {
  const nome = nomeCurtoDoMes(mes, idioma)
  return idioma === 'en' ? `${nome} ${mes.slice(0, 4)}` : `${nome} de ${mes.slice(0, 4)}`
}

/** "novembro" */
export function nomeCurtoDoMes(mes: string, idioma: Idioma = idiomaAtivo()): string {
  return nomesDosMeses(idioma)[Number(mes.slice(5, 7)) - 1] ?? ''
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

/**
 * Os ministérios que entram na tela e no texto: só os que tiveram encontro no mês (D137). "0
 * encontros, 0 presenças" em cada ministério parado era barulho; o Geral já saía assim.
 */
export function ministeriosDoResumo(r: ResumoDoMes): ResumoDoMes['porMinisterio'] {
  return r.porMinisterio.filter((m) => m.encontros > 0)
}

/**
 * Os números do mês em palavras, na ordem da tela e do texto de compartilhar. "Sumidas" é de HOJE:
 * só no mês atual (`noMesAtual`) e quando a API manda o número; num mês que passou, a linha sai.
 */
export function numerosDoResumo(
  r: ResumoDoMes,
  noMesAtual: boolean,
  t: Traduzir = traduzirAgora,
): { valor: number; rotulo: string }[] {
  // O número fica fora do rótulo (a tela o mostra grande): o `n` só escolhe singular ou plural.
  const so = (n: number, um: string, varios: string) => ({
    valor: n,
    rotulo: t(um, { n, plural: varios }),
  })
  return [
    so(r.encontrosRealizados, paraTraduzir('encontro feito'), paraTraduzir('encontros feitos')),
    so(
      r.encontrosCancelados,
      paraTraduzir('encontro cancelado'),
      paraTraduzir('encontros cancelados'),
    ),
    so(
      r.presencasRegistradas,
      paraTraduzir('presença marcada'),
      paraTraduzir('presenças marcadas'),
    ),
    so(r.pessoasPresentes, paraTraduzir('pessoa veio'), paraTraduzir('pessoas vieram')),
    so(r.pessoasQueServiram, paraTraduzir('pessoa serviu'), paraTraduzir('pessoas serviram')),
    so(r.pessoasNovas, paraTraduzir('pessoa nova'), paraTraduzir('pessoas novas')),
    ...(noMesAtual && typeof r.sumidas === 'number'
      ? [so(r.sumidas, paraTraduzir('pessoa sumida hoje'), paraTraduzir('pessoas sumidas hoje'))]
      : []),
    so(r.aniversariantesDoMes, paraTraduzir('aniversariante'), paraTraduzir('aniversariantes')),
  ]
}

export interface LinhaDaConvocacao {
  chave: 'confirmadas' | 'recusadas' | 'pediramTroca' | 'semResposta'
  rotulo: string
  valor: number
}

/** As linhas das convocações; "Pediram troca" entra quando a API manda (as partes somam o total). */
export function linhasDasConvocacoes(
  c: ResumoDoMes['convocacoes'],
  t: Traduzir = traduzirAgora,
): LinhaDaConvocacao[] {
  return [
    { chave: 'confirmadas', rotulo: t('Confirmadas'), valor: c.confirmadas },
    { chave: 'recusadas', rotulo: t('Recusadas'), valor: c.recusadas },
    ...(typeof c.pediramTroca === 'number'
      ? [{ chave: 'pediramTroca' as const, rotulo: t('Pediram troca'), valor: c.pediramTroca }]
      : []),
    { chave: 'semResposta', rotulo: t('Sem resposta'), valor: c.semResposta },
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
  t: Traduzir = traduzirAgora,
  idioma: Idioma = idiomaAtivo(),
): string {
  const c = r.convocacoes
  const partes = linhasDasConvocacoes(c, t).map(
    (l) => `${l.valor} ${l.rotulo.toLocaleLowerCase('pt-BR')}`,
  )
  const ministerios = ministeriosDoResumo(r)
  const mes = nomeDoMes(r.mes, idioma)
  const linhas = [
    noMesAtual
      ? t('Resumo de {{mes}} (até hoje): {{comunidade}}', { mes, comunidade: nomeDaComunidade })
      : t('Resumo de {{mes}}: {{comunidade}}', { mes, comunidade: nomeDaComunidade }),
    '',
    ...numerosDoResumo(r, noMesAtual, t).map((n) => `${n.valor} ${n.rotulo}`),
    '',
    t('Convocações: {{total}} no total, {{partes}}', { total: c.total, partes: partes.join(', ') }),
  ]
  if (ministerios.length > 0) {
    linhas.push(
      '',
      t('Por ministério:'),
      ...ministerios.map((m) =>
        t('{{ministerio}}: {{encontros}}, {{presencas}}', {
          ministerio: m.ministerioId === null ? t('Geral') : m.nome,
          encontros: t('{{n}} encontro', { n: m.encontros, plural: '{{n}} encontros' }),
          presencas: t('{{n}} presença', { n: m.presencas, plural: '{{n}} presenças' }),
        }),
      ),
    )
  }
  return linhas.join('\n')
}
