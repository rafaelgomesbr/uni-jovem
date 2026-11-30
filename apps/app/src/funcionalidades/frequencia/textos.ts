import {
  ENCONTROS_PARA_SUMIR,
  type FrequenciaDaPessoa,
  type FrequenciaNaLista,
} from '@/servicos/contratoDaFrequencia'
import { dataDoInstante, DIAS_CURTOS, diaDaSemana, hojeNoFuso } from '@/utilidades/datas'

/** "12/11": dia e mês no fuso da comunidade. */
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
export function diaDoEncontro(iso: string, fuso: string): string {
  return `${DIAS_CURTOS[diaDaSemana(dataDoInstante(iso, fuso))]}, ${diaEMes(iso, fuso)}`
}

/**
 * "Veio a 5 dos últimos 8 encontros. Última vez: 12/11." Os encontros são os que contam para a
 * pessoa (o Geral e os dos ministérios dela, já encerrados): a API conta, o texto só diz.
 */
export function textoDaFrequencia(
  f: FrequenciaDaPessoa,
  fuso: string,
  agora: Date = new Date(),
): string {
  const total = f.encontrosConsiderados
  const ultima = f.ultimaPresenca
    ? ` Última vez: ${diaEMesComAno(f.ultimaPresenca, fuso, agora)}.`
    : ''
  if (total === 1) {
    return f.presencas > 0 ? `Veio ao último encontro.${ultima}` : 'Faltou ao último encontro.'
  }
  if (f.presencas === 0) return `Faltou aos últimos ${total} encontros.${ultima}`
  return `Veio a ${f.presencas} dos últimos ${total} encontros.${ultima}`
}

/** "Faltou aos últimos 3 encontros. A última vez foi em 12/11." */
export function textoDoSumido(
  p: Pick<FrequenciaNaLista, 'ultimaPresenca' | 'encontros'>,
  fuso: string,
  agora: Date = new Date(),
): string {
  const base = `Faltou aos últimos ${ENCONTROS_PARA_SUMIR} encontros.`
  if (p.ultimaPresenca) {
    return `${base} A última vez foi em ${diaEMesComAno(p.ultimaPresenca, fuso, agora)}.`
  }
  return p.encontros > ENCONTROS_PARA_SUMIR
    ? `${base} Não veio a nenhum dos últimos ${p.encontros}.`
    : base
}

/** O aviso do Início: "3 pessoas faltaram aos últimos encontros". */
export function textoDoAvisoDeSumidos(quantas: number): string {
  return quantas === 1
    ? '1 pessoa faltou aos últimos encontros'
    : `${quantas} pessoas faltaram aos últimos encontros`
}
