import { alturaDoSol, ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { participacoesAtivas } from '@/servicos/contratoDasPontas'
import type { EscalaDoInicio } from '@/servicos/contratoDosEventos'
import type { MomentoDoInicio, ParteDoMomento } from '@/servicos/contratoV3'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Esqueleto, EsqueletoDoMomento, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { Aviso } from '@/ui/Aviso'
import { useSemConexao } from '@/ui/IndicadorDeConexao'
import { EntradaEmCascata } from '@/ui/primitivasDeMovimento'
import { ALVO } from '@/ui/medidas'
import { Sol } from '@/ui/Sol'
import { Texto } from '@/ui/Texto'
import { hojeNoFuso } from '@/utilidades/datas'
import { primeiroNome } from '@/utilidades/formatos'

import {
  AniversariantesDaSemana,
  LembreteDoAniversario,
  useAniversariantesDaSemana,
  useLembreteDoAniversario,
} from '../aniversario/AniversariantesDaSemana'
import { useFusoDaComunidade } from '../comunidade/consultas'
import { useOrganizaAComunidade, usePode, usePodeEmAlgumMinisterio } from '../comunidade/permissoes'
import { ComecePorAqui } from '../entrada/ComecePorAqui'
import { estadoEfetivo, useRespostasOtimistas } from '../escalas/respostasOtimistas'
import { useResponderComDesfazer } from '../escalas/consultas'
import { PrimeirosPassosDoCriador } from '../navegacao/SemComunidade'
import { TelaDoApp } from '../navegacao/TelaDoApp'
import { usePermissaoDoSistema } from '../notificacoes/permissao'
import {
  AvisoDeSumidos,
  CartaoDoResumoPronto,
  useQuantosSumidos,
  useResumoPronto,
} from '../frequencia/AvisosDaLideranca'
import { EventosPreparados } from '../offline/EventosPreparados'
import { AvisoDosTermos } from '../privacidade/AvisoDosTermos'
import { ConviteDoInteresse } from '../interesses/ConviteDoInteresse'
import { useAbrirNoPrimeiroAcesso } from '../passeio/useAbrirNoPrimeiroAcesso'
import { CartaoDoVersiculo } from '../versiculo/CartaoDoVersiculo'
import { AvisoDaAssinatura } from './AvisoDaAssinatura'
import { AvisosDoInicio } from './AvisosDoInicio'
import { useBandaCompleta } from './banda'
import { CartaoDoLider } from './CartaoDoLider'
import { CartaoDoMembro } from './CartaoDoMembro'
import { useAndamentoDoCartao, useInicio, type RespostaDoInicioComMomento } from './consultas'
import { FaixaDoEncanto, useEncantoDoInicio } from './EncantoDoSol'
import { EncontrosDoDia } from './EncontrosDoDia'
import {
  momentoDoDia,
  quandoFoiSalva,
  textoDaCopiaSemInternet,
  textoDaDespedida,
  textoDoObrigado,
  tituloDoBlocoDoDia,
} from './momento'
import { ParaResponder } from './ParaResponder'
import { AvisoDeEspera } from './PecasDoCartao'
import { ProximoDoMinisterio } from './ProximoDoMinisterio'
import { saudacao } from './saudacao'
import { SuaSemana } from './SuaSemana'

export { useInicio } from './consultas'

/**
 * Início (seções 3.1 e 3.2 do UX, D68), nas três variações: com dados (o cartão do momento, do
 * membro ou do líder), sem comunidade para o Criador e sem comunidade para a conta ("Comece por
 * aqui", ADR 0007). A saudação é o título, sem "!".
 */
export function TelaInicio() {
  const { conta, comunidadeAtiva, comunidades } = useSessao()
  const { t } = useIdioma()
  const inicio = useInicio(comunidadeAtiva?.id ?? null)
  const nome = primeiroNome(conta?.nome)
  const ola = saudacao(t)
  // O sol do alto: quanto mais perto do encontro, mais alto (D119). Pulsa quando alguém aceita.
  const [pulso, setPulso] = useState(0)
  useAbrirNoPrimeiroAcesso(inicio.data !== undefined)
  // Conta sem comunidade (ADR 0007): "Comece por aqui", com os três caminhos.
  if (!comunidadeAtiva && comunidades.length === 0 && !conta?.criador) {
    return (
      <TelaDoApp
        titulo={t('Comece por aqui')}
        descricao={
          nome
            ? t('{{saudacao}}, {{nome}}. Para usar o app, entre numa comunidade ou crie a sua.', {
                saudacao: ola,
                nome,
              })
            : t('Para usar o app, entre numa comunidade ou crie a sua.')
        }
      >
        <AvisoDosTermos />
        <ComecePorAqui />
      </TelaDoApp>
    )
  }
  return (
    <TelaDoApp
      titulo={nome ? `${ola},\n${nome}` : ola}
      sol={alturaDoSolDoInicio(inicio.data?.momento)}
      pulsoDoSol={pulso}
    >
      <AvisoDosTermos />
      <AvisoDaAssinatura />
      {comunidadeAtiva ? (
        <Inicio
          comunidadeId={comunidadeAtiva.id}
          nomeDaComunidade={comunidadeAtiva.nome}
          inicio={inicio}
          aoAceitar={() => setPulso((n) => n + 1)}
        />
      ) : conta?.criador ? (
        <>
          <PrimeirosPassosDoCriador />
          <CartaoDoVersiculo />
        </>
      ) : null}
    </TelaDoApp>
  )
}

/** O sol no alto do Início: no encontro que acontece, inteiro; sem encontro, rente ao horizonte. */
function alturaDoSolDoInicio(momento: MomentoDoInicio | null | undefined): number {
  if (!momento?.evento) return alturaDoSol(null)
  return momento.estado === 'acontecendo' ? alturaDoSol(0) : alturaDoSol(momento.minutosParaInicio)
}

type ConsultaDoInicio = ReturnType<typeof useInicio>

/** Cartões da liderança ao mesmo tempo no Início (F23): mais que isso vira ruído. */
const MAXIMO_DE_CARTOES_DA_LIDERANCA = 2

/**
 * O Início da comunidade (D62, D68, D85, D119). Ordem fixa, nunca muda de lugar, só o conteúdo:
 * saudação (o título da tela), cartão do momento com o sol atrás, "Para responder", "Sua semana" (os
 * próximos 7 dias), o versículo, os avisos da liderança (no máximo 2) e os aniversariantes (F23),
 * cada um só quando tem conteúdo, o "Tenho interesse" e os avisos. O "Seu resumo" saiu (D85): era
 * contagem sem ação; os números da liderança seguem em Comunidade, Relatórios. Cada estado assíncrono tem a sua tela: esqueleto
 * com a forma final, erro com saída no lugar do cartão e o que o aparelho já guardou.
 */
function Inicio({
  comunidadeId,
  nomeDaComunidade,
  inicio,
  aoAceitar,
}: {
  comunidadeId: string
  nomeDaComunidade: string
  inicio: ConsultaDoInicio
  aoAceitar: () => void
}) {
  const { t } = useIdioma()
  // Antes do cartão chegar, "organiza" é o que a pessoa pode em algum encontro: a organização ou
  // quem lidera um ministério (ADR 0010). O cartão decide de novo com o encontro dele.
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const organiza = podeEmAlgum('evento', 'publicar')
  // "N pessoas querem ajudar": para o líder, a API manda só as áreas dos ministérios dele.
  const veQuemQuerAjudar = podeEmAlgum('interesse', 'ler')
  const semConexao = useSemConexao()
  const semInternet = semConexao || inicio.fetchStatus === 'paused'

  // Sem conexão e sem nada carregado: o que está preparado neste aparelho abre na hora.
  if (inicio.isPending && inicio.fetchStatus === 'paused') {
    return (
      <>
        <Aviso tipo="alerta" titulo={t('Sem internet: o Início volta quando a internet voltar')}>
          {t('O que foi baixado neste aparelho continua aqui.')}
        </Aviso>
        <EventosPreparados />
        <CartaoDoVersiculo />
      </>
    )
  }
  if (inicio.isPending || (inicio.data && !inicio.data.momento)) {
    return (
      <Esqueleto rotulo={t('Carregando {{comunidade}}', { comunidade: nomeDaComunidade })}>
        <View style={{ gap: ESPACO.e16 }}>
          <EsqueletoDoMomento />
          <LinhaDeEsqueleto altura={72} />
          <LinhaDeEsqueleto altura={64} />
        </View>
      </Esqueleto>
    )
  }
  if (!inicio.data) {
    // O versículo e o "Tenho interesse" não dependem do cartão: seguem, e o erro fica no lugar dele.
    return (
      <>
        <AvisoDeFalha
          erro={inicio.error}
          titulo={
            organiza
              ? t('Não deu para carregar o encontro.')
              : t('Não deu para carregar o próximo encontro.')
          }
          mensagem={t('Confira a internet e tente de novo.')}
          aoTentarDeNovo={() => void inicio.refetch()}
        />
        <ConviteDoInteresse comunidadeId={comunidadeId} organiza={veQuemQuerAjudar} />
        <EventosPreparados />
        <CartaoDoVersiculo />
      </>
    )
  }
  return (
    <ConteudoDoInicio
      comunidadeId={comunidadeId}
      dados={inicio.data}
      salvaEm={inicio.dataUpdatedAt}
      semInternet={semInternet}
      veQuemQuerAjudar={veQuemQuerAjudar}
      aoAceitarConvocacao={aoAceitar}
    />
  )
}

function ConteudoDoInicio({
  comunidadeId,
  dados,
  salvaEm,
  semInternet,
  veQuemQuerAjudar,
  aoAceitarConvocacao,
}: {
  comunidadeId: string
  dados: RespostaDoInicioComMomento
  salvaEm: number
  semInternet: boolean
  veQuemQuerAjudar: boolean
  aoAceitarConvocacao: () => void
}) {
  const { t, idioma } = useIdioma()
  const momento = dados.momento as MomentoDoInicio
  const evento = momento.evento
  // O ministério vem no cartão (API nova) ou na lista dos próximos (ADR 0010).
  const ministerio = evento
    ? evento.ministerio !== undefined
      ? evento.ministerio
      : (dados.proximosEventos.find((e) => e.id === evento.id)?.ministerio ?? null)
    : null
  const { comunidadeAtiva } = useSessao()
  const organizaAComunidade = useOrganizaAComunidade()
  // O cartão de quem organiza é de quem organiza ESTE encontro: a organização, ou o líder do
  // ministério dele (E1). A palavra da API (`possoOrganizar`) vale mais que a sessão guardada.
  const pode = usePode(evento ? { ministerio } : null)
  const organiza =
    evento && evento.possoOrganizar !== undefined
      ? evento.possoOrganizar
      : pode('evento', 'publicar')
  // Quem lidera um ministério sem ser da organização e não organiza o encontro do cartão vê, logo
  // abaixo, o próximo encontro do ministério dele com os atalhos de quem organiza.
  const lidera = organizaAComunidade
    ? []
    : participacoesAtivas(comunidadeAtiva?.ministerios).filter((m) => m.funcao === 'lider')
  const fusoDaComunidade = useFusoDaComunidade()
  const fuso = evento?.fuso ?? fusoDaComunidade
  const dia = momentoDoDia(momento)
  // O "hoje" da comunidade pelo relógio do servidor (o mesmo do cartão).
  const hoje = hojeNoFuso(fusoDaComunidade, new Date(momento.agora))
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const notificacoes = usePermissaoDoSistema()
  const otimistas = useRespostasOtimistas()
  const responder = useResponderComDesfazer(comunidadeId)
  const { emCena, mostrar, encerrar } = useEncantoDoInicio()
  const andamento = useAndamentoDoCartao(
    comunidadeId,
    evento?.id ?? null,
    organiza && dia === 'agora',
  )
  const banda = useBandaCompleta(
    comunidadeId,
    evento?.id ?? null,
    organiza && (momento.lider?.convocados ?? 0) > 0,
  )
  // F23: o que a liderança precisa saber e o bloco da comunidade (aniversários).
  const sumidos = useQuantosSumidos(comunidadeId)
  const resumoPronto = useResumoPronto(comunidadeId, hoje)
  const aniversariantes = useAniversariantesDaSemana(comunidadeId, hoje)
  const lembrete = useLembreteDoAniversario()

  const versaoSalva = semInternet ? quandoFoiSalva(salvaEm, new Date(), idioma) : null

  // As partes da pessoa neste encontro, com a resposta em espera (Desfazer) já aplicada.
  const partes: ParteDoMomento[] = momento.suaParte.map((p) => ({
    ...p,
    estado: estadoEfetivo(p.atribuicaoId, p.estado, otimistas),
  }))
  const emEspera = new Set(
    partes.filter((p) => otimistas.has(p.atribuicaoId)).map((p) => p.atribuicaoId),
  )

  const aoEncanto = useCallback(
    (tipo: Parameters<typeof mostrar>[0], texto: string) => void mostrar(tipo, texto),
    [mostrar],
  )

  // O encanto da banda completa: a primeira vez que o líder vê as funções todas confirmadas.
  useEffect(() => {
    if (banda !== null) void mostrar('banda', t('Banda completa: {{n}} de {{n}}.', { n: banda }))
  }, [banda, mostrar, t])

  function aceitar(parte: ParteDoMomento) {
    if (!evento) return
    responder.aceitar({
      atribuicaoId: parte.atribuicaoId,
      eventoInicio: evento.inicio,
      fuso: evento.fuso,
      funcao: parte.funcao,
      etapaTitulo: parte.etapaTitulo,
    })
    aoAceitarConvocacao()
  }
  function recusar(parte: ParteDoMomento) {
    if (!evento) return
    responder.recusar({
      atribuicaoId: parte.atribuicaoId,
      eventoInicio: evento.inicio,
      fuso: evento.fuso,
      funcao: parte.funcao,
      etapaTitulo: parte.etapaTitulo,
    })
  }
  function aceitarDeOutro(item: EscalaDoInicio) {
    responder.aceitar(parteParaResponder(item, fuso))
    aoAceitarConvocacao()
  }
  function recusarDeOutro(item: EscalaDoInicio) {
    responder.recusar(parteParaResponder(item, fuso))
  }

  // "Para responder": o que espera a pessoa em OUTROS encontros (o do cartão responde dentro dele;
  // quem organiza responde aqui também, porque o cartão dela é o da liderança).
  const paraResponder = dados.minhasEscalas.filter(
    (e) => e.estado === 'pendente' && (organiza || !evento || e.eventoId !== evento.id),
  )

  const faixaAoLado =
    emCena && emCena.tipo !== 'tudoEmDia' && emCena.tipo !== 'presenca' ? (
      <FaixaDoEncanto key={emCena.texto} texto={emCena.texto} aoTerminar={encerrar} />
    ) : null

  // Só com o cartão já no encontro seguinte: aí a faixa diz de qual encontro fala (o que acabou).
  const despedida =
    momento.recemTerminado && evento && organiza
      ? textoDaDespedida(momento.recemTerminado, new Date(momento.agora), idioma)
      : momento.recemTerminado?.euServi && !organiza
        ? textoDoObrigado(momento.recemTerminado, new Date(momento.agora), idioma)
        : null

  const cartao = organiza ? (
    <CartaoDoLider
      comunidadeId={comunidadeId}
      momento={momento}
      partes={partes}
      semInternet={semInternet}
      versaoSalva={versaoSalva}
      andamento={andamento.data}
      aoEncanto={aoEncanto}
      rodape={faixaAoLado}
      ministerio={ministerio}
    />
  ) : evento ? (
    <CartaoDoMembro
      momento={momento}
      evento={evento}
      partes={partes}
      emEspera={emEspera}
      semInternet={semInternet}
      versaoSalva={versaoSalva}
      aoAceitar={aceitar}
      aoRecusar={recusar}
      rodape={faixaAoLado}
      ministerio={ministerio}
    />
  ) : (
    <VazioDoMembro
      comLigarOsAvisos={notificacoes === 'negada' || notificacoes === 'nao_perguntada'}
    />
  )

  // Dois ou mais encontros no mesmo dia: o cartão é o próximo e o bloco lista todos (D79).
  const tituloDoBloco = tituloDoBlocoDoDia(momento, idioma)

  // No máximo 2 cartões da liderança de uma vez (F23), nesta ordem: sumidos e resumo do mês. Os
  // aniversários contam à parte: são da comunidade.
  const cartoesDaLideranca = [
    sumidos > 0 ? <AvisoDeSumidos key="sumidos" quantas={sumidos} /> : null,
    resumoPronto ? <CartaoDoResumoPronto key="resumo" resumo={resumoPronto} /> : null,
  ].filter((c) => c !== null)
  const comAniversarios = aniversariantes.length > 0 || lembrete.visivel

  return (
    <>
      <EntradaEmCascata ordem={2}>
        <View style={{ gap: ESPACO.e12 }}>
          {semInternet ? (
            <AvisoDeEspera
              icone="semConexao"
              texto={textoDaCopiaSemInternet(salvaEm, new Date(), idioma)}
            />
          ) : null}
          {despedida ? <LinhaDeDespedida texto={despedida} /> : null}
          {cartao}
        </View>
      </EntradaEmCascata>

      {lidera.length > 0 && !organiza ? (
        <EntradaEmCascata ordem={3}>
          <ProximoDoMinisterio
            comunidadeId={comunidadeId}
            lidera={lidera}
            semEste={evento?.id ?? null}
            fuso={fusoDaComunidade}
            agora={new Date(momento.agora)}
          />
        </EntradaEmCascata>
      ) : null}

      {tituloDoBloco && evento ? (
        <EntradaEmCascata ordem={3}>
          <EncontrosDoDia
            titulo={tituloDoBloco}
            encontros={momento.doDia ?? []}
            idDoCartao={evento.id}
          />
        </EntradaEmCascata>
      ) : null}

      {paraResponder.length > 0 ? (
        <EntradaEmCascata ordem={3}>
          <ParaResponder
            itens={paraResponder}
            fuso={fuso}
            semInternet={semInternet}
            aoAceitar={aceitarDeOutro}
            aoRecusar={recusarDeOutro}
          />
        </EntradaEmCascata>
      ) : null}

      {dados.semana ? (
        <EntradaEmCascata ordem={4}>
          <SuaSemana
            encontros={dados.semana}
            fuso={fuso}
            agora={new Date(momento.agora)}
            podeCriar={podeEmAlgum('evento', 'criar')}
            criarSoNoDia={organiza && !evento}
          />
        </EntradaEmCascata>
      ) : null}

      <EntradaEmCascata ordem={5}>
        <CartaoDoVersiculo />
      </EntradaEmCascata>

      {/* F23: o que a liderança precisa saber; sem nada, o bloco nem ocupa espaço. */}
      {cartoesDaLideranca.length > 0 ? (
        <EntradaEmCascata ordem={5}>
          <View style={{ gap: ESPACO.e12 }}>
            {cartoesDaLideranca.slice(0, MAXIMO_DE_CARTOES_DA_LIDERANCA)}
          </View>
        </EntradaEmCascata>
      ) : null}

      {/* F23: aniversariantes da semana (só com alguém) e o convite discreto a pôr o próprio. */}
      {comAniversarios ? (
        <EntradaEmCascata ordem={6}>
          <View style={{ gap: ESPACO.e12 }}>
            <AniversariantesDaSemana linhas={aniversariantes} />
            <LembreteDoAniversario lembrete={lembrete} />
          </View>
        </EntradaEmCascata>
      ) : null}

      <EntradaEmCascata ordem={7}>
        <ConviteDoInteresse comunidadeId={comunidadeId} organiza={veQuemQuerAjudar} />
      </EntradaEmCascata>

      {(dados.avisos ?? []).length ? (
        <EntradaEmCascata ordem={8}>
          <AvisosDoInicio avisos={dados.avisos ?? []} />
        </EntradaEmCascata>
      ) : null}
    </>
  )
}

function parteParaResponder(item: EscalaDoInicio, fuso: string) {
  return {
    atribuicaoId: item.id,
    eventoInicio: item.eventoInicio,
    fuso,
    funcao: item.funcao,
    etapaTitulo: item.etapaTitulo,
  }
}

/** "Obrigado por servir ontem." (ou "O encontro de ontem terminou. 12 presentes."), com o sol no poente. */
function LinhaDeDespedida({ texto }: { texto: string }) {
  return (
    <View
      testID="linha-de-despedida"
      style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8, minHeight: ALVO }}
    >
      <Sol pose="poente" lado={32} />
      <Texto variante="corpo" peso="medio" style={{ flex: 1 }}>
        {texto}
      </Texto>
    </View>
  )
}

/**
 * Sem encontro marcado, para o membro (3.1 do UX): o sol atrás do horizonte, o que aconteceu e o
 * que vai acontecer. Se os avisos do aparelho estão desligados, o botão "Ligar os avisos".
 */
function VazioDoMembro({ comLigarOsAvisos }: { comLigarOsAvisos: boolean }) {
  const { t } = useIdioma()
  return (
    <Cartao>
      <View style={{ alignItems: 'center', gap: ESPACO.e12 }}>
        <Sol pose="nascendo" lado={104} />
        <Texto variante="tituloItem" style={{ textAlign: 'center' }}>
          {t('Ainda não há encontro marcado.')}
        </Texto>
        <Texto variante="corpo" cor="textoSuave" style={{ textAlign: 'center' }}>
          {t('Quando a liderança marcar o próximo, ele aparece aqui e você recebe um aviso.')}
        </Texto>
        {comLigarOsAvisos ? (
          <Botao titulo={t('Ligar os avisos')} aoPressionar={() => router.push('/notificacoes')} />
        ) : null}
      </View>
    </Cartao>
  )
}
