import { useMutation } from '@tanstack/react-query'
import type { Idioma } from '@uj/dominio'
import { ESPACO, type PoseDoSol } from '@uj/tokens'
import { router } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { View } from 'react-native'

import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import type { RetratoAoVivo } from '@/servicos/contratoDosEventos'
import { chamadasV3, type MomentoDoInicio, type ParteDoMomento } from '@/servicos/contratoV3'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { CartaoDoMomento } from '@/ui/CartaoDoMomento'
import { Texto } from '@/ui/Texto'
import { mostrarDesfazer, useDesfazerPendente } from '@/ui/ToastComDesfazer'
import { mostrarToast } from '@/ui/Toast'
import { formatarHora } from '@/utilidades/datas'

import { useTravaDeGravacao } from '../comunidade/permissoes'
import { naComunidade, useInvalidarEventos } from '../eventos/consultas'
import { funcaoNoIdioma } from '../eventos/funcaoNoIdioma'
import { falaDoMinisterio } from '../ministerios/EtiquetaDoMinisterio'
import type { TipoDeEncanto } from './encantos'
import {
  acoesDoLider,
  estaNoLouvor,
  etiquetaDoMomento,
  frasesDoQueFalta,
  momentoDoDia,
  posicaoNoDia,
  seloDoCartaoDoLider,
  semVerRepetido,
  type AcaoDoMomento,
} from './momento'
import { dataEHoraDoCartao } from './quando'
import {
  botaoComum,
  ChipsDoTopo,
  LinhaDoMotivo,
  listarNomes,
  ordenarBotoes,
  SeloDoCartao,
  textoDaPosicao,
  useDestinosDoEncontro,
} from './PecasDoCartao'

export const MOTIVO_SEM_INTERNET_PARA_AVISAR = paraTraduzir(
  'Precisa de internet para avisar as pessoas.',
)

type EstadoDoLembrete = 'nao' | 'espera' | 'enviado'
type EstadoDaPublicacao = 'nao' | 'espera' | 'feito'

interface Props {
  comunidadeId: string
  momento: MomentoDoInicio
  /** As partes da própria pessoa (quem organiza também pode servir). */
  partes: readonly ParteDoMomento[]
  semInternet: boolean
  versaoSalva: string | null
  /** O andamento ao vivo, só quando o encontro está acontecendo. */
  andamento: RetratoAoVivo | undefined
  poseDoEncanto?: PoseDoSol
  /** Pede um momento de encanto (a regra "uma vez por conta" mora em quem recebe). */
  aoEncanto: (tipo: TipoDeEncanto, texto: string) => void
  rodape?: ReactNode
  /** ADR 0010: o ministério do encontro (a etiqueta no alto do cartão). */
  ministerio?: { id: string; nome: string } | null
}

/** "Faltam: Bruno e Camila", "Falta responder: Bruno". */
function textoDeQuemFalta(
  faltam: readonly { nome: string }[],
  total: number,
  t: Traduzir,
  idioma: Idioma,
): string {
  const nomes = listarNomes(
    faltam.map((f) => f.nome),
    total,
    idioma,
  )
  return total === 1
    ? t('Falta responder: {{nomes}}', { nomes })
    : t('Faltam: {{nomes}}', { nomes })
}

function confirmados(n: number, t: Traduzir): string {
  return t('{{n}} confirmado.', { n, plural: '{{n}} confirmados.' })
}

/**
 * O cartão do momento do LÍDER (3.2 do UX, D68, D75 e D79): "o que falta resolver e qual é o
 * próximo passo do encontro", ENXUTO: a etiqueta de tempo, o título, a data e a hora numa linha,
 * UMA linha do que importa (o estado), o botão principal e UM botão secundário de verdade. O
 * alerta que o botão principal já diz ("Montar o repertório") não vira frase; o que sobra vira um
 * selo pequeno. Os botões mais caros da semana moram aqui: "Lembrar os N" (chama a API e espera
 * a janela do Desfazer, porque avisa pessoas) e "Publicar e avisar N pessoas" (na hora, D81). Sem internet,
 * o que avisa gente fica desabilitado com o motivo escrito.
 */
