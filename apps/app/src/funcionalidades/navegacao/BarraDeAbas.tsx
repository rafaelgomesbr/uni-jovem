import { BARRA_DE_ABAS, RAIO } from '@uj/tokens'
import { useSegments } from 'expo-router'
import { TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import { useState } from 'react'
import { Platform, StyleSheet, useWindowDimensions } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma, type Traduzir } from '@/i18n'
import { BotaoNovo } from '@/ui/BotaoNovo'
import { Gota } from '@/ui/Gota'
import type { NomeDoTraco } from '@/ui/IconeDeTraco'
import {
  encolhimentoDoRotuloNaWeb,
  escalaDoRotuloDaBarra,
  ItemDaBarraDeAbas,
} from '@/ui/ItemDaBarraDeAbas'
import { useTecladoAberto } from '@/ui/teclado'
import { Vidro } from '@/ui/Vidro'
import { soNaWeb } from '@/ui/web'

import { ABAS, type DefinicaoDaAba } from './abas'
import { FolhaOQueFazer, useAcoesDoNovo } from './OQueFazer'
import { abaDosSegmentos } from './rotasDaBarra'

/** Altura da cápsula. */
export const ALTURA_DA_BARRA = BARRA_DE_ABAS.altura

/** Distância do fim: o maior entre (área segura de baixo menos 10) e 16; 24 no iPhone com Face ID. */
export function distanciaDaBarra(margemDeBaixo: number): number {
  return Math.max(margemDeBaixo - BARRA_DE_ABAS.descontoDaAreaSegura, BARRA_DE_ABAS.distanciaMinima)
}

/** Quanto a barra ocupa no fim da tela (para o toast e para o fim da rolagem). */
export function espacoDaBarra(margemDeBaixo: number): number {
  return distanciaDaBarra(margemDeBaixo) + ALTURA_DA_BARRA
}

/** Largura da cápsula: a tela menos 16 de cada lado, até 480 (na web estreita não vira uma faixa). */
export function larguraDaBarra(larguraDaTela: number): number {
  return Math.min(larguraDaTela - 2 * BARRA_DE_ABAS.margemLateral, BARRA_DE_ABAS.larguraMaxima)
}

/** Reexportado daqui porque a barra e quem a monta leem o teclado juntos. */
export { useTecladoAberto }

interface PropsDoItem extends Omit<TabTriggerSlotProps, 'ref'> {
  /** O rótulo em português (a chave): a posição da aba é achada por ele, e o texto, traduzido. */
  rotulo: string
  icone: NomeDoTraco
}

/**
 * Item com a sessão (o desenho está em `ui/ItemDaBarraDeAbas`). O `ref` que
 * o TabTrigger repassa é descartado de propósito: o tipo dele não casa com o
 * do Pressable e nada aqui precisa do nó.
 */
function ItemDaBarra({ rotulo, icone, isFocused, onPress, onLongPress }: PropsDoItem) {
  const { conta } = useSessao()
  const { t } = useIdioma()
  const { width, fontScale } = useWindowDimensions()
  const texto = t(rotulo)
  // A escala vale para os rótulos escritos de todas as abas, no idioma da tela ("Comunidad" é
  // maior que "Comunidade"): todas encolhem juntas, como antes.
  const escritos = ABAS.map((a) => t(a.rotulo))
  return (
    <ItemDaBarraDeAbas
      rotulo={texto}
      escalaDoRotulo={escalaDoRotuloDaBarra(escritos, ABAS.length, width, fontScale)}
      encolherNaWeb={encolhimentoDoRotuloNaWeb(escritos, ABAS.length, width)}
      icone={icone}
      ativo={!!isFocused}
      nomeAcessivel={
        rotulo === 'Perfil' && conta
          ? t('{{aba}} de {{nome}}', { aba: texto, nome: conta.nome })
          : texto
      }
      onPress={onPress}
      onLongPress={onLongPress}
    />
  )
}

/**
 * Barra de abas (D119): cápsula de vidro que flutua a 16 das bordas, com a gota que escorre de uma
 * aba a outra. Sem desfoque (Android, "Reduzir transparência"), é opaca. O `Tabs` do expo-router
 * só acha os gatilhos em `<TabList>` filha direta dele: por isso aqui saem as props da lista e os
 * filhos, e quem monta a lista é o `AbasDoApp`.
 */
export function propsDaBarra(
  margemDeBaixo: number,
  larguraDaTela: number,
  t: Traduzir,
  escondida = false,
) {
  const largura = larguraDaBarra(larguraDaTela)
  return {
    ...(Platform.OS === 'web'
      ? soNaWeb({ role: 'navigation' })
      : { accessibilityRole: 'tablist' as const }),
    'aria-label': t('Navegação principal'),
    style: {
      position: 'absolute' as const,
      left: (larguraDaTela - largura) / 2,
      width: largura,
      bottom: distanciaDaBarra(margemDeBaixo),
      flexDirection: 'row' as const,
      alignItems: 'center' as const,
      height: ALTURA_DA_BARRA,
      padding: BARRA_DE_ABAS.preenchimento,
      ...(escondida ? { display: 'none' as const } : {}),
    },
  }
}

