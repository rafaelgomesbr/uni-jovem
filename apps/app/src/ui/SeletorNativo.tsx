import { Host, Picker } from '@expo/ui'
import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { useEstiloDaCaixa } from './Campo'
import type { ItemDoSeletor } from './escolha'
import { useTema } from './tema'

export interface PropsDoSeletorNativo {
  itens: readonly ItemDoSeletor[]
  /** Sempre o valor de um dos itens. */
  marcado: string
  aoMudar: (valor: string) => void
  /** O nome do campo para o leitor de tela. */
  rotulo: string
  /** O rótulo do item marcado (o Android o junta ao nome, para o TalkBack ler a escolha). */
  rotuloMarcado: string
  desabilitado: boolean
  comErro: boolean
}

/**
 * iOS: o `Picker` do SwiftUI em estilo menu (o "select" do iPhone), dentro da caixa do Campo
 * (56 pt, raio 16, borda e erro iguais aos dos outros campos). O toque abre o menu do sistema,
 * com a marca na escolha e rolagem própria, que aguenta uma lista de cem pessoas. O texto do
 * botão segue a cor `texto` (a tinta do Host), e não a primária: é um valor, não uma ação.
 * Também é o arquivo que o Jest usa (o `@expo/ui` vira dublê em `jest.setup.ts`).
 */
export function SeletorNativo({
  itens,
  marcado,
  aoMudar,
  rotulo,
  desabilitado,
  comErro,
}: PropsDoSeletorNativo) {
  const { cores, escuro } = useTema()
  const estiloDaCaixa = useEstiloDaCaixa(
    desabilitado ? 'desabilitado' : comErro ? 'erro' : 'normal',
  )
  return (
    <View style={[estiloDaCaixa, { paddingHorizontal: ESPACO.e8 }]}>
      {/* Largura da caixa e altura do botão do sistema: o Host alinha o menu à esquerda. */}
      <Host
        matchContents={{ vertical: true }}
        colorScheme={escuro ? 'dark' : 'light'}
        seedColor={cores.texto}
        style={{ flex: 1 }}
      >
        <Picker
          appearance="menu"
          selectedValue={marcado}
          onValueChange={aoMudar}
          enabled={!desabilitado}
          accessibilityLabel={rotulo}
        >
          {itens.map((item) => (
            <Picker.Item key={item.valor} label={item.rotulo} value={item.valor} />
          ))}
        </Picker>
      </Host>
    </View>
  )
}
