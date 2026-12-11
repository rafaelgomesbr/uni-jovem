import { ESPACO, RAIO, RITMO } from '@uj/tokens'
import { createContext, useContext, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'

import { juntarFrases } from '@/utilidades/frases'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { CartaoDoMomento, type PropsDoCartaoDoMomento } from './CartaoDoMomento'
import { Icone } from './Icone'
import { Texto } from './Texto'
import { ProvedorDeSuperficie, sombra, useTema } from './tema'
import { Vidro } from './Vidro'

/** Dentro de um cartão lista: as linhas têm o próprio recuo e não sangram. */
const ContextoDoCartaoLista = createContext(false)

export function useNoCartaoLista(): boolean {
  return useContext(ContextoDoCartaoLista)
}

interface PropsDoCartaoComum {
  /** Rótulo do grupo (14 em 600, cinza, frase normal), anunciado como cabeçalho. */
  sobrancelha?: string
  /** Título do item logo abaixo do rótulo, com 4 de espaço ("Sua escala" e "Louvor · violão"). */
  titulo?: string
  /** À direita do rótulo: chip ("Confirmada") ou terciário curto ("Ver todos"). */
  extra?: ReactNode
  children?: ReactNode
  /** Linha de até 2 botões médios, 16 abaixo do conteúdo (use `ParDeBotoes`). */
  acoes?: ReactNode
  /**
   * O cartão é tocável: camada de pressionado e chevron à direita do rótulo.
   * As `acoes` continuam botões próprios, fora da área tocável.
   */
  aoPressionar?: () => void
  rotuloAcessivel?: string
  dica?: string
  /** Variante lista: sem recuo lateral; as linhas têm o delas e o separador vai até a borda. */
  lista?: boolean
  /** Intervalo entre os filhos do conteúdo (12; 16 entre campos de formulário). */
  intervalo?: number
  /** O conteúdo começa com um `tituloItem`: 4 depois do rótulo, em vez de 8. */
  comecaComTitulo?: boolean
  /** `vidro`: o bloco que pede atenção na tela (aviso fixado, pedido de ajuda). Um ou dois por tela. */
  material?: 'quieto' | 'vidro'
  style?: StyleProp<ViewStyle>
}

export type PropsDoCartao =
  | ({ variante?: undefined } & PropsDoCartaoComum)
  | ({ variante: 'momento' } & PropsDoCartaoDoMomento)

/**
 * O cartão do app (D119). O de leitura é `quieto`: translúcido sobre o céu, canto de 26, sem borda
 * e sem brilho. O `vidro` fica para o bloco que pede atenção. Com "Reduzir transparência" ou
 * "Aumentar contraste" os dois ficam opacos, e no segundo ganham contorno de 2 na cor do texto.
 * Nada de cartão dentro de cartão.
 *
 * `variante="momento"` é o destaque da tela (`CartaoDoMomento`), um por tela.
 */
export function Cartao(props: PropsDoCartao) {
  if (props.variante === 'momento') {
    const { variante: _, ...resto } = props
    void _
    return <CartaoDoMomento {...resto} />
  }
  return <CartaoComum {...props} />
}

function CartaoComum({
  sobrancelha,
  titulo,
  extra,
  children,
  acoes,
  aoPressionar,
  rotuloAcessivel,
  dica,
  lista = false,
  intervalo = ESPACO.e12,
  comecaComTitulo = false,
  material = 'quieto',
  style,
}: PropsDoCartaoComum) {
  const { cores, elevacao } = useTema()
  const { aumentarContraste, reduzirTransparencia } = usePreferenciasDeAcessibilidade()
  const [pressionado, setPressionado] = useState(false)

  const vidro = material === 'vidro'
  const Moldura = vidro ? Vidro : View

  const cabecalho =
    sobrancelha || extra ? (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: ESPACO.e8,
          minHeight: 18,
          ...(lista ? { paddingHorizontal: RITMO.recuoDoCartao, paddingTop: ESPACO.e12 } : {}),
        }}
      >
        {sobrancelha ? (
          <Texto variante="sobrancelha" style={{ flex: 1 }}>
            {sobrancelha}
          </Texto>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        {extra}
        {aoPressionar ? (
          <Icone nome="avancar" cor={cores.textoSuave} tamanho={14} peso="semibold" />
        ) : null}
      </View>
    ) : null

  const topo = (
    <>
      {cabecalho}
      {titulo ? (
        <Texto
          variante="tituloItem"
          style={{
            marginTop: cabecalho ? ESPACO.e4 : 0,
            ...(lista ? { paddingHorizontal: RITMO.recuoDoCartao } : {}),
          }}
        >
          {titulo}
        </Texto>
      ) : null}
      {children ? (
        <View
          style={{
            gap: lista ? 0 : intervalo,
            marginTop: titulo
              ? 0
              : cabecalho
                ? lista || comecaComTitulo
                  ? ESPACO.e4
                  : ESPACO.e8
                : 0,
          }}
        >
          {children}
        </View>
      ) : null}
    </>
  )

  // Tocável: o corpo é o botão e as ações ficam fora dele, para cada uma
  // continuar alcançável no leitor de tela (botão dentro de botão some).
  const corpoTocavel = aoPressionar ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel ?? juntarFrases([sobrancelha, titulo])}
      accessibilityHint={dica}
      onPress={aoPressionar}
      onPressIn={() => setPressionado(true)}
      onPressOut={() => setPressionado(false)}
    >
      {topo}
    </Pressable>
  ) : (
    topo
  )

  return (
    <ProvedorDeSuperficie superficie="cartao">
      <ContextoDoCartaoLista.Provider value={lista}>
        <Moldura
          style={[
            { alignSelf: 'stretch' },
            lista
              ? { overflow: 'hidden', paddingVertical: ESPACO.e6 }
              : { padding: RITMO.recuoDoCartao },
            ...(vidro
              ? []
              : [
                  {
                    borderRadius: RAIO.cartao,
                    backgroundColor:
                      aumentarContraste || reduzirTransparencia ? cores.superficie : cores.quieto,
                    ...(aumentarContraste ? { borderWidth: 2, borderColor: cores.texto } : {}),
                  },
                  sombra(elevacao.quieto),
                ]),
            style,
          ]}
        >
          {pressionado ? (
            <View
              pointerEvents="none"
              style={[
                StyleSheet.absoluteFill,
                {
                  borderRadius: vidro ? RAIO.vidro : RAIO.cartao,
                  backgroundColor: cores.pressionado,
                },
              ]}
            />
          ) : null}
          {corpoTocavel}
          {acoes ? (
            <View
              style={{
                marginTop: children || titulo ? ESPACO.e16 : ESPACO.e8,
                ...(lista
                  ? { paddingHorizontal: RITMO.recuoDoCartao, paddingBottom: RITMO.recuoDoCartao }
                  : {}),
              }}
            >
              {acoes}
            </View>
          ) : null}
        </Moldura>
      </ContextoDoCartaoLista.Provider>
    </ProvedorDeSuperficie>
  )
}
