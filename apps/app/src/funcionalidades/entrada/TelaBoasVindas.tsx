import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { gravarPreferenciaLocal } from '@/estado/preferenciaLocal'
import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import { abrirAjustes } from '@/servicos/notificacoesDoSistema'
import { Avatar } from '@/ui/Avatar'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { parametro } from '@/utilidades/parametros'
import { primeiroNome } from '@/utilidades/formatos'

import {
  ADIAR_DESLIGADOS_POR_MS,
  ADIAR_POR_MS,
  CHAVE_DO_ADIAMENTO,
  CHAVE_DO_ADIAMENTO_DESLIGADOS,
} from '../notificacoes/PedidoDeNotificacoes'
import { pedirPermissaoEmContexto, usePermissaoDoSistema } from '../notificacoes/permissao'

export const AVISOS_LIGADOS = paraTraduzir('Avisos ligados.')
export const FALHA_AO_LIGAR_OS_AVISOS = paraTraduzir(
  'Não deu para ligar os avisos. Você pode ligar depois em Perfil, Ajustes de notificação.',
)

interface PropsDasBoasVindas {
  /** O nome da comunidade em que a pessoa acabou de entrar. */
  comunidade: string
  cor?: string | undefined
  /** Quem criou a comunidade: a única ação é montar o primeiro encontro. */
  lider?: boolean
  /**
   * Entrou também num ministério (conta nova pelo convite de ministério): o card diz qual, e toda
   * saída daqui leva à página dele em vez do Início.
   */
  ministerio?: { id: string; nome: string } | undefined
}

/**
 * Boas-vindas (UX v3, fluxo a e auditoria de 21/11, seção 8): um degrau ANTES do Início, uma só vez
 * por entrada (código, link, convite ou pedido aceito). Uma ação principal: o valor do app (ser
 * avisado de encontro e convocação) depende da permissão de notificação, que o sistema só pergunta
 * uma vez, então ela é pedida agora, depois de explicar. "Agora não" leva ao Início do mesmo
 * jeito. Sem termo nem formulário: o consentimento já foi dado na entrada.
 *
 * A resposta dada aqui vale para a folha de avisos do Início (`PedidoDeNotificacoes`): sem gravar o
 * adiamento, quem tocava em "Agora não" via a mesma pergunta logo em seguida (pedido do dono,
 * 30/11/2026, sem redundância).
 *
 * Para quem já liga os avisos o botão vira "Ver o próximo encontro"; no sistema que bloqueou, vira
 * "Abrir os ajustes"; na web (sem notificação), "Ir para o Início".
 */
