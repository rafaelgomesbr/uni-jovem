import { ESPACO } from '@uj/tokens'
import { useState } from 'react'
import { View } from 'react-native'

import { paraTraduzir, traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { ResumoDoPdf } from '@/servicos/contratoDoPdf'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { CaixaDeMarcar } from '@/ui/CaixaDeMarcar'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Texto } from '@/ui/Texto'

import { SeloDePdf } from '../pdf/CartaoDoPdf'
import { descricaoDoPdf, formatarTamanho } from '../pdf/formatos'
import { AVISO_DE_DIREITOS, TEXTO_DA_CONFIRMACAO_DE_DIREITOS } from './tipos'

export const TEXTO_SEM_PDF = paraTraduzir(
  'Anexe a cifra ou a partitura que você já tem em PDF. O PDF abre inteiro, do jeito que foi anexado: ele não muda de tom.',
)

/** Em português (a chave): quem guarda o erro na tela guarda `t(MENSAGEM_DE_CONFIRMAR_O_PDF)`. */
export const MENSAGEM_DE_CONFIRMAR_O_PDF = paraTraduzir(
  'Confirme os direitos de uso para anexar o PDF.',
)

/**
 * A música nova foi salva e o PDF não foi junto: o caminho que existe para quem a cadastrou. Quem
 * gerencia a biblioteca anexa no "Editar"; o líder, no "Anexar PDF" da própria música (C1).
 */
export function textoDoPdfQueNaoFoi(
  {
    gerencia,
    jaNaMusica = false,
    titulo,
  }: {
    gerencia: boolean
    /** A tela da música abre logo em seguida (Nova música); senão, a pessoa abre pela Biblioteca. */
    jaNaMusica?: boolean
    /** Cadastrada pelo repertório do encontro: o título entra na frase. */
    titulo?: string
  },
  t: Traduzir = traduzirAgora,
): string {
  const inicio = titulo
    ? t('“{{titulo}}” entrou no repertório, mas o PDF não foi anexado.', { titulo })
    : t('A música foi salva, mas o PDF não foi anexado.')
  // Cada caminho é uma frase inteira (a ordem das palavras muda de um idioma para o outro).
  const caminho = jaNaMusica
    ? gerencia
      ? t('Toque em Editar e depois em Anexar PDF.')
      : t('Toque em Anexar PDF.')
    : gerencia
      ? t('Abra a música na Biblioteca e toque em Editar e depois em Anexar PDF.')
      : t('Abra a música na Biblioteca e toque em Anexar PDF.')
  return `${inicio} ${caminho}`
}

interface Props {
  /** O PDF já anexado à música (nulo se não há). */
  atual: ResumoDoPdf | null
  /** Na música nova: o arquivo já escolhido, que só vai quando a música for salva. */
  escolhido: { nome: string; tamanho: number } | null
  /** O que está em curso agora, para o botão certo girar. */
  ocupado: 'enviando' | 'removendo' | null
  /** Mensagem humana da última tentativa que não deu certo (arquivo grande, não é PDF, sem internet). */
  erro: string | null
  /** O mesmo aceite de direitos da cifra em texto: sem ele não se anexa. */
  confirmada: boolean
  aoConfirmar: (confirmada: boolean) => void
  erroDaConfirmacao: string | null
  /** Tocou em anexar sem o aceite: o pai marca o erro do aceite (que a tela mostra em texto). */
  aoSemAceite: () => void
  aoEscolher: () => void
  /** Sem ele, não há "Remover o PDF" (o líder anexa e troca o PDF da música dele, C1). */
  aoRemover?: () => void
  /** Música salva: "Abrir" mostra o PDF que está anexado. */
  aoAbrir?: () => void
  /**
   * O campo da cifra já mostra o aviso de direitos (há cifra em texto) e, se a cifra é nova ou
   * mudou, a caixa do aceite: o PDF reaproveita o que já está na tela, em vez de repeti-lo.
   */
  avisoJaNaTela?: boolean
  caixaJaNaTela?: boolean
}

/**
 * "Anexar PDF" da música (D76), na Biblioteca. Mostra o PDF anexado (nome e tamanho) com "Trocar"
 * e "Remover", o progresso do envio e o erro em linguagem humana. Direitos autorais: o MESMO aviso e
 * o MESMO aceite da cifra em texto. Tocar em "Anexar PDF" sem o aceite mostra o aviso e a caixa, com
 * o que falta escrito; com o aceite marcado, abre a escolha do arquivo. Nada fica escondido em
 * gesto: tudo é botão com texto.
 */
