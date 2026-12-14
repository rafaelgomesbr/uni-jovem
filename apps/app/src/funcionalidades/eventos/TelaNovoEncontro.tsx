import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  duracaoTotal,
  MODELO_ACAO_SOCIAL,
  MODELO_CULTO,
  MODELO_ENSAIO,
  type ModeloEmbutido,
} from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { paraTraduzir } from '@/i18n/traduzir'
import { api } from '@/servicos/api'
import { Aviso } from '@/ui/Aviso'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { CampoDeData, CampoDeHora } from '@/ui/CampoDeMomento'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { Icone } from '@/ui/Icone'
import { Interruptor } from '@/ui/Interruptor'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { ListaDeOpcoes, type Opcao } from '@/ui/ListaDeOpcoes'
import { useTravaDeEnvio } from '@/ui/navegacao'
import { PilulasDeFiltro, type Pilula } from '@/ui/PilulasDeFiltro'
import { Secao } from '@/ui/Secao'
import { Sol } from '@/ui/Sol'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { confirmar } from '@/utilidades/confirmar'
import {
  dataDoInstante,
  diaDaSemana,
  diasCurtos,
  formatarDataPorExtenso,
  formatarDuracao,
  formatarHora,
  hojeNoFuso,
  instanteDeDataEHora,
  nomesDosMeses,
  somarDias,
  type DataLocal,
} from '@/utilidades/datas'
import { parametro } from '@/utilidades/parametros'

import { primeiraMaiuscula } from '../agenda/semanas'
import { useFusoDaComunidade } from '../comunidade/consultas'
import { usePodeEmAlgumMinisterio } from '../comunidade/permissoes'
import { CampoDoMinisterio, useEscolhaDoMinisterio } from '../ministerios/CampoDoMinisterio'
import { SemComunidade } from '../navegacao/SemComunidade'
import { textoDePublicado } from './BarraDoEvento'
import { FolhaDeConvocar } from './Convocacao'
import { useConvocadosEmEspera } from './convocadosOtimistas'
import {
  naComunidade,
  perguntaDeDataOcupada,
  useAnterioresParaCopiar,
  useCopiarEncontro,
  useEncontrosNoDia,
  useEvento,
  useInvalidarEventos,
  useModelos,
} from './consultas'
import { descricaoDosPapeis, montarListaUnica } from './listaDeQuemVai'
import {
  esquecerProvisorio,
  limparProvisoriosAbandonados,
  registrarProvisorio,
} from './rascunhosProvisorios'
import { TelaNovoEvento } from './TelaNovoEvento'

/** O que vai ser: a cópia do último, um modelo (do app ou da comunidade) ou em branco. */
type Tipo = `copia:${string}` | `modelo:${string}` | 'branco'

type Passo = 1 | 2 | 3

const OUTRO = 'outro'
/** As horas oferecidas quando a comunidade ainda não tem encontros para sugerir a dela. */
const HORAS_PADRAO = ['19:30', '16:00'] as const
/** Quantos dias e quantas horas aparecem como pílula, antes de "Outro dia" e "Outra hora". */
const DIAS_NA_ESCOLHA = 4
const HORAS_NA_ESCOLHA = 3
/** Sem modelo, o encontro nasce com uma hora (a pessoa muda nos dados do encontro). */
const DURACAO_EM_BRANCO = 60
/** O sol da tela "Marcado": o do palco, menor, para o cartão caber sem rolar. */
const LADO_DO_SOL_DO_FIM = 112

/** Os modelos do app que o Novo oferece pelo nome, na ordem do protótipo da versão C (D130). */
const MODELOS_DO_NOVO: readonly { modelo: ModeloEmbutido; descricao: string }[] = [
  { modelo: MODELO_CULTO, descricao: '' },
  { modelo: MODELO_ENSAIO, descricao: paraTraduzir('Sem roteiro, só a banda') },
  {
    modelo: MODELO_ACAO_SOCIAL,
    descricao: paraTraduzir('Ponto de encontro, o que levar e quem ajuda'),
  },
]

