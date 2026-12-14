import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ehEtapaDeLouvor,
  ehFuncaoDaBanda,
  FUNCOES_DA_BANDA,
  mesmaFuncao,
  normalizarFuncaoDaBanda,
  type FuncaoDaBanda,
} from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { useEffect, useState, type ReactNode } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import { participacoesAtivas } from '@/servicos/contratoDasPontas'
import {
  ROTAS_DA_CONVOCACAO_SEM_APP,
  type ConviteDeConvocacaoCriado,
} from '@/servicos/contratoDosConvites'
import { chamadasV3 } from '@/servicos/contratoV3'
import type {
  Atribuicao,
  DetalheDoEvento,
  EstadoDaAtribuicao,
  Etapa,
} from '@/servicos/contratoDosEventos'
import { ehErroDaApi, mensagemDoErro } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { anunciar } from '@/ui/anunciar'
import { Campo, CampoDeBusca } from '@/ui/Campo'
import { CampoDeEscolha } from '@/ui/CampoDeEscolha'
import { Cartao } from '@/ui/Cartao'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { Icone } from '@/ui/Icone'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { mostrarToast } from '@/ui/Toast'
import { frasePraDesfazer, mostrarDesfazer, useSegundosDoDesfazer } from '@/ui/ToastComDesfazer'

import { LinkCompartilhavel } from '../comunidade/LinkCompartilhavel'
import { usePessoasAtivas } from '../comunidade/consultas'
import { comoNaFuncao, mensagemDaConvocacaoSemApp } from '../convite/convocacao'
import {
  devolverRemovidas,
  esperarConvocados,
  esperarRemocao,
  tirarConvocadosEmEspera,
  useConvocadosEmEspera,
  useRemovidasEmEspera,
} from './convocadosOtimistas'
import { naComunidade, useInvalidarEventos } from './consultas'
import {
  jaTemNaFuncao,
  primeiroNome,
  rotuloDoPapel,
  type PapelDaPessoa,
  type PessoaNaLista,
} from './listaDeQuemVai'

/**
 * Convocação (D54, D69, D74): a organização convoca, a pessoa aceita ou avisa que não pode ir. Na
 * API e no banco continua sendo "atribuição" e "escala"; só a interface fala em convocação.
 */

/** Aviso fixo do Quem vai enquanto o encontro é rascunho (membro não vê rascunho). */
export const AVISO_DE_RASCUNHO = paraTraduzir(
  'Rascunho: ninguém recebe a convocação até você publicar.',
)

/**
 * O texto depois de convocar diz o que de fato aconteceu: só o encontro
 * publicado e futuro dispara o aviso no celular (0011 e 0023).
 */
export function textoDepoisDeConvocar(
  evento: Pick<DetalheDoEvento, 'status' | 'inicio'>,
  t: Traduzir = traduzirAgora,
): string {
  if (evento.status === 'rascunho') {
    return t('Salvo. A pessoa recebe a convocação quando você publicar.')
  }
  if (evento.status === 'publicado' && new Date(evento.inicio).getTime() > Date.now()) {
    return t('Convocação enviada. A resposta aparece aqui.')
  }
  return t('Convocação salva. A resposta aparece aqui.')
}

/**
 * O retorno de "Convocar" (D86): quem organiza e se convoca já está confirmado, sem aviso para si.
 * `outros` são as demais pessoas convocadas; `nomeDoOutro`, o primeiro nome quando é uma só.
 */
export function textoDepoisDeConvocarEmLote(
  p: {
    outros: number
    nomeDoOutro: string | null
    incluiVoce: boolean
    emPalavras: string
    avisa: boolean
  },
  t: Traduzir = traduzirAgora,
): string {
  const voce = p.incluiVoce
    ? t('Você já está confirmado em {{papel}}.', { papel: p.emPalavras })
    : null
  if (p.outros === 0) return voce ? `${t('Pronto.')} ${voce}` : t('Pronto.')
  const um = p.outros === 1
  const quem = um && p.nomeDoOutro ? p.nomeDoOutro : quantasPessoas(p.outros, t)
  const frase = { n: p.outros, quem, papel: p.emPalavras }
  if (p.avisa) {
    return [
      t('Pronto.'),
      voce,
      t('{{quem}} foi convocada para {{papel}} e recebeu o aviso.', {
        ...frase,
        plural: '{{quem}} foram convocadas para {{papel}} e receberam o aviso.',
      }),
    ]
      .filter(Boolean)
      .join(' ')
  }
  return voce
    ? t('Salvo. {{voce}} {{quem}} recebe a convocação quando você publicar.', {
        ...frase,
        voce,
        plural: 'Salvo. {{voce}} {{quem}} recebem a convocação quando você publicar.',
      })
    : t('Salvo. Ninguém foi avisado ainda: {{quem}} recebe a convocação quando você publicar.', {
        ...frase,
        plural:
          'Salvo. Ninguém foi avisado ainda: {{quem}} recebem a convocação quando você publicar.',
      })
}

/** "1 pessoa" ou "3 pessoas". */
export function quantasPessoas(n: number, t: Traduzir = traduzirAgora): string {
  return t('{{n}} pessoa', { n, plural: '{{n}} pessoas' })
}

/**
 * "5 convocados: 3 aceitaram, 1 aguardando, 1 não pode ir". Só as partes com
 * alguém; nulo quando ninguém foi convocado.
 */
