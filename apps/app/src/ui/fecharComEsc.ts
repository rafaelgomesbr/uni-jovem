import { useEffect, useEffectEvent } from 'react'
import { Platform } from 'react-native'

/**
 * As folhas abertas na web, da mais antiga à de cima. Só a de cima fecha com o Esc: com uma folha
 * aberta por cima de outra, o Esc fecha uma de cada vez, como o voltar do Android.
 */
const abertas: (() => void)[] = []

function aoTeclar(e: KeyboardEvent) {
  // O diálogo de confirmação da web trata o próprio Esc (e marca o evento): a folha embaixo fica.
  if (e.key !== 'Escape' || e.defaultPrevented) return
  const deCima = abertas.at(-1)
  if (!deCima) return
  e.preventDefault()
  deCima()
}

/**
 * Na web, o Esc fecha a folha como o "Fechar" fecharia (teste da web de 01/12/2026: não fechava).
 * É o par do voltar do Android e do gesto de escape do VoiceOver. O ouvinte fica na `window`, que
 * escuta depois do `document`: o diálogo de confirmação aberto por cima responde primeiro.
 */
export function useFecharComEsc(aberta: boolean, aoFechar: () => void) {
  const fechar = useEffectEvent(() => aoFechar())
  useEffect(() => {
    if (Platform.OS !== 'web' || !aberta || typeof window === 'undefined') return
    if (typeof window.addEventListener !== 'function') return
    const entrada = () => fechar()
    abertas.push(entrada)
    if (abertas.length === 1) window.addEventListener('keydown', aoTeclar)
    return () => {
      const posicao = abertas.indexOf(entrada)
      if (posicao !== -1) abertas.splice(posicao, 1)
      if (abertas.length === 0) window.removeEventListener('keydown', aoTeclar)
    }
  }, [aberta])
}
