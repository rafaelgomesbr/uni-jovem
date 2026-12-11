import { ESPACO, RAIO, RITMO } from '@uj/tokens'
import { useContext, useRef, type ReactNode } from 'react'
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native'

import { juntarFrases } from '@/utilidades/frases'

import { ContextoDoCeu } from './Ceu'
import type { NoDeView } from './foco'
import { PontoAoVivo } from './PontoAoVivo'
import { Texto } from './Texto'
import { ProvedorDeSuperficie, useTema } from './tema'
import { Vidro } from './Vidro'

export interface PropsDoCartaoDoMomento {
  /** Rótulo acima do título: "Próximo encontro", "Agora". */
  etiqueta?: string
  /** O encontro está acontecendo: ponto pulsante e rótulo em coral (a cor do "agora"). */
  aoVivo?: boolean
  /** Ao lado do rótulo: um chip ("Última versão: hoje, 14:32"). */
  chip?: ReactNode
  /** O nome do encontro, em 29 ("Sábado Jovem"). */
  titulo?: string
  /**
   * O título é uma frase de estado ("Nenhum encontro marcado."), não o nome de um encontro: aparece
   * como título de seção (20 em 600) e não como o título grande do cartão (D83).
   */
  tituloComoFrase?: boolean
  /** O lugar (e a data, quando está longe), em `corpo` suave. */
  meta?: string
  children?: ReactNode
  /** Botões (use `ParDeBotoes`: secundário à esquerda, primário à direita). 18 abaixo. */
  acoes?: ReactNode
  /**
   * O bloco rótulo, título e meta abre o detalhe. As `acoes` ficam fora da área tocável, e uma delas
   * diz o mesmo caminho por escrito ("Ver o encontro"): o toque no bloco é só um atalho.
   */
  aoPressionar?: () => void
  /** O nome para o leitor de tela; sem ele, rótulo, título e meta. */
  rotuloAcessivel?: string
  dica?: string
  style?: StyleProp<ViewStyle>
}

/**
 * O destaque da tela (D119): "a coisa mais importante agora", um por tela. É o vidro com o título
 * de 29. Na tela com sol (Início), abre um pedaço de céu acima dele e conta ao céu onde começou: o
 * sol nasce atrás da borda de cima, à direita.
 */
export function CartaoDoMomento({
  etiqueta,
  aoVivo = false,
  chip,
  titulo,
  tituloComoFrase = false,
  meta,
  children,
  acoes,
  aoPressionar,
  rotuloAcessivel,
  dica,
  style,
}: PropsDoCartaoDoMomento) {
  const { cores } = useTema()
  const ceu = useContext(ContextoDoCeu)
  const caixa = useRef<NoDeView>(null)

  const topo = (
    <>
      {etiqueta || chip ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: ESPACO.e8,
            marginBottom: ESPACO.e4,
          }}
        >
          {aoVivo ? <PontoAoVivo /> : null}
          {etiqueta ? (
            <Texto variante="botao" cor={aoVivo ? 'destaque' : 'quando'}>
              {etiqueta}
            </Texto>
          ) : null}
          {chip}
        </View>
      ) : null}
      {titulo ? (
        // Frase (estado vazio): título de seção de 20 em 600; senão o nome do encontro, 29 em 600.
        <Texto variante={tituloComoFrase ? 'secao' : 'tituloMomento'}>{titulo}</Texto>
      ) : null}
      {meta ? (
        <Texto variante="corpo" cor="textoSuave" style={{ marginTop: ESPACO.e4 }}>
          {meta}
        </Texto>
      ) : null}
    </>
  )

  return (
    <ProvedorDeSuperficie superficie="cartao">
      <View
        ref={caixa}
        onLayout={() => {
          if (ceu) caixa.current?.measureInWindow((_x, y) => ceu.ancorar(y))
        }}
        style={[
          { alignSelf: 'stretch' },
          ceu ? { marginTop: RITMO.acimaDoDestaque - RITMO.entreSecoes } : null,
          style,
        ]}
      >
        <Vidro testID="cartao-do-momento" style={{ padding: RITMO.recuoDoDestaque }}>
          {aoPressionar ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={rotuloAcessivel ?? juntarFrases([etiqueta, titulo, meta])}
              accessibilityHint={dica}
              onPress={aoPressionar}
              style={({ pressed }) => ({
                borderRadius: RAIO.celula,
                backgroundColor: pressed ? cores.pressionado : 'transparent',
              })}
            >
              {topo}
            </Pressable>
          ) : (
            topo
          )}
          {children ? <View style={{ marginTop: ESPACO.e20 }}>{children}</View> : null}
          {acoes ? <View style={{ marginTop: ESPACO.e18 }}>{acoes}</View> : null}
        </Vidro>
      </View>
    </ProvedorDeSuperficie>
  )
}
