import { router } from 'expo-router'
import { useState } from 'react'

import { useIdioma } from '@/i18n'
import { Botao } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { Folha } from '@/ui/Folha'
import { Texto } from '@/ui/Texto'

import { lerTokenDoConvite } from '../comunidade/TelaEntrarComConvite'
import { guardarConviteEmEspera } from './conviteEmEspera'

/**
 * "Tenho um link de convite" (3.1.1): folha com o campo "Cole o link" e
 * "Abrir convite". O token fica em espera (no celular, no cofre do aparelho) até a tela do
 * convite o usar.
 */
export function TelaColarConvite() {
  const { t } = useIdioma()
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  function abrir() {
    const token = lerTokenDoConvite(texto)
    if (!token) {
      setErro(t('Cole o link inteiro que você recebeu, do começo ao fim.'))
      return
    }
    setErro(null)
    guardarConviteEmEspera(token)
    router.replace('/convite')
  }

  return (
    <Folha titulo={t('Abrir um convite')}>
      <Texto variante="corpo" cor="textoSuave">
        {t('A conta é criada pelo convite que a liderança da sua comunidade manda.')}
      </Texto>
      <Campo
        rotulo={t('Cole o link')}
        value={texto}
        onChangeText={setTexto}
        erro={erro}
        exemplo="https://.../convite#t=..."
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="go"
        onSubmitEditing={abrir}
      />
      <Botao titulo={t('Abrir convite')} tamanho="grande" larguraTotal aoPressionar={abrir} />
    </Folha>
  )
}
