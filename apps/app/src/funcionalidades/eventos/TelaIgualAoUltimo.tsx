import { useMutation } from '@tanstack/react-query'
import { duracaoTotal } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import { mensagemDoErro } from '@/servicos/erros'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import type { RespostaDeCopiarEncontro } from '@/servicos/contratoV3'
import { Acordeao } from '@/ui/Acordeao'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { CaixaDeMarcar } from '@/ui/CaixaDeMarcar'
import { CampoDeEscolha } from '@/ui/CampoDeEscolha'
import { CampoDeData, CampoDeHora } from '@/ui/CampoDeMomento'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { CartaoDoMomento } from '@/ui/CartaoDoMomento'
import { Chip } from '@/ui/Chip'
import { BlocoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { LinhaDeLista, Lista, RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { Sol } from '@/ui/Sol'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { TextoAnunciado } from '@/ui/TextoAnunciado'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'
import {
  dataDoInstante,
  formatarDuracao,
  formatarHora,
  hojeNoFuso,
  somarDias,
} from '@/utilidades/datas'
import { parametro } from '@/utilidades/parametros'

import { dataCurtaDoDia, dataCurtaDoEncontro } from '../agenda/semanas'
import { CabecalhoDeAcordeao } from '../comunidade/CabecalhoDeAcordeao'
import { useFusoDaComunidade } from '../comunidade/consultas'
import { NoEncontro, usePodeEmAlgumMinisterio } from '../comunidade/permissoes'
import { CampoDoMinisterio, useEscolhaDoMinisterio } from '../ministerios/CampoDoMinisterio'
import { SemComunidade } from '../navegacao/SemComunidade'
import { textoDePublicado } from './BarraDoEvento'
import {
  equipeDoRascunho,
  escolhaDeData,
  fraseDoRascunho,
  tituloDaConferencia,
} from './conferencia'
import {
  avisoDeDataOcupada,
  naComunidade,
  perguntaDeDataOcupada,
  useAnterioresParaCopiar,
  useCopiarEncontro,
  useEncontrosNoDia,
  useEvento,
  useInvalidarEventos,
} from './consultas'
import { FolhaDeConvocar, pessoasDistintas, quantasPessoas } from './Convocacao'
import { funcaoNoIdioma } from './funcaoNoIdioma'
import { noMinisterio } from './noMinisterio'
import { RoteiroDoEncontro } from './SecaoEtapas'
import {
  esquecerProvisorio,
  limparProvisoriosAbandonados,
  registrarProvisorio,
} from './rascunhosProvisorios'

const TITULO = paraTraduzir('Igual ao último encontro')

interface Escolhas {
  data?: string
  hora?: string
  incluirMusicas: boolean
}

/**
 * Rota `/evento/igual-ao-ultimo?origem=`: a conferência de uma CÓPIA que a pessoa pediu (D66, D69,
 * D78): "Igual ao último encontro" na folha, "Copiar este encontro", Duplicar e o atalho "Copiar o
 * último encontro" da tela de novo encontro. "Marcar o próximo encontro" não passa por aqui: ele
 * abre o encontro do zero (`/evento/novo`). Uma tela só, sem ir para outra: o app copia o último
 * encontro (um rascunho, sem avisar ninguém) e mostra, de cima para baixo, o cartão do encontro
 * novo, a pergunta "Quando?" com as datas sugeridas e "Outra data", o Roteiro e a Banda e equipe
 * (esta só quando há alguém ou algum aviso para mostrar) como acordeões (abrem e fecham ali mesmo)
 * e "Levar as músicas também". Salvar rascunho e Publicar flutuam acima da barra de abas. A
 * data padrão é o próximo dia da semana do encontro anterior a partir de hoje; se já existe encontro
 * nesse dia, a tela avisa e publicar pergunta "Criar outro mesmo assim?". O título acompanha o dia
 * ("Sábado" copiado para um domingo vira "Domingo"; um título escrito pela pessoa nunca muda).
 * Publicar é na hora (D81): o botão diz "Publicando..." enquanto viaja e, no fim, "Publicado. 9
 * pessoas foram avisadas.". Sem encontro anterior, a tela oferece um encontro em branco ou a partir
 * de um modelo: o roteiro do dia é a pessoa que monta.
 */
export function TelaIgualAoUltimo() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  // Quem lidera um ministério também copia (só os encontros do ministério dele, ADR 0010).
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const params = useLocalSearchParams<{ origem?: string; ministerio?: string }>()
  const origem = parametro(params.origem)
  // Vindo da página de um ministério, o último encontro copiado é o dele.
  const ministerio = parametro(params.ministerio)
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <SemComunidade oQue="os encontros" />
      </Tela>
    )
  }
  if (!podeEmAlgum('evento', 'criar')) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <Aviso
          tipo="info"
          titulo={t('Só a organização e os líderes de ministério marcam encontros')}
        >
          {t(
            'Fale com quem organiza a sua comunidade ou com o líder do seu ministério para marcar o próximo encontro.',
          )}
        </Aviso>
      </Tela>
    )
  }
  return (
    <Conferencia
      comunidadeId={comunidadeAtiva.id}
      origemPedida={origem}
      ministerioPedido={ministerio}
    />
  )
}