export function BoasVindas({ comunidade, cor, lider = false, ministerio }: PropsDasBoasVindas) {
  const { t } = useIdioma()
  const { conta } = useSessao()
  const permissao = usePermissaoDoSistema()
  const [pedindo, setPedindo] = useState(false)
  const nome = primeiroNome(conta?.nome)
  const seguir = () =>
    ministerio
      ? router.replace({
          pathname: '/ministerios/[ministerioId]',
          params: { ministerioId: ministerio.id },
        })
      : router.replace('/')

  /**
   * Grava antes de sair: a folha do Início relê o adiamento quando a pessoa deixa esta tela, e
   * precisa encontrá-lo já gravado (gravar nunca falha a ponto de prender alguém aqui).
   */
  async function adiarAFolhaDoInicio(chave: string, porMs: number) {
    await gravarPreferenciaLocal(chave, Date.now() + porMs)
  }

  async function agoraNao() {
    // Quem negou no sistema vê, no Início, a folha dos "desligados"; quem nunca respondeu, a pergunta.
    if (permissao === 'negada') {
      await adiarAFolhaDoInicio(CHAVE_DO_ADIAMENTO_DESLIGADOS, ADIAR_DESLIGADOS_POR_MS)
    } else {
      await adiarAFolhaDoInicio(CHAVE_DO_ADIAMENTO, ADIAR_POR_MS)
    }
    seguir()
  }

  async function abrirOsAjustes() {
    // Igual a "Agora não" com os avisos negados: se a pessoa não ligar lá, o Início não insiste.
    await adiarAFolhaDoInicio(CHAVE_DO_ADIAMENTO_DESLIGADOS, ADIAR_DESLIGADOS_POR_MS)
    await abrirAjustes()
  }

  async function ligar() {
    setPedindo(true)
    try {
      // Como em `PedidoDeNotificacoes.ligar`: com um "Não permitir" no diálogo do sistema, a folha
      // dos "desligados" não deve emendar no Início.
      await adiarAFolhaDoInicio(CHAVE_DO_ADIAMENTO_DESLIGADOS, ADIAR_DESLIGADOS_POR_MS)
      const resultado = await pedirPermissaoEmContexto()
      mostrarToast(
        resultado === 'concedida'
          ? { texto: t(AVISOS_LIGADOS) }
          : { texto: t(FALHA_AO_LIGAR_OS_AVISOS), tipo: 'erro' },
      )
    } finally {
      setPedindo(false)
    }
    seguir()
  }

  const principal = lider
    ? {
        titulo: t('Marcar o primeiro encontro'),
        aoPressionar: () => router.replace('/evento/novo'),
      }
    : permissao === 'concedida'
      ? ministerio
        ? {
            titulo: t('Abrir o ministério {{nome}}', { nome: ministerio.nome }),
            aoPressionar: seguir,
          }
        : { titulo: t('Ver o próximo encontro'), aoPressionar: seguir }
      : permissao === 'indisponivel'
        ? ministerio
          ? {
              titulo: t('Abrir o ministério {{nome}}', { nome: ministerio.nome }),
              aoPressionar: seguir,
            }
          : { titulo: t('Ir para o Início'), aoPressionar: seguir }
        : permissao === 'negada'
          ? { titulo: t('Abrir os ajustes'), aoPressionar: () => void abrirOsAjustes() }
          : { titulo: t('Ligar os avisos'), aoPressionar: () => void ligar() }
  const comAgoraNao = !lider && permissao !== 'concedida' && permissao !== 'indisponivel'

  return (
    <Tela
      pilha
      semVoltar
      titulo={nome ? t('Tudo pronto, {{nome}}.', { nome }) : t('Tudo pronto.')}
      momento="dia"
    >
      <Cartao
        variante="momento"
        momento="dia"
        etiqueta={t('Bem-vindo')}
        titulo={
          ministerio
            ? t('Você entrou em {{comunidade}} e no ministério {{nome}}.', {
                comunidade,
                nome: ministerio.nome,
              })
            : t('Você entrou em {{comunidade}}.', { comunidade })
        }
        acoes={
          <View style={{ gap: ESPACO.e8 }}>
            <Botao
              titulo={principal.titulo}
              tamanho="grande"
              larguraTotal
              carregando={pedindo}
              aoPressionar={principal.aoPressionar}
            />
            {comAgoraNao ? (
              <Botao
                titulo={t('Agora não')}
                variante="terciario"
                aoPressionar={() => void agoraNao()}
              />
            ) : null}
          </View>
        }
      >
        <View style={{ gap: ESPACO.e12 }}>
          <Avatar nome={comunidade} {...(cor ? { cor } : {})} lado={56} decorativo />
          <Texto variante="corpo" cor="textoSuave">
            {lider
              ? t(
                  'Marque o primeiro encontro e chame a equipe. Quem for chamado recebe o aviso no celular.',
                )
              : t(
                  'Quando a liderança marcar um encontro ou chamar você para servir, a gente avisa pelo celular.',
                )}
          </Texto>
        </View>
      </Cartao>
    </Tela>
  )
}

/** Rota `/boas-vindas`: o nome da comunidade vem no parâmetro `comunidade`; sem ele, a ativa. */
export function TelaBoasVindas() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const parametros = useLocalSearchParams<{
    comunidade?: string | string[]
    lider?: string | string[]
    ministerioId?: string | string[]
    ministerio?: string | string[]
  }>()
  const nome = parametro(parametros.comunidade) ?? comunidadeAtiva?.nome ?? t('a sua comunidade')
  const ministerioId = parametro(parametros.ministerioId)
  const nomeDoMinisterio = parametro(parametros.ministerio)
  return (
    <BoasVindas
      comunidade={nome}
      cor={comunidadeAtiva?.nome === nome ? comunidadeAtiva.cor : undefined}
      lider={parametro(parametros.lider) === '1'}
      ministerio={
        ministerioId && nomeDoMinisterio ? { id: ministerioId, nome: nomeDoMinisterio } : undefined
      }
    />
  )
}
