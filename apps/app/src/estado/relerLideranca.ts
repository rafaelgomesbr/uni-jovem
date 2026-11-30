import type { QueryClient } from '@tanstack/react-query'

import { CHAVES } from './clienteDeConsulta'

/**
 * A liderança da pessoa mudou (ou pode ter mudado): foi tirada de um ministério, perdeu ou ganhou a
 * liderança, um encontro passou para o ministério dela (ADR 0010, M7). O que ela lidera mora no
 * `GET /eu` (a sessão, de onde a matriz lê) e no `GET /c/:id`; relidos, os botões de quem organiza
 * aparecem ou somem na hora, sem esperar a próxima abertura do app. Só essas consultas (e as dos
 * ministérios, da frequência e do resumo do mês): a comunidade inteira não precisa voltar do servidor.
 */
export async function relerLideranca(
  consultas: QueryClient,
  comunidadeIds: readonly string[],
): Promise<void> {
  await Promise.all([
    consultas.invalidateQueries({ queryKey: CHAVES.eu, exact: true }),
    ...comunidadeIds.flatMap((id) => [
      consultas.invalidateQueries({ queryKey: CHAVES.comunidade(id), exact: true }),
      consultas.invalidateQueries({ queryKey: CHAVES.ministerios(id) }),
      // Quem a pessoa vê em "Quem está sumido" e no resumo depende do que ela lidera (D94).
      consultas.invalidateQueries({ queryKey: CHAVES.frequencia(id) }),
      consultas.invalidateQueries({ queryKey: CHAVES.resumos(id) }),
    ]),
  ])
}
