import { alturaDoSol } from '@uj/tokens'

import type { Idioma } from '@uj/dominio'

import { tradutorPara } from '@/i18n/traduzir'
import type { EscalaDoInicio, EventoDoInicio } from '@/servicos/contratoDosEventos'
import type { LiderDoMomento, ParteDoMomento } from '@/servicos/contratoV3'
import { formatarHora } from '@/utilidades/datas'
import { primeiroNome } from '@/utilidades/formatos'

import { funcaoNoIdioma } from '../eventos/funcaoNoIdioma'
import type { RespostaDoInicioComMomento } from '../inicio/consultas'
import { dataCompacta, diasAte, proximidadeDoEncontro } from '../inicio/quando'

/**
 * O que os widgets da tela de início mostram (D144), sem tela: tudo já vem em texto, no idioma da
 * pessoa, porque o widget roda fora do app e não traduz, não calcula data nem lê a API. Funções
 * puras, para testar cada caso sem aparelho.
 *
 * Nada de pedido de oração, nome de quem pediu ou texto do Mural entra aqui (CLAUDE.md, seção 5):
 * só o encontro, a hora, o lugar, a parte da pessoa e, para quem lidera, as contagens.
 */

/** O quadro "Próximo encontro": pequeno (a sua parte) e médio (com a coluna do líder ou das músicas). */
export interface QuadroDoEncontro {
  /** `fora`: sem sessão ou antes do primeiro uso; `vazio`: nada marcado. */
  tipo: 'encontro' | 'vazio' | 'fora'
  /** "Amanhã", "Hoje", "Em 5 dias", "Agora". */
  rotulo: string
  hora: string
  titulo: string
  lugar: string
  /** "Você: Vocal" (confirmada) ou "Responda: Vocal" (pendente); vazio sem parte. */
  parte: string
  /** A parte está confirmada (verde) ou espera resposta (coral). O texto já diz qual é. */
  parteConfirmada: boolean
  /** A linha da tela bloqueada: "Sábado Jovem, amanhã, 16:00". */
  linha: string
  /** Coluna da direita do quadro médio: "8 de 9 confirmaram", "4 músicas". */
  ladoTitulo: string
  ladoTexto: string
  /** A barra das confirmações, de 0 a 1; negativo esconde a barra. */
  fracao: number
  /** O texto do botãozinho: "Lembrar Davi", "Ver o encontro". */
  acao: string
  /** Para onde o toque leva (link do próprio app). */
  url: string
  /** Altura do sol, de 0 (atrás do horizonte) a 1 (no alto): sobe conforme o encontro chega. */
  sol: number
  /** Texto do estado vazio ou de fora (título e apoio). */
  vazioTitulo: string
  vazioTexto: string
}

/** O quadro "Para responder": a convocação mais próxima que espera resposta. */
export interface QuadroParaResponder {
  tipo: 'pendente' | 'vazio' | 'fora'
  rotulo: string
  titulo: string
  /** "Sex., 25 dez. · 20:00". */
  quando: string
  /** "Você: Vocal". */
  parte: string
  /** "E mais 2", quando há outras esperando. */
  mais: string
  acao: string
  url: string
  vazioTitulo: string
  vazioTexto: string
}

export interface EntradaDoQuadro {
  data: Date
  props: QuadroDoEncontro
}

/** Monta o link do app para um caminho (`unijovem://evento/…`): vem de fora, para testar sem o expo-linking. */
export type FazerLink = (caminho: string) => string

interface Contexto {
  idioma: Idioma
  /** Fuso da comunidade: os encontros da lista do Início não trazem o próprio. */
  fuso: string
  link: FazerLink
  nomeDoApp: string
}

/** Um encontro candidato ao quadro, com a parte e (só o do cartão) as contagens do líder. */
interface Candidato {
  id: string
  titulo: string
  inicio: string
  fimMs: number
  fuso: string
  lugar: string
  musicas: number
  rascunho: boolean
  partes: Pick<ParteDoMomento, 'funcao' | 'etapaTitulo' | 'estado'>[]
  lider: LiderDoMomento | null
}

const MINUTO = 60_000
const HORA = 60 * MINUTO
/** O iOS desenha cada entrada; uma semana de horas basta e cabe folgada no limite do sistema. */
const HORIZONTE_DA_LINHA = 7 * 24 * HORA
/** Arredonda o sol para a linha do tempo não ganhar uma entrada a cada minuto. */
const PASSO_DO_SOL = 0.05

function maiuscula(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1)
}

function partesDoEvento(escalas: readonly EscalaDoInicio[], eventoId: string): Candidato['partes'] {
  return escalas
    .filter((e) => e.eventoId === eventoId)
    .map((e) => ({ funcao: e.funcao, etapaTitulo: e.etapaTitulo, estado: e.estado }))
}

