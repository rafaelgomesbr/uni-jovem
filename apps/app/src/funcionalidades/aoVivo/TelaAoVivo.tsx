import { useMutation } from '@tanstack/react-query'
import { ESPACO, TIPO } from '@uj/tokens'
import { useKeepAwake } from 'expo-keep-awake'
import { router, useLocalSearchParams } from 'expo-router'
import type { Idioma } from '@uj/dominio'
import { useState, type ReactNode } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import type { ComandoDoAoVivo, EtapaAoVivo, RetratoAoVivo } from '@/servicos/contratoDosEventos'
import { ehErroDaApi, mensagemDoErro, SemConexao } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { BarraDeProgresso } from '@/ui/BarraDeProgresso'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { Esqueleto, EsqueletoDoMomento, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { MenuDeAcoes } from '@/ui/FolhaNaTela'
import { EntradaEmCascata } from '@/ui/primitivasDeMovimento'
import { Sol } from '@/ui/Sol'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { frasePraDesfazer, mostrarDesfazer, useSegundosDoDesfazer } from '@/ui/ToastComDesfazer'
import { useAnunciar } from '@/ui/useAnunciar'
import { confirmar } from '@/utilidades/confirmar'
import {
  falarCronometro,
  formatarCronometro,
  formatarDuracao,
  formatarHora,
} from '@/utilidades/datas'
import { parametro } from '@/utilidades/parametros'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { NoEncontro, usePode } from '../comunidade/permissoes'
import { useEvento } from '../eventos/consultas'
import { noMinisterio } from '../eventos/noMinisterio'
import { VazioComSol } from '../inscricoes/VazioComSol'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useEstaOnline, useOffline, usePacoteDoEvento } from '../offline/ProvedorOffline'
import { useAoVivoLocal } from '../offline/useAoVivoLocal'
import { permissaoDoPacote } from '../offline/vistaLocal'
import { juntarNomes } from '../eventos/respostas'
import {
  calcularTempo,
  CONTROLES_POR_SITUACAO,
  motivoDaRecusa,
  type ControleDoAoVivo,
} from './tempo'
import { useAgora, useAoVivo } from './useAoVivo'

/** Rota `/evento/[eventoId]/ao-vivo`. */
export function TelaAoVivo() {
  const { comunidadeAtiva } = useSessao()
  const eventoId = parametro(useLocalSearchParams<{ eventoId: string }>().eventoId)
  if (!comunidadeAtiva || !eventoId) {
    return (
      <Tela pilha>
        <SemComunidade oQue="o ao vivo" />
      </Tela>
    )
  }
  return <AoVivo comunidadeId={comunidadeAtiva.id} eventoId={eventoId} />
}

export function AoVivo({ comunidadeId, eventoId }: { comunidadeId: string; eventoId: string }) {
  // O retrato do ao vivo não diz o ministério: o encontro diz, para o líder dele conduzir (ADR 0010).
  const evento = useEvento(comunidadeId, eventoId)
  // Sem internet o encontro não chega: a cópia do aparelho diz o ministério, e o líder dele continua
  // conduzindo "só neste aparelho" (E2), como na página do encontro offline.
  const guardado = usePacoteDoEvento(eventoId).data ?? null
  const permissao = evento.data ?? (guardado ? permissaoDoPacote(guardado.pacote) : null)
  return (
    <NoEncontro evento={permissao}>
      <AoVivoDoEncontro comunidadeId={comunidadeId} eventoId={eventoId} />
    </NoEncontro>
  )
}

