import { useMutation, useQuery } from '@tanstack/react-query'
import type { Idioma } from '@uj/dominio'

import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { paraTraduzir, traduzirPara } from '@/i18n/traduzir'
import { api } from '@/servicos/api'
import type {
  ModoDeLimpeza,
  ResultadoDaLimpeza,
  ResumoDosProximosEncontros,
} from '@/servicos/contratoDaExclusao'

import { naComunidade, useInvalidarEventos } from './consultas'

/** Motivo que vai para quem recebe o aviso, quando a pessoa não escreve outro. */
export const MOTIVO_PADRAO_DA_LIMPEZA = paraTraduzir('Agenda reorganizada pela liderança.')

const caminho = (comunidadeId: string) => `${naComunidade(comunidadeId)}/eventos/limpar-proximos`

/**
 * O que a limpeza alcançaria agora (`GET .../eventos/limpar-proximos`). Sob o prefixo dos
 * eventos, então qualquer mudança na agenda o recarrega; sempre pede de novo ao abrir a tela,
 * porque a decisão é sobre números que precisam estar frescos.
 */
export function useResumoDosProximos(comunidadeId: string | null, habilitado: boolean) {
  return useQuery({
    queryKey: ['c', comunidadeId ?? '', 'eventos', 'limpar-proximos'] as const,
    queryFn: ({ signal }) =>
      api.get<ResumoDosProximosEncontros>(caminho(comunidadeId!), { sinal: signal }),
    enabled: comunidadeId !== null && habilitado,
    staleTime: 0,
    gcTime: 0,
  })
}

/** `POST .../eventos/limpar-proximos`: ao terminar, a agenda e o Início recarregam. */
export function useLimparProximos(comunidadeId: string) {
  const invalidar = useInvalidarEventos(comunidadeId)
  return useMutation({
    mutationFn: (corpo: {
      modo: ModoDeLimpeza
      totalEsperado: number
      motivo?: string
    }): Promise<ResultadoDaLimpeza> =>
      api.post<ResultadoDaLimpeza>(caminho(comunidadeId), { ...corpo, confirmo: true }),
    onSuccess: () => invalidar(),
  })
}

export function quantosEncontros(n: number, idioma: Idioma = idiomaAtivo()): string {
  return traduzirPara(idioma, '{{n}} encontro', { n, plural: '{{n}} encontros' })
}

/** "2 rascunhos, 3 publicados e 1 cancelado": só o que existe, no singular ou no plural. */
export function detalheDosEncontros(
  r: ResumoDosProximosEncontros,
  idioma: Idioma = idiomaAtivo(),
): string {
  const partes = [
    r.rascunhos > 0 &&
      traduzirPara(idioma, '{{n}} rascunho', { n: r.rascunhos, plural: '{{n}} rascunhos' }),
    r.publicados > 0 &&
      traduzirPara(idioma, '{{n}} publicado', { n: r.publicados, plural: '{{n}} publicados' }),
    r.adiados > 0 &&
      traduzirPara(idioma, '{{n}} adiado', { n: r.adiados, plural: '{{n}} adiados' }),
    r.cancelados > 0 &&
      traduzirPara(idioma, '{{n}} cancelado', { n: r.cancelados, plural: '{{n}} cancelados' }),
    r.encerrados > 0 &&
      traduzirPara(idioma, '{{n}} encerrado', { n: r.encerrados, plural: '{{n}} encerrados' }),
  ].filter((p): p is string => typeof p === 'string')
  if (partes.length <= 1) return partes[0] ?? ''
  return traduzirPara(idioma, '{{a}} e {{b}}', {
    a: partes.slice(0, -1).join(', '),
    b: partes.at(-1)!,
  })
}

/** Quantos encontros o modo escolhido mexe de fato (no "avisar", os já cancelados ficam como estão). */
export function encontrosAfetados(r: ResumoDosProximosEncontros, modo: ModoDeLimpeza): number {
  return modo === 'apagar' ? r.total : r.rascunhos + r.publicados + r.adiados
}

/** O que cada modo faz, em palavras de quem nunca viu o sistema. */
export function consequenciaDaLimpeza(
  r: ResumoDosProximosEncontros,
  modo: ModoDeLimpeza,
  idioma: Idioma = idiomaAtivo(),
): string {
  if (modo === 'apagar') {
    return traduzirPara(
      idioma,
      '{{n}} encontro some de vez, com tudo o que está dentro: convocações, repertório, inscrições e presenças. Ninguém é avisado. Isto não se desfaz.',
      {
        n: r.total,
        plural:
          '{{n}} encontros somem de vez, com tudo o que está dentro: convocações, repertório, inscrições e presenças. Ninguém é avisado. Isto não se desfaz.',
      },
    )
  }
  const aviso =
    r.pessoasAAvisar > 0
      ? traduzirPara(idioma, 'Vai avisar até {{n}} pessoa.', {
          n: r.pessoasAAvisar,
          plural: 'Vai avisar até {{n}} pessoas.',
        })
      : traduzirPara(idioma, 'Não há ninguém para avisar.')
  const semAviso =
    r.publicados + r.adiados === 0
      ? traduzirPara(idioma, 'Os rascunhos são apagados.')
      : traduzirPara(
          idioma,
          'Os rascunhos são apagados; os publicados e adiados ficam na agenda como cancelados.',
        )
  return `${aviso} ${semAviso} ${traduzirPara(idioma, 'Isto não se desfaz.')}`
}
