/**
 * Contas puras da Agenda v3 (D69): o texto da linha "Você: ..." e os formatos de data e horário da
 * linha. O agrupamento por dia (D79) mora em `dias.ts`. Sem tela, para testar sem renderizar nada.
 *
 * Idioma (D102): como em `utilidades/datas`, cada função que escreve texto aceita o `idioma` no
 * fim; sem ele, vale o idioma ativo. Num componente, passe o `idioma` de `useIdioma()`.
 */
import type { Idioma } from '@uj/dominio'

import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { traduzirPara } from '@/i18n/traduzir'
import {
  dataDoInstante,
  diaDaSemana,
  diasCurtos,
  formatarHora,
  nomesDosDias,
  type DataLocal,
} from '@/utilidades/datas'

import { funcaoNoIdioma } from '../eventos/funcaoNoIdioma'

export function primeiraMaiuscula(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1)
}

/** "SÁB 16:00 às 17:00 · Salão da igreja": a linha de horário e lugar do encontro. */
export function horarioELocal(
  e: { inicio: string; fuso: string; duracaoMin: number; localNome: string | null },
  comDia = true,
  idioma: Idioma = idiomaAtivo(),
): string {
  const dia = dataDoInstante(e.inicio, e.fuso)
  const fim = new Date(Date.parse(e.inicio) + e.duracaoMin * 60_000).toISOString()
  const horas = traduzirPara(idioma, '{{inicio}} às {{fim}}', {
    inicio: formatarHora(e.inicio, e.fuso),
    fim: formatarHora(fim, e.fuso),
  })
  const diaCurto = (diasCurtos(idioma)[diaDaSemana(dia)] ?? '').toLocaleUpperCase('pt-BR')
  return [comDia ? `${diaCurto} ${horas}` : horas, e.localNome].filter(Boolean).join(' · ')
}

export interface ParteDaPessoa {
  funcao: string
  etapaTitulo: string | null
  estado: 'pendente' | 'confirmada' | 'recusada' | 'substituicao_pedida'
}

/**
 * "Louvor · Vocal": a etapa e a função; sem etapa, só a função (a pessoa serve no encontro todo).
 * A função padrão sai no idioma ("Louvor · Vocals"); o título da etapa é da comunidade e não muda.
 */
export function nomeDaParte(
  p: Pick<ParteDaPessoa, 'funcao' | 'etapaTitulo'>,
  idioma: Idioma = idiomaAtivo(),
): string {
  const funcao = primeiraMaiuscula(funcaoNoIdioma(p.funcao, idioma))
  return p.etapaTitulo ? `${p.etapaTitulo} · ${funcao}` : funcao
}

/**
 * O que a linha da Agenda diz de quem é a pessoa no encontro. Recusada não aparece como
 * parte (a linha diz "Você avisou que não pode."); sem nenhuma parte, o texto é nulo.
 */
export function textoDaSuaParte(
  partes: readonly ParteDaPessoa[],
  idioma: Idioma = idiomaAtivo(),
): string | null {
  const ativas = partes.filter((p) => p.estado !== 'recusada')
  if (ativas.length > 0) {
    return traduzirPara(idioma, 'Você: {{partes}}', {
      partes: ativas.map((p) => nomeDaParte(p, idioma)).join(', '),
    })
  }
  if (partes.length > 0) return traduzirPara(idioma, 'Você avisou que não pode.')
  return null
}

/** "sábado 28": o dia da semana por extenso e o número, para o toast de quem aceitou. */
export function diaDoToast(inicio: string, fuso: string, idioma: Idioma = idiomaAtivo()): string {
  const dia = dataDoInstante(inicio, fuso)
  return `${nomesDosDias(idioma)[diaDaSemana(dia)]} ${Number(dia.slice(8, 10))}`
}

const MESES_CURTOS: Readonly<Record<Idioma, readonly string[]>> = {
  'pt-BR': [
    'jan.',
    'fev.',
    'mar.',
    'abr.',
    'maio',
    'jun.',
    'jul.',
    'ago.',
    'set.',
    'out.',
    'nov.',
    'dez.',
  ],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  es: [
    'ene.',
    'feb.',
    'mar.',
    'abr.',
    'may.',
    'jun.',
    'jul.',
    'ago.',
    'sept.',
    'oct.',
    'nov.',
    'dic.',
  ],
}

/**
 * "5 de dez.": o dia e o mês abreviado (o ano nunca importa numa agenda de semanas). Em inglês,
 * "5 Dec" (a ordem britânica, a mesma das datas em número); em espanhol, "5 de dic.".
 */
export function diaEMesCurto(data: DataLocal, idioma: Idioma = idiomaAtivo()): string {
  const dia = Number(data.slice(8, 10))
  const mes = MESES_CURTOS[idioma][Number(data.slice(5, 7)) - 1] ?? ''
  return idioma === 'en' ? `${dia} ${mes}` : `${dia} de ${mes}`
}

/**
 * "Sáb., 28 de nov.": o dia da semana abreviado com a data (o formato da linha e do cartão).
 * Em inglês, "Sat 28 Nov" (sem ponto na abreviatura e sem vírgula, na forma britânica).
 */
export function dataCurtaDoDia(dia: DataLocal, idioma: Idioma = idiomaAtivo()): string {
  const semana = primeiraMaiuscula(diasCurtos(idioma)[diaDaSemana(dia)] ?? '')
  const ligacao = idioma === 'en' ? ' ' : '., '
  return `${semana}${ligacao}${diaEMesCurto(dia, idioma)}`
}

/** O mesmo, a partir do instante do encontro e do fuso dele. */
export function dataCurtaDoEncontro(
  inicio: string,
  fuso: string,
  idioma: Idioma = idiomaAtivo(),
): string {
  return dataCurtaDoDia(dataDoInstante(inicio, fuso), idioma)
}
