import { ALTURA, BORDA, ESPACO, RAIO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import type { EncontroDaSemana, PessoaDaEscalaDaSemana } from '@/servicos/contratoDosEventos'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { Icone } from '@/ui/Icone'
import { Secao } from '@/ui/Secao'
import { Sol } from '@/ui/Sol'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import {
  dataDoInstante,
  diaDaSemana,
  DIAS_CURTOS,
  formatarDataPorExtenso,
  formatarHora,
  hojeNoFuso,
  NOMES_DOS_DIAS,
  somarDias,
  type DataLocal,
} from '@/utilidades/datas'

import { nomeDaParte, primeiraMaiuscula } from '../agenda/semanas'
import { CHIP_DO_ESTADO_DA_ATRIBUICAO, NOME_DO_STATUS } from '../eventos/nomes'

/** Quantas pessoas da escala aparecem por encontro antes do "e mais N". */
export const PESSOAS_VISIVEIS = 4

/** "Hoje", "Amanhã" ou "Quinta, 3 de dezembro". */
export function rotuloDoDia(dia: DataLocal, hoje: DataLocal): string {
  if (dia === hoje) return 'Hoje'
  if (dia === somarDias(hoje, 1)) return 'Amanhã'
  return primeiraMaiuscula(formatarDataPorExtenso(dia, false))
}

/** "Ana · Louvor · Violão": quem e o quê, numa linha. */
export function linhaDaEscala(p: Pick<PessoaDaEscalaDaSemana, 'nome' | 'funcao' | 'etapaTitulo'>) {
  return `${p.nome} · ${nomeDaParte(p)}`
}

/** "3 encontros nos próximos 7 dias" (ou nenhum). */
export function resumoDaSemana(n: number): string {
  if (n === 0) return 'Nenhum encontro nos próximos 7 dias.'
  return n === 1 ? '1 encontro nos próximos 7 dias' : `${n} encontros nos próximos 7 dias`
}

/**
 * "Sua semana" no Início (D85, pedido do dono: "aquela visão que mostrava a escala semanal"):
 * a faixa dos 7 dias a partir de hoje, com um ponto nos dias que têm encontro, e cada encontro
 * da semana com a escala (quem faz o quê). A parte da própria pessoa vem primeiro, destacada,
 * com a situação em palavra ("Aguardando resposta", "Aceitou"). Toque abre o encontro.
 */
export function SuaSemana({
  encontros,
  fuso,
  agora = new Date(),
}: {
  encontros: readonly EncontroDaSemana[]
  fuso: string
  agora?: Date
}) {
  const hoje = hojeNoFuso(fuso, agora)
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(hoje, i))
  const visiveis = encontros.filter((e) => e.status !== 'cancelado')
  const porDia = new Map<DataLocal, EncontroDaSemana[]>()
  for (const e of visiveis) {
    const dia = dataDoInstante(e.inicio, fuso)
    porDia.set(dia, [...(porDia.get(dia) ?? []), e])
  }
  return (
    <Secao titulo="Sua semana" estilo="titulo">
      <View style={{ gap: ESPACO.e12 }}>
        <FaixaDaSemana dias={dias} hoje={hoje} porDia={porDia} />
        {visiveis.length === 0 ? (
          <Cartao>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
              <Sol pose="escondido" lado={48} halo={false} />
              <Texto variante="corpo" cor="textoSuave" style={{ flex: 1 }}>
                Nenhum encontro nos próximos 7 dias. Quando marcarem, ele aparece aqui.
              </Texto>
            </View>
          </Cartao>
        ) : (
          dias
            .filter((d) => porDia.has(d))
            .map((d) => (
              <View key={d} style={{ gap: ESPACO.e8 }}>
                <Texto variante="apoio" peso="forte" cor="textoSuave" accessibilityRole="header">
                  {rotuloDoDia(d, hoje)}
                </Texto>
                {porDia.get(d)!.map((e) => (
                  <CartaoDoEncontroDaSemana key={e.id} encontro={e} fuso={fuso} />
                ))}
              </View>
            ))
        )}
      </View>
    </Secao>
  )
}

/**
 * Os 7 dias lado a lado: a letra do dia, o número e um ponto quando há encontro. Hoje tem o
 * fundo cheio. Para o leitor de tela é uma frase só ("Esta semana: hoje, 1 encontro; ...").
 */
