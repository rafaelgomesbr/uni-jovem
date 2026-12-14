import { ALTURA, DURACAO, ESPACO, RAIO, RITMO } from '@uj/tokens'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from 'react'
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { useSharedValue } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { LARGURA_MAXIMA_DO_CONTEUDO, LARGURA_MAXIMA_LARGA } from '@/constantes'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import {
  baseDaBarraDeAcao,
  ContextoDaBarraFlutuanteEmbaixo,
  fimComBarraDeAcao,
} from './BarraDeAcao'
import { BotaoDeSaida, CabecalhoDeTela, voltar } from './CabecalhoDeTela'
import { Ceu, ContextoDoCeu } from './Ceu'
import type { NoDeTexto } from './foco'
import { useTecladoAberto } from './teclado'
import { Texto } from './Texto'
import { ProvedorDeSuperficie, useTema } from './tema'
import { Vidro } from './Vidro'

/**
 * Altura que a barra de abas ocupa no fim da tela: nas abas e nas
 * telas empilhadas que mostram a barra (D56); 0 nas exceções e fora do app.
 * A barra fica por cima do conteúdo; a tela reserva esse espaço no fim da rolagem.
 */
export const ContextoDaBarraDeAbas = createContext(0)

const ContextoDoTopo = createContext<(() => void) | null>(null)

/**
 * A rolagem da `Tela` para quem está dentro dela e precisa movê-la sozinho: a cifra que rola sozinha
 * (D100). Fora de uma `Tela` que rola, é nulo.
 */
export interface RolagemDaTela {
  /** Onde a rolagem está, a altura da janela e a do conteúdo (lidas na hora, sem renderizar). */
  medidas: () => { atual: number; janela: number; conteudo: number }
  rolarPara: (y: number, animado: boolean) => void
  /**
   * Põe uma barra no rodapé no lugar da barra de ação da tela, enquanto valer (`null` devolve a
   * da tela). Serve aos controles que precisam ficar à vista enquanto o conteúdo rola embaixo.
   */
  mostrarBarra: (barra: ReactNode) => void
  /** Avisa quando a pessoa toca ou arrasta o conteúdo. Devolve como parar de ouvir. */
  aoTocar: (ouvinte: () => void) => () => void
}

const ContextoDaRolagemDaTela = createContext<RolagemDaTela | null>(null)

export function useRolagemDaTela(): RolagemDaTela | null {
  return useContext(ContextoDaRolagemDaTela)
}

/**
 * Uma faixa que toda tela mostra logo abaixo do cabeçalho, enquanto valer (ex.: a comunidade só
 * para consulta, ADR 0011). Quem sabe quando ela vale a define (`definirFaixaDaTela`); sem
 * ninguém definir, nada aparece e a tela fica como sempre foi.
 */
let faixaDaTela: ReactNode = null
const ouvintesDaFaixa = new Set<() => void>()

export function definirFaixaDaTela(faixa: ReactNode): void {
  faixaDaTela = faixa
  for (const ouvinte of ouvintesDaFaixa) ouvinte()
}

function assinarFaixa(ouvinte: () => void) {
  ouvintesDaFaixa.add(ouvinte)
  return () => {
    ouvintesDaFaixa.delete(ouvinte)
  }
}

const lerFaixa = () => faixaDaTela

/**
 * Leva a rolagem da `Tela` ao topo cada vez que `pedido` sobe (0 não faz nada). Vai como filho da
 * tela. Serve a quem abre um bloco que mora no alto a partir de um botão lá embaixo ("Editar", na
 * barra de ação ou nas "Outras coisas"): sem isso o bloco abre fora da vista e parece que nada
 * aconteceu. Fora de uma `Tela` que rola, não faz nada.
 */
