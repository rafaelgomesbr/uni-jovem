import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { paraTraduzir, useIdioma } from '@/i18n'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip, type TomDoChip } from '@/ui/Chip'
import { AvisoDeFalha } from '@/ui/Falha'
import { Texto } from '@/ui/Texto'
import { confirmar } from '@/utilidades/confirmar'
import { formatarData } from '@/utilidades/formatos'

import {
  useCancelarPedidoDeAcesso,
  type EstadoDoPedidoDeAcesso,
  type MeuPedidoDeAcesso as Pedido,
} from './consultas'

/** A situação em palavras simples, com texto e ícone (nunca só a cor). */
const SITUACAO: Readonly<
  Record<
    EstadoDoPedidoDeAcesso,
    { chip: string; tom: TomDoChip; icone: 'relogio' | 'confirmado' | 'cancelar'; frase: string }
  >
> = {
  novo: {
    chip: paraTraduzir('Recebido'),
    tom: 'alerta',
    icone: 'relogio',
    frase: paraTraduzir(
      'Recebemos o seu pedido. Vamos falar com você pelo e-mail da sua conta ou pelo WhatsApp, se você informou.',
    ),
  },
  em_conversa: {
    chip: paraTraduzir('Em conversa'),
    tom: 'alerta',
    icone: 'relogio',
    frase: paraTraduzir('Já estamos conversando com você sobre este pedido.'),
  },
  atendido: {
    chip: paraTraduzir('Pronto'),
    tom: 'sucesso',
    icone: 'confirmado',
    frase: paraTraduzir(
      'A comunidade da sua igreja foi criada. Abra o convite de administrador que mandamos para você.',
    ),
  },
  recusado: {
    chip: paraTraduzir('Não seguimos'),
    tom: 'erro',
    icone: 'cancelar',
    frase: paraTraduzir(
      'Desta vez não seguimos com este pedido. Se algo mudou, você pode pedir de novo.',
    ),
  },
}

/** O pedido de acesso da própria conta: igreja, situação e, enquanto espera, "Cancelar pedido". */
export function MeuPedidoDeAcesso({ pedido }: { pedido: Pedido }) {
  const { t, idioma } = useIdioma()
  const cancelar = useCancelarPedidoDeAcesso()
  // Estado desconhecido (API mais nova) não aparece em vez de quebrar a tela.
  if (!(pedido.estado in SITUACAO)) return null
  const situacao = SITUACAO[pedido.estado]
  const aberto = pedido.estado === 'novo' || pedido.estado === 'em_conversa'

  async function pedirCancelamento() {
    const ok = await confirmar({
      titulo: t('Cancelar o pedido?'),
      mensagem: t('O pedido para {{igreja}} é apagado. Dá para pedir de novo depois.', {
        igreja: pedido.igreja,
      }),
      confirmar: t('Cancelar pedido'),
      destrutivo: true,
    })
    if (ok) cancelar.mutate(pedido.id)
  }

  return (
    <CartaoDeVidro
      opaco
      sobrancelha={t('Seu pedido de acesso')}
      extra={<Chip texto={t(situacao.chip)} tom={situacao.tom} icone={situacao.icone} />}
      acoes={
        aberto ? (
          <View style={{ alignItems: 'flex-start' }}>
            <Botao
              titulo={t('Cancelar pedido')}
              variante="destrutivo"
              carregando={cancelar.isPending}
              aoPressionar={() => void pedirCancelamento()}
            />
          </View>
        ) : undefined
      }
    >
      <View style={{ gap: ESPACO.e4 }}>
        <Texto variante="tituloItem">{pedido.igreja}</Texto>
        <Texto variante="meta" cor="textoSuave">
          {[pedido.cidade, t('pedido em {{data}}', { data: formatarData(pedido.criadoEm, idioma) })]
            .filter(Boolean)
            .join(' · ')}
        </Texto>
        <Texto variante="corpo">{t(situacao.frase)}</Texto>
      </View>
      {cancelar.error ? (
        <AvisoDeFalha erro={cancelar.error} titulo={t('O pedido não foi cancelado')} />
      ) : null}
    </CartaoDeVidro>
  )
}
