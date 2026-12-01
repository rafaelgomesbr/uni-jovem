import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { Idioma } from '@uj/dominio'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { definirIdiomaAtivo, traduzirPara, useIdioma, type EscolhaDeIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { RespostaEu } from '@/servicos/contrato'
import { mostrarToast } from '@/ui/Toast'

interface Contexto {
  antes: RespostaEu | undefined
  doAparelho: EscolhaDeIdioma
  /** O idioma de antes: o aviso da falha sai nele, já que o app volta para ele. */
  idioma: Idioma
}

/**
 * Troca o idioma (D102). Na hora: a escolha deste aparelho muda e, com sessão, a conta já aparece
 * com o idioma novo (otimista), então o app inteiro troca sem esperar a rede. A conta guarda a
 * escolha (`PATCH /api/v1/eu`), que vale nos outros aparelhos da pessoa. Se a gravação falhar,
 * tudo volta ao que era e a pessoa vê o porquê. Sem sessão (telas de entrada), só o aparelho muda.
 */
export function useTrocarIdioma(): (escolha: EscolhaDeIdioma) => void {
  const { conta } = useSessao()
  const consultas = useQueryClient()
  const { idioma: idiomaAntes, doAparelho, escolhaDoAparelho, escolherNoAparelho } = useIdioma()

  const gravar = useMutation<unknown, Error, Idioma | null, Contexto>({
    mutationFn: (idioma) => api.patch('/api/v1/eu', { idioma }),
    onMutate: async (idioma) => {
      await consultas.cancelQueries({ queryKey: CHAVES.eu, exact: true })
      const antes = consultas.getQueryData<RespostaEu>(CHAVES.eu)
      if (antes) {
        consultas.setQueryData<RespostaEu>(CHAVES.eu, {
          ...antes,
          conta: { ...antes.conta, idioma },
        })
      }
      return { antes, doAparelho: escolhaDoAparelho, idioma: idiomaAntes }
    },
    onError: (_erro, _idioma, contexto) => {
      if (contexto?.antes) consultas.setQueryData(CHAVES.eu, contexto.antes)
      if (contexto) {
        escolherNoAparelho(contexto.doAparelho)
        definirIdiomaAtivo(contexto.idioma)
      }
      mostrarToast({
        texto: traduzirPara(
          contexto?.idioma ?? idiomaAntes,
          'Não foi possível trocar o idioma agora. Confira sua conexão e tente de novo.',
        ),
        tipo: 'erro',
      })
    },
    // Relê a conta: a cópia guardada para abrir sem internet passa a ter o idioma novo.
    onSettled: () => consultas.invalidateQueries({ queryKey: CHAVES.eu, exact: true }),
  })

  return (escolha) => {
    // O cliente da API já pede no idioma novo (o provedor só copia depois de redesenhar).
    definirIdiomaAtivo(escolha === 'aparelho' ? doAparelho : escolha)
    if (conta) gravar.mutate(escolha === 'aparelho' ? null : escolha)
    escolherNoAparelho(escolha)
  }
}
