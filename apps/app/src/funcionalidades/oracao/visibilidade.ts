import type { Idioma, VisibilidadeDeOracao } from '@uj/dominio'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import type { Opcao } from '@/ui/ListaDeOpcoes'

import { useMembros } from '../comunidade/consultas'

/** Nomes curtos das opções (TC-06). */
export const NOME_DA_VISIBILIDADE: Readonly<Record<VisibilidadeDeOracao, string>> = {
  somente_eu: paraTraduzir('Somente eu'),
  equipe_oracao: paraTraduzir('Equipe de oração'),
  comunidade: paraTraduzir('Comunidade'),
}

const ORDEM: Readonly<Record<VisibilidadeDeOracao, number>> = {
  somente_eu: 0,
  equipe_oracao: 1,
  comunidade: 2,
}

/** Quantas pessoas além de você leem em cada público (`null` enquanto não sabe). */
export interface Contagem {
  equipe: number | null
  comunidade: number | null
}

/** Conta com a lista de membros ativos; a própria pessoa não entra na conta. */
export function useContagemDeLeitores(comunidadeId: string): Contagem {
  const { conta } = useSessao()
  const membros = useMembros(comunidadeId)
  if (!membros.data) return { equipe: null, comunidade: null }
  const outros = membros.data.filter((m) => m.estado === 'ativo' && m.contaId !== conta?.id)
  return {
    equipe: outros.filter((m) => m.designacoes.includes('equipe_oracao')).length,
    comunidade: outros.length,
  }
}

/**
 * Textos de quem lê (D102): cada função recebe o `idioma` no fim; a tela passa o de `useIdioma()`.
 * São avisos de privacidade: frase inteira por caso, para a tradução ficar fiel.
 */

/** Texto de quem vê, mostrado ANTES de publicar (TC-06.v1). */
export function explicarVisibilidade(
  v: VisibilidadeDeOracao,
  comunidade: string,
  c: Contagem,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  switch (v) {
    case 'somente_eu':
      return t('Só você vê. Nem administradores nem o Criador do app têm tela para ler.')
    case 'equipe_oracao':
      if (c.equipe === 0) {
        return t(
          'Você e a equipe de oração da {{comunidade}} veem. Hoje ninguém está na equipe, então só você vê até alguém ser designado. Administradores só veem se estiverem na equipe.',
          { comunidade },
        )
      }
      if (c.equipe === null) {
        return t(
          'Você e as pessoas da equipe de oração da {{comunidade}} veem. Administradores só veem se estiverem na equipe.',
          { comunidade },
        )
      }
      return t(
        'Você e a {{n}} pessoa da equipe de oração da {{comunidade}} veem. Administradores só veem se estiverem na equipe.',
        {
          comunidade,
          n: c.equipe,
          plural:
            'Você e as {{n}} pessoas da equipe de oração da {{comunidade}} veem. Administradores só veem se estiverem na equipe.',
        },
      )
    case 'comunidade':
      if (c.comunidade === null) {
        return t('Você e todos os membros ativos da {{comunidade}} veem.', { comunidade })
      }
      return t('Você e todos os membros ativos da {{comunidade}} veem ({{n}} pessoa hoje).', {
        comunidade,
        n: c.comunidade,
        plural: 'Você e todos os membros ativos da {{comunidade}} veem ({{n}} pessoas hoje).',
      })
  }
}

/**
 * Quantas pessoas leem, para a descrição de cada opção (3.7.1): "Só você",
 * "4 pessoas além de você". A explicação completa vem abaixo da lista.
 */
export function contagemDaVisibilidade(
  v: VisibilidadeDeOracao,
  c: Contagem,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  if (v === 'somente_eu') return t('Só você lê.')
  const n = v === 'equipe_oracao' ? c.equipe : c.comunidade
  if (n === null)
    return v === 'equipe_oracao'
      ? t('Quem está na equipe de oração.')
      : t('Todos os membros ativos.')
  if (n === 0) return t('Hoje, ninguém além de você.')
  return t('{{n}} pessoa além de você.', { n, plural: '{{n}} pessoas além de você.' })
}

/**
 * A frase grande do resumo antes de publicar: quem lê e com que nome. "Vai aparecer como
 * Anônimo para 15 pessoas." Com a equipe vazia, diz a verdade: só a própria pessoa vê.
 */
export function quemVaiVer(
  v: VisibilidadeDeOracao,
  anonimo: boolean,
  c: Contagem,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  if (v === 'somente_eu') return t('Só você vai ver.')
  if (v === 'equipe_oracao') {
    if (c.equipe === 0) {
      return t(
        'Hoje ninguém além de você está na equipe de oração, então só você vê até alguém ser designado.',
      )
    }
    if (c.equipe === null) {
      return anonimo
        ? t('Vai aparecer como Anônimo para a equipe de oração.')
        : t('Vai aparecer com o seu nome para a equipe de oração.')
    }
    return anonimo
      ? t('Vai aparecer como Anônimo para a equipe de oração ({{n}} pessoa).', {
          n: c.equipe,
          plural: 'Vai aparecer como Anônimo para a equipe de oração ({{n}} pessoas).',
        })
      : t('Vai aparecer com o seu nome para a equipe de oração ({{n}} pessoa).', {
          n: c.equipe,
          plural: 'Vai aparecer com o seu nome para a equipe de oração ({{n}} pessoas).',
        })
  }
  if (c.comunidade === null) {
    return anonimo
      ? t('Vai aparecer como Anônimo para toda a comunidade.')
      : t('Vai aparecer com o seu nome para toda a comunidade.')
  }
  return anonimo
    ? t('Vai aparecer como Anônimo para {{n}} pessoa.', {
        n: c.comunidade,
        plural: 'Vai aparecer como Anônimo para {{n}} pessoas.',
      })
    : t('Vai aparecer com o seu nome para {{n}} pessoa.', {
        n: c.comunidade,
        plural: 'Vai aparecer com o seu nome para {{n}} pessoas.',
      })
}

export function opcoesDeVisibilidade(
  c: Contagem,
  idioma: Idioma = idiomaAtivo(),
): Opcao<VisibilidadeDeOracao>[] {
  const t = tradutorPara(idioma)
  return (Object.keys(NOME_DA_VISIBILIDADE) as VisibilidadeDeOracao[]).map((valor) => ({
    valor,
    rotulo: valor === 'somente_eu' ? t('Somente eu (padrão)') : t(NOME_DA_VISIBILIDADE[valor]),
    // O anonimato só aparece depois desta escolha: sem a dica aqui, ninguém saberia que existe.
    descricao:
      valor === 'somente_eu'
        ? contagemDaVisibilidade(valor, c, idioma)
        : `${contagemDaVisibilidade(valor, c, idioma)} ${t('Pode ser sem o seu nome.')}`,
  }))
}

/** Quantas pessoas vão ler (texto para o diálogo de confirmação). */
export function leitores(
  v: VisibilidadeDeOracao,
  c: Contagem,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  if (v === 'somente_eu') return t('Só você vai poder ler.')
  const n = v === 'equipe_oracao' ? c.equipe : c.comunidade
  if (n === null) return t('Outras pessoas vão poder ler.')
  if (n === 0) return t('Hoje ninguém além de você vai poder ler.')
  return t('{{n}} pessoa vai poder ler.', { n, plural: '{{n}} pessoas vão poder ler.' })
}

export function ampliando(de: VisibilidadeDeOracao, para: VisibilidadeDeOracao): boolean {
  return ORDEM[para] > ORDEM[de]
}
