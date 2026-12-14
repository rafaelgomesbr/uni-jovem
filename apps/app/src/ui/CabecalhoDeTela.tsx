import { ALTURA, ESPACO, RAIO, RITMO } from '@uj/tokens'
import type { ReactNode, Ref } from 'react'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'

import { BotaoIcone } from './Botao'
import type { NoDeTexto } from './foco'
import { voltarOu } from './navegacao'
import { Texto } from './Texto'
import { useTema } from './tema'
import { soNaWeb } from './web'

export type TipoDeCabecalho = 'raiz' | 'pilha' | 'folha'

export interface PropsDoCabecalhoDeTela {
  tipo: TipoDeCabecalho
  titulo?: string
  /** Subtítulo em `corpo` suave, 4 abaixo do título (no máximo 2 linhas na pilha). */
  subtitulo?: string
  /**
   * Bloco próprio 8 abaixo do título (ou do subtítulo), como a meta e os
   * chips do detalhe do evento (quadro 03).
   */
  abaixoDoTitulo?: ReactNode
  /** O que a tela é, 4 acima do título ("Ministério", com o ícone): a etiqueta da versão C. */
  acimaDoTitulo?: ReactNode
  /** Raiz: a linha de 44 com a pílula e o status. */
  linhaDoTopo?: ReactNode
  /** Raiz: só ícone de 44 à direita do título ("+", "Convidar"). */
  acaoDoTitulo?: ReactNode
  /** Pilha: ações de 44 à direita do voltar, com intervalo de 12 (chip e botão não se encostam). */
  acoes?: ReactNode
  /**
   * Pilha: a ação que conclui a tela (`BotaoDoCabecalho`: "Salvar", "Publicar"), na linha do
   * voltar, encostada à direita. Sem espaço (fonte grande, tela estreita), desce para a linha de
   * baixo, ainda à direita: nunca corta nem cobre o voltar.
   */
  acao?: ReactNode
  /** Pilha sem voltar (o link é a entrada, como no convite). */
  semVoltar?: boolean
  /**
   * Pilha aberta como modal (`fullScreenModal`, `modal`): o botão da esquerda
   * é "Fechar" (`xmark`) em vez de "Voltar", e fecha o modal.
   */
  modal?: boolean
  aoVoltar?: () => void
  /** Folha: o fechar (`xmark`, 44) à direita do título. */
  aoFechar?: () => void
  /** Fluxo com passos: "PASSO 2 DE 3" e a barra de segmentos acima do título. */
  passos?: { atual: number; total: number }
  refDoTitulo?: Ref<NoDeTexto>
}

/** Voltar padrão: a tela anterior ou, sem histórico (link aberto direto), o Início. */
export function voltar() {
  voltarOu('/')
}

/**
 * Cabeçalho de tela próprio (seção 2.12.16), no lugar do cabeçalho nativo:
 * - raiz: linha de 48 (comunidade e sino), 26, `display` 33/37 (D119);
 * - pilha: linha de 48 com o voltar em vidro (rótulo "Voltar"; "Fechar" no
 *   modal) e ações, 26, `tituloTela` 33/37 e subtítulo 4 abaixo;
 * - folha: título `tituloCartao` (23/28) à esquerda e o fechar à direita.
 */
