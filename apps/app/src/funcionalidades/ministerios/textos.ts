import { NOME_DO_ENCONTRO_GERAL, type FuncaoNoMinisterio } from '@uj/dominio'

import { traduzirAgora } from '@/i18n/idiomaAtivo'
import { paraTraduzir, type Traduzir } from '@/i18n/traduzir'
import type { MinisterioDoEncontro } from '@/servicos/contratoDosMinisterios'
import type { TomDoChip } from '@/ui/Chip'
import type { NomeDoIcone } from '@/ui/Icone'

/**
 * Ministérios (ADR 0010): as regras de tela, sem React, para testar à parte. As palavras são as
 * da igreja: "Ministério", "Líder do ministério", "Geral (toda a igreja)", "Pessoas do ministério".
 *
 * D102: as funções recebem o `t` da tela (sem ele, traduzem no idioma desta hora).
 */

/** O valor da opção "Geral (toda a igreja)" nas listas de escolha (o encontro sem ministério). */
export const GERAL = 'geral'

/** O desenho de cada ministério, pela primeira área que ele cuida. Sem área conhecida, o geral. */
const ICONE_DA_AREA: Readonly<Record<string, NomeDoIcone>> = {
  musica_cantar: 'musica',
  musica_tocar: 'musica',
  sonoplastia: 'musica',
  recepcao: 'coracao',
  diaconato: 'coracao',
  ministerio_da_crianca: 'criancas',
  escola_sabatina_infantil: 'criancas',
  aventureiros: 'criancas',
  desbravadores: 'criancas',
  adolescentes: 'jovens',
  ministerio_jovem: 'jovens',
  classe_jovem: 'jovens',
  universitarios: 'jovens',
  escola_sabatina: 'conteudo',
  intercessao: 'oracao',
}

export function iconeDoMinisterio(areas: readonly string[]): NomeDoIcone {
  for (const area of areas) {
    const icone = ICONE_DA_AREA[area]
    if (icone) return icone
  }
  return 'comunidade'
}

/** "Ninguém ainda", "1 pessoa", "5 pessoas". */
export function textoDasPessoas(n: number, t: Traduzir = traduzirAgora): string {
  if (n === 0) return t('Ninguém ainda')
  return t('1 pessoa', { n, plural: '{{n}} pessoas' })
}

/**
 * A linha embaixo do nome do ministério (D135): "Júlia Ramos lidera 4 pessoas.", "Júlia e Pedro
 * lideram 6 pessoas.", "Júlia Ramos lidera, ainda sem mais ninguém." e, sem líder, "4 pessoas.
 * Ninguém lidera ainda.".
 */
export function fraseDaLideranca(
  lideres: readonly string[],
  outras: number,
  t: Traduzir = traduzirAgora,
): string {
  if (lideres.length === 0) {
    if (outras === 0) return t('Ninguém ainda')
    return t('1 pessoa. Ninguém lidera ainda.', {
      n: outras,
      plural: '{{n}} pessoas. Ninguém lidera ainda.',
    })
  }
  const nomes = nomesEmFrase(lideres, t)
  if (outras === 0) {
    return lideres.length === 1
      ? t('{{nomes}} lidera, ainda sem mais ninguém.', { nomes })
      : t('{{nomes}} lideram, ainda sem mais ninguém.', { nomes })
  }
  return lideres.length === 1
    ? t('{{nomes}} lidera 1 pessoa.', {
        nomes,
        n: outras,
        plural: '{{nomes}} lidera {{n}} pessoas.',
      })
    : t('{{nomes}} lideram 1 pessoa.', {
        nomes,
        n: outras,
        plural: '{{nomes}} lideram {{n}} pessoas.',
      })
}

/** "Juntos" em português: "Ana", "Ana e Beto", "Ana, Beto e Caio". */
export function nomesEmFrase(nomes: readonly string[], t: Traduzir = traduzirAgora): string {
  if (nomes.length <= 1) return nomes[0] ?? ''
  return t('{{primeiros}} e {{ultimo}}', {
    primeiros: nomes.slice(0, -1).join(', '),
    ultimo: nomes[nomes.length - 1]!,
  })
}

/** "Líder: Júlia Ramos", "Líderes: Júlia Ramos e Paulo Lima", "Sem líder ainda". */
export function textoDosLideres(
  lideres: readonly { nome: string }[],
  t: Traduzir = traduzirAgora,
): string {
  if (lideres.length === 0) return t('Sem líder ainda')
  const nomes = nomesEmFrase(
    lideres.map((l) => l.nome),
    t,
  )
  return t('Líder: {{nomes}}', { nomes, n: lideres.length, plural: 'Líderes: {{nomes}}' })
}

/** O selo de quem está no ministério: texto, tom e ícone (a cor nunca é o único sinal). */
export function seloDaMinhaFuncao(
  funcao: FuncaoNoMinisterio | null,
): { texto: string; tom: TomDoChip; icone: NomeDoIcone } | null {
  // D102: textos marcados; quem mostra traduz com `t(selo.texto)`.
  if (funcao === 'lider')
    return { texto: paraTraduzir('Você lidera'), tom: 'neutro', icone: 'missao' }
  if (funcao === 'membro')
    return { texto: paraTraduzir('Você participa'), tom: 'sucesso', icone: 'check' }
  return null
}

