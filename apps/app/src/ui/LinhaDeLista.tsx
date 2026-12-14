import { ALTURA, ESPACO, RAIO, RITMO, TAMANHO_DO_AVATAR, TIPO } from '@uj/tokens'
import { Children, Fragment, isValidElement, type ReactNode } from 'react'
import { Pressable, View, type ViewStyle } from 'react-native'

import { useIdioma } from '@/i18n'
import { juntarFrases } from '@/utilidades/frases'

import { usePreferenciasDeAcessibilidade } from './acessibilidade'
import { Avatar, type DadosDoAvatar } from './Avatar'
import { useNoCartaoLista } from './Cartao'
import { palavraDoChip } from './Chip'
import { Icone, type NomeDoIcone } from './Icone'
import { Texto } from './Texto'
import { useTema } from './tema'
import { soNaWeb } from './web'

/**
 * Coluna de hora (D83): largura mínima de 48 (múltiplo da grade), que cresce com a fonte. "19:05" em
 * 16 pt tabular mede cerca de 42: a coluna fixa mantém o título de todas as linhas no mesmo x.
 */
export const LARGURA_DA_HORA = 48

/** O ícone à esquerda da linha, solto (sem quadrado atrás). */
export const LADO_DO_ICONE = 24

/**
 * A coluna do horário à esquerda de uma linha (D83, D119): o começo em 16 de 600 na cor do texto, o fim
 * (quando há) em `apoio` suave embaixo, os dois à esquerda, em algarismos de largura fixa e numa
 * coluna de `LARGURA_DA_HORA`, para o título de toda linha começar no mesmo x. A linha de caixa do
 * começo tem a altura da linha primária (22), então os dois textos ficam na mesma base: o horário não
 * compete com o título (que é 17 em 600) e os horários de linhas seguidas se leem como uma coluna.
 */
export function ColunaDeHora({ inicio, fim }: { inicio: string; fim?: string }) {
  return (
    <View
      accessible={false}
      style={{ minWidth: LARGURA_DA_HORA, alignItems: 'flex-start', gap: ESPACO.e4 }}
    >
      <Texto
        variante="botao"
        tabular
        accessibilityRole="text"
        style={{ lineHeight: TIPO.tituloItem.altura }}
      >
        {inicio}
      </Texto>
      {fim ? (
        <Texto variante="apoio" tabular accessibilityRole="text">
          {fim}
        </Texto>
      ) : null}
    </View>
  )
}

/**
 * Recuo da linha até o texto: o padding do cartão, o elemento da esquerda e 14. Serve a quem desenha
 * a própria linha e quer o texto na mesma coluna.
 */
export const RECUO_DA_LISTA = {
  /** Ícone de 24. */
  ladrilho: RITMO.recuoDoCartao + LADO_DO_ICONE + ESPACO.e14,
  /** Avatar de 42. */
  avatar: RITMO.recuoDoCartao + TAMANHO_DO_AVATAR.linha + ESPACO.e14,
  /** Bloco de data ou coluna de hora, de 48. */
  data: RITMO.recuoDoCartao + LARGURA_DA_HORA + ESPACO.e14,
  hora: RITMO.recuoDoCartao + LARGURA_DA_HORA + ESPACO.e14,
  /** Rádio ou caixa de marcar, de 24. */
  caixa: RITMO.recuoDoCartao + 24 + ESPACO.e14,
  /** Sem elemento à esquerda (interruptor, texto). */
  texto: RITMO.recuoDoCartao,
} as const

/**
 * Subtítulo de um grupo de linhas dentro de um cartão lista ("Para você", "Da
 * organização"): em texto, alinhado ao texto das linhas, e anunciado como cabeçalho.
 */
export function SubtituloDaLista({ texto }: { texto: string }) {
  return (
    <Texto
      variante="sobrancelha"
      cor="textoSuave"
      style={{
        paddingHorizontal: RECUO_DA_LISTA.texto,
        paddingTop: ESPACO.e8,
        paddingBottom: ESPACO.e4,
      }}
    >
      {texto}
    </Texto>
  )
}

export interface DataDaLinha {
  /** "15". */
  dia: string
  /** "NOV". */
  mes: string
}

