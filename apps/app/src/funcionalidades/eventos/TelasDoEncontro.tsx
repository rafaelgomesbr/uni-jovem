import { useLocalSearchParams } from 'expo-router'
import type { ReactNode } from 'react'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { ErroDaTela } from '@/ui/Falha'
import { Tela } from '@/ui/Tela'
import { parametro } from '@/utilidades/parametros'

import { NoEncontro, usePode } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useEvento } from './consultas'
import { QuemVai, type PedidoDeConvocacao } from './QuemVai'
import { quandoEOEncontro } from './regras'
import { SecaoEtapas } from './SecaoEtapas'
import { MudarORoteiro, resumoDoRoteiro } from './TelaMudarORoteiro'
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
  descricao,
  children,
}: {
  eventoId: string | null
  titulo: string
  carregando: string
  erro: string
  /** Sem ela, embaixo do título vão o nome e o quando do encontro. */
  descricao?: (evento: DetalheDoEvento) => string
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
        descricao={
          descricao
            ? descricao(e)
            : t('{{encontro}}. {{quando}}', {
                encontro: e.titulo,
                quando: quandoEOEncontro(e, undefined, idioma),
              })
        }
      >
        {children(e, comunidadeAtiva.id)}
      </Tela>
    </NoEncontro>
  )
}

/** Rota `/evento/[eventoId]/escala`: quem foi chamado, quem falta responder e "Chamar mais alguém". */
export function TelaEscalaDoEncontro() {
  const params = useLocalSearchParams<{
    eventoId: string
    funcao?: string
    bloco?: string
    pessoa?: string
  }>()
  // "Convocar bateria" do Início (D78): a folha abre já no papel e no bloco. "Chamar para servir"
  // da tela da pessoa (D135): abre com ela marcada.
  const funcao = parametro(params.funcao)
  const pessoa = parametro(params.pessoa)
  return (
    <EscalaDoEncontro
      eventoId={parametro(params.eventoId)}
      convocarInicial={funcao || pessoa ? { funcao, bloco: parametro(params.bloco), pessoa } : null}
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

/**
 * O Roteiro de um encontro pelo id. Quem monta etapas e já tem roteiro vê "Mudar o roteiro" da
 * versão C (D131); o roteiro vazio e quem só olha continuam na seção de etapas.
 */
export function RoteiroDoEncontroPorId({ eventoId }: { eventoId: string | null }) {
  const { t } = useIdioma()
  const pode = usePode()
  const { comunidadeAtiva } = useSessao()
  const evento = useEvento(comunidadeAtiva?.id ?? null, eventoId)
  const mudar = pode('etapa', 'gerenciar') && (evento.data?.etapas.length ?? 0) > 0
  return (
    <ParteDoEncontro
      eventoId={eventoId}
      titulo={mudar ? t('Mudar o roteiro') : t('Roteiro')}
      carregando={t('Carregando o roteiro')}
      erro={t('Não deu para carregar o roteiro.')}
      {...(mudar ? { descricao: (e: DetalheDoEvento) => resumoDoRoteiro(e, t) } : {})}
    >
      {(e, comunidadeId) =>
        mudar ? (
          <MudarORoteiro evento={e} comunidadeId={comunidadeId} />
        ) : (
          <SecaoEtapas evento={e} comunidadeId={comunidadeId} />
        )
      }
    </ParteDoEncontro>
  )
}