/**
 * Rota `/evento/novo`. Sem nada escolhido de antemão, o Novo encontro em três perguntas da versão
 * C (D126, D130): "O que vai ser?", "Quando?" e "Quem serve?". Chegando com um modelo, um dia da
 * Agenda ou `completo=1` ("Mais opções"), abre o formulário inteiro de sempre (vários dias, quem
 * vê, inscrição, local novo).
 */
export function TelaNovoEncontro() {
  const params = useLocalSearchParams<{
    modelo?: string
    data?: string
    ministerio?: string
    completo?: string
  }>()
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  if (parametro(params.modelo) || parametro(params.data) || parametro(params.completo)) {
    return <TelaNovoEvento />
  }
  if (!comunidadeAtiva) {
    return (
      <Tela pilha>
        <SemComunidade oQue="os encontros" />
      </Tela>
    )
  }
  if (!podeEmAlgum('evento', 'criar')) {
    return (
      <Tela pilha titulo={t('Novo encontro')}>
        <Aviso
          tipo="info"
          titulo={t('Só a organização e os líderes de ministério criam encontros')}
        >
          {t(
            'Fale com quem organiza a sua comunidade ou com o líder do seu ministério para montar um encontro.',
          )}
        </Aviso>
      </Tela>
    )
  }
  return (
    <AssistenteDoNovo
      key={comunidadeAtiva.id}
      comunidadeId={comunidadeAtiva.id}
      ministerioInicial={parametro(params.ministerio)}
    />
  )
}

/** "Sáb 26", e o mês junto quando a data cai noutro mês ("Sáb 2 jan"). */
function rotuloCurtoDoDia(
  dia: DataLocal,
  hoje: DataLocal,
  idioma: Parameters<typeof diasCurtos>[0],
) {
  const semana = primeiraMaiuscula(diasCurtos(idioma)[diaDaSemana(dia)]!.replace('.', ''))
  const numero = Number(dia.slice(8, 10))
  if (dia.slice(0, 7) === hoje.slice(0, 7)) return `${semana} ${numero}`
  const mes = nomesDosMeses(idioma)[Number(dia.slice(5, 7)) - 1]!.slice(0, 3).toLowerCase()
  return `${semana} ${numero} ${mes}`
}

/**
 * Os dias oferecidos: o sugerido (o próximo no dia da semana de sempre), o dia seguinte, os
 * próximos dos outros encontros da comunidade e a semana seguinte. Sem repetir, em ordem e
 * nunca no passado.
 */
export function diasParaEscolher(
  hoje: DataLocal,
  sugerido: DataLocal | null,
  outros: readonly DataLocal[],
): DataLocal[] {
  const base = sugerido ?? somarDias(hoje, 1)
  const candidatos = [base, somarDias(base, 1), ...outros, somarDias(base, 7)]
  return [...new Set(candidatos.filter((d) => d >= hoje))].sort().slice(0, DIAS_NA_ESCOLHA)
}

/** As horas oferecidas: a do encontro copiado primeiro, depois as de sempre da comunidade. */
export function horasParaEscolher(sugerida: string | null, deSempre: readonly string[]): string[] {
  const todas = [sugerida, ...deSempre, ...HORAS_PADRAO].filter((h): h is string => !!h)
  return [...new Set(todas)].slice(0, HORAS_NA_ESCOLHA).sort()
}

interface Rascunho {
  id: string
  /** Veio de uma cópia: o voltar e o sair apagam do mesmo jeito, mas a frase muda. */
  copia: boolean
}

