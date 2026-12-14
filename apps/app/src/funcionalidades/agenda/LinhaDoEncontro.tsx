import { ALTURA, ESPACO, RITMO } from '@uj/tokens'
import { Pressable, View } from 'react-native'

import { useIdioma } from '@/i18n'
import type { MinhaEscala, ResumoDoEvento } from '@/servicos/contratoDosEventos'
import { Chip } from '@/ui/Chip'
import { DeslizarParaResponder } from '@/ui/DeslizarParaResponder'
import { Icone } from '@/ui/Icone'
import { ColunaDeHora } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { falarQuando, formatarHora } from '@/utilidades/datas'

import { useTravaDeGravacao } from '../comunidade/permissoes'
import { estadoEfetivo, type RespostaOtimista } from '../escalas/respostasOtimistas'
import { EtiquetaDoMinisterio, falaDoMinisterio } from '../ministerios/EtiquetaDoMinisterio'
import { NOME_DO_STATUS } from '../eventos/nomes'
import { AvisoDeHorario } from './AvisoDeHorario'
import { nomeDaParte, textoDaSuaParte, type ParteDaPessoa } from './semanas'

/** A convocação deste encontro que espera resposta (em rascunho ela ainda não saiu: não há o que responder). */
export function convocacaoPendente(
  evento: Pick<ResumoDoEvento, 'status'>,
  partes: readonly MinhaEscala[],
  otimistas: ReadonlyMap<string, RespostaOtimista>,
): MinhaEscala | null {
  if (evento.status !== 'publicado') return null
  return partes.find((p) => estadoEfetivo(p.id, p.estado, otimistas) === 'pendente') ?? null
}

/**
 * Como está a escala do encontro, para quem pode montá-la (D126): falta chamar gente, todos
 * confirmaram, ou quantos de quantos. `null` quando não há o que dizer (rascunho, cancelado,
 * encontro sem roteiro ou API anterior sem as contagens).
 */
export type EstadoDaEscala =
  | { tipo: 'falta' }
  | { tipo: 'todos' }
  | { tipo: 'parcial'; confirmados: number; convocados: number }

export function estadoDaEscala(
  evento: Pick<ResumoDoEvento, 'status' | 'quantidadeDeEtapas' | 'convocados' | 'confirmados'>,
): EstadoDaEscala | null {
  if (evento.status !== 'publicado' && evento.status !== 'adiado') return null
  const { convocados, confirmados } = evento
  if (convocados === undefined || confirmados === undefined) return null
  if (convocados === 0) return evento.quantidadeDeEtapas > 0 ? { tipo: 'falta' } : null
  if (confirmados >= convocados) return { tipo: 'todos' }
  return { tipo: 'parcial', confirmados, convocados }
}

export interface PropsDaLinhaDoEncontro {
  evento: ResumoDoEvento
  /** As convocações da própria pessoa neste encontro (a recusada fica de fora do "Você:"). */
  partes: readonly MinhaEscala[]
  /** A pessoa tem inscrição ativa neste encontro. */
  inscrito: boolean
  /** Respostas dadas e ainda em espera do Desfazer: valem mais que as do servidor. */
  otimistas: ReadonlyMap<string, RespostaOtimista>
  /** Sem internet: Aceitar e Não posso ir ficam desabilitados com o motivo escrito. */
  semInternet: boolean
  /** "Ao mesmo tempo que Culto (16:00)": o aviso discreto de encontros que se encostam no dia (D79). */
  aviso?: string | null
  /** A pessoa pode montar a escala deste encontro: a linha mostra como ela está (D126). */
  organiza?: boolean
  aoAbrir: () => void
  /** Pressionar e segurar: o menu da linha (o mesmo que o "Mais" do encontro). */
  aoSegurar: () => void
  aoAceitar: (parte: MinhaEscala) => void
  aoRecusar: (parte: MinhaEscala) => void
}

/**
 * A linha do encontro na Agenda (D69, seção 3.3; D79): a linha mora debaixo do cabeçalho do DIA,
 * então à esquerda vai a hora, não a data. Depois o título, o local, e SEMPRE a linha "Você: ..."
 * quando há parte (ou "Inscrito"). Mora dentro da lista do dia (D119). Com a convocação pendente, é um
 * cartão à parte, o de resposta: "Aceitar" e "Não posso ir" direto nela, com o deslizar como
 * atalho (nunca o único caminho). Depois de aceitar, a linha vira "Você: Louvor · Vocal" com o
 * chip "Confirmado" e os botões somem.
 */