function AoVivoDoEncontro({ comunidadeId, eventoId }: { comunidadeId: string; eventoId: string }) {
  const { t } = useIdioma()
  const { retrato, conexao, comandar, passarAVez } = useAoVivo(comunidadeId, eventoId)
  const online = useEstaOnline()
  const local = useAoVivoLocal(eventoId, retrato.data ?? null)
  const semRede =
    !online ||
    (retrato.isPending && retrato.fetchStatus === 'paused') ||
    retrato.error instanceof SemConexao
  // Sem conexão: o andamento conhecido + os comandos deste aparelho ("só neste aparelho").
  if (semRede && local.retrato) {
    return (
      <Painel
        r={local.retrato}
        conexao="so_neste_aparelho"
        comandar={(comando) => {
          if (comando !== 'assumir' && comando !== 'liberar') local.comandar(comando)
        }}
        enviando={local.enviando}
        erro={local.erro}
        eventoId={eventoId}
      />
    )
  }
  if (semRede) return <SemPacote eventoId={eventoId} />
  if (retrato.isPending) {
    return (
      <Tela pilha titulo={t('Ao vivo')}>
        <Esqueleto rotulo={t('Carregando o andamento')}>
          <EsqueletoDoMomento />
          <LinhaDeEsqueleto altura={56} />
          <LinhaDeEsqueleto altura={56} />
        </Esqueleto>
      </Tela>
    )
  }
  if (retrato.error) {
    return (
      <Tela pilha titulo={t('Ao vivo')}>
        <ErroDaTela
          erro={retrato.error}
          titulo={t('Não deu para conectar.')}
          aoTentarDeNovo={() => void retrato.refetch()}
        />
      </Tela>
    )
  }
  return (
    <Painel
      r={retrato.data}
      conexao={conexao}
      comandar={(comando, forcar) => comandar.mutate({ comando, ...(forcar ? { forcar } : {}) })}
      enviando={comandar.isPending ? (comandar.variables?.comando ?? null) : null}
      erro={
        comandar.error && !(ehErroDaApi(comandar.error) && comandar.error.atual)
          ? comandar.error
          : null
      }
      eventoId={eventoId}
      passarAVez={{
        executar: (etapaId) => passarAVez.mutate(etapaId),
        enviando: passarAVez.isPending,
        erro:
          passarAVez.error && !(ehErroDaApi(passarAVez.error) && passarAVez.error.atual)
            ? passarAVez.error
            : null,
      }}
    />
  )
}

/** Sem internet e sem o encontro baixado: não há andamento para mostrar nem para conduzir. */
function SemPacote({ eventoId }: { eventoId: string }) {
  const { t } = useIdioma()
  const offline = useOffline()
  const baixar = useMutation({
    mutationFn: () => offline.prepararEvento(eventoId),
    networkMode: 'always',
  })
  return (
    <Tela
      pilha
      titulo={t('Ao vivo')}
      acoes={<Chip situacao="aguardando" texto={t('Sem conexão')} icone="semConexao" />}
    >
      <VazioComSol
        titulo={t('Sem internet e sem o encontro no aparelho.')}
        descricao={t('Para conduzir sem internet, baixe o encontro antes. Faça isso com Wi-Fi.')}
        acao={{
          titulo: baixar.isPending ? t('Baixando...') : t('Baixar o encontro'),
          icone: 'baixar',
          aoPressionar: () => {
            if (offline.online && offline.disponivel) baixar.mutate()
          },
        }}
      />
      {!offline.online ? (
        <Texto variante="legenda" cor="textoSuave">
          {t('Baixar exige conexão com a internet.')}
        </Texto>
      ) : null}
      {!offline.disponivel ? (
        <Aviso tipo="info" titulo={t('Só no app do celular')}>
          {offline.motivoIndisponivel ?? t('Nada fica guardado neste aparelho.')}
        </Aviso>
      ) : null}
      {baixar.error ? (
        <Aviso tipo="erro" titulo={t('Não deu certo')} anunciar>
          {mensagemDoErro(baixar.error)}
        </Aviso>
      ) : null}
    </Tela>
  )
}

/**
 * Tela acesa enquanto alguém conduz ou acompanha (a tela ao vivo fica parada na mão ou no
 * púlpito). Sai do ar sozinho ao encerrar ou ao fechar a tela.
 */
function ManterTelaAcesa() {
  useKeepAwake('uj-ao-vivo')
  return null
}

interface PropsDoPainel {
  /** `recebidoEm` vem do `useAoVivo`; sem ele, usa o relógio do aparelho. */
  r: RetratoAoVivo & { recebidoEm?: number }
  /** `so_neste_aparelho`: sem conexão, comandos guardados como proposta (F13). */
  conexao: 'ao_vivo' | 'reconectando' | 'so_neste_aparelho'
  comandar: (comando: ComandoDoAoVivo, forcar?: boolean) => void
  enviando: ComandoDoAoVivo | null
  erro: unknown
  eventoId: string
  /** "Comecei agora" e "Terminei" de quem conduz a etapa (D131); só com internet. */
  passarAVez?: { executar: (etapaId: string) => void; enviando: boolean; erro: unknown }
}

/** Só aparece quando a conexão não está normal: "Conectado" o tempo todo era ruído (D98). */
const CHIP_DA_CONEXAO = {
  reconectando: { texto: paraTraduzir('Reconectando'), tom: 'alerta', icone: 'sincronizar' },
  so_neste_aparelho: { texto: paraTraduzir('Sem conexão'), tom: 'alerta', icone: 'semConexao' },
} as const