function FaixaDaSemana({
  dias,
  hoje,
  porDia,
}: {
  dias: DataLocal[]
  hoje: DataLocal
  porDia: ReadonlyMap<DataLocal, readonly EncontroDaSemana[]>
}) {
  const { cores } = useTema()
  const falado = dias
    .filter((d) => porDia.has(d))
    .map((d) => {
      const n = porDia.get(d)!.length
      const nome = d === hoje ? 'hoje' : NOMES_DOS_DIAS[diaDaSemana(d)]
      return `${nome}, ${n === 1 ? '1 encontro' : `${n} encontros`}`
    })
  return (
    <View
      accessible
      accessibilityLabel={
        falado.length ? `Esta semana: ${falado.join('; ')}.` : 'Nenhum encontro esta semana.'
      }
      style={{ flexDirection: 'row', justifyContent: 'space-between', gap: ESPACO.e4 }}
    >
      {dias.map((d) => {
        const ehHoje = d === hoje
        const tem = porDia.has(d)
        return (
          <View
            key={d}
            style={{
              flex: 1,
              alignItems: 'center',
              gap: ESPACO.e4,
              paddingVertical: ESPACO.e8,
              borderRadius: RAIO.campo,
              backgroundColor: ehHoje ? cores.primaria : tem ? cores.botaoTonal : 'transparent',
              borderWidth: ehHoje || tem ? 0 : BORDA.fina,
              borderColor: cores.superficieBorda,
            }}
          >
            <Texto
              variante="apoio"
              peso="medio"
              {...(ehHoje ? { style: { color: cores.sobrePrimaria } } : { cor: 'textoSuave' })}
            >
              {primeiraMaiuscula(DIAS_CURTOS[diaDaSemana(d)] ?? '')}
            </Texto>
            <Texto
              variante="tituloItem"
              {...(ehHoje ? { style: { color: cores.sobrePrimaria } } : {})}
            >
              {String(Number(d.slice(8, 10)))}
            </Texto>
            <View
              style={{
                width: ALTURA.progresso,
                height: ALTURA.progresso,
                borderRadius: RAIO.pilula,
                backgroundColor: tem
                  ? ehHoje
                    ? cores.sobrePrimaria
                    : cores.destaque
                  : 'transparent',
              }}
            />
          </View>
        )
      })}
    </View>
  )
}

function CartaoDoEncontroDaSemana({
  encontro: e,
  fuso,
}: {
  encontro: EncontroDaSemana
  fuso: string
}) {
  const { cores } = useTema()
  const minhas = e.escala.filter((p) => p.eu)
  const outras = e.escala.filter((p) => !p.eu)
  const mostradas = outras.slice(0, PESSOAS_VISIVEIS)
  const resto = outras.length - mostradas.length
  const hora = formatarHora(e.inicio, fuso)
  const situacao =
    e.status === 'rascunho' || e.status === 'adiado' ? NOME_DO_STATUS[e.status] : null
  const falado = [
    `${hora}, ${e.titulo}`,
    e.localNome,
    situacao,
    minhas.length
      ? `Sua parte: ${minhas
          .map((p) => `${nomeDaParte(p)}, ${CHIP_DO_ESTADO_DA_ATRIBUICAO[p.estado].texto}`)
          .join('; ')}`
      : null,
    outras.length
      ? `Escala: ${outras.map(linhaDaEscala).join('; ')}`
      : minhas.length
        ? null
        : 'Ninguém escalado ainda',
  ]
    .filter(Boolean)
    .join('. ')
  return (
    <Cartao
      aoPressionar={() =>
        router.push({ pathname: '/evento/[eventoId]', params: { eventoId: e.id } })
      }
      rotuloAcessivel={falado}
      dica="Abre o encontro"
    >
      <View style={{ gap: ESPACO.e12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e12 }}>
          <View
            style={{
              minWidth: ALTURA.linha,
              paddingVertical: ESPACO.e4,
              paddingHorizontal: ESPACO.e8,
              borderRadius: RAIO.controle,
              backgroundColor: cores.botaoTonal,
              alignItems: 'center',
            }}
          >
            <Texto variante="tituloItem">{hora}</Texto>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: ESPACO.e4 }}>
            <Texto variante="tituloItem">{e.titulo}</Texto>
            {e.localNome ? (
              <Texto variante="apoio" cor="textoSuave">
                {e.localNome}
              </Texto>
            ) : null}
            {situacao ? (
              <View style={{ alignSelf: 'flex-start' }}>
                <Chip texto={situacao} tom="info" />
              </View>
            ) : null}
          </View>
          <Icone nome="avancar" cor={cores.textoSuave} tamanho={20} />
        </View>

        {minhas.map((p, i) => (
          <View
            key={`eu-${i}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: ESPACO.e8,
              padding: ESPACO.e12,
              borderRadius: RAIO.controle,
              borderWidth: BORDA.fina,
              borderColor: cores.destaque,
            }}
          >
            <Icone nome="pessoa" cor={cores.destaque} tamanho={18} />
            <Texto variante="corpo" peso="medio" style={{ flex: 1 }}>
              Você: {nomeDaParte(p)}
            </Texto>
            <Chip
              texto={CHIP_DO_ESTADO_DA_ATRIBUICAO[p.estado].texto}
              tom={CHIP_DO_ESTADO_DA_ATRIBUICAO[p.estado].tom}
            />
          </View>
        ))}

        {outras.length > 0 ? (
          <View style={{ gap: ESPACO.e4 }}>
            {mostradas.map((p, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
                <Icone
                  nome={p.estado === 'confirmada' ? 'confirmado' : 'relogio'}
                  cor={p.estado === 'confirmada' ? cores.sucesso : cores.textoSuave}
                  tamanho={16}
                />
                <Texto variante="apoio" style={{ flex: 1 }}>
                  {linhaDaEscala(p)}
                </Texto>
              </View>
            ))}
            {resto > 0 ? (
              <Texto variante="apoio" cor="textoSuave">
                {resto === 1 ? 'e mais 1 pessoa' : `e mais ${resto} pessoas`}
              </Texto>
            ) : null}
          </View>
        ) : minhas.length === 0 ? (
          <Texto variante="apoio" cor="textoSuave">
            Ninguém escalado ainda.
          </Texto>
        ) : null}
      </View>
    </Cartao>
  )
}
