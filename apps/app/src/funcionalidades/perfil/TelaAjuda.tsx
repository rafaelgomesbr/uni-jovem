import { router } from 'expo-router'

import { NOME_DO_APP } from '@/constantes'
import { useIdioma } from '@/i18n'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'

import { MissoesDeConfiguracao } from '../onboarding/MissoesDeConfiguracao'
import { abrirDocumento } from '../privacidade/TelaPrivacidade'
import { versaoDoApp } from './TelaPerfil'

/**
 * "Ajuda" (quadro 04 e D70): o mapa da missão, a tradução da Bíblia, o
 * suporte e os documentos (abrem no navegador, com `arrow.up.right`), os
 * primeiros passos e a versão do app.
 */
export function TelaAjuda() {
  const { t } = useIdioma()
  return (
    <Tela pilha titulo={t('Ajuda')}>
      <CartaoDeVidro lista>
        <Lista>
          <LinhaDeLista
            icone="missao"
            titulo={t('Primeiros passos')}
            descricao={t('O passeio pelo app, com exemplos que não mudam nada de verdade.')}
            aoPressionar={() => router.push({ pathname: '/missao', params: { rever: '1' } })}
          />
          <LinhaDeLista
            icone="versiculo"
            titulo={t('Sobre a tradução da Bíblia')}
            descricao={t('De onde vêm os versículos e a licença de uso.')}
            aoPressionar={() => router.push('/versiculo/traducao')}
          />
          <LinhaDeLista
            icone="ajuda"
            titulo={t('Falar com a gente')}
            descricao={t('Dúvidas e problemas')}
            externo
            aoPressionar={() => void abrirDocumento('/suporte')}
          />
          <LinhaDeLista
            icone="documento"
            titulo={t('Termos de Uso')}
            externo
            aoPressionar={() => void abrirDocumento('/termos')}
          />
          <LinhaDeLista
            icone="seguranca"
            titulo={t('Política de Privacidade')}
            externo
            aoPressionar={() => void abrirDocumento('/privacidade')}
          />
          <LinhaDeLista
            icone="info"
            titulo={t('Versão do app')}
            valor={versaoDoApp()}
            rotuloAcessivel={t('Versão do {{app}}: {{versao}}', {
              app: NOME_DO_APP,
              versao: versaoDoApp(),
            })}
          />
        </Lista>
      </CartaoDeVidro>
      <Secao titulo={t('Deixe tudo pronto')}>
        <CartaoDeVidro>
          <MissoesDeConfiguracao />
        </CartaoDeVidro>
      </Secao>
    </Tela>
  )
}
