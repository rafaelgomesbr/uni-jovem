import type { Idioma } from '@uj/dominio'

import { idiomaAtivo, traduzirAgora, type Traduzir } from '@/i18n'
import {
  ENCONTROS_PARA_SUMIR,
  type FrequenciaDaPessoa,
  type FrequenciaNaLista,
} from '@/servicos/contratoDaFrequencia'
import { dataDoInstante, diaDaSemana, diasCurtos, hojeNoFuso } from '@/utilidades/datas'

/*
 * Idioma (D102): cada função que escreve texto recebe o `t` (ou o `idioma`) da tela no fim; sem
 * ele, vale o idioma desta hora (os testes, em português, chamam sem).
 */

/** "12/11": dia e mês no fuso da comunidade (a mesma ordem nos três idiomas). */
export function diaEMes(iso: string, fuso: string): string {
  const data = dataDoInstante(iso, fuso)
  const [, m, d] = data.split('-')
  return `${d}/${m}`
}

/** "12/11" neste ano; "12/11/2025" quando é de outro ano (senão parece recente). */
export function diaEMesComAno(iso: string, fuso: string, agora: Date = new Date()): string {
  const data = dataDoInstante(iso, fuso)
  const [a, m, d] = data.split('-')
  return a === hojeNoFuso(fuso, agora).slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${a}`
}

/** "sáb, 15/11": a data de um encontro na lista da frequência. */
export function diaDoEncontro(iso: string, fuso: string, idioma: Idioma = idiomaAtivo()): string {
  return `${diasCurtos(idioma)[diaDaSemana(dataDoInstante(iso, fuso))]}, ${diaEMes(iso, fuso)}`
}

/**
 * "Veio a 5 dos últimos 8 encontros. Última vez: 12/11." Os encontros são os que contam para a
 * pessoa (o Geral e os dos ministérios dela, já encerrados): a API conta, o texto só diz.
 */
export function textoDaFrequencia(
  f: FrequenciaDaPessoa,
  fuso: string,
  agora: Date = new Date(),
  t: Traduzir = traduzirAgora,
): string {
  const total = f.encontrosConsiderados
  const ultima = f.ultimaPresenca
    ? ` ${t('Última vez: {{dia}}.', { dia: diaEMesComAno(f.ultimaPresenca, fuso, agora) })}`
    : ''
  if (total === 1) {
    return f.presencas > 0
      ? `${t('Veio ao último encontro.')}${ultima}`
      : t('Faltou ao último encontro.')
  }
  if (f.presencas === 0) {
    return `${t('Faltou aos últimos {{total}} encontros.', { total })}${ultima}`
  }
  return `${t('Veio a {{presencas}} dos últimos {{total}} encontros.', {
    presencas: f.presencas,
    total,
  })}${ultima}`
}

/** "Faltou aos últimos 3 encontros. A última vez foi em 12/11." */
export function textoDoSumido(
  p: Pick<FrequenciaNaLista, 'ultimaPresenca' | 'encontros'>,
  fuso: string,
  agora: Date = new Date(),
  t: Traduzir = traduzirAgora,
): string {
  const base = t('Faltou aos últimos {{total}} encontros.', { total: ENCONTROS_PARA_SUMIR })
  if (p.ultimaPresenca) {
    return `${base} ${t('A última vez foi em {{dia}}.', {
      dia: diaEMesComAno(p.ultimaPresenca, fuso, agora),
    })}`
  }
  return p.encontros > ENCONTROS_PARA_SUMIR
    ? `${base} ${t('Não veio a nenhum dos últimos {{total}}.', { total: p.encontros })}`
    : base
}

/** O aviso do Início: "3 pessoas faltaram aos últimos encontros". */
export function textoDoAvisoDeSumidos(quantas: number, t: Traduzir = traduzirAgora): string {
  return t('{{n}} pessoa faltou aos últimos encontros', {
    n: quantas,
    plural: '{{n}} pessoas faltaram aos últimos encontros',
  })
}
