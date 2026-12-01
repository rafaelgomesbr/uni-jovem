import { router } from 'expo-router'

import { useIdioma } from '@/i18n'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Texto } from '@/ui/Texto'

import { useProgressoDaMissao } from './missao'

/** O mapa ainda está para fazer (nem concluído nem pulado)? */
export function useMissaoPendente(): boolean {
  const { progresso } = useProgressoDaMissao()
  return !!progresso && progresso.estado !== 'concluido' && progresso.estado !== 'pulado'
}

/**
 * "MAPA DA MISSÃO" compacto no Início (3.2.1): nunca abre sozinho; some
 * quando a pessoa conclui ou pula (e continua no Perfil para rever).
 */
export function CartaoDaMissao() {
  const { t } = useIdioma()
  const { progresso, salvar } = useProgressoDaMissao()
  if (!progresso || progresso.estado === 'concluido' || progresso.estado === 'pulado') return null
  const continuar = progresso.estado === 'em_andamento' || progresso.estado === 'pausado'
  return (
    <CartaoDeVidro
      sobrancelha={t('Primeiros passos')}
      acoes={
        <ParDeBotoes>
          <Botao
            titulo={continuar ? t('Continuar') : t('Começar')}
            variante="secundario"
            rotuloAcessivel={
              continuar ? t('Continuar os primeiros passos') : t('Começar os primeiros passos')
            }
            aoPressionar={() => router.push('/missao')}
          />
          <Botao
            titulo={t('Agora não')}
            variante="terciario"
            dica={t('Fica em Perfil, Ajuda, para quando quiser.')}
            aoPressionar={() => salvar({ ...progresso, estado: 'pulado' })}
          />
        </ParDeBotoes>
      }
    >
      <Texto variante="corpo">
        {continuar
          ? t('Você parou no meio do passeio. Continue de onde parou quando quiser.')
          : t('Um passeio de poucos minutos pelo app, com exemplos que não mudam nada de verdade.')}
      </Texto>
    </CartaoDeVidro>
  )
}