/** O sol do ao vivo, entre o voltar e o cartão (como no Marcado do Novo): sobe, não cobre nada. */
const LADO_DO_SOL = 96

/**
 * Ao vivo na versão C (D131): "Acontecendo agora", o sol e um cartão de vidro com a etapa de agora,
 * o cronômetro andando de segundo em segundo e a barra do tempo dela. Embaixo, "Depois" com a
 * próxima etapa e quem conduz. O cartão muda com quem olha:
 *
 * - quem organiza vê quem recebe o aviso da vez (e quando recebeu) e o botão que nomeia a próxima
 *   etapa ("Passar para Louvor"); na última, "Encerrar o encontro";
 * - quem conduz a etapa seguinte vê "A próxima etapa é sua", depois "Prepare-se", o tempo até a vez
 *   e "Comecei agora";
 * - quem conduz a etapa de agora vê "Você conduz agora", o tempo dela e "Terminei".
 *
 * Voltar uma etapa, pausar, assumir, liberar e encerrar antes do fim ficam em "Mais ações". O
 * cronômetro não é região viva (seria lido a cada segundo); a troca de etapa, sim, é anunciada.
 */
function Painel({ r, conexao, comandar, enviando, erro, eventoId, passarAVez }: PropsDoPainel) {
  const { t, idioma } = useIdioma()
  const pode = usePode()
  const { comunidadeAtiva } = useSessao()
  // O mesmo encontro que a rota já carregou (vem do cache; sem internet, a cópia do aparelho): o
  // próximo nasce no ministério dele.
  const doPacote = usePacoteDoEvento(eventoId).data ?? null
  const ministerio =
    useEvento(comunidadeAtiva?.id ?? null, eventoId).data?.ministerio ??
    (doPacote ? permissaoDoPacote(doPacote.pacote)?.ministerio : null) ??
    null
  const fuso = useFusoDaComunidade()
  const agora = useAgora()
  const segundosDoDesfazer = useSegundosDoDesfazer()
  const [menu, setMenu] = useState(false)
  // "Encerrar" aparece feito na hora; o envio só sai depois da contagem do Desfazer.
  const [encerrando, setEncerrando] = useState(false)
  // Relógio do aparelho corrigido pelo do servidor (o que vale é o andamento compartilhado).
  const desvioMs = r.recebidoEm === undefined ? 0 : Date.parse(r.agora) - r.recebidoEm
  const agoraNoServidor = agora + desvioMs
  const tempo = calcularTempo(r, agoraNoServidor)
  const conduz = pode('ao_vivo', 'conduzir')
  const local = conexao === 'so_neste_aparelho'
  const outroConduz = !local && r.condutor !== null && !r.souCondutor
  const controles = CONTROLES_POR_SITUACAO[r.situacao]
  const encerrado = r.situacao === 'encerrado' || (encerrando && !erro)

  // Avisa o leitor de tela quando a etapa muda (o resto da tela não é lido sozinho).
  const tituloAtual = tempo.atual?.titulo
  useAnunciar(
    tituloAtual && !encerrado
      ? t('Agora: {{etapa}}', { etapa: tituloAtual })
      : encerrado
        ? t('Encontro encerrado')
        : null,
  )
  // Perder e recuperar a conexão muda o que a tela mostra: o leitor de tela fica sabendo.
  useAnunciar(
    conexao === 'ao_vivo'
      ? t('Conexão de volta. Atualizando em tempo real.')
      : local
        ? t('Sem conexão. Você pode continuar. As mudanças vão quando a internet voltar.')
        : t('Sem conexão. Tentando de novo.'),
    { soMudancas: true },
  )

  function encerrar() {
    setEncerrando(true)
    mostrarDesfazer({
      texto: t('Encerrando o ao vivo para quem acompanha.'),
      aoDesfazer: () => setEncerrando(false),
      aoConfirmar: () => comandar('encerrar'),
    })
  }

  function executar(controle: ControleDoAoVivo) {
    if (controle === 'encerrar') {
      encerrar()
      return
    }
    comandar(controle)
  }

  async function assumir() {
    const ok = await confirmar({
      titulo: t('Assumir a condução?'),
      mensagem: outroConduz
        ? r.condutor?.nome
          ? t(
              '{{nome}} está conduzindo agora. Ao assumir, os comandos passam a ser seus e a troca fica registrada.',
              { nome: r.condutor.nome },
            )
          : t(
              'Outra pessoa está conduzindo agora. Ao assumir, os comandos passam a ser seus e a troca fica registrada.',
            )
        : t('Os comandos passam a ser seus. Só uma pessoa conduz por vez.'),
      confirmar: t('Assumir a condução'),
    })
    if (ok) comandar('assumir', outroConduz)
  }

  async function liberar() {
    const ok = await confirmar({
      titulo: t('Liberar a condução?'),
      mensagem: t('O andamento continua; outra pessoa da organização pode assumir.'),
      confirmar: t('Liberar'),
    })
    if (ok) comandar('liberar')
  }

  const recusa = (c: ControleDoAoVivo) =>
    outroConduz
      ? t('Outra pessoa está conduzindo. Assuma a condução para mudar o andamento.')
      : controles.includes(c)
        ? motivoDaRecusa(r, c, idioma)
        : t('Disponível com o encontro em andamento.')

  const ultima = tempo.indiceAtual === tempo.total - 1
  const emCurso = !encerrado && (r.situacao === 'em_andamento' || r.situacao === 'pausado')

  const acoesDoMenu = conduz
    ? [
        emCurso &&
          r.situacao === 'em_andamento' &&
          !outroConduz && {
            titulo: t('Etapa anterior'),
            icone: 'etapaAnterior' as const,
            descricao: t('Voltar uma etapa'),
            motivo: recusa('voltar'),
            aoPressionar: () => executar('voltar'),
          },
        emCurso &&
          r.situacao === 'em_andamento' &&
          !outroConduz && {
            titulo: t('Pausar'),
            icone: 'pausar' as const,
            descricao: t('O cronômetro para até você retomar'),
            motivo: recusa('pausar'),
            aoPressionar: () => executar('pausar'),
          },
        !local &&
          !r.souCondutor &&
          !encerrado && {
            titulo: t('Assumir a condução'),
            icone: 'trocar' as const,
            descricao: outroConduz
              ? r.condutor?.nome
                ? t('{{nome}} está conduzindo agora', { nome: r.condutor.nome })
                : t('Outra pessoa está conduzindo agora')
              : t('Os comandos passam a ser seus'),
            aoPressionar: () => void assumir(),
          },
        !local &&
          r.souCondutor &&
          !encerrado && {
            titulo: t('Liberar a condução'),
            icone: 'sair' as const,
            aoPressionar: () => void liberar(),
          },
        controles.includes('encerrar') &&
          !encerrado &&
          !ultima && {
            titulo: t('Encerrar o ao vivo'),
            icone: 'encerrar' as const,
            destrutiva: true,
            descricao: t('Avisa quem acompanha. {{desfazer}}', {
              desfazer: frasePraDesfazer(segundosDoDesfazer, t),
            }),
            motivo: outroConduz ? recusa('encerrar') : null,
            aoPressionar: () => executar('encerrar'),
          },
      ]
    : []
  const temMenu = acoesDoMenu.some(Boolean)

  const chip = conexao === 'ao_vivo' ? null : CHIP_DA_CONEXAO[conexao]
  const cabecalho =
    chip || temMenu ? (
      <>
        {chip ? <Chip texto={t(chip.texto)} tom={chip.tom} icone={chip.icone} /> : null}
        {temMenu ? (
          <BotaoIcone
            icone="maisAcoes"
            texto={t('Mais')}
            rotulo={t('Mais ações')}
            aoPressionar={() => setMenu(true)}
          />
        ) : null}
      </>
    ) : undefined

  const roteiroVazio = r.etapas.length === 0
  const etiqueta = encerrado
    ? t('Encerrado')
    : r.situacao === 'nao_iniciado'
      ? t('Ainda não começou')
      : r.situacao === 'pausado'
        ? t('Pausado')
        : t('Acontecendo agora')

  // Quem conduz a etapa de agora ou a seguinte, e não organiza: o cartão fala com ela (D131).
  const atual = tempo.atual
  const proxima = r.situacao === 'nao_iniciado' ? null : tempo.proxima
  const comInternet = conexao === 'ao_vivo' && passarAVez !== undefined
  const minhaAgora = !conduz && emCurso && atual?.minha === true
  const minhaProxima = !conduz && emCurso && !minhaAgora && proxima?.minha === true

  return (
    <Tela pilha {...(cabecalho ? { acoes: cabecalho } : {})}>
      {!encerrado ? <ManterTelaAcesa /> : null}

      {local ? (
        <Aviso tipo="alerta" titulo={t('Sem internet')}>
          {conduz
            ? t('Você pode continuar. As mudanças vão quando a internet voltar.')
            : t(
                'Este é o andamento da última sincronização. Ele volta a se atualizar quando a internet voltar.',
              )}
        </Aviso>
      ) : null}
      {erro ? <AvisoDeFalha erro={erro} titulo={t('O comando não foi')} /> : null}
      {passarAVez?.erro ? (
        <AvisoDeFalha erro={passarAVez.erro} titulo={t('Não deu para marcar a sua vez')} />
      ) : null}

      {roteiroVazio ? (
        <VazioComSol
          titulo={t('Este encontro não tem roteiro.')}
          descricao={t('Monte o roteiro para conduzir etapa por etapa.')}
          {...(pode('etapa', 'gerenciar')
            ? {
                acao: {
                  titulo: t('Montar o roteiro'),
                  aoPressionar: () =>
                    router.push({ pathname: '/evento/[eventoId]', params: { eventoId } }),
                },
              }
            : {})}
        />
      ) : (
        <>
          <Texto variante="sobrancelha" cor="quando" accessibilityRole="header">
            {etiqueta}
          </Texto>
          <View style={{ alignItems: 'center', paddingVertical: ESPACO.e16 }}>
            <Sol pose="radiante" de="nascendo" lado={LADO_DO_SOL} />
          </View>

          <EntradaEmCascata ordem={1}>
            <Cartao material="vidro">
              {encerrado ? (
                <CartaoEncerrado
                  tempo={tempo}
                  marcarProximo={
                    conduz && pode('evento', 'criar')
                      ? () => router.push(noMinisterio('/evento/novo', ministerio?.id))
                      : null
                  }
                />
              ) : r.situacao === 'nao_iniciado' ? (
                <CartaoAntesDeComecar
                  r={r}
                  tempo={tempo}
                  fuso={fuso}
                  botao={
                    conduz ? (
                      <BotaoDoControle
                        titulo={t('Iniciar o encontro')}
                        controle="iniciar"
                        recusa={recusa}
                        enviando={enviando}
                        executar={executar}
                      />
                    ) : null
                  }
                />
              ) : minhaProxima && proxima ? (
                <CartaoDaMinhaVez
                  proxima={proxima}
                  tempo={tempo}
                  fuso={fuso}
                  agoraMs={agoraNoServidor}
                  avisoMin={r.avisoDaVezMin ?? AVISO_DA_VEZ_PADRAO_MIN}
                  botao={
                    comInternet && r.situacao === 'em_andamento' ? (
                      <Botao
                        titulo={t('Comecei agora')}
                        tamanho="alto"
                        larguraTotal
                        carregando={passarAVez.enviando}
                        aoPressionar={() => passarAVez.executar(atual!.id)}
                      />
                    ) : null
                  }
                />
              ) : atual ? (
                <CartaoDaEtapa
                  r={r}
                  atual={atual}
                  proxima={proxima}
                  tempo={tempo}
                  minha={minhaAgora}
                  mostrarAviso={conduz}
                  botao={
                    minhaAgora ? (
                      comInternet && proxima && r.situacao === 'em_andamento' ? (
                        <Botao
                          titulo={t('Terminei')}
                          tamanho="alto"
                          larguraTotal
                          carregando={passarAVez.enviando}
                          aoPressionar={() => passarAVez.executar(atual.id)}
                        />
                      ) : null
                    ) : !conduz ? null : outroConduz ? (
                      <View style={{ gap: ESPACO.e8 }}>
                        <Texto variante="corpo">
                          {r.condutor?.nome
                            ? t('{{nome}} está conduzindo. Você está acompanhando.', {
                                nome: r.condutor.nome,
                              })
                            : t('Outra pessoa está conduzindo. Você está acompanhando.')}
                        </Texto>
                        <Botao
                          titulo={t('Assumir a condução')}
                          variante="secundario"
                          larguraTotal
                          carregando={enviando === 'assumir'}
                          aoPressionar={() => void assumir()}
                        />
                      </View>
                    ) : r.situacao === 'pausado' ? (
                      <BotaoDoControle
                        titulo={t('Retomar')}
                        controle="retomar"
                        recusa={recusa}
                        enviando={enviando}
                        executar={executar}
                      />
                    ) : ultima ? (
                      <BotaoDoControle
                        titulo={t('Encerrar o encontro')}
                        controle="encerrar"
                        recusa={recusa}
                        enviando={enviando}
                        executar={executar}
                      />
                    ) : (
                      <BotaoDoControle
                        titulo={t('Passar para {{etapa}}', { etapa: proxima?.titulo ?? '' })}
                        controle="avancar"
                        recusa={recusa}
                        enviando={enviando}
                        executar={executar}
                      />
                    )
                  }
                />
              ) : null}
            </Cartao>
          </EntradaEmCascata>

          {emCurso && atual ? (
            <EntradaEmCascata ordem={2}>
              {minhaProxima ? (
                <CartaoDoLado
                  etiqueta={t('Agora')}
                  titulo={t('{{etapa}}, desde as {{hora}}', {
                    etapa: atual.titulo,
                    hora: formatarHora(r.etapaIniciadaEm ?? atual.inicioPrevisto, fuso),
                  })}
                  quem={quemConduz(atual, idioma)}
                />
              ) : proxima ? (
                <CartaoDoLado
                  etiqueta={t('Depois')}
                  titulo={t('{{etapa}}, às {{hora}}', {
                    etapa: proxima.titulo,
                    hora: horaPrevistaDaSeguinte(tempo, agoraNoServidor, fuso),
                  })}
                  quem={quemConduz(proxima, idioma)}
                />
              ) : (
                <CartaoDoLado
                  titulo={t('É a última etapa')}
                  quem={null}
                  descricao={t('O encontro termina às {{hora}}', {
                    hora: horaPrevistaDaSeguinte(tempo, agoraNoServidor, fuso),
                  })}
                />
              )}
            </EntradaEmCascata>
          ) : null}
        </>
      )}

      <MenuDeAcoes
        aberto={menu}
        titulo={t('Mais ações')}
        aoFechar={() => setMenu(false)}
        acoes={acoesDoMenu}
      />
    </Tela>
  )
}

