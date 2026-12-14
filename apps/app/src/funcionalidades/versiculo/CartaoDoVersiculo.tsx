import { ATRIBUICAO } from '@uj/conteudo'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { AppState, useWindowDimensions, View } from 'react-native'

import { useIdioma } from '@/i18n'
import { Acordeao, reiniciarAcordeoesDaSessao } from '@/ui/Acordeao'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Icone } from '@/ui/Icone'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { useVersiculoDaComunidade, versiculoDeHoje } from './daComunidade'

/** Data de hoje no aparelho, trocada ao voltar ao app em outro dia. */
export function useHoje(): Date {
  const [hoje, setHoje] = useState(() => new Date())
  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return
      const agora = new Date()
      setHoje((antes) => (antes.toDateString() === agora.toDateString() ? antes : agora))
    })
    return () => assinatura.remove()
  }, [])
  return hoje
}

/** Sigla da tradução, como no mockup ("Referência · BLIVRE"). */
const SIGLA = /\(([^)]+)\)/.exec(ATRIBUICAO.traducao)?.[1] ?? ATRIBUICAO.traducao

/**
 * Os colchetes da Bíblia Livre marcam palavras que o tradutor acrescentou;
 * para quem lê parecem erro de digitação (D62, Q7). A explicação continua em
 * "Sobre a tradução".
 */
export function semColchetes(texto: string): string {
  return texto.replace(/\[([^\]]*)\]/g, '$1')
}

/** As primeiras palavras do texto, para a linha recolhida: `“Não fostes vós que me escolhestes…”`. */
export function comecoDoVersiculo(texto: string, palavras = 7): string {
  const todas = semColchetes(texto).split(/\s+/).filter(Boolean)
  const inicio = todas
    .slice(0, palavras)
    .join(' ')
    .replace(/[\s,;:.!?]+$/, '')
  return `“${inicio}${todas.length > palavras ? '…' : ''}”`
}

/** Para os testes: o versículo recolhido na sessão nova (a escolha mora no `Acordeao`). */
export function reiniciarVersiculoDaSessao(): void {
  reiniciarAcordeoesDaSessao()
}

interface Props {
  /**
   * Sempre aberto, sem a linha que recolhe: a tela cheia do versículo, onde a
   * pessoa foi justamente para ler.
   */
  fixoAberto?: boolean
}

/**
 * Versículo do dia: o da lista pronta (o mesmo para todos na mesma data) ou o que a liderança
 * da comunidade escolheu (D138), que também decide se ele aparece no Início. Nas telas de navegação é uma linha fina de 44 pt sob a
 * saudação (D62): ícone, o começo do texto entre aspas e o chevron; tocar abre
 * o texto inteiro e a tradução, tocar de novo recolhe. Aberto, segue o
 * mockup: texto de leitura 17/26 selecionável, referência com a sigla da
 * tradução e "Sobre a tradução". Com fonte grande (1,35 ou mais) o começo vai
 * a 2 linhas e a referência desce.
 */
export function CartaoDoVersiculo({ fixoAberto = false }: Props) {
  // D138: o da comunidade (escolhido pela liderança) ou o da lista pronta.
  const v = versiculoDeHoje(useHoje(), useVersiculoDaComunidade())
  const { cores } = useTema()
  const { t } = useIdioma()
  const { fontScale } = useWindowDimensions()
  const fonteGrande = fontScale >= 1.35
  const texto = semColchetes(v.texto)

  const conteudo = (
    <>
      {/* O texto é da Bíblia Livre, em português nos três idiomas: o leitor de tela lê com a voz certa. */}
      <Texto
        variante="leitura"
        selectable
        {...(v.daListaPronta ? { accessibilityLanguage: 'pt-BR' } : {})}
      >
        {texto}
      </Texto>
      <Texto variante="legenda" cor="textoSuave">
        {v.daListaPronta ? `${v.referencia} · ${SIGLA}` : v.referencia}
      </Texto>
      {fixoAberto ? null : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: ESPACO.e16 }}>
          <Botao
            titulo={t('Ler com calma')}
            variante="terciario"
            alinhado
            rotuloAcessivel={t('Ler o versículo do dia com calma e escolher o horário')}
            aoPressionar={() => router.push('/versiculo')}
          />
          {v.daListaPronta ? (
            <Botao
              titulo={t('Sobre a tradução')}
              variante="terciario"
              alinhado
              rotuloAcessivel={t('Sobre a tradução: {{traducao}}, {{licenca}}', {
                traducao: ATRIBUICAO.traducao,
                licenca: ATRIBUICAO.licenca,
              })}
              aoPressionar={() => router.push('/versiculo/traducao')}
            />
          ) : null}
        </View>
      )}
    </>
  )

  // A liderança tirou do Início: some das telas de navegação; a tela do versículo continua.
  if (!fixoAberto && !v.noInicio) return null

  if (fixoAberto) {
    return (
      <Cartao sobrancelha={t('Versículo do dia')} intervalo={ESPACO.e8}>
        {conteudo}
      </Cartao>
    )
  }

  return (
    <Acordeao
      chave="versiculo"
      rotuloRecolhido={t('Versículo do dia, {{referencia}}. Recolhido. Toque para ler.', {
        referencia: v.referencia,
      })}
      rotuloAberto={t('Versículo do dia, {{referencia}}. Aberto. Toque para recolher.', {
        referencia: v.referencia,
      })}
      cabecalho={(aberto) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
          <Icone nome="versiculo" cor={cores.textoSuave} tamanho={18} />
          <View style={{ flex: 1 }}>
            {aberto ? (
              <Texto variante="rotulo" cor="textoSuave" accessibilityRole="text">
                {t('Versículo do dia')}
              </Texto>
            ) : (
              <>
                <Texto
                  variante="corpo"
                  cor="textoSuave"
                  numberOfLines={fonteGrande ? 2 : 1}
                  accessibilityRole="text"
                  {...(v.daListaPronta ? { accessibilityLanguage: 'pt-BR' } : {})}
                >
                  {comecoDoVersiculo(v.texto)}
                </Texto>
                {fonteGrande ? (
                  <Texto variante="legenda" cor="textoSuave" accessibilityRole="text">
                    {v.referencia}
                  </Texto>
                ) : null}
              </>
            )}
          </View>
        </View>
      )}
    >
      <Cartao intervalo={ESPACO.e8}>{conteudo}</Cartao>
    </Acordeao>
  )
}
