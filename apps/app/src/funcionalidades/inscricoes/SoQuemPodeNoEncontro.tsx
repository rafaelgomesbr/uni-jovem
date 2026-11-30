import type { Acao, Recurso } from '@uj/dominio'
import type { ReactNode } from 'react'

import { NoEncontro, usePode, usePodeEmAlgumMinisterio } from '../comunidade/permissoes'
import { useEvento } from '../eventos/consultas'
import { usePacoteDoEvento } from '../offline/ProvedorOffline'
import { permissaoDoPacote } from '../offline/vistaLocal'

interface Props<R extends Recurso> {
  comunidadeId: string
  eventoId: string
  recurso: R
  acao: Acao<R>
  /** O que a tela mostra a quem não pode (a frase de sempre, em linguagem humana). */
  negado: ReactNode
  /** Enquanto o encontro chega, para saber se ele é do ministério que a pessoa lidera. */
  carregando: ReactNode
  children: ReactNode
}

/**
 * A porta das telas de um encontro que moram fora dele (inscritos, check-in, ler QR). A organização
 * passa direto; quem lidera algum ministério espera o encontro chegar e passa só se ele for do
 * ministério dele (ADR 0010). Lá dentro, as perguntas à matriz já levam o encontro.
 *
 * Sem conseguir abrir o encontro (sem internet), vale a cópia guardada neste aparelho, como no ao
 * vivo: ela diz o ministério e se a pessoa organiza. Sem encontro e sem cópia, quem não é da
 * organização não passa: abrir o check-in de um encontro alheio só daria recusa adiante.
 */
export function SoQuemPodeNoEncontro<R extends Recurso>({
  comunidadeId,
  eventoId,
  recurso,
  acao,
  negado,
  carregando,
  children,
}: Props<R>) {
  const pode = usePode()
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const deTodos = pode(recurso, acao)
  const talvez = !deTodos && podeEmAlgum(recurso, acao)
  const evento = useEvento(comunidadeId, talvez ? eventoId : null)
  const guardado = usePacoteDoEvento(talvez ? eventoId : null)
  if (deTodos) return children
  if (!talvez) return negado
  if (evento.isPending && evento.fetchStatus === 'fetching') return carregando
  const permissao = evento.data ?? (guardado.data ? permissaoDoPacote(guardado.data.pacote) : null)
  if (!permissao) {
    // A cópia do aparelho ainda está sendo lida: espera, em vez de negar por um instante.
    if (guardado.isPending && guardado.fetchStatus === 'fetching') return carregando
    return negado
  }
  return (
    <NoEncontro evento={permissao}>
      <Conferir recurso={recurso} acao={acao} negado={negado}>
        {children}
      </Conferir>
    </NoEncontro>
  )
}

function Conferir<R extends Recurso>({
  recurso,
  acao,
  negado,
  children,
}: {
  recurso: R
  acao: Acao<R>
  negado: ReactNode
  children: ReactNode
}) {
  const pode = usePode()
  if (!pode(recurso, acao)) return negado
  return children
}