/** Sem a escolha do roteiro (encontro antigo, cópia do aparelho): o padrão da migração 0055. */
const AVISO_DA_VEZ_PADRAO_MIN = 2

/** "Bruno e Mateus", com o nome de fora do app junto; nulo sem ninguém. */
function quemConduz(e: EtapaAoVivo, idioma: Idioma): string | null {
  const nomes = [...(e.pessoas ?? []), ...(e.deFora ? [e.deFora] : [])]
  return nomes.length ? juntarNomes(nomes, idioma) : null
}

/** A hora em que a etapa de agora acaba, pelo andamento real (não pela agenda do papel). */
function horaPrevistaDaSeguinte(
  tempo: ReturnType<typeof calcularTempo>,
  agoraMs: number,
  fuso: string,
): string {
  const resta = Math.max(0, tempo.restanteMs ?? 0)
  return formatarHora(new Date(agoraMs + resta).toISOString(), fuso)
}

/** O número grande do cartão, sem região viva; a fala diz o que ele significa. */
function Cronometro({ ms, falado }: { ms: number; falado: string }) {
  return (
    <View accessible accessibilityLabel={falado} style={{ minHeight: TIPO.cronometro.altura }}>
      <Texto variante="cronometro" accessibilityRole="text" adjustsFontSizeToFit numberOfLines={1}>
        {`${ms < 0 ? '+' : ''}${formatarCronometro(Math.abs(ms))}`}
      </Texto>
    </View>
  )
}

