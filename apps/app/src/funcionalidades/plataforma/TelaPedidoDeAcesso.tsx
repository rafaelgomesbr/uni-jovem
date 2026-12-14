import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { paraTraduzir, useIdioma } from '@/i18n'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { voltarOu } from '@/ui/navegacao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { compartilharTexto } from '@/utilidades/compartilhar'
import { confirmar } from '@/utilidades/confirmar'
import { formatarData } from '@/utilidades/formatos'
import { parametro } from '@/utilidades/parametros'

import {
  estaAberto,
  ROTA_DOS_PEDIDOS_DE_ACESSO,
  SITUACAO_DO_PEDIDO_DE_ACESSO,
  useAtenderPedidoDeAcesso,
  useDecidirPedidoDeAcesso,
  useFilaDePedidosDeAcesso,
  type PedidoDeAcessoNaPlataforma,
} from './pedidosDeAcesso'

const ORIGEM = { site: paraTraduzir('Pelo site'), app: paraTraduzir('Pelo app') } as const

/**
 * Um pedido de acesso (ADR 0013), rota `/plataforma/pedido-de-acesso/[pedidoId]`: quem pediu, o
 * recado, a anotação do Criador e o que fazer: marcar a conversa, criar a comunidade com o
 * convite de administrador para quem pediu, ou não seguir.
 */
export function TelaPedidoDeAcesso() {
  const { t } = useIdioma()
  const pedidoId = parametro(useLocalSearchParams<{ pedidoId: string }>().pedidoId) ?? ''
  const fila = useFilaDePedidosDeAcesso()
  const pedido = fila.data?.find((p) => p.id === pedidoId)
  const titulo = pedido?.igreja ?? t('Pedido de acesso')

  if (fila.isPending) {
    return (
      <Tela pilha titulo={titulo}>
        <Esqueleto rotulo={t('Carregando o pedido')}>
          <CartaoDeEsqueleto />
        </Esqueleto>
      </Tela>
    )
  }
  if (fila.error) {
    return (
      <Tela pilha titulo={titulo}>
        <ErroDaTela
          erro={fila.error}
          titulo={t('O pedido não abriu')}
          aoTentarDeNovo={() => void fila.refetch()}
        />
      </Tela>
    )
  }
  if (!pedido) {
    return (
      <Tela pilha titulo={titulo}>
        <EstadoVazio
          icone="documento"
          titulo={t('Pedido não encontrado')}
          descricao={t('Ele pode ter sido cancelado por quem pediu.')}
          acao={{
            titulo: t('Ver os pedidos'),
            aoPressionar: () => voltarOu(ROTA_DOS_PEDIDOS_DE_ACESSO),
          }}
        />
      </Tela>
    )
  }
  return <Pedido key={pedido.id} pedido={pedido} />
}

