import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { paraTraduzir, traduzirAgora, useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type {
  Disponibilidade,
  EncontroAguardandoResposta,
  MinhaEscala,
  Substituicao,
} from '@/servicos/contratoDosEventos'
import { mostrarToast } from '@/ui/Toast'
import { mostrarDesfazer } from '@/ui/ToastComDesfazer'
import { confirmar } from '@/utilidades/confirmar'
import { dataDoInstante, type DataLocal } from '@/utilidades/datas'

import { diaEMesCurto } from '../agenda/semanas'
import { useSoParaConsulta } from '../comunidade/permissoes'
import { naComunidade, textoDeConsulta } from '../eventos/consultas'
import type { RegraDaSemana } from './regrasDaSemana'
import { textoDoAceite } from '../inicio/momento'
import { definirResposta, limparResposta } from './respostasOtimistas'

export function useMinhasEscalas(comunidadeId: string | null) {
  return useQuery({
    queryKey: CHAVES.minhasEscalas(comunidadeId ?? ''),
    queryFn: () =>
      api
        .get<{ escalas: MinhaEscala[] }>(`${naComunidade(comunidadeId!)}/minhas-escalas`)
        .then((r) => r.escalas),
    enabled: comunidadeId !== null,
  })
}

/** Para quem convoca (D57): encontros publicados com convocação sem resposta ou recusada. */
export function useAguardandoResposta(comunidadeId: string | null, habilitado: boolean) {
  return useQuery({
    queryKey: CHAVES.aguardandoResposta(comunidadeId ?? ''),
    queryFn: () =>
      api
        .get<{
          encontros: EncontroAguardandoResposta[]
        }>(`${naComunidade(comunidadeId!)}/convocacoes/aguardando-resposta`)
        .then((r) => r.encontros),
    enabled: comunidadeId !== null && habilitado,
  })
}

export function useSubstituicoes(comunidadeId: string | null) {
  return useQuery({
    queryKey: CHAVES.substituicoes(comunidadeId ?? ''),
    queryFn: () =>
      api
        .get<{ substituicoes: Substituicao[] }>(`${naComunidade(comunidadeId!)}/substituicoes`)
        .then((r) => r.substituicoes),
    enabled: comunidadeId !== null,
  })
}

/** Membro recebe só a própria; organização recebe a de todos (a RLS decide). */
export function useDisponibilidade(
  comunidadeId: string | null,
  de: DataLocal,
  ate: DataLocal,
  habilitado = true,
) {
  return useQuery({
    queryKey: CHAVES.disponibilidade(comunidadeId ?? '', de, ate),
    queryFn: () =>
      api
        .get<{ disponibilidade: Disponibilidade[] }>(
          `${naComunidade(comunidadeId!)}/disponibilidade${textoDeConsulta({ de, ate })}`,
        )
        .then((r) => r.disponibilidade),
    enabled: comunidadeId !== null && habilitado,
  })
}

/**
 * "Dias em que não posso" (D140): marcar grava `disponivel: false`; desmarcar apaga o dia, que volta
 * ao neutro (nem "posso", nem "não posso"). A liderança vê ao montar o encontro.
 */
export function useNaoPossoNoDia(comunidadeId: string) {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: ({ data, naoPosso }: { data: DataLocal; naoPosso: boolean }) =>
      naoPosso
        ? api.put(`${naComunidade(comunidadeId)}/disponibilidade/${data}`, { disponivel: false })
        : api.delete(`${naComunidade(comunidadeId)}/disponibilidade/${data}`),
    onSettled: () =>
      consultas.invalidateQueries({ queryKey: ['c', comunidadeId, 'disponibilidade'] }),
  })
}

/** As regras da semana da pessoa e os horários em que a comunidade se encontra (D141). */
export function useRegrasDaSemana(comunidadeId: string) {
  return useQuery({
    queryKey: CHAVES.regrasDaSemana(comunidadeId),
    queryFn: () =>
      api.get<{ regras: RegraDaSemana[]; horarios: RegraDaSemana[] }>(
        `${naComunidade(comunidadeId)}/disponibilidade/semanal`,
      ),
  })
}

