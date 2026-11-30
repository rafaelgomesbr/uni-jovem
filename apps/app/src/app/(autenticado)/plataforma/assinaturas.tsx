import { Stack } from 'expo-router'

import { TITULO_DO_PAINEL_DE_ASSINATURAS } from '@/funcionalidades/plataforma/assinaturas'
import { TelaAssinaturas } from '@/funcionalidades/plataforma/TelaAssinaturas'

/** Cabeçalho próprio e transparente (linguagem Aurora): a pilha não desenha o dela. */
export default function Rota() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: TITULO_DO_PAINEL_DE_ASSINATURAS }} />
      <TelaAssinaturas />
    </>
  )
}
