import { NOME_DO_IDIOMA } from '@uj/dominio'
import { useState } from 'react'

import { useIdioma } from '@/i18n'
import { Icone } from '@/ui/Icone'
import { LinkDeAcesso } from '@/ui/LinkDeAcesso'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { FolhaDeIdioma } from './FolhaDeIdioma'
import { useTrocarIdioma } from './useTrocarIdioma'

/**
 * O idioma nas telas de entrada (D102): o globo e o nome do idioma atual escrito nele mesmo
 * ("English"), num link de 44 pt. Abre a mesma escolha do Perfil; sem sessão, a escolha fica neste
 * aparelho e vale até a pessoa entrar (aí vale a da conta, se ela tiver escolhido uma).
 */
export function BotaoDeIdioma() {
  const { cores } = useTema()
  const { t, idioma, escolha } = useIdioma()
  const trocar = useTrocarIdioma()
  const [aberta, setAberta] = useState(false)
  const nome = NOME_DO_IDIOMA[idioma]
  return (
    <>
      <LinkDeAcesso
        tamanho="linha"
        rotulo={t('Idioma: {{idioma}}', { idioma: nome })}
        dica={t('Abre a lista de idiomas')}
        aoPressionar={() => setAberta(true)}
      >
        <Icone nome="idioma" cor={cores.destaque} tamanho={18} />
        <Texto variante="botao" cor="destaque">
          {nome}
        </Texto>
      </LinkDeAcesso>
      <FolhaDeIdioma
        aberta={aberta}
        aoFechar={() => setAberta(false)}
        escolha={escolha}
        aoEscolher={trocar}
      />
    </>
  )
}