function Conferencia({
  comunidadeId,
  origemPedida,
  ministerioPedido,
}: {
  comunidadeId: string
  origemPedida: string | null
  ministerioPedido: string | null
}) {
  const { t, idioma } = useIdioma()
  const invalidar = useInvalidarEventos(comunidadeId)
  const anteriores = useAnterioresParaCopiar(comunidadeId, origemPedida === null)
  const copiar = useCopiarEncontro(comunidadeId)
  const [origem, setOrigem] = useState<string | null>(origemPedida)
  const [escolhas, setEscolhas] = useState<Escolhas>({ incluirMusicas: false })
  const [rascunho, setRascunho] = useState<RespostaDeCopiarEncontro | null>(null)
  const [sugerida, setSugerida] = useState<string | null>(null)
  const [outraData, setOutraData] = useState(false)
  const fusoDaComunidade = useFusoDaComunidade()
  const [convocar, setConvocar] = useState<{
    aberta: boolean
    funcao: string
    etapaId: string | null
    chave: number
  }>({ aberta: false, funcao: '', etapaId: null, chave: 0 })
  const evento = useEvento(comunidadeId, rascunho?.id ?? null)
  const montada = useRef(true)
  const iniciou = useRef(false)

  // Quem sai da tela sem "Salvar rascunho" nem "Publicar" não quis o encontro: o rascunho que a
  // abertura criou sairia solto na Agenda ("Rascunhos (8)" nas capturas de 22/11/2026). O que
  // foi salvo ou está sendo publicado fica.
  const manter = useRef(false)
  const rascunhoAtual = useRef<string | null>(null)
  const comunidade = useRef(comunidadeId)
  const invalidarAoSair = useRef(invalidar)
  useEffect(() => {
    rascunhoAtual.current = rascunho?.id ?? null
    comunidade.current = comunidadeId
    invalidarAoSair.current = invalidar
  })

  // A tela pode ser deixada com a publicação a caminho: depois disso, nada de navegar por ela.
  useEffect(() => {
    montada.current = true
    return () => {
      montada.current = false
      const id = rascunhoAtual.current
      if (!id || manter.current) return
      api
        .delete(`${naComunidade(comunidade.current)}/eventos/${id}`)
        .then(() => esquecerProvisorio(id))
        .catch(() => null)
        .then(() => invalidarAoSair.current())
        .catch(() => null)
    }
  }, [])

  // O que sobrou de uma vez em que o app ou a aba fecharam no meio: rascunhos soltos na Agenda.
  useEffect(() => {
    void limparProvisoriosAbandonados(comunidadeId, (id) =>
      api.delete(`${naComunidade(comunidadeId)}/eventos/${id}`),
    ).then((n) => (n > 0 ? invalidarAoSair.current() : undefined))
  }, [comunidadeId])

  const todasAsOpcoes = anteriores.data?.opcoes ?? []
  // Pedido de um ministério: só os encontros dele (sem nenhum, todos, para não travar a pessoa).
  const doMinisterio = ministerioPedido
    ? todasAsOpcoes.filter((o) => o.ministerio?.id === ministerioPedido)
    : []
  const opcoes = doMinisterio.length > 0 ? doMinisterio : todasAsOpcoes
  const origemEfetiva = origem ?? opcoes[0]?.eventoId ?? null

  function refazer(parcial: Partial<Escolhas> & { origem?: string }) {
    const { origem: novaOrigem, ...resto } = parcial
    const proximas = { ...escolhas, ...resto }
    const alvo = novaOrigem ?? origemEfetiva
    if (!alvo) return
    setEscolhas(proximas)
    setOrigem(alvo)
    copiar.mutate(
      {
        origem: alvo,
        ...(proximas.data ? { data: proximas.data } : {}),
        ...(proximas.hora ? { hora: proximas.hora } : {}),
        incluirMusicas: proximas.incluirMusicas,
        rascunhoAnterior: rascunho?.id ?? null,
      },
      {
        onSuccess: (r) => {
          setRascunho(r)
          setSugerida((s) => s ?? dataDoInstante(r.inicio, r.fuso))
          // Anota que este rascunho ainda não foi mantido: se o app fechar, a próxima abertura o apaga.
          void registrarProvisorio(comunidadeId, r.id)
        },
      },
    )
  }

  // Começar é sincronizar com o servidor: ao saber de onde copiar, a primeira cópia já nasce.
  const comecar = useEffectEvent(() => refazer({}))
  useEffect(() => {
    if (iniciou.current || !origemEfetiva) return
    iniciou.current = true
    comecar()
  }, [origemEfetiva])

  const dataAtual = rascunho ? dataDoInstante(rascunho.inicio, rascunho.fuso) : null
  const depois = sugerida ? somarDias(sugerida, 7) : null
  const escolhida = escolhaDeData({ aberta: outraData, dataAtual, sugerida, depois })

  // Já existe encontro nesse dia? A pessoa fica sabendo antes de publicar (D74).
  const noMesmoDia = useEncontrosNoDia(
    comunidadeId,
    dataAtual,
    rascunho?.fuso ?? fusoDaComunidade,
    rascunho?.id ?? null,
  )

  const detalhe = evento.data ?? null
  const equipe = rascunho ? equipeDoRascunho(detalhe, rascunho.resumo) : []
  // Quem organiza e estava na equipe volta já confirmado (D86): não precisa responder a si mesmo.
  const voceJaConfirmado = detalhe?.atribuicoes.some((a) => a.estado === 'confirmada') ?? false
  const pessoas = detalhe
    ? pessoasDistintas(detalhe.atribuicoes)
    : (rascunho?.resumo.convocados.pessoas ?? 0)
  const indisponiveis = (rascunho?.resumo.indisponiveis ?? []).filter(
    (i) => !detalhe || detalhe.atribuicoes.some((a) => a.vinculoId === i.vinculoId),
  )

  // Sem ninguém convocado, sem aviso de indisponibilidade e sem equipe, o acordeão só repetiria
  // "0 pessoas": a frase "Ninguém foi avisado ainda." do cartão de cima já diz isso. Mas quem saiu
  // da comunidade e não foi copiado precisa continuar dito, mesmo que toda a equipe tenha saído.
  const naoCopiados = rascunho?.resumo.naoCopiados ?? 0
  const temEquipe = pessoas > 0 || indisponiveis.length > 0 || equipe.length > 0 || naoCopiados > 0

  async function trocar(i: { vinculoId: string; funcao: string }) {
    if (!detalhe) return
    const dela = detalhe.atribuicoes.filter((a) => a.vinculoId === i.vinculoId)
    // Rascunho ninguém recebeu: tirar a pessoa agora não avisa ninguém.
    await Promise.all(
      dela.map((a) =>
        api.delete(`${naComunidade(comunidadeId)}/eventos/${detalhe.id}/atribuicoes/${a.id}`),
      ),
    ).catch(() => null)
    await invalidar(detalhe.id)
    setConvocar((c) => ({
      aberta: true,
      funcao: i.funcao,
      etapaId: dela[0]?.etapaId ?? null,
      chave: c.chave + 1,
    }))
  }

  function irParaOEncontro(avisadas?: number) {
    if (!rascunho || !montada.current) return
    router.replace({
      pathname: '/evento/[eventoId]',
      params: {
        eventoId: rascunho.id,
        ...(avisadas !== undefined ? { publicado: String(avisadas) } : {}),
      },
    })
  }

  function salvarRascunho() {
    manter.current = true
    if (rascunho) void esquecerProvisorio(rascunho.id)
    mostrarToast({ texto: t('Rascunho salvo. Ninguém foi avisado.') })
    irParaOEncontro()
  }

  const publicarMutacao = useMutation({
    mutationFn: async (id: string) => {
      await api.post(`${naComunidade(comunidadeId)}/eventos/${id}/status`, {
        status: 'publicado',
      })
      void esquecerProvisorio(id)
      await invalidar(id)
    },
    onSuccess: () => {
      mostrarToast({ texto: textoDePublicado(pessoas, t) })
      irParaOEncontro(pessoas)
    },
  })
  const publicando = publicarMutacao.isPending

  async function publicar() {
    if (!rascunho) return
    // Já existe encontro nesse dia: a pergunta vem ANTES de publicar.
    if (noMesmoDia.length > 0) {
      const ok = await confirmar({
        titulo: t('Já existe um encontro neste dia'),
        mensagem: perguntaDeDataOcupada(noMesmoDia, idioma),
        confirmar: t('Criar outro mesmo assim'),
      })
      if (!ok) return
    }
    // Publicando, o rascunho é de quem pediu: sair da tela não pode apagá-lo. Se a publicação
    // falhar, ele continua salvo e a pessoa tenta de novo.
    manter.current = true
    publicarMutacao.mutate(rascunho.id)
  }

  const ocupada = copiar.isPending

  // ------------------------------------------------------------------ estados da tela
  if (!origemEfetiva && anteriores.isPending) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <Esqueleto rotulo={t('Procurando o último encontro')}>
          <BlocoDeEsqueleto altura={160} />
          <BlocoDeEsqueleto altura={120} />
        </Esqueleto>
      </Tela>
    )
  }
  if (!origemEfetiva && anteriores.error) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <ErroDaTela
          erro={anteriores.error}
          titulo={t('Não deu para procurar o último encontro')}
          aoTentarDeNovo={() => void anteriores.refetch()}
        />
      </Tela>
    )
  }
  if (!origemEfetiva) {
    // Primeira vez: nada para copiar. O roteiro é a pessoa que monta (D81): em branco ou por um modelo.
    return (
      <Tela pilha titulo={t('Marcar o próximo encontro')}>
        <View style={{ alignItems: 'center' }}>
          <Sol pose="escondido" lado={96} />
        </View>
        <EstadoVazio
          icone="agenda"
          titulo={t('Ainda não há um encontro para copiar.')}
          descricao={t(
            'Depois do primeiro encontro, o app copia o roteiro e a equipe para você. Por enquanto, crie um encontro e monte o roteiro do dia do seu jeito.',
          )}
          acao={{
            titulo: t('Criar um encontro'),
            aoPressionar: () => router.replace(noMinisterio('/evento/novo', ministerioPedido)),
          }}
        />
      </Tela>
    )
  }
  if (!rascunho) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        {copiar.error ? (
          <AvisoDeFalha
            erro={copiar.error}
            titulo={t('Não deu para copiar o encontro')}
            aoTentarDeNovo={() => refazer({})}
          />
        ) : (
          <Esqueleto rotulo={t('Copiando o último encontro')}>
            <BlocoDeEsqueleto altura={190} />
            <BlocoDeEsqueleto altura={120} />
            <BlocoDeEsqueleto altura={96} />
          </Esqueleto>
        )}
      </Tela>
    )
  }

  const resumo = rascunho.resumo
  const hora = formatarHora(rascunho.inicio, rascunho.fuso)
  const titulo = tituloDaConferencia(detalhe, resumo.origem.titulo, dataAtual)
  // Estado único e honesto: enquanto a resposta não chega, o cabeçalho diz que ainda não saiu.
  const etiquetaDoCabecalho = publicando ? t('Publicando...') : t('Rascunho')
  // O roteiro da conferência acompanha o que a pessoa muda ali (adicionar, tirar, mudar a duração).
  const nEtapas = detalhe?.etapas.length ?? resumo.etapas
  const minutos = detalhe ? duracaoTotal(detalhe.etapas) : resumo.duracaoTotalMin
  const tituloDoRoteiro =
    nEtapas === 0
      ? t('Roteiro: vazio, você monta')
      : t('Roteiro: {{n}} etapa, {{duracao}}', {
          n: nEtapas,
          duracao: formatarDuracao(minutos),
          plural: 'Roteiro: {{n}} etapas, {{duracao}}',
        })

  // A cópia é do ministério do original: dentro dela, o líder do ministério monta o roteiro e a equipe.
  return (
    <NoEncontro evento={detalhe}>
      <Tela
        pilha
        titulo={t(TITULO)}
        acao={
          <BotaoDoCabecalho
            titulo={t('Publicar')}
            carregando={publicando}
            desabilitado={ocupada || publicando}
            {...(ocupada ? { motivo: t('Espere a cópia terminar de atualizar.') } : {})}
            aoPressionar={() => void publicar()}
          />
        }
      >
        <RolarAoTopoQuando pedido={publicarMutacao.isError ? publicarMutacao.submittedAt : 0} />
        {copiar.error ? (
          <AvisoDeFalha
            erro={copiar.error}
            titulo={t('Não deu para mudar a cópia')}
            aoTentarDeNovo={() => refazer({})}
          />
        ) : null}
        {publicarMutacao.error ? (
          <AvisoDeFalha
            erro={publicarMutacao.error}
            titulo={t('Não deu para publicar')}
            mensagem={t('{{erro}} O rascunho continua salvo.', {
              erro: mensagemDoErro(publicarMutacao.error),
            })}
          />
        ) : null}
        {rascunho.ministerioArquivado && !detalhe?.ministerio ? (
          // A cópia não nasce num ministério arquivado: a API a pôs no Geral. Trocou, o aviso sai.
          <Aviso tipo="alerta" titulo={t('A cópia ficou no Geral')} anunciar>
            {t(
              'O ministério {{nome}} foi arquivado. A cópia ficou no Geral (toda a igreja). Se quiser, troque em "De qual ministério?", mais abaixo.',
              { nome: rascunho.ministerioArquivado.nome },
            )}
          </Aviso>
        ) : null}

        <CartaoDoMomento
          momento="longe"
          etiqueta={etiquetaDoCabecalho}
          titulo={titulo}
          meta={`${dataCurtaDoEncontro(rascunho.inicio, rascunho.fuso, idioma)} · ${hora}${detalhe?.local ? ` · ${detalhe.local.nome}` : ''}`}
        >
          <Texto variante="corpo" peso="medio" style={{ marginTop: ESPACO.e8 }}>
            {publicando ? t('Ninguém foi avisado ainda.') : fraseDoRascunho(pessoas, idioma)}
          </Texto>
        </CartaoDoMomento>
        {/* Logo abaixo do cartão que diz "Rascunho": sair pelo "Voltar" descarta a cópia, então a
          outra saída (guardar sem avisar ninguém) fica à vista desde a abertura, não no fim. */}
        {publicando ? null : (
          <Botao
            titulo={t('Salvar rascunho')}
            variante="secundario"
            desabilitado={ocupada}
            aoPressionar={salvarRascunho}
          />
        )}

        {noMesmoDia.length > 0 ? (
          <Aviso tipo="alerta" titulo={t('Já existe encontro neste dia')}>
            {t('{{aviso}} Se publicar este também, a Agenda terá os dois.', {
              aviso: avisoDeDataOcupada(noMesmoDia, idioma),
            })}
          </Aviso>
        ) : null}

        {opcoes.length > 1 && origemPedida === null ? (
          // O seletor do aparelho só mostra uma linha: a data vai junto do título (encontros de
          // toda semana têm o mesmo nome), e o ministério do escolhido aparece embaixo do campo.
          <CampoDeEscolha
            rotulo={t('Copiar de')}
            valor={origemEfetiva}
            aoMudar={(v) => refazer({ origem: v })}
            opcoes={opcoes.map((o) => ({
              valor: o.eventoId,
              rotulo: `${o.titulo} (${dataCurtaDoEncontro(o.inicio, o.fuso, idioma)})`,
              ...(o.ministerio
                ? { descricao: t('Ministério {{ministerio}}', { ministerio: o.ministerio.nome }) }
                : {}),
            }))}
          />
        ) : null}

        <ListaDeOpcoes
          rotulo={t('Quando?')}
          valor={escolhida}
          aoMudar={(v) => {
            if (ocupada) return
            if (v === 'sugerida' && sugerida) {
              setOutraData(false)
              refazer({ data: sugerida })
            } else if (v === 'depois' && depois) {
              setOutraData(false)
              refazer({ data: depois })
            } else if (v === 'outra') setOutraData(true)
          }}
          opcoes={[
            {
              valor: 'sugerida',
              rotulo: sugerida ? dataCurtaDoDia(sugerida, idioma) : t('Data sugerida'),
              descricao: t('O próximo, no mesmo dia da semana'),
            },
            {
              valor: 'depois',
              rotulo: depois ? dataCurtaDoDia(depois, idioma) : t('Uma semana depois'),
              descricao: t('Uma semana depois'),
            },
            { valor: 'outra', rotulo: t('Outra data'), descricao: t('Escolher o dia e a hora') },
          ]}
        />
        {escolhida === 'outra' ? (
          <CartaoDeVidro opaco>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e12 }}>
              <View style={{ flex: 1.4 }}>
                <CampoDeData
                  rotulo={t('Data')}
                  valor={dataAtual}
                  aoMudar={(d) => refazer({ data: d })}
                  minimo={hojeNoFuso(rascunho.fuso)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <CampoDeHora
                  rotulo={t('Hora')}
                  valor={hora}
                  aoMudar={(h) => refazer({ hora: h })}
                />
              </View>
            </View>
          </CartaoDeVidro>
        ) : null}
        {ocupada ? (
          <TextoAnunciado variante="apoio">{t('Atualizando a cópia...')}</TextoAnunciado>
        ) : null}

        {detalhe ? (
          <MinisterioDaCopia
            key={detalhe.id}
            comunidadeId={comunidadeId}
            evento={detalhe}
            aoMudar={() => invalidar(detalhe.id)}
          />
        ) : null}

        <CartaoDeVidro lista>
          <Acordeao
            recuo={RECUO_DA_LISTA.texto}
            rotuloRecolhido={t('{{roteiro}}. Recolhido, toque para ver e mudar as etapas.', {
              roteiro: tituloDoRoteiro,
            })}
            rotuloAberto={t('Roteiro. Aberto, toque para recolher.')}
            cabecalho={() => <CabecalhoDeAcordeao icone="etapas" titulo={tituloDoRoteiro} />}
          >
            {detalhe ? (
              // Sem etapas (o último não tinha), o roteiro mostra "Começar do zero" e "Usar um modelo".
              <RoteiroDoEncontro evento={detalhe} comunidadeId={comunidadeId} />
            ) : (
              <TextoDoAcordeao>{t('Carregando as etapas...')}</TextoDoAcordeao>
            )}
          </Acordeao>
        </CartaoDeVidro>

        {temEquipe ? (
          <CartaoDeVidro lista>
            <Acordeao
              recuo={RECUO_DA_LISTA.texto}
              rotuloRecolhido={
                indisponiveis.length
                  ? t(
                      'Banda e equipe: {{pessoas}}, {{n}} avisou que não pode. Recolhido, toque para ver quem volta.',
                      { pessoas: quantasPessoas(pessoas, t), n: indisponiveis.length },
                    )
                  : t('Banda e equipe: {{pessoas}}. Recolhido, toque para ver quem volta.', {
                      pessoas: quantasPessoas(pessoas, t),
                    })
              }
              rotuloAberto={t('Banda e equipe. Aberto, toque para recolher.')}
              cabecalho={() => (
                <CabecalhoDeAcordeao
                  icone="escalas"
                  titulo={t('Banda e equipe: {{pessoas}}', { pessoas: quantasPessoas(pessoas, t) })}
                  {...(indisponiveis.length > 0
                    ? {
                        extra: (
                          <Chip
                            situacao="naoPode"
                            texto={t('{{n}} não pode', {
                              n: indisponiveis.length,
                              plural: '{{n}} não podem',
                            })}
                          />
                        ),
                      }
                    : {})}
                />
              )}
            >
              {equipe.length > 0 ? (
                <Lista>
                  {equipe.map((p) => {
                    const naoPode = indisponiveis.find(
                      (i) => i.vinculoId === p.vinculoId && i.funcao === p.funcao,
                    )
                    const nomeDaFuncao = funcaoNoIdioma(p.funcao, idioma)
                    const funcao = p.onde ? `${nomeDaFuncao} · ${p.onde}` : nomeDaFuncao
                    return (
                      <LinhaDeLista
                        key={p.chave}
                        avatar={{ nome: p.nome }}
                        titulo={p.nome}
                        descricao={
                          naoPode
                            ? t('Avisou que não pode neste dia. {{funcao}}', { funcao })
                            : funcao
                        }
                        linhasDaDescricao={0}
                        {...(naoPode
                          ? {
                              extra: (
                                <Botao
                                  titulo={t('Trocar')}
                                  tamanho="compacto"
                                  variante="secundario"
                                  desabilitado={!detalhe || ocupada}
                                  rotuloAcessivel={t('Trocar {{nome}}: {{funcao}}', {
                                    nome: p.nome,
                                    funcao: nomeDaFuncao,
                                  })}
                                  aoPressionar={() => void trocar(naoPode)}
                                />
                              ),
                            }
                          : {})}
                      />
                    )
                  })}
                </Lista>
              ) : naoCopiados === 0 ? (
                <TextoDoAcordeao>
                  {t(
                    'Ninguém estava convocado no último encontro. Você escolhe quem vai depois de salvar.',
                  )}
                </TextoDoAcordeao>
              ) : null}
              <TextoDoAcordeao>
                {resumo.naoCopiados > 0
                  ? `${t('{{n}} pessoa saiu da comunidade e não foi copiada.', {
                      n: resumo.naoCopiados,
                      plural: '{{n}} pessoas saíram da comunidade e não foram copiadas.',
                    })} `
                  : ''}
                {equipe.length === 0
                  ? ''
                  : voceJaConfirmado
                    ? t(
                        'Todos voltam como "aguardando resposta", menos você, que volta já confirmado.',
                      )
                    : t('Todos voltam como "aguardando resposta".')}
              </TextoDoAcordeao>
            </Acordeao>
          </CartaoDeVidro>
        ) : null}

        {resumo.musicas.naOrigem > 0 ? (
          <CartaoDeVidro opaco>
            <CaixaDeMarcar
              rotulo={t('Levar as músicas também')}
              descricao={t(
                '{{n}} música no último encontro. As músicas mudam toda semana: só vão se você pedir.',
                {
                  n: resumo.musicas.naOrigem,
                  plural:
                    '{{n}} músicas no último encontro. As músicas mudam toda semana: só vão se você pedir.',
                },
              )}
              marcada={escolhas.incluirMusicas}
              aoMudar={(v) => {
                if (!ocupada) refazer({ incluirMusicas: v })
              }}
            />
          </CartaoDeVidro>
        ) : null}

        {detalhe ? (
          <FolhaDeConvocar
            key={convocar.chave}
            evento={detalhe}
            etapa={detalhe.etapas.find((e) => e.id === convocar.etapaId) ?? null}
            comunidadeId={comunidadeId}
            aberta={convocar.aberta}
            funcaoInicial={convocar.funcao || null}
            aoFechar={() => setConvocar((c) => ({ ...c, aberta: false }))}
          />
        ) : null}
      </Tela>
    </NoEncontro>
  )
}

