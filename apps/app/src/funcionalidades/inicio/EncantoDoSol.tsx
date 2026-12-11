import { ALTURA, ESPACO } from '@uj/tokens'
import { useCallback, useEffect, useState } from 'react'
import Animated from 'react-native-reanimated'

import { useSessao } from '@/estado/sessao'
import { Icone } from '@/ui/Icone'
import { useRevelar } from '@/ui/primitivasDeMovimento'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { useAnunciar } from '@/ui/useAnunciar'

import { DURACAO_DO_ENCANTO_MS, reivindicarEncanto, type TipoDeEncanto } from './encantos'

/** Um encanto em cena: o tipo e o texto já com a parte da pessoa na frase. */
export interface EncantoEmCena {
  tipo: TipoDeEncanto
  texto: string
}

/**
 * O encanto do Início em cena. `mostrar` pede à regra "uma vez por conta, um por sessão" e só
 * mexe na tela se ela deixar (devolve `true`); `encerrar` tira a faixa. Nada aqui bloqueia o
 * toque: a faixa é uma região de status e some sozinha em 4 s.
 */
export function useEncantoDoInicio() {
  const { conta } = useSessao()
  const contaId = conta?.id
  const [emCena, setEmCena] = useState<EncantoEmCena | null>(null)

  const mostrar = useCallback(
    async (tipo: TipoDeEncanto, texto: string): Promise<boolean> => {
      if (!(await reivindicarEncanto(contaId, tipo))) return false
      setEmCena({ tipo, texto })
      return true
    },
    [contaId],
  )
  const encerrar = useCallback(() => setEmCena(null), [])
  return { emCena, mostrar, encerrar }
}

/**
 * A faixa de texto do encanto: o sol pequeno e a frase, 4 s, recolhe em 200 ms.
 * Região `status`: o leitor de tela lê a frase uma vez, sem roubar o foco.
 */
export function FaixaDoEncanto({ texto, aoTerminar }: { texto: string; aoTerminar: () => void }) {
  const { cores } = useTema()
  const [visivel, setVisivel] = useState(true)
  const estilo = useRevelar(visivel)
  // No iOS a região `status` não fala sozinha: a frase é anunciada uma vez, ao aparecer.
  useAnunciar(texto)

  // O relógio da faixa é externo à tela: a faixa some sozinha e depois avisa quem a montou.
  useEffect(() => {
    const sair = setTimeout(() => setVisivel(false), DURACAO_DO_ENCANTO_MS)
    const fim = setTimeout(aoTerminar, DURACAO_DO_ENCANTO_MS + 200)
    return () => {
      clearTimeout(sair)
      clearTimeout(fim)
    }
  }, [aoTerminar])

  return (
    <Animated.View
      testID="faixa-do-encanto"
      role="status"
      accessibilityLiveRegion="polite"
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: ESPACO.e8,
          minHeight: ALTURA.controle,
          paddingHorizontal: ESPACO.e4,
        },
        estilo,
      ]}
    >
      <Icone nome="sol" cor={cores.destaque} tamanho={20} />
      <Texto variante="corpo" peso="medio" style={{ flex: 1 }}>
        {texto}
      </Texto>
    </Animated.View>
  )
}
