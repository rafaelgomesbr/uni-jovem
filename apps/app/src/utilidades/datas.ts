/**
 * Datas no fuso da COMUNIDADE (não no do aparelho): quem viaja continua vendo
 * o horário do encontro como ele é lá. A conversão usa as funções puras de
 * `@uj/dominio` (as mesmas da API), sem depender do Intl do aparelho para
 * calcular; o Intl só entra para descobrir o fuso do próprio aparelho.
 *
 * Idioma (D102): os nomes de meses e dias e as palavras de ligação ("às", "de")
 * seguem o idioma do app. Cada função que escreve texto aceita o `idioma` no fim;
 * sem ele, vale o idioma ativo. Num componente, passe o `idioma` de `useIdioma()`:
 * o React Compiler guarda o resultado pelos argumentos, e sem o idioma neles a
 * data ficaria no idioma antigo depois da troca. A ordem é dia, mês e ano nos
 * três idiomas (15/11/2026), a mesma que `lerDataDigitada` aceita. Inglês segue a
 * forma britânica também por extenso, sem vírgula depois do dia da semana:
 * "Saturday 15 November 2026", "Sat 15/11" (teste da web de 01/12/2026: a forma
 * americana, "November 15", misturava as duas ordens no mesmo app).
 */
import {
  dataNoFuso,
  dataValida,
  deslocamentoDoFuso,
  instanteNoFuso,
  type DataLocal,
  type Idioma,
} from '@uj/dominio'

import { idiomaAtivo } from '@/i18n/idiomaAtivo'

export type { DataLocal } from '@uj/dominio'

const FUSO_PADRAO = 'America/Sao_Paulo'

/** Em português. Para o idioma do app, use `nomesDosMeses(idioma)`. */
export const NOMES_DOS_MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
] as const

/** Em português. Para o idioma do app, use `nomesDosDias(idioma)`. */
export const NOMES_DOS_DIAS = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
] as const

/** Em português. Para o idioma do app, use `diasCurtos(idioma)`. */
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'] as const

type Doze = readonly [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
]
type Sete = readonly [string, string, string, string, string, string, string]

const MESES: Readonly<Record<Idioma, Doze>> = {
  'pt-BR': NOMES_DOS_MESES,
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  es: [
    'enero',
    'febrero',
    'marzo',
    'abril',
    'mayo',
    'junio',
    'julio',
    'agosto',
    'septiembre',
    'octubre',
    'noviembre',
    'diciembre',
  ],
}

const DIAS: Readonly<Record<Idioma, Sete>> = {
  'pt-BR': NOMES_DOS_DIAS,
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
}

const CURTOS: Readonly<Record<Idioma, Sete>> = {
  'pt-BR': DIAS_CURTOS,
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  es: ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'],
}

interface Ligacoes {
  as: string
  e: string
  hora: readonly [string, string]
  minuto: readonly [string, string]
  segundo: readonly [string, string]
}

/** As palavras que ligam data, hora e duração em cada idioma. */
const LIGACOES: Readonly<Record<Idioma, Ligacoes>> = {
  'pt-BR': {
    as: 'às',
    e: 'e',
    hora: ['hora', 'horas'],
    minuto: ['minuto', 'minutos'],
    segundo: ['segundo', 'segundos'],
  },
  en: {
    as: 'at',
    e: 'and',
    hora: ['hour', 'hours'],
    minuto: ['minute', 'minutes'],
    segundo: ['second', 'seconds'],
  },
  es: {
    as: 'a las',
    e: 'y',
    hora: ['hora', 'horas'],
    minuto: ['minuto', 'minutos'],
    segundo: ['segundo', 'segundos'],
  },
}

/** Janeiro a dezembro no idioma (em português e espanhol, com inicial minúscula). */
export function nomesDosMeses(idioma: Idioma = idiomaAtivo()): Doze {
  return MESES[idioma]
}

/** Domingo a sábado no idioma. */
export function nomesDosDias(idioma: Idioma = idiomaAtivo()): Sete {
  return DIAS[idioma]
}

