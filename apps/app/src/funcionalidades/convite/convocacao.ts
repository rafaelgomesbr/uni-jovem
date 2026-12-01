import type { Idioma } from '@uj/dominio'

import { idiomaAtivo, traduzirAgora } from '@/i18n/idiomaAtivo'
import type { Traduzir } from '@/i18n/traduzir'
import { dataDoInstante, diaDaSemana, formatarHora, nomesDosDias } from '@/utilidades/datas'

/**
 * Frases do convite de convocação (ADR 0012): quem ainda não tem o app recebe o link, instala e
 * responde. Data e hora no fuso do ENCONTRO (quem recebe pode estar em outro), em palavras de
 * todo dia: "sábado, 5/12" e "19h" (ou "19h30").
 *
 * D102: as funções recebem o `t` e o `idioma` da tela (sem eles, os desta hora).
 */

/** "sábado, 5/12" (dia e mês nos três idiomas, como o app escreve as datas). */
export function diaDaConvocacao(
  inicio: string,
  fuso: string,
  idioma: Idioma = idiomaAtivo(),
): string {
  const data = dataDoInstante(inicio, fuso)
  const [, mes, dia] = data.split('-').map(Number)
  return `${nomesDosDias(idioma)[diaDaSemana(data)] ?? ''}, ${dia}/${mes}`
}

/** "19h" ou "19h30" em português; "19:00" ou "19:30" em inglês e espanhol. */
export function horaDaConvocacao(
  inicio: string,
  fuso: string,
  idioma: Idioma = idiomaAtivo(),
): string {
  const hora = formatarHora(inicio, fuso)
  const [h = '', m = ''] = hora.split(':')
  if (!h) return ''
  if (idioma !== 'pt-BR') return hora
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`
}

/**
 * A função no fim da frase: as duas funções padrão viram verbo ("para conduzir", "para ajudar");
 * as outras vão pelo nome ("como Violão").
 */
export function comoNaFuncao(funcao: string, t: Traduzir = traduzirAgora): string {
  if (funcao === 'responsável') return t('para conduzir')
  if (funcao === 'integrante') return t('para ajudar')
  return t('como {{funcao}}', { funcao })
}

interface Convocacao {
  titulo: string
  inicio: string
  fuso: string
  funcao: string
}

/** "Você foi convocado para Sábado Jovem, sábado, 5/12, às 19h, como Violão". */
export function fraseDaConvocacao(
  c: Convocacao,
  t: Traduzir = traduzirAgora,
  idioma: Idioma = idiomaAtivo(),
): string {
  return t('Você foi convocado para {{titulo}}, {{dia}}, às {{hora}}, {{como}}', {
    titulo: c.titulo,
    dia: diaDaConvocacao(c.inicio, c.fuso, idioma),
    hora: horaDaConvocacao(c.inicio, c.fuso, idioma),
    como: comoNaFuncao(c.funcao, t),
  })
}

/**
 * O texto que vai junto do link no WhatsApp: "Ana convocou você para Sábado Jovem (sábado, 5/12,
 * 19h) como Violão. Toque no link para baixar o app e responder:". Sem nome de quem convida, a
 * forma que serve a qualquer pessoa.
 */
export function mensagemDaConvocacaoSemApp(
  c: Convocacao,
  quemConvida?: string | null,
  t: Traduzir = traduzirAgora,
  idioma: Idioma = idiomaAtivo(),
): string {
  const nome = quemConvida?.trim()
  const opcoes = {
    titulo: c.titulo,
    dia: diaDaConvocacao(c.inicio, c.fuso, idioma),
    hora: horaDaConvocacao(c.inicio, c.fuso, idioma),
    como: comoNaFuncao(c.funcao, t),
  }
  return nome
    ? t(
        '{{nome}} convocou você para {{titulo}} ({{dia}}, {{hora}}) {{como}}. Toque no link para baixar o app e responder:',
        { ...opcoes, nome },
      )
    : t(
        'Você foi convocado para {{titulo}} ({{dia}}, {{hora}}) {{como}}. Toque no link para baixar o app e responder:',
        opcoes,
      )
}
