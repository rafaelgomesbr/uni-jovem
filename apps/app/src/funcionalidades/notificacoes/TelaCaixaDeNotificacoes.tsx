import { ALTURA, ESPACO, RITMO } from '@uj/tokens'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useMemo } from 'react'
import { FlatList, Pressable, View } from 'react-native'

import { relerLideranca } from '@/estado/relerLideranca'
import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import { Aviso } from '@/ui/Aviso'
import { Botao, BotaoIcone, ParDeBotoes } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeEsqueleto, Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { Chip, type TomDoChip } from '@/ui/Chip'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import type { NomeDoIcone } from '@/ui/Icone'
import { Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { useTema } from '@/ui/tema'
import { Sol } from '@/ui/Sol'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import {
  TEXTO_DEPOIS_DE_RESPONDER,
  confirmarQueNaoPodeIr,
  useInvalidarEscalas,
  type Resposta,
} from '../escalas/consultas'
import { naComunidade } from '../eventos/consultas'
import {
  ROTULO_DA_ESPECIE,
  ROTULO_DO_DIA,
  agruparPorDia,
  destinoDaNotificacao,
  especieDaNotificacao,
  horaNaCaixa,
  rotaDoDestino,
  useCaixaDeNotificacoes,
  useMarcarComoLida,
  useMarcarTodasComoLidas,
  useNaoLidas,
  type EspecieDaNotificacao,
  type NotificacaoDaCaixa,
} from './caixa'

const abrirPreferencias = () => router.push('/notificacoes')

/** Termina com ponto, para o leitor de tela pausar entre as partes. */
function frase(texto: string): string {
  return /[.!?]$/.test(texto.trim()) ? texto.trim() : `${texto.trim()}.`
}

/**
 * Tocar abre o destino e marca como lida. Notificação de outra comunidade
 * troca a comunidade ativa antes, porque as telas de destino são da ativa.
 */
function useAbrirNotificacao() {
  const { comunidadeAtiva, comunidades, trocarComunidade } = useSessao()
  const { t } = useIdioma()
  const marcar = useMarcarComoLida()
  const consultas = useQueryClient()
  return async (n: NotificacaoDaCaixa) => {
    if (!n.lida) marcar.mutate(n.id)
    // Aviso de ministério (entrou, saiu, liderança nova ou tirada): a sessão pode estar atrás, e os
    // botões de quem organiza dependem dela (M7). Sem esperar: a tela abre já.
    if (n.tipo === 'ministerios') void relerLideranca(consultas, [n.comunidade.id])
    const destino = destinoDaNotificacao(n)
    const rota = rotaDoDestino(destino)
    if (!rota) {
      mostrarToast({ texto: t('Esse item não está mais disponível.'), tipo: 'info' })
      return
    }
    // A decisão de um pedido é da conta: quem pediu pode ainda não ser da comunidade.
    if (destino?.tela === 'meus_pedidos') {
      router.push(rota)
      return
    }
    if (n.comunidade.id !== comunidadeAtiva?.id) {
      if (!comunidades.some((c) => c.id === n.comunidade.id)) {
        mostrarToast({
          texto: t('Você não está mais em {{comunidade}}.', { comunidade: n.comunidade.nome }),
          tipo: 'info',
        })
        return
      }
      await trocarComunidade(n.comunidade.id)
    }
    router.push(rota)
  }
}

const APARENCIA_DA_ESPECIE: Readonly<
  Record<EspecieDaNotificacao, { tom: TomDoChip; icone: NomeDoIcone }>
> = {
  pedeResposta: { tom: 'alerta', icone: 'espera' },
  mudanca: { tom: 'erro', icone: 'avisoAlerta' },
  novidade: { tom: 'neutro', icone: 'sino' },
}

/**
 * Rota `/caixa-de-notificacoes` (D42, D68, D139), como no protótipo da versão C: "2 novas. Ficam
 * aqui por 30 dias.", "Marcar todas como lidas" e as notificações por dia (Hoje, Ontem, Esta semana,
 * Antes). Cada uma diz o que é ("Pede resposta", "Mudança", "Novidade") e a hora; a convocação ainda
 * sem resposta tem "Não posso" e "Aceitar" ali mesmo. Tocar abre o destino e marca como lida.
 * Rolagem infinita de 20 em 20, com "Mostrar mais antigas" para quem não rola. Os ajustes abrem
 * pelo botão do cabeçalho.
 */
export function TelaCaixaDeNotificacoes() {
  const { t } = useIdioma()
  const { data: naoLidas } = useNaoLidas()
  const descricao =
    naoLidas === undefined
      ? t('Ficam aqui por 30 dias.')
      : naoLidas > 0
        ? t('{{n}} nova. Ficam aqui por 30 dias.', {
            n: naoLidas,
            plural: '{{n}} novas. Ficam aqui por 30 dias.',
          })
        : t('Tudo lido. Ficam aqui por 30 dias.')
  return (
    <Tela
      pilha
      titulo={t('Notificações')}
      descricao={descricao}
      rolar={false}
      acoes={
        <BotaoIcone
          icone="ajustes"
          texto={t('Ajustes')}
          rotulo={t('Ajustes: quando o app me avisa')}
          aoPressionar={abrirPreferencias}
        />
      }
    >
      <ConteudoDaCaixa />
    </Tela>
  )
}

function ConteudoDaCaixa() {
  const { t } = useIdioma()
  const caixa = useCaixaDeNotificacoes()
  const { data: naoLidas = 0 } = useNaoLidas()
  const marcarTodas = useMarcarTodasComoLidas()
  const abrir = useAbrirNotificacao()
  const { comunidades } = useSessao()
  const variasComunidades = comunidades.length > 1

  const itens = useMemo(() => caixa.data?.pages.flatMap((p) => p.notificacoes) ?? [], [caixa.data])
  const grupos = useMemo(() => agruparPorDia(itens), [itens])

  if (caixa.isPending && caixa.fetchStatus === 'paused') {
    return (
      <Aviso tipo="alerta" titulo={t('Sem internet')}>
        {t('As notificações voltam quando a internet voltar.')}
      </Aviso>
    )
  }
  if (caixa.isPending) {
    return (
      <Esqueleto rotulo={t('Carregando as notificações')}>
        <View style={{ gap: ESPACO.e12 }}>
          <LinhaDeEsqueleto altura={72} />
          <LinhaDeEsqueleto altura={72} />
          <LinhaDeEsqueleto altura={72} />
        </View>
      </Esqueleto>
    )
  }
  if (caixa.isError && !caixa.data) {
    return (
      <ErroDaTela
        erro={caixa.error}
        titulo={t('Não deu para carregar as notificações.')}
        aoTentarDeNovo={() => void caixa.refetch()}
      />
    )
  }
  if (itens.length === 0) {
    return (
      <Cartao>
        <View style={{ alignItems: 'center', gap: ESPACO.e12 }}>
          <Sol pose="nascendo" lado={88} />
          <Texto variante="tituloItem" style={{ textAlign: 'center' }}>
            {t('Nenhuma novidade.')}
          </Texto>
          <Texto variante="corpo" cor="textoSuave" style={{ textAlign: 'center' }}>
            {t('Avisos, convocações e lembretes aparecem aqui.')}
          </Texto>
        </View>
      </Cartao>
    )
  }

  const temNaoLidas = naoLidas > 0 || itens.some((n) => !n.lida)
  const carregarMais = () => {
    if (caixa.hasNextPage && !caixa.isFetchingNextPage && !caixa.isFetchNextPageError) {
      void caixa.fetchNextPage()
    }
  }

  const cabecalho = temNaoLidas ? (
    <View style={{ gap: ESPACO.e12, alignItems: 'flex-start' }}>
      <Botao
        titulo={t('Marcar todas como lidas')}
        variante="terciario"
        carregando={marcarTodas.isPending}
        aoPressionar={() =>
          marcarTodas.mutate(undefined, {
            onSuccess: () =>
              mostrarToast({ texto: t('Todas as notificações foram lidas.'), tipo: 'sucesso' }),
          })
        }
      />
      {marcarTodas.isError ? (
        <AvisoDeFalha
          erro={marcarTodas.error}
          titulo={t('Não deu para marcar como lidas')}
          aoTentarDeNovo={() => marcarTodas.mutate()}
        />
      ) : null}
    </View>
  ) : null

  const rodape = caixa.isFetchingNextPage ? (
    <Esqueleto rotulo={t('Carregando mais notificações')}>
      <CartaoDeEsqueleto />
    </Esqueleto>
  ) : caixa.isFetchNextPageError ? (
    <AvisoDeFalha
      erro={caixa.error}
      titulo={t('Não deu para carregar as mais antigas')}
      aoTentarDeNovo={() => void caixa.fetchNextPage()}
    />
  ) : caixa.hasNextPage ? (
    <Botao
      titulo={t('Mostrar mais antigas')}
      variante="secundario"
      aoPressionar={() => void caixa.fetchNextPage()}
    />
  ) : null

  return (
    <FlatList
      testID="lista-de-notificacoes"
      style={{ flex: 1 }}
      data={grupos}
      keyExtractor={(g) => g.dia}
      initialNumToRender={10}
      onEndReached={carregarMais}
      onEndReachedThreshold={0.5}
      refreshing={caixa.isRefetching && !caixa.isFetchingNextPage}
      onRefresh={() => void caixa.refetch()}
      {...(cabecalho ? { ListHeaderComponent: cabecalho } : {})}
      {...(rodape ? { ListFooterComponent: rodape } : {})}
      contentContainerStyle={{ gap: RITMO.entreSecoes, paddingBottom: RITMO.entreSecoes }}
      renderItem={({ item: grupo }) => (
        <Secao titulo={t(ROTULO_DO_DIA[grupo.dia])}>
          <Cartao lista>
            <Lista>
              {grupo.itens.map((n) => (
                <ItemDaCaixa
                  key={n.id}
                  notificacao={n}
                  mostrarComunidade={variasComunidades}
                  aoPressionar={() => void abrir(n)}
                />
              ))}
            </Lista>
          </Cartao>
        </Secao>
      )}
    />
  )
}

/**
 * Uma notificação: o que ela é e a hora no alto, o título e o assunto real (D66). A convocação da
 * própria pessoa ainda sem resposta tem "Não posso" e "Aceitar" embaixo; respondida, diz como ficou.
 */
function ItemDaCaixa({
  notificacao: n,
  mostrarComunidade,
  aoPressionar,
}: {
  notificacao: NotificacaoDaCaixa
  mostrarComunidade: boolean
  aoPressionar: () => void
}) {
  const { t, idioma } = useIdioma()
  const { cores } = useTema()
  const especie = especieDaNotificacao(n)
  const aparencia = APARENCIA_DA_ESPECIE[especie]
  const hora = horaNaCaixa(n.criadoEm, new Date(), idioma)
  // Dentro do app vale o título real (o `assunto`); sem ele, o texto genérico da notificação.
  const conteudo = n.assunto ?? n.texto
  const descricao = mostrarComunidade ? `${n.comunidade.nome}. ${conteudo}` : conteudo
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          n.lida ? null : t('Nova.'),
          frase(t(ROTULO_DA_ESPECIE[especie])),
          frase(n.titulo),
          frase(conteudo),
          `${n.comunidade.nome}, ${hora}.`,
        ]
          .filter(Boolean)
          .join(' ')}
        accessibilityHint={
          n.destino || n.eventoId ? t('Abre e marca como lida.') : t('Marca como lida.')
        }
        onPress={aoPressionar}
        style={({ pressed }) => ({
          minHeight: ALTURA.linha,
          gap: ESPACO.e4,
          paddingHorizontal: RITMO.recuoDoCartao,
          paddingVertical: ESPACO.e12,
          backgroundColor: pressed ? cores.pressionado : 'transparent',
        })}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
          <Chip texto={t(ROTULO_DA_ESPECIE[especie])} tom={aparencia.tom} icone={aparencia.icone} />
          <View style={{ flex: 1 }} />
          {n.lida ? null : <Chip tom="info" texto={t('Nova')} />}
          <Texto variante="meta" cor="textoSuave">
            {hora}
          </Texto>
        </View>
        <Texto variante="tituloItem" style={{ marginTop: ESPACO.e4 }}>
          {n.titulo}
        </Texto>
        <Texto variante="apoio" cor="textoSuave" numberOfLines={3}>
          {descricao}
        </Texto>
      </Pressable>
      {n.convocacao ? <RespostaNaCaixa notificacao={n} /> : null}
    </View>
  )
}

