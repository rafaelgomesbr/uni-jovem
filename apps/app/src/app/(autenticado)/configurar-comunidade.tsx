import { Stack } from 'expo-router'

import { useIdioma } from '@/i18n'
import { TelaConfigurarComunidade } from '@/funcionalidades/comunidade/TelaConfigurarComunidade'

/** Cabeçalho próprio e transparente (linguagem Aurora): a pilha não desenha o dela. */
export default function Rota() {
  const { t } = useIdioma()
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t('Configurações da comunidade') }} />
      <TelaConfigurarComunidade />
    </>
  )
}
