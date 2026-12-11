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

/**
 * Tudo que a aba Comunidade oferece além do que vem da API do mural, decidido pela
 * matriz de permissões (a API decide de verdade; aqui só se evita oferecer o impossível):
 *
 * - **Novo aviso** e **Convidar:** ao lado do que elas mudam (os avisos, as pessoas), só para quem
 *   a matriz deixa e só com a comunidade ativa. Só para consulta, nenhuma das duas aparece.
 * - **Mais:** (os ministérios ficam em "Pessoas e grupos", D119) Tenho interesse (todos), Quem quer ajudar (liderança
 *   e líderes de ministério, D85), Quem está sumido (idem, F23), Biblioteca, Louvor (de toda a comunidade: o repertório e a banda
 *   são de todos, D73) e Sugestões.
 * - **Organização:** o que a matriz libera, dobrado na tela. Comunidade que não está ativa
 *   (suspensa) não convida nem muda configuração.
 */
export function useAtalhosDoMural(ativa: boolean) {
  const { t } = useIdioma()
  const pode = usePode()
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const soConsulta = useSoParaConsulta()
  const modera = pode('sugestao', 'moderar')
  // "Quem está sumido" (F23): a organização e quem lidera um ministério.
  const { verSumidos } = usePermissoesDaFrequencia()

  const mais: AtalhoDoMural[] = [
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
    /** ADR 0011: só para consulta, nada que grava é oferecido (a faixa explica o porquê). */
    podeAvisar: !soConsulta && pode('aviso', 'publicar'),
    podeConvidar: !soConsulta && ativa && pode('convite', 'criar'),
    podePublicarOracao: !soConsulta,
    mais,
    organizacao,
    /** "Pedidos de entrada e convites": a administração e o organizador (pedidos) ou só a administração (convites). */
    verPedidosEConvites: pode('pedido_entrada', 'ler') || pode('convite', 'listar'),
    verPedidos: pode('pedido_entrada', 'ler'),
  }
}