/** "dom" a "sáb" (inglês: "Sun" a "Sat"). */
export function diasCurtos(idioma: Idioma = idiomaAtivo()): Sete {
  return CURTOS[idioma]
}

export function fusoDoAparelho(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || FUSO_PADRAO
  } catch {
    return FUSO_PADRAO
  }
}

/** A data AAAA-MM-DD de um parâmetro de rota, se for uma data real. */
export function dataValidaOuNula(texto: string | null | undefined): DataLocal | null {
  return texto && dataValida(texto) ? texto : null
}

function partes(data: DataLocal): [number, number, number] {
  return data.split('-').map(Number) as [number, number, number]
}

const dois = (n: number) => String(n).padStart(2, '0')

export function montarData(ano: number, mes0: number, dia: number): DataLocal {
  return new Date(Date.UTC(ano, mes0, dia)).toISOString().slice(0, 10)
}

export function somarDias(data: DataLocal, dias: number): DataLocal {
  const [a, m, d] = partes(data)
  return montarData(a, m - 1, d + dias)
}

export function somarMeses(data: DataLocal, meses: number): DataLocal {
  const [a, m] = partes(data)
  return montarData(a, m - 1 + meses, 1)
}

/** 0 = domingo ... 6 = sábado. */
export function diaDaSemana(data: DataLocal): number {
  const [a, m, d] = partes(data)
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay()
}

export function hojeNoFuso(fuso: string, agora: Date = new Date()): DataLocal {
  return dataNoFuso(agora, fuso)
}

/** Data de parede de um instante ISO no fuso. */
export function dataDoInstante(iso: string, fuso: string): DataLocal {
  return dataNoFuso(new Date(iso), fuso)
}

/** Hora de parede (HH:MM) de um instante no fuso. */
export function formatarHora(iso: string, fuso: string): string {
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  return new Date(t + deslocamentoDoFuso(fuso, t)).toISOString().slice(11, 16)
}

/** 15/11/2026 */
export function formatarDataLocal(data: DataLocal): string {
  const [a, m, d] = partes(data)
  return `${dois(d)}/${dois(m)}/${a}`
}

/**
 * sábado, 15 de novembro de 2026 · Saturday 15 November 2026 · sábado, 15 de noviembre de 2026
 */
export function formatarDataPorExtenso(
  data: DataLocal,
  comAno = true,
  idioma: Idioma = idiomaAtivo(),
): string {
  const [a, m, d] = partes(data)
  const dia = DIAS[idioma][diaDaSemana(data)]
  const mes = MESES[idioma][m - 1]
  if (idioma === 'en') return comAno ? `${dia} ${d} ${mes} ${a}` : `${dia} ${d} ${mes}`
  const base = `${dia}, ${d} de ${mes}`
  return comAno ? `${base} de ${a}` : base
}

/** Inglês britânico não põe vírgula entre o dia da semana e a data ("Sat 15/11"). */
const depoisDoDia = (idioma: Idioma) => (idioma === 'en' ? ' ' : ', ')

/** sáb, 15/11 (inglês: "Sat 15/11") */
export function formatarDiaCurto(data: DataLocal, idioma: Idioma = idiomaAtivo()): string {
  const [, m, d] = partes(data)
  return `${CURTOS[idioma][diaDaSemana(data)]}${depoisDoDia(idioma)}${dois(d)}/${dois(m)}`
}

/** sáb, 15/11/2026 às 16:00 (sempre absoluto). Inglês: "Sat 15/11/2026 at 16:00". */
export function formatarQuando(iso: string, fuso: string, idioma: Idioma = idiomaAtivo()): string {
  const data = dataDoInstante(iso, fuso)
  const curto = CURTOS[idioma][diaDaSemana(data)]
  const quando = `${curto}${depoisDoDia(idioma)}${formatarDataLocal(data)}`
  return `${quando} ${LIGACOES[idioma].as} ${formatarHora(iso, fuso)}`
}

