import type { Idioma } from '@uj/dominio'
import { ALTURA, BORDA, ESPACO, RAIO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, View } from 'react-native'

import { useIdioma } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import type {
  EncontroDaSemana,
  EventoDoInicio,
  PessoaDaEscalaDaSemana,
} from '@/servicos/contratoDosEventos'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { Icone } from '@/ui/Icone'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { ALVO } from '@/ui/medidas'
import { Secao } from '@/ui/Secao'
import { Sol } from '@/ui/Sol'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import {
  dataDoInstante,
  diaDaSemana,
  diasCurtos,
  formatarDataPorExtenso,
  formatarHora,
  hojeNoFuso,
  somarDias,
  type DataLocal,
} from '@/utilidades/datas'

import { nomeDaParte, primeiraMaiuscula } from '../agenda/semanas'
import { FolhaNovaProgramacao } from '../eventos/FolhaNovaProgramacao'
import { CHIP_DO_ESTADO_DA_ATRIBUICAO, NOME_DO_STATUS } from '../eventos/nomes'

/** Quantas pessoas da escala aparecem por encontro antes do "e mais N". */
export const PESSOAS_VISIVEIS = 4
/** Quantos encontros de depois da semana aparecem quando ela não tem mais nada. */
const SEGUINTES_VISIVEIS = 3

/** "Hoje", "Amanhã" ou "Quinta, 3 de dezembro". */
export function rotuloDoDia(
  dia: DataLocal,
  hoje: DataLocal,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  if (dia === hoje) return t('Hoje')
  if (dia === somarDias(hoje, 1)) return t('Amanhã')
  return primeiraMaiuscula(formatarDataPorExtenso(dia, false, idioma))
}

/** "Ana · Louvor · Violão": quem e o quê, numa linha. */
export function linhaDaEscala(
  p: Pick<PessoaDaEscalaDaSemana, 'nome' | 'funcao' | 'etapaTitulo'>,
  idioma: Idioma = idiomaAtivo(),
) {
  return `${p.nome} · ${nomeDaParte(p, idioma)}`
}

/**
 * "Sua semana" no Início (D85, pedido do dono: "aquela visão que mostrava a escala semanal"):
 * a faixa dos 7 dias a partir de hoje, com um ponto nos dias que têm encontro, e cada encontro
 * da semana com a escala (quem faz o quê). A parte da própria pessoa vem primeiro, destacada,
 * com a situação em palavra ("Aguardando resposta", "Aceitou"). Toque abre o encontro.
 *
 * D113: o que já está no alto da tela não se repete aqui (`jaMostrados`); sem outro encontro na
 * semana, entram os seguintes. Tocar num dia da faixa mostra o que há nele, inclusive o do alto, e
 * quem marca encontros tem o "Novo encontro" ali mesmo, já no dia escolhido.
 */
