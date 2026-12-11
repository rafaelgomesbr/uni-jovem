import type { Idioma } from '@uj/dominio'
import { ESPACO, RAIO } from '@uj/tokens'
import { useState } from 'react'
import { Pressable, useWindowDimensions, View } from 'react-native'

import { useIdioma } from '@/i18n'
import { BotaoIcone } from '@/ui/Botao'
import { Esqueleto, BlocoDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { Icone } from '@/ui/Icone'
import { Interruptor } from '@/ui/Interruptor'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { useAnunciar } from '@/ui/useAnunciar'
import {
  formatarDataPorExtenso,
  gradeDoMes,
  nomeDoMesEAno,
  somarMeses,
  type DataLocal,
} from '@/utilidades/datas'

import { useMeuVinculo } from '../comunidade/consultas'
import { MOTIVO_SO_PARA_CONSULTA, useSoParaConsulta } from '../comunidade/permissoes'
import { useDisponibilidade } from '../escalas/consultas'
import { useEventosNoPeriodo } from '../eventos/consultas'
import { agruparPorDia, contarEventos, intervaloDoModo, limitesParaApi } from './calendario'
import { useInformarDisponibilidade } from './consultas'
import { CALENDARIO } from './medidas'
import { diaEMesCurto } from './semanas'

const INICIAIS_DOS_DIAS: Readonly<Record<Idioma, readonly string[]>> = {
  'pt-BR': ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'],
  en: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  es: ['D', 'L', 'M', 'M', 'J', 'V', 'S'],
}
/** A partir desta escala de fonte, sete colunas não cabem: o mês vira lista de dias. */
const ESCALA_DA_LISTA = 1.35

interface Props {
  aberta: boolean
  aoFechar: () => void
  comunidadeId: string
  fuso: string
  hoje: DataLocal
  /** Abre já no modo "Dias em que posso ajudar" (o vazio de "Só o que é meu" leva direto). */
  modoDeAjudaInicial?: boolean
  /** Tocar num dia (fora do modo de ajuda) fecha a folha e leva a lista a esse dia. */
  aoEscolherDia: (dia: DataLocal) => void
}

/**
 * Calendário numa FOLHA (D69, seção 3.3): o mês, com o encontro de cada dia marcado, e um
 * interruptor "Dias em que posso ajudar" (a antiga Disponibilidade da aba Escalas). Com o
 * interruptor desligado, tocar num dia leva a Agenda a ele; ligado, tocar marca ou desmarca
 * "Posso ajudar" (ícone de check e texto, cor nunca é o único sinal), e o app responde na hora.
 */
export function CalendarioEmFolha({
  aberta,
  aoFechar,
  comunidadeId,
  fuso,
  hoje,
  modoDeAjudaInicial = false,
  aoEscolherDia,
}: Props) {
  const { fontScale } = useWindowDimensions()
  const { t, idioma } = useIdioma()
  const eu = useMeuVinculo()
  const [referencia, setReferencia] = useState<DataLocal>(hoje)
  // O que o pedido de fora quer (o vazio de "Só o que é meu"): vale ao abrir.
  const [modoDeAjudaPedido, setModoDeAjuda] = useState(modoDeAjudaInicial)
  // ADR 0011: só para consulta, marcar dia é gravar. O calendário continua, sem o modo de marcar,
  // e o interruptor diz o porquê (nada marca na tela para depois voltar atrás).
  const soConsulta = useSoParaConsulta()
  const modoDeAjuda = modoDeAjudaPedido && !soConsulta
  const [otimista, setOtimista] = useState<Readonly<Record<string, boolean>>>({})
  const intervalo = intervaloDoModo('mes', referencia)
  const { de, ate } = limitesParaApi(intervalo, fuso)
  const eventos = useEventosNoPeriodo(aberta ? comunidadeId : null, de, ate)
  const disponibilidade = useDisponibilidade(
    aberta ? comunidadeId : null,
    intervalo.inicio,
    intervalo.fim,
  )
  const informar = useInformarDisponibilidade(comunidadeId)
  const porDia = agruparPorDia(eventos.data ?? [])
  const minhas = new Map(
    (disponibilidade.data ?? [])
      .filter((d) => eu === null || d.vinculo_id === eu)
      .map((d) => [d.data, d.disponivel]),
  )
  const posso = (dia: DataLocal) => otimista[dia] ?? minhas.get(dia) === true
  // Todos os dias da grade, inclusive os do mês vizinho que aparecem nela (eles também são
  // marcáveis): no fim do mês, o sábado desta semana pode ser do mês seguinte.
  const marcados = gradeDoMes(referencia)
    .filter((d) => posso(d))
    .map((d) => diaEMesCurto(d, idioma))

  function tocar(dia: DataLocal) {
    if (!modoDeAjuda) {
      aoEscolherDia(dia)
      return
    }
    if (dia < hoje) return
    const disponivel = !posso(dia)
    setOtimista((o) => ({ ...o, [dia]: disponivel }))
    informar.mutate(
      { data: dia, disponivel },
      {
        onSettled: () =>
          setOtimista((o) => Object.fromEntries(Object.entries(o).filter(([d]) => d !== dia))),
      },
    )
  }

  // O mês está no título da folha: quem ouve a tela precisa saber que ele mudou.
  useAnunciar(aberta ? nomeDoMesEAno(referencia, idioma) : null, { soMudancas: true })

  const emLista = fontScale >= ESCALA_DA_LISTA
  const dias = gradeDoMes(referencia)
  const mes = referencia.slice(0, 7)

  return (
    <FolhaNaTela aberta={aberta} titulo={nomeDoMesEAno(referencia, idioma)} aoFechar={aoFechar}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
        <Texto variante="apoio" cor="textoSuave" style={{ flex: 1 }}>
          {t('Os dias com um ponto têm encontro.')}
        </Texto>
        <BotaoIcone
          icone="voltar"
          rotulo={t('Mês anterior')}
          aoPressionar={() => setReferencia((r) => somarMeses(r, -1))}
        />
        <BotaoIcone
          icone="avancar"
          rotulo={t('Próximo mês')}
          aoPressionar={() => setReferencia((r) => somarMeses(r, 1))}
        />
      </View>
      {eventos.isPending || disponibilidade.isPending ? (
        <Esqueleto rotulo={t('Carregando o calendário')}>
          <BlocoDeEsqueleto altura={280} raio={RAIO.cartao} />
        </Esqueleto>
      ) : eventos.error || disponibilidade.error ? (
        <AvisoDeFalha
          erro={eventos.error ?? disponibilidade.error}
          titulo={t('Não deu para carregar o calendário')}
          aoTentarDeNovo={() => {
            void eventos.refetch()
            void disponibilidade.refetch()
          }}
        />
      ) : emLista ? (
        <Lista>
          {dias
            .filter(
              (d) =>
                d.startsWith(mes) &&
                (modoDeAjuda ? d >= hoje : (porDia.get(d)?.length ?? 0) > 0 || d === hoje),
            )
            .map((dia) => (
              <LinhaDeLista
                key={dia}
                icone="agenda"
                titulo={
                  dia === hoje
                    ? t('{{data}} (hoje)', { data: formatarDataPorExtenso(dia, false, idioma) })
                    : formatarDataPorExtenso(dia, false, idioma)
                }
                descricao={
                  modoDeAjuda && posso(dia)
                    ? t('Posso ajudar. {{encontros}}', {
                        encontros: contarEventos(porDia.get(dia)?.length ?? 0, idioma),
                      })
                    : contarEventos(porDia.get(dia)?.length ?? 0, idioma)
                }
                semSeta
                {...(modoDeAjuda ? { marcada: posso(dia) } : {})}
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
          {Array.from({ length: 6 }, (_, s) => dias.slice(s * 7, s * 7 + 7)).map((semana) => (
            <View key={semana[0]} style={{ flexDirection: 'row' }}>
              {semana.map((dia) => (
                <CelulaDoCalendario
                  key={dia}
                  dia={dia}
                  hoje={hoje}
                  doMes={dia.startsWith(mes)}
                  encontros={porDia.get(dia)?.length ?? 0}
                  posso={posso(dia)}
                  modoDeAjuda={modoDeAjuda}
                  passado={dia < hoje}
                  aoTocar={tocar}
                />
              ))}
            </View>
          ))}
        </View>
      )}
      <Interruptor
        rotulo={t('Dias em que posso ajudar')}
        descricao={
          soConsulta
            ? t(MOTIVO_SO_PARA_CONSULTA)
            : modoDeAjuda
              ? t('Ligado: toque nos dias em que você pode')
              : t('Toque nos dias para marcar')
        }
        ligado={modoDeAjuda}
        desabilitado={soConsulta}
        aoMudar={setModoDeAjuda}
      />
      {informar.error ? <AvisoDeFalha erro={informar.error} /> : null}
      {modoDeAjuda ? (
        <Texto variante="meta" cor="textoSuave">
          {marcados.length > 0
            ? t('Posso ajudar: {{dias}}.', { dias: marcados.join(', ') })
            : t('Nenhum dia marcado. A organização vê isso ao montar o encontro.')}
        </Texto>
      ) : null}
    </FolhaNaTela>
  )
}

function CelulaDoCalendario({
  dia,
  hoje,
  doMes,
  encontros,
  posso,
  modoDeAjuda,
  passado,
  aoTocar,
}: {
  dia: DataLocal
  hoje: DataLocal
  doMes: boolean
  encontros: number
  posso: boolean
  modoDeAjuda: boolean
  passado: boolean
  aoTocar: (dia: DataLocal) => void
}) {
  const { cores } = useTema()
  const { t, idioma } = useIdioma()
  const ehHoje = dia === hoje
  const bloqueada = modoDeAjuda && passado
  const rotulo = [
    formatarDataPorExtenso(dia, true, idioma),
    ehHoje ? t('hoje') : null,
    contarEventos(encontros, idioma),
    posso ? t('posso ajudar') : null,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <Pressable
      accessibilityRole={modoDeAjuda ? 'checkbox' : 'button'}
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: bloqueada, ...(modoDeAjuda ? { checked: posso } : {}) }}
      aria-checked={modoDeAjuda ? posso : undefined}
      disabled={bloqueada}
      onPress={() => aoTocar(dia)}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: CALENDARIO.celula,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: RAIO.celula,
        backgroundColor: pressed ? cores.pressionado : posso ? cores.sucessoFundo : 'transparent',
        borderWidth: posso ? 1 : 0,
        borderColor: cores.sucesso,
      })}
    >
      <View
        style={{
          width: CALENDARIO.circulo,
          height: CALENDARIO.circulo,
          borderRadius: RAIO.pilula,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: ehHoje ? cores.primaria : 'transparent',
        }}
      >
        <Texto
          variante="corpo"
          peso={ehHoje ? 'forte' : 'medio'}
          cor={ehHoje ? 'sobrePrimaria' : doMes && !bloqueada && !passado ? 'texto' : 'textoSuave'}
          centralizado
          tabular
          maxFontSizeMultiplier={ESCALA_DA_LISTA}
        >
          {Number(dia.slice(8, 10))}
        </Texto>
        {encontros > 0 ? (
          <View
            style={{
              position: 'absolute',
              bottom: CALENDARIO.pontoAteABorda,
              width: CALENDARIO.ponto,
              height: CALENDARIO.ponto,
              borderRadius: RAIO.pilula,
              backgroundColor: ehHoje ? cores.sobrePrimaria : cores.primaria,
            }}
          />
        ) : null}
        {posso ? (
          <View style={{ position: 'absolute', top: 0, right: 0 }}>
            <Icone nome="check" cor={cores.sucesso} tamanho={14} peso="forte" />
          </View>
        ) : null}
      </View>
    </Pressable>
  )
}
