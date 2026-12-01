import type { Idioma } from '@uj/dominio'

import { idiomaAtivo, traduzirAgora, type Traduzir } from '@/i18n'
import { dataDoInstante, formatarHora, fusoDoAparelho } from '@/utilidades/datas'

import type { OperacaoNaFila } from './tipos'

/**
 * Horas da sincronização no fuso do APARELHO (é a hora em que a pessoa
 * baixou ou enviou, não a do encontro). Sempre absolutas.
 */
export function horaNoAparelho(iso: string): string {
  return formatarHora(iso, fusoDoAparelho())
}

/** 28/11 (dia e mês nos três idiomas, D102) */
export function diaEMesNoAparelho(iso: string): string {
  const [, m, d] = dataDoInstante(iso, fusoDoAparelho()).split('-')
  return `${d}/${m}`
}

const LIGACAO_DA_HORA: Readonly<Record<Idioma, string>> = { 'pt-BR': 'às', en: 'at', es: 'a las' }

/** 28/11 às 14:32 · 28/11 at 14:32 · 28/11 a las 14:32 */
export function quandoNoAparelho(iso: string, idioma: Idioma = idiomaAtivo()): string {
  return `${diaEMesNoAparelho(iso)} ${LIGACAO_DA_HORA[idioma]} ${horaNoAparelho(iso)}`
}

/** "Pronto para usar sem internet · atualizado às 14:32 · válido até 28/11" */
export function textoDoPreparo(
  baixadoEm: string,
  validoAte: string,
  t: Traduzir = traduzirAgora,
): string {
  return t('Pronto para usar sem internet · atualizado às {{hora}} · válido até {{dia}}', {
    hora: horaNoAparelho(baixadoEm),
    dia: diaEMesNoAparelho(validoAte),
  })
}

/** Selo de cada tipo de operação ainda no aparelho. */
export function seloDaOperacao(op: OperacaoNaFila, t: Traduzir = traduzirAgora): string {
  switch (op.tipo) {
    case 'ao_vivo.proposta':
      return t('Só neste aparelho')
    case 'inscricao.intencao':
      return t('Pendente: vaga não garantida')
    default:
      return t('Aguardando envio')
  }
}
