import { ESPACO, LADO_DO_SOL, LARGURA_DA_COLUNA_DE_ACESSO, RAIO, RITMO } from '@uj/tokens'
import { useRef, type ReactNode, type Ref } from 'react'
import { ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { NOME_DO_APP } from '@/constantes'
import { useIdioma } from '@/i18n'
import type { NoDeTexto, NoDeView } from '@/ui/foco'
import { ALVO } from '@/ui/medidas'
import type { MedidasDoAcesso } from '@/ui/medidasDoAcesso'
import { Sol } from '@/ui/Sol'
import { ProvedorDeSuperficie } from '@/ui/tema'
import { Texto } from '@/ui/Texto'
import { Vidro } from '@/ui/Vidro'
import { soNaWeb } from '@/ui/web'

interface PropsDoPalco {
  medidas: MedidasDoAcesso
  /** O que fica no alto, dos dois lados: a marca ou o voltar, e o idioma. */
  aEsquerda: ReactNode
  aDireita?: ReactNode
  /** Avisos acima da saudação (sem internet, alterações descartadas). */
  avisos?: ReactNode
  /** Conta ao céu onde o cartão começou: o sol nasce atrás dele. */
  aoMedirCartao: (topo: number) => void
  refDoTitulo: Ref<NoDeTexto>
  /** Dentro do vidro. */
  children: ReactNode
  /** Abaixo do vidro: os links. */
  depois?: ReactNode
  /** Versão C (D142): sem título próprio, o nome do app com o que ele faz embaixo. */
  titulo?: string
}

/**
 * O desenho da entrada no "Amanhecer" (D119), o mesmo para os acessos e para o e-mail e a senha: a
 * saudação no alto, o sol nascendo atrás do cartão de vidro e os links embaixo. Como as duas
 * camadas têm a mesma geometria, trocar de uma para a outra não tira nada do lugar.
 */
export function PalcoDaEntrada({
  medidas,
  aEsquerda,
  aDireita,
  avisos,
  aoMedirCartao,
  refDoTitulo,
  children,
  depois,
  titulo,
}: PropsDoPalco) {
  const { t } = useIdioma()
  const margens = useSafeAreaInsets()
  const caixa = useRef<NoDeView>(null)
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: 'center',
        paddingTop: margens.top + RITMO.topoDaTela,
        paddingBottom: margens.bottom + ESPACO.e24,
      }}
    >
      <View
        style={{
          width: '100%',
          maxWidth: LARGURA_DA_COLUNA_DE_ACESSO + RITMO.margemDaTela * 2,
          paddingHorizontal: RITMO.margemDaTela,
        }}
      >
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: ALVO,
          }}
        >
          {aEsquerda}
          {aDireita}
        </View>
        {avisos}
        {medidas.tituloVisivel ? (
          <>
            <Texto
              variante="display"
              nivel={1}
              ref={refDoTitulo}
              style={{ marginTop: ESPACO.e16 }}
              {...soNaWeb({ tabIndex: -1 })}
            >
              {titulo ?? NOME_DO_APP}
            </Texto>
            {titulo ? null : (
              <Texto variante="corpo" cor="textoSuave" style={{ marginTop: ESPACO.e8 }}>
                {t('A programação da sua igreja e a sua parte nela.')}
              </Texto>
            )}
          </>
        ) : null}
        <View
          ref={caixa}
          collapsable={false}
          onLayout={() =>
            // Na web, o painel que saiu de cena mede zero: só conta o que está à vista.
            caixa.current?.measureInWindow((_x, y, _l, altura) => {
              if (altura > 0) aoMedirCartao(y)
            })
          }
          style={{ marginTop: medidas.folgaDoSol }}
        >
          <ProvedorDeSuperficie superficie="cartao">
            <Vidro tipo="cartao" raio={RAIO.vidro} style={{ padding: ESPACO.e20 }}>
              {children}
            </Vidro>
          </ProvedorDeSuperficie>
        </View>
        {depois ? <View style={{ marginTop: ESPACO.e8 }}>{depois}</View> : null}
      </View>
    </ScrollView>
  )
}

/**
 * O sol do ícone e o nome do app, no canto: quem abre pela primeira vez sabe onde está. Quando o
 * título já é o nome (D142), fica só o sol, para o nome não aparecer duas vezes.
 */
export function MarcaDaEntrada({ semNome = false }: { semNome?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
      <Sol pose="pleno" lado={LADO_DO_SOL.mini} />
      {semNome ? null : <Texto variante="tituloItem">{NOME_DO_APP}</Texto>}
    </View>
  )
}
