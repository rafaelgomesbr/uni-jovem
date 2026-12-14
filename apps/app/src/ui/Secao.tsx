import { ESPACO, RITMO } from '@uj/tokens'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { Texto } from './Texto'

interface PropsDaSecao {
  /** O nome do grupo, fora do cartão, anunciado como cabeçalho. */
  titulo: string
  /**
   * Como o nome aparece (D83). `rotulo` (padrão): 14 em 600, em frase normal e cor
   * suave, para grupos de formulário e de ajuste. `titulo`: título de seção de 20 em 600, em frase
   * normal, para o bloco que é o assunto da tela ("Hoje: 3 encontros", "Para responder").
   */
  estilo?: 'rotulo' | 'titulo'
  /** Uma frase abaixo do grupo, quando o grupo pede explicação. */
  rodape?: string
  /** Ação curta à direita do nome (ex.: terciário "Ver todos"). */
  acao?: ReactNode
  /** Quantos itens o grupo tem, em letra pequena ao lado do nome ("Membros 13"). */
  contagem?: number
  children: ReactNode
}

/**
 * Grupo novo (seção 2.13 e quadro 04): o nome do grupo fora do cartão. O rótulo tem 24 acima (8 mais
 * o intervalo de 16 da tela) e 8 abaixo; o título, 34 acima e 12 abaixo (D119). Dois níveis de peso na tela (D83): o rótulo pequeno e cinza para
 * agrupar e o título de seção de 20 para o que a pessoa veio ver.
 */
export function Secao({
  titulo,
  estilo = 'rotulo',
  rodape,
  acao,
  contagem,
  children,
}: PropsDaSecao) {
  const comTitulo = estilo === 'titulo'
  return (
    <View
      style={{
        gap: comTitulo ? ESPACO.e12 : ESPACO.e8,
        marginTop: comTitulo ? RITMO.antesDaSecao - RITMO.entreSecoes : ESPACO.e8,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: 16,
          gap: ESPACO.e8,
          paddingHorizontal: ESPACO.e2,
        }}
      >
        {comTitulo ? (
          <Texto variante="secao" style={{ flex: 1 }}>
            {titulo}
            {contagem !== undefined ? (
              <Texto variante="apoio" cor="textoSuave" tabular>
                {`  ${contagem}`}
              </Texto>
            ) : null}
          </Texto>
        ) : (
          <Texto variante="sobrancelha" cor="textoSuave" style={{ flex: 1 }}>
            {titulo}
          </Texto>
        )}
        {acao}
      </View>
      {children}
      {rodape ? (
        <Texto variante="legenda" cor="textoSuave">
          {rodape}
        </Texto>
      ) : null}
    </View>
  )
}