export interface PropsDaLinhaDeLista {
  titulo: string
  /** Até 2 linhas, em `apoio` (15, `textoSuave`). */
  descricao?: string
  /** À esquerda: ícone de 24 em lilás, sem quadrado atrás (D119). */
  icone?: NomeDoIcone
  /** À esquerda: avatar de 42 (pessoa). */
  avatar?: { nome: string; dados?: DadosDoAvatar | null; cor?: string }
  /** À esquerda: bloco de data de 48 de largura (evento). */
  data?: DataDaLinha
  /** À esquerda: a hora em coluna fixa de 48 (16 em 600, `tabular-nums`), alinhada ao título ("16:05"). */
  hora?: string
  /** À esquerda, qualquer outro elemento (legado). */
  inicio?: ReactNode
  /** À direita: valor ("07:00"), em `apoio`, `tabular-nums`. */
  valor?: string
  /** À direita: chip ou outro elemento curto. */
  extra?: ReactNode
  /**
   * Embaixo da descrição, na coluna do texto: a situação em chip quando a linha tem título longo
   * (à direita ela espremeria o título). Entra no rótulo falado só se `rotuloAcessivel` a disser.
   */
  abaixo?: ReactNode
  aoPressionar?: () => void
  rotuloAcessivel?: string
  dica?: string
  /** Abre fora do app: `arrow.up.right` no lugar do chevron. */
  externo?: boolean
  /** Ação na própria tela (não navega): sem chevron. */
  semSeta?: boolean
  /** Apaga ou encerra: título e ícone em `erro`, sem chevron. */
  destrutivo?: boolean
  /** Item escolhido numa lista de navegação (web larga). */
  selecionado?: boolean
  /** O item em curso numa sequência (a etapa de agora): fundo quente e `aria-current` na web. */
  atual?: boolean
  /** Linhas da descrição antes das reticências (2 por padrão); 0 tira o limite. */
  linhasDaDescricao?: number
  /**
   * `checkin`: linha de 72 pt com avatar de 44 (a fila na porta: o alvo é a linha inteira). A
   * `normal` tem 68 pt (D119). Use `checkin` também para linhas de duas informações.
   */
  variante?: 'normal' | 'checkin'
  /**
   * Indisponível agora (opacidade 0,72, sem toque). Diga o motivo em `descricao`: "Já
   * convocado". O texto, nunca só a opacidade, é o sinal.
   */
  desabilitada?: boolean
  /** O item está marcado (presente, escolhido): `aria-checked` e a camada tonal fica ligada. */
  marcada?: boolean
}

/**
 * Linha de lista (seção 2.12.11, D119): altura mínima de 68, padding 12 por 20,
 * elemento à esquerda, 14, título e descrição, e à direita valor, chip ou
 * chevron de 18 (só em linha que navega). Dentro do cartão lista, encosta
 * nas bordas; fora dele, sangra 20 para o texto alinhar com a coluna.
 */
