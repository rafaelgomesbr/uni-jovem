import { router } from 'expo-router'

import { NOME_DO_APP } from '@/constantes'
import { useIdioma } from '@/i18n'
import { Cartao } from '@/ui/Cartao'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Tela } from '@/ui/Tela'

import { abrirDocumento } from '../privacidade/TelaPrivacidade'
import { versaoDoApp } from './TelaPerfil'

/**
 * "Ajuda" (quadro 04 e D70): a tradução da Bíblia, o suporte, os documentos (abrem no
 * navegador) e a versão do app. O passeio pelo app fica no Perfil (D119).
 */
export function TelaAjuda() {
  const { t } = useIdioma()
  return (
    <Tela pilha titulo={t('Ajuda')}>
      <Cartao lista>
        <Lista>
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
      </Cartao>
    </Tela>
  )
}
