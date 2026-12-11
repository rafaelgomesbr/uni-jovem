import { useQuery, type QueryClient } from '@tanstack/react-query'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { paraTraduzir } from '@/i18n'
import { useSessao } from '@/estado/sessao'
import { api } from '@/servicos/api'
import {
  normalizarListaDeAssinaturas,
  ROTAS_DA_ASSINATURA,
  type ListaDeAssinaturas,
  type MudancaDaAssinatura,
} from '@/servicos/contratoDaAssinatura'
import { ehErroDaApi } from '@/servicos/erros'

/**
 * Painel interno do Criador (ADR 0011). Aqui, e só aqui, aparecem o nome do plano, o "Fundador" e a
 * simulação de pagamento; valores em reais nunca (nem o tipo os traz, nem nada é guardado).
 */

/**
 * Os nomes do painel que aparecem fora dele (a entrada na Plataforma, o título da rota): moram
 * aqui, num dos três arquivos que podem falar de assinatura (ver `SemCobrancaNoApp.test.ts`).
 */
export const TITULO_DO_PAINEL_DE_ASSINATURAS = paraTraduzir('Assinaturas')
export const ENTRADA_DO_PAINEL_DE_ASSINATURAS = paraTraduzir('Assinaturas das igrejas')
export const ROTA_DO_PAINEL_DE_ASSINATURAS = '/plataforma/assinaturas'

/** A situação de cada igreja. Só o Criador busca; a API confere de novo. */
export function useAssinaturas() {
  const { conta } = useSessao()
  return useQuery({
    queryKey: CHAVES.assinaturas,
    queryFn: () => api.get<unknown>(ROTAS_DA_ASSINATURA.lista).then(normalizarListaDeAssinaturas),
    enabled: conta?.criador === true,
  })
}

/** A rota da lista não existe neste servidor (API anterior ao protótipo)? */
export function assinaturasIndisponiveis(erro: unknown): boolean {
  return ehErroDaApi(erro) && erro.status === 404
}

export function mudarAssinatura(comunidadeId: string, mudanca: MudancaDaAssinatura) {
  return api.patch<unknown>(ROTAS_DA_ASSINATURA.uma(comunidadeId), mudanca)
}

/** Liga ou tira a cobrança da igreja (D120). A lista volta do servidor com as datas novas. */
export function mudarCobrancaDaIgreja(comunidadeId: string, ligada: boolean) {
  return api.post<unknown>(ROTAS_DA_ASSINATURA.cobranca(comunidadeId), { ligada })
}

export function simularPagamento(comunidadeId: string) {
  return api.post<unknown>(ROTAS_DA_ASSINATURA.simular(comunidadeId))
}

/**
 * A mudança entra na lista em cache na hora (isenta vira a situação "isenta"; o resto, o campo);
 * depois a lista volta do servidor com as datas que ele recalculou.
 */
export function aplicarNaLista(
  consultas: QueryClient,
  comunidadeId: string,
  mudanca: MudancaDaAssinatura,
): void {
  consultas.setQueryData<ListaDeAssinaturas>(CHAVES.assinaturas, (lista) =>
    lista
      ? {
          ...lista,
          assinaturas: lista.assinaturas.map((a) =>
            a.comunidadeId === comunidadeId
              ? {
                  ...a,
                  ...(mudanca.piloto !== undefined ? { piloto: mudanca.piloto } : {}),
                  ...(mudanca.fundador !== undefined ? { fundador: mudanca.fundador } : {}),
                  ...(mudanca.plano ? { plano: mudanca.plano } : {}),
                  ...(mudanca.ciclo ? { ciclo: mudanca.ciclo } : {}),
                  ...(mudanca.isenta === true ? { situacao: 'isenta' as const } : {}),
                }
              : a,
          ),
        }
      : lista,
  )
}