export function CartaoDoLider({
  comunidadeId,
  momento,
  partes,
  semInternet,
  versaoSalva,
  andamento,
  poseDoEncanto,
  aoEncanto,
  rodape,
  ministerio = null,
}: Props) {
  const { t, idioma } = useIdioma()
  const evento = momento.evento
  const lider = momento.lider
  const terminou = !evento && momento.recemTerminado !== null
  const destinos = useDestinosDoEncontro(evento ?? { id: momento.recemTerminado?.id ?? '' }, {
    toco: estaNoLouvor(partes),
    musicas: evento?.musicas ?? lider?.musicas ?? 0,
    organiza: true,
  })
  const invalidar = useInvalidarEventos(comunidadeId)
  const esperaDoToast = useDesfazerPendente()

  const [lembrete, setLembrete] = useState<EstadoDoLembrete>('nao')
  const [lembrados, setLembrados] = useState<{ nomes: string; hora: string } | null>(null)
  const [publicacao, setPublicacao] = useState<EstadoDaPublicacao>('nao')

  const lembrar = useMutation({
    mutationFn: () => chamadasV3.lembrarPendentes(comunidadeId, evento!.id),
    onSuccess: async () => {
      setLembrete('enviado')
      await invalidar(evento?.id)
    },
    onError: () => {
      setLembrete('nao')
      mostrarDesfazer({
        texto: t('Não deu para lembrar agora. Toque para tentar de novo.'),
        rotuloDoBotao: t('Tentar de novo'),
        aoConfirmar: () => undefined,
        aoDesfazer: () => pedirLembrete(),
      })
    },
  })

  const publicar = useMutation({
    mutationFn: () =>
      api.post(`${naComunidade(comunidadeId)}/eventos/${evento!.id}/status`, {
        status: 'publicado',
      }),
    onSuccess: async () => {
      setPublicacao('feito')
      aoEncanto('publicou', t('Seu primeiro encontro está no ar.'))
      const n = lider?.avisariaAoPublicar ?? 0
      mostrarToast({
        texto:
          n > 0
            ? t('Publicado. {{n}} pessoa avisada.', {
                n,
                plural: 'Publicado. {{n}} pessoas avisadas.',
              })
            : t('Publicado.'),
        tipo: 'sucesso',
      })
      await invalidar(evento?.id)
    },
    onError: () => {
      setPublicacao('nao')
      mostrarDesfazer({
        texto: t('Não deu para publicar agora. Toque para tentar de novo.'),
        rotuloDoBotao: t('Tentar de novo'),
        aoConfirmar: () => undefined,
        aoDesfazer: () => pedirPublicacao(),
      })
    },
  })

  const faltam = lider?.faltamResponder ?? []
  const totalQueFalta = lider?.faltamResponderTotal ?? faltam.length

  function pedirLembrete() {
    if (!evento) return
    const nomes = listarNomes(
      faltam.map((f) => f.nome),
      totalQueFalta,
      idioma,
    )
    setLembrete('espera')
    mostrarDesfazer({
      texto: nomes ? t('Lembrando {{nomes}}.', { nomes }) : t('Lembrando quem falta.'),
      aoDesfazer: () => setLembrete('nao'),
      aoConfirmar: () => {
        setLembrados({ nomes, hora: formatarHora(new Date().toISOString(), evento.fuso) })
        lembrar.mutate()
      },
    })
  }

  function pedirPublicacao() {
    if (!evento) return
    // Publicar é na hora (D81): sem contagem. "espera" é só a resposta viajando.
    setPublicacao('espera')
    publicar.mutate()
  }

  // ------------------------------------------------------------------ o que o botão faz
  const dia = momentoDoDia(momento)
  const naHoraDoCheckin = dia === 'dia' && (momento.minutosParaInicio ?? Infinity) <= 120
  const musicas = evento?.musicas ?? lider?.musicas ?? 0
  const calculadas = acoesDoLider({
    momento: dia,
    rascunho: evento?.status === 'rascunho',
    lembraveis: lider?.lembraveis ?? 0,
    pendentes: lider?.pendentes ?? 0,
    faltaFuncao: lider?.faltaFuncao ?? [],
    semMusicas: musicas === 0,
    semConvocados: !!lider && lider.convocados === 0,
    naHoraDoCheckin,
    terminou,
    proximoAMarcar: momento.proximoAMarcar !== false,
    semEncontro: !evento && !terminou,
  })
  // Depois de lembrar, o botão fica em "Lembrete enviado" até a tela ser fechada.
  const { primaria: primariaCalculada, secundaria: secundariaCalculada } =
    lembrete !== 'nao' && evento?.status !== 'rascunho'
      ? { primaria: 'lembrar' as const, secundaria: 'verConvocados' as const }
      : calculadas
  // Havendo músicas, o repertório à mão vence o "Ver o encontro" genérico (D73). E o cartão já tem
  // a chamada "Ver o encontro": o botão igual a ela some (ou, se fosse o único, fica e a chamada
  // se esconde).
  const { primaria, secundaria, semChamada } = semVerRepetido({
    primaria: primariaCalculada,
    secundaria:
      secundariaCalculada === 'ver' && musicas > 0 && primariaCalculada !== 'repertorio'
        ? 'repertorio'
        : secundariaCalculada,
  })

  // Lembrar, publicar, convocar e marcar o próximo gravam: sem internet ou com a comunidade só para
  // consulta (ADR 0011) travam, com o motivo escrito embaixo e dito ao leitor de tela.
  const trava = useTravaDeGravacao(semInternet, t(MOTIVO_SEM_INTERNET_PARA_AVISAR))
  const dicaDaTrava = trava.motivo ? { dica: trava.motivo } : {}
  const motivoDaTrava =
    trava.motivo && ['lembrar', 'publicar', 'marcarProximo', 'convocarFuncao'].includes(primaria)
      ? trava.motivo
      : null

  /** `modo`: o botão em destaque ou o secundário (um botão de verdade, abaixo dele: D79). */
  function botao(acao: AcaoDoMomento, modo: 'primario' | 'secundario') {
    const principal = modo === 'primario'
    const variante = principal ? 'primario' : 'secundario'
    const alvoDoEncontro = evento ?? { titulo: momento.recemTerminado?.titulo ?? '' }
    switch (acao) {
      case 'lembrar': {
        if (lembrete === 'espera') {
          return (
            <Botao
              key={acao}
              titulo={t('Enviando em {{n}} s', { n: esperaDoToast?.restante ?? 5 })}
              variante={variante}
              icone="relogio"
              desabilitado
              aoPressionar={() => undefined}
            />
          )
        }
        if (lembrete === 'enviado') {
          return (
            <Botao
              key={acao}
              titulo={t('Lembrete enviado')}
              variante={variante}
              icone="check"
              desabilitado
              aoPressionar={() => undefined}
            />
          )
        }
        const lembraveis = lider?.lembraveis ?? 0
        return (
          <Botao
            key={acao}
            titulo={t('Lembrar {{n}} pessoa', { n: lembraveis, plural: 'Lembrar {{n}} pessoas' })}
            variante={variante}
            desabilitado={trava.travado}
            {...dicaDaTrava}
            rotuloAcessivel={t('Lembrar {{nomes}} de responder', {
              nomes: listarNomes(
                faltam.map((f) => f.nome),
                totalQueFalta,
                idioma,
              ),
            })}
            aoPressionar={pedirLembrete}
          />
        )
      }
      case 'publicar': {
        const n = lider?.avisariaAoPublicar ?? 0
        // Enquanto a resposta viaja o botão diz o que acontece: nunca "Publicado" antes de sair.
        if (publicacao === 'espera') {
          return (
            <Botao
              key={acao}
              titulo={t('Publicando...')}
              variante={variante}
              carregando
              desabilitado
              aoPressionar={() => undefined}
            />
          )
        }
        if (publicacao === 'feito') {
          return (
            <Botao
              key={acao}
              titulo={t('Publicado')}
              variante={variante}
              icone="check"
              desabilitado
              aoPressionar={() => undefined}
            />
          )
        }
        return (
          <Botao
            key={acao}
            titulo={
              n > 0
                ? t('Publicar e avisar {{n}} pessoa', {
                    n,
                    plural: 'Publicar e avisar {{n}} pessoas',
                  })
                : t('Publicar')
            }
            variante={variante}
            desabilitado={trava.travado}
            {...dicaDaTrava}
            rotuloAcessivel={
              n > 0
                ? t('Publicar o encontro {{encontro}} e avisar {{n}} pessoa', {
                    encontro: evento?.titulo ?? '',
                    n,
                    plural: 'Publicar o encontro {{encontro}} e avisar {{n}} pessoas',
                  })
                : t('Publicar o encontro {{encontro}}', { encontro: evento?.titulo ?? '' })
            }
            aoPressionar={pedirPublicacao}
          />
        )
      }
      case 'convocarFuncao': {
        const funcao = funcaoNoIdioma(lider?.faltaFuncao[0] ?? '', idioma).toLocaleLowerCase(
          'pt-BR',
        )
        return (
          <Botao
            key={acao}
            titulo={t('Convocar {{funcao}}', { funcao })}
            variante={variante}
            icone="pessoas"
            desabilitado={trava.travado}
            {...dicaDaTrava}
            aoPressionar={() => destinos.convocarFuncao(lider?.faltaFuncao[0] ?? '')}
          />
        )
      }
      case 'chamar':
        return (
          <Botao
            key={acao}
            titulo={t('Convocar quem vai servir')}
            variante={variante}
            icone="pessoas"
            aoPressionar={destinos.verConvocados}
          />
        )
      case 'marcarProximo':
        return (
          <Botao
            key={acao}
            titulo={t('Marcar o próximo encontro')}
            variante={variante}
            desabilitado={trava.travado}
            {...dicaDaTrava}
            aoPressionar={destinos.marcarProximo}
          />
        )
      case 'verResumo':
        return (
          <Botao
            key={acao}
            titulo={t('Ver o resumo')}
            variante={variante}
            icone="documento"
            aoPressionar={() =>
              router.push({
                pathname: '/evento/[eventoId]',
                params: { eventoId: momento.recemTerminado?.id ?? '' },
              })
            }
          />
        )
      default:
        return botaoComum(acao, principal, alvoDoEncontro, destinos, t)
    }
  }

  const botoes = ordenarBotoes(
    botao(primaria, 'primario'),
    secundaria ? botao(secundaria, 'secundario') : null,
  )

  // ------------------------------------------------------------------ as linhas do cartão
  // Enxuto (D79): a data e a hora numa linha, UMA linha do que importa e, no máximo, um selo.
  let titulo: string
  let meta: string
  let corpo: ReactNode = null
  // "Nenhum encontro marcado." é uma frase de estado, não o nome de um encontro: título de seção (D83).
  let tituloComoFrase = false

  if (!evento && terminou && momento.recemTerminado) {
    const r = momento.recemTerminado
    titulo = r.titulo
    meta = dataEHoraDoCartao(r.inicio, r.fuso, idioma)
    corpo = (
      <Texto variante="corpo" peso="medio">
        {r.presentes !== null
          ? `${t('O encontro terminou.')} ${t('{{n}} presente.', {
              n: r.presentes,
              plural: '{{n}} presentes.',
            })}`
          : t('O encontro terminou.')}
      </Texto>
    )
  } else if (!evento) {
    titulo = t('Nenhum encontro marcado.')
    tituloComoFrase = true
    meta = t('Marque o próximo para a comunidade ver e responder.')
  } else {
    titulo = evento.titulo
    meta = dataEHoraDoCartao(evento.inicio, evento.fuso, idioma)
    // Sem andamento nem presentes não há o que dizer: a etiqueta do cartão já é "Acontecendo agora".
    const linhaDoAndamento = textoDoAndamento(andamento, lider?.presentes ?? 0, evento.fuso, t)
    const nomesQueFaltam =
      faltam.length > 0 ? textoDeQuemFalta(faltam, totalQueFalta, t, idioma) : ''
    const inscritos = lider?.inscritos ?? 0
    const linhaDoEstado =
      evento.status === 'rascunho'
        ? t('Ainda não publicado. Ninguém foi avisado.')
        : dia === 'agora'
          ? linhaDoAndamento
          : naHoraDoCheckin
            ? `${confirmados(lider?.confirmados ?? 0, t)} ${t('{{n}} inscrito.', {
                n: inscritos,
                plural: '{{n}} inscritos.',
              })}`
            : (frasesDoQueFalta(
                {
                  convocados: lider?.convocados ?? 0,
                  pendentes: lider?.pendentes ?? 0,
                  quemFalta: nomesQueFaltam,
                  lembrou: lembrados
                    ? t('Você lembrou {{nomes}}, hoje às {{hora}}.', {
                        nomes: lembrados.nomes,
                        hora: lembrados.hora,
                      })
                    : null,
                  faltaFuncao: [],
                  semMusicas: false,
                },
                idioma,
              )[0]?.texto ?? null)
    const comSelo = evento.status !== 'rascunho' && dia !== 'agora' && !naHoraDoCheckin
    const selo = comSelo
      ? seloDoCartaoDoLider(
          {
            primaria,
            faltaFuncao: lider?.faltaFuncao ?? [],
            semMusicas: musicas === 0,
          },
          idioma,
        )
      : null
    corpo =
      linhaDoEstado || selo ? (
        <View style={{ gap: ESPACO.e8, alignItems: 'flex-start' }}>
          {linhaDoEstado ? (
            <Texto variante="corpo" peso="medio">
              {linhaDoEstado}
            </Texto>
          ) : null}
          {selo ? <SeloDoCartao texto={selo} /> : null}
        </View>
      ) : null
  }

  const etiqueta = etiquetaDoMomento(momento, idioma)
  const posicao = posicaoNoDia(momento)
  return (
    <CartaoDoMomento
      momento={dia}
      {...(poseDoEncanto ? { pose: poseDoEncanto } : {})}
      etiqueta={etiqueta}
      aoVivo={dia === 'agora'}
      chip={<ChipsDoTopo posicao={posicao} versaoSalva={versaoSalva} ministerio={ministerio} />}
      titulo={titulo}
      tituloComoFrase={tituloComoFrase}
      meta={meta}
      {...(evento
        ? evento.status === 'rascunho'
          ? {
              // Rascunho: a área do cartão É o "Editar" (um caminho só): abre o encontro com "Dados do
              // encontro" já aberto. O lápis e o texto dizem isso antes do toque.
              aoPressionar: destinos.editar,
              rotuloDaChamada: t('Editar o encontro'),
              iconeDaChamada: 'editar' as const,
              dica: t('Abre o encontro com os dados para editar.'),
            }
          : {
              aoPressionar: destinos.abrirEncontro,
              dica: t('Abre o encontro.'),
              ...(semChamada ? { semChamada: true } : {}),
            }
        : {})}
      rotuloAcessivel={[
        etiqueta,
        posicao ? textoDaPosicao(posicao, idioma) : null,
        titulo,
        falaDoMinisterio(ministerio),
        meta,
      ]
        .filter(Boolean)
        .join('. ')}
      acoes={
        <View style={{ gap: ESPACO.e8 }}>
          <ParDeBotoes empilhar>{botoes}</ParDeBotoes>
          {motivoDaTrava ? <LinhaDoMotivo texto={motivoDaTrava} /> : null}
        </View>
      }
    >
      {corpo || rodape ? (
        <View style={{ gap: ESPACO.e8 }}>
          {corpo}
          {rodape}
        </View>
      ) : null}
    </CartaoDoMomento>
  )
}

/**
 * "Agora: Louvor, até 16:20. Depois: Oração intercessora." Sem andamento, só os presentes (a
 * etiqueta do cartão já diz "Acontecendo agora"); sem eles, `null`.
 */
function textoDoAndamento(
  andamento: RetratoAoVivo | undefined,
  presentes: number,
  fuso: string,
  t: Traduzir,
): string | null {
  const atual = andamento?.etapas.find((e) => e.situacao === 'atual')
  if (!andamento || !atual) {
    return presentes > 0 ? t('{{n}} presente.', { n: presentes, plural: '{{n}} presentes.' }) : null
  }
  const proxima = andamento.etapas.find((e) => e.situacao === 'proxima')
  return t('Agora: {{etapa}}, até {{hora}}. Depois: {{proxima}}.', {
    etapa: atual.titulo,
    hora: formatarHora(atual.fimPrevisto, fuso),
    proxima: proxima?.titulo ?? t('Fim do roteiro'),
  })
}
