import { ALTURA, BARRA_DE_ABAS, ESPACO, RAIO, TIPO } from '@uj/tokens'
import { useEffect, type ReactNode } from 'react'
import { Platform, Pressable, type GestureResponderEvent } from 'react-native'
import Animated, {
  cancelAnimation,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { IconeDeTraco, type NomeDoTraco } from './IconeDeTraco'
import { ALVO } from './medidas'
import { larguraEstimada } from './Segmentos'
import { Texto } from './Texto'
import { useTema } from './tema'
import { soNaWeb } from './web'

/**
 * O item tem 60 de altura: ícone de 24, 3 de intervalo e o rótulo. Acima de 1,5 vez
 * o rótulo de 16 de linha não cabe mais na altura, então a escala do rótulo para aí mesmo quando a
 * largura sobra (telas largas). O resto do crescimento fica com o visualizador de conteúdo grande
 * do iOS (tocar e segurar) e com o nome falado.
 */
const ESCALA_MAXIMA_PELA_ALTURA = 1.5

/**
 * Quanto o rótulo da barra pode crescer com a fonte do sistema (D75, passada do vovô). Antes, quando
 * a palavra mais longa não cabia no item a 1,3 vez ou mais, o rótulo SUMIA e a barra ficava só com
 * ícones: justamente para quem mais precisa da palavra. Agora o rótulo nunca some: cresce até o
 * maior valor, entre 1 e o menor de (escala do sistema, teto do papel, altura da barra), em que a
 * palavra mais longa ainda cabe no item (estimativa por excesso). Se nem a 1 cabe (telas de 360 com
 * "Comunidade"), devolve 1 e o texto se ajusta sozinho (`adjustsFontSizeToFit`), sem cortar.
 */
export function escalaDoRotuloDaBarra(
  rotulos: readonly string[],
  itens: number,
  larguraDaTela: number,
  fontScale: number,
): number {
  const teto = Math.min(fontScale, TIPO.aba.teto ?? fontScale, ESCALA_MAXIMA_PELA_ALTURA)
  const util =
    Math.min(larguraDaTela - 2 * BARRA_DE_ABAS.margemLateral, BARRA_DE_ABAS.larguraMaxima) -
    2 * BARRA_DE_ABAS.preenchimento -
    BARRA_DE_ABAS.larguraDoNovo
  // Estimativa por excesso: conta 2 de cada lado como folga, embora o item não tenha recuo lateral
  // (D79: a web não encolhe o rótulo sozinha, e em 375 "Comunidade" perdia 2 pt e virava "Comunida...").
  const disponivel = util / itens - 2 * ESPACO.e2
  const maiorEm1 = Math.max(...rotulos.map((r) => larguraEstimada(r, TIPO.aba.tamanho)))
  if (maiorEm1 <= 0) return Math.max(1, teto)
  return Math.max(1, Math.min(teto, disponivel / maiorEm1))
}

/**
 * O navegador não encolhe o texto sozinho (`adjustsFontSizeToFit` é só do celular): com o Novo no
 * meio (D126) sobram 4 itens mais estreitos, e "Comunidade" saía cortado a 390. Devolve quanto o
 * rótulo da web encolhe para a palavra mais longa caber, entre 0,8 e 1.
 */
export function encolhimentoDoRotuloNaWeb(
  rotulos: readonly string[],
  itens: number,
  larguraDaTela: number,
): number {
  const util =
    Math.min(larguraDaTela - 2 * BARRA_DE_ABAS.margemLateral, BARRA_DE_ABAS.larguraMaxima) -
    2 * BARRA_DE_ABAS.preenchimento -
    BARRA_DE_ABAS.larguraDoNovo
  const maior = Math.max(...rotulos.map((r) => larguraEstimada(r, TIPO.aba.tamanho)))
  if (maior <= 0) return 1
  return Math.max(0.8, Math.min(1, (util / itens - 2 * ESPACO.e2) / maior))
}

/** Os rótulos cabem nos itens na escala do sistema (a de `escalaDoRotuloDaBarra` chega a ela)? */
export function rotulosCabemNaBarra(
  rotulos: readonly string[],
  itens: number,
  larguraDaTela: number,
  fontScale: number,
): boolean {
  const pedida = Math.min(fontScale, TIPO.aba.teto ?? fontScale, ESCALA_MAXIMA_PELA_ALTURA)
  return escalaDoRotuloDaBarra(rotulos, itens, larguraDaTela, fontScale) >= Math.max(1, pedida)
}

export interface PropsDoItemDaBarra {
  rotulo: string
  icone: NomeDoTraco
  ativo: boolean
  /** O que o leitor de tela ouve ("Perfil de Ana Lima"). */
  nomeAcessivel?: string
  /** Até quanto o rótulo cresce com a fonte do sistema (`escalaDoRotuloDaBarra`). */
  escalaDoRotulo?: number
  /** Na web, quanto o rótulo encolhe para caber (`encolhimentoDoRotuloNaWeb`). */
  encolherNaWeb?: number
  onPress?: ((e: GestureResponderEvent) => void) | undefined
  onLongPress?: ((e: GestureResponderEvent) => void) | undefined
}

/**
 * Item da barra de abas (D119): ícone de 24, 3 e o rótulo 13/16. O aberto tem a gota atrás (da
 * `BarraDeAbas`), o ícone que sobe e cresce um pouco, o traço mais grosso e o rótulo em 600: a cor
 * é só mais um sinal. Celular: papel `tab` com estado selecionado; web: link com
 * `aria-current="page"`.
 *
 * O rótulo cresce com a fonte do sistema até onde a palavra cabe no item (`escalaDoRotulo`, D75) e
 * nunca some nem é cortado: o texto se ajusta ao item.
 */
export function ItemDaBarraDeAbas({
  rotulo,
  icone,
  ativo,
  nomeAcessivel,
  escalaDoRotulo,
  encolherNaWeb = 1,
  onPress,
  onLongPress,
}: PropsDoItemDaBarra) {
  const { cores } = useTema()
  const web = Platform.OS === 'web'
  return (
    <Pressable
      accessibilityRole={web ? 'link' : 'tab'}
      accessibilityLabel={nomeAcessivel ?? rotulo}
      {...(web
        ? soNaWeb({ 'aria-current': ativo ? 'page' : undefined })
        : { 'aria-selected': ativo })}
      // O iOS mostra o visualizador de conteúdo grande com o rótulo inteiro, qualquer que seja a escala.
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={rotulo}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        minHeight: Math.max(ALVO, ALTURA.aba),
        paddingHorizontal: 0,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        borderRadius: RAIO.aba,
        backgroundColor: pressed && !ativo ? cores.pressionado : 'transparent',
      })}
    >
      <IconeQueSobe ativo={ativo}>
        <IconeDeTraco
          nome={icone}
          // A aba aberta tem o traço na cor do texto e o sol aceso (D126); a fechada, tudo suave.
          cor={ativo ? cores.texto : cores.textoSuave}
          {...(ativo ? { corDoSol: cores.solDoIcone } : {})}
          tamanho={BARRA_DE_ABAS.tamanhoDoIcone}
          traco={ativo ? 2.1 : 1.75}
        />
      </IconeQueSobe>
      <Texto
        variante="aba"
        peso={ativo ? 'forte' : 'medio'}
        numberOfLines={1}
        // Uma linha só que se ajusta ao item: encolhe até 15% antes de cortar uma palavra.
        adjustsFontSizeToFit
        minimumFontScale={0.85}
        {...(escalaDoRotulo !== undefined ? { maxFontSizeMultiplier: escalaDoRotulo } : {})}
        style={{
          color: ativo ? cores.texto : cores.textoSuave,
          // O navegador não encolhe o texto sozinho: o rótulo já vem no tamanho que cabe.
          ...(web && encolherNaWeb < 1 ? { fontSize: TIPO.aba.tamanho * encolherNaWeb } : null),
        }}
      >
        {rotulo}
      </Texto>
    </Pressable>
  )
}

/** O ícone da aba aberta sobe 1 e cresce 6%, com a mola do resto do app. */
function IconeQueSobe({ ativo, children }: { ativo: boolean; children: ReactNode }) {
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const progresso = useSharedValue(ativo ? 1 : 0)
  // O motor de animação é um sistema externo: acompanha a aba aberta.
  useEffect(() => {
    progresso.set(
      reduzirMovimento
        ? ativo
          ? 1
          : 0
        : withSpring(ativo ? 1 : 0, {
            damping: 12,
            stiffness: 220,
            mass: 0.8,
            reduceMotion: ReduceMotion.Never,
          }),
    )
    return () => cancelAnimation(progresso)
  }, [ativo, reduzirMovimento, progresso])
  const estilo = useAnimatedStyle(() => ({
    transform: [{ translateY: -progresso.value }, { scale: 1 + 0.06 * progresso.value }],
  }))
  return <Animated.View style={estilo}>{children}</Animated.View>
}
