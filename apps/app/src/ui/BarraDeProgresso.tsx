import { ALTURA, BORDA, RAIO, type Paleta } from '@uj/tokens'
import { useId } from 'react'
import { StyleSheet, View } from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { useTema } from './tema'

interface PropsDaBarra {
  /** De 0 a 1. Valores fora do intervalo são cortados. */
  fracao: number
  /** Texto lido pelo leitor de tela (ex.: "3 de 7 etapas concluídas"). */
  rotulo: string
  /** Uma cor lisa no lugar do degradê do sol (o preenchimento padrão, D119). */
  cor?: keyof Paleta
  /** Padrão: 6 (3.3.4 e 3.5.1). */
  altura?: number
  /**
   * `tonal`: trilho em `tonal`, sem borda (3.3.4 e quadro 09), quando o
   * número também está escrito ao lado. `contorno`: trilho elevado com borda
   * de 1 em `campoBorda`, quando a barra precisa se destacar sozinha.
   */
  trilho?: 'tonal' | 'contorno'
}

/**
 * Barra de progresso estática (sem animação: respeita Reduzir movimento por
 * construção). O número vai sempre em texto ao lado ou no rótulo. Com
 * "Aumentar contraste", o trilho ganha borda na cor do texto.
 */
export function BarraDeProgresso({
  fracao,
  rotulo,
  cor,
  altura = ALTURA.progresso,
  trilho = 'contorno',
}: PropsDaBarra) {
  const { cores } = useTema()
  const id = useId().replace(/:/g, '')
  const { aumentarContraste } = usePreferenciasDeAcessibilidade()
  const valor = Math.min(1, Math.max(0, Number.isFinite(fracao) ? fracao : 0))
  const tonal = trilho === 'tonal'
  const comBorda = aumentarContraste || !tonal
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={rotulo}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(valor * 100)}
      aria-valuetext={rotulo}
      style={{
        height: altura,
        borderRadius: RAIO.pilula,
        borderWidth: comBorda ? BORDA.fina : 0,
        borderColor: aumentarContraste ? cores.texto : cores.campoBorda,
        backgroundColor: tonal ? cores.tonal : cores.superficieElevada,
        overflow: 'hidden',
        alignSelf: 'stretch',
      }}
    >
      <View
        style={{
          width: `${valor * 100}%`,
          height: '100%',
          borderRadius: RAIO.pilula,
          overflow: 'hidden',
          backgroundColor: cores[cor ?? 'solBase'],
        }}
      >
        {cor ? null : (
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={cores.solBase} />
                <Stop offset="1" stopColor={cores.solMeio} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#${id})`} />
          </Svg>
        )}
      </View>
    </View>
  )
}
