import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { paraTraduzir, useIdioma } from '@/i18n'
import { Botao } from '@/ui/Botao'
import { Folha } from '@/ui/Folha'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { compartilharTexto } from '@/utilidades/compartilhar'

/** A mensagem pronta que a pessoa manda para quem organiza o grupo. */
export const MENSAGEM_DE_PEDIDO_DE_CONVITE = paraTraduzir('Pode me mandar o link de convite?')

/**
 * Folha explicativa de quem ainda não tem código (UX v3, fluxo a): como o convite chega, uma
 * mensagem pronta para mandar à liderança pelo WhatsApp e a saída para quem já tem o link.
 */
export function TelaComoConseguirConvite() {
  const { t } = useIdioma()
  const mensagem = t(MENSAGEM_DE_PEDIDO_DE_CONVITE)
  async function pedir() {
    const resultado = await compartilharTexto(mensagem)
    if (resultado === 'copiado') mostrarToast({ texto: t('Mensagem copiada. Cole na conversa.') })
    if (resultado === 'falhou') {
      mostrarToast({
        texto: t('Não deu para abrir o compartilhar. Escreva a mensagem à mão.'),
        tipo: 'erro',
      })
    }
  }
  return (
    <Folha titulo={t('Como conseguir um convite')}>
      <Texto variante="corpo">
        {t(
          'O {{app}} não tem cadastro aberto: quem entra é convidado pela liderança da sua comunidade.',
          { app: NOME_DO_APP },
        )}
      </Texto>
      <Texto variante="corpo">
        {t(
          'Peça o convite a quem organiza os encontros. Ele chega como um link (por WhatsApp ou e-mail) e vale por 7 dias, para uma pessoa.',
        )}
      </Texto>
      <View
        accessible
        accessibilityLabel={t('Mensagem pronta: {{mensagem}}', { mensagem })}
        style={{ gap: ESPACO.e4 }}
      >
        <Texto variante="sobrancelha">{t('Mensagem pronta')}</Texto>
        <Texto variante="tituloItem">{mensagem}</Texto>
      </View>
      <Botao
        titulo={t('Pedir por mensagem')}
        icone="compartilhar"
        tamanho="grande"
        larguraTotal
        aoPressionar={() => void pedir()}
      />
      <Botao
        titulo={t('Já tenho o link ou o código')}
        variante="terciario"
        aoPressionar={() => router.replace('/tenho-um-codigo')}
      />
    </Folha>
  )
}
