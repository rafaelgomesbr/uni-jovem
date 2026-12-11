import { ehEtapaDeLouvor, type resumoDoRepertorio } from '@uj/dominio'
import { router } from 'expo-router'
import type { ReactElement } from 'react'

import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { LinhaDeLista } from '@/ui/LinhaDeLista'

import { usePode } from '../comunidade/permissoes'
import { useMeuRepertorio, useRepertorio } from './consultas'

/**
 * "4 músicas, cerca de 18 min de 20 previstos (1 sem duração cadastrada)", no idioma: os números
 * vêm de `resumoDoRepertorio` (de `@uj/dominio`) e a frase se monta aqui. Vazio sem músicas.
 */
export function textoDoResumoDoRepertorio(
  resumo: ReturnType<typeof resumoDoRepertorio>,
  minutosPrevistos: number | null,
  t: Traduzir = traduzirAgora,
): string {
  if (resumo.musicas === 0) return ''
  const musicas = t('{{n}} música', { n: resumo.musicas, plural: '{{n}} músicas' })
  if (resumo.segundos <= 0) return musicas
  // O mesmo arredondamento de `resumoDoRepertorio` (minutos inteiros, ao menos 1).
  const minutos = Math.max(1, Math.round(resumo.segundos / 60))
  const tempo =
    minutosPrevistos !== null
      ? t('{{musicas}}, cerca de {{minutos}} min de {{previstos}} previstos', {
          musicas,
          minutos,
          previstos: minutosPrevistos,
        })
      : t('{{musicas}}, cerca de {{minutos}} min', { musicas, minutos })
  return resumo.semDuracao > 0
    ? t('{{resumo}} ({{n}} sem duração cadastrada)', { resumo: tempo, n: resumo.semDuracao })
    : tempo
}

/**
 * A linha "Repertório" do Resumo do encontro (D61, D119): quantas músicas há, e o caminho para a tela
 * delas. Quem organiza a vê sempre que o encontro tem a etapa do Louvor (é por ela que se monta);
 * os demais, só quando há músicas. Um hook, e não um componente, porque a `Lista` põe o separador entre
 * as linhas que recebe: uma linha que some por dentro deixaria um risco solto.
 */
export function useLinhaDoRepertorio(
  evento: DetalheDoEvento,
  comunidadeId: string,
): ReactElement | null {
  const { t } = useIdioma()
  const pode = usePode()
  const edita = pode('etapa', 'gerenciar')
  const itens = useRepertorio(comunidadeId, evento.id)
  const meu = useMeuRepertorio(comunidadeId)
  const temLouvor = evento.etapas.some((e) => ehEtapaDeLouvor(e.titulo))
  const euToco = (meu.data ?? []).some((e) => e.evento.id === evento.id)
  const total = itens.data?.length ?? 0
  const aparece = total > 0 || euToco || (edita && temLouvor)
  // Enquanto carrega nada aparece; se falhou, a linha fica: a tela do repertório diz o que houve e
  // deixa tentar de novo.
  if (itens.isPending || !aparece) return null
  return (
    <LinhaDeLista
      key="repertorio"
      icone="musica"
      titulo={t('Repertório')}
      descricao={
        total > 0
          ? t('{{n}} música', { n: total, plural: '{{n}} músicas' })
          : edita
            ? t('Nenhuma música ainda. Toque para montar.')
            : t('A organização ainda não montou o repertório.')
      }
      aoPressionar={() =>
        router.push({ pathname: '/evento/[eventoId]/repertorio', params: { eventoId: evento.id } })
      }
    />
  )
}
