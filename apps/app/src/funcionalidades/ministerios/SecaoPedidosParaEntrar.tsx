import { useMutation } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import type { PedidoParaEntrarNoMinisterio } from '@/servicos/contratoDosMinisterios'
import { Avatar } from '@/ui/Avatar'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { AvisoDeFalha } from '@/ui/Falha'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { formatarData } from '@/utilidades/formatos'

import { chamadasDosMinisterios, useInvalidarMinisterios } from './consultas'

/**
 * Quem leu o QR da parede e já é da igreja (D123): a liderança do ministério aceita (a pessoa
 * entra como membro e recebe o aviso de sempre) ou recusa (o pedido sai da fila). Quem ainda não
 * é da igreja não aparece aqui: o pedido dela vai para os pedidos de entrada da igreja.
 */
export function SecaoPedidosParaEntrar({
  comunidadeId,
  ministerio,
  pedidos,
}: {
  comunidadeId: string
  ministerio: { id: string; nome: string }
  pedidos: readonly PedidoParaEntrarNoMinisterio[]
}) {
  const { t, idioma } = useIdioma()
  const invalidar = useInvalidarMinisterios(comunidadeId)
  const decidir = useMutation({
    mutationFn: async ({
      pedido,
      aceitar,
    }: {
      pedido: PedidoParaEntrarNoMinisterio
      aceitar: boolean
    }) => {
      if (aceitar)
        await chamadasDosMinisterios.aceitarPedido(comunidadeId, ministerio.id, pedido.id)
      else await chamadasDosMinisterios.recusarPedido(comunidadeId, ministerio.id, pedido.id)
    },
    onSuccess: async (_r, { pedido, aceitar }) => {
      mostrarToast({
        texto: aceitar
          ? t('{{nome}} entrou no ministério.', { nome: pedido.nome })
          : t('Pedido de {{nome}} recusado.', { nome: pedido.nome }),
      })
      await invalidar()
    },
  })
  if (pedidos.length === 0) return null
  return (
    <Secao
      titulo={t('Pedidos para entrar')}
      estilo="titulo"
      rodape={t('Leram o QR do ministério. Quem você aceitar entra como membro e recebe um aviso.')}
    >
      {decidir.error ? (
        <AvisoDeFalha erro={decidir.error} titulo={t('Não deu para responder o pedido')} />
      ) : null}
      {pedidos.map((p) => {
        const ocupado = decidir.isPending && decidir.variables?.pedido.id === p.id
        return (
          <Cartao key={p.id} intervalo={ESPACO.e12}>
            <View style={{ flexDirection: 'row', gap: ESPACO.e12, alignItems: 'center' }}>
              <Avatar nome={p.nome} avatar={p.avatar} tamanho="linha" decorativo />
              <View style={{ flex: 1, gap: ESPACO.e4 }}>
                <Texto variante="tituloItem">{p.nome}</Texto>
                <Texto variante="meta" cor="textoSuave">
                  {t('Pediu em {{data}}', { data: formatarData(p.pediuEm, idioma) })}
                </Texto>
              </View>
            </View>
            <ParDeBotoes larguraMinima={120}>
              <Botao
                titulo={t('Recusar')}
                variante="secundario"
                desabilitado={decidir.isPending}
                rotuloAcessivel={t('Recusar o pedido de {{nome}}', { nome: p.nome })}
                aoPressionar={() => decidir.mutate({ pedido: p, aceitar: false })}
              />
              <Botao
                titulo={t('Aceitar')}
                carregando={ocupado && decidir.variables?.aceitar === true}
                desabilitado={decidir.isPending}
                rotuloAcessivel={t('Aceitar {{nome}} no ministério {{ministerio}}', {
                  nome: p.nome,
                  ministerio: ministerio.nome,
                })}
                aoPressionar={() => decidir.mutate({ pedido: p, aceitar: true })}
              />
            </ParDeBotoes>
          </Cartao>
        )
      })}
    </Secao>
  )
}
