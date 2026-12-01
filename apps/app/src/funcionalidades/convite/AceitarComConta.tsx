import { useMutation, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useRef, useState, type ReactNode } from 'react'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import {
  ENTENDE_MINISTERIO,
  fimDoConviteTraduzido,
  type ConvocacaoDoConvite,
  type MinisterioDoConvite,
  type RespostaDoAceite,
} from '@/servicos/contratoDosConvites'
import type { FaixaEtaria } from '@/servicos/contratoDosModulos'
import { ehErroDaApi, mensagemDoErro } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { focar, type NoDeView } from '@/ui/foco'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import {
  ConsentimentoDeFe,
  MenorDe16,
  motivoDoConsentimento,
  PerguntaDeIdade,
} from './Consentimentos'
import { BoasVindas } from '../entrada/TelaBoasVindas'
import { descartarConviteEmEspera } from './conviteEmEspera'
import {
  abrirOEncontro,
  abrirOMinisterio,
  atualizarDepoisDoAceite,
  ficouDentro,
  PedidoDoMinisterio,
} from './ResultadoDoMinisterio'

interface Props {
  token: string
  comunidade: string
  papel: string
  /** O convite em destaque, no topo. */
  cartaoDoConvite?: ReactNode
  /** Convite de ministério: depois do aceite, a pessoa vai ao ministério (ou espera o pedido). */
  ministerio?: MinisterioDoConvite | null
  /**
   * A conta já é da igreja do convite de ministério: entra direto no ministério, sem o
   * consentimento sobre a fé (já dado quando entrou na igreja).
   */
  jaDaIgreja?: boolean
  /**
   * ADR 0012: convite de convocação. "Aceitar" confirma a pessoa no encontro (e a põe na igreja,
   * se ainda não é dela); "Não posso ir" chama `aoNaoPoder` e nada vai ao servidor.
   */
  convocacao?: ConvocacaoDoConvite | null
  aoNaoPoder?: () => void
}

/** Erros da API que a tela resolve pedindo o que falta, em vez de só mostrar. */
const PEDE_IDADE = 'faixa_etaria_necessaria'
const PEDE_RESPONSAVEL = 'responsavel_necessario'
const JA_PARTICIPA = 'ja_participa'

/**
 * Erros que encerram o convite para esta conta: não adianta tocar de novo.
 * A tela troca o formulário por um estado claro, com a mensagem da API.
 */
const TITULO_DO_FIM: Readonly<Record<string, string>> = {
  convite_indisponivel: paraTraduzir('Este convite não vale mais'),
  convite_de_outro_email: paraTraduzir('Este convite é para outro e-mail'),
  conta_inativa: paraTraduzir('Sua conta não está ativa'),
}

/** O fim do convite em título e texto: os do convite de ministério têm texto próprio. */
function fimDoConvite(erro: unknown, t: Traduzir): [string, string] | null {
  if (!ehErroDaApi(erro)) return null
  const proprio = fimDoConviteTraduzido(erro.codigo, t)
  if (proprio) return proprio
  const titulo = TITULO_DO_FIM[erro.codigo]
  return titulo ? [t(titulo), mensagemDoErro(erro)] : null
}

/**
 * Conta existente e conectada: confirma a entrada na comunidade do convite,
 * com o consentimento sobre a fé desta comunidade (TC-03). A idade (TC-01) só
 * é pedida se a conta ainda não declarou: a API avisa com `faixa_etaria_necessaria`.
 *
 * O botão "Entrar na comunidade" fica sempre ativo: tocar sem marcar mostra o
 * que falta junto da caixa e leva o foco até ela. Toda resposta de erro vira
 * aviso em linguagem humana, acima dos botões, nunca um toque sem efeito.
 */
