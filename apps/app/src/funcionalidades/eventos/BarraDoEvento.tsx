import { useMutation } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'

import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import { podeGerenciarSerie } from '@/servicos/contratoDasPontas'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao, EmPar } from '@/ui/Botao'
import { type AcaoDoMenu, MenuDeAcoes } from '@/ui/FolhaNaTela'
import type { NomeDoIcone } from '@/ui/Icone'
import { useTravaDeEnvio } from '@/ui/navegacao'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'

import { useOrganizaAComunidade, usePode } from '../comunidade/permissoes'
import { textoDoPreparo } from '../offline/formatos'
import { useOffline, usePacoteDoEvento } from '../offline/ProvedorOffline'
import { naComunidade, useInvalidarEventos } from './consultas'
import { pessoasDistintas } from './Convocacao'
import { noMinisterio } from './noMinisterio'
import { acoesDeStatus, dataJaPassou, faseDoEncontro, pedeInscricao, podeIrAoVivo } from './regras'
import type { LembreteDoEncontro } from './useLembrete'

export interface AcaoPrincipal {
  titulo: string
  icone?: NomeDoIcone
  aoPressionar: () => void
  carregando: boolean
  desabilitado?: boolean
  /** Por que está desabilitado, em palavras (o botão desabilitado sempre diz o motivo). */
  motivo?: string
}

interface Opcoes {
  evento: DetalheDoEvento
  comunidadeId: string
  /** Para onde ir depois de excluir (na tela própria, voltar; no painel, fechar o painel). */
  aoSair: () => void
  /** O lembrete a quem não respondeu: é o primário do encontro publicado que ainda vai acontecer. */
  lembrete: LembreteDoEncontro
  /**
   * O cartão da aba "Escala" já mostra "Lembrar os N" na tela: a barra não repete o botão
   * (pedido do dono, 30/11/2026, sem redundância).
   */
  lembreteNaTela?: boolean
  /** Compartilhar o encontro (rascunho e adiado; publicado, o botão do topo já faz isso). */
  aoCompartilhar: () => void
  /** Há algo digitado e não salvo ali: publicar agora publicaria a versão antiga (e avisaria todos). */
  edicaoSuja?: boolean
}

/** "Publicado. 9 pessoas foram avisadas." (ou a frase honesta de quando não há ninguém a avisar). */
export function textoDePublicado(avisadas: number, t: Traduzir = traduzirAgora): string {
  if (avisadas === 0) {
    return t(
      'Publicado. O encontro já aparece para a comunidade. Ninguém foi convocado ainda, então ninguém recebeu aviso.',
    )
  }
  return t('Publicado. {{n}} pessoa foi avisada.', {
    n: avisadas,
    plural: 'Publicado. {{n}} pessoas foram avisadas.',
  })
}

/**
 * Ações sobre o encontro (D69, 3.4): um primário que depende da hora ("Publicar e avisar 11
 * pessoas" no rascunho, "Lembrar os 2", "Marcar quem chegou", "Conduzir ao vivo", "Marcar o próximo
 * encontro") e o menu "Mais" em grupos. Publicar não pergunta "tem certeza?" e não espera: publica
 * na hora e avisa as pessoas (D81); quem quiser voltar atrás usa "Cancelar ou adiar". Cada ação só
 * aparece se o papel permite (matriz de `@uj/dominio`) e se a transição de situação é válida. A API confere de novo.
 */