export function useNaoPossoNaSemana(comunidadeId: string) {
  const consultas = useQueryClient()
  return useMutation({
    mutationFn: (r: RegraDaSemana & { naoPosso: boolean }) =>
      api.put(`${naComunidade(comunidadeId)}/disponibilidade/semanal`, r),
    onSettled: () => consultas.invalidateQueries({ queryKey: CHAVES.regrasDaSemana(comunidadeId) }),
  })
}

/** Tudo que mostra escala depende destas três listas, mais o Início, o resumo e o evento. */
export function useInvalidarEscalas(comunidadeId: string) {
  const consultas = useQueryClient()
  return async () => {
    await Promise.all([
      consultas.invalidateQueries({ queryKey: CHAVES.minhasEscalas(comunidadeId) }),
      consultas.invalidateQueries({ queryKey: CHAVES.substituicoes(comunidadeId) }),
      consultas.invalidateQueries({ queryKey: CHAVES.aguardandoResposta(comunidadeId) }),
      consultas.invalidateQueries({ queryKey: CHAVES.inicio(comunidadeId) }),
      consultas.invalidateQueries({ queryKey: ['c', comunidadeId, 'evento'] }),
      // O resumo do Início conta convocações e pedidos de substituição.
      consultas.invalidateQueries({ queryKey: ['c', comunidadeId, 'eventos', 'visao-geral'] }),
    ])
  }
}

export type Resposta = 'confirmar' | 'recusar'

/** O toast depois de responder (D54): a pessoa sabe que a resposta chegou. */
export const TEXTO_DEPOIS_DE_RESPONDER: Readonly<Record<Resposta, string>> = {
  confirmar: paraTraduzir('Você aceitou. A organização já vê sua resposta.'),
  recusar: paraTraduzir('Pronto. A organização foi avisada.'),
}

/** "Não posso ir" sempre pergunta antes: a organização recebe um aviso. */
export function confirmarQueNaoPodeIr(): Promise<boolean> {
  return confirmar({
    titulo: traduzirAgora('Avisar que você não pode ir?'),
    mensagem: traduzirAgora('A organização recebe o aviso para chamar outra pessoa.'),
    confirmar: traduzirAgora('Avisar que não posso'),
    cancelar: traduzirAgora('Voltar'),
    destrutivo: true,
  })
}

/** Aceitar ("confirmar" na API) ou avisar que não pode ir ("recusar") a própria convocação. */
export function useResponderEscala(comunidadeId: string) {
  const invalidar = useInvalidarEscalas(comunidadeId)
  const { t } = useIdioma()
  return useMutation({
    mutationFn: ({ atribuicaoId, resposta }: { atribuicaoId: string; resposta: Resposta }) =>
      api.post(`${naComunidade(comunidadeId)}/atribuicoes/${atribuicaoId}/${resposta}`),
    onSuccess: async (_dados, { resposta }) => {
      mostrarToast({ texto: t(TEXTO_DEPOIS_DE_RESPONDER[resposta]) })
      await invalidar()
    },
  })
}

// ------------------------------------------------------------ responder com Desfazer (D69)

/** O que o toast precisa saber da convocação que a pessoa responde. */
export interface ParteParaResponder {
  /** O id da convocação (atribuição). */
  atribuicaoId: string
  eventoInicio: string
  fuso: string
  funcao: string
  /** Título da etapa ("Louvor"); nulo quando a pessoa foi convocada ao encontro todo. */
  etapaTitulo: string | null
}

export const TEXTO_DE_FALHA_AO_RESPONDER = paraTraduzir('Não deu para registrar sua resposta.')

/**
 * Aceitar e "Não posso ir" sem diálogo (D69, padrão 5.2): o ato aparece feito na hora, o toast
 * dá 10 s para desfazer e SÓ DEPOIS a resposta sai (e a liderança é avisada). Desfazer devolve
 * a convocação a "Aguardando sua resposta" sem ter enviado nada. Se o envio falhar, o toast
 * volta com "Tentar de novo". Sem tela por trás: se a pessoa sair da tela, o envio segue.
 */
