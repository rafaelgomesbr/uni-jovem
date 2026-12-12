/**
 * O roteiro inteiro em texto, para mandar no WhatsApp (D105). A liderança de uma igreja já manda a
 * ordem do culto assim, digitada à mão toda semana: a hora de cada parte, quem conduz e as
 * músicas. Aqui o app monta o mesmo texto a partir do que já está no encontro. Sem tela, para
 * testar sem renderizar.
 *
 * O asterisco é o negrito do WhatsApp. Quem recusou a convocação não aparece; a função só aparece
 * quando alguém a escreveu ("Sermão: Rafael (pregador)"), nunca a padrão ("responsável").
 */
import type { Idioma } from '@uj/dominio'

import { idiomaAtivo, traduzirAgora } from '@/i18n/idiomaAtivo'
import type { Traduzir } from '@/i18n/traduzir'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import type { ItemDoRepertorio } from '@/servicos/contratoDoRepertorio'
import { dataDoInstante, formatarDataPorExtenso, formatarHora } from '@/utilidades/datas'

/** As funções que a API grava sozinha: não dizem nada a quem lê o roteiro. */
const FUNCOES_PADRAO = new Set(['responsável', 'integrante'])

type EventoDoRoteiro = Pick<
  DetalheDoEvento,
  'titulo' | 'inicio' | 'fuso' | 'local' | 'etapas' | 'atribuicoes'
>
type MusicaDoRoteiro = Pick<ItemDoRepertorio, 'etapaId' | 'titulo' | 'ordem'>

function quemConduz(evento: EventoDoRoteiro, etapa: EventoDoRoteiro['etapas'][number]): string {
  const doApp = evento.atribuicoes
    .filter((a) => a.etapaId === etapa.id && a.estado !== 'recusada')
    .map((a) => {
      const funcao = a.funcao.trim()
      return FUNCOES_PADRAO.has(funcao.toLocaleLowerCase('pt-BR'))
        ? a.nome
        : `${a.nome} (${funcao})`
    })
  // Quem conduz sem ter o app (D122) vai no fim, como foi escrito.
  const deFora = etapa.responsavelDeFora?.trim()
  return (deFora ? [...doApp, deFora] : doApp).join(', ')
}

export function textoDoRoteiro(
  evento: EventoDoRoteiro,
  musicas: readonly MusicaDoRoteiro[] = [],
  t: Traduzir = traduzirAgora,
  idioma: Idioma = idiomaAtivo(),
): string {
  const dia = formatarDataPorExtenso(dataDoInstante(evento.inicio, evento.fuso), false, idioma)
  const linhas: string[] = [`*${evento.titulo}*`, dia]
  if (evento.local) linhas.push(evento.local.nome)
  linhas.push('')

  const emOrdem = [...musicas].sort((a, b) => a.ordem - b.ordem)
  const etapas = [...evento.etapas].sort((a, b) => a.ordem - b.ordem)
  const idsDasEtapas = new Set(etapas.map((e) => e.id))
  for (const etapa of etapas) {
    const quem = quemConduz(evento, etapa)
    const hora = formatarHora(etapa.inicioPrevisto, evento.fuso)
    linhas.push(`${hora} ${etapa.titulo}${quem ? `: ${quem}` : ''}`)
    for (const m of emOrdem) if (m.etapaId === etapa.id) linhas.push(`   ♪ ${m.titulo}`)
  }

  // Música sem etapa (ou de etapa que já saiu do roteiro): vai junta, no fim.
  const soltas = emOrdem.filter((m) => m.etapaId === null || !idsDasEtapas.has(m.etapaId))
  if (soltas.length > 0) {
    linhas.push('', t('Músicas'))
    for (const m of soltas) linhas.push(`   ♪ ${m.titulo}`)
  }
  return linhas.join('\n')
}
