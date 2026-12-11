import { router, useFocusEffect } from 'expo-router'
import { useCallback } from 'react'

import { useSessao } from '@/estado/sessao'

import { usePasseioVisto } from './regras'

/**
 * Abre o passeio sozinho, uma vez, quando o Início está à frente e pronto. Quem chegou por um link
 * (um encontro, um aviso) vai primeiro aonde queria ir: o passeio espera a pessoa voltar ao Início.
 * O Termo do Administrador, quando pendente, vem antes dele.
 */
export function useAbrirNoPrimeiroAcesso(pronto: boolean): void {
  const { visto } = usePasseioVisto()
  const { comunidadeAtiva } = useSessao()
  const termoPendente =
    comunidadeAtiva?.papel === 'admin' && comunidadeAtiva.precisaAceitarTermoDoAdmin === true
  const abrir = pronto && visto === false && comunidadeAtiva !== null && !termoPendente
  useFocusEffect(
    useCallback(() => {
      if (abrir) router.push('/passeio')
    }, [abrir]),
  )
}
