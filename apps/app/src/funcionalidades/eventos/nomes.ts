import type { DiaDaSemana, Idioma, RegraDeRecorrencia, StatusDoEvento } from '@uj/dominio'
import type { Paleta } from '@uj/tokens'

import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { paraTraduzir, traduzirPara } from '@/i18n/traduzir'
import type {
  EstadoDaAtribuicao,
  TipoDeChecklist,
  Visibilidade,
} from '@/servicos/contratoDosEventos'
import type { TomDoChip } from '@/ui/Chip'
import { nomesDosDias } from '@/utilidades/datas'

/*
 * Os nomes abaixo estão em português e marcados com `paraTraduzir`: a tela mostra com
 * `t(NOME_DO_STATUS[status])` (D102).
 */

export const NOME_DO_STATUS: Readonly<Record<StatusDoEvento, string>> = {
  rascunho: paraTraduzir('Rascunho'),
  publicado: paraTraduzir('Publicado'),
  cancelado: paraTraduzir('Cancelado'),
  adiado: paraTraduzir('Adiado'),
  encerrado: paraTraduzir('Encerrado'),
}

export const COR_DO_STATUS: Readonly<Record<StatusDoEvento, keyof Paleta>> = {
  rascunho: 'textoSuave',
  publicado: 'sucesso',
  cancelado: 'erro',
  adiado: 'alerta',
  encerrado: 'textoSuave',
}

/** Chip da situação (2.12.12). Publicado não ganha chip: é o normal. */
export const TOM_DO_STATUS: Readonly<Record<StatusDoEvento, TomDoChip | null>> = {
  rascunho: 'neutro',
  publicado: null,
  cancelado: 'erro',
  adiado: 'alerta',
  encerrado: 'neutro',
}

/**
 * Chip da convocação (2.12.12; vocabulário da D54). O texto sempre vai junto
 * da cor: a cor nunca é o único sinal.
 */
export const CHIP_DO_ESTADO_DA_ATRIBUICAO: Readonly<
  Record<EstadoDaAtribuicao, { texto: string; tom: TomDoChip }>
> = {
  pendente: { texto: paraTraduzir('Aguardando resposta'), tom: 'alerta' },
  confirmada: { texto: paraTraduzir('Aceitou'), tom: 'sucesso' },
  recusada: { texto: paraTraduzir('Não pode ir'), tom: 'erro' },
  substituicao_pedida: { texto: paraTraduzir('Pediu troca'), tom: 'info' },
}

export const NOME_DA_VISIBILIDADE: Readonly<Record<Visibilidade, string>> = {
  interna: paraTraduzir('Interna'),
  publica: paraTraduzir('Pública'),
}

export const DESCRICAO_DA_VISIBILIDADE: Readonly<Record<Visibilidade, string>> = {
  interna: paraTraduzir('Só quem participa da comunidade vê.'),
  publica: paraTraduzir('Ganha uma página aberta com inscrição, para compartilhar no WhatsApp.'),
}

export const NOME_DO_ESTADO_DA_ATRIBUICAO: Readonly<Record<EstadoDaAtribuicao, string>> = {
  pendente: CHIP_DO_ESTADO_DA_ATRIBUICAO.pendente.texto,
  confirmada: CHIP_DO_ESTADO_DA_ATRIBUICAO.confirmada.texto,
  recusada: CHIP_DO_ESTADO_DA_ATRIBUICAO.recusada.texto,
  substituicao_pedida: CHIP_DO_ESTADO_DA_ATRIBUICAO.substituicao_pedida.texto,
}

export const COR_DO_ESTADO_DA_ATRIBUICAO: Readonly<Record<EstadoDaAtribuicao, keyof Paleta>> = {
  pendente: 'alerta',
  confirmada: 'sucesso',
  recusada: 'erro',
  substituicao_pedida: 'alerta',
}

export const NOME_DO_CHECKLIST: Readonly<Record<TipoDeChecklist, string>> = {
  preparacao: paraTraduzir('Preparação'),
  encerramento: paraTraduzir('Encerramento'),
}

// ------------------------------------------------------------ a regra da série, por extenso

