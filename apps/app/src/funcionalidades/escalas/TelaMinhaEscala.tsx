import type { Idioma } from '@uj/dominio'
import { ESPACO, RAIO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, useWindowDimensions, View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import type { EstadoDaAtribuicao, MinhaEscala } from '@/servicos/contratoDosEventos'
import { BotaoIcone } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip, type PropsDoChip } from '@/ui/Chip'
import { BlocoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { Interruptor } from '@/ui/Interruptor'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import {
  dataDoInstante,
  diaDaSemana,
  diasCurtos,
  formatarDataPorExtenso,
  gradeDoMes,
  hojeNoFuso,
  nomeDoMesEAno,
  somarMeses,
  type DataLocal,
} from '@/utilidades/datas'

import { CALENDARIO } from '../agenda/medidas'
import { diaEMesCurto, nomeDaParte } from '../agenda/semanas'
import { useFusoDaComunidade, useMeuVinculo } from '../comunidade/consultas'
import { MOTIVO_SO_PARA_CONSULTA, useSoParaConsulta } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import {
  useDisponibilidade,
  useMinhasEscalas,
  useNaoPossoNaSemana,
  useNaoPossoNoDia,
  useRegrasDaSemana,
} from './consultas'
import { chaveDaRegra, nomeDaRegra, opcoesDaSemana, type RegraDaSemana } from './regrasDaSemana'

const INICIAIS_DOS_DIAS: Readonly<Record<Idioma, readonly string[]>> = {
  'pt-BR': ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'],
  en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  es: ['D', 'L', 'M', 'M', 'J', 'V', 'S'],
}
/** A partir desta escala de fonte, sete colunas não cabem: o mês vira lista de dias. */
const ESCALA_DA_LISTA = 1.35

/** Como a própria pessoa lê a situação da sua parte (D140): frase em primeira pessoa e ícone. */
const SITUACAO_DA_PARTE: Readonly<
  Record<
    EstadoDaAtribuicao,
    {
      texto: string
      tom: NonNullable<PropsDoChip['tom']>
      icone: NonNullable<PropsDoChip['icone']>
    }
  >
> = {
  pendente: { texto: paraTraduzir('Espera a sua resposta'), tom: 'alerta', icone: 'relogio' },
  confirmada: { texto: paraTraduzir('Você confirmou'), tom: 'sucesso', icone: 'check' },
  substituicao_pedida: { texto: paraTraduzir('Você pediu troca'), tom: 'info', icone: 'trocar' },
  recusada: { texto: paraTraduzir('Você avisou que não pode'), tom: 'erro', icone: 'fechar' },
}
/** O que pede resposta vem antes na fala e no chip de um encontro com mais de uma parte. */
const PESO_DA_SITUACAO: Readonly<Record<EstadoDaAtribuicao, number>> = {
  pendente: 0,
  substituicao_pedida: 1,
  confirmada: 2,
  recusada: 3,
}

interface EncontroDaEscala {
  eventoId: string
  titulo: string
  inicio: string
  cancelado: boolean
  partes: MinhaEscala[]
  situacao: EstadoDaAtribuicao
}

/** As partes da pessoa, uma linha por encontro; rascunho não saiu e fica de fora. */
export function encontrosDaEscala(escalas: readonly MinhaEscala[]): EncontroDaEscala[] {
  const porEvento = new Map<string, EncontroDaEscala>()
  for (const e of escalas) {
    if (e.eventoStatus === 'rascunho') continue
    const atual = porEvento.get(e.eventoId)
    if (!atual) {
      porEvento.set(e.eventoId, {
        eventoId: e.eventoId,
        titulo: e.eventoTitulo,
        inicio: e.eventoInicio,
        cancelado: e.eventoStatus === 'cancelado',
        partes: [e],
        situacao: e.estado,
      })
      continue
    }
    atual.partes.push(e)
    if (PESO_DA_SITUACAO[e.estado] < PESO_DA_SITUACAO[atual.situacao]) atual.situacao = e.estado
  }
  return [...porEvento.values()].sort((a, b) => a.inicio.localeCompare(b.inicio))
}

/** "Você marcou 3 dias: 18, 24 e 31 de dez." (a frase do protótipo, com o mês em cada dia). */
export function resumoDosDias(dias: readonly DataLocal[], t: Traduzir, idioma: Idioma): string {
  if (dias.length === 0)
    return t('Nenhum dia marcado. A liderança pode chamar você em qualquer dia.')
  const nomes = dias.map((d) => diaEMesCurto(d, idioma))
  const lista =
    nomes.length === 1
      ? (nomes[0] ?? '')
      : t('{{primeiros}} e {{ultimo}}', {
          primeiros: nomes.slice(0, -1).join(', '),
          ultimo: nomes[nomes.length - 1] ?? '',
        })
  return dias.length === 1
    ? t('Você marcou 1 dia: {{dias}}.', { dias: lista })
    : t('Você marcou {{n}} dias: {{dias}}.', { n: dias.length, dias: lista })
}

/**
 * "Minha escala" (versão C, D140): as partes da pessoa nos próximos encontros, cada uma com a
 * situação em palavras, e "Dias em que não posso": o mês, em que tocar num dia marca ou desmarca.
 * A liderança vê esses dias antes de chamar alguém (montar o encontro). É o único lugar do app
 * onde a pessoa diz os dias em que não pode (D98).
 */
export function TelaMinhaEscala() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Minha escala')}>
        <SemComunidade />
      </Tela>
    )
  }
  return <MinhaEscalaNaComunidade key={comunidadeAtiva.id} comunidadeId={comunidadeAtiva.id} />
}

