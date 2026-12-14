import type { Idioma } from '@uj/dominio'
import * as Linking from 'expo-linking'
import { useEffect, useState } from 'react'
import { AppState, Platform } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { registrarAoEncerrarSessao } from '@/estado/aoEncerrarSessao'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { fusoDoAparelho } from '@/utilidades/datas'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { useInicio, type RespostaDoInicioComMomento } from '../inicio/consultas'
import { linhaDoTempo, quadroDoEncontro, quadroParaResponder } from './conteudo'
import ParaResponder from './ParaResponder'
import ProximoEncontro from './ProximoEncontro'

const NADA_MARCADO: RespostaDoInicioComMomento = {
  proximosEventos: [],
  minhasEscalas: [],
  minhasTarefas: [],
  substituicoesAbertas: 0,
}

/**
 * O link que o toque no widget abre (`unijovem://evento/…`). O expo-linking lê o esquema do
 * manifesto do app; sem ele (testes), vale o esquema de produção, para o quadro nunca ficar sem
 * destino.
 */
function linkDoApp(caminho: string): string {
  try {
    return Linking.createURL(caminho)
  } catch {
    return `unijovem://${caminho.replace(/^\//, '')}`
  }
}

/**
 * Manda aos widgets da tela de início o que o Início já leu (D144). `null` é "sem sessão": o
 * widget volta a "Abra o app", sem nenhum dado da conta que saiu. Falha do sistema nunca chega à
 * pessoa: o widget só fica com o quadro anterior até a próxima abertura.
 */
export function publicarNosWidgets(
  dados: RespostaDoInicioComMomento | null,
  idioma: Idioma,
  fuso: string,
  agora = new Date(),
) {
  if (Platform.OS === 'web') return
  const ctx = {
    idioma,
    fuso,
    link: linkDoApp,
    nomeDoApp: NOME_DO_APP,
  }
  try {
    if (Platform.OS === 'ios') {
      ProximoEncontro.updateTimeline(
        linhaDoTempo(dados, agora, ctx).map((e) => ({ date: e.data, props: e.props })),
      )
    } else {
      ProximoEncontro.updateSnapshot(quadroDoEncontro(dados, agora, ctx))
    }
    ParaResponder.updateSnapshot(quadroParaResponder(dados, agora, ctx))
  } catch {
    // Sem App Group ou widget ainda não instalado: nada a fazer, o app segue igual.
  }
}

// Ao sair, a tela de início do celular deixa de mostrar o encontro e a parte de quem saiu.
registrarAoEncerrarSessao(() => publicarNosWidgets(null, idiomaAtivo(), fusoDoAparelho()))

/**
 * Sem interface: mantém os widgets em dia com o Início. Usa a mesma leitura do Início (mesma chave
 * de cache, nenhum pedido a mais) e refaz os quadros quando os dados mudam, quando o idioma muda e
 * a cada volta ao app (o relógio andou). No iPhone, a linha do tempo cobre a semana sem o app
 * aberto; no Android, o quadro é o de agora.
 */
export function WidgetsEmDia() {
  const { comunidadeAtiva } = useSessao()
  const { idioma } = useIdioma()
  const fuso = useFusoDaComunidade()
  const inicio = useInicio(comunidadeAtiva?.id ?? null)
  const [volta, setVolta] = useState(0)

  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'active') setVolta((v) => v + 1)
    })
    return () => assinatura.remove()
  }, [])

  const dados = comunidadeAtiva ? inicio.data : NADA_MARCADO
  useEffect(() => {
    if (!dados) return
    publicarNosWidgets(dados, idioma, fuso)
  }, [dados, idioma, fuso, volta])

  return null
}
