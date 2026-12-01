import { Stack } from 'expo-router'

import { useIdioma } from '@/i18n'
import { TelaComunidadeDaPlataforma } from '@/funcionalidades/plataforma/TelaComunidadeDaPlataforma'

/** Cabeçalho próprio e transparente (linguagem Aurora): a pilha não desenha o dela. */
export default function Rota() {
  const { t } = useIdioma()
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t('Comunidade') }} />
      <TelaComunidadeDaPlataforma />
    </>
  )
}
