import { useMutation } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { View } from 'react-native'

import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import type { RetratoAoVivo } from '@/servicos/contratoDosEventos'
import { chamadasV3, type MomentoDoInicio, type ParteDoMomento } from '@/servicos/contratoV3'
import { PilhaDeAvatares } from '@/ui/Avatar'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { CartaoDoMomento } from '@/ui/CartaoDoMomento'
import { Texto } from '@/ui/Texto'
import { mostrarDesfazer } from '@/ui/ToastComDesfazer'
import { mostrarToast } from '@/ui/Toast'
import { formatarHora } from '@/utilidades/datas'
import { primeiroNome } from '@/utilidades/formatos'

import { useTravaDeGravacao } from '../comunidade/permissoes'
import { naComunidade, useInvalidarEventos } from '../eventos/consultas'
import { funcaoNoIdioma } from '../eventos/funcaoNoIdioma'
import { textoDoLembrete } from '../eventos/respostas'
import { falaDoMinisterio } from '../ministerios/EtiquetaDoMinisterio'
import type { TipoDeEncanto } from './encantos'
import {
  acoesDoLider,
  estaNoLouvor,
  etiquetaDoMomento,
  lugarEDia,
  momentoDoDia,
  posicaoNoDia,
  type AcaoDoMomento,
} from './momento'
import { dataEHoraDoCartao } from './quando'
import {
  botaoComum,
  ChipsDoTopo,
  LinhaDoMotivo,
  listarNomes,
  ordenarBotoes,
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
  /** Pede um momento de encanto (a regra "uma vez por conta" mora em quem recebe). */
  aoEncanto: (tipo: TipoDeEncanto, texto: string) => void
  rodape?: ReactNode
  /** ADR 0010: o ministério do encontro (a etiqueta no alto do cartão). */
  ministerio?: { id: string; nome: string } | null
}

/**
 * O cartão do momento do LÍDER (3.2 do UX, D68, D75, D79 e D119): quando, o nome do encontro, onde,
 * quantos confirmaram (com os rostos), o que fazer agora e UM caminho de apoio. Os botões mais caros
 * da semana moram aqui: "Lembrar Davi" (chama a API e espera a janela do Desfazer, porque avisa
 * pessoas) e "Publicar e avisar N pessoas" (na hora, D81). Sem internet, o que avisa gente fica
 * desabilitado com o motivo escrito.
 */
export function CartaoDoLider({
  comunidadeId,
  momento,
  partes,
  semInternet,
  versaoSalva,
  andamento,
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

  const [lembrete, setLembrete] = useState<EstadoDoLembrete>('nao')
  // Quem foi lembrado, guardado no toque: a lista de quem falta muda assim que a API responde.
  const [lembrados, setLembrados] = useState<{ nomes: string; total: number } | null>(null)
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
    setLembrados({ nomes, total: totalQueFalta })
    mostrarDesfazer({
      texto: nomes ? t('Lembrando {{nomes}}.', { nomes }) : t('Lembrando quem falta.'),
      aoDesfazer: () => setLembrete('nao'),
      aoConfirmar: () => lembrar.mutate(),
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
  // Depois de lembrar, o botão fica em "Davi foi lembrado" até a tela ser fechada.
  const { primaria, secundaria } =
    lembrete !== 'nao' && evento?.status !== 'rascunho'
      ? { primaria: 'lembrar' as const, secundaria: 'verConvocados' as const }
      : calculadas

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
        // Enquanto dá para desfazer, o botão diz que está lembrando; só depois de sair, que lembrou.
        if (lembrete !== 'nao') {
          const saiu = lembrete === 'enviado'
          return (
            <Botao
              key={acao}
              titulo={textoDoLembrete(lembrados?.total === 1 ? lembrados.nomes : null, saiu, t)}
              variante="feito"
              desabilitado
              {...(saiu ? {} : { icone: 'sino' as const, balancar: true })}
              aoPressionar={() => undefined}
            />
          )
        }
        const lembraveis = lider?.lembraveis ?? 0
        return (
          <Botao
            key={acao}
            titulo={
              lembraveis === 1 && faltam.length === 1
                ? t('Lembrar {{nome}}', { nome: primeiroNome(faltam[0]?.nome) })
                : t('Lembrar {{n}} pessoa', { n: lembraveis, plural: 'Lembrar {{n}} pessoas' })
            }
            variante={variante}
            icone="sino"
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
              variante="feito"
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
            titulo={t('Montar a escala')}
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
      <Texto variante="corpo">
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
    meta = lugarEDia(momento, idioma)
    // Sem andamento nem presentes não há o que dizer: a etiqueta do cartão já é "Acontecendo agora".
    const linhaDoAndamento =
      dia === 'agora' ? textoDoAndamento(andamento, lider?.presentes ?? 0, evento.fuso, t) : null
    if (evento.status === 'rascunho') {
      corpo = <Texto variante="corpo">{t('Ainda não publicado. Ninguém foi avisado.')}</Texto>
    } else if (linhaDoAndamento) {
      corpo = <Texto variante="corpo">{linhaDoAndamento}</Texto>
    } else if (lider && lider.convocados > 0) {
      corpo = (
        <QuemConfirmou
          nomes={lider.nomesConfirmados ?? []}
          confirmados={lider.confirmados}
          total={lider.convocados}
        />
      )
    } else if (lider) {
      corpo = <Texto variante="corpo">{t('Ninguém na escala ainda.')}</Texto>
    }
  }

  const etiqueta = etiquetaDoMomento(momento, idioma)
  const posicao = posicaoNoDia(momento)
  const rascunho = evento?.status === 'rascunho'
  return (
    <CartaoDoMomento
      etiqueta={etiqueta}
      aoVivo={dia === 'agora'}
      chip={<ChipsDoTopo posicao={posicao} versaoSalva={versaoSalva} ministerio={ministerio} />}
      titulo={titulo}
      tituloComoFrase={tituloComoFrase}
      {...(meta ? { meta } : {})}
      {...(evento
        ? {
            aoPressionar: rascunho ? destinos.editar : destinos.abrirEncontro,
            dica: rascunho ? t('Abre o encontro com os dados para editar.') : t('Abre o encontro.'),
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

/** Os rostos de quem confirmou e "8 de 9 confirmaram" (o número em 600). */
export function QuemConfirmou({
  nomes,
  confirmados,
  total,
}: {
  nomes: readonly string[]
  confirmados: number
  total: number
}) {
  const { t } = useIdioma()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
      <PilhaDeAvatares nomes={nomes} tamanho="pilula" semResto />
      <Texto variante="corpo" style={{ flex: 1 }}>
        <Texto variante="corpo" peso="forte">
          {t('{{n}} de {{total}}', { n: confirmados, total })}
        </Texto>{' '}
        {confirmados === 1 ? t('confirmou') : t('confirmaram')}
      </Texto>
    </View>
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