export function CampoDePdf({
  atual,
  escolhido,
  ocupado,
  erro,
  confirmada,
  aoConfirmar,
  erroDaConfirmacao,
  aoSemAceite,
  aoEscolher,
  aoRemover,
  aoAbrir,
  avisoJaNaTela = false,
  caixaJaNaTela = false,
}: Props) {
  const { t, idioma } = useIdioma()
  const [pediuAceite, setPediuAceite] = useState(false)
  const temAlgo = atual !== null || escolhido !== null
  const mostrarCaixa = (pediuAceite || confirmada) && !caixaJaNaTela

  function anexar() {
    if (!confirmada) {
      setPediuAceite(true)
      aoSemAceite()
      return
    }
    aoEscolher()
  }

  return (
    <CartaoDeVidro
      opaco
      sobrancelha={t('PDF da música')}
      intervalo={ESPACO.e12}
      extra={temAlgo ? <SeloDePdf /> : undefined}
    >
      {atual ? (
        <View
          style={{ gap: ESPACO.e4 }}
          accessible
          accessibilityLabel={t('PDF anexado: {{pdf}}', { pdf: descricaoDoPdf(atual, idioma) })}
        >
          <Texto variante="tituloItem">{t('PDF anexado')}</Texto>
          <Texto variante="meta" cor="textoSuave">
            {descricaoDoPdf(atual, idioma)}
          </Texto>
        </View>
      ) : escolhido ? (
        <View
          style={{ gap: ESPACO.e4 }}
          accessible
          accessibilityLabel={t(
            'PDF escolhido: {{nome}}, {{tamanho}}. Ele será anexado quando você salvar a música.',
            { nome: escolhido.nome, tamanho: formatarTamanho(escolhido.tamanho, idioma) },
          )}
        >
          <Texto variante="tituloItem">{t('PDF escolhido')}</Texto>
          <Texto variante="meta" cor="textoSuave">
            {`${escolhido.nome} · ${formatarTamanho(escolhido.tamanho, idioma)}`}
          </Texto>
          <Texto variante="corpo" cor="textoSuave">
            {t('Ele será anexado quando você salvar a música.')}
          </Texto>
        </View>
      ) : (
        <Texto variante="corpo" cor="textoSuave">
          {t(TEXTO_SEM_PDF)}
        </Texto>
      )}

      {mostrarCaixa ? (
        <>
          {avisoJaNaTela ? null : (
            <Aviso tipo="info" titulo={t('Direitos autorais')}>
              {t(AVISO_DE_DIREITOS)}
            </Aviso>
          )}
          <CaixaDeMarcar
            rotulo={t(TEXTO_DA_CONFIRMACAO_DE_DIREITOS)}
            marcada={confirmada}
            aoMudar={aoConfirmar}
            erro={erroDaConfirmacao}
          />
        </>
      ) : null}

      {erro ? (
        <Aviso tipo="erro" titulo={t('Não deu para anexar o PDF')} anunciar>
          {erro}
        </Aviso>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
        <Botao
          titulo={temAlgo ? t('Trocar o PDF') : t('Anexar PDF')}
          icone={temAlgo ? 'sincronizar' : 'adicionar'}
          variante="secundario"
          tamanho="medio"
          carregando={ocupado === 'enviando'}
          tituloCarregando={t('Enviando o PDF...')}
          desabilitado={ocupado === 'removendo'}
          motivo={t('Aguarde: o PDF está sendo removido.')}
          aoPressionar={anexar}
        />
        {atual && aoAbrir ? (
          <Botao
            titulo={t('Abrir PDF')}
            icone="externo"
            variante="secundario"
            tamanho="medio"
            desabilitado={ocupado !== null}
            aoPressionar={aoAbrir}
          />
        ) : null}
        {temAlgo && aoRemover ? (
          <Botao
            titulo={t('Remover o PDF')}
            variante="destrutivo"
            tamanho="medio"
            carregando={ocupado === 'removendo'}
            tituloCarregando={t('Removendo...')}
            desabilitado={ocupado === 'enviando'}
            aoPressionar={aoRemover}
          />
        ) : null}
      </View>
    </CartaoDeVidro>
  )
}