export function CabecalhoDeTela({
  tipo,
  titulo,
  subtitulo,
  abaixoDoTitulo,
  acimaDoTitulo,
  linhaDoTopo,
  acaoDoTitulo,
  acoes,
  acao,
  semVoltar = false,
  modal = false,
  aoVoltar = voltar,
  aoFechar,
  passos,
  refDoTitulo,
}: PropsDoCabecalhoDeTela) {
  const { t } = useIdioma()
  if (tipo === 'folha') {
    return (
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: ESPACO.e12,
          minHeight: ALTURA.iconeSo,
        }}
      >
        <Texto variante="tituloCartao" nivel={1} ref={refDoTitulo} style={{ flex: 1 }}>
          {titulo}
        </Texto>
        {aoFechar ? (
          <BotaoIcone
            icone="fechar"
            texto={t('Fechar')}
            rotulo={t('Fechar')}
            aoPressionar={aoFechar}
          />
        ) : null}
      </View>
    )
  }

  const linha =
    tipo === 'raiz' ? (
      linhaDoTopo
    ) : semVoltar && !acoes && !acao ? null : (
      <View
        style={{
          minHeight: ALTURA.iconeSo,
          flexDirection: 'row',
          // Com fonte grande o voltar e a ação podem não caber lado a lado: a ação desce.
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: ESPACO.e8,
        }}
      >
        {semVoltar ? <View /> : <BotaoDeSaida modal={modal} aoPressionar={aoVoltar} />}
        {acoes || acao ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: ESPACO.e12,
              // Na linha de baixo, continua à direita (onde o polegar e o olho esperam a ação).
              marginLeft: 'auto',
            }}
          >
            {acoes}
            {acao}
          </View>
        ) : null}
      </View>
    )

  const espacoAteOTitulo = linha ? RITMO.acimaDoTitulo : 0

  return (
    <View>
      {linha}
      {passos ? <Passos {...passos} margem={espacoAteOTitulo} /> : null}
      {acimaDoTitulo && !passos ? (
        <View style={{ marginTop: espacoAteOTitulo }}>{acimaDoTitulo}</View>
      ) : null}
      {titulo ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: ESPACO.e12,
            marginTop: passos ? ESPACO.e12 : acimaDoTitulo ? ESPACO.e4 : espacoAteOTitulo,
          }}
        >
          <Texto
            variante={tipo === 'raiz' ? 'display' : 'tituloTela'}
            ref={refDoTitulo}
            style={{ flex: 1 }}
            {...soNaWeb({ tabIndex: -1 })}
          >
            {titulo}
          </Texto>
          {acaoDoTitulo}
        </View>
      ) : null}
      {subtitulo ? (
        <Texto
          variante="corpo"
          cor="textoSuave"
          numberOfLines={tipo === 'pilha' ? 2 : undefined}
          style={{ marginTop: ESPACO.e4 }}
        >
          {subtitulo}
        </Texto>
      ) : null}
      {abaixoDoTitulo ? <View style={{ marginTop: ESPACO.e8 }}>{abaixoDoTitulo}</View> : null}
    </View>
  )
}

/**
 * O botão da esquerda da pilha: "Voltar" (`chevron.left`) ou, no modal, "Fechar" (`xmark`). Com a
 * palavra ao lado do ícone (D75): um ícone sozinho não diz "voltar" para todo mundo.
 */
export function BotaoDeSaida({
  modal,
  aoPressionar,
}: {
  modal: boolean
  aoPressionar: () => void
}) {
  const { t } = useIdioma()
  return modal ? (
    <BotaoIcone
      icone="fechar"
      texto={t('Fechar')}
      rotulo={t('Fechar')}
      aoPressionar={aoPressionar}
    />
  ) : (
    <BotaoIcone
      icone="voltar"
      texto={t('Voltar')}
      rotulo={t('Voltar')}
      aoPressionar={aoPressionar}
    />
  )
}

/** "PASSO 2 DE 3", 8, barra de segmentos de 4 (concluídos e o atual em primária). */
function Passos({ atual, total, margem }: { atual: number; total: number; margem: number }) {
  const { cores } = useTema()
  const { t } = useIdioma()
  const texto = t('Passo {{atual}} de {{total}}', { atual, total })
  return (
    <View style={{ marginTop: margem, gap: ESPACO.e8 }} accessible accessibilityLabel={texto}>
      <Texto variante="sobrancelha" accessibilityRole="text">
        {texto}
      </Texto>
      <View style={{ flexDirection: 'row', gap: ESPACO.e4 }}>
        {Array.from({ length: total }, (_, i) => (
          <View
            key={i}
            style={{
              flex: 1,
              height: 4,
              borderRadius: RAIO.pilula,
              backgroundColor: i < atual ? cores.primaria : cores.tonal,
            }}
          />
        ))}
      </View>
    </View>
  )
}