export function LinhaDoEncontro({
  evento,
  partes,
  inscrito,
  otimistas,
  semInternet,
  aviso = null,
  organiza = false,
  aoAbrir,
  aoSegurar,
  aoAceitar,
  aoRecusar,
}: PropsDaLinhaDoEncontro) {
  const { t, idioma } = useIdioma()
  const trava = useTravaDeGravacao(semInternet, t('Precisa de internet para responder.'))
  const efetivas = partes.map((p) => ({ ...p, estado: estadoEfetivo(p.id, p.estado, otimistas) }))
  const pendente = convocacaoPendente(evento, partes, otimistas)
  const daPessoa: ParteDaPessoa[] = efetivas.map((p) => ({
    funcao: p.funcao,
    etapaTitulo: p.etapaTitulo,
    estado: p.estado,
  }))
  const voce = textoDaSuaParte(daPessoa, idioma)
  const confirmada = efetivas.some((p) => p.estado === 'confirmada')

  if (pendente) {
    return (
      <DeslizarParaResponder
        titulo={evento.titulo}
        {...(evento.localNome ? { descricao: evento.localNome } : {})}
        inicio={<ColunaDeHora inicio={formatarHora(evento.inicio, evento.fuso)} />}
        extra={
          <View style={{ gap: ESPACO.e8, alignItems: 'flex-start' }}>
            <Chip situacao="aguardando" texto={t('Aguardando sua resposta')} />
            <EtiquetaDoMinisterio ministerio={evento.ministerio} />
            <Texto variante="apoio">
              {t('Você: {{partes}}', { partes: nomeDaParte(pendente, idioma) })}
            </Texto>
            {aviso ? <AvisoDeHorario texto={aviso} /> : null}
          </View>
        }
        aoPressionar={aoAbrir}
        aoAceitar={() => aoAceitar(pendente)}
        aoRecusar={() => aoRecusar(pendente)}
        desabilitado={trava.travado}
        {...(trava.motivo ? { motivo: trava.motivo } : {})}
      />
    )
  }

  return (
    <LinhaSimples
      evento={evento}
      voce={voce}
      confirmada={confirmada}
      inscrito={inscrito}
      aviso={aviso}
      escala={organiza ? estadoDaEscala(evento) : null}
      aoAbrir={aoAbrir}
      aoSegurar={aoSegurar}
    />
  )
}

function LinhaSimples({
  evento,
  voce,
  confirmada,
  inscrito,
  aviso,
  escala,
  aoAbrir,
  aoSegurar,
}: {
  evento: ResumoDoEvento
  voce: string | null
  confirmada: boolean
  inscrito: boolean
  aviso: string | null
  escala: EstadoDaEscala | null
  aoAbrir: () => void
  aoSegurar: () => void
}) {
  const { cores } = useTema()
  const { t, idioma } = useIdioma()
  const situacao =
    evento.status === 'rascunho' ? (
      <Chip situacao="rascunho" />
    ) : evento.status === 'cancelado' ? (
      <Chip texto={t(NOME_DO_STATUS.cancelado)} tom="erro" icone="fechar" />
    ) : evento.status === 'adiado' ? (
      <Chip texto={t(NOME_DO_STATUS.adiado)} tom="alerta" icone="relogio" />
    ) : null
  const textoDaEscala = !escala
    ? null
    : escala.tipo === 'falta'
      ? t('Falta montar a escala')
      : escala.tipo === 'todos'
        ? t('Todos confirmaram')
        : t('{{confirmados}} de {{convocados}} confirmaram', {
            confirmados: escala.confirmados,
            convocados: escala.convocados,
          })
  const falado = [
    evento.titulo,
    falarQuando(evento.inicio, evento.fuso, idioma),
    evento.localNome ? t('local: {{local}}', { local: evento.localNome }) : null,
    falaDoMinisterio(evento.ministerio),
    voce ?? (inscrito ? t('Você está inscrito') : null),
    textoDaEscala,
    evento.status === 'publicado' ? null : t(NOME_DO_STATUS[evento.status]),
    aviso,
  ]
    .filter(Boolean)
    .join('. ')

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={falado}
      accessibilityActions={[{ name: 'maisAcoes', label: t('Mais ações do encontro') }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === 'maisAcoes') aoSegurar()
      }}
      onPress={aoAbrir}
      onLongPress={aoSegurar}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: ESPACO.e12,
        minHeight: ALTURA.linha,
        paddingHorizontal: RITMO.recuoDoCartao,
        paddingVertical: ESPACO.e12,
        backgroundColor: pressed ? cores.pressionado : 'transparent',
      })}
    >
      <ColunaDeHora inicio={formatarHora(evento.inicio, evento.fuso)} />
      <View style={{ flex: 1, gap: ESPACO.e4 }}>
        <Texto variante="tituloItem">{evento.titulo}</Texto>
        {evento.localNome ? (
          <Texto variante="apoio" cor="textoSuave">
            {evento.localNome}
          </Texto>
        ) : null}
        {escala && textoDaEscala ? (
          <Chip
            texto={textoDaEscala}
            tom={escala.tipo === 'todos' ? 'sucesso' : 'alerta'}
            icone={escala.tipo === 'todos' ? 'check' : 'espera'}
          />
        ) : null}
        {voce || inscrito || situacao || evento.ministerio ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: ESPACO.e8,
              marginTop: ESPACO.e4,
            }}
          >
            {voce ? (
              <Texto variante="apoio">{voce}</Texto>
            ) : inscrito ? (
              <Texto variante="apoio">{t('Inscrito')}</Texto>
            ) : null}
            {confirmada ? <Chip situacao="aceitou" /> : null}
            {!voce && inscrito ? <Chip situacao="aceitou" texto={t('Inscrição feita')} /> : null}
            {situacao}
            <EtiquetaDoMinisterio ministerio={evento.ministerio} />
          </View>
        ) : null}
        {aviso ? <AvisoDeHorario texto={aviso} /> : null}
      </View>
      <Icone nome="avancar" cor={cores.textoSuave} tamanho={18} />
    </Pressable>
  )
}
