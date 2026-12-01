import type { Idioma } from '@uj/dominio'

import { idiomaAtivo, traduzirAgora, type Traduzir } from '@/i18n'
import type { Aniversariante } from '@/servicos/contratoDaFrequencia'
import {
  diaDaSemana,
  nomesDosDias,
  nomesDosMeses,
  somarDias,
  type DataLocal,
} from '@/utilidades/datas'

/** Fevereiro aceita 29: quem nasceu no dia 29 também tem aniversário. */
const DIAS_NO_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const

export function diasNoMes(mes: number): number {
  return DIAS_NO_MES[mes - 1] ?? 31
}

/** "6 de dezembro" · "6 December" (ordem britânica) · "6 de diciembre" */
export function textoDoAniversario(
  { dia, mes }: { dia: number; mes: number },
  idioma: Idioma = idiomaAtivo(),
): string {
  const nome = nomesDosMeses(idioma)[mes - 1] ?? ''
  return idioma === 'en' ? `${dia} ${nome}` : `${dia} de ${nome}`
}

const DIA_MS = 86_400_000

function dataValida(texto: string | undefined): texto is DataLocal {
  return !!texto && /^\d{4}-\d{2}-\d{2}$/.test(texto) && !Number.isNaN(Date.parse(texto))
}

/** Dias de `de` até `ate` (datas locais, sem hora): 0 no mesmo dia, negativo se já passou. */
export function diasAte(de: DataLocal, ate: DataLocal): number {
  return Math.round((Date.parse(ate) - Date.parse(de)) / DIA_MS)
}

function diaDaSemanaComData(data: DataLocal, dia: number, mes: number, idioma: Idioma): string {
  const nome = (nomesDosDias(idioma)[diaDaSemana(data)] ?? '').replace('-feira', '')
  // Inglês britânico: "Saturday 6/12", sem vírgula (como as outras datas em inglês).
  const ligacao = idioma === 'en' ? ' ' : ', '
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}${ligacao}${dia}/${mes}`
}

/**
 * Em quantos dias, a partir de `hoje`, cai o aniversário. Com `data` (a próxima ocorrência que a
 * API manda), a conta é só entre ela e a data local de hoje: nada de misturar o `emDias` de uma
 * consulta com o relógio de outra. Sem `data` (API anterior), vale o `emDias`.
 */
export function emQuantosDias(
  a: Pick<Aniversariante, 'emDias' | 'ehHoje' | 'data'>,
  hoje: DataLocal,
): number {
  if (dataValida(a.data)) return diasAte(hoje, a.data)
  return a.ehHoje ? 0 : a.emDias
}

/**
 * "Hoje", "Amanhã" ou "Sábado, 6/12". Com `data`, comparada com `hoje` (a data local de hoje, no
 * fuso da comunidade), e o dia e o mês saem dela (28/2 para quem faz em 29/2 num ano que não é
 * bissexto). Sem `data`, o comportamento de antes: `emDias` contado a partir de `hoje`.
 */
export function quandoFazAniversario(
  a: Pick<Aniversariante, 'dia' | 'mes' | 'emDias' | 'ehHoje' | 'data'>,
  hoje: DataLocal,
  t: Traduzir = traduzirAgora,
  idioma: Idioma = idiomaAtivo(),
): string {
  if (dataValida(a.data)) {
    const dias = diasAte(hoje, a.data)
    if (dias === 0) return t('Hoje')
    if (dias === 1) return t('Amanhã')
    const [, mes, dia] = a.data.split('-').map(Number) as [number, number, number]
    return diaDaSemanaComData(a.data, dia, mes, idioma)
  }
  if (a.ehHoje || a.emDias <= 0) return t('Hoje')
  if (a.emDias === 1) return t('Amanhã')
  return diaDaSemanaComData(somarDias(hoje, a.emDias), a.dia, a.mes, idioma)
}

/** "Quer que a comunidade lembre do seu aniversário?" aparece no máximo uma vez por semana. */
export const chaveDoLembreteDoAniversario = (contaId: string) =>
  `uj.aniversario.lembrete.${contaId}`
/** "Agora não": o lembrete não volta mais neste aparelho para esta conta. */
export const chaveDoLembreteRecusado = (contaId: string) =>
  `uj.aniversario.lembrete.recusado.${contaId}`
const SEMANA_MS = 7 * DIA_MS

export function deveLembrarDoAniversario(ultimaVez: number | null, agora: number): boolean {
  return ultimaVez === null || agora - ultimaVez >= SEMANA_MS
}