export function useAcoesDoEvento({
  evento,
  comunidadeId,
  aoSair,
  lembrete,
  lembreteNaTela = false,
  aoCompartilhar,
  edicaoSuja = false,
}: Opcoes) {
  const { t } = useIdioma()
  const pode = usePode()
  const organizaAComunidade = useOrganizaAComunidade()
  const invalidar = useInvalidarEventos(comunidadeId)
  const offline = useOffline()
  const guardado = usePacoteDoEvento(evento.id).data ?? null
  const travaDoModelo = useTravaDeEnvio()
  const [menuAberto, setMenuAberto] = useState(false)
  // Depois de publicar: a frase que diz o que aconteceu, na própria tela, até a pessoa sair.
  const [mensagemFinal, setMensagemFinal] = useState<string | null>(null)
  const base = `${naComunidade(comunidadeId)}/eventos/${evento.id}`
  const acoes = acoesDeStatus(evento.status)
  const params = { eventoId: evento.id }
  const fase = faseDoEncontro(evento)
  const avisaria = pessoasDistintas(evento.atribuicoes)

  // Publicar é na hora (D81): sem contagem, o botão diz "Publicando..." enquanto a resposta viaja.
  // O cabeçalho só vira "Publicado" quando o servidor confirmou e a tela recarregou.
  const publicarMutacao = useMutation({
    mutationFn: async () => {
      await api.post(`${base}/status`, { status: 'publicado' })
      await invalidar(evento.id)
    },
    // Só o aviso fixo do detalhe diz o que houve: um toast com a mesma frase era repetição
    // (pedido do dono, 30/11/2026, sem redundância).
    onSuccess: () => setMensagemFinal(textoDePublicado(avisaria, t)),
  })
  const publicando = publicarMutacao.isPending
  const encerrarMutacao = useMutation({
    mutationFn: () => api.post(`${base}/status`, { status: 'encerrado' }),
    onSuccess: async () => {
      mostrarToast({ texto: t('Encontro encerrado.') })
      await invalidar(evento.id)
    },
  })
  const excluir = useMutation({
    mutationFn: () => api.delete(base),
    onSuccess: async () => {
      mostrarToast({ texto: t('Rascunho excluído.') })
      await invalidar()
      aoSair()
    },
  })
  const salvarModelo = useMutation({
    mutationFn: () =>
      api.post(`${naComunidade(comunidadeId)}/modelos`, {
        aPartirDoEvento: evento.id,
        nome: evento.titulo.slice(0, 80),
      }),
    onSuccess: () => mostrarToast({ texto: t('Modelo salvo. Ele aparece ao criar um encontro.') }),
    // Dois toques não criam dois modelos iguais (M2); depois da resposta, pode salvar de novo.
    onSettled: travaDoModelo.soltar,
  })
  const preparar = useMutation({
    mutationFn: () => offline.prepararEvento(evento.id),
    // Baixar exige rede de verdade: sem ela, o pedido falha e a tela explica.
    networkMode: 'always',
    onSuccess: () => mostrarToast({ texto: t('Pronto para usar sem internet.') }),
  })
  const remover = useMutation({
    mutationFn: () => offline.removerPacote(evento.id),
    networkMode: 'always',
    onSuccess: () => mostrarToast({ texto: t('A cópia saiu deste aparelho.') }),
  })

  const podeEditar = pode('evento', 'editar')
  const podePublicar = pode('evento', 'publicar') && acoes.publicar
  const podeCancelarOuAdiar = pode('evento', 'cancelar_ou_adiar')
  const podeDuplicar = pode('evento', 'criar')
  const podeModelo = pode('modelo', 'gerenciar')
  const podeExcluir = pode('evento', 'excluir') && acoes.excluir
  const organiza = podeEditar || podePublicar || podeCancelarOuAdiar || podeDuplicar
  const conduz = pode('ao_vivo', 'conduzir')
  const registraPresenca = pode('presenca', 'registrar') && podeIrAoVivo(evento.status)
  const noPeriodoDoDia = fase === 'checkin' || fase === 'acontecendo'

  async function publicar() {
    setMensagemFinal(null)
    // Erro de ano: publicar uma data que já passou avisa gente à toa. Esta é a única pergunta que resta.
    if (dataJaPassou(evento.inicio)) {
      const ok = await confirmar({
        titulo: t('Esta data já passou'),
        mensagem: t(
          'O início marcado é anterior a agora: confira o dia e o ano. Publicado, ele já aparece para quem pode ver.',
        ),
        confirmar: t('Publicar mesmo assim'),
      })
      if (!ok) return
    }
    publicarMutacao.mutate()
  }

  async function encerrar() {
    const ok = await confirmar({
      titulo: t('Encerrar este encontro?'),
      mensagem: t(
        'Use quando o encontro já aconteceu. Depois de encerrado, ele não volta a ser publicado.',
      ),
      confirmar: t('Encerrar encontro'),
    })
    if (ok) encerrarMutacao.mutate()
  }

  async function pedirExclusao() {
    const ok = await confirmar({
      titulo: t('Excluir este rascunho?'),
      mensagem: t('O rascunho e tudo o que foi preparado nele são apagados. Não dá para desfazer.'),
      confirmar: t('Excluir rascunho'),
      destrutivo: true,
    })
    if (ok) excluir.mutate()
  }

  async function pedirRemocaoDaCopia() {
    const ok = await confirmar({
      titulo: t('Remover do aparelho?'),
      mensagem: t('A cópia de "{{titulo}}" sai do aparelho. Sem internet, ela deixa de abrir.', {
        titulo: evento.titulo,
      }),
      confirmar: t('Remover'),
      destrutivo: true,
    })
    if (ok) remover.mutate()
  }

  const irParaStatus = () =>
    // Sem escolha de partida: "Adiar" e "Cancelar" aparecem lado a lado, e a pessoa decide (D74).
    router.push({ pathname: '/evento/[eventoId]/status', params: { eventoId: evento.id } })
  const abrirAoVivo = () => router.push({ pathname: '/evento/[eventoId]/ao-vivo', params })
  const abrirCheckin = () => router.push({ pathname: '/evento/[eventoId]/checkin', params })
  // O próximo nasce no mesmo ministério deste (a pessoa troca lá se quiser).
  const marcarOProximo = () => router.push(noMinisterio('/evento/novo', evento.ministerio?.id))

  const checkinPossivel = registraPresenca && (fase === 'checkin' || fase === 'acontecendo')
  const aoVivoPossivel = conduz && podeIrAoVivo(evento.status) && noPeriodoDoDia

  // O primário por estado: uma função decide o botão grande da barra.
  let primaria: AcaoPrincipal | null = null
  let secundaria: AcaoPrincipal | null = null
  if (organiza) {
    if (podePublicar) {
      primaria = {
        titulo: publicando
          ? t('Publicando...')
          : evento.status === 'adiado'
            ? t('Publicar de novo')
            : avisaria > 0
              ? t('Publicar e avisar {{n}} pessoa', {
                  n: avisaria,
                  plural: 'Publicar e avisar {{n}} pessoas',
                })
              : t('Publicar'),
        aoPressionar: () => void publicar(),
        carregando: publicando,
        // Com a edição aberta e por salvar, publicar mandaria a versão antiga e avisaria todos.
        desabilitado: publicando || edicaoSuja,
        ...(edicaoSuja ? { motivo: t('Salve ou descarte as alterações primeiro.') } : {}),
      }
    } else if (evento.status === 'publicado') {
      if (fase === 'terminou') {
        primaria = podeDuplicar
          ? {
              titulo: t('Marcar o próximo encontro'),
              aoPressionar: marcarOProximo,
              carregando: false,
            }
          : null
      } else if (fase === 'acontecendo') {
        if (aoVivoPossivel) {
          primaria = { titulo: t('Conduzir ao vivo'), aoPressionar: abrirAoVivo, carregando: false }
        }
        if (checkinPossivel) {
          const check = {
            titulo: t('Marcar quem chegou'),
            icone: 'qr' as const,
            aoPressionar: abrirCheckin,
            carregando: false,
          }
          if (primaria) secundaria = check
          else primaria = check
        }
      } else if (fase === 'checkin') {
        if (checkinPossivel) {
          primaria = {
            titulo: t('Marcar quem chegou'),
            icone: 'qr',
            aoPressionar: abrirCheckin,
            carregando: false,
          }
        }
        if (aoVivoPossivel) {
          const vivo = { titulo: t('Abrir ao vivo'), aoPressionar: abrirAoVivo, carregando: false }
          if (primaria) secundaria = vivo
          else primaria = vivo
        }
      } else if (lembrete.disponivel && !lembreteNaTela) {
        // Sem "Ver a escala" na véspera e no dia: a aba e a linha "Escala" do Resumo já levam lá
        // (pedido do dono, 30/11/2026, sem redundância). O primário cai no lembrete, se houver.
        primaria = {
          titulo:
            lembrete.estado.fase === 'esperando'
              ? lembrete.rotuloEnviando
              : lembrete.estado.fase === 'enviado'
                ? t('Lembrete enviado')
                : t('Lembrar o {{n}}', { n: lembrete.pendentes, plural: 'Lembrar os {{n}}' }),
          icone: lembrete.estado.fase === 'enviado' ? 'check' : 'sino',
          aoPressionar: lembrete.pedir,
          carregando: false,
          desabilitado: lembrete.estado.fase !== 'ocioso' || !offline.online,
          ...(!offline.online ? { motivo: t('Precisa de internet para avisar as pessoas.') } : {}),
        }
      }
    }
    // Sem "Editar" na barra: o cabeçalho "Dados do encontro" do Resumo é o único caminho, e
    // aparece sempre que editar é possível (pedido do dono, 30/11/2026, sem redundância).
  }

  const validoAte = guardado ? (offline.validoAte ?? guardado.validoAte) : null
  const doEncontro: (AcaoDoMenu | false)[] = organiza
    ? noGrupo(t('Encontro'), [
        // Sem "Editar" aqui: o cabeçalho "Dados do encontro" já está no alto do mesmo Resumo.
        podeDuplicar && {
          titulo: t('Copiar este encontro'),
          icone: 'duplicar',
          descricao: t('O roteiro e a equipe, numa data nova'),
          navega: true,
          aoPressionar: () =>
            router.push({ pathname: '/evento/igual-ao-ultimo', params: { origem: evento.id } }),
        },
        // Publicado, o "Compartilhar" do topo da tela já faz isso (pedido do dono, 30/11/2026).
        evento.status !== 'publicado' && {
          titulo: t('Compartilhar'),
          icone: 'compartilhar',
          aoPressionar: aoCompartilhar,
        },
        podeModelo && {
          titulo: t('Salvar como modelo'),
          icone: 'modelo',
          aoPressionar: () => {
            if (travaDoModelo.pegar()) salvarModelo.mutate()
          },
        },
        // C2: o líder edita a data, mas a repetição pode ser do Geral ou de outro ministério.
        !!evento.serieId &&
          podeEditar &&
          podeGerenciarSerie(evento, organizaAComunidade) && {
            titulo: t('Repetição'),
            icone: 'repetir',
            descricao: t('Este encontro se repete sozinho'),
            navega: true,
            aoPressionar: () =>
              router.push({ pathname: '/serie/[serieId]', params: { serieId: evento.serieId! } }),
          },
        conduz &&
          podeIrAoVivo(evento.status) &&
          !aoVivoPossivel && {
            titulo: t('Conduzir ao vivo'),
            icone: 'aoVivo',
            navega: true,
            aoPressionar: abrirAoVivo,
          },
        // A organização já tem a linha "Inscrições" no Resumo: um caminho só (D74).
        pode('inscricao', 'ler_lista') &&
          pedeInscricao(evento) &&
          !organiza && {
            titulo: t('Inscrições'),
            icone: 'inscricoes',
            navega: true,
            aoPressionar: () => router.push({ pathname: '/evento/[eventoId]/inscricoes', params }),
          },
        registraPresenca &&
          !checkinPossivel && {
            titulo: t('Marcar quem chegou'),
            icone: 'qr',
            navega: true,
            aoPressionar: abrirCheckin,
          },
      ])
    : []
  // Baixar e remover a cópia é de quem organiza ou conduz (D57): para os demais, só ruído.
  const doAparelho: (AcaoDoMenu | false)[] =
    offline.disponivel && (organiza || conduz)
      ? noGrupo(t('Neste aparelho'), [
          {
            titulo: guardado
              ? t('Atualizar a cópia do aparelho')
              : t('Baixar para usar sem internet'),
            icone: guardado ? 'sincronizar' : 'baixar',
            descricao:
              guardado && validoAte
                ? textoDoPreparo(guardado.baixadoEm, validoAte, t)
                : t('Roteiro, escala e tarefas, cifrados neste aparelho'),
            motivo: offline.online ? null : t('Baixar exige conexão com a internet.'),
            aoPressionar: () => {
              if (!preparar.isPending) preparar.mutate()
            },
          },
          !!guardado && {
            titulo: t('Remover do aparelho'),
            icone: 'excluir',
            aoPressionar: () => void pedirRemocaoDaCopia(),
          },
        ])
      : []
  const cuidado: (AcaoDoMenu | false)[] = organiza
    ? noGrupo(t('Cuidado'), [
        podeCancelarOuAdiar &&
          (acoes.adiar || acoes.cancelar) && {
            titulo: t('Cancelar ou adiar'),
            icone: 'cancelar',
            descricao: pedeInscricao(evento)
              ? t('Avisa quem foi convocado e quem se inscreveu')
              : t('Avisa quem foi convocado'),
            destrutiva: true,
            navega: true,
            aoPressionar: irParaStatus,
          },
        podeCancelarOuAdiar &&
          acoes.encerrar && {
            titulo: t('Encerrar'),
            icone: 'encerrar',
            descricao: t('O encontro já aconteceu'),
            aoPressionar: () => void encerrar(),
          },
        podeExcluir && {
          titulo: t('Excluir rascunho'),
          icone: 'excluir',
          destrutiva: true,
          aoPressionar: () => void pedirExclusao(),
        },
      ])
    : []
  const itens = [...doEncontro, ...doAparelho, ...cuidado]
  const temMenu = itens.some(Boolean)

  const menu = (
    <MenuDeAcoes
      aberto={menuAberto}
      titulo={t('Mais')}
      acoes={itens}
      aoFechar={() => setMenuAberto(false)}
    />
  )

  return {
    organiza,
    primaria,
    secundaria,
    /** "Marcar quem chegou" está na barra: a linha igual do Resumo sai (sem redundância). */
    checkinNaBarra:
      primaria?.aoPressionar === abrirCheckin || secundaria?.aoPressionar === abrirCheckin,
    temMenu,
    menu,
    abrirMenu: () => setMenuAberto(true),
    /**
     * As "outras coisas" do encontro, as mesmas do menu, para a aba Resumo mostrar como linhas sempre
     * visíveis, com texto (D74): quem organiza não precisa abrir um "Mais" para achar o que usa.
     */
    itens: itens.filter((i): i is AcaoDoMenu => !!i),
    publicando,
    /** "Publicando...": o que o cabeçalho diz enquanto a publicação viaja. */
    textoPublicando: publicando ? t('Publicando...') : null,
    /** "Publicado. 9 pessoas foram avisadas.": fica na tela depois de publicar. */
    mensagemFinal,
    /** Publicar não passou: a tela diz isso com o título próprio, e o botão volta para tentar de novo. */
    erroAoPublicar: publicarMutacao.error,
    erro:
      encerrarMutacao.error ??
      excluir.error ??
      salvarModelo.error ??
      preparar.error ??
      remover.error ??
      null,
  }
}

