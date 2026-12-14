import { useIdioma } from '@/i18n'
import { Tela } from '@/ui/Tela'

import { ComecePorAqui } from './ComecePorAqui'

/**
 * Rota `/comece-por-aqui`: os mesmos caminhos do Início sem comunidade, para quem já participa de
 * uma e quer entrar em outra ("Entrar em outra", em "Suas comunidades") e para o toque na
 * notificação de decisão de um pedido.
 */
export function TelaComecePorAqui() {
  const { t } = useIdioma()
  return (
    <Tela pilha titulo={t('Entrar em outra')} rolar>
      <ComecePorAqui />
    </Tela>
  )
}