function AssistenteDoNovo({
  comunidadeId,
  ministerioInicial,
}: {
  comunidadeId: string
  ministerioInicial: string | null
}) {
  const { t, idioma } = useIdioma()
  const { cores } = useTema()
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const fuso = useFusoDaComunidade()
  const invalidar = useInvalidarEventos(comunidadeId)
  const consultas = useQueryClient()
  const trava = useTravaDeEnvio()
  const escolha = useEscolhaDoMinisterio({ comunidadeId, inicial: ministerioInicial })
  // Copiar pede também chamar gente (a cópia traz a equipe); sem isso, só modelo ou em branco.
  const podeCopiar = podeEmAlgum('escala', 'atribuir')
  const anteriores = useAnterioresParaCopiar(comunidadeId, podeCopiar)
  const modelos = useModelos(comunidadeId, podeEmAlgum('modelo', 'ler'))
  const copiar = useCopiarEncontro(comunidadeId)

  const todas = anteriores.data?.opcoes ?? []
  const doMinisterio = ministerioInicial
    ? todas.filter((o) => o.ministerio?.id === ministerioInicial)
    : []
  const paraCopiar = (doMinisterio.length > 0 ? doMinisterio : todas)[0] ?? null
  // O lugar de sempre: o do último encontro (a pessoa troca nos dados do encontro).
  const ultimo = useEvento(comunidadeId, todas[0]?.eventoId ?? null)

  const [passo, setPasso] = useState<Passo>(1)
  const [tipoEscolhido, setTipo] = useState<Tipo | null>(null)
  const [dia, setDia] = useState<string | null>(null)
  const [outroDia, setOutroDia] = useState<string | null>(null)
  const [hora, setHora] = useState<string | null>(null)
  const [outraHora, setOutraHora] = useState<string | null>(null)
  const [repetir, setRepetir] = useState(false)
  const [erroDoQuando, setErroDoQuando] = useState<string | null>(null)
  const [erroDoMinisterio, setErroDoMinisterio] = useState<string | null>(null)
  const [rascunho, setRascunho] = useState<Rascunho | null>(null)
  const [fora, setFora] = useState<ReadonlySet<string>>(new Set())
  const [chamar, setChamar] = useState({ aberta: false, chave: 0 })
  const [marcado, setMarcado] = useState<{
    avisadas: number
    inicio: string
    titulo: string
  } | null>(null)

  const embutidos = modelos.data?.embutidos ?? []
  const daComunidade = modelos.data?.daComunidade ?? []
  const opcoes: Opcao<Tipo>[] = [
    ...(paraCopiar
      ? [
          {
            valor: `copia:${paraCopiar.eventoId}` as const,
            rotulo: t('Igual ao último {{titulo}}', { titulo: paraCopiar.titulo }),
            descricao:
              paraCopiar.convocados > 0
                ? t('O mesmo roteiro e a mesma {{n}} pessoa', {
                    n: paraCopiar.convocados,
                    plural: 'O mesmo roteiro e as mesmas {{n}} pessoas',
                  })
                : t('O mesmo roteiro, sem ninguém chamado'),
          },
        ]
      : []),
    ...MODELOS_DO_NOVO.filter(
      ({ modelo }) => embutidos.some((m) => m.chave === modelo.chave) || !modelos.isSuccess,
    ).map(({ modelo, descricao }) => ({
      valor: `modelo:${modelo.chave}` as const,
      rotulo: t(modelo.nome),
      descricao: descricao
        ? t(descricao)
        : t('{{n}} etapas, {{duracao}}', {
            n: modelo.etapas.length,
            duracao: formatarDuracao(duracaoTotal(modelo.etapas)),
          }),
    })),
    ...daComunidade.map((m) => ({
      valor: `modelo:${m.id}` as const,
      rotulo: m.nome,
      descricao: t('{{n}} etapas, {{duracao}}', {
        n: m.etapas.length,
        duracao: formatarDuracao(duracaoTotal(m.etapas)),
      }),
    })),
    { valor: 'branco', rotulo: t('Em branco'), descricao: t('Você monta as etapas depois') },
  ]
  const tipo: Tipo | null = tipoEscolhido ?? opcoes[0]?.valor ?? null
  const ehCopia = tipo?.startsWith('copia:') ?? false
  const origem = ehCopia ? (tipo as string).slice('copia:'.length) : null
  const modeloEscolhido = tipo?.startsWith('modelo:') ? tipo.slice('modelo:'.length) : null
  const embutido =
    embutidos.find((m) => m.chave === modeloEscolhido) ??
    MODELOS_DO_NOVO.find((m) => m.modelo.chave === modeloEscolhido)?.modelo ??
    null
  const daComunidadeEscolhido = daComunidade.find((m) => m.id === modeloEscolhido) ?? null

  // O "Quando?" parte do dia da semana de sempre: o da cópia, ou o do último encontro.
  const hoje = hojeNoFuso(fuso)
  const daOrigem = todas.find((o) => o.eventoId === origem) ?? null
  const sugerido = daOrigem?.dataSugerida ?? todas[0]?.dataSugerida ?? null
  const dias = diasParaEscolher(
    hoje,
    sugerido,
    todas.map((o) => o.dataSugerida),
  )
  const horas = horasParaEscolher(
    daOrigem?.horaSugerida ?? null,
    todas.map((o) => o.horaSugerida),
  )
  const diaEfetivo = dia === OUTRO ? outroDia : (dia ?? dias[0] ?? null)
  const horaEfetiva = hora === OUTRO ? outraHora : (hora ?? horas[0] ?? null)

  // ---------------------------------------------------------------- o rascunho

  // Quem sai do Novo sem publicar não quis o encontro: o rascunho que o passo 3 criou sai junto.
  const manter = useRef(false)
  const rascunhoAtual = useRef<string | null>(null)
  useEffect(() => {
    rascunhoAtual.current = rascunho?.id ?? null
  })
  useEffect(() => {
    void limparProvisoriosAbandonados(comunidadeId, (id) =>
      api.delete(`${naComunidade(comunidadeId)}/eventos/${id}`),
    )
    return () => {
      const id = rascunhoAtual.current
      if (!id || manter.current) return
      api
        .delete(`${naComunidade(comunidadeId)}/eventos/${id}`)
        .then(() => esquecerProvisorio(id))
        .catch(() => null)
        .then(() => invalidar())
        .catch(() => null)
    }
    // A limpeza só roda ao sair: as referências guardam o estado do momento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const tituloDoEncontro = daOrigem
    ? daOrigem.titulo
    : daComunidadeEscolhido
      ? daComunidadeEscolhido.nome
      : embutido
        ? t(embutido.nome)
        : t('Novo encontro')

  const criar = useMutation({
    mutationFn: async ({ data, hora: h }: { data: DataLocal; hora: string }): Promise<Rascunho> => {
      const base = naComunidade(comunidadeId)
      if (origem) {
        const r = await copiar.mutateAsync({
          origem,
          data,
          hora: h,
          incluirMusicas: false,
          rascunhoAnterior: rascunho?.id ?? null,
        })
        return { id: r.id, copia: true }
      }
      if (rascunho) {
        await api.delete(`${base}/eventos/${rascunho.id}`).catch(() => null)
        void esquecerProvisorio(rascunho.id)
      }
      const modelo = embutido?.chave ?? daComunidadeEscolhido?.id ?? null
      const r = await api.post<{ id: string }>(`${base}/eventos`, {
        titulo: tituloDoEncontro,
        categoria: embutido?.categoria ?? daComunidadeEscolhido?.categoria ?? t('Encontro'),
        descricao: null,
        localId: ultimo.data?.local?.id ?? null,
        visibilidade: 'interna',
        // A ação social é aberta a quem quiser ajudar: as pessoas se inscrevem (D118).
        comInscricao: embutido?.chave === MODELO_ACAO_SOCIAL.chave,
        capacidade: null,
        informacoesUteis: null,
        inicio: instanteDeDataEHora(data, h, fuso),
        ...(modelo ? { modelo } : { duracaoMin: DURACAO_EM_BRANCO }),
        ...(escolha.mostrar ? { ministerioId: escolha.ministerioId } : {}),
      })
      return { id: r.id, copia: false }
    },
    onSuccess: async (r) => {
      setRascunho(r)
      setFora(new Set())
      void registrarProvisorio(comunidadeId, r.id)
      await consultas.invalidateQueries({ queryKey: CHAVES.evento(comunidadeId, r.id) })
      setPasso(3)
    },
    onSettled: trava.soltar,
  })

  // ---------------------------------------------------------------- o passo 3

  const evento = useEvento(comunidadeId, rascunho?.id ?? null)
  const emEspera = useConvocadosEmEspera(rascunho?.id ?? '')
  const detalhe = evento.data ?? null
  const pessoas = detalhe
    ? montarListaUnica(
        [
          ...detalhe.atribuicoes.map((a) => ({ ...a, emEspera: false })),
          ...emEspera.map((c) => ({
            id: c.chave,
            etapaId: c.etapaId,
            vinculoId: c.vinculoId,
            funcao: c.funcao,
            estado: 'pendente' as const,
            nome: c.nome,
            emEspera: true,
          })),
        ],
        detalhe.etapas,
        idioma,
      )
    : []
  const vao = pessoas.filter((p) => !fora.has(p.vinculoId) && p.estado !== 'recusada')
  // Quem organiza e estava na equipe volta já confirmado (D86): não é avisado de si mesmo.
  const avisadas = vao.filter((p) => p.estado !== 'confirmada').length
  const noMesmoDia = useEncontrosNoDia(
    comunidadeId,
    detalhe ? dataDoInstante(detalhe.inicio, detalhe.fuso) : null,
    detalhe?.fuso ?? fuso,
    detalhe?.id ?? null,
  )

  const publicar = useMutation({
    mutationFn: async () => {
      if (!detalhe) return
      const base = `${naComunidade(comunidadeId)}/eventos/${detalhe.id}`
      // Rascunho ninguém recebeu: tirar quem não vai desta vez não avisa ninguém.
      const tirar = detalhe.atribuicoes.filter((a) => fora.has(a.vinculoId))
      await Promise.all(tirar.map((a) => api.delete(`${base}/atribuicoes/${a.id}`)))
      await api.post(`${base}/status`, { status: 'publicado' })
      void esquecerProvisorio(detalhe.id)
      // "Repetir toda semana": as próximas datas, a partir da semana seguinte, já publicadas e sem
      // ninguém chamado (cada semana chama a sua equipe). A primeira é esta, com a equipe dela.
      if (repetir && !ehCopia) {
        const data = dataDoInstante(detalhe.inicio, detalhe.fuso)
        await api.post(`${naComunidade(comunidadeId)}/series`, {
          regra: {
            frequencia: 'semanal',
            intervaloSemanas: 1,
            diasDaSemana: [diaDaSemana(data)],
          },
          horaLocal: formatarHora(detalhe.inicio, detalhe.fuso),
          inicioEm: somarDias(data, 7),
          titulo: detalhe.titulo,
          categoria: detalhe.categoria,
          localId: detalhe.local?.id ?? null,
          visibilidade: detalhe.visibilidade,
          comInscricao: detalhe.comInscricao,
          ...(embutido || daComunidadeEscolhido
            ? { modelo: embutido?.chave ?? daComunidadeEscolhido!.id }
            : { duracaoMin: detalhe.duracaoMin }),
          ...(escolha.mostrar ? { ministerioId: escolha.ministerioId } : {}),
          publicar: true,
        })
      }
      await invalidar(detalhe.id)
    },
    onSuccess: () => {
      if (!detalhe) return
      setMarcado({ avisadas, inicio: detalhe.inicio, titulo: detalhe.titulo })
    },
    onSettled: trava.soltar,
  })

  async function aoPublicar() {
    if (!detalhe) return
    if (noMesmoDia.length > 0) {
      const ok = await confirmar({
        titulo: t('Já existe um encontro neste dia'),
        mensagem: perguntaDeDataOcupada(noMesmoDia, idioma),
        confirmar: t('Criar outro mesmo assim'),
      })
      if (!ok) return
    }
    if (!trava.pegar()) return
    // Publicando, o rascunho é de quem pediu: sair da tela não pode apagá-lo.
    manter.current = true
    publicar.mutate()
  }

  function continuarDoQuando() {
    if (!diaEfetivo || !horaEfetiva) {
      setErroDoQuando(t('Escolha o dia e a hora.'))
      return
    }
    if (Date.parse(instanteDeDataEHora(diaEfetivo, horaEfetiva, fuso)) <= Date.now()) {
      setErroDoQuando(t('Escolha um dia e uma hora que ainda não passaram.'))
      return
    }
    setErroDoQuando(null)
    if (!trava.pegar()) return
    criar.mutate({ data: diaEfetivo, hora: horaEfetiva })
  }

  function continuarDoTipo() {
    if (!ehCopia && escolha.falta) {
      setErroDoMinisterio(t('Escolha o ministério do encontro.'))
      return
    }
    setErroDoMinisterio(null)
    setPasso(2)
  }

  function marcarOutro() {
    manter.current = false
    rascunhoAtual.current = null
    setRascunho(null)
    setMarcado(null)
    setTipo(null)
    setDia(null)
    setHora(null)
    setOutroDia(null)
    setOutraHora(null)
    setRepetir(false)
    setFora(new Set())
    setPasso(1)
  }

  // O voltar do cabeçalho, o gesto e o do navegador levam ao passo anterior, como no protótipo; no
  // primeiro passo (e depois de marcado) saem do Novo.
  usePreventRemove(passo > 1 && !marcado, () => setPasso((p) => (p === 3 ? 2 : 1)))

  // ---------------------------------------------------------------- telas

  if (marcado) {
    const data = dataDoInstante(marcado.inicio, fuso)
    return (
      <Tela pilha semVoltar titulo={t('Marcado')}>
        {/* O sol sobe entre o título e o cartão, como no protótipo: o encontro foi marcado. */}
        <View style={{ alignItems: 'center', paddingVertical: ESPACO.e24 }}>
          <Sol pose="radiante" de="nascendo" lado={LADO_DO_SOL_DO_FIM} />
        </View>
        <Cartao>
          <View style={{ gap: ESPACO.e8 }}>
            <Texto variante="sobrancelha" cor="destaque">
              {t('{{dia}}, às {{hora}}', {
                dia: primeiraMaiuscula(formatarDataPorExtenso(data, false, idioma)),
                hora: formatarHora(marcado.inicio, fuso),
              })}
            </Texto>
            <Texto variante="tituloMomento" accessibilityRole="header">
              {marcado.titulo}
            </Texto>
            <Texto variante="corpo" cor="textoSuave">
              {marcado.avisadas > 0
                ? t('{{n}} pessoa foi avisada. Quem aceitar aparece na escala.', {
                    n: marcado.avisadas,
                    plural: '{{n}} pessoas foram avisadas. Quem aceitar aparece na escala.',
                  })
                : textoDePublicado(0, t)}
            </Texto>
            {repetir && !ehCopia ? (
              <Texto variante="apoio" cor="textoSuave">
                {t('As próximas semanas também estão na Agenda.')}
              </Texto>
            ) : null}
          </View>
          <View style={{ gap: ESPACO.e12, marginTop: ESPACO.e16 }}>
            <Botao
              titulo={t('Ver na Agenda')}
              larguraTotal
              aoPressionar={() => router.replace('/agenda')}
            />
            <Botao
              titulo={t('Marcar outro')}
              variante="secundario"
              larguraTotal
              aoPressionar={marcarOutro}
            />
          </View>
        </Cartao>
      </Tela>
    )
  }

  if (passo === 1) {
    const carregando = (podeCopiar && anteriores.isPending) || modelos.isPending
    return (
      <Tela
        pilha
        passos={{ atual: 1, total: 3 }}
        titulo={t('O que vai ser?')}
        barraDeAcao={
          <BarraDeAcao>
            <Botao
              titulo={t('Continuar')}
              tamanho="grande"
              desabilitado={!tipo || carregando}
              aoPressionar={continuarDoTipo}
            />
          </BarraDeAcao>
        }
      >
        {carregando ? (
          <Esqueleto rotulo={t('Procurando o último encontro')}>
            <CartaoDeEsqueleto />
          </Esqueleto>
        ) : (
          <ListaDeOpcoes
            rotulo={t('O que vai ser?')}
            opcoes={opcoes}
            valor={tipo}
            aoMudar={(v) => setTipo(v)}
            rotuloOculto
          />
        )}
        {/* A cópia nasce no ministério do original (ADR 0010): a pergunta é dos outros tipos. */}
        {ehCopia ? null : <CampoDoMinisterio escolha={escolha} erro={erroDoMinisterio} />}
        <View style={{ alignItems: 'center' }}>
          <Botao
            titulo={t('Mais opções: vários dias, inscrição, quem vê')}
            variante="terciario"
            aoPressionar={() =>
              router.replace({
                pathname: '/evento/novo',
                params: {
                  completo: '1',
                  ...(ministerioInicial ? { ministerio: ministerioInicial } : {}),
                },
              })
            }
          />
        </View>
      </Tela>
    )
  }

  if (passo === 2) {
    const pilulasDosDias: Pilula<string>[] = [
      ...dias.map((d) => ({
        valor: d,
        rotulo: rotuloCurtoDoDia(d, hoje, idioma),
        rotuloAcessivel: primeiraMaiuscula(formatarDataPorExtenso(d, false, idioma)),
      })),
      { valor: OUTRO, rotulo: t('Outro dia') },
    ]
    const pilulasDasHoras: Pilula<string>[] = [
      ...horas.map((h) => ({ valor: h, rotulo: h })),
      { valor: OUTRO, rotulo: t('Outra hora') },
    ]
    const diaMarcado = dia ?? dias[0] ?? OUTRO
    const horaMarcada = hora ?? horas[0] ?? OUTRO
    return (
      <Tela
        pilha
        passos={{ atual: 2, total: 3 }}
        titulo={t('Quando?')}
        barraDeAcao={
          <BarraDeAcao>
            <Botao
              titulo={t('Continuar')}
              tamanho="grande"
              carregando={criar.isPending}
              aoPressionar={continuarDoQuando}
            />
          </BarraDeAcao>
        }
      >
        <Secao titulo={t('Dia')}>
          <PilulasDeFiltro
            rotulo={t('Dia')}
            pilulas={pilulasDosDias}
            selecionadas={[diaMarcado]}
            aoMudar={([v]) => v && setDia(v)}
            quebrar
          />
          {diaMarcado === OUTRO ? (
            <CampoDeData
              rotulo={t('Outro dia')}
              valor={outroDia}
              aoMudar={setOutroDia}
              minimo={hoje}
            />
          ) : null}
        </Secao>
        <Secao titulo={t('Hora')}>
          <PilulasDeFiltro
            rotulo={t('Hora')}
            pilulas={pilulasDasHoras}
            selecionadas={[horaMarcada]}
            aoMudar={([v]) => v && setHora(v)}
            quebrar
          />
          {horaMarcada === OUTRO ? (
            <CampoDeHora rotulo={t('Outra hora')} valor={outraHora} aoMudar={setOutraHora} />
          ) : null}
        </Secao>
        {ehCopia ? null : (
          <Cartao>
            <Interruptor
              rotulo={t('Repetir toda semana')}
              descricao={
                diaEfetivo
                  ? t('Cria as próximas datas de {{dia}} de uma vez', {
                      dia: formatarDataPorExtenso(diaEfetivo, false, idioma).split(',')[0]!,
                    })
                  : t('Cria as próximas datas de uma vez')
              }
              ligado={repetir}
              aoMudar={setRepetir}
            />
          </Cartao>
        )}
        {erroDoQuando ? (
          <Aviso tipo="erro" anunciar>
            {erroDoQuando}
          </Aviso>
        ) : null}
        {criar.error ? (
          <AvisoDeFalha erro={criar.error} titulo={t('Não deu para montar o encontro')} />
        ) : null}
      </Tela>
    )
  }

  // passo 3
  const n = vao.length
  return (
    <Tela
      pilha
      passos={{ atual: 3, total: 3 }}
      titulo={t('Quem serve?')}
      barraDeAcao={
        <BarraDeAcao>
          <Botao
            titulo={
              avisadas > 0
                ? t('Publicar e avisar {{n}} pessoa', {
                    n: avisadas,
                    plural: 'Publicar e avisar {{n}} pessoas',
                  })
                : t('Publicar')
            }
            tamanho="grande"
            carregando={publicar.isPending}
            desabilitado={!detalhe}
            aoPressionar={() => void aoPublicar()}
          />
        </BarraDeAcao>
      }
    >
      <Texto variante="corpo" cor="textoSuave">
        {pessoas.length === 0
          ? t(
              'Ninguém chamado ainda. Chame quem vai servir: a pessoa é avisada quando você publicar.',
            )
          : rascunho?.copia
            ? t('As mesmas pessoas do último {{titulo}}. Toque em quem não vai desta vez.', {
                titulo: detalhe?.titulo ?? tituloDoEncontro,
              })
            : t('Toque em quem não vai desta vez.')}
      </Texto>
      {evento.isPending ? (
        <Esqueleto rotulo={t('Carregando a escala')}>
          <CartaoDeEsqueleto />
        </Esqueleto>
      ) : evento.error ? (
        <AvisoDeFalha erro={evento.error} titulo={t('Não deu para carregar a escala.')} />
      ) : pessoas.length > 0 ? (
        <Cartao lista>
          <Lista>
            {pessoas.map((p) => {
              const vai = !fora.has(p.vinculoId)
              return (
                <LinhaDeLista
                  key={p.vinculoId}
                  avatar={{ nome: p.nome }}
                  titulo={p.nome}
                  descricao={descricaoDosPapeis(p, idioma)}
                  linhasDaDescricao={0}
                  {...(p.emEspera
                    ? { extra: <Chip texto={t('A enviar')} tom="neutro" icone="relogio" /> }
                    : {
                        marcada: vai,
                        semSeta: true,
                        extra: vai ? (
                          <Icone nome="check" cor={cores.primaria} tamanho={24} />
                        ) : (
                          <Chip texto={t('Não vai desta vez')} tom="neutro" icone="fechar" />
                        ),
                        aoPressionar: () =>
                          setFora((f) => {
                            const novo = new Set(f)
                            if (novo.has(p.vinculoId)) novo.delete(p.vinculoId)
                            else novo.add(p.vinculoId)
                            return novo
                          }),
                      })}
                />
              )
            })}
          </Lista>
        </Cartao>
      ) : null}
      {n > 0 && n !== pessoas.length ? (
        <Texto variante="apoio" cor="textoSuave">
          {t('{{n}} de {{total}} vão desta vez.', { n, total: pessoas.length })}
        </Texto>
      ) : null}
      {detalhe ? (
        <>
          <View style={{ alignItems: 'center' }}>
            <Botao
              titulo={t('Chamar mais alguém')}
              variante="terciario"
              aoPressionar={() => setChamar((c) => ({ aberta: true, chave: c.chave + 1 }))}
            />
          </View>
          <FolhaDeConvocar
            key={chamar.chave}
            evento={detalhe}
            etapa={null}
            comunidadeId={comunidadeId}
            aberta={chamar.aberta}
            aoFechar={() => setChamar((c) => ({ ...c, aberta: false }))}
          />
        </>
      ) : null}
      {publicar.error ? (
        <AvisoDeFalha
          erro={publicar.error}
          titulo={t('Não deu para publicar')}
          mensagem={t('O rascunho continua salvo. Tente de novo.')}
        />
      ) : null}
    </Tela>
  )
}