/** A resposta da convocação dentro da notificação (D139), com o mesmo toast da Agenda (D54). */
function RespostaNaCaixa({ notificacao: n }: { notificacao: NotificacaoDaCaixa }) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const marcar = useMarcarComoLida()
  const invalidarEscalas = useInvalidarEscalas(n.comunidade.id)
  const convocacao = n.convocacao!
  const responder = useMutation({
    mutationFn: (resposta: Resposta) =>
      api.post(
        `${naComunidade(n.comunidade.id)}/atribuicoes/${convocacao.atribuicaoId}/${resposta}`,
      ),
    onSuccess: async (_r, resposta) => {
      mostrarToast({ texto: t(TEXTO_DEPOIS_DE_RESPONDER[resposta]) })
      if (!n.lida) marcar.mutate(n.id)
      await Promise.all([
        consultas.invalidateQueries({ queryKey: CHAVES.paginasDaCaixa }),
        invalidarEscalas(),
      ])
    },
  })
  const estilo = {
    paddingHorizontal: RITMO.recuoDoCartao,
    paddingBottom: ESPACO.e16,
    gap: ESPACO.e8,
  }
  if (convocacao.estado !== 'pendente') {
    return (
      <View style={[estilo, { flexDirection: 'row' }]}>
        {convocacao.estado === 'confirmada' ? (
          <Chip situacao="aceitou" texto={t('Você aceitou')} />
        ) : convocacao.estado === 'recusada' ? (
          <Chip tom="neutro" icone="cancelar" texto={t('Você avisou que não pode')} />
        ) : (
          <Chip tom="alerta" icone="trocar" texto={t('Você pediu troca')} />
        )}
      </View>
    )
  }
  return (
    <View style={estilo}>
      {responder.isError ? (
        <AvisoDeFalha erro={responder.error} titulo={t('Não deu para registrar sua resposta.')} />
      ) : null}
      <ParDeBotoes>
        <Botao
          titulo={t('Não posso')}
          variante="secundario"
          rotuloAcessivel={t('Não posso: {{assunto}}', { assunto: n.assunto ?? n.titulo })}
          desabilitado={responder.isPending}
          aoPressionar={async () => {
            if (await confirmarQueNaoPodeIr()) responder.mutate('recusar')
          }}
        />
        <Botao
          titulo={t('Aceitar')}
          rotuloAcessivel={t('Aceitar: {{assunto}}', { assunto: n.assunto ?? n.titulo })}
          carregando={responder.isPending}
          aoPressionar={() => responder.mutate('confirmar')}
        />
      </ParDeBotoes>
    </View>
  )
}