/**
 * "De qual ministério?" da cópia (ADR 0010): ela nasce no ministério do original; trocar aqui muda o
 * rascunho na hora (ninguém foi avisado ainda). Uma por rascunho: copiar de novo recomeça a escolha.
 */
function MinisterioDaCopia({
  comunidadeId,
  evento,
  aoMudar,
}: {
  comunidadeId: string
  evento: DetalheDoEvento
  aoMudar: () => Promise<void>
}) {
  const { t } = useIdioma()
  const escolha = useEscolhaDoMinisterio({ comunidadeId, atual: evento.ministerio ?? null })
  const trocar = useMutation({
    mutationFn: async (ministerioId: string | null) => {
      await api.patch(`${naComunidade(comunidadeId)}/eventos/${evento.id}`, {
        versao: evento.versao,
        ministerioId,
      })
      await aoMudar()
    },
  })
  return (
    <>
      <CampoDoMinisterio
        escolha={{
          ...escolha,
          mudar: (v) => {
            escolha.mudar(v)
            trocar.mutate(v === 'geral' ? null : v)
          },
        }}
        desabilitado={trocar.isPending}
      />
      {trocar.error ? (
        <AvisoDeFalha erro={trocar.error} titulo={t('Não deu para mudar o ministério da cópia')} />
      ) : null}
    </>
  )
}

/** Frase solta dentro de um acordeão: alinhada ao texto das linhas (18 de recuo). */
function TextoDoAcordeao({ children }: { children: string | string[] }) {
  const texto = Array.isArray(children) ? children.join('').trim() : children
  if (!texto) return null
  return (
    <View style={{ paddingHorizontal: RECUO_DA_LISTA.texto, paddingBottom: ESPACO.e12 }}>
      <Texto variante="apoio">{texto}</Texto>
    </View>
  )
}
