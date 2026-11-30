import type { Membro } from '@/servicos/contrato'
import type { MinisterioDaPessoa } from '@/servicos/contratoDosMinisterios'

import { nomesEmFrase } from '../ministerios/textos'

/**
 * Os ministérios de uma pessoa na ficha e na lista de pessoas (ADR 0010), sem React, para testar à
 * parte. As palavras são as da igreja: "Música (líder)", "Ela sai dos ministérios".
 */

/** Líder primeiro, depois em ordem alfabética: o que a pessoa lidera é o que mais pesa. */
export function emOrdemDeLideranca(ministerios: readonly MinisterioDaPessoa[]) {
  return [...ministerios].sort(
    (a, b) =>
      Number(b.funcao === 'lider') - Number(a.funcao === 'lider') ||
      a.nome.localeCompare(b.nome, 'pt-BR'),
  )
}

/** "Música (líder)", "Música (líder) e Recepção", "Música (líder), Recepção e mais 2". */
export function resumoDosMinisterios(
  ministerios: readonly MinisterioDaPessoa[] | undefined,
  maximo = 2,
): string {
  const nomes = emOrdemDeLideranca(ministerios ?? []).map((m) =>
    m.funcao === 'lider' ? `${m.nome} (líder)` : m.nome,
  )
  if (nomes.length <= maximo) return nomesEmFrase(nomes)
  return `${nomes.slice(0, maximo).join(', ')} e mais ${nomes.length - maximo}`
}

/** "do ministério Música", "dos ministérios Música e Recepção". */
export function dosMinisterios(ministerios: readonly { nome: string }[]): string {
  const nomes = nomesEmFrase(ministerios.map((m) => m.nome))
  return ministerios.length === 1 ? `do ministério ${nomes}` : `dos ministérios ${nomes}`
}

/**
 * Os ministérios que a pessoa lidera sozinha: nenhuma outra pessoa ATIVA é líder deles. São os que
 * ficam sem líder se ela sair.
 */
export function lideraSozinha(pessoa: Membro, todas: readonly Membro[]): MinisterioDaPessoa[] {
  return (pessoa.ministerios ?? []).filter(
    (m) =>
      m.funcao === 'lider' &&
      !todas.some(
        (outra) =>
          outra.vinculoId !== pessoa.vinculoId &&
          outra.estado === 'ativo' &&
          (outra.ministerios ?? []).some((x) => x.id === m.id && x.funcao === 'lider'),
      ),
  )
}

/**
 * A confirmação de "Remover da comunidade": o acesso, os ministérios de que ela sai e os que ficam
 * sem líder. Remover apaga a participação (desativar não).
 */
export function mensagemDaRemocao(pessoa: Membro, todas: readonly Membro[]): string {
  const frases = ['A pessoa perde o acesso. Para voltar, vai precisar de um convite novo.']
  const ministerios = pessoa.ministerios ?? []
  if (ministerios.length > 0) {
    frases.push(`${pessoa.nome} sai ${dosMinisterios(ministerios)}.`)
    const semLider = lideraSozinha(pessoa, todas)
    if (semLider.length === 1) frases.push(`${semLider[0]!.nome} fica sem líder.`)
    else if (semLider.length > 1) {
      frases.push(`${nomesEmFrase(semLider.map((m) => m.nome))} ficam sem líder.`)
    }
  }
  return frases.join(' ')
}

/** Desativar guarda os ministérios: a reativação devolve a pessoa a eles. */
export function mensagemDaDesativacao(pessoa: Membro, nomeDaComunidade: string): string {
  const base = `${pessoa.nome} perde o acesso a ${nomeDaComunidade} até ser reativado.`
  const ministerios = pessoa.ministerios ?? []
  if (ministerios.length === 0) return base
  const lidera = ministerios.some((m) => m.funcao === 'lider')
  return `${base} Os ministérios ficam guardados: ao reativar, volta ${
    ministerios.length === 1 ? 'ao ministério' : 'aos ministérios'
  } ${nomesEmFrase(ministerios.map((m) => m.nome))}${lidera ? ', com a mesma liderança' : ''}.`
}

/** Os ministérios que a pessoa lidera (para avisar ao rebaixar o papel para membro). */
export function ministeriosQueLidera(pessoa: Membro): MinisterioDaPessoa[] {
  return emOrdemDeLideranca((pessoa.ministerios ?? []).filter((m) => m.funcao === 'lider'))
}

/** "Ana continua líder dos ministérios Música e Recepção e organiza os encontros deles." */
export function textoDaLiderancaQueFica(pessoa: Membro): string | null {
  const lidera = ministeriosQueLidera(pessoa)
  if (lidera.length === 0) return null
  const nomes = nomesEmFrase(lidera.map((m) => m.nome))
  return lidera.length === 1
    ? `${pessoa.nome} continua líder do ministério ${nomes} e organiza os encontros dele.`
    : `${pessoa.nome} continua líder dos ministérios ${nomes} e organiza os encontros deles.`
}