function MinhaEscalaNaComunidade({ comunidadeId }: { comunidadeId: string }) {
  const { t, idioma } = useIdioma()
  const fuso = useFusoDaComunidade()
  const escalas = useMinhasEscalas(comunidadeId)
  const encontros = encontrosDaEscala(escalas.data ?? [])

  return (
    <Tela pilha titulo={t('Minha escala')} rolar>
      {escalas.isPending ? (
        <Esqueleto rotulo={t('Carregando a sua escala')}>
          <BlocoDeEsqueleto altura={160} raio={RAIO.cartao} />
        </Esqueleto>
      ) : escalas.error ? (
        <AvisoDeFalha
          erro={escalas.error}
          titulo={t('Não deu para carregar a sua escala')}
          aoTentarDeNovo={() => void escalas.refetch()}
        />
      ) : encontros.length === 0 ? (
        <EstadoVazio
          icone="agenda"
          titulo={t('Nenhuma parte nos próximos encontros.')}
          descricao={t('Quando a liderança chamar você, aparece aqui.')}
        />
      ) : (
        <Cartao lista>
          <Lista>
            {encontros.map((e) => {
              const dia = dataDoInstante(e.inicio, fuso)
              const situacao = SITUACAO_DA_PARTE[e.situacao]
              const partes = e.partes.map((p) => nomeDaParte(p, idioma)).join(', ')
              return (
                <LinhaDeLista
                  key={e.eventoId}
                  data={{
                    dia: String(Number(dia.slice(8, 10))),
                    mes: diasCurtos(idioma)[diaDaSemana(dia)] ?? '',
                  }}
                  titulo={e.titulo}
                  descricao={partes}
                  abaixo={
                    e.cancelado ? (
                      <Chip texto={t('Cancelado')} tom="erro" icone="fechar" />
                    ) : (
                      <Chip texto={t(situacao.texto)} tom={situacao.tom} icone={situacao.icone} />
                    )
                  }
                  rotuloAcessivel={[
                    e.titulo,
                    formatarDataPorExtenso(dia, false, idioma),
                    partes,
                    e.cancelado ? t('Cancelado') : t(situacao.texto),
                  ].join('. ')}
                  aoPressionar={() =>
                    router.push({
                      pathname: '/evento/[eventoId]',
                      params: { eventoId: e.eventoId },
                    })
                  }
                />
              )
            })}
          </Lista>
        </Cartao>
      )}
      <DiasEmQueNaoPosso comunidadeId={comunidadeId} hoje={hojeNoFuso(fuso)} />
      <TodaSemana comunidadeId={comunidadeId} />
    </Tela>
  )
}

