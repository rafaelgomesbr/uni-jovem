import { Stack } from 'expo-router'

import { useIdioma } from '@/i18n'
import { TITULO_DOS_PEDIDOS_DE_ACESSO } from '@/funcionalidades/plataforma/pedidosDeAcesso'
import { TelaPedidosDeAcesso } from '@/funcionalidades/plataforma/TelaPedidosDeAcesso'

/** Cabeçalho próprio e transparente (linguagem Aurora): a pilha não desenha o dela. */
export default function Rota() {
  const { t } = useIdioma()
  return (
    <>
      <Stack.Screen options={{ headerShown: false, title: t(TITULO_DOS_PEDIDOS_DE_ACESSO) }} />
      <TelaPedidosDeAcesso />
    </>
  )
}
