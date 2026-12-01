import { useQueries } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type {
  DetalheDoMinisterio,
  EncontroDoMinisterio,
  MinisterioDaPessoa,
} from '@/servicos/contratoDosMinisterios'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { Texto } from '@/ui/Texto'
import { falarQuando, formatarQuando } from '@/utilidades/datas'

import { naComunidade } from '../eventos/consultas'
import { noMinisterio } from '../eventos/noMinisterio'

/** O próximo encontro entre os ministérios que a pessoa lidera, com o nome do ministério. */
export function proximoDosMinisterios(
  detalhes: readonly (Pick<DetalheDoMinisterio, 'id' | 'nome' | 'proximosEncontros'> | undefined)[],
  { semEste, agora = new Date() }: { semEste: string | null; agora?: Date },
): { encontro: EncontroDoMinisterio; ministerio: { id: string; nome: string } } | null {
  const candidatos = detalhes.flatMap((d) =>
    (d?.proximosEncontros ?? [])
      .filter(
        (e) =>
          e.id !== semEste &&
          e.status !== 'cancelado' &&
          Date.parse(e.inicio) + e.duracaoMin * 60_000 > agora.getTime(),
      )
      .map((encontro) => ({ encontro, ministerio: { id: d!.id, nome: d!.nome } })),
  )
  candidatos.sort((a, b) => Date.parse(a.encontro.inicio) - Date.parse(b.encontro.inicio))
  return candidatos[0] ?? null
}

/**
 * O que é de quem organiza, no Início de quem lidera um ministério sem ser da organização (ADR
 * 0010): o próximo encontro do ministério dele, com os atalhos de quem organiza ("Abrir o
 * encontro", "Convocar"). Aparece quando o cartão do momento é de um encontro que ele não organiza
 * (o Geral ou de outro ministério). Sem encontro marcado no ministério, o caminho para marcar.
 */
export function ProximoDoMinisterio({
  comunidadeId,
  lidera,
  semEste,
  fuso,
  agora,
}: {
  comunidadeId: string
  /** Os ministérios que a pessoa lidera (da sessão). */
  lidera: readonly MinisterioDaPessoa[]
  /** O encontro do cartão do momento: não se repete aqui. */
  semEste: string | null
  fuso: string
  /** O relógio do servidor (o `agora` do momento): encontro que já terminou não entra. */
  agora: Date
}) {
  const { t, idioma } = useIdioma()
  const consultas = useQueries({
    queries: lidera.map((m) => ({
      queryKey: CHAVES.ministerio(comunidadeId, m.id),
      queryFn: () =>
        api.get<DetalheDoMinisterio>(`${naComunidade(comunidadeId)}/ministerios/${m.id}`),
    })),
  })
  // Enquanto carrega ou sem rede, o bloco não aparece: o cartão do momento já está na tela.
  if (
    lidera.length === 0 ||
    consultas.some((c) => c.isPending) ||
    consultas.every((c) => c.error)
  ) {
    return null
  }
  const proximo = proximoDosMinisterios(
    consultas.map((c) => c.data),
    { semEste, agora },
  )

  if (!proximo) {
    const nomes = lidera.map((m) => m.nome)
    return (
      <CartaoDeVidro sobrancelha={t('Você lidera')}>
        <Texto variante="corpo">
          {nomes.length === 1
            ? t('Nenhum encontro do ministério {{ministerio}} marcado.', {
                ministerio: nomes[0] ?? '',
              })
            : t('Nenhum encontro dos ministérios que você lidera marcado.')}
        </Texto>
        <Botao
          titulo={t('Marcar um encontro')}
          icone="adicionar"
          variante="secundario"
          larguraTotal
          // Liderando um só, o Novo encontro já vem nele; com vários, a pessoa escolhe lá.
          aoPressionar={() =>
            router.push(noMinisterio('/evento/novo', lidera.length === 1 ? lidera[0]!.id : null))
          }
        />
      </CartaoDeVidro>
    )
  }

  const { encontro, ministerio } = proximo
  const rascunho = encontro.status === 'rascunho'
  const params = { eventoId: encontro.id }
  return (
    <CartaoDeVidro
      sobrancelha={t('Próximo encontro de {{ministerio}}', { ministerio: ministerio.nome })}
    >
      <View style={{ gap: ESPACO.e4 }}>
        <Texto variante="tituloItem" accessibilityRole="header">
          {encontro.titulo}
        </Texto>
        <Texto
          variante="corpo"
          cor="textoSuave"
          accessibilityLabel={falarQuando(encontro.inicio, fuso, idioma)}
        >
          {formatarQuando(encontro.inicio, fuso, idioma)}
        </Texto>
        {rascunho ? (
          <View style={{ alignItems: 'flex-start' }}>
            <Chip tom="alerta" icone="editar" texto={t('Rascunho: ainda não publicado')} />
          </View>
        ) : null}
      </View>
      <ParDeBotoes empilhar>
        <Botao
          titulo={t('Abrir o encontro')}
          rotuloAcessivel={t('Abrir o encontro {{encontro}}', { encontro: encontro.titulo })}
          aoPressionar={() => router.push({ pathname: '/evento/[eventoId]', params })}
        />
        <Botao
          titulo={t('Convocar')}
          icone="convidar"
          variante="secundario"
          rotuloAcessivel={t('Convocar pessoas para {{encontro}}', { encontro: encontro.titulo })}
          aoPressionar={() =>
            router.push({
              pathname: '/evento/[eventoId]',
              params: { ...params, aba: 'convocados' },
            })
          }
        />
      </ParDeBotoes>
    </CartaoDeVidro>
  )
}
