import { ESPACO, RITMO } from '@uj/tokens'
import { useEffect, useRef, type ReactNode } from 'react'
import { Platform, ScrollView, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { CabecalhoDeTela } from './CabecalhoDeTela'
import { Chip } from './Chip'
import { focar, type NoDeTexto } from './foco'
import type { NomeDoIcone } from './Icone'
import { LinhaDeLista, Lista } from './LinhaDeLista'
import { MolduraDaFolha } from './MolduraDaFolha'
import { Texto } from './Texto'

/**
 * Tempo da folha sair da tela no iOS. A ação escolhida espera esse tempo:
 * um diálogo nativo aberto enquanto a folha ainda está saindo some junto dela.
 */
const SAIDA_DA_FOLHA_MS = Platform.OS === 'ios' ? 350 : 0

/** Executa depois que a folha terminou de sair (diálogo nativo ou outra folha logo em seguida). */
export function depoisDeFechar(acao: () => void) {
  setTimeout(acao, SAIDA_DA_FOLHA_MS)
}

interface PropsDaFolhaNaTela {
  aberta: boolean
  titulo: string
  aoFechar: () => void
  /**
   * Sem o "Fechar" do topo: só para folhas de decisão que já têm, embaixo, um botão de saída com
   * palavras ("Agora não", "Voltar", "Cancelar", "Pronto") ligado ao mesmo `aoFechar`. Dois
   * botões que fazem a mesma coisa confundem (pedido do dono, 30/11/2026, sem redundância).
   * O voltar do Android, o gesto de escape do leitor de tela e o toque no véu continuam fechando.
   */
  semFecharNoTopo?: boolean
  children: ReactNode
}

/**
 * Folha (seção 2.12.19) aberta pela própria tela, para o que não tem rota
 * própria: "Mais ações", ações de uma linha e formulários curtos. É a folha de vidro
 * (`MolduraDaFolha`, D119), com padding de 20 nas laterais. Fechar existe sempre (botão de 48, voltar do
 * Android, escape do leitor de tela, Esc na web e toque no véu): nada fica só em gesto. Com
 * `semFecharNoTopo`, o botão de 44 é o de saída da própria folha. Com "Reduzir movimento", a
 * folha só dissolve. Ao abrir, o leitor de tela vai para o título.
 *
 * A folha com rota própria é a `Folha`, aberta como `formSheet` nativo.
 */
export function FolhaNaTela({
  aberta,
  titulo,
  aoFechar,
  semFecharNoTopo = false,
  children,
}: PropsDaFolhaNaTela) {
  const margens = useSafeAreaInsets()
  const tituloRef = useRef<NoDeTexto>(null)

  // O foco do leitor de tela é um sistema externo: vai para o título quando a folha aparece.
  useEffect(() => {
    if (aberta) focar(tituloRef)
  }, [aberta])

  return (
    <MolduraDaFolha aberta={aberta} aoFechar={aoFechar}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: RITMO.margemDaTela,
          paddingTop: ESPACO.e8,
          paddingBottom: Math.max(ESPACO.e24, margens.bottom),
          gap: RITMO.entreSecoes,
        }}
      >
        <CabecalhoDeTela
          tipo="folha"
          titulo={titulo}
          {...(semFecharNoTopo ? {} : { aoFechar })}
          refDoTitulo={tituloRef}
        />
        {children}
      </ScrollView>
    </MolduraDaFolha>
  )
}

export interface AcaoDoMenu {
  titulo: string
  icone: NomeDoIcone
  /** Com `esperarAcao`, a folha espera a promessa (a confirmação nativa) antes de fechar. */
  aoPressionar: () => void | Promise<unknown>
  /** Uma linha de apoio (o estado, a consequência). */
  descricao?: string
  /** Apaga, cancela ou encerra: em vermelho, no grupo de baixo. */
  destrutiva?: boolean
  /** Abre outra tela: chevron à direita. */
  navega?: boolean
  /** Indisponível agora: a linha fica sem toque e a descrição diz por quê. */
  motivo?: string | null
  /** Chip quente à direita ("Recomendado"). */
  chip?: string
  /**
   * Grupo com título ("Organizar", "Neste aparelho"), na ordem em que aparece
   * pela primeira vez. As destrutivas continuam por último, sem título.
   */
  grupo?: string
}

interface PropsDoMenu {
  aberto: boolean
  titulo: string
  acoes: readonly (AcaoDoMenu | null | false)[]
  aoFechar: () => void
  /** Conteúdo próprio acima do menu (um formulário curto, como a denúncia). */
  children?: ReactNode
  /**
   * A ação roda com a folha aberta (a confirmação nativa aparece por cima
   * dela) e a folha fecha quando a ação termina. Sem isto, a folha fecha
   * primeiro e a ação roda quando ela termina de sair.
   */
  esperarAcao?: boolean
}

/**
 * Menu de ações numa folha (seção 2.12.19): linhas de lista; as destrutivas
 * em vermelho, por último, separadas por 8. Tocar fecha a folha e executa.
 */
export function MenuDeAcoes({
  aberto,
  titulo,
  acoes,
  aoFechar,
  children,
  esperarAcao = false,
}: PropsDoMenu) {
  const validas = acoes.filter((a): a is AcaoDoMenu => !!a)
  const comuns = validas.filter((a) => !a.destrutiva)
  const titulos = [...new Set(comuns.map((a) => a.grupo ?? ''))]
  const grupos = [
    ...titulos.map((t) => ({ titulo: t, acoes: comuns.filter((a) => (a.grupo ?? '') === t) })),
    { titulo: '', acoes: validas.filter((a) => a.destrutiva) },
  ]

  async function escolher(a: AcaoDoMenu) {
    if (esperarAcao) {
      await a.aoPressionar()
      aoFechar()
      return
    }
    aoFechar()
    depoisDeFechar(() => void a.aoPressionar())
  }

  return (
    <FolhaNaTela aberta={aberto} titulo={titulo} aoFechar={aoFechar}>
      {children}
      {validas.length ? (
        <View style={{ gap: ESPACO.e8 }}>
          {grupos.map((grupo, i) =>
            grupo.acoes.length ? (
              <View key={i} style={{ gap: ESPACO.e8 }}>
                {grupo.titulo ? (
                  <Texto variante="sobrancelha" accessibilityRole="header" nivel={3}>
                    {grupo.titulo}
                  </Texto>
                ) : null}
                <Lista>
                  {grupo.acoes.map((a) => {
                    const apoio = a.motivo ?? a.descricao
                    return (
                      <LinhaDeLista
                        key={a.titulo}
                        icone={a.icone}
                        titulo={a.titulo}
                        {...(apoio ? { descricao: apoio } : {})}
                        destrutivo={!!a.destrutiva}
                        semSeta={!a.navega}
                        {...(a.chip ? { extra: <Chip texto={a.chip} tom="neutro" /> } : {})}
                        {...(a.motivo ? {} : { aoPressionar: () => void escolher(a) })}
                      />
                    )
                  })}
                </Lista>
              </View>
            ) : null,
          )}
        </View>
      ) : null}
    </FolhaNaTela>
  )
}
