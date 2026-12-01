import type { Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import type { PedidoDeOracao } from '@/servicos/contratoDosModulos'
import { AvisoDeFalha } from '@/ui/Falha'
import { type AcaoDoMenu, MenuDeAcoes } from '@/ui/FolhaNaTela'
import { confirmar } from '@/utilidades/confirmar'
import { nomesDosMeses } from '@/utilidades/datas'
import { primeiroNome } from '@/utilidades/formatos'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { Icone } from '@/ui/Icone'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { useTravaDeGravacao } from '../comunidade/permissoes'
import { BotaoDenunciar } from '../denuncias/BotaoDenunciar'
import { useEstouOrando, useExcluirPedido, useMarcarRespondido } from './consultas'
import { NOME_DA_VISIBILIDADE } from './visibilidade'

/** Linhas do texto na lista antes do "Ler tudo" (3.7.1). */
const LINHAS_NA_LISTA = 6
/** Texto que certamente passa de 6 linhas: o "Ler tudo" aparece mesmo sem medir. */
const TEXTO_LONGO = 280

/** "12 nov" ("12 Nov" em inglês), no fuso do aparelho. */
function diaCurto(iso: string, idioma: Idioma): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getDate()} ${(nomesDosMeses(idioma)[d.getMonth()] ?? '').slice(0, 3)}`
}

/** Nome genérico do pedido anônimo de outra pessoa (D55). */
export const ANONIMO = paraTraduzir('Anônimo')

/** Marca, só para a autora, de que o pedido saiu sem o nome dela. */
export const MARCA_DO_ANONIMO = paraTraduzir('Você publicou como anônimo')

/** "Seu pedido", "Pedido anônimo" ou "Pedido de Bruno Lima": a base dos rótulos falados. */
export function autorDoPedido(p: PedidoDeOracao, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  if (p.minha) return t('Seu pedido')
  if (p.anonimo) return t('Pedido anônimo')
  return t('Pedido de {{nome}}', { nome: p.autorNome ?? t('uma pessoa') })
}

/**
 * As frases faladas sobre o pedido, uma por autor (frase inteira, D102): o botão "Estou orando",
 * o "Mais ações", o "Ler tudo" e o que a denúncia analisa. O nome vai em minúsculas, como no
 * rótulo de sempre ("pedido de bruno lima").
 */
export function falaDoPedido(p: PedidoDeOracao, t: Traduzir) {
  if (p.minha) {
    return {
      orando: t('Estou orando pelo seu pedido'),
      maisAcoes: t('Mais ações do seu pedido'),
      lerTudo: t('Ler tudo: seu pedido'),
      denuncia: t('o seu pedido'),
    }
  }
  if (p.anonimo) {
    return {
      orando: t('Estou orando pelo pedido anônimo'),
      maisAcoes: t('Mais ações do pedido anônimo'),
      lerTudo: t('Ler tudo: pedido anônimo'),
      denuncia: t('o pedido anônimo'),
    }
  }
  const nome = (p.autorNome ?? t('uma pessoa')).toLocaleLowerCase('pt-BR')
  return {
    orando: t('Estou orando pelo pedido de {{nome}}', { nome }),
    maisAcoes: t('Mais ações do pedido de {{nome}}', { nome }),
    lerTudo: t('Ler tudo: pedido de {{nome}}', { nome }),
    denuncia: t('o pedido de {{nome}}', { nome }),
  }
}

/** A sobrancelha do cartão: "Seu pedido", "Anônimo" ou "Pedido de Ana". */
export function quemEscreveu(p: PedidoDeOracao, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  if (p.minha) return t('Seu pedido')
  if (p.anonimo) return t(ANONIMO)
  return t('Pedido de {{nome}}', { nome: primeiroNome(p.autorNome) || t('uma pessoa') })
}

/** Para a autora: o ícone e a frase, o sinal nunca é só a cor. */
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

/** "5 pessoas orando", "Você e mais 2 orando", "Ninguém orando ainda". */
export function quantosOrando(p: PedidoDeOracao, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  const { total, euEstouOrando } = p.orando
  if (total === 0) return t('Ninguém orando ainda')
  if (euEstouOrando && total === 1) return t('Você está orando')
  if (euEstouOrando) return t('Você e mais {{n}} orando', { n: total - 1 })
  return t('{{n}} pessoa orando', { n: total, plural: '{{n}} pessoas orando' })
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

  async function pedirExclusao() {
    const ok = await confirmar({
      titulo: t('Excluir este pedido?'),
      mensagem: t('O pedido some para todos que podiam ler. Não dá para desfazer.'),
      confirmar: t('Excluir pedido'),
      destrutivo: true,
    })
    if (ok) excluir.mutate(pedido.id, { onSuccess: aoExcluir })
  }

  const acoes: AcaoDoMenu[] = pedido.minha
    ? [
        {
          titulo: pedido.respondidoEm ? t('Desmarcar respondido') : t('Marcar como respondido'),
          icone: 'confirmado',
          motivo: consulta.motivo ?? null,
          aoPressionar: () =>
            respondido.mutate({ id: pedido.id, respondido: !pedido.respondidoEm }),
        },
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
          titulo: t('Excluir pedido'),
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
 * Um pedido de oração (3.7.1): cartão de vidro com a sobrancelha "PEDIDO DE
 * ANA · 12 NOV" (ou "SEU PEDIDO", ou "ANÔNIMO"), à direita o chip de quem vê,
 * o de anônimo (com ícone) e o de respondido; para a autora do anônimo, a
 * marca "Você publicou como anônimo"; o texto em `leitura` (até 6 linhas,
 * com "Ler tudo"); e a linha de ação com "Estou orando", quantos estão
 * orando e "Mais ações".
 * `completo` (no detalhe) mostra o texto inteiro e deixa a ação para a barra.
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
  const orar = useEstouOrando(comunidadeId)
  // ADR 0011: só para consulta, "Estou orando" trava com o motivo (excluir e mudar quem vê, não).
  const consulta = useTravaDeGravacao()
  const [folhaAberta, setFolhaAberta] = useState(false)
  const [linhas, setLinhas] = useState(0)
  const fala = falaDoPedido(pedido, t)
  const quem = quemEscreveu(pedido, idioma)
  const texto = pedido.texto ?? t('Não foi possível mostrar o texto deste pedido.')
  const longo = !completo && (linhas >= LINHAS_NA_LISTA || texto.length > TEXTO_LONGO)
  const temMaisAcoes = pedido.minha || podeDenunciar(pedido)
  const abrir = () =>
    router.push({ pathname: '/oracao/[pedidoId]', params: { pedidoId: pedido.id } })

  return (
    <CartaoDeVidro
      sobrancelha={`${quem} · ${diaCurto(pedido.criadoEm, idioma)}`}
      extra={
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: ESPACO.e4,
            flexShrink: 1,
          }}
        >
          <View
            accessible
            accessibilityLabel={t('Quem vê: {{publico}}', {
              publico: t(NOME_DA_VISIBILIDADE[pedido.visibilidade]),
            })}
          >
            <Chip texto={t(NOME_DA_VISIBILIDADE[pedido.visibilidade])} tom="neutro" />
          </View>
          {pedido.anonimo ? <Chip texto={t(ANONIMO)} tom="neutro" icone="anonimo" /> : null}
          {pedido.respondidoEm ? (
            <Chip texto={t('Respondido')} tom="sucesso" icone="check" />
          ) : null}
        </View>
      }
      {...(completo
        ? {}
        : {
            acoes: (
              <View style={{ gap: ESPACO.e8 }}>
                {/* Botão e "Mais" na mesma linha; o número de quem ora vai embaixo: lado a lado
                    ele espremia o texto em três linhas e empurrava o "Mais" para fora do cartão. */}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
                  {/* Alternável (3.7.1): marcado, vira "Orando" com o check; o sinal é o rótulo e o ícone. */}
                  <Botao
                    titulo={pedido.orando.euEstouOrando ? t('Orando') : t('Estou orando')}
                    icone={pedido.orando.euEstouOrando ? 'check' : 'oracao'}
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
                  <View style={{ flex: 1 }} />
                  {temMaisAcoes ? (
                    <BotaoIcone
                      icone="maisAcoes"
                      texto={t('Mais')}
                      rotulo={fala.maisAcoes}
                      aoPressionar={() => setFolhaAberta(true)}
                    />
                  ) : null}
                </View>
                <Texto variante="legenda" cor="textoSuave">
                  {quantosOrando(pedido, idioma)}
                </Texto>
              </View>
            ),
          })}
    >
      {pedido.minha && pedido.anonimo ? <MarcaDoAnonimo /> : null}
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
    </CartaoDeVidro>
  )
}
