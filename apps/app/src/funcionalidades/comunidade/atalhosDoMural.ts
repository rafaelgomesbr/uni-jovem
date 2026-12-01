import type { Href } from 'expo-router'

import { useIdioma } from '@/i18n'
import type { NomeDoIcone } from '@/ui/Icone'

import { usePermissoesDaFrequencia } from '../frequencia/permissoes'
import { usePode, usePodeEmAlgumMinisterio, useSoParaConsulta } from './permissoes'

export interface AtalhoDoMural {
  href: Href
  rotulo: string
  descricao: string
  icone: NomeDoIcone
}

export interface AcaoRapida {
  id: 'pedir_oracao' | 'sugerir' | 'novo_aviso' | 'convidar'
  titulo: string
  icone: NomeDoIcone
  href: Href
  /** O que a ação precisa para valer: avisar gente ou publicar texto exige internet. */
  motivoSemInternet: string
}

/**
 * Tudo que a aba Comunidade oferece além do que vem da API do mural, decidido pela
 * matriz de permissões (a API decide de verdade; aqui só se evita oferecer o impossível):
 *
 * - **Ações rápidas:** quem organiza ganha "Novo aviso" e, se a matriz deixa, "Convidar";
 *   o par se completa com "Pedir oração" e "Sugerir uma ideia" quando falta (o organizador
 *   não convida: só a administração cria convite). O membro tem as duas últimas.
 * - **Mais:** Ministérios (todos, ADR 0010), Tenho interesse (todos), Quem quer ajudar (liderança
 *   e líderes de ministério, D85), Quem está sumido (idem, F23), Biblioteca, Louvor (de toda a comunidade: o repertório e a banda
 *   são de todos, D73) e Sugestões.
 * - **Organização:** o que a matriz libera, dobrado na tela. Comunidade que não está ativa
 *   (suspensa) não convida nem muda configuração.
 */
export function useAtalhosDoMural(ativa: boolean) {
  const { t } = useIdioma()
  const pode = usePode()
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  // ADR 0011: só para consulta, nenhuma ação rápida grava (a faixa explica o porquê).
  const soConsulta = useSoParaConsulta()
  const modera = pode('sugestao', 'moderar')
  // "Quem está sumido" (F23): a organização e quem lidera um ministério.
  const { verSumidos } = usePermissoesDaFrequencia()

  const pedirOracao: AcaoRapida = {
    id: 'pedir_oracao',
    titulo: t('Pedir oração'),
    icone: 'oracao',
    href: '/oracao/novo',
    motivoSemInternet: t('Precisa de internet para publicar. O texto não é guardado no aparelho.'),
  }
  const sugerir: AcaoRapida = {
    id: 'sugerir',
    titulo: t('Sugerir uma ideia'),
    icone: 'sugestao',
    href: '/sugestoes/nova',
    motivoSemInternet: t('Precisa de internet para enviar a ideia.'),
  }
  const daOrganizacao: AcaoRapida[] = [
    ...(pode('aviso', 'publicar')
      ? [
          {
            id: 'novo_aviso' as const,
            titulo: t('Novo aviso'),
            icone: 'aviso' as const,
            href: '/avisos/novo' as const,
            motivoSemInternet: t('Precisa de internet para avisar as pessoas.'),
          },
        ]
      : []),
    ...(pode('convite', 'criar') && ativa
      ? [
          {
            id: 'convidar' as const,
            titulo: t('Convidar'),
            icone: 'convidar' as const,
            href: '/convidar' as const,
            motivoSemInternet: t('Precisa de internet para criar o convite.'),
          },
        ]
      : []),
  ]
  const acoes: AcaoRapida[] = soConsulta
    ? []
    : daOrganizacao.length >= 2
      ? daOrganizacao.slice(0, 2)
      : daOrganizacao.length === 1
        ? [...daOrganizacao, pedirOracao]
        : [pedirOracao, sugerir]

  const mais: AtalhoDoMural[] = [
    ...(pode('ministerio', 'ler')
      ? [
          {
            href: '/ministerios' as const,
            rotulo: t('Ministérios'),
            descricao: t('Os grupos da igreja, quem lidera e quem participa.'),
            icone: 'comunidade' as const,
          },
        ]
      : []),
    {
      href: '/tenho-interesse',
      rotulo: t('Tenho interesse'),
      descricao: t('Diga em que área da igreja você gostaria de servir.'),
      icone: 'tenhoInteresse',
    },
    // O líder de um ministério também vê (só quem marcou as áreas do ministério dele).
    ...(podeEmAlgum('interesse', 'ler')
      ? [
          {
            href: '/quem-quer-ajudar' as const,
            rotulo: t('Quem quer ajudar'),
            descricao: t('As áreas em que cada pessoa gostaria de servir.'),
            icone: 'pessoas' as const,
          },
        ]
      : []),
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
      href: '/conteudos',
      rotulo: t('Biblioteca'),
      descricao: t('Músicas, músicos e palestrantes da comunidade.'),
      icone: 'conteudo',
    },
    {
      href: '/louvor',
      rotulo: t('Louvor'),
      descricao: t('Repertório do encontro e quem toca.'),
      icone: 'musica',
    },
    {
      href: '/sugestoes',
      rotulo: t('Sugestões'),
      descricao: modera
        ? t('Ideias da comunidade para analisar e responder.')
        : t('Mande uma ideia, se quiser sem mostrar seu nome.'),
      icone: 'sugestao',
    },
  ]

  const organizacao: AtalhoDoMural[] = [
    ...(pode('relatorio', 'ler')
      ? [
          {
            href: '/relatorios' as const,
            rotulo: t('Relatórios'),
            descricao: t('Presença, inscrições, convocações e atividade.'),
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
    ...(pode('evento', 'limpar_proximos') && ativa
      ? [
          {
            href: '/limpar-proximos-encontros' as const,
            rotulo: t('Limpar próximos encontros'),
            descricao: t('Apaga ou cancela de uma vez os encontros que ainda não começaram.'),
            icone: 'excluir' as const,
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
    ...(pode('comunidade', 'configurar') && ativa
      ? [
          {
            href: '/configurar-comunidade' as const,
            rotulo: t('Configurações'),
            descricao: t('Nome, cor, logotipo, cidade e quem pode entrar.'),
            icone: 'ajustes' as const,
          },
          {
            href: '/codigo-da-comunidade' as const,
            rotulo: t('Código da comunidade'),
            descricao: t('Código, QR e envio pelo WhatsApp.'),
            icone: 'qr' as const,
          },
        ]
      : []),
    // ADR 0011: as Configurações (onde mora a exclusão) somem na consulta, mas excluir a
    // comunidade continua com a administração: o caminho fica aqui.
    ...(soConsulta && pode('comunidade', 'excluir')
      ? [
          {
            href: '/excluir-comunidade' as const,
            rotulo: t('Excluir a comunidade'),
            descricao: t('Apaga a comunidade depois de 30 dias. Dá para desfazer até lá.'),
            icone: 'excluir' as const,
          },
        ]
      : []),
  ]

  return {
    acoes,
    mais,
    organizacao,
    /** "Pedidos de entrada e convites": a administração e o organizador (pedidos) ou só a administração (convites). */
    verPedidosEConvites: pode('pedido_entrada', 'ler') || pode('convite', 'listar'),
    verPedidos: pode('pedido_entrada', 'ler'),
  }
}