export function resumoDosConvocados(
  atribuicoes: readonly Pick<Atribuicao, 'estado'>[],
  t: Traduzir = traduzirAgora,
) {
  const total = atribuicoes.length
  if (total === 0) return null
  const quantos = (estado: EstadoDaAtribuicao) =>
    atribuicoes.filter((a) => a.estado === estado).length
  const aceitaram = quantos('confirmada')
  const aguardando = quantos('pendente')
  const naoPodem = quantos('recusada')
  const pediram = quantos('substituicao_pedida')
  const partes = [
    aceitaram > 0 && t('{{n}} aceitou', { n: aceitaram, plural: '{{n}} aceitaram' }),
    aguardando > 0 && t('{{n}} aguardando', { n: aguardando }),
    naoPodem > 0 && t('{{n}} não pode ir', { n: naoPodem, plural: '{{n}} não podem ir' }),
    pediram > 0 && t('{{n}} pediu troca', { n: pediram, plural: '{{n}} pediram troca' }),
  ].filter((x): x is string => typeof x === 'string')
  return t('{{n}} convocado: {{partes}}', {
    n: total,
    partes: partes.join(', '),
    plural: '{{n}} convocados: {{partes}}',
  })
}

/** Quantas pessoas, sem repetir, tem a convocação (quem aceita duas partes conta uma vez). */
export function pessoasDistintas(atribuicoes: readonly Pick<Atribuicao, 'vinculoId' | 'estado'>[]) {
  return new Set(atribuicoes.filter((a) => a.estado !== 'recusada').map((a) => a.vinculoId)).size
}

/** Máximo de pessoas por chamada (o servidor recusa mais que isso). */
const MAXIMO_POR_LOTE = 30

/**
 * Sem nada digitado, quantas pessoas cada grupo ("Do ministério", "Sugeridas") mostra. Numa
 * comunidade de 100 pessoas a lista inteira não cabe na folha nem na cabeça de quem procura
 * (pedido do dono, 01/12/2026): o resto se acha pela busca.
 */
export const LIMITE_SEM_BUSCA = 8
/** Com a busca, quantas pessoas a folha mostra no máximo; passou disso, pede mais letras. */
export const LIMITE_DA_BUSCA = 30
/** Espera o dedo parar antes de anunciar a contagem, para o leitor de tela não falar a cada letra. */
const PAUSA_DO_ANUNCIO_MS = 700

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

/** Corta os grupos, na ordem, até `limite` itens somando todos (os primeiros grupos têm vez). */
function cortarNaOrdem<T>(grupos: readonly (readonly T[])[], limite: number): T[][] {
  let resta = limite
  return grupos.map((grupo) => {
    const parte = grupo.slice(0, Math.max(resta, 0))
    resta -= parte.length
    return parte
  })
}

/**
 * Anuncia a contagem da busca quando a pessoa para de digitar. O leitor de tela é um sistema
 * externo à tela, por isso o efeito; a espera evita um anúncio por letra.
 */
function useAnunciarDepoisDaPausa(texto: string | null) {
  useEffect(() => {
    if (!texto) return
    const espera = setTimeout(() => anunciar(texto), PAUSA_DO_ANUNCIO_MS)
    return () => clearTimeout(espera)
  }, [texto])
}

function descreverSugestao(
  funcao: string,
  vezes: number,
  disponivel: boolean | null,
  t: Traduzir,
): string {
  const partes = [
    vezes > 0
      ? t('serviu em {{funcao}} {{n}} vez', {
          funcao: t(funcao).toLowerCase(),
          n: vezes,
          plural: 'serviu em {{funcao}} {{n}} vezes',
        })
      : null,
    disponivel ? t('disponível neste dia') : null,
  ].filter(Boolean)
  return partes.join(' · ')
}

/** "quem conduz" e "quem ajuda": o nome das funções padrão do encontro, como o líder as escolhe. */
export function rotuloDaFuncao(funcao: string, t: Traduzir = traduzirAgora): string {
  if (funcao === 'responsável') return t('quem conduz')
  if (funcao === 'integrante') return t('quem ajuda')
  return t(funcao).toLocaleLowerCase('pt-BR')
}

/** A função como etiqueta ao lado do nome: "Vocal", "Quem conduz" (D135). */
export function etiquetaDaFuncao(funcao: string, t: Traduzir = traduzirAgora): string {
  const r = rotuloDaFuncao(funcao, t)
  return r.charAt(0).toLocaleUpperCase('pt-BR') + r.slice(1)
}

/** Onde a pessoa serve: o encontro inteiro ou o título da etapa. */
export function nomeDoBloco(
  etapaId: string | null,
  etapas: readonly Pick<Etapa, 'id' | 'titulo'>[],
  t: Traduzir = traduzirAgora,
) {
  if (etapaId === null) return t('Encontro inteiro')
  return etapas.find((e) => e.id === etapaId)?.titulo ?? t('Outra etapa')
}

/** "Encontro inteiro (quem ajuda)", "Louvor (violão)": o bloco e a função, para dizer onde já está. */
export function ondeJaEsta(
  a: Pick<Atribuicao, 'etapaId' | 'funcao'>,
  etapas: readonly Pick<Etapa, 'id' | 'titulo'>[],
  t: Traduzir = traduzirAgora,
): string {
  return `${nomeDoBloco(a.etapaId, etapas, t)} (${rotuloDaFuncao(a.funcao, t)})`
}

// ------------------------------------------------------------------ o papel

type FuncaoDaEquipe = 'responsável' | 'integrante' | 'outra'

/** O que a pessoa vai fazer: uma função da banda ou uma da equipe (D74: o app descobre "onde"). */
export type Papel =
  { tipo: 'banda'; funcao: FuncaoDaBanda } | { tipo: 'equipe'; funcao: FuncaoDaEquipe }

const PAPEIS_DA_EQUIPE: readonly { valor: FuncaoDaEquipe; rotulo: string }[] = [
  { valor: 'responsável', rotulo: paraTraduzir('Quem conduz') },
  { valor: 'integrante', rotulo: paraTraduzir('Quem ajuda') },
  { valor: 'outra', rotulo: paraTraduzir('Outra função') },
]

