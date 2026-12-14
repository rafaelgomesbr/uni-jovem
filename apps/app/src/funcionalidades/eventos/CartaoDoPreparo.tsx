import { ehEtapaDeLouvor } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'
import { formatarDuracao } from '@/utilidades/datas'

import { usePode } from '../comunidade/permissoes'
import { useEstaOnline } from '../offline/ProvedorOffline'
import { useRepertorio } from '../repertorio/consultas'
import { primeiroNome } from './listaDeQuemVai'
import { BotaoDeLembrar } from './QuemVai'
import { contarRespostas } from './respostas'
import type { LembreteDoEncontro } from './useLembrete'

type Rota =
  '/evento/[eventoId]/roteiro' | '/evento/[eventoId]/repertorio' | '/evento/[eventoId]/escala'

interface ItemDoPreparo {
  chave: string
  icone: 'roteiro' | 'musica' | 'pessoas'
  titulo: string
  descricao: string
  pronto: boolean
  /** O que falta, em poucas palavras ("Falta Davi"): só quando não está pronto. */
  falta: string | null
  rota: Rota
}

/**
 * O cartão de quem organiza no alto do encontro (D126): "Falta 1 coisa para ficar pronto" e as três
 * partes que fazem o encontro acontecer (roteiro, repertório quando há louvor, escala), cada uma com
 * "Pronto" ou o que falta, escrito, e um toque até onde se resolve. Embaixo, "Lembrar Davi" quando há
 * quem não respondeu.
 */
export function CartaoDoPreparo({
  evento,
  comunidadeId,
  lembrete,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
  lembrete: LembreteDoEncontro
}) {
  const { t } = useIdioma()
  const pode = usePode()
  const online = useEstaOnline()
  const temLouvor = evento.etapas.some((e) => ehEtapaDeLouvor(e.titulo))
  const repertorio = useRepertorio(temLouvor ? comunidadeId : null, evento.id)
  const r = contarRespostas(evento.atribuicoes)
  const recusaram = r.convocados - r.confirmados - r.pendentes
  const musicas = repertorio.data?.length ?? 0

  const itens: ItemDoPreparo[] = [
    {
      chave: 'roteiro',
      icone: 'roteiro',
      titulo: t('Roteiro'),
      descricao:
        evento.etapas.length > 0
          ? t('{{n}} etapa, {{duracao}}', {
              n: evento.etapas.length,
              duracao: formatarDuracao(evento.duracaoMin),
              plural: '{{n}} etapas, {{duracao}}',
            })
          : t('Nenhuma etapa ainda'),
      pronto: evento.etapas.length > 0,
      falta: evento.etapas.length > 0 ? null : t('Falta montar'),
      rota: '/evento/[eventoId]/roteiro',
    },
    ...(temLouvor
      ? [
          {
            chave: 'repertorio',
            icone: 'musica' as const,
            titulo: t('Repertório'),
            descricao:
              musicas > 0
                ? t('{{n}} música', { n: musicas, plural: '{{n}} músicas' })
                : t('Nenhuma música ainda'),
            // Enquanto carrega, não acusa falta.
            pronto: musicas > 0 || repertorio.isPending,
            falta: musicas > 0 || repertorio.isPending ? null : t('Falta escolher'),
            rota: '/evento/[eventoId]/repertorio' as const,
          },
        ]
      : []),
    {
      chave: 'escala',
      icone: 'pessoas',
      titulo: t('Escala'),
      descricao:
        r.convocados === 0
          ? t('Ninguém chamado ainda')
          : t('{{n}} de {{total}} confirmou', {
              n: r.confirmados,
              total: r.convocados,
              plural: '{{n}} de {{total}} confirmaram',
            }),
      pronto: r.convocados > 0 && r.confirmados === r.convocados,
      falta:
        r.convocados === 0
          ? t('Falta chamar')
          : r.pendentes === 1
            ? t('Falta {{nome}}', { nome: primeiroNome(r.nomesPendentes[0]!) })
            : r.pendentes > 1
              ? t('Faltam {{n}}', { n: r.pendentes })
              : recusaram > 0
                ? t('{{n}} não pode ir', { n: recusaram, plural: '{{n}} não podem ir' })
                : null,
      rota: '/evento/[eventoId]/escala',
    },
  ]
  const faltam = itens.filter((i) => !i.pronto).length
  const lembra =
    pode('escala', 'atribuir') && (lembrete.disponivel || lembrete.estado.fase !== 'ocioso')

  return (
    <Cartao>
      <View style={{ gap: ESPACO.e8 }}>
        <Texto variante="secao" accessibilityRole="header">
          {faltam === 0
            ? t('Tudo pronto para o encontro')
            : t('Falta {{n}} coisa para ficar pronto', {
                n: faltam,
                plural: 'Faltam {{n}} coisas para ficar pronto',
              })}
        </Texto>
        <Lista>
          {itens.map((i) => (
            <LinhaDeLista
              key={i.chave}
              icone={i.icone}
              titulo={i.titulo}
              descricao={i.descricao}
              linhasDaDescricao={0}
              extra={
                i.pronto ? (
                  <Chip situacao="aceitou" texto={t('Pronto')} />
                ) : i.falta ? (
                  <Chip texto={i.falta} tom="alerta" icone="espera" />
                ) : null
              }
              rotuloAcessivel={[i.titulo, i.descricao, i.pronto ? t('Pronto') : i.falta]
                .filter(Boolean)
                .join('. ')}
              aoPressionar={() =>
                router.push({ pathname: i.rota, params: { eventoId: evento.id } })
              }
            />
          ))}
        </Lista>
        {lembra ? <BotaoDeLembrar lembrete={lembrete} online={online} /> : null}
      </View>
    </Cartao>
  )
}
