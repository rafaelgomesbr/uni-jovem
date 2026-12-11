import { ALTURA, ESPACO, RAIO, TAMANHO_DO_AVATAR } from '@uj/tokens'
import { Pressable, View } from 'react-native'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { Avatar, type FotoDoAvatar } from './Avatar'
import { Icone } from './Icone'
import { Texto } from './Texto'
import { useTema } from './tema'

export interface PropsDaPilula {
  nome: string
  /** Sem comunidade: avatar tracejado com o ícone de pessoas. */
  vazia: boolean
  /** Mais de uma comunidade: chevron para baixo. */
  podeTrocar: boolean
  rotulo: string
  aoPressionar: (() => void) | null
  /** Logotipo da comunidade (D33): toma o lugar das iniciais no avatar de 36. */
  logo?: FotoDoAvatar | null
}

/**
 * O nome da comunidade no alto da tela (D119): avatar de 36 (iniciais ou logotipo, D33), o nome em
 * 16 de 600 e a seta quando há outra para trocar. Sem caixa em volta: é o nome de onde a pessoa
 * está, e a seta basta para dizer que se toca. Nome comprido vai a 2 linhas.
 */
export function PilulaDaComunidade({
  nome,
  vazia,
  podeTrocar,
  rotulo,
  aoPressionar,
  logo = null,
}: PropsDaPilula) {
  const { cores } = useTema()
  const { aumentarContraste } = usePreferenciasDeAcessibilidade()
  const lado = TAMANHO_DO_AVATAR.pilula

  const caixa = (pressionado: boolean) => (
    <View
      style={{
        minHeight: ALTURA.pilula,
        flexDirection: 'row',
        alignItems: 'center',
        gap: ESPACO.e10,
        paddingVertical: ESPACO.e4,
        borderRadius: RAIO.botao,
        ...(aumentarContraste
          ? { borderWidth: 2, borderColor: cores.texto, paddingHorizontal: ESPACO.e8 }
          : {}),
        backgroundColor: pressionado ? cores.pressionado : 'transparent',
        alignSelf: 'flex-start',
        maxWidth: '100%',
      }}
    >
      {vazia ? (
        <View
          style={{
            width: lado,
            height: lado,
            borderRadius: lado / 2,
            borderWidth: 1.5,
            borderStyle: 'dashed',
            borderColor: cores.textoSuave,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icone nome="pessoas" cor={cores.textoSuave} tamanho={16} />
        </View>
      ) : (
        <Avatar nome={nome} proprio lado={lado} foto={logo} decorativo />
      )}
      <Texto variante="botao" numberOfLines={2} style={{ flexShrink: 1 }}>
        {nome}
      </Texto>
      {podeTrocar ? <Icone nome="abrirLista" cor={cores.texto} tamanho={16} /> : null}
    </View>
  )

  if (!aoPressionar) {
    return (
      <View accessible accessibilityLabel={rotulo} style={{ flexShrink: 1, minWidth: 0 }}>
        {caixa(false)}
      </View>
    )
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={aoPressionar}
      style={{ flexShrink: 1, minWidth: 0 }}
    >
      {({ pressed }) => caixa(pressed)}
    </Pressable>
  )
}
