import { Stack } from 'expo-router'

import { useIdioma } from '@/i18n'
import { TelaConfigurarComunidade } from '@/funcionalidades/comunidade/TelaConfigurarComunidade'

/** Cabeçalho próprio da tela: a pilha não desenha o dela. */
export default function Rota() {
  const { t } = useIdioma()
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t('Configurações da comunidade') }} />
      <TelaConfigurarComunidade />
    </>
  )
}
