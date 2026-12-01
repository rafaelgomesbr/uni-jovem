import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { paraTraduzir, useIdioma } from '@/i18n'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Texto } from '@/ui/Texto'
import { TextoAnunciado } from '@/ui/TextoAnunciado'
import { useAnunciar } from '@/ui/useAnunciar'

import {
  FRASE_PAROU,
  FRASE_ROLANDO,
  fraseDaOrigemDoRitmo,
  fraseDeComoMarcar,
  fraseDoRitmo,
  ROTULO_MAIS_DEVAGAR,
  ROTULO_MAIS_RAPIDO,
  ROTULO_PARAR,
  ROTULO_ROLAR_SOZINHO,
  tituloDoBotaoDoRitmo,
} from './rotulosDaCifra'
import type { RolagemAutomatica } from './useRolagemAutomatica'

const MOTIVO_SEM_ROLAGEM = paraTraduzir('Abra a cifra na tela da música para ela rolar sozinha.')

/** "Mais devagar" e "Mais rápido": o mesmo par no cartão, na barra e no Modo palco. */
export function BotoesDoRitmo({ rolagem }: { rolagem: RolagemAutomatica }) {
  const { t } = useIdioma()
  return (
    <ParDeBotoes>
      <Botao
        titulo={t(ROTULO_MAIS_DEVAGAR)}
        variante="secundario"
        tamanho="medio"
        desabilitado={rolagem.noMinimo}
        aoPressionar={rolagem.maisDevagar}
      />
      <Botao
        titulo={t(ROTULO_MAIS_RAPIDO)}
        variante="secundario"
        tamanho="medio"
        desabilitado={rolagem.noMaximo}
        aoPressionar={rolagem.maisRapido}
      />
    </ParDeBotoes>
  )
}

/** "Marcar o ritmo": quatro toques no ritmo da música e o andamento sai calculado. */
export function BotaoDoRitmo({ rolagem }: { rolagem: RolagemAutomatica }) {
  const { t } = useIdioma()
  return (
    <Botao
      titulo={tituloDoBotaoDoRitmo(rolagem.toques, rolagem.totalDeToques, t)}
      variante="secundario"
      tamanho="medio"
      larguraTotal
      dica={fraseDeComoMarcar(rolagem.totalDeToques, t)}
      aoPressionar={rolagem.marcarToque}
    />
  )
}

/** Anuncia quando a rolagem começa e quando para: o botão tocado some e o foco não diz nada. */
function useAnunciarARolagem(rolando: boolean) {
  const { t } = useIdioma()
  useAnunciar(t(rolando ? FRASE_ROLANDO : FRASE_PAROU), { soMudancas: true })
}

/**
 * O cartão "Rolar sozinho" do leitor (D100). Parado: o ritmo e de onde ele veio, "Rolar sozinho",
 * "Mais devagar", "Mais rápido" e "Marcar o ritmo". Rolando: a frase de como parar; "Parar" e a
 * velocidade vão para a barra do rodapé (`BarraDaRolagem`), sempre à vista enquanto a cifra desce.
 * Cada controle aparece uma vez só na tela (D98). "Marcar o ritmo" some enquanto rola, como no
 * palco: o cartão está dentro da rolagem da tela, e tocar nele (como em qualquer ponto dela) para
 * a rolagem; o botão faria o contrário do que promete. A barra do rodapé fica fora da rolagem.
 */
export function CartaoRolarSozinho({ rolagem }: { rolagem: RolagemAutomatica }) {
  const { t } = useIdioma()
  useAnunciarARolagem(rolagem.rolando)
  return (
    <Cartao sobrancelha={t(ROTULO_ROLAR_SOZINHO)} opaco intervalo={ESPACO.e12}>
      <View style={{ gap: ESPACO.e4 }}>
        <TextoAnunciado soMudancas variante="tituloItem">
          {fraseDoRitmo(rolagem.ritmo, t)}
        </TextoAnunciado>
        <Texto variante="legenda" cor="textoSuave">
          {fraseDaOrigemDoRitmo(rolagem.origem, t)}
        </Texto>
      </View>
      {rolagem.rolando ? (
        <Texto variante="corpo">{t(FRASE_ROLANDO)}</Texto>
      ) : (
        <>
          <Botao
            titulo={t(ROTULO_ROLAR_SOZINHO)}
            icone="iniciar"
            tamanho="medio"
            larguraTotal
            desabilitado={!rolagem.disponivel}
            motivo={t(MOTIVO_SEM_ROLAGEM)}
            aoPressionar={rolagem.iniciar}
          />
          <BotoesDoRitmo rolagem={rolagem} />
          <BotaoDoRitmo rolagem={rolagem} />
          <Texto variante="legenda" cor="textoSuave">
            {fraseDeComoMarcar(rolagem.totalDeToques, t)}
          </Texto>
        </>
      )}
    </Cartao>
  )
}

/** A barra do rodapé enquanto a cifra rola: a velocidade e "Parar", ao alcance do polegar. */
export function BarraDaRolagem({ rolagem }: { rolagem: RolagemAutomatica }) {
  const { t } = useIdioma()
  return (
    <BarraDeAcao>
      <View style={{ gap: ESPACO.e8 }}>
        <BotoesDoRitmo rolagem={rolagem} />
        <Botao
          titulo={t(ROTULO_PARAR)}
          icone="pausar"
          tamanho="grande"
          larguraTotal
          aoPressionar={rolagem.parar}
        />
      </View>
    </BarraDeAcao>
  )
}

/** No Modo palco: "Rolar sozinho" ou "Parar", no mesmo lugar (um botão que alterna). */
export function BotaoRolarOuParar({ rolagem }: { rolagem: RolagemAutomatica }) {
  const { t } = useIdioma()
  useAnunciarARolagem(rolagem.rolando)
  return (
    <Botao
      titulo={t(rolagem.rolando ? ROTULO_PARAR : ROTULO_ROLAR_SOZINHO)}
      icone={rolagem.rolando ? 'pausar' : 'iniciar'}
      tamanho="medio"
      larguraTotal
      aoPressionar={rolagem.rolando ? rolagem.parar : rolagem.iniciar}
    />
  )
}
