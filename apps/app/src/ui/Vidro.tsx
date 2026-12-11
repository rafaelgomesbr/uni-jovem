import { BORDA, RAIO, VIDRO } from '@uj/tokens'
import { BlurView } from 'expo-blur'
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect'
import { useId, useState, type ReactNode } from 'react'
import {
  Platform,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { sombra, useTema } from './tema'

/**
 * `cartao`: o destaque, os segmentos, a semana e os botões de navegação (atrás deles só passa o
 * céu). `barra`: barra de abas, de ação e cabeçalho depois de rolar (o conteúdo passa por baixo).
 * `folha`: folhas, toast e balão do passeio.
 */
export type TipoDeVidro = keyof typeof VIDRO

export interface PropsDoVidro {
  children?: ReactNode
  style?: StyleProp<ViewStyle>
  tipo?: TipoDeVidro
  raio?: number
  /** Cantos próprios (cabeçalho: só os de baixo), no lugar do `raio` dos quatro lados. */
  cantos?: Pick<
    ViewStyle,
    | 'borderTopLeftRadius'
    | 'borderTopRightRadius'
    | 'borderBottomLeftRadius'
    | 'borderBottomRightRadius'
  >
  /** Sem a sombra longa (peça encostada na borda da tela ou dentro de outra). */
  semSombra?: boolean
  testID?: string
}

/** O navegador desfoca o que está atrás? Lido uma vez: não muda com a página aberta. */
const DESFOQUE_NA_WEB =
  Platform.OS === 'web' &&
  typeof CSS !== 'undefined' &&
  typeof CSS.supports === 'function' &&
  (CSS.supports('backdrop-filter', 'blur(1px)') ||
    CSS.supports('-webkit-backdrop-filter', 'blur(1px)'))

/** O React Native não declara `backdropFilter`, mas o react-native-web o repassa ao CSS. */
function desfoqueDaWeb(tipo: TipoDeVidro): ViewStyle {
  const { desfoque, saturacao } = VIDRO[tipo]
  const filtro = `blur(${desfoque}px) saturate(${saturacao})`
  return { backdropFilter: filtro, WebkitBackdropFilter: filtro } as ViewStyle
}

/**
 * Vidro do "Amanhecer" (D119): desfoque, tinta da noite (ou da manhã), um degradê claro de cima
 * para baixo e um fio de luz na borda, mais forte no canto de cima. Só onde há luz atrás; lista de
 * leitura usa o cartão `quieto`.
 *
 * Ordem do que cada aparelho mostra:
 * 1. "Reduzir transparência" ou "Aumentar contraste": opaco, com borda de 2 na cor do texto no
 *    Aumentar contraste;
 * 2. barra e folha no iOS 26: o vidro do próprio sistema, com a tinta do token;
 * 3. iOS e web: desfoque sob a tinta;
 * 4. Android e navegador sem desfoque: barra e folha opacas (o texto que rola por baixo não pode
 *    aparecer nítido entre os botões); o cartão segue translúcido, porque atrás dele só há céu.
 */
export function Vidro({
  children,
  style,
  tipo = 'cartao',
  raio = RAIO.vidro,
  cantos,
  semSombra = false,
  testID,
}: PropsDoVidro) {
  const { cores, nome, escuro, elevacao } = useTema()
  const { reduzirTransparencia, aumentarContraste } = usePreferenciasDeAcessibilidade()
  const forma: ViewStyle = cantos ?? { borderRadius: raio }
  const opaco =
    tipo === 'folha'
      ? cores.superficieElevada
      : tipo === 'barra'
        ? cores.barraFundo
        : cores.superficie
  const comDesfoque = Platform.OS === 'ios' || DESFOQUE_NA_WEB
  const queda = semSombra ? null : sombra(tipo === 'folha' ? elevacao.folha : elevacao.vidro)

  if (reduzirTransparencia || aumentarContraste || (!comDesfoque && tipo !== 'cartao')) {
    return (
      <View
        testID={testID}
        style={[
          forma,
          { backgroundColor: opaco },
          aumentarContraste
            ? { borderWidth: BORDA.contraste, borderColor: cores.texto }
            : { borderWidth: BORDA.fina, borderColor: cores.superficieBorda },
          queda,
          style,
        ]}
      >
        {children}
      </View>
    )
  }

  const tinta = tipo === 'cartao' ? cores.vidroTinta : VIDRO[tipo][nome]
  const doSistema = tipo !== 'cartao' && Platform.OS === 'ios' && isLiquidGlassAvailable()
  return (
    <View testID={testID} style={[forma, queda, style]}>
      <View
        pointerEvents="none"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[
          StyleSheet.absoluteFill,
          forma,
          { overflow: 'hidden' },
          Platform.OS === 'web' && comDesfoque ? desfoqueDaWeb(tipo) : null,
        ]}
      >
        {doSistema ? (
          <GlassView
            glassEffectStyle="regular"
            tintColor={tinta}
            colorScheme={escuro ? 'dark' : 'light'}
            style={[StyleSheet.absoluteFill, forma]}
          />
        ) : (
          <>
            {Platform.OS === 'ios' ? (
              <BlurView
                intensity={tipo === 'cartao' ? 42 : 55}
                tint={escuro ? 'dark' : 'light'}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            <View
              style={[
                StyleSheet.absoluteFill,
                {
                  backgroundColor: tinta,
                  ...(tipo === 'cartao'
                    ? {
                        backgroundImage: `linear-gradient(165deg, ${cores.vidroTopo}, ${cores.vidroBase})`,
                      }
                    : {}),
                },
              ]}
            />
          </>
        )}
      </View>
      {cantos || doSistema ? null : <FioDeLuz raio={raio} />}
      {children}
    </View>
  )
}

/** A direção da luz na borda: 160 graus, do canto de cima à esquerda para baixo. */
const SENO = Math.sin((160 * Math.PI) / 180)
const COSSENO = Math.cos((160 * Math.PI) / 180)

/**
 * O fio de luz de 1 pt na borda do vidro, em degradê. Desenho em SVG porque a borda do React Native
 * só tem cor lisa. Espera a medida da peça, que chega no primeiro quadro.
 */
export function FioDeLuz({ raio }: { raio: number }) {
  const { cores } = useTema()
  const id = `fio-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const [medida, setMedida] = useState<{ l: number; a: number } | null>(null)
  const aoMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout
    if (width > 0 && height > 0 && (width !== medida?.l || height !== medida.a)) {
      setMedida({ l: width, a: height })
    }
  }
  const { l, a } = medida ?? { l: 0, a: 0 }
  const meio = (Math.abs(l * SENO) + Math.abs(a * COSSENO)) / 2
  return (
    <View
      pointerEvents="none"
      accessible={false}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      onLayout={aoMedir}
      style={StyleSheet.absoluteFill}
    >
      {medida ? (
        <Svg width={l} height={a}>
          <Defs>
            <LinearGradient
              id={id}
              gradientUnits="userSpaceOnUse"
              x1={l / 2 - SENO * meio}
              y1={a / 2 + COSSENO * meio}
              x2={l / 2 + SENO * meio}
              y2={a / 2 - COSSENO * meio}
            >
              <Stop offset="0" {...paradaDoFio(cores.vidroLuz)} />
              <Stop offset="0.34" {...paradaDoFio(cores.vidroLuzFraca)} />
              <Stop offset="0.62" stopColor="#FFFFFF" stopOpacity={0} />
              <Stop offset="1" {...paradaDoFio(cores.vidroLuzFraca)} />
            </LinearGradient>
          </Defs>
          <Rect
            x={0.5}
            y={0.5}
            width={Math.max(0, l - 1)}
            height={Math.max(0, a - 1)}
            rx={Math.min(raio, a / 2, l / 2) - 0.5}
            fill="none"
            stroke={`url(#${id})`}
            strokeWidth={1}
          />
        </Svg>
      ) : null}
    </View>
  )
}

/** `rgba(255,255,255,0.5)` em cor e opacidade separadas: o SVG do celular não lê o alfa na cor. */
function paradaDoFio(cor: string): { stopColor: string; stopOpacity: number } {
  return { stopColor: '#FFFFFF', stopOpacity: Number(/([\d.]+)\s*\)$/.exec(cor)?.[1] ?? 1) }
}
