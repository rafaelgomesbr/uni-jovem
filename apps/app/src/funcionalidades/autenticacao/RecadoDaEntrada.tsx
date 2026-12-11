import { ALTURA_DO_ACESSO, ESPACO, RAIO, TIPO } from '@uj/tokens'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import { Icone } from '@/ui/Icone'
import { LinkDeAcesso } from '@/ui/LinkDeAcesso'
import { useTema } from '@/ui/tema'
import { Texto } from '@/ui/Texto'
import { useAnunciar } from '@/ui/useAnunciar'

import type { ConvitePendente } from './convitePendente'

/**
 * O que a entrada tem a dizer, dentro do vidro e acima dos botões: a falha do provedor (com ícone, a
 * cor nunca é o único sinal), a dica depois de cancelar duas vezes e o convite guardado. Sem nada a
 * dizer, não ocupa espaço.
 */
export function RecadoDaEntrada({
  erro,
  dica,
  aoTentarDeNovo,
  convite,
  aoRemoverConvite,
}: {
  erro: string | null
  dica: string | null
  aoTentarDeNovo?: (() => void) | undefined
  convite: ConvitePendente | null
  aoRemoverConvite: () => void
}) {
  const { cores } = useTema()
  const { t } = useIdioma()
  useAnunciar(erro)
  if (!erro && !dica && !convite) return null
  return (
    <View style={{ gap: ESPACO.e12, marginBottom: ESPACO.e16 }}>
      {convite ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: ESPACO.e12,
            minHeight: ALTURA_DO_ACESSO,
            paddingLeft: ESPACO.e16,
            paddingVertical: ESPACO.e8,
            borderRadius: RAIO.cartao,
            backgroundColor: cores.tonal,
          }}
        >
          <Icone nome="convidar" cor={cores.texto} tamanho={20} />
          <View style={{ flex: 1 }}>
            <Texto variante="tituloItem">{t('Você foi convidado')}</Texto>
            <Texto variante="legenda" cor="textoSuave">
              {t('Entre ou crie sua conta para participar.')}
            </Texto>
          </View>
          <LinkDeAcesso
            rotulo={t('Remover o convite')}
            aoPressionar={aoRemoverConvite}
            tamanho="curto"
          >
            <Texto variante="botao" cor="destaque">
              {t('Remover')}
            </Texto>
          </LinkDeAcesso>
        </View>
      ) : null}
      {erro ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e8 }}>
          <View style={{ height: TIPO.meta.altura, justifyContent: 'center' }}>
            <Icone nome="erroDeCampo" cor={cores.erro} tamanho={18} />
          </View>
          <View style={{ flex: 1, alignItems: 'flex-start' }}>
            <Texto variante="meta" peso="forte" accessibilityRole="alert">
              {erro}
            </Texto>
            {aoTentarDeNovo ? (
              <View style={{ marginLeft: -ESPACO.e8 }}>
                <LinkDeAcesso rotulo={t('Tentar de novo')} aoPressionar={aoTentarDeNovo}>
                  <Texto variante="botao" cor="destaque">
                    {t('Tentar de novo')}
                  </Texto>
                </LinkDeAcesso>
              </View>
            ) : null}
          </View>
        </View>
      ) : dica ? (
        <Texto variante="corpo" cor="textoSuave">
          {dica}
        </Texto>
      ) : null}
    </View>
  )
}
