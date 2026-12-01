import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { hojeNoFuso, type DataLocal } from '@/utilidades/datas'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { Icone } from '@/ui/Icone'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { useAniversariantes } from '../frequencia/consultas'
import { usePermissoesDaFrequencia } from '../frequencia/permissoes'
import {
  chaveDoLembreteDoAniversario,
  chaveDoLembreteRecusado,
  deveLembrarDoAniversario,
  emQuantosDias,
  quandoFazAniversario,
} from './aniversario'

export interface LinhaDoAniversariante {
  vinculoId: string
  nome: string
  /** "Hoje", "Amanhã" ou "Sábado, 6/12", no idioma da tela. */
  quando: string
  /** Faz aniversário hoje (o selo "Hoje"): não depende do texto, que muda com o idioma. */
  ehHoje: boolean
}

/**
 * Os aniversariantes dos próximos dias, já em palavras e em ordem (hoje primeiro). Com a `data` da
 * API, "hoje" é a data local de hoje no fuso da comunidade (o relógio deste aparelho, na hora de
 * mostrar); sem ela (API anterior), `hojeDoInicio`, como antes. Quem já passou (consulta guardada
 * de ontem) sai da lista. Lista vazia: o Início não reserva espaço para o bloco.
 */
export function useAniversariantesDaSemana(
  comunidadeId: string,
  hojeDoInicio: DataLocal,
): LinhaDoAniversariante[] {
  const { t, idioma } = useIdioma()
  const { verAniversarios } = usePermissoesDaFrequencia()
  const fuso = useFusoDaComunidade()
  const consulta = useAniversariantes(comunidadeId, verAniversarios)
  const lista = consulta.data?.aniversariantes ?? []
  if (!verAniversarios || lista.length === 0) return []
  const hojeLocal = hojeNoFuso(fuso, new Date())
  return lista
    .map((a) => {
      const hoje = a.data ? hojeLocal : hojeDoInicio
      return { a, hoje, dias: emQuantosDias(a, hoje) }
    })
    .filter((x) => x.dias >= 0)
    .sort((x, y) => x.dias - y.dias)
    .map(({ a, hoje, dias }) => ({
      vinculoId: a.vinculoId,
      nome: a.nome,
      quando: quandoFazAniversario(a, hoje, t, idioma),
      ehHoje: dias === 0,
    }))
}

/**
 * "Aniversariantes da semana" no Início, para qualquer membro (F23). O Início só monta o bloco
 * quando há alguém. O de hoje leva o selo "Hoje" com ícone (cor nunca é o único sinal). Sem botão
 * de WhatsApp: o app lembra, a pessoa decide como dar os parabéns.
 */
export function AniversariantesDaSemana({ linhas }: { linhas: LinhaDoAniversariante[] }) {
  const { t } = useIdioma()
  if (linhas.length === 0) return null
  return (
    <CartaoDeVidro sobrancelha={t('Aniversariantes da semana')} lista>
      <Lista>
        {linhas.map((a) => {
          const ehHoje = a.ehHoje
          return (
            <LinhaDeLista
              key={a.vinculoId}
              icone="celebrar"
              titulo={a.nome}
              descricao={ehHoje ? t('Faz aniversário hoje') : a.quando}
              {...(ehHoje
                ? { extra: <Chip texto={t('Hoje')} tom="quente" icone="celebrar" /> }
                : {})}
              rotuloAcessivel={
                ehHoje
                  ? t('{{nome}} faz aniversário hoje', { nome: a.nome })
                  : t('{{nome}} faz aniversário: {{quando}}', { nome: a.nome, quando: a.quando })
              }
            />
          )
        })}
      </Lista>
    </CartaoDeVidro>
  )
}

export interface Lembrete {
  /** O lembrete está na tela. */
  visivel: boolean
  /** Foi pôr o aniversário: some agora e, se não salvou, volta no máximo daqui a uma semana. */
  esconder: () => void
  /** "Agora não": não volta mais neste aparelho para esta conta (dá para pôr em Editar perfil). */
  nuncaMais: () => void
}

/**
 * Quando mostrar o "Quer que a comunidade lembre do seu aniversário?": só para quem ainda não
 * preencheu, no máximo uma vez por semana (a data da última vez fica neste aparelho) e nunca mais
 * depois de "Agora não". Com a API que ainda não conhece o aniversário (`undefined`), não.
 */
export function useLembreteDoAniversario(): Lembrete {
  const { conta } = useSessao()
  const [mostrar, setMostrar] = useState(false)
  const semAniversario = conta?.aniversario === null
  const contaId = conta?.id ?? null

  useEffect(() => {
    if (!semAniversario || !contaId) return
    let vivo = true
    void (async () => {
      if (await lerPreferenciaLocal<boolean>(chaveDoLembreteRecusado(contaId))) return
      const chave = chaveDoLembreteDoAniversario(contaId)
      const ultimaVez = await lerPreferenciaLocal<number>(chave)
      const agora = Date.now()
      if (!vivo || !deveLembrarDoAniversario(ultimaVez, agora)) return
      // Conta a partir de agora: na próxima abertura do app nesta semana, ele não volta.
      await gravarPreferenciaLocal(chave, agora)
      if (vivo) setMostrar(true)
    })()
    return () => {
      vivo = false
    }
  }, [semAniversario, contaId])

  return {
    visivel: semAniversario && mostrar,
    esconder: () => setMostrar(false),
    nuncaMais: () => {
      setMostrar(false)
      if (contaId) void gravarPreferenciaLocal(chaveDoLembreteRecusado(contaId), true)
    },
  }
}

/**
 * "Quer que a comunidade lembre do seu aniversário?": discreta e dispensável. Dois botões só
 * (pedido do dono, 30/11/2026): pôr agora, ou "Agora não", que encerra o assunto neste aparelho.
 * Perguntar de novo toda semana a quem já disse não seria insistente; o texto diz onde pôr depois.
 */
export function LembreteDoAniversario({ lembrete }: { lembrete: Lembrete }) {
  const { t } = useIdioma()
  const { cores } = useTema()
  if (!lembrete.visivel) return null
  return (
    <CartaoDeVidro>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
        <Icone nome="celebrar" cor={cores.destaque} tamanho={22} />
        <View style={{ flex: 1, gap: ESPACO.e4 }}>
          <Texto variante="corpo">{t('Quer que a comunidade lembre do seu aniversário?')}</Texto>
          <Texto variante="apoio">{t('Se preferir, dá para pôr depois em Editar perfil.')}</Texto>
        </View>
      </View>
      <ParDeBotoes>
        <Botao
          titulo={t('Pôr meu aniversário')}
          variante="secundario"
          tamanho="medio"
          dica={t('Abre Editar perfil')}
          aoPressionar={() => {
            lembrete.esconder()
            router.push('/editar-perfil')
          }}
        />
        <Botao
          titulo={t('Agora não')}
          variante="terciario"
          tamanho="medio"
          dica={t('Não pergunta mais neste aparelho')}
          aoPressionar={lembrete.nuncaMais}
        />
      </ParDeBotoes>
    </CartaoDeVidro>
  )
}
