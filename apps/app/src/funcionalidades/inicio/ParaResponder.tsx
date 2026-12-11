import { CURVAS, ESPACO, MOVIMENTO_DAS_TELAS } from '@uj/tokens'
import { router } from 'expo-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { View, type LayoutChangeEvent } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'

import type { Idioma } from '@uj/dominio'

import { paraTraduzir, useIdioma } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import type { EscalaDoInicio } from '@/servicos/contratoDosEventos'
import { usePreferenciasDeAcessibilidade } from '@/ui/acessibilidade'
import { DeslizarParaResponder } from '@/ui/DeslizarParaResponder'
import { Secao } from '@/ui/Secao'
import { dataDoInstante, formatarDataPorExtenso, formatarHora } from '@/utilidades/datas'

import { useTravaDeGravacao } from '../comunidade/permissoes'
import { useRespostasOtimistas } from '../escalas/respostasOtimistas'
import { descreverParte } from './momento'

export const MOTIVO_SEM_INTERNET = paraTraduzir('Precisa de internet para responder.')

interface Props {
  /** As convocações esperando resposta (já sem as que a pessoa acabou de responder). */
  itens: readonly EscalaDoInicio[]
  fuso: string
  semInternet: boolean
  aoAceitar: (item: EscalaDoInicio) => void
  aoRecusar: (item: EscalaDoInicio) => void
}

/**
 * O que o cartão diz (D75, D119): o título é o NOME DO ENCONTRO; embaixo, uma frase com o dia, a hora
 * e a parte da pessoa, "Sexta, 25 de dezembro, 20:00. Você: Louvor · Vocal." Dois encontros no mesmo
 * dia se distinguem pela hora e pela parte.
 */
export function textosDaLinhaParaResponder(
  item: Pick<EscalaDoInicio, 'eventoTitulo' | 'eventoInicio' | 'funcao' | 'etapaTitulo'>,
  fuso: string,
  idioma: Idioma = idiomaAtivo(),
): { titulo: string; descricao: string } {
  const t = tradutorPara(idioma)
  const parte = descreverParte(item, idioma)
  const data = formatarDataPorExtenso(dataDoInstante(item.eventoInicio, fuso), false, idioma)
  return {
    titulo: item.eventoTitulo,
    descricao: t('{{dia}}, {{hora}}. Você: {{parte}}.', {
      dia: data.charAt(0).toLocaleUpperCase('pt-BR') + data.slice(1),
      hora: formatarHora(item.eventoInicio, fuso),
      parte: parte.charAt(0).toLocaleUpperCase('pt-BR') + parte.slice(1),
    }),
  }
}

/**
 * Uma linha que encolhe quando a pessoa responde (a altura é a exceção declarada do movimento, 9 da
 * direção A). Quem aceita vê "Aceito" por um instante antes (`espera`). Com Reduzir movimento, some na hora. A linha continua montada
 * até o fim do encolher; `aoTerminar` avisa quem a tira da lista.
 */
function LinhaQueEncolhe({
  encolher,
  espera = 0,
  aoTerminar,
  children,
}: {
  encolher: boolean
  espera?: number
  aoTerminar: () => void
  children: ReactNode
}) {
  const { reduzirMovimento } = usePreferenciasDeAcessibilidade()
  const altura = useSharedValue<number | null>(null)
  const progresso = useSharedValue(1)
  const medida = useRef(0)

  // Quem chama passa uma função nova a cada desenho; a animação não pode recomeçar por isso.
  const terminar = useRef(aoTerminar)
  useEffect(() => {
    terminar.current = aoTerminar
  }, [aoTerminar])

  // A animação é um sistema externo: roda quando a resposta é dada.
  useEffect(() => {
    if (!encolher) {
      progresso.set(1)
      return
    }
    if (reduzirMovimento || medida.current === 0) {
      const sumir = setTimeout(() => {
        progresso.set(0)
        terminar.current()
      }, espera)
      return () => clearTimeout(sumir)
    }
    progresso.set(
      withDelay(
        espera,
        withTiming(0, {
          duration: MOVIMENTO_DAS_TELAS.linhaEncolhe,
          easing: Easing.bezier(...CURVAS.padrao),
          reduceMotion: ReduceMotion.Never,
        }),
      ),
    )
    const fim = setTimeout(() => terminar.current(), espera + MOVIMENTO_DAS_TELAS.linhaEncolhe)
    return () => {
      clearTimeout(fim)
      cancelAnimation(progresso)
    }
  }, [encolher, espera, reduzirMovimento, progresso])

  const estilo = useAnimatedStyle(() => ({
    opacity: progresso.value,
    ...(altura.value !== null && progresso.value < 1
      ? { height: altura.value * progresso.value, overflow: 'hidden' as const }
      : {}),
  }))

  function medir(e: LayoutChangeEvent) {
    if (progresso.value >= 1) {
      medida.current = e.nativeEvent.layout.height
      altura.set(e.nativeEvent.layout.height)
    }
  }

  return (
    <Animated.View onLayout={medir} style={estilo}>
      {children}
    </Animated.View>
  )
}

/**
 * "Para responder" (3.1 do UX, D119): as convocações de OUTROS encontros que esperam a pessoa (o do
 * cartão de cima responde dentro do cartão). Cada cartão diz o encontro, o dia, a hora e a parte da
 * pessoa, e tem "Não posso ir" e "Aceitar" sempre visíveis; deslizar é atalho. O toque no nome abre o
 * encontro. Quem aceita vê "Aceito" e o cartão recolhe; se desfaz, ele volta. Sem internet, ou com a
 * comunidade só para consulta (ADR 0011), os botões ficam desabilitados com o motivo escrito.
 */
export function ParaResponder({ itens, fuso, semInternet, aoAceitar, aoRecusar }: Props) {
  const { t, idioma } = useIdioma()
  const otimistas = useRespostasOtimistas()
  const trava = useTravaDeGravacao(semInternet, t(MOTIVO_SEM_INTERNET))
  // Linhas que já terminaram de encolher: só somem de vez enquanto a resposta segue em espera.
  const [ocultas, setOcultas] = useState<ReadonlySet<string>>(new Set())
  const visiveis = itens.filter((i) => !(ocultas.has(i.id) && otimistas.has(i.id)))
  if (visiveis.length === 0) return null

  return (
    <Secao titulo={t('Para responder')} estilo="titulo">
      <View style={{ gap: ESPACO.e12 }}>
        {visiveis.map((item) => {
          const resposta = otimistas.get(item.id)
          return (
            <LinhaQueEncolhe
              key={item.id}
              encolher={resposta !== undefined}
              espera={resposta === 'confirmada' ? MOVIMENTO_DAS_TELAS.respostaAVista : 0}
              aoTerminar={() => setOcultas((atual) => new Set(atual).add(item.id))}
            >
              <DeslizarParaResponder
                {...textosDaLinhaParaResponder(item, fuso, idioma)}
                resposta={resposta ? (resposta === 'confirmada' ? 'aceita' : 'recusada') : null}
                aoAceitar={() => aoAceitar(item)}
                aoRecusar={() => aoRecusar(item)}
                desabilitado={trava.travado}
                {...(trava.motivo ? { motivo: trava.motivo } : {})}
                aoPressionar={() =>
                  router.push({
                    pathname: '/evento/[eventoId]',
                    params: { eventoId: item.eventoId },
                  })
                }
              />
            </LinhaQueEncolhe>
          )
        })}
      </View>
    </Secao>
  )
}
