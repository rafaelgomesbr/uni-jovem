import { Stack } from 'expo-router'

import { useIdioma } from '@/i18n'
import { TelaPlataforma } from '@/funcionalidades/plataforma/TelaPlataforma'

/** Cabeçalho próprio e transparente (linguagem Aurora): a pilha não desenha o dela. */
export default function Rota() {
  const { t } = useIdioma()
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t('Plataforma') }} />
      <TelaPlataforma />
    </>
  )
}