function papelInicial(
  funcaoInicial: string | null,
  etapa: Pick<Etapa, 'titulo'> | null,
): { papel: Papel | null; outra: string } {
  const noLouvor = etapa !== null && ehEtapaDeLouvor(etapa.titulo)
  if (funcaoInicial) {
    if (noLouvor || ehFuncaoDaBanda(funcaoInicial)) {
      const funcao = normalizarFuncaoDaBanda(funcaoInicial)
      return {
        papel: { tipo: 'banda', funcao },
        outra: funcao === 'Outro' ? funcaoInicial : '',
      }
    }
    if (funcaoInicial === 'responsável' || funcaoInicial === 'integrante') {
      return { papel: { tipo: 'equipe', funcao: funcaoInicial }, outra: '' }
    }
    return { papel: { tipo: 'equipe', funcao: 'outra' }, outra: funcaoInicial }
  }
  if (noLouvor) return { papel: null, outra: '' }
  return { papel: { tipo: 'equipe', funcao: etapa ? 'responsável' : 'integrante' }, outra: '' }
}

/** O nome do papel como a API o guarda (a função da banda é a da lista padrão). */
function nomeDoPapel(papel: Papel | null, outra: string): string {
  if (!papel) return ''
  if (papel.tipo === 'banda') return papel.funcao === 'Outro' ? outra.trim() : papel.funcao
  return papel.funcao === 'outra' ? outra.trim() : papel.funcao
}

/** Como o papel aparece nos títulos: "Violão", "ajudar", "Som da igreja". */
function papelEmPalavras(papel: Papel, nome: string, t: Traduzir): string {
  if (papel.tipo === 'equipe' && papel.funcao === 'responsável') return t('conduzir')
  if (papel.tipo === 'equipe' && papel.funcao === 'integrante') return t('ajudar')
  // As funções padrão da banda se traduzem; a escrita à mão fica como a pessoa escreveu.
  if (papel.tipo === 'banda' && papel.funcao !== 'Outro') return t(nome)
  return nome
}

/** O encontro já saiu do rascunho e ainda vai acontecer: convocar avisa a pessoa. */
function avisaAoConvocar(evento: Pick<DetalheDoEvento, 'status' | 'inicio'>): boolean {
  return evento.status === 'publicado' && new Date(evento.inicio).getTime() > Date.now()
}

/** Para onde a convocação vai, em uma expressão: "o Louvor", "o encontro", "Boas-vindas". */
function destinoDaConvocacao(
  papel: Papel | null,
  etapaId: string | null,
  etapas: readonly Pick<Etapa, 'id' | 'titulo'>[],
  t: Traduzir,
): string {
  const etapa = etapas.find((e) => e.id === etapaId)
  if (papel?.tipo === 'banda') return t('o Louvor')
  return etapa ? etapa.titulo : t('o encontro')
}

/**
 * Folha "Convocar" (D69, D73, D74). Dois passos numa tela só: o que a pessoa vai fazer (o título
 * muda com a escolha: "Convocar para Violão") e quem. O app descobre sozinho onde o papel mora (a
 * banda vai para a etapa do Louvor; o resto, para o encontro, ou para a etapa de onde a folha foi
 * aberta). Cada pessoa aparece UMA vez. Sem nada digitado, só "Do ministério" e "Sugeridas" (até
 * LIMITE_SEM_BUSCA cada) e a frase que leva à busca, com quantas faltam; com a busca, qualquer
 * pessoa da comunidade, até LIMITE_DA_BUSCA. Quem foi marcado e saiu da vista fica em "Escolhidas",
 * no topo (pedido do dono, 01/12/2026: "imagina um app com 100 pessoas"). Trocar o papel
 * limpa as marcações: nada vaza de um papel para o outro. O bloqueio vale só para a MESMA combinação
 * de etapa e função, e diz o motivo; função que já tem gente explica ("Bateria: já tem Bruno.") em
 * vez de esconder o caminho. "Convocar 2 pessoas para o Louvor" diz o que acontece: o rascunho não
 * avisa ninguém; o publicado avisa depois da contagem do Desfazer, e o envio sai também se a
 * pessoa sair da tela ou do app (D74).
 */
