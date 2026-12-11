import { ALTURA, ESPACO } from '@uj/tokens'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { Icone, type NomeDoIcone } from '@/ui/Icone'
import { LADO_DO_ICONE, RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

/**
 * Cabeçalho de um acordeão dentro de cartão lista ("Organização", "Mais opções"): o mesmo
 * ícone lilás solto das linhas (D119), o título e, à direita, um chip de número em texto que
 * continua visível com o bloco fechado. Fica com a altura de uma linha.
 */
export function CabecalhoDeAcordeao({
  icone,
  titulo,
  apoio,
  extra,
}: {
  icone: NomeDoIcone
  titulo: string
  /** Segunda linha, em `apoio`: o que há lá dentro ("3 tarefas, 1 atrasada"). */
  apoio?: string
  extra?: ReactNode
}) {
  const { cores } = useTema()
  // "Banda e equipe: 9 pessoas": o nome em 17/600 e a contagem em apoio (15/400, suave) na mesma
  // linha, para o número não pesar tanto quanto o nome (D83). O texto inteiro segue o mesmo.
  const separador = titulo.indexOf(': ')
  const nome = separador > 0 ? titulo.slice(0, separador + 1) : titulo
  const detalhe = separador > 0 ? titulo.slice(separador + 2) : ''
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: RECUO_DA_LISTA.ladrilho - RECUO_DA_LISTA.texto - LADO_DO_ICONE,
        minHeight: ALTURA.linha,
      }}
    >
      <Icone nome={icone} cor={cores.info} tamanho={LADO_DO_ICONE} />
      <View style={{ flex: 1, paddingVertical: ESPACO.e12 }}>
        <Texto variante="tituloItem">
          {nome}
          {detalhe ? <Texto variante="apoio">{` ${detalhe}`}</Texto> : null}
        </Texto>
        {apoio ? (
          <Texto variante="apoio" cor="textoSuave">
            {apoio}
          </Texto>
        ) : null}
      </View>
      {extra}
    </View>
  )
}
