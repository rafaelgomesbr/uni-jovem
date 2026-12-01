import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'

import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'
import { usePreferenciasDeAcessibilidade } from '@/ui/acessibilidade'
import { traduzirAgora } from '@/i18n'
import { anunciar } from '@/ui/anunciar'

import {
  chaveDoRitmo,
  intervaloDoSalto,
  limitarRitmo,
  PAUSA_QUE_RECOMECA_MS,
  proximoPontoDeRolagem,
  proximoRitmo,
  RITMO_MAXIMO,
  RITMO_MINIMO,
  RITMO_PADRAO,
  ritmoDosToques,
  TOQUES_DO_RITMO,
  velocidadeDaRolagem,
} from './rolagem'
import { FRASE_CHEGOU_AO_FIM, fraseDoRitmo } from './rotulosDaCifra'

/** O que a rolagem automática precisa da rolagem de verdade (a da `Tela` ou a do palco). */
export interface Rolador {
  medidas: () => { atual: number; janela: number; conteudo: number }
  rolarPara: (y: number, animado: boolean) => void
}

export type OrigemDoRitmo = 'musica' | 'padrao' | 'escolhido'

/** De quanto em quanto tempo a rolagem suave anda um pouco (20 vezes por segundo). */
export const PASSO_DA_ROLAGEM_MS = 50

interface Opcoes {
  /** A música (para lembrar o ritmo dela neste aparelho). Sem ela, nada fica guardado. */
  musicaId?: string | null
  /** O andamento cadastrado na música, em batidas por minuto: a velocidade de partida. */
  andamentoBpm?: number | null
  /** O tamanho da letra em pontos: letra maior, linha mais alta, rolagem mais rápida. */
  tamanho: number
  /** Nulo fora de uma rolagem (a cifra fora de uma `Tela` que rola): os botões ficam parados. */
  rolador: Rolador | null
}

/**
 * Rolar sozinho (D100): a cifra desce no ritmo da música, uma linha a cada 8 batidas
 * (`velocidadeDaRolagem`). O ritmo de partida é o andamento da música; "Mais devagar", "Mais rápido"
 * e "Marcar o ritmo" mudam e ficam lembrados neste aparelho, por música. Com Reduzir movimento, a
 * cifra pula uma página por vez em vez de deslizar. Para sozinha no fim, quando o app vai para o
 * segundo plano e quando a tela sai (o efeito se desfaz). Quem desenha liga o "parar ao tocar".
 */
export function useRolagemAutomatica({ musicaId, andamentoBpm, tamanho, rolador }: Opcoes) {
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const daMusica = andamentoBpm ? limitarRitmo(andamentoBpm) : null
  const [ritmo, setRitmo] = useState(daMusica ?? RITMO_PADRAO)
  const [origem, setOrigem] = useState<OrigemDoRitmo>(daMusica ? 'musica' : 'padrao')
  const [rolando, setRolando] = useState(false)
  const [toques, setToques] = useState<readonly number[]>([])
  // O rolador muda de identidade a cada render em quem o monta na hora: o laço lê o mais novo.
  const roladorAtual = useRef(rolador)
  useEffect(() => {
    roladorAtual.current = rolador
  })

  // O ritmo escolhido da última vez para esta música volta sozinho (o aparelho é um sistema externo).
  useEffect(() => {
    if (!musicaId) return
    let vivo = true
    void lerPreferenciaLocal<number>(chaveDoRitmo(musicaId)).then((v) => {
      if (!vivo || typeof v !== 'number' || !Number.isFinite(v)) return
      setRitmo(limitarRitmo(v))
      setOrigem('escolhido')
    })
    return () => {
      vivo = false
    }
  }, [musicaId])

  // O laço da rolagem: um relógio (sistema externo) que move a rolagem enquanto `rolando`.
  const temRolador = rolador !== null
  useEffect(() => {
    if (!rolando || !temRolador) return
    const velocidade = velocidadeDaRolagem(ritmo, tamanho)
    const r = () => roladorAtual.current
    let y = r()?.medidas().atual ?? 0
    const chegouAoFim = () => {
      setRolando(false)
      anunciar(traduzirAgora(FRASE_CHEGOU_AO_FIM))
    }
    if (reduzirMovimento) {
      // Sem deslizar: uma página por vez, no tempo que a rolagem suave levaria.
      const id = setInterval(
        () => {
          const m = r()?.medidas()
          if (!m) return
          const alvo = proximoPontoDeRolagem({ ...m, atual: y, sentido: 'baixo' })
          if (alvo <= y) {
            chegouAoFim()
            return
          }
          y = alvo
          r()?.rolarPara(y, false)
        },
        intervaloDoSalto(r()?.medidas().janela ?? 0, velocidade),
      )
      return () => clearInterval(id)
    }
    const id = setInterval(() => {
      const m = r()?.medidas()
      if (!m) return
      const fim = Math.max(0, m.conteudo - m.janela)
      if (y >= fim) {
        chegouAoFim()
        return
      }
      y = Math.min(fim, y + (velocidade * PASSO_DA_ROLAGEM_MS) / 1000)
      r()?.rolarPara(y, false)
    }, PASSO_DA_ROLAGEM_MS)
    return () => clearInterval(id)
  }, [rolando, temRolador, ritmo, tamanho, reduzirMovimento])

  // Com o app em segundo plano a cifra não rola: ninguém está lendo.
  useEffect(() => {
    if (!rolando) return
    const assinatura = AppState.addEventListener('change', (estado) => {
      if (estado !== 'active') setRolando(false)
    })
    return () => assinatura.remove()
  }, [rolando])

  // Quem começou a marcar o ritmo e parou no meio: a contagem recomeça sozinha.
  useEffect(() => {
    if (toques.length === 0) return
    const id = setTimeout(() => setToques([]), PAUSA_QUE_RECOMECA_MS)
    return () => clearTimeout(id)
  }, [toques])

  function escolherRitmo(novo: number) {
    setRitmo(novo)
    setOrigem('escolhido')
    if (musicaId) void gravarPreferenciaLocal(chaveDoRitmo(musicaId), novo)
  }

  function marcarToque() {
    const agora = Date.now()
    const ultimo = toques[toques.length - 1]
    const seguidos =
      ultimo !== undefined && agora - ultimo <= PAUSA_QUE_RECOMECA_MS ? [...toques, agora] : [agora]
    const marcado = ritmoDosToques(seguidos)
    if (marcado === null) {
      setToques(seguidos)
      return
    }
    setToques([])
    escolherRitmo(marcado)
    // O foco está no botão; o resultado precisa ser ouvido.
    anunciar(fraseDoRitmo(marcado))
  }

  return {
    rolando,
    ritmo,
    origem,
    /** Há rolagem para mover? (fora de uma tela que rola, não.) */
    disponivel: temRolador,
    iniciar: () => {
      if (temRolador) setRolando(true)
    },
    parar: () => setRolando(false),
    maisDevagar: () => escolherRitmo(proximoRitmo(ritmo, 'devagar')),
    maisRapido: () => escolherRitmo(proximoRitmo(ritmo, 'rapido')),
    noMinimo: ritmo <= RITMO_MINIMO,
    noMaximo: ritmo >= RITMO_MAXIMO,
    /** Quantos toques do "Marcar o ritmo" já foram dados (0 a 3). */
    toques: toques.length,
    totalDeToques: TOQUES_DO_RITMO,
    marcarToque,
  }
}

export type RolagemAutomatica = ReturnType<typeof useRolagemAutomatica>
