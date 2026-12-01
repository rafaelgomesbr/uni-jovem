import { ESPACO } from '@uj/tokens'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'

import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'

import { Botao, BotaoIcone, useDentroDoPar, type PropsDoBotao } from './Botao'
import { FolhaNaTela } from './FolhaNaTela'
import { Texto } from './Texto'

/** O texto visível do botão: o "i" sozinho nem todo idoso reconhece (revisão de uso, 01/12/2026). */
export const TEXTO_DO_POR_QUE = paraTraduzir('Por quê?')

/** A partir desta escala da fonte do sistema o "Por quê?" desce para baixo do botão. */
const ESCALA_DE_FONTE_GRANDE = 1.35

export interface PropsDoBotaoDeInfo {
  /** A explicação, em palavras comuns, que a folha mostra. */
  texto: string
  /** Título da folha: a pergunta sobre o que está sendo explicado. */
  titulo?: string
  /**
   * Nome acessível do "Por quê?". Começa sempre pelo texto visível (WCAG 2.5.3); com dois na mesma
   * tela, cada um precisa dizer de qual botão é.
   */
  rotulo?: string
}

/** O título da folha para o botão desligado: `Por que "Próximo mês" não funciona agora?`. */
export function tituloDoPorQue(tituloDoBotao: string, t: Traduzir): string {
  return t('Por que "{{botao}}" não funciona agora?', { botao: tituloDoBotao })
}

/**
 * O "Por quê?" (cápsula tonal de 48, ícone e texto) que abre uma folha com o motivo. Existe para
 * trocar a linha de texto com cadeado embaixo de um botão desligado, que ocupava espaço e
 * confundia mais do que explicava (pedido do dono, 01/12/2026). Era um "i" sozinho, que nem todo
 * idoso reconhece: agora a pergunta vem escrita. A folha sai pelo "Entendi" (o mesmo que o voltar
 * do Android, o véu e o escape do leitor de tela): um só caminho com palavras, sem "Fechar"
 * repetido (D98).
 */
export function BotaoDeInfo({ texto, titulo, rotulo }: PropsDoBotaoDeInfo) {
  const { t } = useIdioma()
  const [aberta, setAberta] = useState(false)
  return (
    <>
      <BotaoIcone
        icone="info"
        texto={t(TEXTO_DO_POR_QUE)}
        rotulo={rotulo ?? t(TEXTO_DO_POR_QUE)}
        aoPressionar={() => setAberta(true)}
      />
      <FolhaNaTela
        aberta={aberta}
        titulo={titulo ?? t('Por que não funciona agora?')}
        aoFechar={() => setAberta(false)}
        semFecharNoTopo
      >
        <Texto variante="corpo">{texto}</Texto>
        <Botao
          titulo={t('Entendi')}
          tamanho="grande"
          larguraTotal
          aoPressionar={() => setAberta(false)}
        />
      </FolhaNaTela>
    </>
  )
}

/**
 * O `Botao` com o "Por quê?" ao lado quando está desligado com `motivo`: a explicação mora na
 * folha em vez de uma linha embaixo. Mora aqui, e não dentro do `Botao`, porque a folha usa o
 * próprio `Botao` (o "Entendi") e o cabeçalho dela usa o `BotaoIcone`: dentro do `Botao` isso
 * viraria um ciclo de módulos.
 *
 * Ligado, o botão ocupa a largura toda; desligado, cede cerca de 130 (8 de intervalo e a cápsula do
 * "Por quê?") ao lado dele. Dentro do `ParDeBotoes`, passe `larguraMinima` contando esse espaço,
 * para o par virar coluna quando a metade não comportar os dois (o rótulo nunca quebra nem
 * corta). Com fonte grande (1,35 ou mais) o "Por quê?" desce para baixo do botão: lado a lado,
 * a 200%, ele espremia o rótulo do botão.
 */
export function BotaoComInfo(props: PropsDoBotao) {
  const { t } = useIdioma()
  const noPar = useDentroDoPar()
  const { fontScale } = useWindowDimensions()
  const empilhar = fontScale >= ESCALA_DE_FONTE_GRANDE
  const largo = props.larguraTotal ?? noPar
  const motivo = props.desabilitado && !props.carregando ? props.motivo : undefined
  // A mesma árvore ligado ou desligado: o botão não é remontado (nem perde o foco) quando trava.
  return (
    <View
      testID="botao-com-info"
      style={{
        flexDirection: empilhar ? 'column' : 'row',
        alignItems: empilhar ? 'flex-start' : 'center',
        gap: ESPACO.e8,
        alignSelf: largo ? 'stretch' : 'flex-start',
      }}
    >
      <View style={empilhar ? { alignSelf: 'stretch' } : largo ? { flex: 1 } : { flexShrink: 1 }}>
        <Botao {...props} motivoNaInfo />
      </View>
      {motivo ? (
        <BotaoDeInfo
          texto={motivo}
          titulo={tituloDoPorQue(props.titulo, t)}
          rotulo={t('Por quê? {{botao}} não funciona agora', { botao: props.titulo })}
        />
      ) : null}
    </View>
  )
}