/*
 * A frase da regra muda de forma entre os idiomas (gênero do dia e do ordinal em português,
 * "on" em inglês, "los" em espanhol): os pedaços de gramática ficam aqui, por idioma, como em
 * `utilidades/datas`; as frases fixas passam pelo catálogo.
 */
const PLURAL_DOS_DIAS: Readonly<Record<Idioma, readonly string[]>> = {
  'pt-BR': ['domingos', 'segundas', 'terças', 'quartas', 'quintas', 'sextas', 'sábados'],
  en: ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'],
  es: ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'],
}

type Semana = 1 | 2 | 3 | 4 | -1
const ORDINAL_MASCULINO: Readonly<Record<Semana, string>> = {
  1: 'primeiro',
  2: 'segundo',
  3: 'terceiro',
  4: 'quarto',
  [-1]: 'último',
}
const ORDINAL_FEMININO: Readonly<Record<Semana, string>> = {
  1: 'primeira',
  2: 'segunda',
  3: 'terceira',
  4: 'quarta',
  [-1]: 'última',
}
const ORDINAL_EN: Readonly<Record<Semana, string>> = {
  1: 'first',
  2: 'second',
  3: 'third',
  4: 'fourth',
  [-1]: 'last',
}
const ORDINAL_ES: Readonly<Record<Semana, string>> = {
  1: 'primer',
  2: 'segundo',
  3: 'tercer',
  4: 'cuarto',
  [-1]: 'último',
}

function juntar(itens: string[], idioma: Idioma): string {
  if (itens.length <= 1) return itens.join('')
  return traduzirPara(idioma, '{{a}} e {{b}}', {
    a: itens.slice(0, -1).join(', '),
    b: itens.at(-1)!,
  })
}

function diasDaSemanaNaRegra(dias: readonly DiaDaSemana[], idioma: Idioma): string {
  const plural = PLURAL_DOS_DIAS[idioma]
  if (idioma === 'en')
    return `on ${juntar(
      dias.map((d) => plural[d]!),
      idioma,
    )}`
  if (idioma === 'es')
    return juntar(
      dias.map((d) => `los ${plural[d]!}`),
      idioma,
    )
  return juntar(
    dias.map((d) => `${d === 0 || d === 6 ? 'aos' : 'às'} ${plural[d]!}`),
    idioma,
  )
}

function diaDaSemanaDoMes(semana: Semana, dia: DiaDaSemana, idioma: Idioma): string {
  const nome = nomesDosDias(idioma)[dia]!
  if (idioma === 'en') return `on the ${ORDINAL_EN[semana]} ${nome}`
  if (idioma === 'es') return `el ${ORDINAL_ES[semana]} ${nome}`
  // Sábado e domingo são masculinos; os demais dias, femininos.
  const masculino = dia === 0 || dia === 6
  const ordinal = (masculino ? ORDINAL_MASCULINO : ORDINAL_FEMININO)[semana]
  return `${masculino ? 'no' : 'na'} ${ordinal} ${nome}`
}

/** "Toda semana, aos sábados, às 16:00" e parecidos. */
export function descreverRegra(
  regra: RegraDeRecorrencia,
  hora?: string,
  idioma: Idioma = idiomaAtivo(),
): string {
  let texto: string
  if (regra.frequencia === 'semanal') {
    const dias = diasDaSemanaNaRegra([...regra.diasDaSemana].sort(), idioma)
    const cada =
      regra.intervaloSemanas === 1
        ? traduzirPara(idioma, 'Toda semana')
        : traduzirPara(idioma, 'A cada {{n}} semanas', { n: regra.intervaloSemanas })
    texto = `${cada}, ${dias}`
  } else if (regra.modo === 'dia_do_mes') {
    texto = traduzirPara(idioma, 'Todo mês, no dia {{dia}}', { dia: regra.dia })
  } else {
    texto = traduzirPara(idioma, 'Todo mês, {{quando}}', {
      quando: diaDaSemanaDoMes(regra.semana, regra.diaDaSemana, idioma),
    })
  }
  return hora ? traduzirPara(idioma, '{{regra}}, às {{hora}}', { regra: texto, hora }) : texto
}
