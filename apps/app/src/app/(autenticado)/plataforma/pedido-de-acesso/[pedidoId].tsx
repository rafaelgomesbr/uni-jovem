import { Stack } from 'expo-router'

import { useIdioma } from '@/i18n'
import { TelaPedidoDeAcesso } from '@/funcionalidades/plataforma/TelaPedidoDeAcesso'

/** Cabeçalho próprio e transparente (linguagem Aurora): a pilha não desenha o dela. */
export default function Rota() {
  const { t } = useIdioma()
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t('Pedido de acesso') }} />
      <TelaPedidoDeAcesso />
    </>
  )
}