/** As abas antes do Novo (Início e Agenda); as outras duas vêm depois dele. */
const ANTES_DO_NOVO = 2

/**
 * O botão Novo (D126) com a folha "O que você quer fazer?". Sem nenhuma ação possível (sem
 * comunidade ou só para consulta), não aparece e as quatro abas ocupam a barra inteira: o lugar
 * vazio no meio parecia um defeito (pedido do dono, 14/12/2026).
 */
function NovoDaBarra() {
  const { t } = useIdioma()
  const [aberta, setAberta] = useState(false)
  const acoes = useAcoesDoNovo()
  if (!acoes.length) return null
  return (
    <>
      <BotaoNovo
        rotulo={t('Novo')}
        nomeAcessivel={t('Novo: o que você quer fazer?')}
        aoPressionar={() => setAberta(true)}
      />
      <FolhaOQueFazer aberta={aberta} aoFechar={() => setAberta(false)} />
    </>
  )
}

/** O fundo, os quatro gatilhos e o Novo no meio (filhos diretos da `TabList`). */
export function itensDaBarra() {
  const gatilhos = ABAS.map((aba) => (
    <TabTrigger key={aba.rota} name={aba.rota} href={aba.href} asChild>
      <ItemDaBarra rotulo={aba.rotulo} icone={aba.icone} />
    </TabTrigger>
  ))
  return [
    <FundoDasAbas key="fundo" />,
    ...gatilhos.slice(0, ANTES_DO_NOVO),
    <NovoDaBarra key="novo" />,
    ...gatilhos.slice(ANTES_DO_NOVO),
  ]
}

/**
 * Os mesmos itens fora do `Tabs`, para a barra das telas empilhadas: não há
 * `TabTrigger` ali, então quem diz a aba marcada (a última aberta) e o que
 * fazer ao tocar é a `BarraDaPilha`.
 */
export function itensDaBarraNaPilha(
  abaMarcada: DefinicaoDaAba['rota'],
  aoEscolher: (aba: DefinicaoDaAba) => void,
) {
  const itens = ABAS.map((aba) => (
    <ItemDaBarra
      key={aba.rota}
      rotulo={aba.rotulo}
      icone={aba.icone}
      isFocused={aba.rota === abaMarcada}
      onPress={() => aoEscolher(aba)}
    />
  ))
  return [
    <FundoDaBarra key="fundo" ativa={abaMarcada} />,
    ...itens.slice(0, ANTES_DO_NOVO),
    <NovoDaBarra key="novo" />,
    ...itens.slice(ANTES_DO_NOVO),
  ]
}

/** Onde a gota fica atrás da aba `posicao` (0 a 3), pulando o espaço do Novo quando ele está lá. */
export function posicaoDaGota(posicao: number, larguraDaTela: number, comNovo = true) {
  const { preenchimento } = BARRA_DE_ABAS
  const larguraDoNovo = comNovo ? BARRA_DE_ABAS.larguraDoNovo : 0
  const larguraDoItem =
    (larguraDaBarra(larguraDaTela) - 2 * preenchimento - larguraDoNovo) / ABAS.length
  return {
    x: preenchimento + posicao * larguraDoItem + (posicao >= ANTES_DO_NOVO ? larguraDoNovo : 0),
    largura: larguraDoItem,
  }
}

/** Nas abas, quem está aberta sai da rota; com outra tela por cima, vale a última. */
function FundoDasAbas() {
  const aberta = abaDosSegmentos(useSegments())
  const [ultima, setUltima] = useState<DefinicaoDaAba['rota']>(aberta ?? 'index')
  if (aberta !== null && aberta !== ultima) setUltima(aberta)
  return <FundoDaBarra ativa={aberta ?? ultima} />
}

/** O vidro da cápsula e a gota atrás da aba aberta. */
function FundoDaBarra({ ativa }: { ativa: DefinicaoDaAba['rota'] }) {
  const { width } = useWindowDimensions()
  const comNovo = useAcoesDoNovo().length > 0
  const { altura, preenchimento } = BARRA_DE_ABAS
  const { x, largura } = posicaoDaGota(
    ABAS.findIndex((a) => a.rota === ativa),
    width,
    comNovo,
  )
  return (
    <>
      <Vidro tipo="barra" raio={RAIO.barra} style={StyleSheet.absoluteFill} />
      <Gota
        raio={RAIO.aba}
        alvo={{ x, y: preenchimento, largura, altura: altura - 2 * preenchimento }}
      />
    </>
  )
}
