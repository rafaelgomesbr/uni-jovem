import { Stack } from 'expo-router'

import { useIdioma } from '@/i18n'
import { TelaTransferencia } from '@/funcionalidades/plataforma/TelaTransferencia'

/** Cabeçalho próprio da tela: a pilha não desenha o dela. */
export default function Rota() {
  const { t } = useIdioma()
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t('Transferir propriedade') }} />
      <TelaTransferencia />
    </>
  )
}
