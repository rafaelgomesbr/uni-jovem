import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import type { MinhaEscala, ResumoDoEvento } from '@/servicos/contratoDosEventos'
import { Aviso } from '@/ui/Aviso'
import { Botao, BotaoIcone, ParDeBotoes } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { EntradaEmCascata } from '@/ui/primitivasDeMovimento'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { ErroDaTela } from '@/ui/Falha'
import { LinhaDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { MenuDeAcoes } from '@/ui/FolhaNaTela'
import type { NomeDoIcone } from '@/ui/Icone'
import { Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Segmentos } from '@/ui/Segmentos'
import { Sol } from '@/ui/Sol'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { linkDoEncontroNoApp, linkParaBaixarOApp } from '@/servicos/enderecos'
import { compartilharTexto } from '@/utilidades/compartilhar'
import {
  dataDoInstante,
  formatarDataPorExtenso,
  hojeNoFuso,
  instanteDeDataEHora,
  formatarHora,
  somarDias,
  type DataLocal,
} from '@/utilidades/datas'
import { parametro } from '@/utilidades/parametros'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { usePode, usePodeEmAlgumMinisterio } from '../comunidade/permissoes'
import { useResponderComDesfazer, useMinhasEscalas } from '../escalas/consultas'
import { useRespostasOtimistas } from '../escalas/respostasOtimistas'
import { useEventosNoPeriodo } from '../eventos/consultas'
import { FolhaNovaProgramacao } from '../eventos/FolhaNovaProgramacao'
import { useMinisterios } from '../ministerios/consultas'
import {
  filtrarPorMinisterio,
  filtroValido,
  GERAL,
  ministerioDoFiltro,
  type FiltroDeMinisterio,
} from '../ministerios/textos'
import { SemComunidade } from '../navegacao/SemComunidade'
import { TelaDoApp } from '../navegacao/TelaDoApp'
import { useEstaOnline } from '../offline/ProvedorOffline'
import { CalendarioEmFolha } from './CalendarioEmFolha'
import { useMinhasInscricoesDaAgenda } from './consultas'
import { convocacaoPendente, LinhaDoEncontro } from './LinhaDoEncontro'
import { PedemAjuda } from './PedemAjuda'
import { agruparEncontrosPorDia, avisoDeHorario, cabecalhoDoDia, type GrupoDoDia } from './dias'
import { dataCurtaDoEncontro, horarioELocal } from './semanas'

export type FiltroDaAgenda = 'todos' | 'meu'

/** Quanto do passado "Ver encontros passados" mostra (o histórico completo fica nos relatórios). */
const DIAS_DO_PASSADO = 180

/** "Novo encontro" com o ícone, na fonte padrão: abaixo disto os dois botões empilham. */
const LARGURA_DO_PAR = 160

export function TelaAgenda() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  if (!comunidadeAtiva) {
    return (
      <TelaDoApp titulo={t('Agenda')}>
        <SemComunidade oQue="a agenda" />
      </TelaDoApp>
    )
  }
  // Trocar de comunidade recomeça a Agenda: o filtro de um ministério da outra igreja não vem junto.
  return <AgendaDaComunidade key={comunidadeAtiva.id} comunidadeId={comunidadeAtiva.id} />
}

/**
 * Agenda (D69, seção 3.3; D79, D119): a lista por DIA ("Amanhã", "Terça"), os encontros do
 * dia por horário, com a parte de cada um na linha e a resposta ali mesmo; dois encontros que se
 * encostam ganham "Ao mesmo tempo que ..."; o filtro "Todos / Só o que é meu" (o que sobrou
 * da aba Escalas); "Pedem ajuda" no alto; o Calendário numa folha, ao lado do título, com "Dias em que posso
 * ajudar"; e "Novo encontro" para quem cria (a organização e quem lidera um ministério, ADR 0010).
 * Com ministérios na igreja, o filtro "Todos os ministérios / Meus ministérios / um ministério": o
 * padrão mostra tudo, nada se esconde sem a pessoa pedir. Links de fora: `?filtro=meu`,
 * `?vista=calendario`, `?vista=disponibilidade` e `?dia=AAAA-MM-DD`.
 */