/** A barra do tempo da etapa: enche até o fim previsto e para cheia quando passa. */
function BarraDoTempo({ tempo }: { tempo: ReturnType<typeof calcularTempo> }) {
  const { t } = useIdioma()
  const previsto = (tempo.atual?.duracaoMin ?? 0) * 60_000
  const fracao = previsto > 0 ? Math.min(1, tempo.decorridoMs / previsto) : 0
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <BarraDeProgresso
        fracao={fracao}
        rotulo={t('Tempo da etapa')}
        cor="primaria"
        trilho="tonal"
      />
    </View>
  )
}

function CartaoDaEtapa({
  r,
  atual,
  proxima,
  tempo,
  minha,
  mostrarAviso,
  botao,
}: {
  r: RetratoAoVivo
  atual: EtapaAoVivo
  proxima: EtapaAoVivo | null
  tempo: ReturnType<typeof calcularTempo>
  minha: boolean
  mostrarAviso: boolean
  botao: ReactNode
}) {
  const { t, idioma } = useIdioma()
  const restante = tempo.restanteMs ?? 0
  const passou = restante < 0
  const duracao = formatarDuracao(atual.duracaoMin)
  const quem = quemConduz(atual, idioma)
  const falado = passou
    ? t('Passou {{passou}} do tempo da etapa.', { passou: falarCronometro(-restante, idioma) })
    : t('Faltam {{falta}} para acabar a etapa.', { falta: falarCronometro(restante, idioma) })
  // Quem recebe o aviso da vez: só gente do app (quem é "de fora" não tem celular no app).
  const avisaveis = proxima?.pessoas ?? []
  const minutos = r.avisoDaVezMin ?? AVISO_DA_VEZ_PADRAO_MIN
  const avisou = restante <= minutos * 60_000
  return (
    <View style={{ gap: ESPACO.e8 }}>
      {minha ? (
        passou ? (
          <Chip tom="alerta" icone="relogio" texto={t('Passou do tempo')} />
        ) : (
          <Chip tom="sucesso" icone="check" texto={t('Você conduz agora')} />
        )
      ) : (
        <Texto variante="apoio" cor="textoSuave">
          {quem
            ? t('Etapa {{n}} de {{total}}, com {{quem}}', {
                n: tempo.indiceAtual + 1,
                total: tempo.total,
                quem,
              })
            : t('Etapa {{n}} de {{total}}', { n: tempo.indiceAtual + 1, total: tempo.total })}
        </Texto>
      )}
      <Texto variante="tituloMomento" accessibilityRole="header">
        {atual.titulo}
      </Texto>
      <Cronometro ms={restante} falado={falado} />
      {r.situacao === 'pausado' ? (
        <Chip tom="alerta" icone="pausar" texto={t('Pausado')} />
      ) : passou && !minha ? (
        <Chip
          tom="alerta"
          icone="relogio"
          texto={t('Passou do tempo, de {{duracao}}', { duracao })}
        />
      ) : (
        <Texto variante="apoio" cor="textoSuave">
          {minha
            ? passou
              ? t('além dos {{duracao}}', { duracao })
              : t('do seu tempo, de {{duracao}}', { duracao })
            : t('para acabar, de {{duracao}}', { duracao })}
        </Texto>
      )}
      <BarraDoTempo tempo={tempo} />
      {mostrarAviso && proxima && avisaveis.length > 0 && r.situacao === 'em_andamento' ? (
        avisou ? (
          <Chip
            tom="sucesso"
            icone="check"
            texto={
              avisaveis.length > 1
                ? t('{{nomes}} receberam o aviso', { nomes: juntarNomes(avisaveis, idioma) })
                : t('{{nomes}} recebeu o aviso', { nomes: juntarNomes(avisaveis, idioma) })
            }
          />
        ) : (
          <Chip
            tom="neutro"
            icone="relogio"
            texto={
              avisaveis.length > 1
                ? t('{{nomes}} recebem o aviso {{n}} min antes', {
                    nomes: juntarNomes(avisaveis, idioma),
                    n: minutos,
                  })
                : t('{{nomes}} recebe o aviso {{n}} min antes', {
                    nomes: juntarNomes(avisaveis, idioma),
                    n: minutos,
                  })
            }
          />
        )
      ) : null}
      {botao ? <View style={{ marginTop: ESPACO.e12 }}>{botao}</View> : null}
    </View>
  )
}

