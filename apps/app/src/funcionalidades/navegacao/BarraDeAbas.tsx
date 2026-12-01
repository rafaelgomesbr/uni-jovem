import { BARRA_DE_ABAS, RAIO } from '@uj/tokens'
import { TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui'
import { useEffect } from 'react'
import { Platform, StyleSheet, useWindowDimensions } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma, type Traduzir } from '@/i18n'
import { definirAbaAtiva } from '@/ui/abaAtiva'
import type { NomeDoTraco } from '@/ui/IconeDeTraco'
import { escalaDoRotuloDaBarra, ItemDaBarraDeAbas } from '@/ui/ItemDaBarraDeAbas'
import { PilulaDaAba, RECUO_DA_BARRA } from '@/ui/PilulaDaAba'
import { useTecladoAberto } from '@/ui/teclado'
import { sombra, useTema } from '@/ui/tema'
import { Vidro } from '@/ui/Vidro'
import { soNaWeb } from '@/ui/web'

import { fotoDaConta } from '../perfil/imagens'
import { ABAS, type DefinicaoDaAba } from './abas'

/** Altura da barra: a cápsula de 68 da direção A (D65); o item ocupa o que sobra do recuo. */
export const ALTURA_DA_BARRA = BARRA_DE_ABAS.altura

/** Distância do fim: o maior entre (área segura de baixo - 10) e 12; 24 no iPhone com Face ID (M). */
export function distanciaDaBarra(margemDeBaixo: number): number {
  return Math.max(margemDeBaixo - BARRA_DE_ABAS.descontoDaAreaSegura, BARRA_DE_ABAS.distanciaMinima)
}

/** Quanto a barra ocupa no fim da tela (para o toast e para o fim da rolagem). */
export function espacoDaBarra(margemDeBaixo: number): number {
  return distanciaDaBarra(margemDeBaixo) + ALTURA_DA_BARRA
}

/** Reexportado daqui porque a barra e quem a monta leem o teclado juntos. */
export { useTecladoAberto }

interface PropsDoItem extends Omit<TabTriggerSlotProps, 'ref'> {
  /** O rótulo em português (a chave): a posição da aba é achada por ele, e o texto, traduzido. */
  rotulo: string
  icone: NomeDoTraco | 'avatar'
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
  // O item marcado diz à pílula luminosa onde ela deve estar (um só fundo para as abas e a pilha).
  const posicao = ABAS.findIndex((a) => a.rotulo === rotulo)
  useEffect(() => {
    if (isFocused && posicao >= 0) definirAbaAtiva(posicao)
  }, [isFocused, posicao])
  const texto = t(rotulo)
  // A escala vale para os rótulos escritos de todas as abas, no idioma da tela ("Comunidad" é
  // maior que "Comunidade"): todas encolhem juntas, como antes.
  const escritos = ABAS.map((a) => t(a.rotulo))
  return (
    <ItemDaBarraDeAbas
      rotulo={texto}
      escalaDoRotulo={escalaDoRotuloDaBarra(escritos, ABAS.length, width, fontScale)}
      icone={icone === 'avatar' ? null : icone}
      avatar={
        icone === 'avatar' && conta
          ? { nome: conta.nome, dados: { ...conta.avatar, foto: fotoDaConta(conta) } }
          : null
      }
      ativo={!!isFocused}
      nomeAcessivel={
        icone === 'avatar' && conta
          ? t('{{aba}} de {{nome}}', { aba: texto, nome: conta.nome })
          : texto
      }
      onPress={onPress}
      onLongPress={onLongPress}
    />
  )
}

/**
 * Barra de abas flutuante (seção 2.12.17 e 8.1 da direção A): cápsula de 68 com vidro de 24,
 * raio 34, 16 das laterais e `distanciaDaBarra` do fim, itens de largura igual, a pílula
 * luminosa que desliza e a sombra flutuante. Com
 * "Reduzir transparência", o `Vidro` vira superfície opaca. O `Tabs` do
 * expo-router só acha os gatilhos em `<TabList>` filha direta dele: por isso
 * aqui saem as props da lista e os filhos, e quem monta a lista é o `AbasDoApp`.
 */
export function propsDaBarraFlutuante(margemDeBaixo: number, t: Traduzir, escondida = false) {
  return {
    ...(Platform.OS === 'web'
      ? soNaWeb({ role: 'navigation' })
      : { accessibilityRole: 'tablist' as const }),
    'aria-label': t('Navegação principal'),
    style: {
      position: 'absolute' as const,
      left: BARRA_DE_ABAS.margemLateral,
      right: BARRA_DE_ABAS.margemLateral,
      bottom: distanciaDaBarra(margemDeBaixo),
      flexDirection: 'row' as const,
      height: BARRA_DE_ABAS.altura,
      padding: RECUO_DA_BARRA,
      borderRadius: RAIO.barraFlutuante,
      ...(escondida ? { display: 'none' as const } : {}),
    },
  }
}

/** Fundo de vidro e os quatro gatilhos (filhos diretos da `TabList`). */
export function itensDaBarraFlutuante() {
  return [
    <FundoDaBarra key="vidro" />,
    ...ABAS.map((aba) => (
      <TabTrigger key={aba.rota} name={aba.rota} href={aba.href} asChild>
        <ItemDaBarra rotulo={aba.rotulo} icone={aba.icone} />
      </TabTrigger>
    )),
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
  return [
    <FundoDaBarra key="vidro" />,
    ...ABAS.map((aba) => (
      <ItemDaBarra
        key={aba.rota}
        rotulo={aba.rotulo}
        icone={aba.icone}
        isFocused={aba.rota === abaMarcada}
        onPress={() => aoEscolher(aba)}
      />
    )),
  ]
}

function FundoDaBarra() {
  const { elevacao } = useTema()
  return (
    <>
      <Vidro
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: RAIO.barraFlutuante },
          sombra(elevacao.flutuante),
        ]}
      />
      <PilulaDaAba quantidade={ABAS.length} />
    </>
  )
}
