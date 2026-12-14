import { versiculoDoDia } from '@uj/conteudo'

import { useSessao } from '@/estado/sessao'
import type { VersiculoDaComunidade } from '@/servicos/contrato'

import { useDetalheDaComunidade } from '../comunidade/consultas'

/** O versículo que a pessoa lê hoje: o da lista pronta ou o que a liderança escreveu. */
export interface VersiculoDeHoje {
  texto: string
  referencia: string
  /** Da lista pronta (Bíblia Livre): mostra a sigla e "Sobre a tradução". */
  daListaPronta: boolean
  /** A comunidade deixou no Início (sem comunidade, sempre). */
  noInicio: boolean
}

/** O escolhido só vale completo; qualquer falta volta ao sorteado (D138). */
export function escolhidoDaComunidade(
  v: VersiculoDaComunidade | undefined,
): { texto: string; referencia: string } | null {
  if (v?.fonte !== 'escolhido' || !v.texto || !v.referencia) return null
  return { texto: v.texto, referencia: v.referencia }
}

export function versiculoDeHoje(hoje: Date, v: VersiculoDaComunidade | undefined): VersiculoDeHoje {
  const escolhido = escolhidoDaComunidade(v)
  const noInicio = v?.noInicio ?? true
  if (escolhido) return { ...escolhido, daListaPronta: false, noInicio }
  const doPlano = versiculoDoDia(hoje)
  return { texto: doPlano.texto, referencia: doPlano.referencia, daListaPronta: true, noInicio }
}

/** O versículo da comunidade ativa (D138), lido do detalhe que o app já guarda. */
export function useVersiculoDaComunidade(): VersiculoDaComunidade | undefined {
  const { comunidadeAtiva } = useSessao()
  return useDetalheDaComunidade(comunidadeAtiva?.id ?? null).data?.versiculo
}
