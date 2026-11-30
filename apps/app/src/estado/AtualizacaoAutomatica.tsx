import {
  focusManager,
  onlineManager,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import { useEffect } from 'react'

import { api } from '@/servicos/api'

import { useSessao } from './sessao'

/** De quanto em quanto tempo o app aberto pergunta se algo mudou na comunidade. */
export const INTERVALO_DA_ATUALIZACAO_MS = 15_000

interface RespostaDoPonto {
  cursor: string
}

interface RespostaDasMudancas {
  recomecar: boolean
  mudancas: readonly unknown[]
  cursor: string
}

/**
 * Tudo o que está na tela é relido; as cópias do modo sem internet têm a
 * própria sincronização (com os pacotes) e ficam de fora.
 */
export function atualizarATela(consultas: QueryClient): Promise<void> {
  return consultas.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'offline' })
}

/**
 * Atualização automática (pedido do dono, 29/11/2026: "ao ter uma mudança na
 * comunidade deve atualizar todos os dispositivos conectados"). Com o app em
 * primeiro plano e com rede, pergunta ao log de mudanças da comunidade ativa
 * (o mesmo da sincronização, que já respeita o que cada pessoa pode ver) se
 * houve algo desde a última vez; se houve, relê as telas abertas. O log só
 * conta: o conteúdo vem das consultas de sempre. Sem interface.
 */
export function AtualizacaoAutomatica() {
  const { comunidadeAtiva } = useSessao()
  const consultas = useQueryClient()
  const comunidadeId = comunidadeAtiva?.id ?? null

  useEffect(() => {
    if (!comunidadeId) return
    const base = `/api/v1/c/${comunidadeId}/sync`
    let cursor: string | null = null
    let ocupado = false
    let vivo = true

    async function conferir() {
      if (ocupado || !vivo || !focusManager.isFocused() || !onlineManager.isOnline()) return
      ocupado = true
      try {
        if (!cursor) {
          cursor = (await api.get<RespostaDoPonto>(`${base}/ponto`)).cursor
          return
        }
        const r = await api.get<RespostaDasMudancas>(
          `${base}/mudancas?cursor=${encodeURIComponent(cursor)}&limite=200`,
        )
        if (!vivo) return
        cursor = r.cursor
        // Relê tudo, inclusive o `GET /eu` e o `GET /c/:id`: mudança em `ministerio_participantes`
        // (liderança nova ou tirada, M7) já chega aos botões de quem organiza nesta mesma volta.
        if (r.recomecar || r.mudancas.length > 0) await atualizarATela(consultas)
      } catch {
        // Sem rede ou sem acesso: tenta de novo na próxima volta. Quem trata a
        // perda de acesso (404) são as próprias telas e a sincronização.
      } finally {
        ocupado = false
      }
    }

    void conferir()
    const relogio = setInterval(() => void conferir(), INTERVALO_DA_ATUALIZACAO_MS)
    // Ao voltar para o app, confere na hora em vez de esperar a próxima volta.
    const semFoco = focusManager.subscribe((focado) => {
      if (focado) void conferir()
    })
    return () => {
      vivo = false
      clearInterval(relogio)
      semFoco()
    }
  }, [comunidadeId, consultas])

  return null
}