export function AceitarComConta({
  token,
  comunidade,
  papel,
  cartaoDoConvite,
  ministerio = null,
  jaDaIgreja = false,
  convocacao = null,
  aoNaoPoder,
}: Props) {
  const { t } = useIdioma()
  const { conta, trocarComunidade } = useSessao()
  const consultas = useQueryClient()
  const [fe, setFe] = useState(false)
  const [precisaIdade, setPrecisaIdade] = useState(false)
  const [faixa, setFaixa] = useState<FaixaEtaria | null>(null)
  const [precisaResponsavel, setPrecisaResponsavel] = useState(false)
  const [responsavel, setResponsavel] = useState(false)
  // Tocou em entrar com algo faltando: a partir daí, o que falta aparece junto do campo.
  const [tentou, setTentou] = useState(false)
  const refDaFe = useRef<NoDeView>(null)
  const refDoResponsavel = useRef<NoDeView>(null)
  const pedirResponsavel = precisaResponsavel || faixa === '16_17'

  const aceitar = useMutation({
    mutationFn: () =>
      api.post<RespostaDoAceite>('/api/auth/convite/aceitar', {
        token,
        ...ENTENDE_MINISTERIO,
        consentimentoFe: fe,
        ...(precisaIdade && faixa ? { faixaEtaria: faixa } : {}),
        responsavelCiente: pedirResponsavel && responsavel,
      }),
    onSuccess: async (resposta) => {
      descartarConviteEmEspera()
      await atualizarDepoisDoAceite(consultas, resposta?.comunidadeId)
      // Convite de ministério: a página do ministério, já na igreja dele. Pedido enviado não troca
      // de igreja: a pessoa ainda não está nela.
      if (ministerio && resposta?.ministerioId && ficouDentro(resposta)) {
        if (resposta.comunidadeId) await trocarComunidade(resposta.comunidadeId)
        abrirOMinisterio(resposta, ministerio.nome)
      }
      // Convocação: o encontro, já na igreja dele, com a pessoa confirmada.
      if (convocacao && resposta?.eventoId && ficouDentro(resposta)) {
        if (resposta.comunidadeId) await trocarComunidade(resposta.comunidadeId)
        abrirOEncontro(resposta, convocacao.titulo)
      }
    },
    onError: (erro) => {
      if (ehErroDaApi(erro, PEDE_IDADE)) setPrecisaIdade(true)
      if (ehErroDaApi(erro, PEDE_RESPONSAVEL)) {
        // A caixa do responsável aparece já com o aviso do que falta.
        setPrecisaResponsavel(true)
        setTentou(true)
      }
      // A sessão já sabe das comunidades da conta: a tela "já participa" usa a lista nova.
      if (ehErroDaApi(erro, JA_PARTICIPA)) void consultas.invalidateQueries({ queryKey: CHAVES.eu })
    },
  })

  if (aceitar.isSuccess) {
    const resposta = aceitar.data
    if (ministerio && resposta?.resultado === 'pedido_enviado') {
      return <PedidoDoMinisterio igreja={comunidade} ministerio={ministerio.nome} />
    }
    if (convocacao && resposta?.eventoId && ficouDentro(resposta)) {
      return (
        <Tela pilha aurora={1}>
          <Esqueleto rotulo={t('Abrindo {{titulo}}', { titulo: convocacao.titulo })}>
            <CartaoDeEsqueleto titulo />
          </Esqueleto>
        </Tela>
      )
    }
    if (ministerio && resposta?.ministerioId && ficouDentro(resposta)) {
      // A página do ministério já está abrindo.
      return (
        <Tela pilha aurora={1}>
          <Esqueleto rotulo={t('Abrindo o ministério {{nome}}', { nome: ministerio.nome })}>
            <CartaoDeEsqueleto titulo />
          </Esqueleto>
        </Tela>
      )
    }
    // Entrou: o degrau antes do Início, com "Ligar os avisos" (UX v3, fluxo j).
    return <BoasVindas comunidade={comunidade} />
  }

  if (ehErroDaApi(aceitar.error, JA_PARTICIPA)) {
    return <JaParticipa comunidade={comunidade} />
  }

  const fim = fimDoConvite(aceitar.error, t)
  if (fim) {
    return (
      <Tela pilha aurora={1}>
        <EstadoVazio
          icone="link"
          titulo={fim[0]}
          descricao={fim[1]}
          telaInteira
          acao={{ titulo: t('Ir para o Início'), aoPressionar: () => sair() }}
        />
      </Tela>
    )
  }

  const menor = precisaIdade && faixa === 'menos_16'
  const faltaIdade = precisaIdade && faixa === null
  const motivo = faltaIdade
    ? t('Responda quantos anos você tem.')
    : jaDaIgreja
      ? null
      : motivoDoConsentimento(fe, pedirResponsavel, responsavel, t)
  // Cada caixa mostra só o que falta nela (a idade tem o aviso próprio).
  const erroDaFe = tentou && !fe ? motivoDoConsentimento(false, false, false, t) : null
  const erroDoResponsavel =
    tentou && pedirResponsavel && !responsavel ? motivoDoConsentimento(true, true, false, t) : null
  // O pedido do que falta já aparece junto do campo; o erro da API, só quando for outro.
  const erroParaMostrar =
    aceitar.error &&
    !ehErroDaApi(aceitar.error, PEDE_IDADE) &&
    !ehErroDaApi(aceitar.error, PEDE_RESPONSAVEL)
      ? aceitar.error
      : null

  function entrar() {
    if (motivo) {
      setTentou(true)
      if (!faltaIdade) focar(!fe ? refDaFe : refDoResponsavel)
      return
    }
    aceitar.mutate()
  }

  return (
    <Tela
      pilha
      aurora={1}
      titulo={convocacao ? t('Você foi convocado') : t('Você recebeu um convite')}
      {...(conta
        ? { descricao: t('Você está conectado como {{email}}.', { email: conta.email }) }
        : {})}
      {...(menor
        ? {}
        : {
            barraDeAcao: (
              <BarraDeAcao
                aviso={
                  erroParaMostrar ? (
                    <Aviso
                      tipo="erro"
                      titulo={
                        convocacao
                          ? t('Não deu para aceitar a convocação')
                          : ministerio
                            ? t('Não deu para entrar no ministério')
                            : t('Não deu para entrar na comunidade')
                      }
                      anunciar
                    >
                      {mensagemDoErro(erroParaMostrar)}
                    </Aviso>
                  ) : null
                }
              >
                <Botao
                  titulo={convocacao ? t('Não posso ir') : t('Agora não')}
                  variante="secundario"
                  tamanho="grande"
                  aoPressionar={() => (convocacao && aoNaoPoder ? aoNaoPoder() : sair())}
                />
                <Botao
                  titulo={
                    convocacao
                      ? t('Aceitar')
                      : ministerio
                        ? t('Entrar no ministério')
                        : t('Entrar na comunidade')
                  }
                  tamanho="grande"
                  rotuloAcessivel={
                    convocacao
                      ? t('Aceitar a convocação para {{titulo}}', { titulo: convocacao.titulo })
                      : ministerio
                        ? t('Entrar no ministério {{nome}} da {{comunidade}}', {
                            nome: ministerio.nome,
                            comunidade,
                          })
                        : t('Entrar em {{comunidade}} como {{papel}}', { comunidade, papel })
                  }
                  aoPressionar={entrar}
                  carregando={aceitar.isPending}
                />
              </BarraDeAcao>
            ),
          })}
    >
      {cartaoDoConvite}
      {precisaIdade ? (
        <>
          <Texto variante="corpo">
            {jaDaIgreja
              ? t('Antes de continuar, informe a sua faixa de idade.')
              : t('Antes de entrar na comunidade, informe a sua faixa de idade.')}
          </Texto>
          <PerguntaDeIdade valor={faixa} aoMudar={setFaixa} />
          {tentou && faltaIdade ? (
            <Aviso tipo="erro" titulo={t('Falta a sua idade')} anunciar>
              {jaDaIgreja
                ? t('Escolha uma das opções acima para continuar.')
                : t('Escolha uma das opções acima para entrar na comunidade.')}
            </Aviso>
          ) : null}
        </>
      ) : null}
      {menor ? (
        <MenorDe16 />
      ) : jaDaIgreja ? (
        <Texto variante="corpo">
          {convocacao
            ? t('Tocando em Aceitar, você fica confirmado em {{titulo}}.', {
                titulo: convocacao.titulo,
              })
            : t(
                'Você já é da {{comunidade}}. Tocando em Entrar no ministério, você passa a participar dele.',
                { comunidade },
              )}
        </Texto>
      ) : (
        <CartaoDeVidro>
          <ConsentimentoDeFe
            comunidade={comunidade}
            marcada={fe}
            aoMudar={setFe}
            pedirResponsavel={pedirResponsavel}
            responsavel={responsavel}
            aoMudarResponsavel={setResponsavel}
            erro={erroDaFe}
            erroDoResponsavel={erroDoResponsavel}
            refDaConcordancia={refDaFe}
            refDoResponsavel={refDoResponsavel}
          />
        </CartaoDeVidro>
      )}
    </Tela>
  )
}

