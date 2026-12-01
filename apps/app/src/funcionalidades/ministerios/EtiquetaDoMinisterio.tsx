import { ESPACO, RAIO } from '@uj/tokens'
import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'

import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { MinisterioDoEncontro } from '@/servicos/contratoDosMinisterios'
import { Chip } from '@/ui/Chip'
import { useAnelDeFoco } from '@/ui/foco'
import { ALVO } from '@/ui/medidas'
import { useTema } from '@/ui/tema'
import { useToqueComMola } from '@/ui/useToqueComMola'

/** "Música" ou "Música (arquivado)": o arquivado escrito para todos, não só para o leitor de tela. */
export function textoDaEtiqueta(
  ministerio: MinisterioDoEncontro,
  t: Traduzir = traduzirAgora,
): string {
  return ministerio.arquivado
    ? t('{{nome}} (arquivado)', { nome: ministerio.nome })
    : ministerio.nome
}

/**
 * A etiqueta do ministério num encontro (ADR 0010): o nome escrito e o ícone de grupo, nunca só a
 * cor. O leitor de tela ouve "Ministério Música". Encontro Geral (sem ministério) não leva etiqueta:
 * é o comum, e mais um chip em toda linha só pesaria.
 *
 * `tocavel`: a etiqueta vira um botão de 44 pt que abre a página do ministério. Só onde ela está
 * solta (a página do encontro): dentro de uma linha que já se toca inteira, um toque dentro do outro
 * confunde o dedo e some para o leitor de tela, então lá ela continua só etiqueta.
 */
export function EtiquetaDoMinisterio({
  ministerio,
  tocavel = false,
}: {
  ministerio: MinisterioDoEncontro | null | undefined
  tocavel?: boolean
}) {
  const { t } = useIdioma()
  if (!ministerio) return null
  const chip = <Chip texto={textoDaEtiqueta(ministerio, t)} tom="neutro" icone="comunidade" />
  const fala = falaDoMinisterio(ministerio, t)!
  if (tocavel) return <EtiquetaTocavel ministerio={ministerio} fala={fala} chip={chip} />
  return (
    <View accessible accessibilityLabel={fala} testID="etiqueta-do-ministerio">
      {chip}
    </View>
  )
}

function EtiquetaTocavel({
  ministerio,
  fala,
  chip,
}: {
  ministerio: MinisterioDoEncontro
  fala: string
  chip: ReactNode
}) {
  const { t } = useIdioma()
  const { cores } = useTema()
  const anel = useAnelDeFoco(cores.foco)
  const toque = useToqueComMola({ escala: false })
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={fala}
      accessibilityHint={t('Abre a página do ministério')}
      testID="etiqueta-do-ministerio"
      onPress={() =>
        router.push({
          pathname: '/ministerios/[ministerioId]',
          params: { ministerioId: ministerio.id },
        })
      }
      onPressIn={toque.aoPressionarDentro}
      onPressOut={toque.aoPressionarFora}
      onFocus={anel.onFocus}
      onBlur={anel.onBlur}
      style={[
        {
          // O chip tem 28 de altura: o alvo cresce em volta dele, sem mudar o desenho.
          minHeight: ALVO,
          minWidth: ALVO,
          justifyContent: 'center',
          paddingHorizontal: ESPACO.e4,
          marginHorizontal: -ESPACO.e4,
          borderRadius: RAIO.controle,
          overflow: 'hidden',
        },
        anel.estilo,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: cores.pressionado },
          toque.estiloDaCamada,
        ]}
      />
      {chip}
    </Pressable>
  )
}

/** "Ministério Música" para compor o rótulo falado de uma linha inteira. */
export function falaDoMinisterio(
  ministerio: MinisterioDoEncontro | null | undefined,
  t: Traduzir = traduzirAgora,
) {
  if (!ministerio) return null
  return ministerio.arquivado
    ? t('Ministério {{nome}}, arquivado', { nome: ministerio.nome })
    : t('Ministério {{nome}}', { nome: ministerio.nome })
}