export function LinhaDeLista({
  titulo,
  descricao,
  icone,
  avatar,
  data,
  hora,
  inicio,
  valor,
  extra,
  abaixo,
  aoPressionar,
  rotuloAcessivel,
  dica,
  externo = false,
  semSeta = false,
  destrutivo = false,
  selecionado,
  atual = false,
  linhasDaDescricao = 2,
  variante = 'normal',
  desabilitada = false,
  marcada,
}: PropsDaLinhaDeLista) {
  const { cores } = useTema()
  const { t } = useIdioma()
  const noCartaoLista = useNoCartaoLista()
  const corDoTitulo = desabilitada ? 'textoSuave' : destrutivo ? 'erro' : 'texto'
  const navega = !!aoPressionar && !semSeta && !destrutivo && !desabilitada
  // Com um chip ao lado a coluna do texto fica estreita: sem limite de linhas, para o fim da frase
  // nunca virar reticências (D79).
  const limiteDaDescricao = extra && linhasDaDescricao === 2 ? 0 : linhasDaDescricao

  const esquerda = avatar ? (
    <Avatar
      nome={avatar.nome}
      avatar={avatar.dados ?? null}
      {...(avatar.cor ? { cor: avatar.cor } : {})}
      tamanho={variante === 'checkin' ? 'checkin' : 'linha'}
      decorativo
    />
  ) : data ? (
    <View style={{ width: LARGURA_DA_HORA, alignItems: 'center' }}>
      <Texto variante="codigo" accessibilityRole="text">
        {data.dia}
      </Texto>
      <Texto variante="sobrancelha" cor="textoSuave" accessibilityRole="text">
        {data.mes}
      </Texto>
    </View>
  ) : hora ? (
    <ColunaDeHora inicio={hora} />
  ) : icone ? (
    <Icone nome={icone} cor={destrutivo ? cores.erro : cores.info} tamanho={LADO_DO_ICONE} />
  ) : (
    (inicio ?? null)
  )

  const estilo: ViewStyle = {
    minHeight: variante === 'checkin' ? ALTURA.linhaAlta : ALTURA.linha,
    flexDirection: 'row',
    alignItems: 'center',
    gap: ESPACO.e14,
    paddingVertical: ESPACO.e12,
    paddingHorizontal: RITMO.recuoDoCartao,
    ...(noCartaoLista
      ? {}
      : { marginHorizontal: -RITMO.recuoDoCartao, borderRadius: RAIO.controle }),
    ...(atual ? { backgroundColor: cores.quenteFundo } : {}),
  }
  const marcaDeAtual = atual ? soNaWeb({ 'aria-current': 'step' }) : {}

  const conteudo = (
    <>
      {selecionado ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: ESPACO.e12,
            bottom: ESPACO.e12,
            width: 3,
            borderRadius: 2,
            backgroundColor: cores.texto,
          }}
        />
      ) : null}
      {esquerda}
      <View style={{ flex: 1, gap: ESPACO.e2 }}>
        {/* Linha primária 17/600 e secundária 15/400 suave (D83): dois níveis que a vista separa. */}
        <Texto variante="tituloItem" cor={corDoTitulo}>
          {titulo}
        </Texto>
        {descricao ? (
          <Texto variante="apoio" cor="textoSuave" numberOfLines={limiteDaDescricao}>
            {descricao}
          </Texto>
        ) : null}
        {abaixo ? (
          <View style={{ alignItems: 'flex-start', marginTop: ESPACO.e4 }}>{abaixo}</View>
        ) : null}
      </View>
      {valor ? (
        <Texto variante="apoio" cor="textoSuave" tabular>
          {valor}
        </Texto>
      ) : null}
      {extra ? <View style={{ alignSelf: 'center' }}>{extra}</View> : null}
      {navega ? (
        <Icone nome={externo ? 'externo' : 'avancar'} cor={cores.textoSuave} tamanho={18} />
      ) : null}
    </>
  )

  if (!aoPressionar || desabilitada) {
    // Sem toque, o rótulo próprio faz a linha ser lida de uma vez (a hora, quem cuida, a situação).
    return (
      <View
        {...(rotuloAcessivel ? { accessible: true, accessibilityLabel: rotuloAcessivel } : {})}
        {...(desabilitada ? { accessibilityState: { disabled: true } } : {})}
        {...marcaDeAtual}
        style={estilo}
      >
        {conteudo}
      </View>
    )
  }
  return (
    <Pressable
      // Linha que marca e desmarca (presença no check-in) é uma caixa de marcar para o leitor de tela.
      accessibilityRole={marcada !== undefined ? 'checkbox' : externo ? 'link' : 'button'}
      accessibilityLabel={
        rotuloAcessivel ?? juntarFrases([titulo, descricao, valor, palavraDoChip(extra, t)])
      }
      accessibilityHint={dica}
      {...(selecionado !== undefined ? { 'aria-selected': selecionado } : {})}
      {...(marcada !== undefined ? { accessibilityState: { checked: marcada } } : {})}
      {...marcaDeAtual}
      onPress={aoPressionar}
      style={({ pressed }) => [
        estilo,
        pressed || selecionado || marcada ? { backgroundColor: cores.pressionado } : null,
      ]}
    >
      {conteudo}
    </Pressable>
  )
}

interface PropsDaLista {
  children: ReactNode
}

/**
 * Linhas com separador de 1 entre elas, na largura do texto do cartão (nunca antes da primeira nem
 * depois da última). Com "Aumentar contraste", o separador fica mais forte.
 */
export function Lista({ children }: PropsDaLista) {
  const { cores } = useTema()
  const { aumentarContraste } = usePreferenciasDeAcessibilidade()
  const noCartaoLista = useNoCartaoLista()
  const itens = Children.toArray(children).filter(isValidElement)
  return (
    <View>
      {itens.map((item, i) => {
        return (
          <Fragment key={item.key ?? i}>
            {i > 0 ? (
              <View
                style={{
                  height: 1,
                  marginHorizontal: noCartaoLista ? RITMO.recuoDoCartao : 0,
                  backgroundColor: aumentarContraste ? cores.campoBorda : cores.separador,
                }}
              />
            ) : null}
            {item}
          </Fragment>
        )
      })}
    </View>
  )
}
