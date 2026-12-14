import { ESPACO, RAIO } from '@uj/tokens'
import { useState } from 'react'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { formatarDuracao, formatarHora } from '@/utilidades/datas'

import { primeiroNome } from './listaDeQuemVai'
import { juntarNomes } from './respostas'

const LARGURA_DA_HORA = 52
const PONTO = 10
const ALTURA_DA_LINHA = 66
const LARGURA_DO_TRILHO = 22
/** Desce o ponto até o meio da primeira linha do título. */
const TOPO_DO_PONTO = 7
const ESPESSURA_DO_FIO = 2
const FOLGA_DO_FIO = 4
const ENTRE_TITULO_E_APOIO = 2

/** Quem conduz a etapa: os chamados dela (sem quem recusou) ou o nome de fora (D122). */
export function quemConduzAEtapa(
  evento: Pick<DetalheDoEvento, 'atribuicoes' | 'etapas'>,
  etapaId: string,
): string[] {
  const nomes = evento.atribuicoes
    .filter((a) => a.etapaId === etapaId && a.estado !== 'recusada')
    .map((a) => primeiroNome(a.nome))
  const unicos = [...new Set(nomes)]
  if (unicos.length > 0) return unicos
  const deFora = evento.etapas.find((e) => e.id === etapaId)?.responsavelDeFora
  return deFora ? [deFora] : []
}

/**
 * O roteiro do encontro em linha do tempo (D126): a hora à esquerda, o ponto ligado ao próximo por
 * uma linha, o nome da etapa e, embaixo, quanto dura e com quem. Com o encontro acontecendo, a etapa
 * da hora ganha o ponto aceso e o "Agora." escrito (a cor nunca é o único sinal). Só leitura: mudar
 * o roteiro é na tela dele.
 */
export function LinhaDoTempoDoRoteiro({
  evento,
  agora,
}: {
  evento: DetalheDoEvento
  agora?: number
}) {
  const { cores } = useTema()
  const { t, idioma } = useIdioma()
  // O relógio é lido uma vez ao abrir: a página do encontro recarrega sozinha a cada mudança.
  const [abertoEm] = useState(() => Date.now())
  const instante = agora ?? abertoEm
  const etapas = evento.etapas
  return (
    <View testID="linha-do-tempo">
      {etapas.map((e, k) => {
        const inicio = Date.parse(e.inicioPrevisto)
        const fim = Date.parse(e.fimPrevisto)
        const eAgora = instante >= inicio && instante < fim
        const quem = quemConduzAEtapa(evento, e.id)
        const apoio = quem.length
          ? t('{{duracao}}, com {{quem}}', {
              duracao: formatarDuracao(e.duracaoMin),
              quem: juntarNomes(quem, idioma),
            })
          : formatarDuracao(e.duracaoMin)
        const hora = formatarHora(e.inicioPrevisto, evento.fuso)
        const ultima = k === etapas.length - 1
        return (
          <View
            key={e.id}
            accessible
            accessibilityLabel={[hora, e.titulo, eAgora ? t('Agora') : null, apoio]
              .filter(Boolean)
              .join('. ')}
            style={{ flexDirection: 'row', minHeight: ALTURA_DA_LINHA, paddingTop: ESPACO.e12 }}
          >
            <Texto variante="tituloItem" tabular style={{ width: LARGURA_DA_HORA }}>
              {hora}
            </Texto>
            <View style={{ width: LARGURA_DO_TRILHO, alignItems: 'flex-start' }}>
              <View
                style={{
                  width: PONTO,
                  height: PONTO,
                  marginTop: TOPO_DO_PONTO,
                  borderRadius: RAIO.pilula,
                  backgroundColor: eAgora ? cores.primaria : cores.textoSuave,
                  opacity: eAgora ? 1 : 0.65,
                  ...(eAgora ? { boxShadow: `0px 0px 0px 5px ${cores.focoHalo}` } : {}),
                }}
              />
              {ultima ? null : (
                <View
                  style={{
                    position: 'absolute',
                    left: (PONTO - ESPESSURA_DO_FIO) / 2,
                    top: TOPO_DO_PONTO + PONTO + FOLGA_DO_FIO,
                    bottom: -ESPACO.e12 + ESPESSURA_DO_FIO,
                    width: ESPESSURA_DO_FIO,
                    borderRadius: RAIO.pilula,
                    backgroundColor: cores.separador,
                  }}
                />
              )}
            </View>
            <View style={{ flex: 1, gap: ENTRE_TITULO_E_APOIO, paddingBottom: ESPACO.e4 }}>
              <Texto variante="tituloItem">{e.titulo}</Texto>
              <Texto variante="apoio" cor="textoSuave">
                {eAgora ? (
                  <Texto variante="apoio" cor="destaque" peso="forte">
                    {t('Agora.')}{' '}
                  </Texto>
                ) : null}
                {apoio}
              </Texto>
            </View>
          </View>
        )
      })}
    </View>
  )
}
