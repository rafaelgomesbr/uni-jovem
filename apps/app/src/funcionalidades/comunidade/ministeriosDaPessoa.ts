import { traduzirAgora } from '@/i18n/idiomaAtivo'
import type { Traduzir } from '@/i18n/traduzir'
import { participacoesAtivas, participacoesGuardadas } from '@/servicos/contratoDasPontas'
import type { Membro } from '@/servicos/contrato'
import type { MinisterioDaPessoa } from '@/servicos/contratoDosMinisterios'

import { nomesEmFrase } from '../ministerios/textos'

/**
 * Os ministérios de uma pessoa na ficha e na lista de pessoas (ADR 0010), sem React, para testar à
 * parte. As palavras são as da igreja: "Música (líder)", "Ela sai dos ministérios".
 *
 * Pessoa desativada traz os ministérios com `guardada` (C3): eles voltam com a reativação, mas não
 * são participação ativa. Resumo, liderança e etiquetas leem só as ativas.
 *
 * D102: cada função recebe o `t` da tela; frases inteiras como chave, com singular e plural.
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
  t: Traduzir = traduzirAgora,
): string {
  const nomes = emOrdemDeLideranca(participacoesAtivas(ministerios)).map((m) =>
    m.funcao === 'lider' ? t('{{nome}} (líder)', { nome: m.nome }) : m.nome,
  )
  if (nomes.length <= maximo) return nomesEmFrase(nomes, t)
  return t('{{nomes}} e mais {{n}}', {
    nomes: nomes.slice(0, maximo).join(', '),
    n: nomes.length - maximo,
  })
}

/** "do ministério Música", "dos ministérios Música e Recepção". */
export function dosMinisterios(
  ministerios: readonly { nome: string }[],
  t: Traduzir = traduzirAgora,
): string {
  const nomes = nomesEmFrase(
    ministerios.map((m) => m.nome),
    t,
  )
  return t('do ministério {{nomes}}', {
    nomes,
    n: ministerios.length,
    plural: 'dos ministérios {{nomes}}',
  })
}

/**
 * Os ministérios que a pessoa lidera (ativa ou guardada) e em que nenhuma outra pessoa ATIVA é
 * líder de verdade. São os que ficam sem líder se ela sair.
 */
export function lideraSozinha(pessoa: Membro, todas: readonly Membro[]): MinisterioDaPessoa[] {
  return (pessoa.ministerios ?? []).filter(
    (m) =>
      m.funcao === 'lider' &&
      !todas.some(
        (outra) =>
          outra.vinculoId !== pessoa.vinculoId &&
          outra.estado === 'ativo' &&
          participacoesAtivas(outra.ministerios).some((x) => x.id === m.id && x.funcao === 'lider'),
      ),
  )
}

/**
 * A confirmação de "Remover da comunidade": o acesso, os ministérios de que ela sai e os que ficam
 * sem líder. Remover apaga a participação, inclusive a guardada de quem está desativado.
 */
export function mensagemDaRemocao(
  pessoa: Membro,
  todas: readonly Membro[],
  t: Traduzir = traduzirAgora,
): string {
  const frases = [t('A pessoa perde o acesso. Para voltar, vai precisar de um convite novo.')]
  const ministerios = pessoa.ministerios ?? []
  if (ministerios.length > 0) {
    const guardados = participacoesGuardadas(ministerios).length === ministerios.length
    const opcoes = {
      nome: pessoa.nome,
      ministerios: nomesEmFrase(
        ministerios.map((m) => m.nome),
        t,
      ),
      n: ministerios.length,
    }
    frases.push(
      guardados
        ? t(
            '{{nome}} sai de vez do ministério {{ministerios}}, que estavam guardados para a volta.',
            {
              ...opcoes,
              plural:
                '{{nome}} sai de vez dos ministérios {{ministerios}}, que estavam guardados para a volta.',
            },
          )
        : t('{{nome}} sai do ministério {{ministerios}}.', {
            ...opcoes,
            plural: '{{nome}} sai dos ministérios {{ministerios}}.',
          }),
    )
    const semLider = lideraSozinha(pessoa, todas)
    if (semLider.length === 1)
      frases.push(t('{{nome}} fica sem líder.', { nome: semLider[0]!.nome }))
    else if (semLider.length > 1) {
      frases.push(
        t('{{nomes}} ficam sem líder.', {
          nomes: nomesEmFrase(
            semLider.map((m) => m.nome),
            t,
          ),
        }),
      )
    }
  }
  return frases.join(' ')
}