/** Quem conduz a etapa seguinte: o tempo até a vez dela, "Prepare-se" no aviso, "Comecei agora". */
function CartaoDaMinhaVez({
  proxima,
  tempo,
  fuso,
  agoraMs,
  avisoMin,
  botao,
}: {
  proxima: EtapaAoVivo
  tempo: ReturnType<typeof calcularTempo>
  fuso: string
  agoraMs: number
  avisoMin: number
  botao: ReactNode
}) {
  const { t, idioma } = useIdioma()
  const restante = tempo.restanteMs ?? 0
  const passou = restante < 0
  const avisou = restante <= avisoMin * 60_000
  const falado = passou
    ? t('Já é a sua vez. A etapa anterior passou {{passou}} do tempo.', {
        passou: falarCronometro(-restante, idioma),
      })
    : t('Faltam {{falta}} para a sua vez.', { falta: falarCronometro(restante, idioma) })
  return (
    <View style={{ gap: ESPACO.e8 }}>
      {passou ? (
        <Chip tom="alerta" icone="relogio" texto={t('Já é a sua vez')} />
      ) : avisou ? (
        <Chip tom="quente" icone="relogio" texto={t('Prepare-se')} />
      ) : (
        <Chip tom="info" icone="relogio" texto={t('A próxima etapa é sua')} />
      )}
      <Texto variante="tituloMomento" accessibilityRole="header">
        {proxima.titulo}
      </Texto>
      <Cronometro ms={restante} falado={falado} />
      <Texto variante="apoio" cor="textoSuave">
        {passou
          ? t('A etapa anterior passou do tempo')
          : t('para a sua vez, às {{hora}}', {
              hora: horaPrevistaDaSeguinte(tempo, agoraMs, fuso),
            })}
      </Texto>
      <BarraDoTempo tempo={tempo} />
      {botao ? <View style={{ marginTop: ESPACO.e12 }}>{botao}</View> : null}
    </View>
  )
}

