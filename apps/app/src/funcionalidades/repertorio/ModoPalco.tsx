import { prepararCifra } from '@uj/dominio'
import { BORDA, ESPACO } from '@uj/tokens'
import { useKeepAwake } from 'expo-keep-awake'
import { useRef, useState, type ComponentRef } from 'react'
import {
  ScrollView,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { paraTraduzir, useIdioma } from '@/i18n'
import { usePreferenciasDeAcessibilidade } from '@/ui/acessibilidade'
import { Aviso } from '@/ui/Aviso'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { Texto } from '@/ui/Texto'
import { TextoAnunciado } from '@/ui/TextoAnunciado'
import { useAnunciar } from '@/ui/useAnunciar'
import { ProvedorDeTemaForcado, useTema } from '@/ui/tema'

import { PdfNoPalco, type PdfDoPalco } from '../pdf/PdfNoPalco'
import { CifraNaTela } from './CifraNaTela'
import { BotoesDaLetra, BotoesDoTom } from './ControlesDaCifra'
import { BotaoDoRitmo, BotaoRolarOuParar, BotoesDoRitmo } from './RolarSozinho'
import {
  fraseDeComoTocar,
  fraseDoCapotraste,
  fraseDoRitmo,
  tituloDeVoltarAoTom,
  tituloDoTom,
} from './rotulosDaCifra'
import { proximoPontoDeRolagem } from './rolagem'
import { MOTIVO_PDF_NAO_TRANSPOE } from './TomDoPdf'
import type { AjustesDaCifra } from './useAjustesDaCifra'
import { useRolagemAutomatica, type RolagemAutomatica, type Rolador } from './useRolagemAutomatica'

interface Props {
  titulo: string
  cifra: string | null
  tomOriginal: string | null
  tomDoDia: string | null
  /** "2 de 4": a posição da música no repertório. */
  posicao: number
  total: number
  ajustes: AjustesDaCifra
  aoSair: () => void
  aoAnterior: (() => void) | null
  aoProxima: (() => void) | null
  /** PDF anexado à música (D76): o palco oferece "Abrir PDF" em tela cheia, ao lado da cifra em texto. */
  pdf?: PdfDoPalco | null
  /** A música, para lembrar neste aparelho o ritmo da rolagem dela (D100). */
  musicaId?: string | null
  /** Andamento cadastrado (batidas por minuto): a velocidade de partida de "Rolar sozinho". */
  andamentoBpm?: number | null
}

/**
 * A partir desta escala da fonte do sistema os pares de botões viram coluna (`ParDeBotoes`), e o
 * painel parado com ritmo, tom e letra chegava a 470 pt: num iPhone SE a cifra quase sumia.
 */
const ESCALA_DE_FONTE_GRANDE = 1.35

const TITULO_TOM_E_LETRA = paraTraduzir('Tom e letra')

/** Tela acesa enquanto o palco está aberto: some sozinha ao sair (usa o que já está instalado). */
function ManterTelaAcesa() {
  useKeepAwake('uj-palco')
  return null
}

/**
 * Modo palco (fatia 2 do modo músico, D71): tela cheia escura, sem barra de abas e sem mais nada
 * no caminho. O título, o tom e a letra grande, com os acordes em negrito sobre a sílaba. A
 * rolagem é por botão (subir e descer uma página), pelo dedo ou sozinha, no ritmo da música
 * (D100); o tamanho da letra fica lembrado; anterior e próxima por botão; sair com um toque. A
 * tela não apaga. Funciona sem internet: lê só da cópia guardada no aparelho (ou da lista já
 * aberta). Abre pelo repertório do encontro e pela música na Biblioteca.
 */
export function ModoPalco(props: Props) {
  // O palco é escuro nos dois temas do sistema, de propósito (D100 manteve): no palco a luz é
  // baixa, e uma tela clara ofusca quem toca e brilha para a plateia. O leitor fora do palco segue
  // o tema. AA medido: acorde #FFD166 sobre o palco #07061A 13,87; letra #F5F3FF 18,23.
  return (
    <ProvedorDeTemaForcado nome="escuro">
      <Palco {...props} />
    </ProvedorDeTemaForcado>
  )
}

function Palco({
  titulo,
  cifra,
  tomOriginal,
  tomDoDia,
  posicao,
  total,
  ajustes: a,
  aoSair,
  aoAnterior,
  aoProxima,
  pdf = null,
  musicaId = null,
  andamentoBpm = null,
}: Props) {
  const { t } = useIdioma()
  const { cores } = useTema()
  const margens = useSafeAreaInsets()
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const fonteGrande = useWindowDimensions().fontScale >= ESCALA_DE_FONTE_GRANDE
  const [folhaAberta, setFolhaAberta] = useState(false)
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null)
  // Posição e medidas da rolagem: só lidas ao tocar, então não pedem nova renderização.
  const medidas = useRef({ atual: 0, janela: 0, conteudo: 0 })
  const [rolador] = useState<Rolador>(() => ({
    medidas: () => medidas.current,
    rolarPara: (y, animado) => rolagem.current?.scrollTo({ y, animated: animado }),
  }))
  const sozinha = useRolagemAutomatica({
    musicaId,
    andamentoBpm,
    tamanho: a.palco.tamanho,
    rolador,
  })

  const pronta = prepararCifra(cifra, {
    tomOriginal,
    tomDoDia,
    ajuste: a.ajuste,
    capotraste: a.capotraste,
  })
  // O tom para onde "Voltar" leva: o mesmo cálculo, sem o ajuste pessoal.
  const semAjuste = prepararCifra(cifra, {
    tomOriginal,
    tomDoDia,
    ajuste: 0,
    capotraste: a.capotraste,
  })
  // Só PDF, sem cifra em texto: não há o que transpor nem o que aumentar (o motivo vai escrito).
  const soPdf = pdf !== null && (!cifra || !cifra.trim())
  const sobreOTom = pronta.tomQueSoa
    ? [
        tituloDoTom(pronta, t),
        a.capotraste > 0 ? fraseDoCapotraste(a.capotraste, t) : null,
        fraseDeComoTocar(pronta, a.capotraste, t),
      ]
        .filter(Boolean)
        .join('. ')
    : null

  // Aberto pela música da Biblioteca não há lista: sem "1 de 1" nem Anterior e Próxima desligados.
  const umaSo = total <= 1 && aoAnterior === null && aoProxima === null

  // A mão está no instrumento e o foco do leitor de tela fica no botão tocado: quem troca de música
  // ou de tom ouve o resultado, porque nada na tela se anuncia sozinho.
  useAnunciar(
    umaSo ? titulo : t('{{titulo}}, {{posicao}} de {{total}}', { titulo, posicao, total }),
    {
      soMudancas: true,
    },
  )

  const painel = {
    soPdf,
    a,
    transpoe: pronta.transpoe,
    voltarAo: a.ajuste !== 0 ? tituloDeVoltarAoTom(!!tomDoDia, semAjuste.tomQueSoa, t) : null,
    sozinha,
  }

  function rolar(sentido: 'cima' | 'baixo') {
    // Quem rola com o botão assumiu a rolagem: a automática para.
    sozinha.parar()
    const y = proximoPontoDeRolagem({ ...medidas.current, sentido })
    rolagem.current?.scrollTo({ y, animated: !reduzirMovimento })
  }

  return (
    <View style={{ flex: 1, backgroundColor: cores.palco }}>
      <ManterTelaAcesa />

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: ESPACO.e8,
          paddingTop: margens.top + ESPACO.e8,
          paddingHorizontal: ESPACO.e16,
          paddingBottom: ESPACO.e8,
        }}
      >
        <Botao
          titulo={t('Sair do palco')}
          icone="fechar"
          variante="secundario"
          tamanho="medio"
          aoPressionar={aoSair}
        />
        {umaSo ? null : (
          <Texto variante="meta" cor="textoSuave" tabular accessibilityRole="text">
            {t('{{posicao}} de {{total}}', { posicao, total })}
          </Texto>
        )}
      </View>

      {/* A letra e os botões de rolar lado a lado: a coluna dos botões tem o próprio espaço, então
          nenhum botão fica sobre a letra, qualquer que seja o tamanho dela. */}
      <View style={{ flex: 1, flexDirection: 'row' }}>
        <ScrollView
          ref={rolagem}
          scrollEventThrottle={32}
          onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
            medidas.current.atual = e.nativeEvent.contentOffset.y
          }}
          onLayout={(e: LayoutChangeEvent) => {
            medidas.current.janela = e.nativeEvent.layout.height
          }}
          onContentSizeChange={(_largura, altura) => {
            medidas.current.conteudo = altura
          }}
          // Tocar na cifra (ou arrastar) para a rolagem automática.
          onTouchStart={sozinha.parar}
          onScrollBeginDrag={sozinha.parar}
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{
            gap: ESPACO.e12,
            paddingLeft: ESPACO.e24,
            paddingRight: ESPACO.e8,
            paddingTop: ESPACO.e8,
            paddingBottom: ESPACO.e32,
          }}
        >
          <Texto variante="tituloTela">{titulo}</Texto>
          {sobreOTom ? (
            <TextoAnunciado soMudancas variante="rotulo" cor="textoSuave">
              {sobreOTom}
            </TextoAnunciado>
          ) : null}
          {soPdf || sozinha.rolando ? null : (
            <Texto variante="rotulo" cor="textoSuave">
              {fraseDoRitmo(sozinha.ritmo, t)}
            </Texto>
          )}
          {pdf ? <PdfNoPalco pdf={pdf} titulo={titulo} /> : null}
          {!cifra || !cifra.trim() ? (
            pdf ? null : (
              <Aviso tipo="info" titulo={t('Esta música ainda não tem cifra')}>
                {t('Quem organiza pode cadastrar a cifra na Biblioteca.')}
              </Aviso>
            )
          ) : pronta.transpoe ? (
            <CifraNaTela linhas={pronta.linhas} tamanho={a.palco.tamanho} tetoDaEscala={1.3} />
          ) : (
            <Texto
              variante="leitura"
              maxFontSizeMultiplier={1.3}
              style={{ fontSize: a.palco.tamanho, lineHeight: a.palco.tamanho * 1.45 }}
            >
              {pronta.texto}
            </Texto>
          )}
        </ScrollView>

        {/* Rolar com um toque (a mão está no instrumento): uma página para cima ou para baixo. */}
        <View
          style={{
            justifyContent: 'center',
            gap: ESPACO.e12,
            paddingHorizontal: ESPACO.e8,
          }}
        >
          <BotaoIcone
            icone="subir"
            rotulo={t('Rolar a cifra para cima')}
            lado={48}
            aoPressionar={() => rolar('cima')}
          />
          <BotaoIcone
            icone="descer"
            rotulo={t('Rolar a cifra para baixo')}
            lado={48}
            aoPressionar={() => rolar('baixo')}
          />
        </View>
      </View>

      <View
        testID="painel-do-palco"
        style={{
          gap: ESPACO.e8,
          paddingTop: ESPACO.e12,
          paddingHorizontal: ESPACO.e16,
          paddingBottom: margens.bottom + ESPACO.e12,
          borderTopWidth: BORDA.fina,
          borderTopColor: cores.superficieBorda,
        }}
      >
        {umaSo ? null : (
          <View style={{ flexDirection: 'row', gap: ESPACO.e8 }}>
            <View style={{ flex: 1 }}>
              <Botao
                titulo={t('Anterior')}
                variante="secundario"
                tamanho="alto"
                larguraTotal
                rotuloAcessivel={t('Música anterior')}
                desabilitado={aoAnterior === null}
                aoPressionar={() => aoAnterior?.()}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Botao
                titulo={t('Próxima')}
                tamanho="alto"
                larguraTotal
                rotuloAcessivel={t('Próxima música')}
                desabilitado={aoProxima === null}
                aoPressionar={() => aoProxima?.()}
              />
            </View>
          </View>
        )}
        {soPdf ? (
          <Texto variante="legenda" cor="textoSuave">
            {t(MOTIVO_PDF_NAO_TRANSPOE)}
          </Texto>
        ) : null}
        {/* Rolando: só o que serve com a mão no instrumento (a velocidade). Parado: o ritmo, o tom
            e a letra (com fonte grande, numa folha). Cada controle aparece uma vez só (D98). */}
        {sozinha.rolando ? (
          <>
            <TextoAnunciado soMudancas variante="rotulo" cor="textoSuave" centralizado>
              {fraseDoRitmo(sozinha.ritmo, t)}
            </TextoAnunciado>
            <BotoesDoRitmo rolagem={sozinha} />
          </>
        ) : fonteGrande ? (
          soPdf ? null : (
            <Botao
              titulo={t(TITULO_TOM_E_LETRA)}
              variante="secundario"
              tamanho="medio"
              larguraTotal
              aoPressionar={() => setFolhaAberta(true)}
            />
          )
        ) : (
          <PainelParado {...painel} />
        )}
        {/* "Rolar sozinho" e "Parar" são o MESMO botão, sempre na última linha e na largura toda:
            o painel fica preso embaixo, então o segundo toque cai no mesmo lugar do primeiro
            (antes o painel encolhia ao rolar e o segundo toque caía em "Anterior"). Montado
            sempre no mesmo ponto da árvore, o foco do leitor de tela fica nele na troca. */}
        {soPdf ? null : <BotaoRolarOuParar rolagem={sozinha} />}
      </View>

      {fonteGrande ? (
        <FolhaNaTela
          aberta={folhaAberta}
          titulo={t(TITULO_TOM_E_LETRA)}
          aoFechar={() => setFolhaAberta(false)}
        >
          {/* O tom e o ritmo escritos aqui também: a folha cobre a cifra, e quem mexe precisa ver
              o resultado sem fechar. */}
          {soPdf ? null : (
            <Texto variante="rotulo" cor="textoSuave">
              {[sobreOTom, fraseDoRitmo(sozinha.ritmo, t)].filter(Boolean).join('. ')}
            </Texto>
          )}
          <PainelParado {...painel} />
        </FolhaNaTela>
      ) : null}
    </View>
  )
}

/** Os controles do palco parado: marcar o ritmo, o tom e o tamanho da letra. */
function PainelParado({
  soPdf,
  a,
  transpoe,
  voltarAo,
  sozinha,
}: {
  soPdf: boolean
  a: AjustesDaCifra
  transpoe: boolean
  voltarAo: string | null
  sozinha: RolagemAutomatica
}) {
  return (
    <>
      {soPdf ? null : <BotaoDoRitmo rolagem={sozinha} />}
      {voltarAo ? (
        <Botao
          titulo={voltarAo}
          variante="terciario"
          tamanho="medio"
          larguraTotal
          aoPressionar={a.voltarAoTomDoDia}
        />
      ) : null}
      <BotoesDoTom desabilitado={!transpoe} aoDescer={a.descerMeioTom} aoSubir={a.subirMeioTom} />
      <BotoesDaLetra
        desabilitado={soPdf}
        noMinimo={a.palco.noMinimo}
        noMaximo={a.palco.noMaximo}
        aoMenor={a.palco.menor}
        aoMaior={a.palco.maior}
      />
    </>
  )
}