export function RolarAoTopoQuando({ pedido }: { pedido: number }) {
  const rolarAoTopo = useContext(ContextoDoTopo)
  // A rolagem é um sistema externo (o `ScrollView`): sincroniza quando o pedido muda.
  useEffect(() => {
    if (pedido > 0) rolarAoTopo?.()
    // Só o pedido novo rola; trocar a função a cada render da tela não pode repetir o pedido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedido])
  return null
}

/**
 * Padding do fim da rolagem: o último bloco sempre rola até 16 acima do que
 * fica preso embaixo. Com barra de ação, a altura dela (medida, porque o botão
 * cresce com a fonte), que já inclui a barra de abas quando esta está
 * embaixo (`barraFlutuante`, no lugar da área segura). Só com a barra de abas,
 * a altura dela mais 24. Sem nada, a área segura mais 24.
 */
export function fimDaTela({
  margemDeBaixo,
  barraFlutuante,
  barraDeAcao,
}: {
  margemDeBaixo: number
  barraFlutuante: number
  /** Altura medida da barra de ação (0 enquanto não mede); `null` sem barra de ação. */
  barraDeAcao: number | null
}): number {
  if (barraDeAcao !== null) {
    const base = baseDaBarraDeAcao(margemDeBaixo, barraFlutuante)
    return Math.max(fimComBarraDeAcao(base), barraDeAcao + ESPACO.e16)
  }
  if (barraFlutuante > 0) return barraFlutuante + RITMO.fimDasAbas
  return margemDeBaixo + ESPACO.e24
}

/**
 * Onde a rolagem assenta quando para perto da troca de cabeçalho (como o
 * título grande do iOS): nunca no meio, com o título ou o primeiro bloco
 * cortado pela faixa do cabeçalho compacto. `limiar` é a rolagem em que o
 * título some por baixo dele. Até a metade, volta ao topo; depois, até o
 * primeiro bloco (16 de intervalo e um controle de 48) passar inteiro, vai
 * para logo depois do limiar: o cabeçalho compacto aparece e o primeiro bloco
 * fica 16 abaixo dele. Mais longe que isso, a rolagem fica onde está (`null`).
 */
export function pontoDeAssentar(y: number, limiar: number): number | null {
  if (limiar <= 0 || y <= 0) return null
  if (y >= limiar + RITMO.entreSecoes + ALTURA.controle) return null
  const alvo = y < limiar / 2 ? 0 : limiar + 1
  return Math.abs(alvo - y) < 1 ? null : alvo
}

/**
 * O dedo soltou sem inércia? Só com velocidade medida e quase zero. Onde o
 * evento não traz velocidade (web, parte do Android), a rolagem pode estar
 * prestes a deslizar: assentar aí brigaria com o gesto (o `scrollTo`
 * interrompe a inércia). Nesses casos quem assenta é o fim do momentum.
 */
export function soltouSemInercia(velocidade: number | undefined): boolean {
  return velocidade !== undefined && Math.abs(velocidade) < 0.05
}

interface PropsDaTela {
  children: ReactNode
  /** Raiz: `display` 30/36. Pilha: `tituloTela` 28/34. Anunciado como cabeçalho de nível 1. */
  titulo?: string
  descricao?: string
  /** Bloco próprio 8 abaixo do título (meta e chips do detalhe do evento). */
  abaixoDoTitulo?: ReactNode
  /** A etiqueta do que a tela é, acima do título ("Ministério"). */
  acimaDoTitulo?: ReactNode
  /** Tela de pilha: voltar de 48 e título 28/34. */
  pilha?: boolean
  /** Pilha aberta como modal (`fullScreenModal`, `modal`): "Fechar" no lugar de "Voltar". */
  modal?: boolean
  /**
   * Raiz de aba: a linha com a comunidade e o sino. Fica presa no alto; ao rolar, ganha o vidro por
   * baixo. Com fonte grande ela rola com a tela, para não tomar o lugar do conteúdo.
   */
  topo?: ReactNode
  /**
   * Altura do sol atrás do destaque, de 0 a 1 (Início, Entrar). Sem ela, a tela fica só com a luz da
   * aurora no alto.
   */
  sol?: number | null
  /** Cada número novo faz o sol crescer e voltar uma vez. */
  pulsoDoSol?: number
  /** Boas-vindas e fim do passeio: o sol grande, no centro. */
  palco?: boolean
  /** Raiz: só ícone à direita do título. */
  acaoDoTitulo?: ReactNode
  /** Pilha: ações de 44 à direita do voltar. */
  acoes?: ReactNode
  /**
   * Pilha: a ação que conclui a tela (`BotaoDoCabecalho`), na linha do voltar. Aparece também no
   * cabeçalho compacto, para salvar sem rolar de volta ao topo. No lugar da `barraDeAcao` sempre
   * que a ação é concluir um formulário (pedido do dono, 29/11/2026).
   */
  acao?: ReactNode
  /** Pilha sem voltar (convite aberto pelo link). */
  semVoltar?: boolean
  passos?: { atual: number; total: number }
  rolar?: boolean
  /** Usa a largura de tela larga (lista e detalhe lado a lado na web). */
  larga?: boolean
  /** Para levar o foco ao título quando o conteúdo da tela troca (ver `useFocoAoMudar`). */
  refDoTitulo?: Ref<NoDeTexto>
  /** Rodapé fixo com a ação principal (`BarraDeAcao`). Sobe com o teclado. */
  barraDeAcao?: ReactNode
  /** A tela desenha o próprio topo (Entrar): sem cabeçalho e com o respiro de 40. */
  semCabecalho?: boolean
}

/** A partir desta rolagem a linha do alto ganha o vidro. */
const ROLAGEM_DO_VIDRO = 16

/**
 * Esqueleto de toda tela (seção 2.13, D119): o céu atrás, margem lateral de 20, topo na
 * área segura mais 8, intervalo de 16 entre blocos, cabeçalho próprio (nunca o
 * nativo), largura máxima de 720 na web e a folga da barra de abas no fim.
 */
export function Tela({
  children,
  titulo,
  descricao,
  abaixoDoTitulo,
  acimaDoTitulo,
  pilha = false,
  modal = false,
  topo,
  sol = null,
  pulsoDoSol = 0,
  palco = false,
  acaoDoTitulo,
  acoes,
  acao,
  semVoltar,
  passos,
  rolar = true,
  larga = false,
  refDoTitulo,
  barraDeAcao: barraDaTela,
  semCabecalho = false,
}: PropsDaTela) {
  const { cores } = useTema()
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const margens = useSafeAreaInsets()
  const espacoDaBarra = useContext(ContextoDaBarraDeAbas)
  const faixa = useSyncExternalStore(assinarFaixa, lerFaixa, lerFaixa)
  const teclado = useTecladoAberto()
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null)
  // Último ponto para onde a tela mandou a rolagem sozinha (zera quando a pessoa toca de novo).
  const ultimoAssento = useRef<number | null>(null)
  const [fimDoTitulo, setFimDoTitulo] = useState<number | null>(null)
  const [compacto, setCompacto] = useState(false)
  // Altura real da barra de ação: com fonte grande o botão cresce, e o ao vivo usa controles de 56.
  const [alturaDaBarraDeAcao, setAlturaDaBarraDeAcao] = useState(0)
  const alturaDoCompacto = margens.top + 64
  const { fontScale } = useWindowDimensions()
  const topoPreso = !!topo && fontScale < 1.35
  const [alturaDoTopo, setAlturaDoTopo] = useState<number>(ALTURA.pilula)
  const [comVidro, setComVidro] = useState(false)
  // O céu acompanha a rolagem; o sol nasce atrás do destaque, onde quer que ele comece.
  const rolagemDoCeu = useSharedValue(0)
  const [ancora, setAncora] = useState<number | null>(null)
  const comSol = sol !== null
  // Medidas da rolagem para quem rola a tela sozinho (a cifra): lidas só na hora de rolar.
  const medidas = useRef({ atual: 0, janela: 0, conteudo: 0 })
  const ancorar = useCallback((topoDoCartao: number) => {
    setAncora(Math.round(topoDoCartao + medidas.current.atual))
  }, [])
  const ceu = useMemo(() => ({ ancorar }), [ancorar])
  const ouvintesDoToque = useRef(new Set<() => void>())
  // A barra que um filho põe no rodapé (os controles da cifra rolando) vale mais que a da tela.
  const [barraDoConteudo, setBarraDoConteudo] = useState<ReactNode>(null)
  const barraDeAcao = barraDoConteudo ?? barraDaTela
  const [rolagemDaTela] = useState<RolagemDaTela>(() => ({
    medidas: () => medidas.current,
    rolarPara: (y, animado) => rolagem.current?.scrollTo({ y, animated: animado }),
    mostrarBarra: (barra) => setBarraDoConteudo(barra),
    aoTocar: (ouvinte) => {
      ouvintesDoToque.current.add(ouvinte)
      return () => {
        ouvintesDoToque.current.delete(ouvinte)
      }
    },
  }))
  const avisarToque = () => {
    for (const ouvinte of ouvintesDoToque.current) ouvinte()
  }

  const temCabecalho = !semCabecalho && !!(titulo || topo || pilha || passos)
  // Com o teclado aberto a barra flutuante some, e a barra de ação volta a encostar no fim.
  const barraFlutuanteEmbaixo = barraDeAcao && !teclado ? espacoDaBarra : 0
  const fim = fimDaTela({
    margemDeBaixo: margens.bottom,
    barraFlutuante: barraDeAcao ? barraFlutuanteEmbaixo : espacoDaBarra,
    barraDeAcao: barraDeAcao ? alturaDaBarraDeAcao : null,
  })

  const cabecalho = temCabecalho ? (
    <View
      onLayout={(e: LayoutChangeEvent) =>
        setFimDoTitulo(e.nativeEvent.layout.y + e.nativeEvent.layout.height)
      }
    >
      <CabecalhoDeTela
        tipo={pilha ? 'pilha' : 'raiz'}
        {...(titulo ? { titulo } : {})}
        {...(descricao ? { subtitulo: descricao } : {})}
        {...(abaixoDoTitulo ? { abaixoDoTitulo } : {})}
        {...(acimaDoTitulo ? { acimaDoTitulo } : {})}
        {...(modal ? { modal } : {})}
        {...(topo
          ? { linhaDoTopo: topoPreso ? <View style={{ height: alturaDoTopo }} /> : topo }
          : {})}
        {...(acaoDoTitulo ? { acaoDoTitulo } : {})}
        {...(acoes ? { acoes } : {})}
        {...(pilha && acao ? { acao } : {})}
        {...(semVoltar ? { semVoltar } : {})}
        {...(passos ? { passos } : {})}
        {...(refDoTitulo ? { refDoTitulo } : {})}
      />
    </View>
  ) : null

  const conteudo = (
    <View
      style={{
        width: '100%',
        maxWidth: larga ? LARGURA_MAXIMA_LARGA : LARGURA_MAXIMA_DO_CONTEUDO,
        alignSelf: 'center',
        gap: RITMO.entreSecoes,
        // Sem rolagem da tela, o conteúdo ocupa a altura (cada painel rola sozinho).
        ...(rolar ? {} : { flex: 1 }),
      }}
    >
      {cabecalho}
      {semCabecalho ? null : faixa}
      {children}
    </View>
  )

  const preenchimento = {
    paddingHorizontal: RITMO.margemDaTela,
    paddingTop: margens.top + (semCabecalho ? ESPACO.e40 : RITMO.topoDaTela),
    paddingBottom: fim,
  }

  function aoRolar(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const y = e.nativeEvent.contentOffset.y
    medidas.current.atual = y
    rolagemDoCeu.set(y)
    if (topoPreso && y > ROLAGEM_DO_VIDRO !== comVidro) setComVidro(y > ROLAGEM_DO_VIDRO)
    if (!pilha) return
    if (fimDoTitulo === null || !titulo) return
    // O título "sai da tela" quando passa por baixo do cabeçalho compacto.
    const saiu =
      e.nativeEvent.contentOffset.y + alturaDoCompacto > fimDoTitulo + preenchimento.paddingTop
    if (saiu !== compacto) setCompacto(saiu)
  }

  // A rolagem parou: se foi no meio da troca de cabeçalho, termina a troca.
  function assentar(y: number) {
    if (!pilha || fimDoTitulo === null || !titulo) return
    const alvo = pontoDeAssentar(y, fimDoTitulo + preenchimento.paddingTop - alturaDoCompacto)
    if (alvo === null) {
      ultimoAssento.current = null
      return
    }
    // O mesmo ponto pedido de novo sem a pessoa ter tocado: a rolagem não chegou lá (conteúdo
    // curto demais) e cada fim de rolagem pediria outra vez. Desiste em vez de repetir.
    if (ultimoAssento.current === alvo) return
    ultimoAssento.current = alvo
    rolagem.current?.scrollTo({ y: alvo, animated: !reduzirMovimento })
  }

  const rolarAoTopo = rolar
    ? () => rolagem.current?.scrollTo({ y: 0, animated: !reduzirMovimento })
    : null

  return (
    <ContextoDoTopo.Provider value={rolarAoTopo}>
      <ContextoDaRolagemDaTela.Provider value={rolar ? rolagemDaTela : null}>
        <ContextoDoCeu.Provider value={comSol ? ceu : null}>
          <View style={{ flex: 1, backgroundColor: cores.fundo }}>
            <Ceu
              sol={sol}
              ancora={ancora}
              palco={palco}
              rolagem={rolagemDoCeu}
              pulso={pulsoDoSol}
            />
            {topoPreso ? (
              <LinhaDoAlto
                topo={margens.top}
                comVidro={comVidro}
                larga={larga}
                aoMedir={(altura) => {
                  if (altura !== alturaDoTopo) setAlturaDoTopo(altura)
                }}
              >
                {topo}
              </LinhaDoAlto>
            ) : null}
            <KeyboardAvoidingView
              style={{ flex: 1 }}
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
              {rolar ? (
                <ScrollView
                  ref={rolagem}
                  contentInsetAdjustmentBehavior="never"
                  keyboardShouldPersistTaps="handled"
                  onScroll={aoRolar}
                  onLayout={(e: LayoutChangeEvent) => {
                    medidas.current.janela = e.nativeEvent.layout.height
                  }}
                  onContentSizeChange={(_largura, altura) => {
                    medidas.current.conteudo = altura
                  }}
                  onTouchStart={avisarToque}
                  // Tocar de novo (inclusive para parar a rolagem) cancela o assentar automático.
                  onScrollBeginDrag={() => {
                    ultimoAssento.current = null
                    avisarToque()
                  }}
                  // Sem inércia, o dedo soltou e a rolagem parou ali; com inércia, espera ela acabar.
                  onScrollEndDrag={(e) => {
                    if (soltouSemInercia(e.nativeEvent.velocity?.y)) {
                      assentar(e.nativeEvent.contentOffset.y)
                    }
                  }}
                  onMomentumScrollEnd={(e) => assentar(e.nativeEvent.contentOffset.y)}
                  scrollEventThrottle={16}
                  contentContainerStyle={[{ flexGrow: 1 }, preenchimento]}
                >
                  {conteudo}
                </ScrollView>
              ) : (
                <View style={[{ flex: 1 }, preenchimento]}>{conteudo}</View>
              )}
              {barraDeAcao ? (
                <View
                  style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}
                  onLayout={(e: LayoutChangeEvent) => {
                    const altura = Math.ceil(e.nativeEvent.layout.height)
                    if (altura !== alturaDaBarraDeAcao) setAlturaDaBarraDeAcao(altura)
                  }}
                >
                  <ContextoDaBarraFlutuanteEmbaixo.Provider value={barraFlutuanteEmbaixo}>
                    {barraDeAcao}
                  </ContextoDaBarraFlutuanteEmbaixo.Provider>
                </View>
              ) : null}
            </KeyboardAvoidingView>
            {pilha && compacto && titulo ? (
              <CabecalhoCompacto
                altura={alturaDoCompacto}
                topo={margens.top}
                titulo={titulo}
                semVoltar={!!semVoltar}
                modal={modal}
                acao={acao}
              />
            ) : null}
          </View>
        </ContextoDoCeu.Provider>
      </ContextoDaRolagemDaTela.Provider>
    </ContextoDoTopo.Provider>
  )
}