/** Desativar guarda os ministérios: a reativação devolve a pessoa a eles. */
export function mensagemDaDesativacao(
  pessoa: Membro,
  nomeDaComunidade: string,
  t: Traduzir = traduzirAgora,
): string {
  const base = t('{{nome}} perde o acesso a {{comunidade}} até ser reativado.', {
    nome: pessoa.nome,
    comunidade: nomeDaComunidade,
  })
  const ministerios = participacoesAtivas(pessoa.ministerios)
  if (ministerios.length === 0) return base
  const lidera = ministerios.some((m) => m.funcao === 'lider')
  const opcoes = {
    ministerios: nomesEmFrase(
      ministerios.map((m) => m.nome),
      t,
    ),
    n: ministerios.length,
  }
  const resto = lidera
    ? t(
        'Os ministérios ficam guardados: ao reativar, volta ao ministério {{ministerios}}, com a mesma liderança.',
        {
          ...opcoes,
          plural:
            'Os ministérios ficam guardados: ao reativar, volta aos ministérios {{ministerios}}, com a mesma liderança.',
        },
      )
    : t('Os ministérios ficam guardados: ao reativar, volta ao ministério {{ministerios}}.', {
        ...opcoes,
        plural:
          'Os ministérios ficam guardados: ao reativar, volta aos ministérios {{ministerios}}.',
      })
  return `${base} ${resto}`
}

/**
 * "Volta aos ministérios Música e Recepção. Em Música, volta como líder." A reativação devolve o
 * que estava guardado (C3), com a liderança. `null` quando não há nada guardado.
 */
export function textoDaVoltaAosMinisterios(
  pessoa: Membro,
  t: Traduzir = traduzirAgora,
): string | null {
  const voltam = emOrdemDeLideranca(pessoa.ministerios ?? [])
  if (voltam.length === 0) return null
  const nomes = nomesEmFrase(
    voltam.map((m) => m.nome),
    t,
  )
  const lidera = voltam.filter((m) => m.funcao === 'lider')
  if (voltam.length === 1) {
    return lidera.length > 0
      ? t('Volta ao ministério {{nomes}}, como líder.', { nomes })
      : t('Volta ao ministério {{nomes}}.', { nomes })
  }
  const comoLider =
    lidera.length > 0
      ? ` ${t('Em {{nomes}}, volta como líder.', {
          nomes: nomesEmFrase(
            lidera.map((m) => m.nome),
            t,
          ),
        })}`
      : ''
  return `${t('Volta aos ministérios {{nomes}}.', { nomes })}${comoLider}`
}

/** Os ministérios que a pessoa lidera de verdade (para avisar ao rebaixar o papel para membro). */
export function ministeriosQueLidera(pessoa: Membro): MinisterioDaPessoa[] {
  return emOrdemDeLideranca(
    participacoesAtivas(pessoa.ministerios).filter((m) => m.funcao === 'lider'),
  )
}

/** "Ana continua líder dos ministérios Música e Recepção e organiza os encontros deles." */
export function textoDaLiderancaQueFica(
  pessoa: Membro,
  t: Traduzir = traduzirAgora,
): string | null {
  const lidera = ministeriosQueLidera(pessoa)
  if (lidera.length === 0) return null
  const nomes = nomesEmFrase(
    lidera.map((m) => m.nome),
    t,
  )
  return t('{{nome}} continua líder do ministério {{nomes}} e organiza os encontros dele.', {
    nome: pessoa.nome,
    nomes,
    n: lidera.length,
    plural: '{{nome}} continua líder dos ministérios {{nomes}} e organiza os encontros deles.',
  })
}