export function useResponderComDesfazer(comunidadeId: string) {
  const invalidar = useInvalidarEscalas(comunidadeId)
  const { t, idioma } = useIdioma()
  // ADR 0011: só para consulta, a resposta nem começa (os botões já travam com o motivo). Nada de
  // mostrar "aceitou" para depois voltar atrás com o 409.
  const soConsulta = useSoParaConsulta()

  /**
   * O envio. A resposta já aparece feita e fica assim enquanto o envio tenta (D74): sai ao fim da
   * contagem, ao sair da tela ou do app, e repete sozinho se a rede falhar. Se falhar de vez, a
   * convocação volta a "Aguardando sua resposta" e a faixa oferece "Tentar de novo".
   */
  async function enviar(parte: ParteParaResponder, resposta: Resposta) {
    definirResposta(parte.atribuicaoId, resposta === 'confirmar' ? 'confirmada' : 'recusada')
    await api.post(`${naComunidade(comunidadeId)}/atribuicoes/${parte.atribuicaoId}/${resposta}`)
    await invalidar()
    limparResposta(parte.atribuicaoId)
  }

  function responder(parte: ParteParaResponder, resposta: Resposta) {
    if (soConsulta) return
    definirResposta(parte.atribuicaoId, resposta === 'confirmar' ? 'confirmada' : 'recusada')
    mostrarDesfazer({
      texto:
        resposta === 'confirmar' ? textoDoAceite(parte, idioma) : t('Você avisou que não pode ir.'),
      textoDaFalha: t('Não deu para registrar sua resposta. Toque em Tentar de novo.'),
      aoDesfazer: () => limparResposta(parte.atribuicaoId),
      aoFalhar: () => limparResposta(parte.atribuicaoId),
      aoConfirmar: () => enviar(parte, resposta),
    })
  }

  return {
    aceitar: (parte: ParteParaResponder) => responder(parte, 'confirmar'),
    recusar: (parte: ParteParaResponder) => responder(parte, 'recusar'),
  }
}

/**
 * "Assumir" um pedido de ajuda: um toque, com Desfazer de 10 s (a pessoa que pediu só é avisada
 * depois). Devolve os pedidos já assumidos na tela (para a linha sumir na hora) e a ação.
 */
export function useAssumirComDesfazer(comunidadeId: string) {
  const invalidar = useInvalidarEscalas(comunidadeId)
  const { t, idioma } = useIdioma()
  const [assumidos, setAssumidos] = useState<ReadonlySet<string>>(new Set())
  const soConsulta = useSoParaConsulta()

  const tirar = (id: string) =>
    setAssumidos((atual) => {
      const novo = new Set(atual)
      novo.delete(id)
      return novo
    })

  function assumir(pedido: {
    id: string
    funcao: string
    etapa: string | null
    inicio: string
    fuso: string
  }) {
    if (soConsulta) return
    setAssumidos((atual) => new Set(atual).add(pedido.id))
    const dia = diaEMesCurto(dataDoInstante(pedido.inicio, pedido.fuso), idioma)
    mostrarDesfazer({
      texto: t('Você assumiu {{parte}}, {{dia}}.', { parte: pedido.etapa ?? pedido.funcao, dia }),
      aoDesfazer: () => tirar(pedido.id),
      textoDaFalha: t('Não deu para assumir. Ninguém foi avisado. Toque em Tentar de novo.'),
      aoFalhar: () => tirar(pedido.id),
      // Sai ao fim da contagem, ao sair da tela ou do app (D74), e repete se a rede falhar.
      aoConfirmar: async () => {
        setAssumidos((atual) => new Set(atual).add(pedido.id))
        await api.post(`${naComunidade(comunidadeId)}/substituicoes/${pedido.id}/assumir`)
        await invalidar()
        tirar(pedido.id)
      },
    })
  }

  return { assumidos, assumir }
}