export function FolhaDeConvocar({
  evento,
  etapa,
  comunidadeId,
  aberta,
  aoFechar,
  funcaoInicial = null,
  semPapelInicial = false,
  pessoaInicial = null,
}: {
  evento: DetalheDoEvento
  /** A etapa fixa (a tela da etapa). Sem ela, o app descobre pelo papel. */
  etapa: Etapa | null
  comunidadeId: string
  aberta: boolean
  aoFechar: () => void
  /** O papel de onde o toque saiu ("Bateria"). Sem ele, a folha abre em "Quem ajuda". */
  funcaoInicial?: string | null
  /** Abre sem nenhum papel escolhido: quem convoca diz qual (a banda, por exemplo). */
  semPapelInicial?: boolean
  /** "Chamar para servir" da tela da pessoa (D135): ela já vem marcada, em qualquer papel. */
  pessoaInicial?: string | null
}) {
  const { cores } = useTema()
  const { t, idioma } = useIdioma()
  const invalidar = useInvalidarEventos(comunidadeId)
  const segundos = useSegundosDoDesfazer()
  const inicio = semPapelInicial ? { papel: null, outra: '' } : papelInicial(funcaoInicial, etapa)
  const [papel, setPapel] = useState<Papel | null>(inicio.papel)
  const [outra, setOutra] = useState(inicio.outra)
  const [busca, setBusca] = useState('')
  const comPessoa = pessoaInicial ? [pessoaInicial] : []
  const [marcadas, setMarcadas] = useState<readonly string[]>(comPessoa)

  const noLouvor = etapa !== null && ehEtapaDeLouvor(etapa.titulo)
  const mostraEquipe = !noLouvor
  const mostraBanda = etapa === null || noLouvor
  const louvor = evento.etapas.find((e) => ehEtapaDeLouvor(e.titulo)) ?? null
  // A banda mora na etapa do Louvor (ou no encontro inteiro, se não houver); o resto, onde a folha abriu.
  const etapaId = etapa ? etapa.id : papel?.tipo === 'banda' ? (louvor?.id ?? null) : null

  const pedeNome = papel !== null && papel.funcao === (papel.tipo === 'banda' ? 'Outro' : 'outra')
  const nomeDaFuncao = nomeDoPapel(papel, outra)
  const pronta = nomeDaFuncao.length >= 2
  const emEspera = useConvocadosEmEspera(evento.id)
  const removidas = useRemovidasEmEspera()

  function escolherPapel(novo: Papel) {
    // Escolher de novo o mesmo papel (na lista do campo, por exemplo) não apaga as marcações.
    if (papel?.tipo === novo.tipo && papel.funcao === novo.funcao) return
    setPapel(novo)
    setOutra('')
    // Quem estava marcado para o papel anterior não vem junto: a marcação é deste papel. A pessoa
    // de "Chamar para servir" continua: foi ela que trouxe quem convoca até aqui.
    setMarcadas(comPessoa)
    // O link criado é da função anterior: a nova pede outro.
    conviteSemApp.reset()
  }

  const pessoas = usePessoasAtivas(comunidadeId)
  const { conta } = useSessao()
  // ADR 0012: "Convidar quem ainda não tem o app": um link de uma pessoa para esta função.
  const conviteSemApp = useMutation({
    mutationFn: (funcao: string) =>
      api.post<ConviteDeConvocacaoCriado>(
        ROTAS_DA_CONVOCACAO_SEM_APP.criar(comunidadeId, evento.id),
        { funcao },
      ),
  })
  // Quem convoca e se marca entra já confirmado (D86): só quem convoca abre esta folha.
  const meuVinculo = (pessoas.pessoas ?? []).find((p) => p.contaId === conta?.id)?.vinculoId
  const sugestoes = useQuery({
    queryKey: [
      'c',
      comunidadeId,
      'eventos',
      'sugestoes-de-convocacao',
      evento.id,
      etapaId ?? 'geral',
      nomeDaFuncao,
    ],
    queryFn: () => chamadasV3.sugestoesDeConvocacao(comunidadeId, evento.id, nomeDaFuncao, etapaId),
    enabled: aberta && pronta,
    retry: false,
  })

  // Tudo o que já existe neste encontro, com quem está na espera do Desfazer (também conta).
  const existentes = [
    ...evento.atribuicoes.filter((a) => !removidas.has(a.id)),
    ...emEspera.map((c) => ({
      id: c.chave,
      etapaId: c.etapaId,
      vinculoId: c.vinculoId,
      funcao: c.funcao,
      estado: 'pendente' as const,
      nome: c.nome,
    })),
  ]
  // O bloqueio é só da MESMA combinação (etapa e função): estar no encontro inteiro não impede de
  // tocar no Louvor, nem tocar violão impede de cantar (D73).
  const naMesmaFuncao = (a: (typeof existentes)[number]) =>
    pronta && a.etapaId === etapaId && mesmaFuncao(a.funcao, nomeDaFuncao)
  const jaPelaApi = new Set(sugestoes.data?.jaConvocadas ?? [])
  const naoPodem = new Set((sugestoes.data?.indisponiveis ?? []).map((i) => i.vinculoId))
  const quemTem = [
    ...new Set(
      existentes
        .filter((a) => naMesmaFuncao(a) && a.estado !== 'recusada')
        .map((a) => primeiroNome(a.nome)),
    ),
  ]
  const rotuloDoPapelEscolhido = pronta
    ? rotuloDoPapel({ funcao: nomeDaFuncao, etapaId }, evento.etapas, idioma)
    : ''
  const jaTem = pronta ? jaTemNaFuncao(rotuloDoPapelEscolhido, quemTem, idioma) : null

  const termo = semAcento(busca.trim())
  const buscando = termo.length > 0
  const todasAsPessoas = pessoas.pessoas ?? []
  // ADR 0010: no encontro de um ministério, as pessoas dele vêm primeiro ("Do ministério Música").
  // A API manda quem é do ministério; sem ela, a lista de pessoas diz de quais cada uma participa.
  const ministerioDoEncontro = sugestoes.data?.ministerio ?? evento.ministerio ?? null
  const idsDoMinisterio = new Set(
    ministerioDoEncontro
      ? (sugestoes.data?.doMinisterio ??
          todasAsPessoas
            .filter((p) =>
              participacoesAtivas(p.ministerios).some((m) => m.id === ministerioDoEncontro.id),
            )
            .map((p) => p.vinculoId))
      : [],
  )
  const sugeridasDaApi = sugestoes.data?.sugeridas ?? []
  const idsDasSugeridas = new Set(sugeridasDaApi.map((s) => s.vinculoId))
  const apoioDaSugestao = new Map(
    sugeridasDaApi.map((s) => [
      s.vinculoId,
      descreverSugestao(nomeDaFuncao, s.vezes, s.disponivelNoDia, t),
    ]),
  )
  const candidata = (p: { vinculoId: string; nome: string }) => ({
    vinculoId: p.vinculoId,
    nome: p.nome,
    apoio: apoioDaSugestao.get(p.vinculoId) ?? '',
  })
  // Cada pessoa mora em UM grupo. Do ministério: as sugeridas dele primeiro (com a frase da
  // sugestão), depois as demais dele; depois as sugeridas de fora; por fim, todo o resto.
  const doMinisterioTodas = [
    ...sugeridasDaApi.filter((s) => idsDoMinisterio.has(s.vinculoId)),
    ...todasAsPessoas.filter(
      (p) => idsDoMinisterio.has(p.vinculoId) && !idsDasSugeridas.has(p.vinculoId),
    ),
  ].map(candidata)
  const sugeridasTodas = sugeridasDaApi
    .filter((s) => !idsDoMinisterio.has(s.vinculoId))
    .map(candidata)
  const outrasTodas = todasAsPessoas
    .filter((p) => !idsDasSugeridas.has(p.vinculoId) && !idsDoMinisterio.has(p.vinculoId))
    .map(candidata)

  // Sem busca: só as sugeridas e as do ministério, até LIMITE_SEM_BUSCA cada; o resto se acha
  // digitando. Com busca: qualquer pessoa da comunidade, até LIMITE_DA_BUSCA no total.
  const achadas = (grupo: readonly ReturnType<typeof candidata>[]) =>
    grupo.filter((p) => semAcento(p.nome).includes(termo))
  const grupos = buscando
    ? [achadas(doMinisterioTodas), achadas(sugeridasTodas), achadas(outrasTodas)]
    : [doMinisterioTodas, sugeridasTodas, []]
  const totalAchadas = grupos.reduce((soma, g) => soma + g.length, 0)
  const [doMinisterio = [], sugeridas = [], outras = []] = buscando
    ? cortarNaOrdem(grupos, LIMITE_DA_BUSCA)
    : grupos.map((g) => g.slice(0, LIMITE_SEM_BUSCA))
  const naLista = new Set([...doMinisterio, ...sugeridas, ...outras].map((p) => p.vinculoId))
  // Quem já foi marcado e não está à vista (achado numa busca que já foi apagada, por exemplo)
  // fica no topo, para dar para desmarcar. Quem está à vista não pula de lugar ao ser marcado.
  const nomes = new Map([...sugeridasDaApi, ...todasAsPessoas].map((p) => [p.vinculoId, p.nome]))
  const escolhidas = marcadas
    .filter((id) => !naLista.has(id) && nomes.has(id))
    .map((id) => candidata({ vinculoId: id, nome: nomes.get(id)! }))
  const foraDaTela = todasAsPessoas.filter(
    (p) => !naLista.has(p.vinculoId) && !marcadas.includes(p.vinculoId),
  ).length
  useAnunciarDepoisDaPausa(
    buscando && !pessoas.isPending
      ? totalAchadas === 0
        ? t('Ninguém com esse nome.')
        : t('{{n}} pessoa encontrada', { n: totalAchadas, plural: '{{n}} pessoas encontradas' })
      : null,
  )

  function alternar(vinculoId: string) {
    setMarcadas((atual) =>
      atual.includes(vinculoId)
        ? atual.filter((id) => id !== vinculoId)
        : atual.length >= MAXIMO_POR_LOTE
          ? atual
          : [...atual, vinculoId],
    )
  }

  function convocar() {
    if (!papel) return
    const alvo = marcadas.flatMap((id) => {
      const p = (pessoas.pessoas ?? []).find((x) => x.vinculoId === id)
      return p ? [{ vinculoId: id, nome: p.nome, funcao: nomeDaFuncao, etapaId }] : []
    })
    if (alvo.length === 0 || !pronta) return
    const n = alvo.length
    const corpo = { funcao: nomeDaFuncao, etapaId, vinculoIds: alvo.map((a) => a.vinculoId) }
    const emPalavras = papelEmPalavras(papel, nomeDaFuncao, t)
    const avisa = avisaAoConvocar(evento)
    const incluiVoce = meuVinculo !== undefined && corpo.vinculoIds.includes(meuVinculo)
    const outros = alvo.filter((a) => a.vinculoId !== meuVinculo)
    let chaves = esperarConvocados(evento.id, alvo)

    // Sai ao fim da contagem, ao sair da tela ou do app, e de novo se a rede falhar (D74).
    async function enviar() {
      if (chaves.length === 0) chaves = esperarConvocados(evento.id, alvo)
      await chamadasV3.convocarEmLote(comunidadeId, evento.id, corpo)
      await invalidar(evento.id)
      tirarConvocadosEmEspera(chaves)
      chaves = []
      mostrarToast({
        texto: textoDepoisDeConvocarEmLote(
          {
            outros: outros.length,
            nomeDoOutro: outros.length === 1 ? primeiroNome(outros[0]!.nome) : null,
            incluiVoce,
            emPalavras,
            avisa,
          },
          t,
        ),
      })
    }

    mostrarDesfazer({
      texto:
        incluiVoce && n === 1
          ? t('Confirmando você em {{papel}}.', { papel: emPalavras })
          : t('Convocando {{n}} pessoa para {{papel}}.', {
              n,
              papel: emPalavras,
              plural: 'Convocando {{n}} pessoas para {{papel}}.',
            }),
      textoDaFalha: t(
        'Não deu para convocar para {{papel}}. Ninguém foi avisado. Toque em Tentar de novo.',
        { papel: emPalavras },
      ),
      aoDesfazer: () => {
        tirarConvocadosEmEspera(chaves)
        chaves = []
      },
      aoFalhar: () => {
        tirarConvocadosEmEspera(chaves)
        chaves = []
      },
      aoConfirmar: enviar,
    })
    setMarcadas([])
    setBusca('')
    aoFechar()
  }

  const n = marcadas.length
  const titulo =
    papel && pronta
      ? t('Convocar para {{papel}}', { papel: papelEmPalavras(papel, nomeDaFuncao, t) })
      : t('Convocar pessoas')
  const destino = destinoDaConvocacao(papel, etapaId, evento.etapas, t)

  function linhaDaPessoa(vinculoId: string, nome: string, apoio: string) {
    const igual = existentes.find((a) => a.vinculoId === vinculoId && naMesmaFuncao(a))
    const outros = existentes.filter((a) => a.vinculoId === vinculoId && a !== igual)
    const travada = igual
      ? igual.estado === 'recusada'
        ? t('Já está como {{papel}}. Avisou que não pode ir', {
            papel: rotuloDoPapel(igual, evento.etapas, idioma),
          })
        : t('Já está como {{papel}}', { papel: rotuloDoPapel(igual, evento.etapas, idioma) })
      : jaPelaApi.has(vinculoId)
        ? t('Já está nesta função')
        : naoPodem.has(vinculoId)
          ? t('Avisou que não pode neste dia')
          : null
    // Quem já está em outro bloco ou função continua marcável, com o aviso de onde já está.
    const jaEsta =
      !travada && outros.length > 0
        ? t('Já está em: {{onde}}', {
            onde: [...new Set(outros.map((a) => ondeJaEsta(a, evento.etapas, t)))].join('; '),
          })
        : ''
    const descricao = travada ?? ([apoio, jaEsta].filter(Boolean).join(' · ') || null)
    const marcada = marcadas.includes(vinculoId)
    return (
      <LinhaDeLista
        key={vinculoId}
        avatar={{ nome }}
        titulo={nome}
        {...(descricao ? { descricao } : {})}
        semSeta
        marcada={marcada}
        desabilitada={travada !== null}
        rotuloAcessivel={`${nome}${descricao ? `. ${descricao}` : ''}`}
        extra={
          marcada ? <Icone nome="check" cor={cores.texto} tamanho={18} peso="forte" /> : undefined
        }
        aoPressionar={() => alternar(vinculoId)}
      />
    )
  }

  const botao = !papel
    ? t('Escolha o que a pessoa vai fazer')
    : !pronta
      ? t('Diga a função')
      : n === 0
        ? t('Marque quem convocar')
        : t('Convocar {{n}} pessoa para {{destino}}', {
            n,
            destino,
            plural: 'Convocar {{n}} pessoas para {{destino}}',
          })
  const marcouVoce = meuVinculo !== undefined && marcadas.includes(meuVinculo)
  const legendaDosOutros =
    evento.status === 'rascunho'
      ? t(AVISO_DE_RASCUNHO)
      : avisaAoConvocar(evento)
        ? t('A pessoa será avisada depois da contagem. {{desfazer}}', {
            n,
            desfazer: frasePraDesfazer(segundos, t),
            plural: 'Elas serão avisadas depois da contagem. {{desfazer}}',
          })
        : t('Este encontro já passou ou não está no ar: a convocação fica salva, sem aviso.')
  // D86: quem organiza e se marca não precisa responder à própria convocação.
  const legenda = !marcouVoce
    ? legendaDosOutros
    : n === 1
      ? t('Você entra já confirmado, sem aviso para responder. {{desfazer}}', {
          desfazer: frasePraDesfazer(segundos, t),
        })
      : t('Você entra já confirmado. {{legenda}}', { legenda: legendaDosOutros })

  return (
    <FolhaNaTela aberta={aberta} titulo={titulo} aoFechar={aoFechar}>
      <Texto variante="tituloItem" nivel={3} accessibilityRole="header">
        {t('O que a pessoa vai fazer')}
      </Texto>
      {mostraEquipe ? (
        <View style={{ gap: ESPACO.e8 }}>
          <Texto variante="meta" cor="textoSuave">
            {t('Na equipe')}
          </Texto>
          <PilulasDeFiltro
            rotulo={t('Função na equipe')}
            sangrar={false}
            quebrar
            pilulas={PAPEIS_DA_EQUIPE.map((p) => ({ valor: p.valor, rotulo: t(p.rotulo) }))}
            selecionadas={papel?.tipo === 'equipe' ? [papel.funcao] : []}
            aoMudar={(v) => v[0] && escolherPapel({ tipo: 'equipe', funcao: v[0] })}
          />
        </View>
      ) : null}
      {mostraBanda ? (
        // Nove funções em pílulas quebravam em três linhas: um campo só, com a escolha à vista.
        <CampoDeEscolha<FuncaoDaBanda>
          rotulo={t('Na banda')}
          opcoes={FUNCOES_DA_BANDA.map((f) => ({ valor: f, rotulo: t(f) }))}
          valor={papel?.tipo === 'banda' ? papel.funcao : null}
          aoMudar={(funcao) => escolherPapel({ tipo: 'banda', funcao })}
        />
      ) : null}
      {pedeNome ? (
        <Campo
          rotulo={t('Nome da função')}
          value={outra}
          onChangeText={setOutra}
          exemplo={
            papel?.tipo === 'banda'
              ? t('Regência, percussão, backing')
              : t('Som, recepção, fotografia')
          }
          maxLength={60}
        />
      ) : null}

      {jaTem ? (
        <Texto variante="meta" cor="textoSuave" testID="ja-tem-na-funcao">
          {jaTem}
        </Texto>
      ) : null}

      {!pronta ? (
        <Texto variante="corpo" cor="textoSuave">
          {papel
            ? t('Diga a função para ver quem convocar.')
            : t('Escolha o que a pessoa vai fazer para ver quem convocar.')}
        </Texto>
      ) : (
        <>
          <CampoDeBusca
            rotulo={t('Buscar pelo nome')}
            valor={busca}
            aoMudar={setBusca}
            autoCapitalize="words"
          />
          {sugestoes.error ? (
            <AvisoDeFalha
              erro={sugestoes.error}
              titulo={t('Não deu para ver as sugestões')}
              aoTentarDeNovo={() => void sugestoes.refetch()}
            />
          ) : null}
          {pessoas.error ? (
            <AvisoDeFalha
              erro={pessoas.error}
              titulo={t('As pessoas não carregaram')}
              aoTentarDeNovo={() => void pessoas.refetch()}
            />
          ) : null}
          {escolhidas.length > 0 ? (
            <GrupoDePessoas titulo={t('Escolhidas')}>
              {escolhidas.map((p) => linhaDaPessoa(p.vinculoId, p.nome, p.apoio))}
            </GrupoDePessoas>
          ) : null}
          {pessoas.isPending && !pessoas.error ? (
            <Esqueleto rotulo={t('Carregando as pessoas')}>
              <LinhaDeEsqueleto altura={56} />
              <LinhaDeEsqueleto altura={56} />
            </Esqueleto>
          ) : null}
          {ministerioDoEncontro && doMinisterio.length > 0 ? (
            <GrupoDePessoas
              titulo={
                doMinisterio.length < doMinisterioTodas.length && !buscando
                  ? t('Do ministério {{nome}} ({{n}} de {{total}})', {
                      nome: ministerioDoEncontro.nome,
                      n: doMinisterio.length,
                      total: doMinisterioTodas.length,
                    })
                  : t('Do ministério {{nome}} ({{n}})', {
                      nome: ministerioDoEncontro.nome,
                      n: doMinisterio.length,
                    })
              }
            >
              {doMinisterio.map((p) => linhaDaPessoa(p.vinculoId, p.nome, p.apoio))}
            </GrupoDePessoas>
          ) : null}
          {sugeridas.length > 0 ? (
            <GrupoDePessoas
              titulo={
                sugeridas.length < sugeridasTodas.length && !buscando
                  ? t('Sugeridas ({{n}} de {{total}})', {
                      n: sugeridas.length,
                      total: sugeridasTodas.length,
                    })
                  : t('Sugeridas')
              }
            >
              {sugeridas.map((p) => linhaDaPessoa(p.vinculoId, p.nome, p.apoio))}
            </GrupoDePessoas>
          ) : null}
          {outras.length > 0 ? (
            <GrupoDePessoas
              titulo={
                sugeridas.length > 0 || doMinisterio.length > 0
                  ? t('Outras pessoas ({{n}})', { n: outras.length })
                  : t('Com esse nome ({{n}})', { n: outras.length })
              }
            >
              {outras.map((p) => linhaDaPessoa(p.vinculoId, p.nome, p.apoio))}
            </GrupoDePessoas>
          ) : null}
          {pessoas.isPending ? null : buscando ? (
            totalAchadas === 0 ? (
              <Texto variante="corpo" cor="textoSuave">
                {t('Ninguém com esse nome.')}
              </Texto>
            ) : totalAchadas > naLista.size ? (
              <Texto variante="corpo" cor="textoSuave">
                {t('Mostrando {{n}} de {{total}} pessoas. Digite mais letras para ver as outras.', {
                  n: naLista.size,
                  total: totalAchadas,
                })}
              </Texto>
            ) : null
          ) : foraDaTela > 0 ? (
            // No lugar da lista de todas: o caminho para achar quem não está à vista.
            <Texto variante="corpo" cor="textoSuave" testID="dica-da-busca">
              {naLista.size > 0 || escolhidas.length > 0
                ? t(
                    'Para chamar outra pessoa, digite o nome acima. Há mais {{n}} pessoa na comunidade.',
                    {
                      n: foraDaTela,
                      plural:
                        'Para chamar outra pessoa, digite o nome acima. Há mais {{n}} pessoas na comunidade.',
                    },
                  )
                : t('Para chamar alguém, digite o nome acima. Há {{n}} pessoa na comunidade.', {
                    n: foraDaTela,
                    plural:
                      'Para chamar alguém, digite o nome acima. Há {{n}} pessoas na comunidade.',
                  })}
            </Texto>
          ) : naLista.size === 0 && escolhidas.length === 0 ? (
            <Texto variante="corpo" cor="textoSuave">
              {t('Não há mais ninguém para escolher.')}
            </Texto>
          ) : null}
        </>
      )}

      <Botao
        titulo={botao}
        tamanho="grande"
        larguraTotal
        desabilitado={!pronta || n === 0}
        aoPressionar={convocar}
      />
      <Texto variante="legenda" cor="textoSuave">
        {legenda}
      </Texto>
      {n >= MAXIMO_POR_LOTE ? (
        <Texto variante="legenda" cor="textoSuave">
          {t('No máximo {{n}} pessoas de uma vez.', { n: MAXIMO_POR_LOTE })}
        </Texto>
      ) : null}
      {/* ADR 0012: só o encontro publicado que ainda vai acontecer recebe resposta pelo link. */}
      {pronta && avisaAoConvocar(evento) ? (
        <ConvidarSemApp
          comunidadeId={comunidadeId}
          evento={evento}
          funcao={nomeDaFuncao}
          quemConvida={conta?.nome ?? null}
          criado={conviteSemApp.data ?? null}
          criando={conviteSemApp.isPending}
          erro={conviteSemApp.error}
          aoCriar={() => conviteSemApp.mutate(nomeDaFuncao)}
          aoCancelado={() => conviteSemApp.reset()}
        />
      ) : null}
    </FolhaNaTela>
  )
}