export type AcoesDoEvento = ReturnType<typeof useAcoesDoEvento>

/** Põe as ações (as válidas) num grupo com título do menu "Mais". */
function noGrupo(grupo: string, acoes: (AcaoDoMenu | false)[]): (AcaoDoMenu | false)[] {
  return acoes.map((a) => a && { ...a, grupo })
}

/**
 * Baixa o encontro sozinho quando faz sentido (D69, seção 5.10): publicado, a menos de 7 dias,
 * de quem organiza, conduz ou tem parte, e ainda sem cópia neste aparelho. Uma tentativa por
 * encontro e por abertura da tela; falhar não incomoda (o botão manual segue no "Mais"). Só
 * existe no app nativo: na web não há onde guardar, e nada acontece.
 */
export function useBaixarSozinho(evento: DetalheDoEvento, interessa: boolean) {
  const offline = useOffline()
  const guardado = usePacoteDoEvento(evento.id)
  const tentou = useRef<string | null>(null)
  const fase = faseDoEncontro(evento)
  const noPrazo = fase !== 'terminou' && evento.status === 'publicado' && prazoCurto(evento)
  const quer =
    interessa &&
    noPrazo &&
    offline.disponivel &&
    offline.online &&
    !guardado.isFetching &&
    !guardado.data
  const preparar = offline.prepararEvento
  useEffect(() => {
    if (!quer || tentou.current === evento.id) return
    tentou.current = evento.id
    preparar(evento.id).catch(() => undefined)
  }, [quer, evento.id, preparar])
}

