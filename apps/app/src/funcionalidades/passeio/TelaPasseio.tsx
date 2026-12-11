import { CURVAS, ESPACO, RAIO, RITMO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { LARGURA_MAXIMA_DO_CONTEUDO } from '@/constantes'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { usePreferenciasDeAcessibilidade } from '@/ui/acessibilidade'
import { Botao } from '@/ui/Botao'
import { Ceu, ContextoDoCeu } from '@/ui/Ceu'
import { useFecharComEsc } from '@/ui/fecharComEsc'
import { focar, type NoDeTexto, type NoDeView } from '@/ui/foco'
import { EntradaEmCascata } from '@/ui/primitivasDeMovimento'
import { useTema } from '@/ui/tema'
import { Texto } from '@/ui/Texto'
import { soNaWeb } from '@/ui/web'
import { primeiroNome } from '@/utilidades/formatos'
import { parametro } from '@/utilidades/parametros'

import { usePodeEmAlgumMinisterio } from '../comunidade/permissoes'
import {
  ALTURA_DA_BARRA,
  distanciaDaBarra,
  itensDaBarraNaPilha,
  larguraDaBarra,
  propsDaBarra,
} from '../navegacao/BarraDeAbas'
import { barraFlutuanteNaJanela } from '../navegacao/rotasDaBarra'
import { Balao } from './Balao'
import { InicioDeExemplo } from './InicioDeExemplo'
import { LuzDoPasseio } from './LuzDoPasseio'
import {
  alturaDoSolNaParada,
  ESPERA_DEPOIS_DE_EXPERIMENTAR,
  folgaDaLuz,
  PASSOS,
  rolagemParaOAlvo,
  SOL_DAS_BOAS_VINDAS,
  topoDoBalao,
  usePasseioVisto,
  type AlvoDoPasseio,
  type Retangulo,
} from './regras'

type Fase = 'boasVindas' | 'fim' | number

/** Largura máxima do balão: na web larga ele não vira uma faixa. */
const LARGURA_DO_BALAO = 480

/**
 * Rota `/passeio` (D119): as boas-vindas com o sol baixo, as paradas com a luz andando de uma a
 * outra e o fim com o sol inteiro. Sai a qualquer momento: "Agora não", "Pular", Esc ou o voltar do
 * Android. Nada daqui chama a API.
 */
export function TelaPasseio() {
  const { t } = useIdioma()
  const { cores } = useTema()
  const { conta } = useSessao()
  const revendo = parametro(useLocalSearchParams<{ rever?: string }>().rever) === '1'
  const { marcarComoVisto } = usePasseioVisto()
  const organiza = usePodeEmAlgumMinisterio()('evento', 'publicar')
  const papel = organiza ? 'lider' : 'membro'
  const { width } = useWindowDimensions()
  const comBarra = barraFlutuanteNaJanela(Platform.OS === 'web', width)
  const paradas = PASSOS[papel].filter((p) => comBarra || p.alvo !== 'barra')

  const [fase, setFase] = useState<Fase>('boasVindas')
  const [pulso, setPulso] = useState(0)
  const nome = primeiroNome(conta?.nome)

  function sair() {
    marcarComoVisto()
    if (router.canGoBack()) router.back()
    else router.replace('/')
  }
  function irPara(parada: number) {
    if (parada < paradas.length) {
      setFase(parada)
      return
    }
    setFase('fim')
    setPulso((n) => n + 1)
  }

  useFecharComEsc(true, sair)
  // O voltar do Android é um sistema externo: aqui ele sai do passeio, e conta como visto.
  const sairDeAgora = useRef(sair)
  useEffect(() => {
    sairDeAgora.current = sair
  })
  useEffect(() => {
    // O navegador tem o próprio voltar; o BackHandler só existe no celular.
    if (Platform.OS === 'web') return
    const ouvinte = BackHandler.addEventListener('hardwareBackPress', () => {
      sairDeAgora.current()
      return true
    })
    return () => ouvinte.remove()
  }, [])

  return (
    <View style={{ flex: 1, overflow: 'hidden', backgroundColor: cores.fundo }}>
      {typeof fase === 'number' ? (
        <Paradas
          parada={fase}
          papel={papel}
          paradas={paradas}
          pulso={pulso}
          aoPulsar={() => setPulso((n) => n + 1)}
          aoAvancar={() => irPara(fase + 1)}
          aoPular={sair}
        />
      ) : fase === 'fim' ? (
        <>
          <Ceu sol={1} palco pulso={pulso} />
          <Palco
            chave="fim"
            titulo={nome ? t('Pronto, {{nome}}', { nome }) : t('Pronto')}
            texto={t('O app é seu. Se quiser rever o passeio, ele fica no Perfil.')}
          >
            <Botao
              titulo={revendo ? t('Voltar ao Perfil') : t('Ir para o Início')}
              tamanho="grande"
              larguraTotal
              aoPressionar={sair}
            />
          </Palco>
        </>
      ) : (
        <>
          <Ceu sol={SOL_DAS_BOAS_VINDAS} palco />
          <Palco
            chave="boasVindas"
            titulo={nome ? t('Olá, {{nome}}', { nome }) : t('Olá')}
            texto={t('Em um minuto você conhece o app. É só um passeio: nada é enviado.')}
          >
            <Botao
              titulo={t('Começar')}
              tamanho="grande"
              larguraTotal
              aoPressionar={() => irPara(0)}
            />
            <Botao
              titulo={t('Agora não')}
              variante="secundario"
              tamanho="grande"
              larguraTotal
              aoPressionar={sair}
            />
          </Palco>
        </>
      )}
    </View>
  )
}

/** Boas-vindas e fim: o sol grande em cima, o texto e os botões embaixo. */
function Palco({
  chave,
  titulo,
  texto,
  children,
}: {
  chave: string
  titulo: string
  texto: string
  children: ReactNode
}) {
  const margens = useSafeAreaInsets()
  const refDoTitulo = useRef<NoDeTexto>(null)
  useEffect(() => focar(refDoTitulo), [chave])
  return (
    // Rola quando a fonte grande não deixa tudo caber; o texto continua embaixo quando cabe.
    <ScrollView
      style={StyleSheet.absoluteFill}
      contentContainerStyle={{
        flexGrow: 1,
        justifyContent: 'flex-end',
        alignSelf: 'center',
        width: '100%',
        maxWidth: LARGURA_DO_BALAO,
        paddingHorizontal: ESPACO.e24,
        paddingTop: margens.top + ESPACO.e24,
        paddingBottom: margens.bottom + ESPACO.e32,
      }}
    >
      <EntradaEmCascata key={chave} ordem={0}>
        <View style={{ gap: ESPACO.e12 }}>
          <Texto variante="palco" nivel={1} ref={refDoTitulo} {...soNaWeb({ tabIndex: -1 })}>
            {titulo}
          </Texto>
          <Texto variante="leitura" cor="textoSuave" style={{ marginBottom: ESPACO.e20 }}>
            {texto}
          </Texto>
          {children}
        </View>
      </EntradaEmCascata>
    </ScrollView>
  )
}

/** O Início de exemplo, a luz e o balão. */
function Paradas({
  parada,
  papel,
  paradas,
  pulso,
  aoPulsar,
  aoAvancar,
  aoPular,
}: {
  parada: number
  papel: keyof typeof PASSOS
  paradas: (typeof PASSOS)['lider']
  pulso: number
  aoPulsar: () => void
  aoAvancar: () => void
  aoPular: () => void
}) {
  const { t } = useIdioma()
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const margens = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const [agora] = useState(() => new Date())
  const [ancora, setAncora] = useState<number | null>(null)
  const [ceu] = useState(() => ({ ancorar: (topo: number) => setAncora(Math.round(topo)) }))
  const [experimentou, setExperimentou] = useState(false)
  const [alturaDoBalao, setAlturaDoBalao] = useState(0)
  const [alvos, setAlvos] = useState<Partial<Record<AlvoDoPasseio, Retangulo>>>({})

  const conteudo = useRef<NoDeView>(null)
  const destaque = useRef<NoDeView>(null)
  const experimentar = useRef<NoDeView>(null)
  const semana = useRef<NoDeView>(null)
  const refDoTitulo = useRef<NoDeTexto>(null)

  const passo = paradas[parada]!
  const total = paradas.length

  /** As medidas são em relação ao conteúdo: a rolagem entra na conta depois, sem medir de novo. */
  function medir() {
    const base = conteudo.current
    if (!base) return
    const lugares: [AlvoDoPasseio, RefObject<NoDeView | null>][] = [
      ['destaque', destaque],
      ['experimentar', experimentar],
      ['semana', semana],
    ]
    for (const [nome, ref] of lugares) {
      ref.current?.measureLayout(base, (x, y, largura, altura) => {
        setAlvos((atual) => {
          const antes = atual[nome]
          const igual =
            antes?.x === x && antes.y === y && antes.largura === largura && antes.altura === altura
          return igual ? atual : { ...atual, [nome]: { x, y, largura, altura } }
        })
      })
    }
  }

  const larguraDaCapsula = larguraDaBarra(width)
  const daBarra: Retangulo = {
    x: (width - larguraDaCapsula) / 2,
    y: height - distanciaDaBarra(margens.bottom) - ALTURA_DA_BARRA,
    largura: larguraDaCapsula,
    altura: ALTURA_DA_BARRA,
  }
  const naBarra = passo.alvo === 'barra'
  const alvo = naBarra ? daBarra : alvos[passo.alvo]
  const espaco = { alturaDoBalao, alturaDaTela: height, topoSeguro: margens.top }
  // Na barra a tela fica onde estava: a barra não rola.
  const semanaMedida = alvos.semana
  const rolagem = naBarra
    ? semanaMedida
      ? rolagemParaOAlvo({ alvo: semanaMedida, ...espaco })
      : 0
    : alvo
      ? rolagemParaOAlvo({ alvo, ...espaco })
      : 0
  const folga = folgaDaLuz(passo.alvo)
  const luz: Retangulo | null = alvo
    ? {
        x: alvo.x - folga,
        y: alvo.y - (naBarra ? 0 : rolagem) - folga,
        largura: alvo.largura + 2 * folga,
        altura: alvo.altura + 2 * folga,
      }
    : null
  const topo = luz ? topoDoBalao({ luz, ...espaco }) : height / 2

  const subida = useSharedValue(0)
  const yDoBalao = useSharedValue(topo)
  const jaApareceu = useRef(false)
  const medido = luz !== null && alturaDoBalao > 0
  // O motor de animação é um sistema externo: leva a tela e o balão até a parada.
  useEffect(() => {
    const ir = (v: number) =>
      reduzirMovimento || !jaApareceu.current
        ? v
        : withTiming(v, {
            duration: 500,
            easing: Easing.bezier(...CURVAS.entra),
            reduceMotion: ReduceMotion.Never,
          })
    subida.set(ir(rolagem))
    yDoBalao.set(ir(topo))
    if (medido) jaApareceu.current = true
  }, [rolagem, topo, medido, reduzirMovimento, subida, yDoBalao])
  const doConteudo = useAnimatedStyle(() => ({ transform: [{ translateY: -subida.value }] }))
  const doBalao = useAnimatedStyle(() => ({ transform: [{ translateY: yDoBalao.value }] }))

  useEffect(() => focar(refDoTitulo), [parada])

  // Depois de experimentar, um tempo para ver o que aconteceu, e o passeio segue.
  const avancar = useRef(aoAvancar)
  useEffect(() => {
    avancar.current = aoAvancar
  })
  const esperando = experimentou && passo.experimentar === true
  useEffect(() => {
    if (!esperando) return
    const espera = setTimeout(() => avancar.current(), ESPERA_DEPOIS_DE_EXPERIMENTAR)
    return () => clearTimeout(espera)
  }, [esperando])

  return (
    <>
      <Ceu
        sol={alturaDoSolNaParada(parada, total)}
        ancora={ancora}
        rolagem={subida}
        pulso={pulso}
      />
      {/* O exemplo é cenário: não recebe toque nem leitor de tela. O balão diz tudo em palavras. */}
      <View
        pointerEvents="none"
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={StyleSheet.absoluteFill}
        {...soNaWeb({ inert: true })}
      >
        <ContextoDoCeu.Provider value={ceu}>
          <Animated.View style={doConteudo}>
            <View ref={conteudo} collapsable={false} onLayout={medir} style={{ width: '100%' }}>
              <View
                onLayout={medir}
                style={{
                  alignSelf: 'center',
                  width: '100%',
                  maxWidth: LARGURA_MAXIMA_DO_CONTEUDO,
                  paddingHorizontal: RITMO.margemDaTela,
                  paddingTop: margens.top + RITMO.topoDaTela,
                  paddingBottom: ESPACO.e40,
                }}
              >
                <InicioDeExemplo
                  papel={papel}
                  agora={agora}
                  experimentou={experimentou}
                  refDoDestaque={destaque}
                  refDeExperimentar={experimentar}
                  refDaSemana={semana}
                />
              </View>
            </View>
          </Animated.View>
        </ContextoDoCeu.Provider>
        {barraFlutuanteNaJanela(Platform.OS === 'web', width) ? (
          <View style={propsDaBarra(margens.bottom, width, t).style}>
            {itensDaBarraNaPilha('index', () => undefined)}
          </View>
        ) : null}
      </View>

      {luz ? <LuzDoPasseio luz={luz} raio={(naBarra ? RAIO.barra : RAIO.vidro) + folga} /> : null}
      {luz && passo.experimentar && !experimentou ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            papel === 'lider' ? t('Lembrar {{nome}}', { nome: 'Davi' }) : t('Aceitar')
          }
          accessibilityHint={t('É só um exemplo: nada é enviado.')}
          onPress={() => {
            setExperimentou(true)
            aoPulsar()
          }}
          style={{
            position: 'absolute',
            left: luz.x,
            top: luz.y,
            width: luz.largura,
            height: luz.altura,
          }}
        />
      ) : null}
      <Animated.View
        onLayout={(e: LayoutChangeEvent) => setAlturaDoBalao(e.nativeEvent.layout.height)}
        style={[
          {
            position: 'absolute',
            top: 0,
            left: Math.max(ESPACO.e16, (width - LARGURA_DO_BALAO) / 2),
            width: Math.min(width - 2 * ESPACO.e16, LARGURA_DO_BALAO),
          },
          doBalao,
        ]}
      >
        <Balao
          parada={parada}
          total={total}
          titulo={t(passo.titulo)}
          texto={t(passo.texto)}
          refDoTitulo={refDoTitulo}
          aoPular={aoPular}
          aoAvancar={aoAvancar}
        />
      </Animated.View>
    </>
  )
}