function CartaoAntesDeComecar({
  r,
  tempo,
  fuso,
  botao,
}: {
  r: RetratoAoVivo
  tempo: ReturnType<typeof calcularTempo>
  fuso: string
  botao: ReactNode
}) {
  const { t } = useIdioma()
  const primeira = r.etapas[0]
  return (
    <View style={{ gap: ESPACO.e8 }}>
      <Texto variante="tituloMomento" accessibilityRole="header">
        {t('Previsto: {{hora}}', { hora: formatarHora(r.evento.inicio, fuso) })}
      </Texto>
      {primeira ? (
        <Texto variante="apoio" cor="textoSuave">
          {t('Começa com {{etapa}}', { etapa: primeira.titulo })}
        </Texto>
      ) : null}
      {tempo.atrasoParaComecarMin > 0 ? (
        <Chip
          tom="alerta"
          icone="relogio"
          texto={t('{{n}} min além do horário previsto', { n: tempo.atrasoParaComecarMin })}
        />
      ) : null}
      {botao ? <View style={{ marginTop: ESPACO.e12 }}>{botao}</View> : null}
    </View>
  )
}

function CartaoEncerrado({
  tempo,
  marcarProximo,
}: {
  tempo: ReturnType<typeof calcularTempo>
  marcarProximo: (() => void) | null
}) {
  const { t } = useIdioma()
  return (
    <View style={{ gap: ESPACO.e8 }}>
      <Texto variante="tituloMomento" accessibilityRole="header">
        {t('Encontro encerrado.')}
      </Texto>
      <Texto variante="apoio" cor="textoSuave">
        {t('{{concluidas}} de {{total}} etapas concluídas', {
          concluidas: tempo.concluidas,
          total: tempo.total,
        })}
      </Texto>
      {marcarProximo ? (
        <View style={{ marginTop: ESPACO.e12 }}>
          <Botao
            titulo={t('Marcar o próximo encontro')}
            tamanho="alto"
            larguraTotal
            aoPressionar={marcarProximo}
          />
        </View>
      ) : null}
    </View>
  )
}