function prazoCurto(evento: Pick<DetalheDoEvento, 'inicio'>): boolean {
  return Date.parse(evento.inicio) - Date.now() <= 7 * 86_400_000
}

/**
 * O botão como ELEMENTO (e não como componente): a `BarraDeAcao` lê `desabilitado` e `motivo` das
 * props dos filhos para escrever o motivo embaixo dos botões, e um componente no meio esconderia isso.
 */
function botaoDaBarra(acao: AcaoPrincipal, principal: boolean) {
  return (
    <Botao
      key={principal ? 'principal' : 'secundario'}
      titulo={acao.titulo}
      tamanho="grande"
      variante={principal ? 'primario' : 'secundario'}
      carregando={acao.carregando}
      {...(acao.desabilitado ? { desabilitado: true } : {})}
      {...(acao.motivo ? { motivo: acao.motivo } : {})}
      aoPressionar={acao.aoPressionar}
      {...(acao.icone ? { icone: acao.icone } : {})}
    />
  )
}

/**
 * Barra de ação do encontro (organização): o secundário (se houver) e o primário do estado, os dois
 * com `flex: 1`. Sem "Mais": o que ele escondia está nas "Outras coisas" do Resumo (D74).
 */
export function BarraDoEvento({ acoes }: { acoes: AcoesDoEvento }) {
  if (!acoes.organiza || (!acoes.primaria && !acoes.secundaria)) return null
  return (
    <BarraDeAcao solta>
      {acoes.secundaria ? botaoDaBarra(acoes.secundaria, false) : null}
      {acoes.primaria ? botaoDaBarra(acoes.primaria, true) : null}
    </BarraDeAcao>
  )
}

/** No painel da web larga (sem barra fixa): a mesma linha, no topo do detalhe. */
export function AcoesNoPainel({ acoes }: { acoes: AcoesDoEvento }) {
  if (!acoes.organiza) return null
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
      {acoes.secundaria ? (
        <View style={{ flex: 1 }}>
          <EmPar>{botaoDaBarra(acoes.secundaria, false)}</EmPar>
        </View>
      ) : null}
      {acoes.primaria ? (
        <View style={{ flex: 1 }}>
          <EmPar>{botaoDaBarra(acoes.primaria, true)}</EmPar>
        </View>
      ) : null}
    </View>
  )
}
