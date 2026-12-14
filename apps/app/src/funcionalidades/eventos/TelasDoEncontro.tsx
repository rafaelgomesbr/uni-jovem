import { useLocalSearchParams } from 'expo-router'
import type { ReactNode } from 'react'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { ErroDaTela } from '@/ui/Falha'
import { Tela } from '@/ui/Tela'
import { parametro } from '@/utilidades/parametros'

import { NoEncontro } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useEvento } from './consultas'
import { QuemVai, type PedidoDeConvocacao } from './QuemVai'
import { quandoEOEncontro } from './regras'
import { SecaoEtapas } from './SecaoEtapas'
import { useLembrete } from './useLembrete'

/**
 * Uma parte do encontro na própria tela (D126): o encontro carregado pelo id da rota, com as regras
 * dele (o líder do ministério organiza só os do ministério, ADR 0010), o título da parte e, embaixo
 * dele, o nome e o quando do encontro.
 */
function ParteDoEncontro({
  eventoId,
  titulo,
  carregando,
  erro,
  children,
}: {
  eventoId: string | null
  titulo: string
  carregando: string
  erro: string
  children: (evento: DetalheDoEvento, comunidadeId: string) => ReactNode
}) {
  const { t, idioma } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const evento = useEvento(comunidadeAtiva?.id ?? null, eventoId)
  if (!comunidadeAtiva || !eventoId) {
    return (
      <Tela pilha titulo={titulo}>
        <SemComunidade oQue="o encontro" />
      </Tela>
    )
  }
  if (evento.isPending) {
    return (
      <Tela pilha titulo={titulo}>
        <Esqueleto rotulo={carregando}>
          <CartaoDeEsqueleto />
          <CartaoDeEsqueleto />
        </Esqueleto>
      </Tela>
    )
  }
  if (evento.error) {
    return (
      <Tela pilha titulo={titulo}>
        <ErroDaTela
          erro={evento.error}
          titulo={erro}
          aoTentarDeNovo={() => void evento.refetch()}
        />
      </Tela>
    )
  }
  const e = evento.data
  return (
    <NoEncontro evento={e}>
      <Tela
        pilha
        titulo={titulo}
        descricao={t('{{encontro}}. {{quando}}', {
          encontro: e.titulo,
          quando: quandoEOEncontro(e, undefined, idioma),
        })}
      >
        {children(e, comunidadeAtiva.id)}
      </Tela>
    </NoEncontro>
  )
}

/** Rota `/evento/[eventoId]/escala`: quem foi chamado, quem falta responder e "Chamar mais alguém". */
export function TelaEscalaDoEncontro() {
  const params = useLocalSearchParams<{ eventoId: string; funcao?: string; bloco?: string }>()
  // "Convocar bateria" do Início (D78): a folha abre já no papel e no bloco.
  const funcao = parametro(params.funcao)
  return (
    <EscalaDoEncontro
      eventoId={parametro(params.eventoId)}
      convocarInicial={funcao ? { funcao, bloco: parametro(params.bloco) } : null}
    />
  )
}

/** A Escala de um encontro pelo id (a rota acima a lê da URL; os testes a abrem direto). */
export function EscalaDoEncontro({
  eventoId,
  convocarInicial = null,
}: {
  eventoId: string | null
  convocarInicial?: PedidoDeConvocacao | null
}) {
  const { t } = useIdioma()
  return (
    <ParteDoEncontro
      eventoId={eventoId}
      titulo={t('Escala')}
      carregando={t('Carregando a escala')}
      erro={t('Não deu para carregar a escala.')}
    >
      {(e, comunidadeId) => (
        <EscalaComLembrete
          evento={e}
          comunidadeId={comunidadeId}
          convocarInicial={convocarInicial}
        />
      )}
    </ParteDoEncontro>
  )
}

function EscalaComLembrete({
  evento,
  comunidadeId,
  convocarInicial,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
  convocarInicial: PedidoDeConvocacao | null
}) {
  const lembrete = useLembrete(evento, comunidadeId)
  return (
    <QuemVai
      evento={evento}
      comunidadeId={comunidadeId}
      lembrete={lembrete}
      convocarInicial={convocarInicial}
    />
  )
}

/** Rota `/evento/[eventoId]/roteiro`: montar, ordenar e mudar as etapas; compartilhar o roteiro. */
export function TelaRoteiroDoEncontro() {
  const params = useLocalSearchParams<{ eventoId: string }>()
  return <RoteiroDoEncontroPorId eventoId={parametro(params.eventoId)} />
}

/** O Roteiro de um encontro pelo id. */
export function RoteiroDoEncontroPorId({ eventoId }: { eventoId: string | null }) {
  const { t } = useIdioma()
  return (
    <ParteDoEncontro
      eventoId={eventoId}
      titulo={t('Roteiro')}
      carregando={t('Carregando o roteiro')}
      erro={t('Não deu para carregar o roteiro.')}
    >
      {(e, comunidadeId) => <SecaoEtapas evento={e} comunidadeId={comunidadeId} />}
    </ParteDoEncontro>
  )
}
