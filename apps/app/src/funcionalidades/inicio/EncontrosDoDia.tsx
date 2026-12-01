import { ALTURA, ESPACO, RITMO } from '@uj/tokens'
import { router } from 'expo-router'
import { Pressable, View } from 'react-native'

import { useIdioma, type Traduzir } from '@/i18n'
import type { EncontroDoDia } from '@/servicos/contratoV3'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { Icone } from '@/ui/Icone'
import { ColunaDeHora, Lista, RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { formatarHora } from '@/utilidades/datas'

import { AvisoDeHorario } from '../agenda/AvisoDeHorario'
import { avisoDeHorario } from '../agenda/dias'
import { textoDaSuaParte } from '../agenda/semanas'
import { NOME_DO_STATUS } from '../eventos/nomes'

interface Props {
  /** "Hoje: 3 encontros" (ver `tituloDoBlocoDoDia`). */
  titulo: string
  encontros: readonly EncontroDoDia[]
  /** O encontro que o cartão do momento mostra: a linha dele ganha o fundo quente e "Próximo". */
  idDoCartao: string
}

type Situacao = 'cancelado' | 'adiado' | 'rascunho' | 'agora' | 'terminou' | 'proximo'

/** A situação do encontro dentro do dia, para o chip e para o leitor de tela. */
function situacaoDaLinha(e: EncontroDoDia, doCartao: boolean): Situacao | null {
  if (e.status === 'cancelado' || e.status === 'adiado' || e.status === 'rascunho') return e.status
  if (e.situacao === 'agora') return 'agora'
  if (e.situacao === 'terminou') return 'terminou'
  return doCartao ? 'proximo' : null
}

/** A palavra da situação, no idioma da tela. */
function palavraDaSituacao(s: Situacao, t: Traduzir): string {
  switch (s) {
    case 'cancelado':
    case 'adiado':
    case 'rascunho':
      return t(NOME_DO_STATUS[s])
    case 'agora':
      return t('Agora')
    case 'terminou':
      return t('Terminou')
    case 'proximo':
      return t('Próximo')
  }
}

/**
 * Vários encontros no mesmo dia (D79): "Hoje: 3 encontros", a lista por horário, uma linha por
 * encontro com a hora (começo e fim), o título, a situação ("Terminou", "Agora", "Próximo") e "o seu
 * papel" ("Você: Louvor · Vocal"). O encontro do cartão tem o fundo quente. Encontros que se
 * encostam dizem "Ao mesmo tempo que ...". Toque em qualquer linha abre o encontro. Só aparece com
 * 2 ou mais (quem chama decide); com um só o cartão basta.
 */
export function EncontrosDoDia({ titulo, encontros, idDoCartao }: Props) {
  const { idioma } = useIdioma()
  const ativos = encontros.filter((e) => e.status !== 'cancelado')
  return (
    <Secao titulo={titulo} estilo="titulo">
      <CartaoDeVidro lista>
        <Lista recuo={RECUO_DA_LISTA.hora}>
          {encontros.map((e) => (
            <LinhaDoDia
              key={e.id}
              encontro={e}
              doCartao={e.id === idDoCartao}
              aviso={e.status === 'cancelado' ? null : avisoDeHorario(e, ativos, idioma)}
            />
          ))}
        </Lista>
      </CartaoDeVidro>
    </Secao>
  )
}

function LinhaDoDia({
  encontro: e,
  doCartao,
  aviso,
}: {
  encontro: EncontroDoDia
  doCartao: boolean
  aviso: string | null
}) {
  const { cores, solido } = useTema()
  const { t, idioma } = useIdioma()
  const inicio = formatarHora(e.inicio, e.fuso)
  const fim = formatarHora(e.fim, e.fuso)
  const situacao = situacaoDaLinha(e, doCartao)
  const palavra = situacao ? palavraDaSituacao(situacao, t) : null
  const voce = textoDaSuaParte(e.suaParte, idioma)
  // "Terminou" e "Próximo" são palavras na mesma linha do papel ("Próximo · Você: Louvor"); só o que
  // pede atenção (Agora, Adiado, Cancelado, Rascunho) ganha chip. Menos blocos por linha (D79).
  const soTexto = situacao === 'terminou' || situacao === 'proximo'
  const chipDaSituacao = soTexto ? null : situacao
  const linhaDoPapel = [soTexto ? palavra : null, voce].filter(Boolean).join(' · ') || null
  const pendente = e.suaParte.some((p) => p.estado === 'pendente') && e.status !== 'rascunho'
  const falado = [
    t('{{inicio}} às {{fim}}', { inicio, fim }),
    e.titulo,
    palavra,
    voce,
    pendente ? t('Aguardando sua resposta') : null,
    aviso,
  ]
    .filter(Boolean)
    .join('. ')

  return (
    <Pressable
      testID={`encontro-do-dia-${e.id}`}
      accessibilityRole="button"
      accessibilityLabel={falado}
      accessibilityHint={t('Abre o encontro.')}
      onPress={() => router.push({ pathname: '/evento/[eventoId]', params: { eventoId: e.id } })}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: ESPACO.e12,
        minHeight: ALTURA.linha,
        paddingHorizontal: RITMO.recuoDoCartao,
        paddingVertical: ESPACO.e12,
        backgroundColor: pressed
          ? cores.botaoTonal
          : doCartao
            ? solido(cores.quenteFundo)
            : 'transparent',
      })}
    >
      <ColunaDeHora inicio={inicio} fim={fim} />
      <View style={{ flex: 1, gap: ESPACO.e4 }}>
        <Texto variante="tituloItem">{e.titulo}</Texto>
        {linhaDoPapel || chipDaSituacao || pendente ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              alignItems: 'center',
              columnGap: ESPACO.e8,
              rowGap: ESPACO.e8,
              marginTop: ESPACO.e4,
            }}
          >
            {chipDaSituacao ? <ChipDaSituacao situacao={chipDaSituacao} t={t} /> : null}
            {linhaDoPapel ? <Texto variante="apoio">{linhaDoPapel}</Texto> : null}
            {pendente ? <Chip situacao="aguardando" texto={t('Aguardando sua resposta')} /> : null}
          </View>
        ) : null}
        {aviso ? <AvisoDeHorario texto={aviso} /> : null}
      </View>
      <View style={{ height: 22, justifyContent: 'center' }}>
        <Icone nome="avancar" cor={cores.textoSuave} tamanho={14} peso="semibold" />
      </View>
    </Pressable>
  )
}

function ChipDaSituacao({ situacao, t }: { situacao: Situacao; t: Traduzir }) {
  const texto = palavraDaSituacao(situacao, t)
  if (situacao === 'agora') return <Chip situacao="aoVivo" texto={texto} />
  if (situacao === 'rascunho') return <Chip situacao="rascunho" />
  if (situacao === 'cancelado') return <Chip tom="erro" icone="fechar" texto={texto} />
  return <Chip tom="alerta" icone="relogio" texto={texto} />
}