function AgendaDaComunidade({ comunidadeId }: { comunidadeId: string }) {
  const { t, idioma } = useIdioma()
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const fuso = useFusoDaComunidade()
  const online = useEstaOnline()
  const podeCriar = podeEmAlgum('evento', 'criar')
  const pode = usePode()
  const ministerios = useMinisterios(comunidadeId)
  const [filtroEscolhido, setFiltroDoMinisterio] = useState<FiltroDeMinisterio>('todos')
  // O ministério filtrado foi arquivado (saiu da lista): a Agenda volta a mostrar todos.
  const filtroDoMinisterio = filtroValido(
    filtroEscolhido,
    ministerios.data?.ministerios,
    ministerios.data?.euParticipo ?? [],
  )
  // Um ministério só, ou só o Geral: a API filtra (`?ministerio=`). "Meus ministérios" filtra aqui.
  const doMinisterio = ministerioDoFiltro(filtroDoMinisterio)
  const params = useLocalSearchParams<{ filtro?: string; vista?: string; dia?: string }>()

  // A aba fica montada: um link novo troca o que já está aberto (o padrão "ultima pedida").
  const filtroPedido = parametro(params.filtro) === 'meu' ? 'meu' : null
  const vistaPedida = parametro(params.vista)
  const diaPedido = parametro(params.dia)
  const [filtro, setFiltro] = useState<FiltroDaAgenda>(filtroPedido ?? 'todos')
  const [ultimoFiltro, setUltimoFiltro] = useState(filtroPedido)
  const [calendario, setCalendario] = useState({
    aberto: vistaPedida === 'calendario' || vistaPedida === 'disponibilidade',
    ajuda: vistaPedida === 'disponibilidade',
    chave: 0,
  })
  const [ultimaVista, setUltimaVista] = useState(vistaPedida)
  const [dia, setDia] = useState<DataLocal | null>(
    diaPedido && /^\d{4}-\d{2}-\d{2}$/.test(diaPedido) ? diaPedido : null,
  )
  const [ultimoDia, setUltimoDia] = useState(diaPedido)
  if (filtroPedido !== ultimoFiltro) {
    setUltimoFiltro(filtroPedido)
    if (filtroPedido) setFiltro(filtroPedido)
  }
  if (vistaPedida !== ultimaVista) {
    setUltimaVista(vistaPedida)
    if (vistaPedida === 'calendario' || vistaPedida === 'disponibilidade') {
      setCalendario((c) => ({
        aberto: true,
        ajuda: vistaPedida === 'disponibilidade',
        chave: c.chave + 1,
      }))
    }
  }
  if (diaPedido !== ultimoDia) {
    setUltimoDia(diaPedido)
    if (diaPedido && /^\d{4}-\d{2}-\d{2}$/.test(diaPedido)) setDia(diaPedido)
  }
  const [filtrando, setFiltrando] = useState(false)
  const [novoAberto, setNovoAberto] = useState(false)
  const [menuDe, setMenuDe] = useState<ResumoDoEvento | null>(null)
  const [verPassados, setVerPassados] = useState(false)
  // "Rascunhos (N)" é um filtro de verdade (pílula que se marca), não um falso botão (D79).
  const [soRascunhos, setSoRascunhos] = useState(false)

  const hoje = hojeNoFuso(fuso)
  const inicioDeHoje = instanteDeDataEHora(hoje, '00:00', fuso)
  const proximos = useEventosNoPeriodo(comunidadeId, inicioDeHoje, null, doMinisterio)
  const doDia = useEventosNoPeriodo(
    dia ? comunidadeId : null,
    dia ? instanteDeDataEHora(dia, '00:00', fuso) : null,
    dia ? instanteDeDataEHora(somarDias(dia, 1), '00:00', fuso) : null,
    doMinisterio,
  )
  const passados = useEventosNoPeriodo(
    verPassados ? comunidadeId : null,
    instanteDeDataEHora(somarDias(hoje, -DIAS_DO_PASSADO), '00:00', fuso),
    inicioDeHoje,
    doMinisterio,
  )
  const listaDeMinisterios = ministerios.data?.ministerios ?? []
  // Quem pode criar no ministério filtrado (a organização, ou o líder dele; o Geral é da organização).
  const podeCriarNoFiltro =
    doMinisterio !== null &&
    pode('evento', 'criar', {
      proprio: false,
      ministerioId: doMinisterio === GERAL ? null : doMinisterio,
    })
  const euParticipo = ministerios.data?.euParticipo ?? []
  const porMinisterio = (eventos: readonly ResumoDoEvento[]) =>
    filtrarPorMinisterio(eventos, filtroDoMinisterio, euParticipo)
  const passadosVisiveis = porMinisterio(passados.data ?? [])
  const escalas = useMinhasEscalas(comunidadeId)
  const inscricoes = useMinhasInscricoesDaAgenda(comunidadeId)
  const otimistas = useRespostasOtimistas()
  const { aceitar, recusar } = useResponderComDesfazer(comunidadeId)

  const partesPorEncontro = new Map<string, MinhaEscala[]>()
  for (const e of escalas.data ?? []) {
    partesPorEncontro.set(e.eventoId, [...(partesPorEncontro.get(e.eventoId) ?? []), e])
  }
  const inscritos = new Set((inscricoes.data ?? []).map((i) => i.evento.id))
  const minha = (e: ResumoDoEvento) =>
    (partesPorEncontro.get(e.id)?.length ?? 0) > 0 || inscritos.has(e.id)

  const base = dia ? doDia : proximos
  const todos = porMinisterio(base.data ?? []).filter(
    (e) => e.status !== 'encerrado' || dia !== null,
  )
  const doFiltro = filtro === 'meu' ? todos.filter(minha) : todos
  const rascunhos = podeCriar
    ? (proximos.data ?? []).filter((e) => e.status === 'rascunho').length
    : 0
  const visiveis = soRascunhos ? doFiltro.filter((e) => e.status === 'rascunho') : doFiltro
  const grupos = dia ? [] : agruparEncontrosPorDia(visiveis)
  // O estado vazio está na tela (carregou, sem erro, sem nenhum encontro a mostrar).
  const vazioNaTela = !base.isPending && !base.error && visiveis.length === 0

  const temFiltroDeMinisterio = listaDeMinisterios.length > 0
  const opcoesDoFiltro: { valor: FiltroDeMinisterio; rotulo: string; icone: NomeDoIcone }[] = [
    { valor: 'todos', rotulo: t('Todos os encontros'), icone: 'agenda' },
    ...(euParticipo.length > 0
      ? [
          {
            valor: 'meus' as const,
            rotulo: t('Só dos meus ministérios'),
            icone: 'pessoa' as const,
          },
        ]
      : []),
    {
      valor: 'geral',
      // Sem "Geral": o dono não via a diferença para "todos" (D114).
      rotulo: t('Só os da igreja toda, sem ministério'),
      icone: 'comunidade',
    },
    ...listaDeMinisterios.map((m) => ({
      valor: `ministerio:${m.id}` as const,
      rotulo: t('Só {{nome}}', { nome: m.nome }),
      icone: 'pessoas' as const,
    })),
  ]
  const nomeDoFiltro =
    opcoesDoFiltro.find((o) => o.valor === filtroDoMinisterio)?.rotulo ?? t('Todos os encontros')

  const abrir = (e: ResumoDoEvento) =>
    router.push({ pathname: '/evento/[eventoId]', params: { eventoId: e.id } })
  const abrirCalendario = (ajuda: boolean) =>
    setCalendario((c) => ({ aberto: true, ajuda, chave: c.chave + 1 }))

  const linha = (e: ResumoDoEvento, doMesmoDia: readonly ResumoDoEvento[]) => (
    <LinhaDoEncontro
      key={e.id}
      evento={e}
      aviso={
        e.status === 'cancelado'
          ? null
          : avisoDeHorario(
              e,
              doMesmoDia.filter((o) => o.status !== 'cancelado'),
              idioma,
            )
      }
      partes={partesPorEncontro.get(e.id) ?? []}
      inscrito={inscritos.has(e.id)}
      otimistas={otimistas}
      semInternet={!online}
      aoAbrir={() => abrir(e)}
      aoSegurar={() => setMenuDe(e)}
      aoAceitar={(p) =>
        aceitar({
          atribuicaoId: p.id,
          eventoInicio: p.eventoInicio,
          fuso: e.fuso,
          funcao: p.funcao,
          etapaTitulo: p.etapaTitulo,
        })
      }
      aoRecusar={(p) =>
        recusar({
          atribuicaoId: p.id,
          eventoInicio: p.eventoInicio,
          fuso: e.fuso,
          funcao: p.funcao,
          etapaTitulo: p.etapaTitulo,
        })
      }
    />
  )

  // Convocação à espera de resposta: vira um cartão à parte, com os dois botões.
  const espera = (e: ResumoDoEvento) =>
    convocacaoPendente(e, partesPorEncontro.get(e.id) ?? [], otimistas) !== null

  const salvaEm =
    proximos.dataUpdatedAt > 0
      ? formatarHora(new Date(proximos.dataUpdatedAt).toISOString(), fuso)
      : null

  return (
    <TelaDoApp
      titulo={t('Agenda')}
      acaoComTexto={
        <BotaoIcone
          icone="agenda"
          texto={t('Calendário')}
          rotulo={t('Calendário')}
          aoPressionar={() => abrirCalendario(false)}
        />
      }
    >
      {!online ? (
        <Aviso
          tipo="alerta"
          titulo={
            salvaEm
              ? t('Sem internet. Você vê a última versão, salva às {{hora}}.', { hora: salvaEm })
              : t('Sem internet. Você vê a última versão.')
          }
        />
      ) : null}
      <EntradaEmCascata ordem={1}>
        <View style={{ gap: ESPACO.e12 }}>
          <Segmentos
            rotulo={t('Filtrar encontros')}
            valor={filtro}
            aoMudar={setFiltro}
            segmentos={[
              { valor: 'todos', rotulo: t('Todos') },
              { valor: 'meu', rotulo: t('Só o que é meu') },
            ]}
          />
          {podeCriar || temFiltroDeMinisterio ? (
            <ParDeBotoes larguraMinima={LARGURA_DO_PAR}>
              {temFiltroDeMinisterio ? (
                <Botao
                  titulo={t('Filtrar')}
                  icone="filtro"
                  variante="secundario"
                  rotuloAcessivel={t('Filtrar: {{escolhido}}', { escolhido: nomeDoFiltro })}
                  aoPressionar={() => setFiltrando(true)}
                />
              ) : null}
              {podeCriar ? (
                <Botao
                  titulo={t('Novo encontro')}
                  icone="adicionar"
                  variante="secundario"
                  aoPressionar={() => setNovoAberto(true)}
                />
              ) : null}
            </ParDeBotoes>
          ) : null}
          {rascunhos > 0 ? (
            <PilulasDeFiltro
              rotulo={t('Filtrar rascunhos')}
              pilulas={[{ valor: 'rascunhos', rotulo: t('Rascunhos'), contagem: rascunhos }]}
              selecionadas={soRascunhos ? ['rascunhos'] : []}
              aoMudar={(v) => setSoRascunhos(v.includes('rascunhos'))}
              opcional
              quebrar
            />
          ) : null}
          {filtroDoMinisterio !== 'todos' ? (
            // O filtro ligado fica escrito na tela, com a saída ao lado: ninguém procura um encontro
            // que está escondido sem saber.
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: ESPACO.e8,
                flexWrap: 'wrap',
              }}
            >
              <Texto variante="rotulo" style={{ flex: 1 }}>
                {nomeDoFiltro}
              </Texto>
              {vazioNaTela ? null : (
                <Botao
                  titulo={t('Ver todos')}
                  variante="terciario"
                  aoPressionar={() => setFiltroDoMinisterio('todos')}
                />
              )}
            </View>
          ) : null}
        </View>
      </EntradaEmCascata>

      {dia ? (
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8, flexWrap: 'wrap' }}
        >
          <Texto variante="rotulo" style={{ flex: 1 }}>
            {t('Só o dia {{data}}', { data: formatarDataPorExtenso(dia, false, idioma) })}
          </Texto>
          {/* Sem "Novo encontro neste dia": o "Novo encontro" do topo já abre a folha com este dia.
              E, com o vazio na tela, o "Ver todos os encontros" dele faz o mesmo que "Ver todos"
              (pedido do dono, 30/11/2026, sem redundância). */}
          {vazioNaTela ? null : (
            <Botao
              titulo={t('Ver todos')}
              variante="secundario"
              aoPressionar={() => setDia(null)}
            />
          )}
        </View>
      ) : null}

      {base.isPending ? (
        base.fetchStatus === 'paused' ? (
          <Aviso
            tipo="alerta"
            titulo={t('Sem internet. A agenda volta quando a conexão voltar.')}
          />
        ) : (
          <Esqueleto rotulo={t('Carregando a agenda')}>
            <LinhaDeEsqueleto altura={88} />
            <LinhaDeEsqueleto altura={88} />
            <LinhaDeEsqueleto altura={88} />
          </Esqueleto>
        )
      ) : base.error ? (
        <ErroDaTela
          erro={base.error}
          titulo={t('Não deu para carregar a agenda')}
          aoTentarDeNovo={() => void base.refetch()}
        />
      ) : (
        <>
          <PedemAjuda comunidadeId={comunidadeId} semInternet={!online} />
          {visiveis.length === 0 ? (
            <Vazio
              filtro={filtro}
              ministerio={
                filtroDoMinisterio === 'todos'
                  ? null
                  : filtroDoMinisterio === 'meus' || filtroDoMinisterio === 'geral'
                    ? filtroDoMinisterio
                    : (listaDeMinisterios.find((m) => m.id === doMinisterio)?.nome ?? null)
              }
              {...(doMinisterio && podeCriarNoFiltro
                ? {
                    aoCriarNoMinisterio: () =>
                      router.push({
                        pathname: '/evento/novo',
                        params: { ministerio: doMinisterio },
                      }),
                  }
                : {})}
              aoVerTodosOsMinisterios={() => setFiltroDoMinisterio('todos')}
              dia={dia}
              podeCriar={podeCriar}
              aoAjudar={() => abrirCalendario(true)}
              aoVerTodos={() => {
                setDia(null)
                setFiltro('todos')
              }}
            />
          ) : dia ? (
            agruparEncontrosPorDia(visiveis).map((g) => (
              <EncontrosDoGrupo key={g.dia} itens={g.itens} linha={linha} espera={espera} />
            ))
          ) : (
            grupos.map((g, i) => (
              <EntradaEmCascata key={g.dia} ordem={Math.min(i + 2, 5)}>
                <DiaDaAgenda grupo={g} hoje={hoje} linha={linha} espera={espera} />
              </EntradaEmCascata>
            ))
          )}
        </>
      )}

      {!dia ? (
        <View style={{ gap: ESPACO.e12 }}>
          <Botao
            titulo={verPassados ? t('Esconder encontros passados') : t('Ver encontros passados')}
            variante="secundario"
            icone="relogio"
            expandido={verPassados}
            aoPressionar={() => setVerPassados((v) => !v)}
          />
          {verPassados ? (
            passados.isPending ? (
              <Esqueleto rotulo={t('Carregando os encontros passados')}>
                <LinhaDeEsqueleto altura={88} />
              </Esqueleto>
            ) : passados.error ? (
              <ErroDaTela
                erro={passados.error}
                titulo={t('Não deu para carregar os encontros passados')}
                aoTentarDeNovo={() => void passados.refetch()}
              />
            ) : passadosVisiveis.length === 0 ? (
              <Texto variante="corpo" cor="textoSuave">
                {t('Nenhum encontro nos últimos meses.')}
              </Texto>
            ) : (
              <Secao titulo={t('Encontros passados')}>
                <View>
                  {agruparEncontrosPorDia(passadosVisiveis, true).map((g) => (
                    <DiaDaAgenda key={g.dia} grupo={g} hoje={hoje} linha={linha} espera={espera} />
                  ))}
                </View>
              </Secao>
            )
          ) : null}
        </View>
      ) : null}

      {podeCriar ? (
        <FolhaNovaProgramacao
          aberta={novoAberto}
          aoFechar={() => setNovoAberto(false)}
          {...(dia ? { data: dia } : {})}
        />
      ) : null}
      <CalendarioEmFolha
        key={calendario.chave}
        aberta={calendario.aberto}
        aoFechar={() => setCalendario((c) => ({ ...c, aberto: false }))}
        comunidadeId={comunidadeId}
        fuso={fuso}
        hoje={hoje}
        modoDeAjudaInicial={calendario.ajuda}
        aoEscolherDia={(d) => {
          setCalendario((c) => ({ ...c, aberto: false }))
          setDia(d)
          setFiltro('todos')
        }}
      />
      <MenuDeAcoes
        aberto={filtrando}
        titulo={t('Quais encontros?')}
        aoFechar={() => setFiltrando(false)}
        acoes={opcoesDoFiltro.map((o) => ({
          titulo: o.rotulo,
          icone: o.valor === filtroDoMinisterio ? ('check' as const) : o.icone,
          aoPressionar: () => setFiltroDoMinisterio(o.valor),
        }))}
      />
      <MenuDaLinha evento={menuDe} aoFechar={() => setMenuDe(null)} />
    </TelaDoApp>
  )
}

