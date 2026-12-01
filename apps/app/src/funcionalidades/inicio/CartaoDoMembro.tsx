import type { Idioma } from '@uj/dominio'
import { ESPACO, type PoseDoSol } from '@uj/tokens'
import type { ReactNode } from 'react'
import { View } from 'react-native'

import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import type { EventoDoMomento, MomentoDoInicio, ParteDoMomento } from '@/servicos/contratoV3'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { CartaoDoMomento } from '@/ui/CartaoDoMomento'
import { Chip } from '@/ui/Chip'
import { Texto } from '@/ui/Texto'
import { desfazerAgora, useDesfazerPendente } from '@/ui/ToastComDesfazer'

import {
  acoesDoMembro,
  descreverParte,
  estaNoLouvor,
  etiquetaDoMomento,
  momentoDoDia,
  posicaoNoDia,
  semVerRepetido,
  tocaNoLouvor,
} from './momento'
import { useTravaDeGravacao } from '../comunidade/permissoes'
import { falaDoMinisterio } from '../ministerios/EtiquetaDoMinisterio'
import { dataEHoraDoCartao } from './quando'
import {
  botaoComum,
  ChipsDoTopo,
  LinhaDoMotivo,
  ordenarBotoes,
  textoDaPosicao,
  useDestinosDoEncontro,
} from './PecasDoCartao'

export const MOTIVO_SEM_INTERNET_PARA_RESPONDER = paraTraduzir(
  'Precisa de internet para responder.',
)

interface Props {
  momento: MomentoDoInicio
  evento: EventoDoMomento
  /** As partes da pessoa neste encontro, já com a resposta em espera aplicada. */
  partes: readonly ParteDoMomento[]
  /** Ids das convocações que a pessoa acabou de responder e ainda não chegaram ao servidor. */
  emEspera: ReadonlySet<string>
  semInternet: boolean
  /** "hoje, 14:32": quando a cópia mostrada foi salva (só com a internet fora). */
  versaoSalva: string | null
  /** Pose do sol durante um encanto (o primeiro "Aceitar" faz o sol subir). */
  poseDoEncanto?: PoseDoSol
  aoAceitar: (parte: ParteDoMomento) => void
  aoRecusar: (parte: ParteDoMomento) => void
  /** O que mostrar logo abaixo da parte (a faixa do encanto). */
  rodape?: ReactNode
  /** ADR 0010: o ministério do encontro (a etiqueta no alto do cartão). */
  ministerio?: { id: string; nome: string } | null
}

/** "Louvor · Vocal", ou "Louvor · Vocal, Recepção e mais 1" quando são várias. */
function descricaoDasPartes(
  partes: readonly ParteDoMomento[],
  t: Traduzir,
  idioma: Idioma,
): string {
  const [a, b, ...mais] = partes.map((p) => descreverParte(p, idioma))
  if (!a) return ''
  if (!b) return a
  if (!mais.length) return `${a}, ${b}`
  return t('{{partes}} e mais {{n}}', { partes: `${a}, ${b}`, n: mais.length })
}

/**
 * O cartão do momento do MEMBRO (3.1 do UX, D68 e D79), ENXUTO: a etiqueta do relógio, o título,
 * a data e a hora numa linha, UMA linha do que importa ("Sua parte" com a situação), o botão
 * principal e UM botão secundário de verdade. O botão principal muda com o relógio, a convocação e o
 * instrumento; a pendência vence o relógio ("Aceitar" até no dia). Sem internet, ou com a
 * comunidade só para consulta (ADR 0011), os botões de resposta ficam desabilitados com o motivo
 * escrito embaixo (e dito ao leitor de tela em cada um).
 */
