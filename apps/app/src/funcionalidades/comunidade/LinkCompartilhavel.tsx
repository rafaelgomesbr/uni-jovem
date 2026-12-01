import type { Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { useState } from 'react'
import { View } from 'react-native'

import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { CodigoQR } from '@/ui/CodigoQR'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { compartilharTexto, copiarTexto } from '@/utilidades/compartilhar'
import { nomesDosDias } from '@/utilidades/datas'
import { formatarDataEHora } from '@/utilidades/formatos'

/**
 * O começo da mensagem do WhatsApp: quem convidou, pelo nome da conta, para a pessoa saber de
 * quem é o link. Sem nome, a forma que serve a qualquer pessoa (sem errar o gênero).
 */
export function comecoDaMensagem(
  quemConvida: string | null | undefined,
  t: Traduzir = traduzirAgora,
): string {
  const nome = quemConvida?.trim()
  return nome ? t('{{nome}} convidou você', { nome }) : t('Você foi convidado ou convidada')
}

interface Props {
  /** Usado quando não há papel ("Convite para Jovens Central"). */
  titulo: string
  link: string
  expiraEm: string
  /** Texto que acompanha o link ao compartilhar (WhatsApp e outros apps). */
  mensagem: string
  /** E-mail a que o convite ficou preso, quando houver. */
  emailDestino?: string | null
  /** Papel que a pessoa recebe ao aceitar: é o título do cartão. */
  papel?: string
  /** Para onde o convite leva, logo abaixo do papel ("Ministério Música"). */
  destino?: string
  /** "Mostrar o QR", para quem está ao lado abrir com a câmera. */
  mostrarQr?: boolean
  /** Quem pode usar o link, quando não é "uma pessoa" (o convite de ministério para um grupo). */
  quemPodeUsar?: string
}

/** "sexta-feira, 21/11/2026 às 18:00" (no relógio do aparelho). */
function validade(expiraEm: string, idioma: Idioma): string {
  const dia = nomesDosDias(idioma)[new Date(expiraEm).getDay()] ?? ''
  return `${dia}, ${formatarDataEHora(expiraEm, idioma)}`
}

/**
 * Convite criado (3.6.2, resultado): o cartão de destaque com "CONVITE
 * CRIADO", o papel, o link (aparece uma vez só: a API guarda apenas o HMAC
 * do token), a validade e os botões Copiar e Compartilhar lado a lado. O QR
 * aparece sob pedido. Confirmações em toast.
 */
export function LinkCompartilhavel({
  titulo,
  link,
  expiraEm,
  mensagem,
  emailDestino,
  papel,
  destino,
  mostrarQr = false,
  quemPodeUsar,
}: Props) {
  const { t, idioma } = useIdioma()
  const [qrVisivel, setQrVisivel] = useState(false)

  async function copiar() {
    const ok = await copiarTexto(link)
    mostrarToast(
      ok
        ? { texto: t('Link copiado.') }
        : { texto: t('Não foi possível copiar. Selecione o link no cartão.'), tipo: 'erro' },
    )
  }

  async function compartilhar() {
    const r = await compartilharTexto(`${mensagem}\n${link}`)
    if (r === 'copiado') {
      mostrarToast({
        texto: t('O compartilhamento não abriu aqui; o link foi copiado. Cole no WhatsApp.'),
        tipo: 'info',
      })
    } else if (r === 'falhou') {
      mostrarToast({ texto: t('Não foi possível compartilhar agora.'), tipo: 'erro' })
    }
  }

  return (
    <Cartao
      sobrancelha={t('Convite criado')}
      titulo={papel ?? titulo}
      acoes={
        <View style={{ gap: ESPACO.e8 }}>
          <ParDeBotoes>
            <Botao
              titulo={t('Copiar')}
              rotuloAcessivel={t('Copiar link')}
              icone="copiar"
              variante="secundario"
              aoPressionar={() => void copiar()}
            />
            <Botao
              titulo={t('Compartilhar')}
              icone="compartilhar"
              dica={t('Abre o compartilhamento do aparelho, com WhatsApp e outros apps.')}
              aoPressionar={() => void compartilhar()}
            />
          </ParDeBotoes>
          {mostrarQr ? (
            <Botao
              titulo={qrVisivel ? t('Esconder o QR') : t('Mostrar o QR')}
              variante="secundario"
              icone="qr"
              expandido={qrVisivel}
              aoPressionar={() => setQrVisivel((v) => !v)}
            />
          ) : null}
        </View>
      }
    >
      <View style={{ gap: ESPACO.e8 }}>
        {destino ? (
          <Texto variante="corpo" peso="medio">
            {destino}
          </Texto>
        ) : null}
        <Texto
          variante="legenda"
          selectable
          numberOfLines={1}
          ellipsizeMode="middle"
          accessibilityLabel={t('Link do convite: {{link}}', { link })}
        >
          {link}
        </Texto>
        <Texto variante="corpo">
          {t('Vale até {{quando}}', { quando: validade(expiraEm, idioma) })}
        </Texto>
        <Texto variante="legenda" cor="textoSuave">
          {emailDestino
            ? t('Só quem entrar com {{emailDestino}} consegue usar este convite.', { emailDestino })
            : (quemPodeUsar ??
              t(
                'Qualquer pessoa com o link entra uma vez. Mande só para quem você quer convidar.',
              ))}
        </Texto>
        {qrVisivel ? (
          <View style={{ alignItems: 'center', gap: ESPACO.e8, marginTop: ESPACO.e8 }}>
            <CodigoQR valor={link} rotulo={t('QR com o link do convite')} />
            <Texto variante="legenda" cor="textoSuave" centralizado>
              {t('Quem estiver ao seu lado pode apontar a câmera para o QR.')}
            </Texto>
          </View>
        ) : null}
      </View>
    </Cartao>
  )
}