type DesenharLinha = (e: ResumoDoEvento, doMesmoDia: readonly ResumoDoEvento[]) => ReactNode

/**
 * Um dia da Agenda (D79, D119): o cabeçalho ("Amanhã", e a data ao lado) e, debaixo dele, os encontros
 * por horário numa lista só. É o que diz, de relance, que o mesmo dia tem várias atividades.
 */
function DiaDaAgenda({
  grupo,
  hoje,
  linha,
  espera,
}: {
  grupo: GrupoDoDia<ResumoDoEvento>
  hoje: DataLocal
  linha: DesenharLinha
  espera: (e: ResumoDoEvento) => boolean
}) {
  const { idioma } = useIdioma()
  const { titulo, data } = cabecalhoDoDia(grupo.dia, hoje, idioma)
  return (
    <View testID={`dia-${grupo.dia}`}>
      <Secao
        titulo={titulo}
        estilo="titulo"
        acao={
          <Texto variante="apoio" cor="textoSuave">
            {data}
          </Texto>
        }
      >
        <EncontrosDoGrupo itens={grupo.itens} linha={linha} espera={espera} />
      </Secao>
    </View>
  )
}

/**
 * Os encontros em ordem de horário: os seguidos numa lista só; o que espera a resposta da pessoa, num
 * cartão próprio no lugar dele, porque tem botões.
 */
