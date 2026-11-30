import type { ComponentProps, ReactNode } from 'react'
import { useWindowDimensions } from 'react-native'

import { Tela } from '@/ui/Tela'

import { CabecalhoDaComunidade } from './CabecalhoDaComunidade'

type PropsDaTelaDoApp = Omit<ComponentProps<typeof Tela>, 'topo' | 'topoCompacto' | 'pilha'> & {
  /**
   * Botão com texto ao lado do título ("Novo encontro"). Com fonte
   * grande ou tela estreita, o título de 34 não divide a linha: o botão desce para baixo dele.
   */
  acaoComTexto?: ReactNode
}

/**
 * O botão com texto desce para baixo do título quando a linha não comporta os dois: fonte grande
 * (1,35 ou mais) ou pouca largura útil. A largura útil é a da janela dividida pela escala da
 * fonte: 320 de largura (iPhone SE de 1ª geração, Android pequeno) já não cabe "Agenda" de 34 e
 * "+ Novo encontro" lado a lado sem o botão encostar na borda.
 */
export function acaoVaiParaBaixo(largura: number, escalaDaFonte: number): boolean {
  return escalaDaFonte >= 1.35 || largura / escalaDaFonte < 360
}

/** Raiz de aba: a linha da pílula da comunidade e do status, e a versão compacta ao rolar. */
export function TelaDoApp({ acaoComTexto, ...props }: PropsDaTelaDoApp) {
  const { fontScale, width } = useWindowDimensions()
  const embaixo = acaoVaiParaBaixo(width, fontScale)
  return (
    <Tela
      {...props}
      {...(acaoComTexto
        ? embaixo
          ? { abaixoDoTitulo: acaoComTexto }
          : { acaoDoTitulo: acaoComTexto }
        : {})}
      topo={<CabecalhoDaComunidade />}
      topoCompacto={<CabecalhoDaComunidade compacto />}
    />
  )
}
