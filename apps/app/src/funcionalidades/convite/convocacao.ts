import { dataDoInstante, diaDaSemana, formatarHora, NOMES_DOS_DIAS } from '@/utilidades/datas'

/**
 * Frases do convite de convocação (ADR 0012): quem ainda não tem o app recebe o link, instala e
 * responde. Data e hora no fuso do ENCONTRO (quem recebe pode estar em outro), em palavras de
 * todo dia: "sábado, 5/12" e "19h" (ou "19h30").
 */

/** "sábado, 5/12". */
export function diaDaConvocacao(inicio: string, fuso: string): string {
  const data = dataDoInstante(inicio, fuso)
  const [, mes, dia] = data.split('-').map(Number)
  return `${NOMES_DOS_DIAS[diaDaSemana(data)] ?? ''}, ${dia}/${mes}`
}

/** "19h" ou "19h30". */
export function horaDaConvocacao(inicio: string, fuso: string): string {
  const [h = '', m = ''] = formatarHora(inicio, fuso).split(':')
  if (!h) return ''
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`
}

/**
 * A função no fim da frase: as duas funções padrão viram verbo ("para conduzir", "para ajudar");
 * as outras vão pelo nome ("como Violão").
 */
export function comoNaFuncao(funcao: string): string {
  if (funcao === 'responsável') return 'para conduzir'
  if (funcao === 'integrante') return 'para ajudar'
  return `como ${funcao}`
}

interface Convocacao {
  titulo: string
  inicio: string
  fuso: string
  funcao: string
}

/** "Você foi convocado para Sábado Jovem, sábado, 5/12, às 19h, como Violão". */
export function fraseDaConvocacao(c: Convocacao): string {
  return `Você foi convocado para ${c.titulo}, ${diaDaConvocacao(c.inicio, c.fuso)}, às ${horaDaConvocacao(c.inicio, c.fuso)}, ${comoNaFuncao(c.funcao)}`
}

/**
 * O texto que vai junto do link no WhatsApp: "Ana convocou você para Sábado Jovem (sábado, 5/12,
 * 19h) como Violão. Toque no link para baixar o app e responder:". Sem nome de quem convida, a
 * forma que serve a qualquer pessoa.
 */
export function mensagemDaConvocacaoSemApp(c: Convocacao, quemConvida?: string | null): string {
  const nome = quemConvida?.trim()
  const quem = nome ? `${nome} convocou você` : 'Você foi convocado'
  return `${quem} para ${c.titulo} (${diaDaConvocacao(c.inicio, c.fuso)}, ${horaDaConvocacao(c.inicio, c.fuso)}) ${comoNaFuncao(c.funcao)}. Toque no link para baixar o app e responder:`
}
