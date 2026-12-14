import type { Idioma } from '@uj/dominio'
import { ESPACO, RAIO } from '@uj/tokens'
import { useState } from 'react'
import { Pressable, useWindowDimensions, View } from 'react-native'

import { useIdioma } from '@/i18n'
import { BotaoIcone } from '@/ui/Botao'
import { Esqueleto, BlocoDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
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

import { useEventosNoPeriodo } from '../eventos/consultas'
import { agruparPorDia, contarEventos, intervaloDoModo, limitesParaApi } from './calendario'
import { CALENDARIO } from './medidas'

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
  /** Tocar num dia fecha a folha e leva a lista a esse dia. */
  aoEscolherDia: (dia: DataLocal) => void
}

/**
 * Calendário numa FOLHA (D69, seção 3.3): o mês, com o encontro de cada dia marcado; tocar num dia
 * leva a Agenda a ele. Os dias em que a pessoa não pode moram em "Minha escala" (D140), não aqui.
 */
export function CalendarioEmFolha({
  aberta,
  aoFechar,
  comunidadeId,
  fuso,
  hoje,
  aoEscolherDia,
}: Props) {
  const { fontScale } = useWindowDimensions()
  const { t, idioma } = useIdioma()
  const [referencia, setReferencia] = useState<DataLocal>(hoje)
  const intervalo = intervaloDoModo('mes', referencia)
  const { de, ate } = limitesParaApi(intervalo, fuso)
  const eventos = useEventosNoPeriodo(aberta ? comunidadeId : null, de, ate)
  const porDia = agruparPorDia(eventos.data ?? [])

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
      {eventos.isPending ? (
        <Esqueleto rotulo={t('Carregando o calendário')}>
          <BlocoDeEsqueleto altura={280} raio={RAIO.cartao} />
        </Esqueleto>
      ) : eventos.error ? (
        <AvisoDeFalha
          erro={eventos.error}
          titulo={t('Não deu para carregar o calendário')}
          aoTentarDeNovo={() => void eventos.refetch()}
        />
      ) : emLista ? (
        <Lista>
          {dias
            .filter((d) => d.startsWith(mes) && ((porDia.get(d)?.length ?? 0) > 0 || d === hoje))
            .map((dia) => (
              <LinhaDeLista
                key={dia}
                icone="agenda"
                titulo={
                  dia === hoje
                    ? t('{{data}} (hoje)', { data: formatarDataPorExtenso(dia, false, idioma) })
                    : formatarDataPorExtenso(dia, false, idioma)
                }
                descricao={contarEventos(porDia.get(dia)?.length ?? 0, idioma)}
                semSeta
                aoPressionar={() => aoEscolherDia(dia)}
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
                  passado={dia < hoje}
                  aoTocar={aoEscolherDia}
                />
              ))}
            </View>
          ))}
        </View>
      )}
    </FolhaNaTela>
  )
}

function CelulaDoCalendario({
  dia,
  hoje,
  doMes,
  encontros,
  passado,
  aoTocar,
}: {
  dia: DataLocal
  hoje: DataLocal
  doMes: boolean
  encontros: number
  passado: boolean
  aoTocar: (dia: DataLocal) => void
}) {
  const { cores } = useTema()
  const { t, idioma } = useIdioma()
  const ehHoje = dia === hoje
  const rotulo = [
    formatarDataPorExtenso(dia, true, idioma),
    ehHoje ? t('hoje') : null,
    contarEventos(encontros, idioma),
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      onPress={() => aoTocar(dia)}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: CALENDARIO.celula,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: RAIO.celula,
        backgroundColor: pressed ? cores.pressionado : 'transparent',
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
          cor={ehHoje ? 'sobrePrimaria' : doMes && !passado ? 'texto' : 'textoSuave'}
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
      </View>
    </Pressable>
  )
}