/** Um grupo da folha "Convocar": o título (cabeçalho para o leitor de tela) e as linhas no cartão. */
function GrupoDePessoas({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={{ gap: ESPACO.e8 }}>
      <Texto variante="tituloItem" nivel={3} accessibilityRole="header">
        {titulo}
      </Texto>
      <Cartao lista>
        <Lista>{children}</Lista>
      </Cartao>
    </View>
  )
}

// ------------------------------------------------------------------ quem ainda não tem o app

/** O que o cartão do link diz sobre quem pode usar. */
export const QUEM_PODE_USAR_O_LINK_DE_CONVOCACAO = paraTraduzir(
  'Vale para uma pessoa. Ela toca no link, diz se vai e, se aceitar, cria a conta e fica confirmada.',
)

/**
 * "Convidar quem ainda não tem o app" (ADR 0012): para a função escolhida na folha, um link de
 * uma pessoa. Quem recebe instala, cria a conta e já fica confirmado no encontro. Depois de
 * criado, o cartão de sempre (Copiar, Compartilhar e o QR) com a mensagem pronta, e "Cancelar
 * este link" logo abaixo: quem mandou para a pessoa errada desfaz ali mesmo, sem esperar o
 * encontro passar (revisão de 01/12/2026).
 */
function ConvidarSemApp({
  comunidadeId,
  evento,
  funcao,
  quemConvida,
  criado,
  criando,
  erro,
  aoCriar,
  aoCancelado,
}: {
  comunidadeId: string
  evento: Pick<DetalheDoEvento, 'id' | 'titulo' | 'inicio' | 'fuso'>
  funcao: string
  quemConvida: string | null
  criado: ConviteDeConvocacaoCriado | null
  criando: boolean
  erro: unknown
  aoCriar: () => void
  aoCancelado: () => void
}) {
  const { t, idioma } = useIdioma()
  const cancelar = useMutation({
    mutationFn: (conviteId: string) =>
      api
        .delete(ROTAS_DA_CONVOCACAO_SEM_APP.um(comunidadeId, evento.id, conviteId))
        // Já cancelado (por outra pessoa da organização, ou em outro aparelho): o resultado é o mesmo.
        .catch((e: unknown) => {
          if (!(ehErroDaApi(e) && e.status === 404)) throw e
        }),
    onSuccess: () => {
      mostrarToast({ texto: t('Link cancelado. Ninguém mais responde por ele.') })
      aoCancelado()
    },
  })
  const convocacao = { titulo: evento.titulo, inicio: evento.inicio, fuso: evento.fuso, funcao }
  if (criado) {
    return (
      <View style={{ gap: ESPACO.e8 }}>
        <LinkCompartilhavel
          titulo={evento.titulo}
          papel={t('Convocação {{como}}', { como: comoNaFuncao(funcao, t) })}
          destino={evento.titulo}
          link={criado.link}
          expiraEm={criado.expiraEm}
          mensagem={mensagemDaConvocacaoSemApp(convocacao, quemConvida, t, idioma)}
          quemPodeUsar={t(QUEM_PODE_USAR_O_LINK_DE_CONVOCACAO)}
          mostrarQr
        />
        {cancelar.error ? (
          <Aviso tipo="erro" titulo={t('Não deu para cancelar o link')} anunciar>
            {mensagemDoErro(cancelar.error)}
          </Aviso>
        ) : null}
        <Botao
          titulo={t('Cancelar este link')}
          variante="secundario"
          larguraTotal
          carregando={cancelar.isPending}
          dica={t('Quem tocar no link depois disso não consegue responder.')}
          aoPressionar={() => cancelar.mutate(criado.id)}
        />
      </View>
    )
  }
  return (
    <View style={{ gap: ESPACO.e8 }}>
      {erro ? (
        <Aviso tipo="erro" titulo={t('Não deu para criar o convite')} anunciar>
          {mensagemDoErro(erro)}
        </Aviso>
      ) : null}
      <Botao
        titulo={t('Convidar quem ainda não tem o app')}
        variante="secundario"
        icone="convidar"
        larguraTotal
        carregando={criando}
        dica={t('Cria um link para uma pessoa baixar o app e responder a esta convocação.')}
        aoPressionar={aoCriar}
      />
    </View>
  )
}

