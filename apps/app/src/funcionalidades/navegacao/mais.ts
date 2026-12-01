import type { Href } from 'expo-router'

import { useIdioma } from '@/i18n'
import type { NomeDoIcone } from '@/ui/Icone'

import { usePode } from '../comunidade/permissoes'
import { usePermissoesDaFrequencia } from '../frequencia/permissoes'

export interface ItemDoMais {
  href: Href
  rotulo: string
  descricao: string
  icone: NomeDoIcone
}

export interface GrupoDoMais {
  titulo: string
  itens: ItemDoMais[]
}

/**
 * Os módulos da comunidade que não são aba (D57, D68): atalhos na aba
 * Comunidade e, na web larga, na barra lateral. Cada item só aparece para
 * quem pode usá-lo (mesma matriz da API; quem decide é sempre a API).
 */
export function useGruposDoMais(): GrupoDoMais[] {
  const pode = usePode()
  const { t } = useIdioma()
  // "Quem está sumido" (F23): a organização e quem lidera um ministério, com caminho fixo aqui.
  const { verSumidos } = usePermissoesDaFrequencia()
  // "Louvor" é de toda a comunidade (D73): o repertório e a banda do encontro são de leitura para todos.
  const comunidade: ItemDoMais[] = [
    {
      href: '/avisos',
      rotulo: t('Avisos'),
      descricao: t('Recados da organização.'),
      icone: 'aviso',
    },
    {
      href: '/ministerios',
      rotulo: t('Ministérios'),
      descricao: t('Os grupos da igreja, quem lidera e quem participa.'),
      icone: 'comunidade',
    },
    ...(verSumidos
      ? [
          {
            href: '/quem-esta-sumido' as const,
            rotulo: t('Quem está sumido'),
            descricao: t('Quem faltou aos últimos encontros. Vale uma mensagem.'),
            icone: 'pessoa' as const,
          },
        ]
      : []),
    {
      href: '/oracao',
      rotulo: t('Pedidos de oração'),
      descricao: t('Cada pedido mostra quem pode ler.'),
      icone: 'oracao',
    },
    {
      href: '/sugestoes',
      rotulo: t('Sugestões'),
      descricao: pode('sugestao', 'moderar')
        ? t('Ideias da comunidade para analisar e responder.')
        : t('Mande uma ideia, se quiser sem mostrar seu nome.'),
      icone: 'sugestao',
    },
    {
      href: '/louvor',
      rotulo: t('Louvor'),
      descricao: t('Repertório do encontro e quem toca.'),
      icone: 'musica',
    },
    {
      href: '/conteudos',
      rotulo: t('Biblioteca'),
      descricao: t('Músicas, músicos e palestrantes da comunidade.'),
      icone: 'conteudo',
    },
  ]
  const organizacao: ItemDoMais[] = [
    ...(pode('relatorio', 'ler')
      ? [
          {
            href: '/relatorios' as const,
            rotulo: t('Relatórios'),
            descricao: t('Presença, inscrições, convocações e atividade; exportar CSV.'),
            icone: 'relatorio' as const,
          },
        ]
      : []),
    ...(pode('evento', 'editar')
      ? [
          {
            href: '/locais' as const,
            rotulo: t('Locais'),
            descricao: t('Editar e arquivar os locais dos encontros.'),
            icone: 'local' as const,
          },
        ]
      : []),
    ...(pode('modelo', 'ler')
      ? [
          {
            href: '/modelos' as const,
            rotulo: t('Modelos'),
            descricao: t('Modelos de encontro da comunidade.'),
            icone: 'modelo' as const,
          },
        ]
      : []),
    ...(pode('denuncia', 'ler')
      ? [
          {
            href: '/denuncias' as const,
            rotulo: t('Denúncias'),
            descricao: t('Conteúdos apontados como problema.'),
            icone: 'denuncia' as const,
          },
        ]
      : []),
  ]
  return [
    { titulo: t('Comunidade'), itens: comunidade },
    ...(organizacao.length ? [{ titulo: t('Organização'), itens: organizacao }] : []),
  ]
}