export function CartaoDoMembro({
  momento,
  evento,
  partes,
  emEspera,
  semInternet,
  versaoSalva,
  poseDoEncanto,
  aoAceitar,
  aoRecusar,
  rodape,
  ministerio = null,
}: Props) {
  const { t, idioma } = useIdioma()
  const toco = estaNoLouvor(partes)
  const musicas = evento.musicas ?? 0
  const destinos = useDestinosDoEncontro(evento, { toco, musicas, organiza: false })
  const esperaDoDesfazer = useDesfazerPendente()
  const dia = momentoDoDia(momento)
  const trava = useTravaDeGravacao(semInternet, t(MOTIVO_SEM_INTERNET_PARA_RESPONDER))

  const pendente = partes.find((p) => p.estado === 'pendente') ?? null
  const ativas = partes.filter((p) => p.estado !== 'recusada')
  const todasRecusadas = partes.length > 0 && ativas.length === 0
  const musicoConfirmado = tocaNoLouvor(ativas)
  const inscricao = momento.inscricao?.situacao ?? null
  const podeSeInscrever = inscricao === 'aberta'

  const { primaria, secundaria } = acoesDoMembro({
    momento: dia,
    pendente: pendente !== null,
    musicoConfirmado,
    podeSeInscrever,
    depoisDeUmEncontro: momento.recemTerminado !== null,
    temRepertorio: musicas > 0,
  })

  /** `modo`: o botão em destaque ou o secundário (a outra resposta, ou o caminho de apoio). */
  function botao(acao: typeof primaria, modo: 'primario' | 'secundario') {
    const principal = modo === 'primario'
    const variante = principal ? 'primario' : 'secundario'
    if (acao === 'aceitar' && pendente) {
      return (
        <Botao
          key={acao}
          titulo={t('Aceitar')}
          variante={variante}
          desabilitado={trava.travado}
          {...(trava.motivo ? { dica: trava.motivo } : {})}
          rotuloAcessivel={t('Aceitar a convocação em {{encontro}}, {{parte}}', {
            encontro: evento.titulo,
            parte: descreverParte(pendente, idioma),
          })}
          aoPressionar={() => aoAceitar(pendente)}
        />
      )
    }
    if (acao === 'naoPossoIr' && pendente) {
      return (
        <Botao
          key={acao}
          titulo={t('Não posso ir')}
          variante={variante}
          desabilitado={trava.travado}
          {...(trava.motivo ? { dica: trava.motivo } : {})}
          rotuloAcessivel={t('Não posso ir: avisar a liderança sobre {{encontro}}, {{parte}}', {
            encontro: evento.titulo,
            parte: descreverParte(pendente, idioma),
          })}
          aoPressionar={() => aoRecusar(pendente)}
        />
      )
    }
    return botaoComum(acao, principal, evento, destinos, t)
  }

  // "Aceitar" e "Não posso ir" são as duas respostas de uma pergunta só: ficam lado a lado. Qualquer
  // outro caminho é UM botão de verdade abaixo do principal, na mesma largura (D79). Havendo
  // músicas, o repertório à mão vence o "Ver o encontro" genérico (D73): o cartão já abre o encontro.
  const respondendo = primaria === 'aceitar'
  const {
    primaria: primariaDoCartao,
    secundaria: secundariaDoCartao,
    semChamada,
  } = semVerRepetido({
    primaria,
    secundaria:
      secundaria === 'ver' && (musicoConfirmado || musicas > 0) && primaria !== 'repertorio'
        ? 'repertorio'
        : secundaria,
  })
  const botoes = ordenarBotoes(
    botao(primariaDoCartao, 'primario'),
    secundariaDoCartao ? botao(secundariaDoCartao, 'secundario') : null,
  )

  // A resposta recusada ainda pode ser desfeita enquanto o toast espera.
  const podeDesfazer = esperaDoDesfazer !== null && partes.some((p) => emEspera.has(p.atribuicaoId))
  const etiqueta = etiquetaDoMomento(momento, idioma)
  const quando = dataEHoraDoCartao(evento.inicio, evento.fuso, idioma)
  const posicao = posicaoNoDia(momento)
  // Rascunho nunca passa por publicado (E1): se chegar aqui (cópia antiga, liderança que mudou),
  // o cartão diz com palavra e ícone que ainda não foi publicado.
  const rascunho = evento.status === 'rascunho'
  const temEstado =
    rascunho ||
    ativas.length > 0 ||
    todasRecusadas ||
    inscricao === 'aberta' ||
    inscricao === 'inscrito' ||
    inscricao === 'espera'

  return (
    <CartaoDoMomento
      momento={dia}
      {...(poseDoEncanto ? { pose: poseDoEncanto } : {})}
      etiqueta={etiqueta}
      aoVivo={dia === 'agora'}
      chip={<ChipsDoTopo posicao={posicao} versaoSalva={versaoSalva} ministerio={ministerio} />}
      titulo={evento.titulo}
      meta={quando}
      aoPressionar={destinos.abrirEncontro}
      {...(semChamada ? { semChamada: true } : {})}
      rotuloAcessivel={[
        etiqueta,
        posicao ? textoDaPosicao(posicao, idioma) : null,
        evento.titulo,
        rascunho ? t('Rascunho, ainda não publicado') : null,
        falaDoMinisterio(ministerio),
        quando,
      ]
        .filter(Boolean)
        .join('. ')}
      dica={t('Abre o encontro.')}
      acoes={
        <View style={{ gap: ESPACO.e8 }}>
          <ParDeBotoes empilhar={!respondendo} larguraMinima={150}>
            {botoes}
          </ParDeBotoes>
          {trava.motivo && respondendo ? <LinhaDoMotivo texto={trava.motivo} /> : null}
        </View>
      }
    >
      {temEstado || rodape ? (
        <View style={{ gap: ESPACO.e8 }}>
          {temEstado ? (
            <View style={{ gap: ESPACO.e8, alignItems: 'flex-start' }}>
              {rascunho ? (
                <Chip tom="alerta" icone="editar" texto={t('Rascunho: ainda não publicado')} />
              ) : null}
              {ativas.length > 0 ? (
                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    columnGap: ESPACO.e8,
                    rowGap: ESPACO.e8,
                  }}
                >
                  <Texto variante="corpo" peso="medio">
                    {t('Sua parte: {{partes}}', { partes: descricaoDasPartes(ativas, t, idioma) })}
                  </Texto>
                  {pendente ? (
                    <Chip situacao="aguardando" texto={t('Aguardando sua resposta')} />
                  ) : ativas.some((p) => p.estado === 'substituicao_pedida') ? (
                    <Chip tom="alerta" icone="relogio" texto={t('Troca pedida')} />
                  ) : (
                    <Chip
                      situacao="aceitou"
                      {...(ativas.some((p) => emEspera.has(p.atribuicaoId))
                        ? { aparecer: 'confirmado' as const }
                        : {})}
                    />
                  )}
                </View>
              ) : null}

              {todasRecusadas ? (
                <View style={{ gap: ESPACO.e4, alignItems: 'flex-start' }}>
                  <Texto variante="corpo" peso="medio">
                    {t('Você avisou que não pode. A liderança será avisada.')}
                  </Texto>
                  {podeDesfazer ? (
                    <Botao
                      titulo={t('Desfazer')}
                      variante="terciario"
                      alinhado
                      tamanho="compacto"
                      aoPressionar={desfazerAgora}
                    />
                  ) : null}
                </View>
              ) : null}

              {ativas.length === 0 && !todasRecusadas && inscricao === 'aberta' ? (
                <Texto variante="corpo" peso="medio">
                  {t('Inscrições abertas')}
                </Texto>
              ) : null}
              {inscricao === 'inscrito' ? (
                <Chip tom="sucesso" icone="check" texto={t('Inscrito')} />
              ) : null}
              {inscricao === 'espera' ? (
                <Chip tom="alerta" icone="relogio" texto={t('Na lista de espera')} />
              ) : null}
            </View>
          ) : null}
          {rodape}
        </View>
      ) : null}
    </CartaoDoMomento>
  )
}
