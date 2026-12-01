import type { Idioma } from '@uj/dominio'

import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import {
  dataDoInstante,
  diaDaSemana,
  diasCurtos,
  formatarHora,
  hojeNoFuso,
  nomesDosDias,
  nomesDosMeses,
} from '@/utilidades/datas'

function numeros(data: string): [number, number, number] {
  const [a, m, d] = data.split('-').map(Number)
  return [a ?? 0, m ?? 1, d ?? 1]
}

const maiuscula = (texto: string) => texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1)

/**
 * As peças das datas curtas do cartão, no idioma (D102): o dia da semana (curto e longo, com
 * maiúscula), o dia e o mês abreviado ("nov", "Nov"). As três primeiras letras do mês servem aos
 * três idiomas (set, sep, Sep).
 */
function pecas(inicio: string, fuso: string, idioma: Idioma) {
  const data = dataDoInstante(inicio, fuso)
  const semana = diaDaSemana(data)
  const [, mes, dia] = numeros(data)
  // "segunda-feira" vira "Segunda".
  const longo = nomesDosDias(idioma)[semana] ?? ''
  return {
    curto: maiuscula(diasCurtos(idioma)[semana] ?? ''),
    longo: maiuscula(longo.split('-')[0] ?? longo),
    dia,
    mes: (nomesDosMeses(idioma)[mes - 1] ?? '').slice(0, 3),
  }
}

/** Quantos dias do calendário do fuso faltam para o encontro (0 é hoje, negativo já passou). */
export function diasAte(inicio: string, fuso: string, agora: Date): number {
  const [a, m, d] = numeros(dataDoInstante(inicio, fuso))
  const [ha, hm, hd] = numeros(hojeNoFuso(fuso, agora))
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(ha, hm - 1, hd)) / 86_400_000)
}

/** "Hoje", "Amanhã" ou "Em 5 dias": a proximidade em texto, para quem varre a tela (D62). */
export function proximidadeDoEncontro(dias: number, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  if (dias < 0) return t('Já começou')
  if (dias === 0) return t('Hoje')
  if (dias === 1) return t('Amanhã')
  return t('Em {{n}} dias', { n: dias })
}

/**
 * "Sábado, 21 de nov." (inglês: "Saturday 21 Nov", na ordem britânica como as outras datas em
 * inglês): o dia da semana e a data completa (o encontro de daqui a 12 dias não diz só "Sábado").
 */
export function dataCompleta(inicio: string, fuso: string, idioma: Idioma = idiomaAtivo()): string {
  const p = pecas(inicio, fuso, idioma)
  return idioma === 'en' ? `${p.longo} ${p.dia} ${p.mes}` : `${p.longo}, ${p.dia} de ${p.mes}.`
}

/**
 * "Sáb., 28 de nov." (inglês: "Sat 28 Nov"): o dia da semana abreviado e a data (o formato do
 * cartão do momento, D68).
 */
export function dataCurta(inicio: string, fuso: string, idioma: Idioma = idiomaAtivo()): string {
  const p = pecas(inicio, fuso, idioma)
  return idioma === 'en' ? `${p.curto} ${p.dia} ${p.mes}` : `${p.curto}., ${p.dia} de ${p.mes}.`
}

/** "Dom., 29 nov.": o dia da semana e o dia, sem o "de" (cabe numa linha só ao lado do sol do cartão). */
export function dataCompacta(inicio: string, fuso: string, idioma: Idioma = idiomaAtivo()): string {
  const p = pecas(inicio, fuso, idioma)
  return idioma === 'en' ? `${p.curto} ${p.dia} ${p.mes}` : `${p.curto}., ${p.dia} ${p.mes}.`
}

/** "29 nov." (inglês: "29 Nov"): só o dia e o mês, para frases ("O encontro de 21 nov. terminou."). */
export function diaEMes(inicio: string, fuso: string, idioma: Idioma = idiomaAtivo()): string {
  const p = pecas(inicio, fuso, idioma)
  return idioma === 'en' ? `${p.dia} ${p.mes}` : `${p.dia} ${p.mes}.`
}

/** "Dom., 29 nov. · 16:00": a linha de data e hora do cartão do momento (D79); a duração fica no encontro. */
export function dataEHoraDoCartao(
  inicio: string,
  fuso: string,
  idioma: Idioma = idiomaAtivo(),
): string {
  return `${dataCompacta(inicio, fuso, idioma)} · ${formatarHora(inicio, fuso)}`
}