/** O nome que a etiqueta do encontro mostra: o do ministério ou "Geral (toda a igreja)". */
export function nomeDoMinisterioDoEncontro(
  ministerio: MinisterioDoEncontro | null | undefined,
  t: Traduzir = traduzirAgora,
) {
  return ministerio?.nome ?? t(NOME_DO_ENCONTRO_GERAL)
}

export interface OpcaoDeMinisterio {
  valor: string
  rotulo: string
  descricao?: string
}

/**
 * "De qual ministério?" no Novo encontro, no Igual ao último e nos Dados do encontro (ADR 0010).
 * A organização escolhe entre "Geral (toda a igreja)" e todos os ministérios, e começa no Geral. Quem
 * só lidera escolhe entre os ministérios dele (nunca o Geral); liderando um só, ele já vem marcado.
 * `mostrar` é falso quando não há o que escolher (a igreja ainda não tem ministérios).
 */
export function escolhaDoMinisterio({
  organiza,
  ministerios,
  lidero,
  atual,
  t = traduzirAgora,
}: {
  organiza: boolean
  ministerios: readonly { id: string; nome: string }[]
  lidero: readonly string[]
  /** O ministério que o encontro já tem (editar, cópia); `null` é Geral; `undefined`, encontro novo. */
  atual?: { id: string; nome: string } | null
  /** O `t` da tela (D102). */
  t?: Traduzir
}): { mostrar: boolean; opcoes: OpcaoDeMinisterio[]; padrao: string | null } {
  const meus = organiza ? ministerios : ministerios.filter((m) => lidero.includes(m.id))
  const opcoes: OpcaoDeMinisterio[] = [
    ...(organiza
      ? [
          {
            valor: GERAL,
            rotulo: t(NOME_DO_ENCONTRO_GERAL),
            descricao: t('Só a organização cuida dele'),
          },
        ]
      : []),
    ...meus.map((m) => ({ valor: m.id, rotulo: m.nome })),
  ]
  // O encontro que já é de um ministério que saiu da lista (arquivado) continua mostrando o dele.
  if (atual && !opcoes.some((o) => o.valor === atual.id)) {
    opcoes.push({ valor: atual.id, rotulo: atual.nome, descricao: t('Ministério arquivado') })
  }
  const padrao =
    atual !== undefined
      ? (atual?.id ?? (organiza ? GERAL : null))
      : organiza
        ? GERAL
        : meus.length === 1
          ? meus[0]!.id
          : null
  return {
    mostrar: organiza ? ministerios.length > 0 || !!atual : opcoes.length > 0,
    opcoes,
    padrao,
  }
}

/** O `ministerioId` do corpo a partir da escolha da tela (`GERAL` vira `null`). */
export function ministerioIdDaEscolha(valor: string | null): string | null {
  return !valor || valor === GERAL ? null : valor
}

/**
 * Filtro da Agenda (ADR 0010): todos, os ministérios em que a pessoa está, só os encontros Gerais
 * (sem ministério) ou um ministério.
 */
export type FiltroDeMinisterio = 'todos' | 'meus' | 'geral' | `ministerio:${string}`

/** O que a API recebe em `?ministerio=` para o filtro (`geral` ou o id); `null` não filtra lá. */
export function ministerioDoFiltro(filtro: FiltroDeMinisterio): string | null {
  if (filtro === 'geral') return GERAL
  return filtro.startsWith('ministerio:') ? filtro.slice('ministerio:'.length) : null
}

/**
 * O filtro que vale: o escolhido, ou "todos" quando ele não existe mais (o ministério foi
 * arquivado e saiu da lista, ou a pessoa deixou de participar de todos). Nunca fica preso num
 * filtro que a tela já não mostra.
 */
export function filtroValido(
  filtro: FiltroDeMinisterio,
  ministerios: readonly { id: string }[] | undefined,
  meus: readonly string[],
): FiltroDeMinisterio {
  if (!ministerios) return filtro
  if (filtro === 'meus') return meus.length > 0 ? filtro : 'todos'
  if (filtro === 'geral') return ministerios.length > 0 ? filtro : 'todos'
  if (filtro.startsWith('ministerio:')) {
    const id = filtro.slice('ministerio:'.length)
    return ministerios.some((m) => m.id === id) ? filtro : 'todos'
  }
  return filtro
}

export function filtrarPorMinisterio<E extends { ministerio?: { id: string } | null }>(
  eventos: readonly E[],
  filtro: FiltroDeMinisterio,
  meus: readonly string[],
): E[] {
  if (filtro === 'todos') return [...eventos]
  if (filtro === 'meus') {
    return eventos.filter((e) => !!e.ministerio && meus.includes(e.ministerio.id))
  }
  if (filtro === 'geral') return eventos.filter((e) => !e.ministerio)
  const id = filtro.slice('ministerio:'.length)
  return eventos.filter((e) => e.ministerio?.id === id)
}

