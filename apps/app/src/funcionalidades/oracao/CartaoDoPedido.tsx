import type { Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'

import { useIdioma } from '@/i18n'
import type { PedidoDeOracao } from '@/servicos/contratoDosModulos'
import { AvisoDeFalha } from '@/ui/Falha'
import { type AcaoDoMenu, MenuDeAcoes } from '@/ui/FolhaNaTela'
import { confirmar } from '@/utilidades/confirmar'
import { nomesDosMeses } from '@/utilidades/datas'
import { Avatar } from '@/ui/Avatar'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { Icone } from '@/ui/Icone'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { useTravaDeGravacao } from '../comunidade/permissoes'
import { BotaoDenunciar } from '../denuncias/BotaoDenunciar'
import { useEstouOrando, useExcluirPedido, useMarcarRespondido } from './consultas'
import {
  ehAgradecimento,
  falaDoPedido,
  MARCA_DO_ANONIMO,
  quantosOrando,
  quemAssina,
  textoDeAcompanhar,
} from './textosDoTipo'
import { NOME_DA_VISIBILIDADE } from './visibilidade'

/** Linhas do texto na lista antes do "Ler tudo" (3.7.1). */
const LINHAS_NA_LISTA = 6
/** Texto que certamente passa de 6 linhas: o "Ler tudo" aparece mesmo sem medir. */
const TEXTO_LONGO = 280

/** Abaixo disso, quem assina e o botão não cabem lado a lado sem espremer o nome. */
const LARGURA_LADO_A_LADO = 340

/** "12 nov" ("12 Nov" em inglês), no fuso do aparelho. */
function diaCurto(iso: string, idioma: Idioma): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getDate()} ${(nomesDosMeses(idioma)[d.getMonth()] ?? '').slice(0, 3)}`
}

/** Pedido de outra pessoa, visível à comunidade: o único que pode ser denunciado. */
export function podeDenunciar(p: PedidoDeOracao): boolean {
  return !p.minha && p.visibilidade === 'comunidade'
}

/**
 * Ações do pedido, para a folha "Mais ações" (3.7.1): do próprio, marcar
 * como respondido, editar ou mudar quem vê e excluir (em vermelho, por
 * último); do de outra pessoa na comunidade, denunciar. Isso tira os quatro
 * botões largos do cartão.
 */
export function MaisAcoesDoPedido({
  pedido,
  comunidadeId,
  aberta,
  aoFechar,
  aoExcluir,
  aoBloquear,
}: {
  pedido: PedidoDeOracao
  comunidadeId: string
  aberta: boolean
  aoFechar: () => void
  aoExcluir?: () => void
  /** Depois de bloquear a pessoa, o pedido some (no detalhe, a tela volta). */
  aoBloquear?: () => void
}) {
  const { t } = useIdioma()
  const respondido = useMarcarRespondido(comunidadeId)
  const excluir = useExcluirPedido(comunidadeId)
  const consulta = useTravaDeGravacao()
  const fala = falaDoPedido(pedido, t)
  const agradecimento = ehAgradecimento(pedido)

  async function pedirExclusao() {
    const ok = await confirmar({
      titulo: agradecimento ? t('Excluir este agradecimento?') : t('Excluir este pedido?'),
      mensagem: agradecimento
        ? t('O agradecimento some para todos que podiam ler. Não dá para desfazer.')
        : t('O pedido some para todos que podiam ler. Não dá para desfazer.'),
      confirmar: agradecimento ? t('Excluir agradecimento') : t('Excluir pedido'),
      destrutivo: true,
    })
    if (ok) excluir.mutate(pedido.id, { onSuccess: aoExcluir })
  }

  const acoes: AcaoDoMenu[] = pedido.minha
    ? [
        // Agradecimento não espera resposta: ele já é uma.
        ...(agradecimento
          ? []
          : [
              {
                titulo: pedido.respondidoEm
                  ? t('Desmarcar respondido')
                  : t('Marcar como respondido'),
                icone: 'confirmado' as const,
                motivo: consulta.motivo ?? null,
                aoPressionar: () =>
                  respondido.mutate({ id: pedido.id, respondido: !pedido.respondidoEm }),
              },
            ]),
        {
          titulo: t('Editar ou mudar quem vê'),
          icone: 'editar',
          aoPressionar: () =>
            router.push({
              pathname: '/oracao/[pedidoId]',
              params: { pedidoId: pedido.id, editar: '1' },
            }),
        },
        {
          titulo: agradecimento ? t('Excluir agradecimento') : t('Excluir pedido'),
          icone: 'excluir',
          destrutiva: true,
          aoPressionar: pedirExclusao,
        },
      ]
    : []

  return (
    <>
      {(respondido.error ?? excluir.error) ? (
        <AvisoDeFalha erro={respondido.error ?? excluir.error} />
      ) : null}
      <MenuDeAcoes
        titulo={t('Mais ações')}
        aberto={aberta}
        aoFechar={aoFechar}
        acoes={acoes}
        esperarAcao
      >
        {podeDenunciar(pedido) ? (
          <BotaoDenunciar
            comunidadeId={comunidadeId}
            recursoTipo="pedido_oracao"
            recursoId={pedido.id}
            descricao={fala.denuncia}
            // Anônimo: não há pessoa a identificar, a API recusaria o bloqueio.
            podeBloquear={!pedido.anonimo}
            {...(aoBloquear ? { aoBloquear } : {})}
          />
        ) : null}
      </MenuDeAcoes>
    </>
  )
}

/**
 * Um pedido ou um agradecimento (D119, D121): o texto primeiro, com os três pontinhos ao lado
 * ("Mais ações": denunciar, ou editar e excluir o próprio), e embaixo quem assina e o botão de
 * acompanhar ("Estou orando", "Agradeço junto"). Os chips só entram quando dizem algo que a lista
 * não diz: agradecimento, respondido e, no próprio, quem vê.
 * `completo` (no detalhe) mostra o texto inteiro e deixa as ações para a barra.
 */
export function CartaoDoPedido({
  pedido,
  comunidadeId,
  completo = false,
}: {
  pedido: PedidoDeOracao
  comunidadeId: string
  completo?: boolean
}) {
  const { t, idioma } = useIdioma()
  const { cores } = useTema()
  const { fontScale, width } = useWindowDimensions()
  const orar = useEstouOrando(comunidadeId)
  // ADR 0011: só para consulta, "Estou orando" trava com o motivo (excluir e mudar quem vê, não).
  const consulta = useTravaDeGravacao()
  const [folhaAberta, setFolhaAberta] = useState(false)
  const [linhas, setLinhas] = useState(0)
  const fala = falaDoPedido(pedido, t)
  const agradecimento = ehAgradecimento(pedido)
  const texto = pedido.texto ?? t('Não foi possível mostrar este texto.')
  const longo = !completo && (linhas >= LINHAS_NA_LISTA || texto.length > TEXTO_LONGO)
  const temMaisAcoes = pedido.minha || podeDenunciar(pedido)
  const anonimoDeOutra = pedido.anonimo && !pedido.minha
  // Fonte grande ou tela estreita: o botão desce para a linha dele, com a largura toda.
  const empilhar = width / fontScale < LARGURA_LADO_A_LADO
  const abrir = () =>
    router.push({ pathname: '/oracao/[pedidoId]', params: { pedidoId: pedido.id } })

  return (
    <Cartao intervalo={ESPACO.e16}>
      <EtiquetasDoPedido pedido={pedido} />
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e8 }}>
        <View style={{ flex: 1, gap: ESPACO.e4 }}>
          <Texto
            variante="leitura"
            selectable
            {...(completo ? {} : { numberOfLines: LINHAS_NA_LISTA })}
            onTextLayout={(e) => setLinhas(e.nativeEvent.lines.length)}
          >
            {texto}
          </Texto>
          {longo ? (
            <Botao
              titulo={t('Ler tudo')}
              variante="terciario"
              alinhado
              rotuloAcessivel={fala.lerTudo}
              aoPressionar={abrir}
            />
          ) : null}
        </View>
        {temMaisAcoes && !completo ? (
          <BotaoIcone
            icone="maisAcoes"
            rotulo={fala.maisAcoes}
            aoPressionar={() => setFolhaAberta(true)}
          />
        ) : null}
      </View>
      <View
        style={{
          flexDirection: empilhar ? 'column' : 'row',
          alignItems: empilhar ? 'stretch' : 'center',
          gap: ESPACO.e12,
        }}
      >
        <View
          accessible
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: ESPACO.e8,
            ...(empilhar ? {} : { flex: 1 }),
          }}
        >
          {anonimoDeOutra ? (
            <Icone nome="anonimo" cor={cores.textoSuave} tamanho={24} />
          ) : (
            <Avatar nome={pedido.autorNome ?? t('Você')} tamanho="pilula" decorativo />
          )}
          <View style={{ flex: 1 }}>
            <Texto variante="corpo">{quemAssina(pedido, t)}</Texto>
            <Texto variante="meta" cor="textoSuave">
              {pedido.orando.total > 0
                ? quantosOrando(pedido, idioma)
                : diaCurto(pedido.criadoEm, idioma)}
            </Texto>
          </View>
        </View>
        {completo ? null : (
          // Alternável: marcado, vira "Orando" em verde com o check; o sinal é o rótulo e o ícone.
          <Botao
            titulo={textoDeAcompanhar(pedido, t)}
            icone={pedido.orando.euEstouOrando ? 'check' : agradecimento ? 'oracao' : 'coracao'}
            variante="secundario"
            marcado={pedido.orando.euEstouOrando}
            // O nome não muda ao marcar: quem ouve o botão ouve o estado ("pressionado").
            rotuloAcessivel={fala.orando}
            carregando={orar.isPending}
            desabilitado={consulta.travado}
            {...(consulta.motivo ? { motivo: consulta.motivo } : {})}
            aoPressionar={() =>
              orar.mutate({ id: pedido.id, orando: !pedido.orando.euEstouOrando })
            }
          />
        )}
      </View>
      {pedido.minha && pedido.anonimo ? <MarcaDoAnonimo /> : null}
      {pedido.minha && completo ? (
        <Texto variante="meta" cor="textoSuave">
          {pedido.quemVe}
        </Texto>
      ) : null}
      {orar.error ? <AvisoDeFalha erro={orar.error} /> : null}
      {completo ? null : (
        <MaisAcoesDoPedido
          pedido={pedido}
          comunidadeId={comunidadeId}
          aberta={folhaAberta}
          aoFechar={() => setFolhaAberta(false)}
        />
      )}
    </Cartao>
  )
}

/** Para quem escreveu: o ícone e a frase, o sinal nunca é só a cor. */
function MarcaDoAnonimo() {
  const { cores } = useTema()
  const { t } = useIdioma()
  return (
    <View
      accessible
      accessibilityLabel={t(MARCA_DO_ANONIMO)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e4 }}
    >
      <Icone nome="anonimo" cor={cores.textoSuave} tamanho={16} />
      <Texto variante="meta" cor="textoSuave">
        {t(MARCA_DO_ANONIMO)}
      </Texto>
    </View>
  )
}

/** "Agradecimento", "Respondido" e quem vê, quando não é a comunidade inteira. */
function EtiquetasDoPedido({ pedido }: { pedido: PedidoDeOracao }) {
  const { t } = useIdioma()
  const mostrarQuemVe = pedido.minha || pedido.visibilidade !== 'comunidade'
  if (!ehAgradecimento(pedido) && !pedido.respondidoEm && !mostrarQuemVe) return null
  const publico = t(NOME_DA_VISIBILIDADE[pedido.visibilidade])
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
      {ehAgradecimento(pedido) ? (
        <Chip texto={t('Agradecimento')} tom="neutro" icone="oracao" />
      ) : null}
      {pedido.respondidoEm ? <Chip texto={t('Respondido')} tom="sucesso" icone="check" /> : null}
      {mostrarQuemVe ? (
        <View accessible accessibilityLabel={t('Quem vê: {{publico}}', { publico })}>
          <Chip
            texto={publico}
            tom="neutro"
            icone={pedido.visibilidade === 'somente_eu' ? 'cadeado' : 'pessoas'}
          />
        </View>
      ) : null}
    </View>
  )
}
