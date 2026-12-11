import type { Idioma } from '@uj/dominio'
import { useEffect, useRef, type ComponentRef } from 'react'
import { AccessibilityInfo, Platform, type View } from 'react-native'

import { idiomaAtivo, traduzirPara, useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Acordeao } from '@/ui/Acordeao'
import { RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'

import { CabecalhoDeAcordeao } from '../comunidade/CabecalhoDeAcordeao'
import { dataEHoraDoCartao } from '../inicio/quando'
import { EditarDadosDoEncontro } from './EditarDadosDoEncontro'

/** Quem hospeda a seção decide quando ela está aberta (um "Editar" de fora a abre). */
export interface EdicaoNoResumo {
  aberta: boolean
  /** O toque no cabeçalho pede abrir ou recolher (recolher com algo digitado pergunta antes). */
  aoAlternar: (aberta: boolean) => void
  /** Salvou: a seção se recolhe. */
  aoSalvar: () => void
  aoMudarSujo: (sujo: boolean) => void
}

/** "Sáb., 28 nov. · 16:00 · Salão principal": a linha que o cabeçalho diz com a seção fechada. */
export function resumoDosDadosDoEncontro(
  evento: DetalheDoEvento,
  idioma: Idioma = idiomaAtivo(),
): string {
  const local = evento.local?.nome ?? traduzirPara(idioma, 'Local a definir')
  return `${dataEHoraDoCartao(evento.inicio, evento.fuso, idioma)} · ${local}`
}

/**
 * "Dados do encontro" (primeiro bloco do Resumo da organização): o formulário de edição dentro do
 * próprio encontro, dobrado. O cabeçalho traz o nome da seção e "Editar", escrito e com lápis,
 * para ninguém ter de adivinhar que ali se toca (o leitor de tela ouve também dia, hora e local). Antes havia dois
 * caminhos quase iguais (o cartão e um botão "Editar" para outra tela); agora é um só.
 */
export function SecaoDadosDoEncontro({
  evento,
  comunidadeId,
  edicao,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
  edicao: EdicaoNoResumo
}) {
  const { t, idioma } = useIdioma()
  const resumo = resumoDosDadosDoEncontro(evento, idioma)
  const cabecalho = useRef<ComponentRef<typeof View>>(null)
  const { aberta } = edicao
  // Ao abrir, o foco do leitor de tela vai para o cabeçalho da seção: sem isso ele ficava no botão
  // de onde a pessoa veio (o "Editar" do Início) e não sabia que algo abriu. Só no app
  // nativo; na web o foco do navegador já cuida disso.
  useEffect(() => {
    if (!aberta || Platform.OS === 'web') return
    try {
      // `setAccessibilityFocus(findNodeHandle(...))` está obsoleto no React Native 0.88: o mesmo
      // pedido vai por `sendAccessibilityEvent` com o próprio nó.
      if (cabecalho.current) AccessibilityInfo.sendAccessibilityEvent(cabecalho.current, 'focus')
    } catch {
      // Sem leitor de tela (ou sem nó ainda): nada a fazer.
    }
  }, [aberta])
  return (
    // O formulário fica fora do cartão da linha: um nível de cartão só, com a largura toda da tela.
    <Acordeao
      emCartao
      recuo={RECUO_DA_LISTA.texto}
      aberto={aberta}
      aoAlternar={edicao.aoAlternar}
      refDoBotao={cabecalho}
      rotuloRecolhido={t('Dados do encontro: {{resumo}}. Recolhido, toque para editar.', {
        resumo,
      })}
      rotuloAberto={t('Dados do encontro. Aberto, toque para recolher.')}
      cabecalho={(aberto) => (
        <CabecalhoDeAcordeao
          icone="editar"
          // O que dá para mudar aqui, e não o dia e o lugar: eles já estão na lista logo acima.
          titulo={t('Dados do encontro')}
          {...(aberto ? {} : { apoio: t('Dia, hora, local e quem pode ver') })}
          {...(aberto ? {} : { extra: <ChamadaEditar /> })}
        />
      )}
    >
      <EditarDadosDoEncontro
        comunidadeId={comunidadeId}
        inicial={evento}
        aoSalvar={edicao.aoSalvar}
        aoMudarSujo={edicao.aoMudarSujo}
        aoCancelar={() => edicao.aoAlternar(false)}
        naSecao
      />
    </Acordeao>
  )
}

/** "Editar" em palavras, na cor de destaque: para ninguém ter de adivinhar que ali se toca. */
function ChamadaEditar() {
  const { t } = useIdioma()
  return (
    <Texto variante="botao" cor="destaque">
      {t('Editar')}
    </Texto>
  )
}