// ------------------------------------------------------------------ tirar da convocação

/**
 * "Tirar" da convocação, sem diálogo (D74): a pessoa some da lista na hora, a faixa diz quem saiu e
 * tem Desfazer, e o servidor só é chamado ao fim da contagem (ou antes, se a pessoa sair da tela ou
 * do app). Falhou: ela volta à lista e a faixa oferece "Tentar de novo".
 */
export function useTirarDaConvocacao(evento: DetalheDoEvento, comunidadeId: string) {
  const { t } = useIdioma()
  const invalidar = useInvalidarEventos(comunidadeId)

  /** Tira os papéis dados (só os que o servidor já conhece). */
  function tirar(pessoa: Pick<PessoaNaLista, 'nome'>, papeis: readonly PapelDaPessoa[]) {
    const ids = papeis.filter((p) => !p.emEspera).map((p) => p.id)
    if (ids.length === 0) return
    esperarRemocao(ids)
    const nome = primeiroNome(pessoa.nome)
    mostrarDesfazer({
      texto:
        papeis.length === 1
          ? t('{{nome}} saiu da convocação: {{papel}}.', { nome, papel: papeis[0]!.rotulo })
          : t('{{nome}} saiu da convocação.', { nome }),
      textoDaFalha: t(
        'Não deu para tirar {{nome}}. A pessoa continua na lista. Toque em Tentar de novo.',
        { nome },
      ),
      aoDesfazer: () => devolverRemovidas(ids),
      aoFalhar: () => devolverRemovidas(ids),
      aoConfirmar: async () => {
        esperarRemocao(ids)
        await Promise.all(
          ids.map((id) =>
            api
              .delete(`${naComunidade(comunidadeId)}/eventos/${evento.id}/atribuicoes/${id}`)
              // Já tinha saído (por outra pessoa ou por outro aparelho): o resultado é o mesmo.
              .catch((erro: unknown) => {
                if (!(ehErroDaApi(erro) && erro.status === 404)) throw erro
              }),
          ),
        )
        await invalidar(evento.id)
        devolverRemovidas(ids)
      },
    })
  }

  return tirar
}