/** Os cantos de baixo das barras que encostam no alto da tela. */
const CANTOS_DO_ALTO = {
  borderBottomLeftRadius: RAIO.vidro,
  borderBottomRightRadius: RAIO.vidro,
} as const

/**
 * A linha do alto das raízes de aba: a comunidade e o sino, sempre à vista. Parada no topo não tem
 * fundo; ao rolar, o vidro aparece por baixo dela. Vem antes da rolagem na árvore para o leitor de
 * tela e o teclado a encontrarem primeiro.
 */
function LinhaDoAlto({
  topo,
  comVidro,
  larga,
  aoMedir,
  children,
}: {
  topo: number
  comVidro: boolean
  larga: boolean
  aoMedir: (altura: number) => void
  children: ReactNode
}) {
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 5 }}
    >
      {comVidro ? (
        <Vidro tipo="barra" cantos={CANTOS_DO_ALTO} style={StyleSheet.absoluteFill} />
      ) : null}
      <View
        onLayout={(e) =>
          aoMedir(Math.round(e.nativeEvent.layout.height - topo - RITMO.topoDaTela - ESPACO.e4))
        }
        style={{
          width: '100%',
          maxWidth:
            (larga ? LARGURA_MAXIMA_LARGA : LARGURA_MAXIMA_DO_CONTEUDO) + RITMO.margemDaTela * 2,
          alignSelf: 'center',
          paddingTop: topo + RITMO.topoDaTela,
          paddingBottom: ESPACO.e4,
          paddingHorizontal: RITMO.margemDaTela,
        }}
      >
        {children}
      </View>
    </View>
  )
}

