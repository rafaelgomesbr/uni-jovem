import { useId } from 'react'

import { useIdioma } from '@/i18n'

import { BlocoDoCampo } from './Campo'
import { itensDoSeletor, valorEscolhido } from './escolha'
import type { Opcao } from './ListaDeOpcoes'
import { SeletorNativo } from './SeletorNativo'
import { useAnunciar } from './useAnunciar'

export interface PropsDoCampoDeEscolha<T extends string> {
  /** Rótulo do campo, acima da caixa ("Ministério", "Mês"). Também é o nome para o leitor de tela. */
  rotulo: string
  /**
   * As opções, na ordem do menu. O seletor do sistema só mostra o rótulo: a `descricao` da opção
   * escolhida aparece embaixo do campo (quando não há `ajuda`), e as `desabilitada` não entram no
   * menu (o motivo, se importa, vai num texto perto do campo, por conta de quem usa).
   */
  opcoes: readonly Opcao<T>[]
  /** `null`: nada escolhido ainda; o menu começa em "Escolha..." (`textoVazio`). */
  valor: T | null
  aoMudar: (valor: T) => void
  /** O texto da linha vazia enquanto nada foi escolhido. Padrão: "Escolha...". */
  textoVazio?: string
  ajuda?: string | undefined
  erro?: string | null | undefined
  /** Frase viva embaixo da caixa (um ajuste que o app fez sozinho, como o dia trocado). */
  apoio?: string | null | undefined
  opcional?: boolean
  desabilitado?: boolean
}

/**
 * Campo de escolha (seleção única) com o seletor do próprio aparelho (pedido do dono, 01/12/2026:
 * "imagina um app com 100 pessoas"). Rótulo acima, como os outros campos; embaixo, o menu do
 * sistema: no iOS o `Picker` do SwiftUI em estilo menu, no Android o menu suspenso do Material 3,
 * na web o `<select>` do navegador (`CampoDeEscolha.web.tsx`). O menu do sistema rola sozinho e
 * aguenta listas longas sem ocupar a tela; a escolha fica escrita na caixa.
 *
 * Para quem usa: listas que podem crescer (pessoas, ministérios, locais, modelos). Escolhas curtas
 * e fixas (sim/não, até uns cinco itens) continuam em `ListaDeOpcoes` ou `Segmentos`, que mostram
 * tudo de uma vez.
 */
export function CampoDeEscolha<T extends string>({
  rotulo,
  opcoes,
  valor,
  aoMudar,
  textoVazio,
  ajuda,
  erro,
  apoio,
  opcional,
  desabilitado = false,
}: PropsDoCampoDeEscolha<T>) {
  const { t } = useIdioma()
  const id = useId()
  useAnunciar(erro ? `${rotulo}: ${erro}` : null)
  const vazio = textoVazio ?? t('Escolha...')
  const { itens, marcado, escolhida } = itensDoSeletor(opcoes, valor, vazio)
  return (
    <BlocoDoCampo
      rotulo={rotulo}
      opcional={opcional}
      idDoRotulo={`rotulo-${id}`}
      ajuda={ajuda ?? escolhida?.descricao}
      erro={erro}
      apoio={apoio}
      idDaAjuda={`ajuda-${id}`}
      idDoErro={`erro-${id}`}
    >
      <SeletorNativo
        itens={itens}
        marcado={marcado}
        rotulo={rotulo}
        rotuloMarcado={escolhida?.rotulo ?? vazio}
        desabilitado={desabilitado}
        comErro={!!erro}
        aoMudar={(devolvido) => {
          const v = valorEscolhido(opcoes, devolvido)
          if (v !== null && v !== valor) aoMudar(v)
        }}
      />
    </BlocoDoCampo>
  )
}