export function SuaSemana({
  encontros,
  fuso,
  agora = new Date(),
  jaMostrados = [],
  depois = [],
  podeCriar = false,
  criarSoNoDia = false,
}: {
  encontros: readonly EncontroDaSemana[]
  fuso: string
  agora?: Date
  /** Os encontros que o alto do Início já mostra (o cartão do momento e o bloco do dia). */
  jaMostrados?: readonly string[]
  /** Os próximos encontros, também os de depois destes 7 dias. */
  depois?: readonly EventoDoInicio[]
  /** Mostra "Novo encontro" (quem organiza ou lidera um ministério). */
  podeCriar?: boolean
  /** O cartão do alto já diz "Marcar o próximo encontro": aqui o botão só entra com um dia tocado. */
  criarSoNoDia?: boolean
}) {
  const { t, idioma } = useIdioma()
  const [escolhido, setEscolhido] = useState<DataLocal | null>(null)
  const [folhaAberta, setFolhaAberta] = useState(false)
  const hoje = hojeNoFuso(fuso, agora)
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(hoje, i))
  // Virou o dia com o app aberto: o escolhido pode ter saído da faixa.
  const dia = escolhido && dias.includes(escolhido) ? escolhido : null
  const visiveis = encontros.filter((e) => e.status !== 'cancelado')
  const porDia = new Map<DataLocal, EncontroDaSemana[]>()
  for (const e of visiveis) {
    const d = dataDoInstante(e.inicio, fuso)
    porDia.set(d, [...(porDia.get(d) ?? []), e])
  }
  const outros = visiveis.filter((e) => !jaMostrados.includes(e.id))
  const diasNaLista = dia
    ? [dia]
    : dias.filter((d) => porDia.get(d)?.some((e) => outros.includes(e)))
  const daSemana = new Set(visiveis.map((e) => e.id))
  const seguintes = depois
    .filter((e) => e.status !== 'cancelado' && !daSemana.has(e.id) && !jaMostrados.includes(e.id))
    .slice(0, SEGUINTES_VISIVEIS)
  return (
    <Secao titulo={t('Sua semana')} estilo="titulo">
      <View style={{ gap: ESPACO.e12 }}>
        <FaixaDaSemana
          dias={dias}
          hoje={hoje}
          porDia={porDia}
          escolhido={dia}
          aoEscolher={(d) => setEscolhido(d === dia ? null : d)}
        />
        {diasNaLista.map((d) => {
          const doDia = dia
            ? (porDia.get(d) ?? [])
            : porDia.get(d)!.filter((e) => outros.includes(e))
          return (
            <View key={d} style={{ gap: ESPACO.e8 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
                <Texto
                  variante="apoio"
                  peso="forte"
                  cor="textoSuave"
                  accessibilityRole="header"
                  style={{ flex: 1 }}
                >
                  {rotuloDoDia(d, hoje, idioma)}
                </Texto>
                {dia ? (
                  <Botao
                    titulo={t('Ver a semana toda')}
                    variante="terciario"
                    alinhado
                    aoPressionar={() => setEscolhido(null)}
                  />
                ) : null}
              </View>
              {doDia.length > 0 ? (
                doDia.map((e) => <CartaoDoEncontroDaSemana key={e.id} encontro={e} fuso={fuso} />)
              ) : (
                <Cartao>
                  <Texto variante="corpo" cor="textoSuave">
                    {t('Nenhum encontro neste dia.')}
                  </Texto>
                </Cartao>
              )}
            </View>
          )
        })}
        {diasNaLista.length === 0 ? (
          <Cartao>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
              <Sol pose="escondido" lado={48} halo={false} />
              <Texto variante="corpo" cor="textoSuave" style={{ flex: 1 }}>
                {visiveis.length === 0
                  ? t('Nenhum encontro nos próximos 7 dias. Quando marcarem, ele aparece aqui.')
                  : t('Nenhum outro encontro nos próximos 7 dias.')}
              </Texto>
            </View>
          </Cartao>
        ) : null}
        {/* Semana sem mais nada: em vez de repetir o cartão do alto, o que vem depois dela. */}
        {diasNaLista.length === 0 && seguintes.length > 0 ? (
          <CartaoDeVidro lista sobrancelha={t('Depois desta semana')}>
            <Lista>
              {seguintes.map((e) => (
                <LinhaDeLista
                  key={e.id}
                  icone="calendario"
                  titulo={e.titulo}
                  descricao={`${rotuloDoDia(dataDoInstante(e.inicio, fuso), hoje, idioma)} · ${formatarHora(e.inicio, fuso)}`}
                  linhasDaDescricao={0}
                  aoPressionar={() =>
                    router.push({ pathname: '/evento/[eventoId]', params: { eventoId: e.id } })
                  }
                />
              ))}
            </Lista>
          </CartaoDeVidro>
        ) : null}
        {podeCriar && (dia !== null || !criarSoNoDia) ? (
          <>
            <Botao
              titulo={dia ? t('Novo encontro neste dia') : t('Novo encontro')}
              icone="adicionar"
              variante="secundario"
              larguraTotal
              aoPressionar={() => setFolhaAberta(true)}
            />
            <FolhaNovaProgramacao
              aberta={folhaAberta}
              aoFechar={() => setFolhaAberta(false)}
              {...(dia ? { data: dia } : {})}
            />
          </>
        ) : null}
      </View>
    </Secao>
  )
}

/**
 * Os 7 dias lado a lado: a letra do dia, o número e um ponto quando há encontro. Hoje tem o
 * fundo cheio. Cada dia é um botão (D113): para o leitor de tela, "Amanhã, 1 encontro", com o
 * escolhido anunciado como selecionado; na tela, o escolhido ganha a borda e o nome dele aparece
 * escrito logo abaixo.
 */
function FaixaDaSemana({
  dias,
  hoje,
  porDia,
  escolhido,
  aoEscolher,
}: {
  dias: DataLocal[]
  hoje: DataLocal
  porDia: ReadonlyMap<DataLocal, readonly EncontroDaSemana[]>
  escolhido: DataLocal | null
  aoEscolher: (dia: DataLocal) => void
}) {
  const { cores } = useTema()
  const { t, idioma } = useIdioma()
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: ESPACO.e4 }}>
      {dias.map((d) => {
        const ehHoje = d === hoje
        const n = porDia.get(d)?.length ?? 0
        const tem = n > 0
        const marcado = d === escolhido
        const nome = rotuloDoDia(d, hoje, idioma)
        return (
          <Pressable
            key={d}
            accessibilityRole="button"
            accessibilityLabel={
              tem
                ? t('{{dia}}, {{n}} encontro', {
                    dia: nome,
                    n,
                    plural: '{{dia}}, {{n}} encontros',
                  })
                : t('{{dia}}, nenhum encontro', { dia: nome })
            }
            accessibilityState={{ selected: marcado }}
            aria-pressed={marcado}
            hitSlop={{ left: ESPACO.e4 / 2, right: ESPACO.e4 / 2 }}
            onPress={() => aoEscolher(d)}
            style={({ pressed }) => ({
              flex: 1,
              alignItems: 'center',
              gap: ESPACO.e4,
              minHeight: ALVO,
              paddingVertical: ESPACO.e8,
              borderRadius: RAIO.campo,
              backgroundColor: ehHoje ? cores.primaria : tem ? cores.botaoTonal : 'transparent',
              // A borda existe sempre, com a mesma largura: escolher não faz a faixa pular.
              borderWidth: BORDA.contraste,
              borderColor: marcado
                ? cores.texto
                : ehHoje || tem
                  ? 'transparent'
                  : cores.superficieBorda,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Texto
              variante="apoio"
              peso="medio"
              {...(ehHoje ? { style: { color: cores.sobrePrimaria } } : { cor: 'textoSuave' })}
            >
              {primeiraMaiuscula(diasCurtos(idioma)[diaDaSemana(d)] ?? '')}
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
          </Pressable>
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
  const { t, idioma } = useIdioma()
  const minhas = e.escala.filter((p) => p.eu)
  const outras = e.escala.filter((p) => !p.eu)
  const mostradas = outras.slice(0, PESSOAS_VISIVEIS)
  const resto = outras.length - mostradas.length
  const hora = formatarHora(e.inicio, fuso)
  const situacao =
    e.status === 'rascunho' || e.status === 'adiado' ? t(NOME_DO_STATUS[e.status]) : null
  const estado = (p: PessoaDaEscalaDaSemana) => t(CHIP_DO_ESTADO_DA_ATRIBUICAO[p.estado].texto)
  const falado = [
    `${hora}, ${e.titulo}`,
    e.localNome,
    situacao,
    minhas.length
      ? t('Sua parte: {{partes}}', {
          partes: minhas.map((p) => `${nomeDaParte(p, idioma)}, ${estado(p)}`).join('; '),
        })
      : null,
    outras.length
      ? t('Escala: {{pessoas}}', {
          pessoas: outras.map((p) => linhaDaEscala(p, idioma)).join('; '),
        })
      : minhas.length
        ? null
        : t('Ninguém convocado para servir ainda'),
  ]
    .filter(Boolean)
    .join('. ')
  return (
    <Cartao
      aoPressionar={() =>
        router.push({ pathname: '/evento/[eventoId]', params: { eventoId: e.id } })
      }
      rotuloAcessivel={falado}
      dica={t('Abre o encontro')}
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
              {t('Você: {{parte}}', { parte: nomeDaParte(p, idioma) })}
            </Texto>
            <Chip texto={estado(p)} tom={CHIP_DO_ESTADO_DA_ATRIBUICAO[p.estado].tom} />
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
                  {linhaDaEscala(p, idioma)}
                </Texto>
              </View>
            ))}
            {resto > 0 ? (
              <Texto variante="apoio" cor="textoSuave">
                {t('e mais {{n}} pessoa', { n: resto, plural: 'e mais {{n}} pessoas' })}
              </Texto>
            ) : null}
          </View>
        ) : minhas.length === 0 ? (
          <Texto variante="apoio" cor="textoSuave">
            {t('Ninguém foi convocado para servir ainda.')}
          </Texto>
        ) : null}
      </View>
    </Cartao>
  )
}