function DiasEmQueNaoPosso({ comunidadeId, hoje }: { comunidadeId: string; hoje: DataLocal }) {
  const { t, idioma } = useIdioma()
  const { fontScale } = useWindowDimensions()
  const eu = useMeuVinculo()
  const { comunidadeAtiva } = useSessao()
  const soConsulta = useSoParaConsulta()
  const [referencia, setReferencia] = useState<DataLocal>(hoje)
  const [otimista, setOtimista] = useState<Readonly<Record<string, boolean>>>({})
  const dias = gradeDoMes(referencia)
  const mes = referencia.slice(0, 7)
  const disponibilidade = useDisponibilidade(comunidadeId, dias[0] ?? hoje, dias[41] ?? hoje)
  const marcar = useNaoPossoNoDia(comunidadeId)
  // Quem organiza recebe a disponibilidade de todos: aqui vale só a da própria pessoa. Enquanto o
  // vínculo não chega, só o membro (que recebe só a sua) vê os dias.
  const daPessoa = (vinculoId: string) =>
    eu !== null ? vinculoId === eu : comunidadeAtiva?.papel === 'membro'
  const naoPossoNoServidor = new Set(
    (disponibilidade.data ?? [])
      .filter((d) => daPessoa(d.vinculo_id) && !d.disponivel)
      .map((d) => d.data),
  )
  const naoPosso = (dia: DataLocal) => otimista[dia] ?? naoPossoNoServidor.has(dia)
  const marcados = dias.filter((d) => d.startsWith(mes) && d >= hoje && naoPosso(d))
  const doMesAtual = mes === hoje.slice(0, 7)

  function tocar(dia: DataLocal) {
    if (dia < hoje || soConsulta) return
    const proximo = !naoPosso(dia)
    setOtimista((o) => ({ ...o, [dia]: proximo }))
    marcar.mutate(
      { data: dia, naoPosso: proximo },
      {
        onSettled: () =>
          setOtimista((o) => Object.fromEntries(Object.entries(o).filter(([d]) => d !== dia))),
      },
    )
  }

  return (
    <Secao titulo={t('Dias em que não posso')} estilo="titulo">
      <Texto variante="corpo" cor="textoSuave">
        {soConsulta
          ? t(MOTIVO_SO_PARA_CONSULTA)
          : t('Toque nos dias. A liderança vê antes de chamar você.')}
      </Texto>
      <Cartao>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
          <Texto variante="tituloItem" aria-live="polite" style={{ flex: 1 }}>
            {nomeDoMesEAno(referencia, idioma)}
          </Texto>
          <BotaoIcone
            icone="voltar"
            rotulo={t('Mês anterior')}
            desabilitado={doMesAtual}
            aoPressionar={() => setReferencia((r) => somarMeses(r, -1))}
          />
          <BotaoIcone
            icone="avancar"
            rotulo={t('Próximo mês')}
            aoPressionar={() => setReferencia((r) => somarMeses(r, 1))}
          />
        </View>
        {disponibilidade.isPending ? (
          <Esqueleto rotulo={t('Carregando o calendário')}>
            <BlocoDeEsqueleto altura={280} raio={RAIO.cartao} />
          </Esqueleto>
        ) : disponibilidade.error ? (
          <AvisoDeFalha
            erro={disponibilidade.error}
            titulo={t('Não deu para carregar o calendário')}
            aoTentarDeNovo={() => void disponibilidade.refetch()}
          />
        ) : fontScale >= ESCALA_DA_LISTA ? (
          <Lista>
            {dias
              .filter((d) => d.startsWith(mes) && d >= hoje)
              .map((dia) => (
                <LinhaDeLista
                  key={dia}
                  titulo={formatarDataPorExtenso(dia, false, idioma)}
                  {...(naoPosso(dia) ? { descricao: t('Não posso') } : {})}
                  rotuloAcessivel={rotuloDoDia(dia, hoje, naoPosso(dia), t, idioma)}
                  semSeta
                  marcada={naoPosso(dia)}
                  desabilitada={soConsulta}
                  aoPressionar={() => tocar(dia)}
                />
              ))}
          </Lista>
        ) : (
          <View>
            <View
              style={{ flexDirection: 'row', marginBottom: ESPACO.e8 }}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {INICIAIS_DOS_DIAS[idioma].map((d, i) => (
                <Texto
                  key={i}
                  variante="sobrancelha"
                  cor="textoSuave"
                  centralizado
                  style={{ flex: 1 }}
                >
                  {d}
                </Texto>
              ))}
            </View>
            {Array.from({ length: 6 }, (_, s) => dias.slice(s * 7, s * 7 + 7))
              .filter((semana) => semana.some((d) => d.startsWith(mes)))
              .map((semana) => (
                <View key={semana[0]} style={{ flexDirection: 'row' }}>
                  {semana.map((dia) =>
                    dia.startsWith(mes) ? (
                      <DiaDoMes
                        key={dia}
                        dia={dia}
                        hoje={hoje}
                        marcado={naoPosso(dia)}
                        bloqueado={dia < hoje || soConsulta}
                        aoTocar={tocar}
                      />
                    ) : (
                      <View key={dia} style={{ flex: 1 }} />
                    ),
                  )}
                </View>
              ))}
          </View>
        )}
        <Texto variante="meta" cor="textoSuave" aria-live="polite">
          {resumoDosDias(marcados, t, idioma)}
        </Texto>
        {marcar.error ? (
          <AvisoDeFalha erro={marcar.error} titulo={t('O dia não foi guardado')} />
        ) : null}
      </Cartao>
    </Secao>
  )
}