/** O encontro do cartão e os da lista do Início, por horário, sem repetir. */
function candidatos(dados: RespostaDoInicioComMomento, fuso: string): Candidato[] {
  const lista: Candidato[] = []
  const m = dados.momento
  if (m?.evento) {
    const e = m.evento
    lista.push({
      id: e.id,
      titulo: e.titulo,
      inicio: e.inicio,
      fimMs: new Date(e.fim).getTime(),
      fuso: e.fuso,
      lugar: e.local?.nome ?? '',
      musicas: e.musicas ?? 0,
      rascunho: e.status === 'rascunho',
      partes: m.suaParte,
      lider: m.lider,
    })
  }
  for (const e of dados.proximosEventos as readonly EventoDoInicio[]) {
    if (lista.some((c) => c.id === e.id)) continue
    if (e.status === 'cancelado') continue
    const inicioMs = new Date(e.inicio).getTime()
    lista.push({
      id: e.id,
      titulo: e.titulo,
      inicio: e.inicio,
      fimMs: inicioMs + e.duracaoMin * MINUTO,
      fuso,
      lugar: e.localNome ?? '',
      musicas: 0,
      rascunho: e.status === 'rascunho',
      partes: partesDoEvento(dados.minhasEscalas, e.id),
      lider: null,
    })
  }
  return lista.sort((a, b) => new Date(a.inicio).getTime() - new Date(b.inicio).getTime())
}

/** "Você: Vocal" para a parte aceita; "Responda: Vocal" para a que espera. A recusada não aparece. */
function textoDaParte(
  partes: Candidato['partes'],
  idioma: Idioma,
): { texto: string; confirmada: boolean } {
  const t = tradutorPara(idioma)
  const pendente = partes.find((p) => p.estado === 'pendente')
  const confirmada = partes.find((p) => p.estado === 'confirmada')
  const nome = (p: Candidato['partes'][number]) => maiuscula(funcaoNoIdioma(p.funcao, idioma))
  if (pendente)
    return { texto: t('Responda: {{parte}}', { parte: nome(pendente) }), confirmada: false }
  if (confirmada)
    return { texto: t('Você: {{parte}}', { parte: nome(confirmada) }), confirmada: true }
  return { texto: '', confirmada: false }
}

function quadroVazio(ctx: Contexto, tipo: 'vazio' | 'fora'): QuadroDoEncontro {
  const t = tradutorPara(ctx.idioma)
  return {
    tipo,
    rotulo: '',
    hora: '',
    titulo: '',
    lugar: '',
    parte: '',
    parteConfirmada: false,
    linha:
      tipo === 'fora'
        ? t('Abra o {{app}} para ver o próximo encontro', { app: ctx.nomeDoApp })
        : t('Nada marcado'),
    ladoTitulo: '',
    ladoTexto: '',
    fracao: -1,
    acao: '',
    url: ctx.link('/'),
    sol: alturaDoSol(null),
    vazioTitulo: tipo === 'fora' ? ctx.nomeDoApp : t('Nada marcado'),
    vazioTexto:
      tipo === 'fora'
        ? t('Abra o app para ver o próximo encontro.')
        : t('Quando marcarem um encontro, ele aparece aqui.'),
  }
}

/** O quadro "Próximo encontro" como fica no instante `agora`. */
export function quadroDoEncontro(
  dados: RespostaDoInicioComMomento | null,
  agora: Date,
  ctx: Contexto,
): QuadroDoEncontro {
  if (!dados) return quadroVazio(ctx, 'fora')
  const t = tradutorPara(ctx.idioma)
  const agoraMs = agora.getTime()
  const c = candidatos(dados, ctx.fuso).find((x) => x.fimMs > agoraMs)
  if (!c) return quadroVazio(ctx, 'vazio')

  const inicioMs = new Date(c.inicio).getTime()
  const acontecendo = inicioMs <= agoraMs
  const rotulo = acontecendo
    ? t('Agora')
    : proximidadeDoEncontro(diasAte(c.inicio, c.fuso, agora), ctx.idioma)
  const hora = formatarHora(c.inicio, c.fuso)
  const parte = textoDaParte(c.partes, ctx.idioma)
  const urlDoEncontro = ctx.link(`/evento/${c.id}`)

  // A coluna da direita: quem lidera vê as confirmações; quem serve, as músicas ou o lugar.
  let ladoTitulo: string
  let ladoTexto = ''
  let fracao = -1
  let acao = t('Ver o encontro')
  const l = c.lider
  if (c.rascunho) {
    ladoTitulo = t('Ainda não publicado')
    ladoTexto = t('Só a liderança vê')
  } else if (l && l.convocados > 0) {
    ladoTitulo = t('{{confirmados}} de {{convocados}} confirmaram', {
      confirmados: l.confirmados,
      convocados: l.convocados,
    })
    fracao = l.confirmados / l.convocados
    const faltam = l.faltamResponder
    if (l.faltamResponderTotal === 1 && faltam.length === 1) {
      acao = t('Lembrar {{nome}}', { nome: primeiroNome(faltam[0]?.nome) })
    } else if (l.faltamResponderTotal > 1) {
      acao = t('Lembrar {{n}} pessoa', {
        n: l.faltamResponderTotal,
        plural: 'Lembrar {{n}} pessoas',
      })
    }
  } else if (l) {
    ladoTitulo = t('Ninguém chamado ainda')
    ladoTexto = c.lugar
  } else if (c.musicas > 0) {
    ladoTitulo = t('{{n}} música', { n: c.musicas, plural: '{{n}} músicas' })
    ladoTexto = c.lugar
  } else {
    ladoTitulo = c.lugar
  }

  return {
    tipo: 'encontro',
    rotulo,
    hora,
    titulo: c.titulo,
    lugar: c.lugar,
    parte: parte.texto,
    parteConfirmada: parte.confirmada,
    linha: acontecendo
      ? t('{{titulo}}, agora', { titulo: c.titulo })
      : `${c.titulo}, ${rotulo.toLocaleLowerCase(ctx.idioma === 'en' ? 'en' : 'pt-BR')}, ${hora}`,
    ladoTitulo,
    ladoTexto,
    fracao,
    acao,
    url: urlDoEncontro,
    sol: Math.round(alturaDoSol((inicioMs - agoraMs) / MINUTO) / PASSO_DO_SOL) * PASSO_DO_SOL,
    vazioTitulo: '',
    vazioTexto: '',
  }
}

