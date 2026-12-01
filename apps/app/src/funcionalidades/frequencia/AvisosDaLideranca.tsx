import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'
import { useIdioma } from '@/i18n'
import type { DataLocal } from '@/utilidades/datas'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Icone } from '@/ui/Icone'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { useFrequencia } from './consultas'
import { usePermissoesDaFrequencia } from './permissoes'
import { mesDoResumoPronto, nomeCurtoDoMes } from './resumo'
import { textoDoAvisoDeSumidos } from './textos'

/** Quantas pessoas estão sumidas para quem pode ver (0 sem permissão, sem rota ou sem rede). */
export function useQuantosSumidos(comunidadeId: string): number {
  const { verSumidos } = usePermissoesDaFrequencia()
  const frequencia = useFrequencia(comunidadeId, verSumidos)
  if (!verSumidos) return 0
  return frequencia.data?.pessoas.filter((p) => p.sumida).length ?? 0
}

/**
 * O aviso "3 pessoas faltaram aos últimos encontros" no Início da organização e do líder (F23).
 * O Início só monta com alguém sumido. Tocar abre "Quem está sumido".
 */
export function AvisoDeSumidos({ quantas }: { quantas: number }) {
  const { t } = useIdioma()
  const { cores } = useTema()
  if (quantas === 0) return null
  const texto = textoDoAvisoDeSumidos(quantas, t)
  return (
    <Cartao
      aoPressionar={() => router.push('/quem-esta-sumido')}
      rotuloAcessivel={texto}
      dica={t('Abre a lista de quem está sumido')}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
        <Icone nome="pessoas" cor={cores.destaque} tamanho={24} />
        <Texto variante="corpo" peso="medio" style={{ flex: 1 }}>
          {texto}
        </Texto>
        <Icone nome="avancar" cor={cores.textoSuave} tamanho={20} />
      </View>
    </Cartao>
  )
}

const chaveDoResumoDispensado = (comunidadeId: string) => `uj.resumo.dispensado.${comunidadeId}`

export interface ResumoPronto {
  /** AAAA-MM: o mês que fechou. */
  mes: string
  /** Guarda o mês neste aparelho: o cartão só volta no mês seguinte. */
  dispensar: () => void
}

/**
 * O resumo do mês que fechou, para a organização, nos 7 primeiros dias do mês; `null` fora disso,
 * enquanto lê a preferência, ou depois de dispensado (por "Agora não" ou por ter aberto o resumo).
 */
export function useResumoPronto(comunidadeId: string, hoje: DataLocal): ResumoPronto | null {
  const { verResumo } = usePermissoesDaFrequencia()
  const mes = verResumo ? mesDoResumoPronto(hoje) : null
  const [dispensado, setDispensado] = useState<string | null | 'lendo'>('lendo')

  useEffect(() => {
    if (!mes) return
    let vivo = true
    void lerPreferenciaLocal<string>(chaveDoResumoDispensado(comunidadeId)).then((v) => {
      if (vivo) setDispensado(v)
    })
    return () => {
      vivo = false
    }
  }, [comunidadeId, mes])

  if (!mes || dispensado === 'lendo' || dispensado === mes) return null
  return {
    mes,
    dispensar: () => {
      setDispensado(mes)
      void gravarPreferenciaLocal(chaveDoResumoDispensado(comunidadeId), mes)
    },
  }
}

/**
 * "O resumo de novembro está pronto", no Início da organização (F23). "Ver o resumo do mês" abre e
 * também dispensa o cartão daquele mês (já foi visto); "Agora não" só dispensa.
 */
export function CartaoDoResumoPronto({ resumo }: { resumo: ResumoPronto }) {
  const { t, idioma } = useIdioma()
  const { cores } = useTema()
  const { mes, dispensar } = resumo
  const nomeDoMes = nomeCurtoDoMes(mes, idioma)
  const titulo = t('O resumo de {{mes}} está pronto', { mes: nomeDoMes })
  return (
    <CartaoDeVidro>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
        <Icone nome="relatorio" cor={cores.destaque} tamanho={24} />
        <View style={{ flex: 1, minWidth: 0, gap: ESPACO.e4 }}>
          <Texto variante="tituloItem" accessibilityRole="header">
            {titulo}
          </Texto>
          <Texto variante="apoio" cor="textoSuave">
            {t('Os números do mês, prontos para mandar à comissão.')}
          </Texto>
        </View>
      </View>
      <ParDeBotoes>
        <Botao
          titulo={t('Ver o resumo do mês')}
          variante="secundario"
          tamanho="medio"
          aoPressionar={() => {
            dispensar()
            router.push({ pathname: '/resumo-do-mes', params: { mes } })
          }}
        />
        <Botao
          titulo={t('Agora não')}
          variante="terciario"
          tamanho="medio"
          rotuloAcessivel={t('Agora não. Esconde o aviso do resumo de {{mes}}', { mes: nomeDoMes })}
          aoPressionar={dispensar}
        />
      </ParDeBotoes>
    </CartaoDeVidro>
  )
}
