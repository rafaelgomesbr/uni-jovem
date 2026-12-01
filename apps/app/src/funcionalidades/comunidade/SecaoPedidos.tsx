import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type {
  ComunidadeDoVinculo,
  PedidoDeEntrada as PedidoSemMinisterio,
} from '@/servicos/contrato'
import type {
  CamposDoMinisterioNoPedido,
  RespostaDaAprovacao,
} from '@/servicos/contratoDosConvites'
import { Avatar } from '@/ui/Avatar'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'
import { formatarData } from '@/utilidades/formatos'

import { useDecidirPedido, type usePedidosDeEntrada } from './consultas'
import { usePode } from './permissoes'

/** O pedido, com o ministério quando veio de um convite de ministério. */
type PedidoDeEntrada = PedidoSemMinisterio & CamposDoMinisterioNoPedido

/** "Quer entrar no ministério Música (como líder)": o que a aprovação também faz. */
export function fraseDoMinisterioNoPedido(
  p: CamposDoMinisterioNoPedido,
  t: Traduzir = traduzirAgora,
): string | null {
  if (!p.ministerio) return null
  return p.ministerio.funcao === 'lider'
    ? t('Quer entrar no ministério {{nome}} (como líder)', { nome: p.ministerio.nome })
    : t('Quer entrar no ministério {{nome}}', { nome: p.ministerio.nome })
}

/**
 * O toast da aprovação, pelo que a API diz que aconteceu: o ministério da resposta (a pessoa pode
 * ter entrado só na igreja, se o ministério foi arquivado no meio do caminho). Sem o campo (API
 * anterior), vale o ministério do pedido.
 */
export function fraseDaAprovacao(
  nome: string,
  pedido: CamposDoMinisterioNoPedido,
  resposta: RespostaDaAprovacao | null | undefined,
  t: Traduzir = traduzirAgora,
): string {
  const ministerio =
    resposta && 'ministerio' in resposta ? (resposta.ministerio ?? null) : pedido.ministerio
  if (ministerio) {
    return ministerio.funcao === 'lider'
      ? t('{{nome}} entrou na igreja e no ministério {{ministerio}} como líder.', {
          nome,
          ministerio: ministerio.nome,
        })
      : t('{{nome}} entrou na igreja e no ministério {{ministerio}}.', {
          nome,
          ministerio: ministerio.nome,
        })
  }
  // Sem ministério (pedido pelo código, ou o ministério saiu do caminho): só o que aconteceu.
  return t('{{nome}} entrou na igreja.', { nome })
}

/**
 * Equipe › Pedidos (ADR 0007, admin e organizador): quem pediu para entrar
 * pelo código ou pela busca, com o recado. "Aceitar" cria o vínculo de
 * membro na hora; "Recusar" pergunta antes, porque a pessoa só pode pedir de
 * novo depois de 30 dias.
 */