/** "Acrescentando Bruno ao ministério Música." e as outras frases da contagem do Desfazer. */
export const frasesDoMinisterio = {
  acrescentando: (pessoa: string, ministerio: string, t: Traduzir = traduzirAgora) =>
    t('Acrescentando {{pessoa}} ao ministério {{ministerio}}. {{pessoa}} recebe um aviso.', {
      pessoa,
      ministerio,
    }),
  tirando: (pessoa: string, ministerio: string, t: Traduzir = traduzirAgora) =>
    t('Tirando {{pessoa}} do ministério {{ministerio}}.', { pessoa, ministerio }),
  nomeando: (pessoa: string, ministerio: string, t: Traduzir = traduzirAgora) =>
    t('{{pessoa}} vai ser líder do ministério {{ministerio}}. {{pessoa}} recebe um aviso.', {
      pessoa,
      ministerio,
    }),
  tirandoLider: (pessoa: string, t: Traduzir = traduzirAgora) =>
    t('{{pessoa}} deixa de ser líder e continua no ministério.', { pessoa }),
  tirandoLiderGuardado: (pessoa: string, t: Traduzir = traduzirAgora) =>
    t('{{pessoa}} deixa de ser líder. Se voltar, volta ao ministério como membro.', { pessoa }),
}

/**
 * A pergunta de "Sair do ministério". O último líder fica sabendo que o ministério fica sem líder e
 * que a organização será avisada (a API avisa).
 */
export function mensagemDeSairDoMinisterio(
  ministerio: string,
  { lider, ultimoLider }: { lider: boolean; ultimoLider: boolean },
  t: Traduzir = traduzirAgora,
): string {
  if (!lider) {
    return t(
      'Você deixa de participar do ministério {{ministerio}}. Para voltar, toque em Quero participar.',
      { ministerio },
    )
  }
  return ultimoLider
    ? t(
        'Você deixa de ser líder e de organizar os encontros do ministério {{ministerio}}. Você é o único líder: o ministério fica sem líder, e a organização será avisada. Para voltar, fale com a organização.',
        { ministerio },
      )
    : t(
        'Você deixa de ser líder e de organizar os encontros do ministério {{ministerio}}. Para voltar, fale com a organização.',
        { ministerio },
      )
}

/**
 * A pergunta antes de trocar o ministério de um encontro que já tem gente convocada (ADR 0010):
 * quem deixa de cuidar e quem passa a cuidar, em frase inteira. `null` é o Geral.
 */
export function fraseDaTrocaDeMinisterio(
  de: string | null,
  para: string | null,
  { varios = false }: { varios?: boolean } = {},
  t: Traduzir = traduzirAgora,
): string {
  const n = varios ? 2 : 1
  if (de && para) {
    return t(
      'Os líderes de {{de}} deixam de cuidar deste encontro e os de {{para}} passam a cuidar.',
      {
        de,
        para,
        n,
        plural:
          'Os líderes de {{de}} deixam de cuidar destes encontros e os de {{para}} passam a cuidar.',
      },
    )
  }
  if (para) {
    return t('Os líderes de {{para}} passam a cuidar deste encontro, junto com a organização.', {
      para,
      n,
      plural: 'Os líderes de {{para}} passam a cuidar destes encontros, junto com a organização.',
    })
  }
  if (de) {
    return t(
      'Os líderes de {{de}} deixam de cuidar deste encontro. Ele fica só com a organização.',
      {
        de,
        n,
        plural:
          'Os líderes de {{de}} deixam de cuidar destes encontros. Eles ficam só com a organização.',
      },
    )
  }
  return ''
}

/**
 * Trocar o ministério de uma repetição (D92): a API passa TODAS as próximas datas para o ministério
 * novo, inclusive as editadas à parte. A pergunta diz isso, para ninguém achar que alguma fica.
 */
export function fraseDasDatasDaTroca(
  escopo: 'serie' | 'a_partir_de',
  para: string | null,
  t: Traduzir = traduzirAgora,
): string {
  const destino = para
    ? t('o ministério {{nome}}', { nome: para })
    : t('o {{nome}}', { nome: t(NOME_DO_ENCONTRO_GERAL) })
  return escopo === 'serie'
    ? t(
        'Todas as próximas datas da repetição passam para {{destino}}, inclusive as que foram editadas à parte.',
        { destino },
      )
    : t(
        'Esta data e as próximas passam para {{destino}}, inclusive as que foram editadas à parte.',
        { destino },
      )
}

/** "Há 1 encontro marcado para frente." e o plural, para a pergunta de arquivar. */
export function fraseDosEncontrosFuturos(n: number, t: Traduzir = traduzirAgora): string {
  return t('Há 1 encontro marcado para frente.', {
    n,
    plural: 'Há {{n}} encontros marcados para frente.',
  })
}
