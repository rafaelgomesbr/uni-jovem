import { router } from 'expo-router'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { NOTIFICACOES_DISPONIVEIS } from '@/servicos/notificacoesDoSistema'
import { Chip } from '@/ui/Chip'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'

import { usePode } from '../comunidade/permissoes'
import { useInicio } from '../inicio/TelaInicio'
import { usePermissaoDoSistema } from '../notificacoes/permissao'
import { useProgressoDaMissao } from './missao'

interface Missao {
  id: string
  titulo: string
  descricao: string
  feita: boolean
  ir: () => void
}

/**
 * Missões de configuração, todas opcionais. O "feito" vem do estado real
 * (perfil com WhatsApp, permissão do aparelho) ou da própria pessoa ao abrir o
 * próximo evento. Só leitura: nenhuma missão grava na API por conta própria.
 */
export function MissoesDeConfiguracao() {
  const { t } = useIdioma()
  const { conta, comunidadeAtiva } = useSessao()
  const pode = usePode()
  const permissao = usePermissaoDoSistema()
  const inicio = useInicio(comunidadeAtiva?.id ?? null)
  const { progresso, salvar } = useProgressoDaMissao()
  const feitas = progresso?.feitas ?? []
  const proximo = inicio.data?.proximosEventos[0] ?? null
  const organiza = pode('evento', 'criar')

  const missoes: Missao[] = [
    {
      id: 'perfil',
      titulo: t('Completar o perfil'),
      descricao: t('Seu WhatsApp ajuda a organização a falar com você.'),
      feita: !!conta?.whatsapp,
      ir: () => router.push('/conta'),
    },
    ...(NOTIFICACOES_DISPONIVEIS
      ? [
          {
            id: 'notificacoes',
            titulo: t('Ativar notificações'),
            descricao: t('Saiba quando for convocado ou quando um encontro mudar.'),
            feita: permissao === 'concedida',
            ir: () => router.push('/notificacoes'),
          },
        ]
      : []),
    {
      id: 'evento',
      titulo: organiza ? t('Preparar o próximo encontro') : t('Conferir o próximo encontro'),
      descricao: proximo
        ? t('{{titulo}}: confira etapas, equipe e o que falta.', { titulo: proximo.titulo })
        : organiza
          ? t('Marque o próximo encontro e monte o roteiro do seu jeito.')
          : t('Veja na agenda quando é o próximo encontro.'),
      feita: feitas.includes('evento'),
      ir: () => {
        if (progresso && !feitas.includes('evento')) {
          salvar({ ...progresso, feitas: [...feitas, 'evento'] })
        }
        if (proximo) {
          router.push({ pathname: '/evento/[eventoId]', params: { eventoId: proximo.id } })
        } else if (organiza) {
          router.push('/evento/novo')
        } else {
          router.push('/agenda')
        }
      },
    },
  ]

  const restantes = missoes.filter((m) => !m.feita).length
  return (
    <>
      <Texto variante="legenda" cor="textoSuave">
        {restantes === 0
          ? t('Tudo configurado.')
          : t('Opcional. Falta 1 item, no seu ritmo.', {
              n: restantes,
              plural: 'Opcional. Faltam {{n}} itens, no seu ritmo.',
            })}
      </Texto>
      <Lista>
        {missoes.map((m) => (
          <LinhaDeLista
            key={m.id}
            icone={m.feita ? 'confirmado' : 'pendente'}
            titulo={m.titulo}
            descricao={m.descricao}
            rotuloAcessivel={`${m.titulo}. ${m.feita ? t('Feito.') + ' ' : ''}${m.descricao}`}
            {...(m.feita ? { extra: <Chip texto={t('Feito')} tom="sucesso" icone="check" /> } : {})}
            aoPressionar={m.ir}
          />
        ))}
      </Lista>
    </>
  )
}