function Pedido({ pedido }: { pedido: PedidoDeAcessoNaPlataforma }) {
  const { t, idioma } = useIdioma()
  const [anotacao, setAnotacao] = useState(pedido.anotacao ?? '')
  const [nomeDaComunidade, setNomeDaComunidade] = useState(pedido.igreja.slice(0, 80))
  const decidir = useDecidirPedidoDeAcesso(pedido.id)
  const atender = useAtenderPedidoDeAcesso(pedido.id)
  const situacao = SITUACAO_DO_PEDIDO_DE_ACESSO[pedido.estado]
  const nota = anotacao.trim() || null
  const aberto = estaAberto(pedido)
  const ocupado = decidir.isPending || atender.isPending
  const convite = atender.data?.convite ?? null
  const emailEnviado = atender.data?.emailEnviado === true

  async function naoSeguir() {
    const ok = await confirmar({
      titulo: t('Não seguir com este pedido?'),
      mensagem: t('Quem pediu pelo app vê que o pedido não seguiu. Dá para reabrir depois.'),
      confirmar: t('Não seguir'),
      destrutivo: true,
    })
    if (ok) decidir.mutate({ estado: 'recusado', anotacao: nota })
  }

  async function compartilharConvite(link: string) {
    const r = await compartilharTexto(
      t('Aqui está o convite para você administrar {{igreja}} no app: {{link}}', {
        igreja: pedido.igreja,
        link,
      }),
    )
    if (r === 'copiado') mostrarToast({ texto: t('Texto copiado.') })
  }

  return (
    <Tela
      pilha
      titulo={
        // Versão C (D142): o aberto diz o que espera ("Igreja da Vila pediu acesso").
        aberto ? t('{{igreja}} pediu acesso', { igreja: pedido.igreja }) : pedido.igreja
      }
    >
      {decidir.error ? (
        <AvisoDeFalha erro={decidir.error} titulo={t('O pedido não mudou')} />
      ) : null}
      {atender.error ? (
        <AvisoDeFalha erro={atender.error} titulo={t('A comunidade não foi criada')} />
      ) : null}
      <Cartao
        sobrancelha={t(ORIGEM[pedido.origem])}
        extra={<Chip texto={t(situacao.texto)} tom={situacao.tom} />}
      >
        <View style={{ gap: ESPACO.e4 }}>
          <Texto variante="tituloItem">{pedido.nome}</Texto>
          <Texto variante="corpo" selectable>
            {pedido.email}
          </Texto>
          {pedido.whatsapp ? (
            <Texto variante="corpo" selectable>
              {pedido.whatsapp}
            </Texto>
          ) : null}
          <Texto variante="meta" cor="textoSuave">
            {[
              pedido.cidade,
              t('pedido em {{data}}', { data: formatarData(pedido.criadoEm, idioma) }),
              pedido.temConta ? t('já tem conta no app') : t('ainda sem conta no app'),
            ].join(' · ')}
          </Texto>
        </View>
        {pedido.recado ? <Texto variante="corpo">{pedido.recado}</Texto> : null}
      </Cartao>

      {convite ? (
        <Aviso tipo="sucesso" titulo={t('Comunidade criada.')} anunciar>
          {emailEnviado
            ? t(
                'O convite de administrador foi para o e-mail de quem pediu. Você também pode mandar o link pelo WhatsApp.',
              )
            : t('Mande o link do convite de administrador para quem pediu.')}
        </Aviso>
      ) : null}
      {convite ? (
        <Botao
          titulo={t('Compartilhar o convite')}
          icone="compartilhar"
          variante="secundario"
          aoPressionar={() => void compartilharConvite(convite.link)}
        />
      ) : null}
      {pedido.estado === 'atendido' && pedido.comunidade ? (
        <Botao
          titulo={t('Abrir a comunidade')}
          variante="secundario"
          aoPressionar={() =>
            router.push({
              pathname: '/plataforma/[comunidadeId]',
              params: { comunidadeId: pedido.comunidade!.id },
            })
          }
        />
      ) : null}

      <Cartao intervalo={ESPACO.e8}>
        <Campo
          rotulo={t('Anotação')}
          opcional
          ajuda={t('Só você vê. Quem pediu nunca lê.')}
          value={anotacao}
          onChangeText={setAnotacao}
          multiline
          maxLength={500}
        />
        {nota !== (pedido.anotacao ?? null) && pedido.estado !== 'atendido' ? (
          <Botao
            titulo={t('Salvar a anotação')}
            variante="terciario"
            alinhado
            desabilitado={ocupado}
            aoPressionar={() =>
              decidir.mutate({
                estado: pedido.estado as 'novo' | 'em_conversa' | 'recusado',
                anotacao: nota,
              })
            }
          />
        ) : null}
      </Cartao>

      {aberto ? (
        <Cartao intervalo={ESPACO.e8} sobrancelha={t('Atender')}>
          <Campo
            rotulo={t('Nome da comunidade')}
            value={nomeDaComunidade}
            onChangeText={setNomeDaComunidade}
            maxLength={80}
          />
          <Botao
            titulo={t('Criar a comunidade e convidar')}
            dica={t('A comunidade nasce com o convite de administrador para quem pediu.')}
            carregando={atender.isPending}
            desabilitado={nomeDaComunidade.trim().length < 2 || decidir.isPending}
            motivo={t('Escreva o nome da comunidade.')}
            aoPressionar={() => atender.mutate({ nome: nomeDaComunidade.trim(), anotacao: nota })}
          />
        </Cartao>
      ) : null}
      {pedido.estado === 'novo' ? (
        <Botao
          titulo={t('Marcar como em conversa')}
          variante="secundario"
          carregando={decidir.isPending}
          desabilitado={atender.isPending}
          aoPressionar={() => decidir.mutate({ estado: 'em_conversa', anotacao: nota })}
        />
      ) : null}
      {aberto ? (
        <Botao
          titulo={t('Não seguir com este pedido')}
          variante="destrutivo"
          desabilitado={ocupado}
          aoPressionar={() => void naoSeguir()}
        />
      ) : null}
      {pedido.estado === 'recusado' ? (
        <Botao
          titulo={t('Reabrir o pedido')}
          variante="secundario"
          carregando={decidir.isPending}
          aoPressionar={() => decidir.mutate({ estado: 'em_conversa', anotacao: nota })}
        />
      ) : null}
    </Tela>
  )
}