function sair() {
  descartarConviteEmEspera()
  router.replace('/')
}

/**
 * A conta já participa da comunidade do convite: nada de consentimento nem de
 * aceite. Um estado claro e o atalho para abrir a comunidade (troca para ela e
 * vai ao Início). Sem a comunidade na lista da sessão, o atalho é o Início.
 */
export function JaParticipa({
  comunidade,
  comunidadeId,
}: {
  comunidade: string
  comunidadeId?: string | null
}) {
  const { t } = useIdioma()
  const { comunidades, trocarComunidade } = useSessao()
  const id = comunidadeId ?? unicaComNome(comunidades, comunidade)?.id ?? null

  async function abrir() {
    if (id) await trocarComunidade(id)
    sair()
  }

  return (
    <Tela pilha aurora={1}>
      <EstadoVazio
        icone="confirmado"
        titulo={t('Você já faz parte de {{comunidade}}', { comunidade })}
        descricao={t(
          'Este convite não precisa ser usado: a sua conta já participa desta comunidade.',
        )}
        telaInteira
        acao={
          id
            ? {
                titulo: t('Abrir {{comunidade}}', { comunidade }),
                aoPressionar: () => void abrir(),
              }
            : { titulo: t('Ir para o Início'), aoPressionar: () => sair() }
        }
      />
    </Tela>
  )
}

/** A comunidade da sessão com este nome, se for uma só (nome repetido não decide nada). */
export function unicaComNome<T extends { nome: string }>(lista: readonly T[], nome: string) {
  const achadas = lista.filter((c) => c.nome === nome)
  return achadas.length === 1 ? achadas[0]! : null
}