/** Por extenso, para o leitor de tela: "sábado, 15 de novembro de 2026, às 16:00". */
export function falarQuando(iso: string, fuso: string, idioma: Idioma = idiomaAtivo()): string {
  const data = formatarDataPorExtenso(dataDoInstante(iso, fuso), true, idioma)
  return `${data}, ${LIGACOES[idioma].as} ${formatarHora(iso, fuso)}`
}

/** 45 min · 1 h · 1 h 05 min */
export function formatarDuracao(minutos: number): string {
  const m = Math.max(0, Math.round(minutos))
  if (m < 60) return `${m} min`
  const h = Math.floor(m / 60)
  const resto = m % 60
  return resto ? `${h} h ${dois(resto)} min` : `${h} h`
}

/** Aceita 15/11/2026, 15-11-2026 e 2026-11-15. `null` se não for uma data real. */
export function lerDataDigitada(texto: string): DataLocal | null {
  const limpo = texto.trim()
  let a: number, m: number, d: number
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(limpo)
  const br = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(limpo)
  if (iso) [a, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])]
  else if (br) [d, m, a] = [Number(br[1]), Number(br[2]), Number(br[3])]
  else return null
  if (m < 1 || m > 12 || d < 1 || d > 31) return null
  const data = montarData(a, m - 1, d)
  return data === `${a}-${dois(m)}-${dois(d)}` ? data : null
}

/** Aceita 16:00, 16h, 16h30, 1630. `null` se não for uma hora válida. */
export function lerHoraDigitada(texto: string): string | null {
  const limpo = texto.trim().toLowerCase().replace(/\s/g, '')
  const r = /^(\d{1,2})(?:[:h]?(\d{2}))?h?$/.exec(limpo)
  if (!r) return null
  const h = Number(r[1])
  const mi = Number(r[2] ?? 0)
  if (h > 23 || mi > 59) return null
  return `${dois(h)}:${dois(mi)}`
}

/** Instante ISO de uma data e hora de parede no fuso (respeita horário de verão). */
export function instanteDeDataEHora(data: DataLocal, hora: string, fuso: string): string {
  return instanteNoFuso(data, hora, fuso).toISOString()
}

/** Domingo da semana da data. */
export function inicioDaSemana(data: DataLocal): DataLocal {
  return somarDias(data, -diaDaSemana(data))
}

export function inicioDoMes(data: DataLocal): DataLocal {
  return `${data.slice(0, 8)}01`
}

/** As 42 casas (6 semanas, de domingo a sábado) que cobrem o mês da data. */
export function gradeDoMes(data: DataLocal): DataLocal[] {
  const primeiro = inicioDaSemana(inicioDoMes(data))
  return Array.from({ length: 42 }, (_, i) => somarDias(primeiro, i))
}

/** Novembro de 2026 · November 2026 · Noviembre de 2026 */
export function nomeDoMesEAno(data: DataLocal, idioma: Idioma = idiomaAtivo()): string {
  const [a, m] = partes(data)
  const nome = MESES[idioma][m - 1] ?? ''
  const mes = `${nome.charAt(0).toUpperCase()}${nome.slice(1)}`
  return idioma === 'en' ? `${mes} ${a}` : `${mes} de ${a}`
}

/** Minutos inteiros entre dois instantes (b - a). */
export function minutosEntre(a: number, b: number): number {
  return Math.floor((b - a) / 60_000)
}

/** 05:07 ou 1:05:07, para cronômetros. */
export function formatarCronometro(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h ? `${h}:${dois(m)}:${dois(s)}` : `${dois(m)}:${dois(s)}`
}

/** Para o leitor de tela: "5 minutos e 7 segundos" (inglês: "5 minutes and 7 seconds"). */
export function falarCronometro(ms: number, idioma: Idioma = idiomaAtivo()): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const l = LIGACOES[idioma]
  const unidade = (n: number, [um, varios]: readonly [string, string]) =>
    `${n} ${n === 1 ? um : varios}`
  const pedacos = [
    h ? unidade(h, l.hora) : null,
    m ? unidade(m, l.minuto) : null,
    !h && s ? unidade(s, l.segundo) : null,
  ].filter(Boolean)
  return pedacos.length ? pedacos.join(` ${l.e} `) : unidade(0, l.segundo)
}