/**
 * Cabeçalho compacto da pilha (2.12.16): barra de vidro com a área segura mais 64, que dissolve em
 * 200 ms quando o título sai da tela (instantâneo com "Reduzir movimento"): voltar, o título em uma
 * linha e a ação da tela ("Salvar"), se houver.
 * A altura é mínima: com fonte grande os botões crescem e a barra cresce junto
 * (nada vaza nem é cortado); a 150% ou mais o título sai e fica o essencial.
 */
function CabecalhoCompacto({
  altura,
  topo,
  titulo,
  semVoltar,
  modal,
  acao,
}: {
  altura: number
  topo: number
  titulo: string
  semVoltar: boolean
  modal: boolean
  acao?: ReactNode
}) {
  const { fontScale } = useWindowDimensions()
  // Com fonte grande, voltar e ação já ocupam a linha: o título, espremido, viraria só "…".
  const semTitulo = !!acao && fontScale >= 1.5
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const [entrada] = useState(() => new Animated.Value(reduzirMovimento ? 1 : 0))
  // A animação é um sistema externo (o motor de animação): começa ao montar.
  useEffect(() => {
    if (reduzirMovimento) return
    const a = Animated.timing(entrada, {
      toValue: 1,
      duration: DURACAO.aparecer,
      useNativeDriver: Platform.OS !== 'web',
    })
    a.start()
    return () => a.stop()
  }, [entrada, reduzirMovimento])
  // Animação de entrada, não estado.
  // eslint-disable-next-line no-restricted-syntax
  const dissolver = { opacity: entrada }
  return (
    <Animated.View
      style={[{ position: 'absolute', top: 0, left: 0, right: 0, minHeight: altura }, dissolver]}
    >
      <Vidro tipo="barra" cantos={CANTOS_DO_ALTO} style={{ flex: 1 }}>
        <ProvedorDeSuperficie superficie="cartao">
          <View
            style={{
              flex: 1,
              minHeight: altura - topo,
              marginTop: topo,
              paddingHorizontal: RITMO.margemDaTela,
              paddingVertical: acao ? ESPACO.e2 : 0,
              flexDirection: 'row',
              flexWrap: acao ? 'wrap' : 'nowrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: ESPACO.e8,
              width: '100%',
              maxWidth: LARGURA_MAXIMA_DO_CONTEUDO + RITMO.margemDaTela * 2,
              alignSelf: 'center',
            }}
          >
            {semVoltar ? (
              <View style={{ width: ALTURA.iconeSo }} />
            ) : (
              <BotaoDeSaida modal={modal} aoPressionar={voltar} />
            )}
            {semTitulo ? null : (
              <Texto
                variante="tituloItem"
                numberOfLines={1}
                centralizado
                accessibilityRole="text"
                style={{ flex: 1, minWidth: 0 }}
              >
                {titulo}
              </Texto>
            )}
            {acao ? (
              <View style={{ marginLeft: 'auto' }}>{acao}</View>
            ) : (
              <View style={{ width: ALTURA.iconeSo }} />
            )}
          </View>
        </ProvedorDeSuperficie>
      </Vidro>
    </Animated.View>
  )
}