function EncontrosDoGrupo({
  itens,
  linha,
  espera,
}: {
  itens: readonly ResumoDoEvento[]
  linha: DesenharLinha
  espera: (e: ResumoDoEvento) => boolean
}) {
  const blocos: { sozinho: boolean; itens: ResumoDoEvento[] }[] = []
  for (const e of itens) {
    const sozinho = espera(e)
    const ultimo = blocos.at(-1)
    if (ultimo && !sozinho && !ultimo.sozinho) ultimo.itens.push(e)
    else blocos.push({ sozinho, itens: [e] })
  }
  return (
    <View style={{ gap: ESPACO.e12 }}>
      {blocos.map((b) =>
        b.sozinho ? (
          b.itens.map((e) => linha(e, itens))
        ) : (
          <Cartao key={b.itens[0]?.id} lista>
            <Lista>{b.itens.map((e) => linha(e, itens))}</Lista>
          </Cartao>
        ),
      )}
    </View>
  )
}

/**
 * Os vazios da Agenda, com os textos do documento (seção 3.3) e uma ação sempre que a pessoa pode
 * agir. Quando a ação é o "Novo encontro" do topo, o vazio só aponta para ele (um botão só).
 */
function Vazio({
  filtro,
  ministerio,
  aoCriarNoMinisterio,
  aoVerTodosOsMinisterios,
  dia,
  podeCriar,
  aoAjudar,
  aoVerTodos,
}: {
  filtro: FiltroDaAgenda
  /**
   * O filtro de ministério ligado: `meus`, `geral` ou o nome de um; `null` com "Todos os
   * encontros" (ou enquanto o nome ainda não chegou).
   */
  ministerio: string | null
  /** "Novo encontro do ministério", para quem pode criar no ministério filtrado. */
  aoCriarNoMinisterio?: () => void
  aoVerTodosOsMinisterios: () => void
  dia: DataLocal | null
  podeCriar: boolean
  aoAjudar: () => void
  aoVerTodos: () => void
}) {
  const { t } = useIdioma()
  const sol = (
    <View style={{ alignItems: 'center' }}>
      <Sol pose="nascendo" lado={96} />
    </View>
  )
  if (ministerio !== null && !dia) {
    return (
      <View style={{ gap: ESPACO.e12 }}>
        {sol}
        <EstadoVazio
          icone="agenda"
          titulo={
            ministerio === 'meus'
              ? t('Nenhum encontro dos seus ministérios.')
              : ministerio === 'geral'
                ? t('Nenhum encontro da igreja toda marcado.')
                : t('Nenhum encontro do ministério {{ministerio}}.', { ministerio })
          }
          descricao={t('Os outros encontros da igreja continuam na agenda.')}
          {...(aoCriarNoMinisterio
            ? {
                acao: {
                  titulo:
                    ministerio === 'geral'
                      ? t('Novo encontro da igreja toda')
                      : t('Novo encontro do ministério'),
                  icone: 'adicionar' as const,
                  aoPressionar: aoCriarNoMinisterio,
                },
                acaoSecundaria: {
                  titulo: t('Ver todos os encontros'),
                  aoPressionar: aoVerTodosOsMinisterios,
                },
              }
            : {
                acao: {
                  titulo: t('Ver todos os encontros'),
                  aoPressionar: aoVerTodosOsMinisterios,
                },
              })}
        />
      </View>
    )
  }
  if (dia) {
    return (
      <View style={{ gap: ESPACO.e12 }}>
        {sol}
        <EstadoVazio
          icone="agenda"
          titulo={t('Nenhum encontro neste dia.')}
          descricao={t('Escolha outro dia no calendário ou veja a lista inteira.')}
          acao={{ titulo: t('Ver todos os encontros'), aoPressionar: aoVerTodos }}
        />
      </View>
    )
  }
  if (filtro === 'meu') {
    return (
      <View style={{ gap: ESPACO.e12 }}>
        {sol}
        <EstadoVazio
          icone="agenda"
          titulo={t('Você não tem nenhuma parte nos próximos encontros.')}
          descricao={t('Se quiser ajudar, diga em quais dias você pode.')}
          acao={{ titulo: t('Dias em que posso ajudar'), aoPressionar: aoAjudar }}
        />
      </View>
    )
  }
  return (
    <View style={{ gap: ESPACO.e12 }}>
      {sol}
      <EstadoVazio
        icone="agenda"
        titulo={t('Nenhum encontro marcado.')}
        // Sem botão aqui: o "Novo encontro" do topo é o mesmo caminho, e o texto aponta para ele
        // (pedido do dono, 30/11/2026, sem redundância).
        descricao={
          podeCriar
            ? t(
                'Toque em "Novo encontro", no alto da tela, para marcar o próximo. A comunidade vê e responde.',
              )
            : t('Quando a liderança marcar o próximo, ele aparece aqui.')
        }
      />
    </View>
  )
}

