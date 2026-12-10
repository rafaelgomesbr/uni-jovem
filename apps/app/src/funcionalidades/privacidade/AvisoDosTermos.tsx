import { ESPACO } from '@uj/tokens'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'
import { useIdioma } from '@/i18n'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { Texto } from '@/ui/Texto'

import { abrirDocumento } from './TelaPrivacidade'

/**
 * Versão vigente dos Termos de Uso e da Política de Privacidade: 0.4, de 10/12/2026 (acesso por
 * pedido, ADR 0013, e assinatura por igreja, ADR 0011; TC-02.v3). O texto do aviso não fala de
 * cobrança (regra das lojas, ADR 0011). Entra na chave do "Entendi": versão nova, aviso novo.
 */
export const VERSAO_DOS_TERMOS = '0.4'

const chave = (contaId: string) => `uj.aviso-dos-termos.${VERSAO_DOS_TERMOS}.${contaId}`

/**
 * Aviso único de mudança dos Termos e da Política (Termos, seção 16) para
 * quem já tinha conta: aparece no Início até a pessoa tocar em "Entendi"
 * (guardado neste aparelho, por conta). Conta que já aceitou a versão nova
 * (`termosEmDia`, da API) não vê.
 */
export function AvisoDosTermos() {
  const { conta } = useSessao()
  const { t } = useIdioma()
  const contaId = conta?.id ?? null
  const jaAceitou = conta?.termosEmDia === true
  // `null`: ainda lendo do aparelho (nada aparece, para não piscar).
  const [visto, setVisto] = useState<{ contaId: string; visto: boolean } | null>(null)

  useEffect(() => {
    if (!contaId || jaAceitou) return
    let vivo = true
    void lerPreferenciaLocal<boolean>(chave(contaId)).then((v) => {
      if (vivo) setVisto({ contaId, visto: v === true })
    })
    return () => {
      vivo = false
    }
  }, [contaId, jaAceitou])

  if (!contaId || jaAceitou || !visto || visto.contaId !== contaId || visto.visto) return null

  function entendi() {
    if (!contaId) return
    setVisto({ contaId, visto: true })
    void gravarPreferenciaLocal(chave(contaId), true)
  }

  return (
    <Aviso tipo="info" titulo={t('Os Termos de Uso e a Política de Privacidade mudaram')}>
      <View style={{ gap: ESPACO.e8 }}>
        <Texto variante="corpo">
          {t(
            'Agora a comunidade de cada igreja é criada a pedido dela, e os documentos ganharam regras novas para as igrejas. Para você, nada muda no uso do app. Leia o que mudou.',
          )}
        </Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: ESPACO.e16 }}>
          <Botao
            titulo={t('Ler os Termos de Uso')}
            variante="terciario"
            alinhado
            aoPressionar={() => void abrirDocumento('/termos')}
          />
          <Botao
            titulo={t('Ler a Política de Privacidade')}
            variante="terciario"
            alinhado
            aoPressionar={() => void abrirDocumento('/privacidade')}
          />
        </View>
        <Botao titulo={t('Entendi')} variante="secundario" aoPressionar={entendi} />
      </View>
    </Aviso>
  )
}
