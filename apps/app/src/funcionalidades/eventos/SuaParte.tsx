import { useMutation } from '@tanstack/react-query'
import { ehConvocacaoDeLouvor } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { Atribuicao, DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { AvisoDeFalha } from '@/ui/Falha'
import { Texto } from '@/ui/Texto'

import { nomeDaParte } from '../agenda/semanas'
import { useMeuVinculo } from '../comunidade/consultas'
import { useTravaDeGravacao } from '../comunidade/permissoes'
import {
  useInvalidarEscalas,
  useMinhasEscalas,
  useResponderComDesfazer,
} from '../escalas/consultas'
import { estadoEfetivo, useRespostasOtimistas } from '../escalas/respostasOtimistas'
import { useEstaOnline } from '../offline/ProvedorOffline'
import { naComunidade } from './consultas'

/**
 * "Sua parte" (D69, seção 3.4): a primeira coisa depois do título, para quem foi convocado.
 * Pendente: "Aceitar" e "Não posso ir" aqui mesmo, sem diálogo (Desfazer de 10 s). Aceita:
 * "Louvor · Vocal" com o chip "Confirmado", "Abrir o repertório" para quem toca e "Preciso de
 * alguém no meu lugar" (só depois de aceitar). Sem internet ou com a comunidade só para consulta
 * (ADR 0011), os botões ficam desabilitados com o motivo escrito, e nada muda na tela antes de
 * gravar. Nada aparece para quem não tem parte neste encontro.
 */
export function SuaParte({
  evento,
  comunidadeId,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
}) {
  const eu = useMeuVinculo()
  const minhas = evento.atribuicoes.filter((a) => a.vinculoId === eu)
  if (minhas.length === 0) return null
  return (
    <View style={{ gap: ESPACO.e12 }}>
      {minhas.map((a) => (
        <CartaoDaParte key={a.id} evento={evento} comunidadeId={comunidadeId} atribuicao={a} />
      ))}
    </View>
  )
}

function CartaoDaParte({
  evento,
  comunidadeId,
  atribuicao,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
  atribuicao: Atribuicao
}) {
  const { t, idioma } = useIdioma()
  const online = useEstaOnline()
  const otimistas = useRespostasOtimistas()
  const { aceitar, recusar } = useResponderComDesfazer(comunidadeId)
  const invalidar = useInvalidarEscalas(comunidadeId)
  const escalas = useMinhasEscalas(comunidadeId)
  const estado = estadoEfetivo(atribuicao.id, atribuicao.estado, otimistas)
  const etapa = evento.etapas.find((e) => e.id === atribuicao.etapaId) ?? null
  const nome = nomeDaParte(
    { funcao: atribuicao.funcao, etapaTitulo: etapa?.titulo ?? null },
    idioma,
  )
  const pedidoAberto = escalas.data?.find((e) => e.id === atribuicao.id)?.substituicaoAberta ?? null
  const toca = ehConvocacaoDeLouvor({
    funcao: atribuicao.funcao,
    etapaTitulo: etapa?.titulo ?? null,
  })
  const cancelarPedido = useMutation({
    mutationFn: (id: string) =>
      api.post(`${naComunidade(comunidadeId)}/substituicoes/${id}/cancelar`),
    onSuccess: invalidar,
  })
  const parte = {
    atribuicaoId: atribuicao.id,
    eventoInicio: evento.inicio,
    fuso: evento.fuso,
    funcao: atribuicao.funcao,
    etapaTitulo: etapa?.titulo ?? null,
  }
  // Em rascunho a convocação ainda não saiu: não há o que responder.
  const respondivel = evento.status === 'publicado'
  const trava = useTravaDeGravacao(!online, t('Precisa de internet para responder.'))
  // Pedir alguém no lugar e cancelar o pedido não esperam a internet (a tela avisa), só a consulta.
  const travaDaConsulta = useTravaDeGravacao()

  const chip =
    estado === 'pendente' ? (
      <Chip situacao="aguardando" texto={t('Aguardando sua resposta')} />
    ) : estado === 'confirmada' ? (
      <Chip situacao="aceitou" />
    ) : estado === 'recusada' ? (
      <Chip situacao="naoPode" />
    ) : (
      <Chip texto={t('Pediu troca')} tom="info" icone="trocar" />
    )

  const acoes =
    estado === 'pendente' && respondivel ? (
      <ParDeBotoes>
        <Botao
          titulo={t('Não posso ir')}
          variante="secundario"
          desabilitado={trava.travado}
          {...(trava.motivo ? { motivo: trava.motivo } : {})}
          rotuloAcessivel={t('Não posso ir: {{parte}}', { parte: nome })}
          aoPressionar={() => recusar(parte)}
        />
        <Botao
          titulo={t('Aceitar')}
          desabilitado={trava.travado}
          // O motivo aparece uma vez, sob o par; aqui ele vai só para o leitor de tela.
          {...(trava.motivo ? { dica: trava.motivo } : {})}
          rotuloAcessivel={t('Aceitar: {{parte}}', { parte: nome })}
          aoPressionar={() => aceitar(parte)}
        />
      </ParDeBotoes>
    ) : estado === 'confirmada' ? (
      <View style={{ gap: ESPACO.e8, alignItems: 'flex-start' }}>
        {toca ? (
          <Botao
            titulo={t('Abrir o repertório')}
            icone="musica"
            variante="secundario"
            aoPressionar={() => router.push('/meu-repertorio')}
          />
        ) : null}
        <Botao
          titulo={t('Preciso de alguém no meu lugar')}
          variante="terciario"
          alinhado
          desabilitado={travaDaConsulta.travado}
          {...(travaDaConsulta.motivo ? { motivo: travaDaConsulta.motivo } : {})}
          aoPressionar={() =>
            router.push({
              pathname: '/escalas/substituicao/[atribuicaoId]',
              params: { atribuicaoId: atribuicao.id },
            })
          }
        />
      </View>
    ) : estado === 'substituicao_pedida' && pedidoAberto ? (
      <Botao
        titulo={t('Cancelar o pedido')}
        variante="secundario"
        desabilitado={travaDaConsulta.travado}
        {...(travaDaConsulta.motivo ? { motivo: travaDaConsulta.motivo } : {})}
        carregando={cancelarPedido.isPending}
        aoPressionar={() => cancelarPedido.mutate(pedidoAberto)}
      />
    ) : estado === 'recusada' ? (
      <Botao
        titulo={t('Mudei de ideia: aceitar')}
        variante="terciario"
        alinhado
        desabilitado={trava.travado}
        {...(trava.motivo ? { motivo: trava.motivo } : {})}
        aoPressionar={() => aceitar(parte)}
      />
    ) : null

  return (
    <CartaoDeVidro
      sobrancelha={t('Sua parte')}
      extra={chip}
      comecaComTitulo
      {...(acoes ? { acoes } : {})}
    >
      <Texto variante="tituloItem">{nome}</Texto>
      {estado === 'pendente' && !respondivel ? (
        <Texto variante="meta" cor="textoSuave">
          {t('Você poderá responder quando o encontro for publicado.')}
        </Texto>
      ) : null}
      {estado === 'recusada' ? (
        <Texto variante="meta" cor="textoSuave">
          {t('Você avisou que não pode. A liderança será avisada.')}
        </Texto>
      ) : null}
      {estado === 'substituicao_pedida' ? (
        <Texto variante="meta" cor="textoSuave">
          {t('Você pediu alguém no seu lugar. Você continua na sua parte até alguém assumir.')}
        </Texto>
      ) : null}
      {cancelarPedido.error ? <AvisoDeFalha erro={cancelarPedido.error} /> : null}
    </CartaoDeVidro>
  )
}
