import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Chip } from '@/ui/Chip'
import { Texto } from '@/ui/Texto'
import { falarQuando, formatarDuracao } from '@/utilidades/datas'

import { EtiquetaDoMinisterio } from '../ministerios/EtiquetaDoMinisterio'
import { ChipDoStatus } from './LinhaDoEvento'
import { quandoEOEncontro } from './regras'

/**
 * A linha embaixo do nome do encontro (D119): "Amanhã, às 16:00", como no cartão do Início. A data e
 * o horário inteiros estão na primeira linha do Resumo. Os chips só aparecem quando há algo fora do
 * comum a dizer: ainda é rascunho, é aberto ao público, é só do ministério, se repete.
 */
export function MetaDoEvento({
  evento,
  publicando = null,
}: {
  evento: DetalheDoEvento
  /** "Publicando...": no lugar da situação enquanto a publicação viaja. */
  publicando?: string | null
}) {
  const { t, idioma } = useIdioma()
  const publico = evento.visibilidade === 'publica'
  const temChip =
    publicando !== null ||
    evento.status !== 'publicado' ||
    publico ||
    evento.soMinisterio ||
    !!evento.serieId ||
    !!evento.ministerio
  return (
    <View style={{ gap: ESPACO.e8 }}>
      <View
        accessible
        accessibilityLabel={t('{{quando}}, duração de {{duracao}}', {
          quando: falarQuando(evento.inicio, evento.fuso, idioma),
          duracao: formatarDuracao(evento.duracaoMin),
        })}
      >
        <Texto variante="corpo" cor="textoSuave" tabular>
          {quandoEOEncontro(evento, undefined, idioma)}
        </Texto>
      </View>
      {temChip ? (
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACO.e8 }}
        >
          {publicando ? (
            <Chip texto={publicando} tom="alerta" icone="relogio" />
          ) : (
            <ChipDoStatus status={evento.status} />
          )}
          {publico ? (
            <Chip texto={t('Aberto ao público')} tom="info" />
          ) : evento.soMinisterio ? (
            <Chip texto={t('Só para o ministério')} tom="neutro" />
          ) : null}
          {evento.serieId ? <Chip texto={t('Repetição')} tom="neutro" icone="repetir" /> : null}
          {/* Solta na página do encontro: um toque abre a página do ministério. */}
          <EtiquetaDoMinisterio ministerio={evento.ministerio} tocavel />
        </View>
      ) : null}
    </View>
  )
}