/** O que o leitor de tela diz de um dia, na grade e na lista: "segunda-feira, 14 de dezembro, hoje, não posso". */
/**
 * "Todo domingo de manhã" (D141): para quem tem um compromisso que se repete. Oferece os horários
 * em que a comunidade se encontra e os que a pessoa já marcou; ligado quer dizer "não posso".
 */
function TodaSemana({ comunidadeId }: { comunidadeId: string }) {
  const { t } = useIdioma()
  const soConsulta = useSoParaConsulta()
  const semana = useRegrasDaSemana(comunidadeId)
  const marcar = useNaoPossoNaSemana(comunidadeId)
  const [otimista, setOtimista] = useState<Readonly<Record<string, boolean>>>({})
  if (!semana.data) return null
  const minhas = new Set(semana.data.regras.map(chaveDaRegra))
  const opcoes = opcoesDaSemana(semana.data.regras, semana.data.horarios)

  function mudar(r: RegraDaSemana, naoPosso: boolean) {
    const chave = chaveDaRegra(r)
    setOtimista((o) => ({ ...o, [chave]: naoPosso }))
    marcar.mutate(
      { ...r, naoPosso },
      {
        onSettled: () =>
          setOtimista((o) => Object.fromEntries(Object.entries(o).filter(([c]) => c !== chave))),
      },
    )
  }

  return (
    <Secao titulo={t('Toda semana')} estilo="titulo">
      <Texto variante="corpo" cor="textoSuave">
        {t('Para quem tem um compromisso que se repete. Ligado quer dizer que você não pode.')}
      </Texto>
      <Cartao intervalo={0}>
        <Lista>
          {opcoes.map((r) => {
            const chave = chaveDaRegra(r)
            const ligado = otimista[chave] ?? minhas.has(chave)
            return (
              <Interruptor
                key={chave}
                rotulo={nomeDaRegra(r, t)}
                descricao={ligado ? t('Não posso') : t('Posso')}
                ligado={ligado}
                desabilitado={soConsulta}
                aoMudar={(v) => mudar(r, v)}
              />
            )
          })}
        </Lista>
      </Cartao>
      {marcar.error ? (
        <AvisoDeFalha erro={marcar.error} titulo={t('A escolha não foi guardada')} />
      ) : null}
    </Secao>
  )
}

function rotuloDoDia(
  dia: DataLocal,
  hoje: DataLocal,
  marcado: boolean,
  t: Traduzir,
  idioma: Idioma,
): string {
  return [
    formatarDataPorExtenso(dia, false, idioma),
    dia === hoje ? t('hoje') : null,
    marcado ? t('não posso') : null,
  ]
    .filter(Boolean)
    .join(', ')
}

/**
 * Um dia do mês: marcado é "não posso", com o fundo lilás, a borda e o número riscado (a forma
 * diz junto com a cor). Hoje tem o círculo cheio; dia que passou não se toca.
 */
function DiaDoMes({
  dia,
  hoje,
  marcado,
  bloqueado,
  aoTocar,
}: {
  dia: DataLocal
  hoje: DataLocal
  marcado: boolean
  bloqueado: boolean
  aoTocar: (dia: DataLocal) => void
}) {
  const { cores } = useTema()
  const { t, idioma } = useIdioma()
  const ehHoje = dia === hoje
  const rotulo = rotuloDoDia(dia, hoje, marcado, t, idioma)
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: bloqueado, checked: marcado }}
      aria-checked={marcado}
      disabled={bloqueado}
      onPress={() => aoTocar(dia)}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: CALENDARIO.celula,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: RAIO.pilula,
        backgroundColor: pressed ? cores.pressionado : marcado ? cores.infoFundo : 'transparent',
        borderWidth: marcado ? 2 : 0,
        borderColor: cores.info,
      })}
    >
      <View
        style={{
          width: CALENDARIO.circulo,
          height: CALENDARIO.circulo,
          borderRadius: RAIO.pilula,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: ehHoje && !marcado ? cores.primaria : 'transparent',
        }}
      >
        <Texto
          variante="corpo"
          peso={marcado || ehHoje ? 'forte' : 'medio'}
          cor={ehHoje && !marcado ? 'sobrePrimaria' : dia < hoje ? 'textoSuave' : 'texto'}
          centralizado
          tabular
          maxFontSizeMultiplier={ESCALA_DA_LISTA}
          style={marcado ? { textDecorationLine: 'line-through' } : undefined}
        >
          {Number(dia.slice(8, 10))}
        </Texto>
      </View>
    </Pressable>
  )
}