/**
 * O menu de pressionar e segurar (padrão 5.7): só o que já existe no "Mais" do encontro. Nada
 * exclusivo do gesto: cada item também está dentro do encontro.
 */
function MenuDaLinha({
  evento,
  aoFechar,
}: {
  evento: ResumoDoEvento | null
  aoFechar: () => void
}) {
  const { t, idioma } = useIdioma()
  // Cada encontro com a sua regra: o líder do ministério copia e cancela só os do ministério dele.
  const pode = usePode(evento ? { ministerio: evento.ministerio ?? null } : null)
  const organiza = evento !== null && pode('evento', 'criar')
  const podeCancelar = evento !== null && pode('evento', 'cancelar_ou_adiar')
  async function compartilhar(e: ResumoDoEvento) {
    const dia = dataCurtaDoEncontro(e.inicio, e.fuso, idioma)
    // O link abre o encontro no app (ou na web, para quem não tem); a linha de baixo leva às lojas.
    const r = await compartilharTexto(
      [
        `${e.titulo}, ${dia}, ${formatarHora(e.inicio, e.fuso)}${e.localNome ? `, ${e.localNome}` : ''}.`,
        linkDoEncontroNoApp(e.id),
        t('Ainda não tem o app? {{link}}', { link: linkParaBaixarOApp() }),
      ].join('\n'),
    )
    // Os mesmos avisos do encontro aberto: sem eles, quem copiou (na web) ou viu falhar não sabia.
    if (r === 'copiado') mostrarToast({ texto: t('Texto copiado.'), tipo: 'info' })
    else if (r === 'falhou')
      mostrarToast({ texto: t('Não foi possível compartilhar agora.'), tipo: 'erro' })
  }
  const e = evento
  return (
    <MenuDeAcoes
      aberto={e !== null}
      titulo={e?.titulo ?? t('Encontro')}
      aoFechar={aoFechar}
      acoes={
        e
          ? [
              {
                titulo: t('Ver o encontro'),
                icone: 'eventos',
                descricao: horarioELocal(e, true, idioma),
                navega: true,
                aoPressionar: () =>
                  router.push({ pathname: '/evento/[eventoId]', params: { eventoId: e.id } }),
              },
              {
                titulo: t('Compartilhar'),
                icone: 'compartilhar',
                aoPressionar: () => compartilhar(e),
              },
              organiza && {
                titulo: t('Copiar este encontro'),
                icone: 'duplicar',
                navega: true,
                aoPressionar: () =>
                  router.push({ pathname: '/evento/igual-ao-ultimo', params: { origem: e.id } }),
              },
              podeCancelar &&
                (e.status === 'publicado' || e.status === 'adiado') && {
                  titulo: t('Cancelar ou adiar'),
                  icone: 'cancelar',
                  destrutiva: true,
                  navega: true,
                  aoPressionar: () =>
                    router.push({
                      pathname: '/evento/[eventoId]/status',
                      params: { eventoId: e.id },
                    }),
                },
            ]
          : []
      }
    />
  )
}

/** Usado pelos testes: o dia (AAAA-MM-DD) de um encontro no fuso dele. */
export const diaDoEncontro = (e: Pick<ResumoDoEvento, 'inicio' | 'fuso'>) =>
  dataDoInstante(e.inicio, e.fuso)
