import { ehEtapaDeLouvor, resumoDoRepertorio } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { AvisoDeFalha } from '@/ui/Falha'
import { Texto } from '@/ui/Texto'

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
 * O repertório do louvor no Roteiro do encontro (D61): o resumo das músicas e
 * o caminho para a tela do repertório. Quem organiza o vê sempre que o
 * encontro tem a etapa do Louvor; os demais, só quando há músicas. Quem foi
 * convocado ao louvor ganha o atalho para o Meu repertório.
 */
export function CartaoDoRepertorioNoEncontro({
  evento,
  comunidadeId,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
}) {
  const { t } = useIdioma()
  const pode = usePode()
  const edita = pode('etapa', 'gerenciar')
  const itens = useRepertorio(comunidadeId, evento.id)
  const meu = useMeuRepertorio(comunidadeId)
  const etapaDoLouvor = evento.etapas.find((e) => ehEtapaDeLouvor(e.titulo)) ?? null
  const euToco = (meu.data ?? []).some((e) => e.evento.id === evento.id)

  if (itens.error) {
    return (
      <AvisoDeFalha
        erro={itens.error}
        titulo={t('O repertório não carregou')}
        aoTentarDeNovo={() => void itens.refetch()}
      />
    )
  }
  if (!itens.data) return null

  const total = itens.data.length
  const previstos = etapaDoLouvor?.duracaoMin ?? null
  const resumo = textoDoResumoDoRepertorio(resumoDoRepertorio(itens.data, previstos), previstos, t)
  const aparece = total > 0 || euToco || (edita && etapaDoLouvor !== null)
  if (!aparece) return null

  const abrir = () =>
    router.push({ pathname: '/evento/[eventoId]/repertorio', params: { eventoId: evento.id } })

  return (
    <CartaoDeVidro
      sobrancelha={t('Repertório do louvor')}
      acoes={
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
          <Botao
            titulo={total === 0 && edita ? t('Montar repertório') : t('Ver repertório')}
            variante={total === 0 && edita ? 'primario' : 'secundario'}
            icone="musica"
            aoPressionar={abrir}
          />
          {euToco ? (
            <Botao
              titulo={t('Meu repertório')}
              variante="secundario"
              rotuloAcessivel={t('Abrir o meu repertório, no tom do dia')}
              aoPressionar={() => router.push('/meu-repertorio')}
            />
          ) : null}
        </View>
      }
    >
      <Texto variante="corpo" cor={total === 0 ? 'textoSuave' : 'texto'}>
        {resumo ||
          (edita
            ? t('Nenhuma música ainda. Escolha as músicas na biblioteca e defina o tom do dia.')
            : t('A organização ainda não montou o repertório.'))}
      </Texto>
    </CartaoDeVidro>
  )
}
