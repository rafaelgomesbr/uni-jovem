import { duracaoTotal } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { useIdioma, type Traduzir } from '@/i18n'
import { Botao } from '@/ui/Botao'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { Texto } from '@/ui/Texto'
import { formatarDuracao } from '@/utilidades/datas'

/** Um modelo como a prévia o mostra: do app (`chave`) ou da comunidade (`id`). */
export interface ModeloNaPrevia {
  chave: string
  nome: string
  descricao?: string | null
  etapas: readonly { titulo: string; duracaoMin: number }[]
  daComunidade: boolean
}

/** "7 etapas, 1 h": a mesma conta em toda lista de modelos. */
export function resumoDoModelo(etapas: readonly { duracaoMin: number }[], t: Traduzir): string {
  return t('{{n}} etapa, {{duracao}}', {
    n: etapas.length,
    duracao: formatarDuracao(duracaoTotal(etapas)),
    plural: '{{n}} etapas, {{duracao}}',
  })
}

/** O que o modelo traz, na ordem: "1. Boas-vindas · 5 min". */
export function EtapasDoModelo({ etapas }: { etapas: ModeloNaPrevia['etapas'] }) {
  const { t } = useIdioma()
  if (etapas.length === 0) {
    return (
      <Texto variante="corpo" cor="textoSuave">
        {t('Este modelo não tem etapas.')}
      </Texto>
    )
  }
  return (
    <View style={{ gap: ESPACO.e12 }}>
      {etapas.map((e, i) => (
        <View
          key={i}
          accessible
          style={{ flexDirection: 'row', alignItems: 'baseline', gap: ESPACO.e12 }}
        >
          <Texto variante="corpo" cor="textoSuave" tabular style={{ minWidth: ESPACO.e24 }}>
            {`${i + 1}.`}
          </Texto>
          <Texto variante="corpo" style={{ flex: 1 }}>
            {e.titulo}
          </Texto>
          <Texto variante="apoio" tabular>
            {formatarDuracao(e.duracaoMin)}
          </Texto>
        </View>
      ))}
    </View>
  )
}

/**
 * Prévia de um modelo antes de escolher (pedido do dono, 11/12/2026): as etapas na ordem, com a
 * duração de cada uma e o total. Nada muda no encontro até a pessoa tocar em "Usar este modelo".
 */
export function FolhaDoModelo({
  modelo,
  aberta,
  aoFechar,
  aoUsar,
  children,
}: {
  /** O último escolhido continua aqui enquanto a folha sai da tela. */
  modelo: ModeloNaPrevia | null
  aberta: boolean
  aoFechar: () => void
  aoUsar: (modelo: ModeloNaPrevia) => void
  /** As outras saídas, embaixo do botão principal ("Ver outros modelos", "Apagar modelo"). */
  children?: ReactNode
}) {
  const { t } = useIdioma()
  return (
    <FolhaNaTela
      aberta={aberta && modelo !== null}
      titulo={modelo?.nome ?? t('Modelo')}
      aoFechar={aoFechar}
    >
      {modelo ? (
        <>
          <View style={{ gap: ESPACO.e4 }}>
            <Texto variante="apoio">
              {modelo.daComunidade
                ? t('Da comunidade. {{resumo}}', { resumo: resumoDoModelo(modelo.etapas, t) })
                : resumoDoModelo(modelo.etapas, t)}
            </Texto>
            {modelo.descricao ? <Texto variante="corpo">{modelo.descricao}</Texto> : null}
          </View>
          <EtapasDoModelo etapas={modelo.etapas} />
          <View style={{ gap: ESPACO.e12 }}>
            <Botao
              titulo={t('Usar este modelo')}
              tamanho="grande"
              larguraTotal
              aoPressionar={() => aoUsar(modelo)}
            />
            {children}
          </View>
        </>
      ) : null}
    </FolhaNaTela>
  )
}
