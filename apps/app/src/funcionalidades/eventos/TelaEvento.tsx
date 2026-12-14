import { Redirect, useLocalSearchParams } from 'expo-router'

import { useSessao } from '@/estado/sessao'
import { parametro } from '@/utilidades/parametros'
import { Tela } from '@/ui/Tela'

import { SemComunidade } from '../navegacao/SemComunidade'
import { DetalheDoEvento } from './DetalheDoEvento'
import { EncontroPorLink } from './EncontroPorLink'

/** Rota `/evento/[eventoId]`: o detalhe em tela cheia (celular e web estreita), com a própria tela. */
export function TelaEvento() {
  const { comunidadeAtiva } = useSessao()
  const params = useLocalSearchParams<{
    eventoId: string
    aba?: string
    publicado?: string
    funcao?: string
    bloco?: string
    editar?: string
  }>()
  const eventoId = parametro(params.eventoId)
  // Links antigos das abas (D126: o encontro é uma página só): "Ver quem falta responder" e
  // "Convocar bateria" (`?funcao=Bateria&bloco=louvor`, D78) vão para a Escala; o roteiro, para a
  // tela dele.
  const funcao = parametro(params.funcao)
  const aba = parametro(params.aba)
  if (eventoId && (funcao || aba === 'convocados')) {
    const bloco = parametro(params.bloco)
    return (
      <Redirect
        href={{
          pathname: '/evento/[eventoId]/escala',
          params: { eventoId, ...(funcao ? { funcao } : {}), ...(bloco ? { bloco } : {}) },
        }}
      />
    )
  }
  if (eventoId && aba === 'roteiro') {
    return <Redirect href={{ pathname: '/evento/[eventoId]/roteiro', params: { eventoId } }} />
  }
  // "Editar" do Início e do próprio encontro (`?editar=1`): abre já a seção "Dados do encontro".
  const editarInicial = parametro(params.editar) === '1'
  // Veio de "Igual ao último encontro" depois de publicar: quantas pessoas foram avisadas.
  const avisadas = Number(parametro(params.publicado))
  const avisadasAoPublicar =
    parametro(params.publicado) !== null && Number.isInteger(avisadas) && avisadas >= 0
      ? avisadas
      : undefined
  if (!comunidadeAtiva || !eventoId) {
    return (
      <Tela pilha>
        <SemComunidade oQue="o encontro" />
      </Tela>
    )
  }
  // Aberto por link (ADR 0012): se o encontro é de outra comunidade da pessoa, troca para ela.
  return (
    <EncontroPorLink comunidadeId={comunidadeAtiva.id} eventoId={eventoId}>
      <DetalheDoEvento
        comunidadeId={comunidadeAtiva.id}
        eventoId={eventoId}
        avisadasAoPublicar={avisadasAoPublicar}
        {...(editarInicial ? { editarInicial } : {})}
      />
    </EncontroPorLink>
  )
}