/**
 * A linha do tempo do iOS: o quadro em cada hora da próxima semana, guardando só as horas em que
 * ele muda (o dia vira, o sol sobe, o encontro começa ou termina). Assim o "Amanhã" vira "Hoje" e o
 * próximo encontro aparece sozinho, sem o app aberto. O Android não tem linha do tempo: recebe só
 * o quadro de agora, refeito a cada abertura do app.
 */
export function linhaDoTempo(
  dados: RespostaDoInicioComMomento | null,
  agora: Date,
  ctx: Contexto,
): EntradaDoQuadro[] {
  const entradas: EntradaDoQuadro[] = []
  let anterior = ''
  const instantes = new Set<number>([agora.getTime()])
  // Os inícios e os fins exatos entram, além das horas cheias.
  if (dados) {
    for (const c of candidatos(dados, ctx.fuso)) {
      instantes.add(new Date(c.inicio).getTime())
      instantes.add(c.fimMs)
    }
  }
  const horaCheia = Math.ceil(agora.getTime() / HORA) * HORA
  for (let h = horaCheia; h <= agora.getTime() + HORIZONTE_DA_LINHA; h += HORA) instantes.add(h)
  const ordenados = [...instantes]
    .filter((ms) => ms >= agora.getTime() && ms <= agora.getTime() + HORIZONTE_DA_LINHA)
    .sort((a, b) => a - b)
  for (const ms of ordenados) {
    const data = new Date(ms)
    const props = quadroDoEncontro(dados, data, ctx)
    const assinatura = JSON.stringify(props)
    if (assinatura === anterior) continue
    anterior = assinatura
    entradas.push({ data, props })
  }
  return entradas
}

/** O quadro "Para responder": a convocação pendente mais próxima, e quantas mais esperam. */
export function quadroParaResponder(
  dados: RespostaDoInicioComMomento | null,
  agora: Date,
  ctx: Contexto,
): QuadroParaResponder {
  const t = tradutorPara(ctx.idioma)
  const base = {
    rotulo: t('Para responder'),
    titulo: '',
    quando: '',
    parte: '',
    mais: '',
    acao: '',
    url: ctx.link('/'),
  }
  if (!dados) {
    return {
      ...base,
      tipo: 'fora',
      vazioTitulo: ctx.nomeDoApp,
      vazioTexto: t('Abra o app para ver o que espera você.'),
    }
  }
  const pendentes = dados.minhasEscalas
    .filter((e) => e.estado === 'pendente' && new Date(e.eventoInicio).getTime() > agora.getTime())
    .sort((a, b) => new Date(a.eventoInicio).getTime() - new Date(b.eventoInicio).getTime())
  const primeira = pendentes[0]
  if (!primeira) {
    return {
      ...base,
      tipo: 'vazio',
      vazioTitulo: t('Nada esperando você'),
      vazioTexto: t('Quando chamarem você para servir, aparece aqui.'),
    }
  }
  const outras = pendentes.length - 1
  return {
    ...base,
    tipo: 'pendente',
    titulo: primeira.eventoTitulo,
    quando: `${dataCompacta(primeira.eventoInicio, ctx.fuso, ctx.idioma)} · ${formatarHora(primeira.eventoInicio, ctx.fuso)}`,
    parte: t('Você: {{parte}}', {
      parte: maiuscula(funcaoNoIdioma(primeira.funcao, ctx.idioma)),
    }),
    mais: outras > 0 ? t('E mais {{n}}', { n: outras }) : '',
    acao: t('Responder'),
    url: ctx.link(`/evento/${primeira.eventoId}`),
    vazioTitulo: '',
    vazioTexto: '',
  }
}
