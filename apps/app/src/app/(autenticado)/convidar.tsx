import { Stack } from 'expo-router'

import { useIdioma } from '@/i18n'
import { TelaConvidar } from '@/funcionalidades/comunidade/TelaConvidar'

/** Cabeçalho próprio e transparente (linguagem Aurora): a pilha não desenha o dela. */
export default function Rota() {
  const { t } = useIdioma()
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t('Convidar pessoas') }} />
      <TelaConvidar />
    </>
  )
}
