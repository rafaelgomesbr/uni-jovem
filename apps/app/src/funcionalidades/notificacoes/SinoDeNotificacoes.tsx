import type { Idioma } from '@uj/dominio'
import { ALTURA, ESPACO, RAIO } from '@uj/tokens'
import { router } from 'expo-router'
import { Pressable, useWindowDimensions } from 'react-native'

import { useIdioma } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import { Icone } from '@/ui/Icone'
import { SeloDeContagem } from '@/ui/MarcasDeNovidade'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { textoDeNaoLidas, useNaoLidas } from './caixa'

export function rotuloDoSino(naoLidas: number | undefined, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  return naoLidas
    ? t('Notificações, {{naoLidas}}', { naoLidas: textoDeNaoLidas(naoLidas, idioma) })
    : t('Notificações')
}

/** Abaixo disto a palavra encostaria no nome da comunidade: ficam o sino e o número. */
const LARGURA_PARA_A_PALAVRA = 350

/**
 * Sino da linha do topo das raízes de aba (D42): alvo de 48, o selo com o número de não lidas e, a
 * partir da D75 (passada do vovô), a palavra "Notificações" ao lado do ícone: um sino sozinho não
 * diz o que abre. O rótulo falado diz o número inteiro ("Notificações, 3
 * não lidas"). Abre a caixa de notificações.
 */
export function SinoDeNotificacoes() {
  const { cores } = useTema()
  const { t, idioma } = useIdioma()
  const { data: naoLidas } = useNaoLidas()
  const { width } = useWindowDimensions()
  const comPalavra = width >= LARGURA_PARA_A_PALAVRA
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotuloDoSino(naoLidas, idioma)}
      accessibilityHint={t('Abre a caixa de notificações.')}
      onPress={() => router.push('/caixa-de-notificacoes')}
      style={({ pressed }) => ({
        minWidth: ALTURA.iconeSo,
        minHeight: ALTURA.iconeSo,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: ESPACO.e8,
        // Sem recuo: a palavra e o selo alinham com a margem direita da tela.
        borderRadius: RAIO.botao,
        backgroundColor: pressed ? cores.pressionado : 'transparent',
      })}
    >
      <Icone nome="sino" cor={cores.texto} tamanho={22} />
      {/* O nome falado já é o rótulo do botão: o texto é só para quem enxerga. */}
      {comPalavra ? (
        <Texto
          variante="botao"
          peso="medio"
          accessibilityElementsHidden
          importantForAccessibility="no"
        >
          {t('Notificações')}
        </Texto>
      ) : null}
      {/* O número fica depois da palavra: sobre o ícone ele escondia o sino (D79). */}
      <SeloDeContagem valor={naoLidas ?? 0} emLinha />
    </Pressable>
  )
}
