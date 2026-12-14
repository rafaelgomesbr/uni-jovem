import { router, type Href } from 'expo-router'

import { usePode, usePodeEmAlgumMinisterio } from '@/funcionalidades/comunidade/permissoes'
import { useIdioma, type Traduzir } from '@/i18n'
import { MenuDeAcoes, type AcaoDoMenu } from '@/ui/FolhaNaTela'
import type { NomeDoIcone } from '@/ui/Icone'

interface Fazer {
  icone: NomeDoIcone
  titulo: string
  descricao: string
  destino: Href
}

type Pode = ReturnType<typeof usePode>
type PodeEmAlgum = ReturnType<typeof usePodeEmAlgumMinisterio>

/**
 * As ações do botão Novo (D126, protótipo da versão C). Quem organiza (cria encontro em algum
 * ministério) vê as da liderança; quem serve vê as suas. Cada linha só aparece se a matriz deixa:
 * o líder de um ministério que não manda aviso para a igreja toda não vê "Mandar um aviso".
 */
export function acoesDoNovo(t: Traduzir, pode: Pode, podeEmAlgum: PodeEmAlgum): Fazer[] {
  const so = (lista: (Fazer | false)[]) => lista.filter((a): a is Fazer => !!a)
  if (podeEmAlgum('evento', 'criar')) {
    return so([
      {
        icone: 'agenda',
        titulo: t('Marcar um encontro'),
        descricao: t('Culto, ensaio, ação social'),
        destino: '/evento/novo',
      },
      podeEmAlgum('escala', 'atribuir') && {
        icone: 'comunidade',
        titulo: t('Chamar alguém para servir'),
        descricao: t('Num encontro que já está marcado'),
        destino: '/chamar',
      },
      pode('aviso', 'publicar') && {
        icone: 'sino',
        titulo: t('Mandar um aviso'),
        descricao: t('Para toda a comunidade'),
        destino: '/avisos/novo',
      },
      pode('convite', 'criar') && {
        icone: 'perfil',
        titulo: t('Convidar uma pessoa'),
        descricao: t('Por link ou pelo QR da parede'),
        destino: '/convidar',
      },
    ])
  }
  return so([
    pode('pedido_oracao', 'criar') && {
      icone: 'orar',
      titulo: t('Pedir oração'),
      descricao: t('A comunidade ora com você'),
      destino: '/oracao/novo',
    },
    pode('pedido_oracao', 'criar') && {
      icone: 'inicio',
      titulo: t('Agradecer'),
      descricao: t('Conte o que deu certo'),
      destino: '/oracao/novo?tipo=agradecimento',
    },
    pode('disponibilidade', 'informar', { proprio: true }) && {
      icone: 'agenda',
      titulo: t('Avisar que não posso num dia'),
      descricao: t('A liderança vê antes de montar a escala'),
      destino: '/agenda?vista=disponibilidade',
    },
    pode('sugestao', 'criar') && {
      icone: 'musica',
      titulo: t('Sugerir uma música'),
      descricao: t('Para os próximos encontros'),
      destino: '/sugestoes/nova?sobre=musica',
    },
  ])
}

/** As ações que a pessoa pode fazer agora (vazio sem comunidade ou só para consulta). */
export function useAcoesDoNovo(): Fazer[] {
  const { t } = useIdioma()
  return acoesDoNovo(t, usePode(), usePodeEmAlgumMinisterio())
}

/** A folha "O que você quer fazer?", aberta pelo botão Novo da barra. */
export function FolhaOQueFazer({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const { t } = useIdioma()
  const acoes = useAcoesDoNovo()
  return (
    <MenuDeAcoes
      aberto={aberta}
      titulo={t('O que você quer fazer?')}
      aoFechar={aoFechar}
      acoes={acoes.map((a): AcaoDoMenu => ({
        titulo: a.titulo,
        descricao: a.descricao,
        icone: a.icone,
        navega: true,
        aoPressionar: () => router.push(a.destino),
      }))}
    />
  )
}
