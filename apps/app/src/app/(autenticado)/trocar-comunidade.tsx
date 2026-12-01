import { Stack } from 'expo-router'

import { useIdioma } from '@/i18n'
import { TelaTrocarComunidade } from '@/funcionalidades/comunidade/TelaTrocarComunidade'

/** Cabeçalho próprio e transparente (linguagem Aurora): a pilha não desenha o dela. */
export default function Rota() {
  const { t } = useIdioma()
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t('Trocar de comunidade') }} />
      <TelaTrocarComunidade />
    </>
  )
}