/** "Depois" (ou "Agora", para quem conduz a seguinte): a outra etapa, quieta, embaixo do cartão. */
function CartaoDoLado({
  etiqueta,
  titulo,
  quem,
  descricao,
}: {
  etiqueta?: string
  titulo: string
  quem: string | null
  descricao?: string
}) {
  const { t } = useIdioma()
  return (
    <Cartao>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e12 }}>
        {etiqueta ? <Chip tom="neutro" texto={etiqueta} /> : null}
        <View style={{ flex: 1, gap: ESPACO.e4 }}>
          <Texto variante="corpo" peso="forte">
            {titulo}
          </Texto>
          {quem ? (
            <Texto variante="apoio" cor="textoSuave">
              {t('Com {{quem}}', { quem })}
            </Texto>
          ) : null}
          {descricao ? (
            <Texto variante="apoio" cor="textoSuave">
              {descricao}
            </Texto>
          ) : null}
        </View>
      </View>
    </Cartao>
  )
}

/** O primário do cartão: alto (56), largura toda; o texto pode ir a duas linhas. */
function BotaoDoControle({
  titulo,
  controle,
  recusa,
  enviando,
  executar,
}: {
  titulo: string
  controle: ControleDoAoVivo
  recusa: (c: ControleDoAoVivo) => string | null
  enviando: ComandoDoAoVivo | null
  executar: (c: ControleDoAoVivo) => void
}) {
  const motivo = recusa(controle)
  const carregando = enviando === controle
  return (
    <Botao
      titulo={titulo}
      tamanho="alto"
      larguraTotal
      carregando={carregando}
      // Outro comando a caminho também trava este: nada sai duas vezes.
      desabilitado={motivo !== null || (enviando !== null && !carregando)}
      {...(motivo ? { dica: motivo } : {})}
      aoPressionar={() => executar(controle)}
    />
  )
}
