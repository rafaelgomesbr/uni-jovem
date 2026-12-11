import { ESPACO, RITMO } from '@uj/tokens'
import { useEffect, useRef, type ReactNode } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { CabecalhoDeTela } from '@/ui/CabecalhoDeTela'
import { focar, type NoDeTexto } from '@/ui/foco'
import { MolduraDaFolha } from '@/ui/MolduraDaFolha'
import { useTema } from '@/ui/tema'

interface Props {
  aberta: boolean
  titulo: string
  aoFechar: () => void
  children: ReactNode
  /** O que fica FIXO embaixo, fora da rolagem: o botão que conclui a folha. */
  rodape?: ReactNode
}

/**
 * A folha do repertório com o botão FIXO embaixo (auditoria de UX, achado 42): o corpo rola e o
 * rodapé nunca sai da tela, nem com a lista longa, nem com o teclado aberto. Tem o mesmo desenho
 * da `FolhaNaTela` (alça, "Fechar" sempre à mão, foco no título); a
 * diferença é só o rodapé. Quando a `FolhaNaTela` ganhar o rodapé, esta peça some e as folhas
 * voltam a usá-la.
 */
export function FolhaComRodape({ aberta, titulo, aoFechar, children, rodape }: Props) {
  const { cores } = useTema()
  const margens = useSafeAreaInsets()
  const tituloRef = useRef<NoDeTexto>(null)

  // O foco do leitor de tela é um sistema externo: vai para o título quando a folha aparece.
  useEffect(() => {
    if (aberta) focar(tituloRef)
  }, [aberta])

  return (
    <MolduraDaFolha aberta={aberta} aoFechar={aoFechar}>
      <ScrollView
        style={{ flexShrink: 1 }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: RITMO.margemDaTela,
          paddingTop: ESPACO.e8,
          paddingBottom: ESPACO.e16,
          gap: RITMO.entreSecoes,
        }}
      >
        <CabecalhoDeTela tipo="folha" titulo={titulo} aoFechar={aoFechar} refDoTitulo={tituloRef} />
        {children}
      </ScrollView>
      {rodape ? (
        <View
          testID="rodape-da-folha"
          style={{
            paddingHorizontal: RITMO.margemDaTela,
            paddingTop: ESPACO.e12,
            paddingBottom: Math.max(ESPACO.e20, margens.bottom),
            gap: ESPACO.e8,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: cores.separador,
          }}
        >
          {rodape}
        </View>
      ) : (
        <View style={{ height: margens.bottom }} />
      )}
    </MolduraDaFolha>
  )
}