export function SecaoPedidos({
  comunidade,
  pedidos,
  podeAlterar,
}: {
  comunidade: ComunidadeDoVinculo
  pedidos: ReturnType<typeof usePedidosDeEntrada>
  podeAlterar: boolean
}) {
  const { t, idioma } = useIdioma()
  const pode = usePode()
  const decidir = useDecidirPedido(comunidade.id)
  const podeDecidir = podeAlterar && pode('pedido_entrada', 'decidir')

  if (pedidos.isPending) {
    return (
      <Esqueleto rotulo={t('Carregando os pedidos')}>
        <CartaoDeEsqueleto />
      </Esqueleto>
    )
  }
  if (pedidos.error) {
    return (
      <ErroDaTela
        erro={pedidos.error}
        titulo={t('Os pedidos não carregaram')}
        aoTentarDeNovo={() => void pedidos.refetch()}
      />
    )
  }
  if (pedidos.data.length === 0) {
    const admin = pode('comunidade', 'ver_codigo')
    return (
      <EstadoVazio
        icone="convidar"
        titulo={t('Nenhum pedido esperando')}
        descricao={t('Quando alguém usar o código ou pedir pela busca, o pedido aparece aqui.')}
        acao={
          admin
            ? {
                titulo: t('Ver o código'),
                icone: 'qr',
                variante: 'secundario',
                aoPressionar: () => router.push('/codigo-da-comunidade'),
              }
            : {
                titulo: t('Ver a agenda'),
                variante: 'secundario',
                aoPressionar: () => router.push('/agenda'),
              }
        }
      />
    )
  }

  async function recusar(p: PedidoDeEntrada) {
    const ok = await confirmar({
      titulo: t('Recusar o pedido de {{nome}}?', { nome: p.nome }),
      mensagem: t('A pessoa vê "Não aprovado" e só pode pedir de novo daqui a 30 dias.'),
      confirmar: t('Recusar pedido'),
      destrutivo: true,
    })
    if (!ok) return
    decidir.mutate(
      { pedidoId: p.id, decisao: 'recusar' },
      {
        onSuccess: () =>
          mostrarToast({ texto: t('Pedido de {{nome}} recusado.', { nome: p.nome }) }),
      },
    )
  }

  function aceitar(p: PedidoDeEntrada) {
    decidir.mutate(
      { pedidoId: p.id, decisao: 'aceitar' },
      {
        onSuccess: (resposta) => mostrarToast({ texto: fraseDaAprovacao(p.nome, p, resposta, t) }),
      },
    )
  }

  return (
    <View style={{ gap: ESPACO.e12 }}>
      {decidir.error ? (
        <AvisoDeFalha erro={decidir.error} titulo={t('O pedido não mudou')} />
      ) : null}
      {(pedidos.data as PedidoDeEntrada[]).map((p) => {
        const ocupado = decidir.isPending && decidir.variables.pedidoId === p.id
        return (
          <CartaoDeVidro
            key={p.id}
            opaco
            {...(podeDecidir
              ? {
                  acoes: (
                    <ParDeBotoes>
                      <Botao
                        titulo={t('Recusar')}
                        rotuloAcessivel={t('Recusar o pedido de {{nome}}', { nome: p.nome })}
                        variante="secundario"
                        desabilitado={decidir.isPending}
                        carregando={ocupado && decidir.variables?.decisao === 'recusar'}
                        aoPressionar={() => void recusar(p)}
                      />
                      <Botao
                        titulo={t('Aceitar')}
                        rotuloAcessivel={t('Aceitar o pedido de {{nome}}', { nome: p.nome })}
                        variante="secundario"
                        desabilitado={decidir.isPending}
                        carregando={ocupado && decidir.variables?.decisao === 'aceitar'}
                        aoPressionar={() => aceitar(p)}
                      />
                    </ParDeBotoes>
                  ),
                }
              : {})}
          >
            <View style={{ flexDirection: 'row', gap: ESPACO.e12, alignItems: 'flex-start' }}>
              <Avatar nome={p.nome} avatar={p.avatar ?? null} tamanho="linha" decorativo />
              <View style={{ flex: 1, gap: ESPACO.e4 }}>
                <Texto variante="tituloItem">{p.nome}</Texto>
                <Texto variante="meta" cor="textoSuave">
                  {[
                    t('Pediu em {{data}}', { data: formatarData(p.criadoEm, idioma) }),
                    p.origem === 'codigo'
                      ? t('pelo código')
                      : p.origem === 'busca'
                        ? t('pela busca')
                        : p.origem === 'convite'
                          ? t('por convite')
                          : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Texto>
                {fraseDoMinisterioNoPedido(p, t) ? (
                  <Texto variante="corpo" peso="medio">
                    {fraseDoMinisterioNoPedido(p, t)}
                  </Texto>
                ) : null}
                {p.convidadoPor?.nome ? (
                  <Texto variante="meta" cor="textoSuave">
                    {t('Convidado por {{nome}}', { nome: p.convidadoPor.nome })}
                  </Texto>
                ) : null}
                {p.mensagem ? (
                  <Texto
                    variante="corpo"
                    accessibilityLabel={t('Recado: {{mensagem}}', { mensagem: p.mensagem })}
                  >
                    {`“${p.mensagem}”`}
                  </Texto>
                ) : (
                  <Texto variante="corpo" cor="textoSuave">
                    {t('Sem recado.')}
                  </Texto>
                )}
              </View>
            </View>
          </CartaoDeVidro>
        )
      })}
    </View>
  )
}
