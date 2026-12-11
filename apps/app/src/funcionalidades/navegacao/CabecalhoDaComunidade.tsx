import { NOME_DO_PAPEL } from '@uj/dominio'
import { ALTURA, ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useWindowDimensions, View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { PilulaDaComunidade as Pilula } from '@/ui/PilulaDaComunidade'
import { soNaWeb } from '@/ui/web'

import { NOME_DO_ESTADO_DA_COMUNIDADE } from '../comunidade/nomes'
import { logoDaComunidade } from '../perfil/imagens'
import { IndicadorDeSincronizacao } from '../offline/IndicadorDeSincronizacao'
import { SinoDeNotificacoes } from '../notificacoes/SinoDeNotificacoes'

/** O que a pílula mostra e faz, a partir da sessão. */
function usePilula() {
  const { comunidadeAtiva, comunidades } = useSessao()
  const { t } = useIdioma()
  const vazia = comunidades.length === 0
  const podeTrocar = comunidades.length > 1 || (!comunidadeAtiva && comunidades.length > 0)
  const nome = comunidadeAtiva
    ? comunidadeAtiva.nome
    : vazia
      ? t('Sem comunidade')
      : t('Escolher comunidade')
  const detalhe = comunidadeAtiva
    ? [
        t(NOME_DO_PAPEL[comunidadeAtiva.papel]),
        comunidadeAtiva.estado !== 'ativa'
          ? t(NOME_DO_ESTADO_DA_COMUNIDADE[comunidadeAtiva.estado])
          : null,
      ]
        .filter(Boolean)
        .join(', ')
    : ''
  const rotulo = comunidadeAtiva
    ? podeTrocar
      ? t('Comunidade {{nome}}, {{detalhe}}. Trocar de comunidade', {
          nome: comunidadeAtiva.nome,
          detalhe,
        })
      : t('Comunidade {{nome}}, {{detalhe}}.', { nome: comunidadeAtiva.nome, detalhe })
    : vazia
      ? t('Sem comunidade. Entrar numa comunidade')
      : t('Escolher comunidade')
  const aoPressionar = podeTrocar
    ? () => router.push('/trocar-comunidade')
    : vazia
      ? () => router.push('/comece-por-aqui')
      : null
  // Logotipo da comunidade (D33): sem ele, as iniciais em coral do mockup.
  const logo = comunidadeAtiva ? logoDaComunidade(comunidadeAtiva) : null
  return { nome, vazia, podeTrocar, rotulo, aoPressionar, logo }
}

/** Pílula da comunidade com a sessão (o desenho está em `ui/PilulaDaComunidade`). */
export function PilulaDaComunidade() {
  return <Pilula {...usePilula()} />
}

/**
 * Linha do topo das raízes de aba (M): pílula à esquerda e, à direita, o
 * status e o sino das notificações (D42), `space-between`, intervalo de 8.
 * Sem comunidade, não há status nem sino. O sino traz a palavra "Notificações" (D75). Tudo cabe numa
 * linha: nome comprido de comunidade vai a 2 linhas na pílula (D119), em vez de empurrar o sino para
 * baixo e deixar um buraco no alto. Só com fonte grande a direita desce, encostada à margem direita.
 */
export function CabecalhoDaComunidade() {
  const { comunidades } = useSessao()
  const { fontScale } = useWindowDimensions()
  return (
    <View
      {...soNaWeb({ role: 'banner' })}
      style={{
        minHeight: ALTURA.pilula,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: fontScale >= 1.35 ? 'wrap' : 'nowrap',
        gap: ESPACO.e8,
      }}
    >
      <PilulaDaComunidade />
      {comunidades.length ? (
        // `marginLeft: 'auto'` mantém o sino à direita mesmo quando quebra para a linha de baixo.
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8, marginLeft: 'auto' }}
        >
          <IndicadorDeSincronizacao />
          <SinoDeNotificacoes />
        </View>
      ) : null}
    </View>
  )
}
