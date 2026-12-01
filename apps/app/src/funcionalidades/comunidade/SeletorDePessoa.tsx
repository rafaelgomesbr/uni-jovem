import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import type { Membro } from '@/servicos/contrato'
import { CampoDeEscolha } from '@/ui/CampoDeEscolha'
import { BlocoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { Texto } from '@/ui/Texto'

import { usePessoasAtivas } from './consultas'

/** Valor da opção "Ninguém por enquanto" no menu (o `null` de fora). */
const NINGUEM = ''

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

interface PropsDoSeletor {
  comunidadeId: string
  rotulo: string
  valor: string | null
  aoMudar: (vinculoId: string | null) => void
  /** Oferece "Ninguém por enquanto" como opção (responsável opcional). */
  permitirNinguem?: boolean
  /** Pessoas que não aparecem (ex.: quem já está na etapa, a própria pessoa). */
  excluir?: readonly string[]
  /** Observação curta por pessoa (ex.: "Indisponível neste dia"), entre parênteses depois do nome. */
  observacao?: (pessoa: Membro) => string | undefined
  /**
   * Motivo para a pessoa não poder ser escolhida (ex.: "Já convocado"). O menu do sistema não
   * mostra linha apagada: ela sai do menu, e uma frase embaixo diz quantas ficaram de fora e por quê.
   */
  motivoDesabilitada?: (pessoa: Membro) => string | undefined
  ajuda?: string | undefined
  erro?: string | null | undefined
}

/**
 * Escolher uma pessoa da comunidade no seletor do próprio aparelho (pedido do dono, 01/12/2026:
 * "imagina um app com 100 pessoas"). Todas as pessoas ativas, em ordem alfabética sem contar os
 * acentos; o menu do sistema rola e aguenta a lista inteira, sem busca e sem limite de 50.
 */
export function SeletorDePessoa({
  comunidadeId,
  rotulo,
  valor,
  aoMudar,
  permitirNinguem = false,
  excluir = [],
  observacao,
  motivoDesabilitada,
  ajuda,
  erro,
}: PropsDoSeletor) {
  const { t } = useIdioma()
  const { pessoas, isPending, error, refetch } = usePessoasAtivas(comunidadeId)

  if (isPending) {
    return (
      <Esqueleto rotulo={t('Carregando as pessoas')}>
        <BlocoDeEsqueleto altura={ESPACO.e40} />
        <BlocoDeEsqueleto altura={56} />
      </Esqueleto>
    )
  }
  if (error) {
    return (
      <AvisoDeFalha
        erro={error}
        titulo={t('As pessoas não carregaram')}
        aoTentarDeNovo={() => void refetch()}
      />
    )
  }

  const candidatas = pessoas
    .filter((p) => !excluir.includes(p.vinculoId))
    .sort((a, b) => semAcento(a.nome).localeCompare(semAcento(b.nome)))
  const foraDoMenu = candidatas.filter((p) => p.vinculoId !== valor && motivoDesabilitada?.(p))
  const motivos = [...new Set(foraDoMenu.map((p) => motivoDesabilitada?.(p) ?? ''))]
  const noMenu = candidatas.filter((p) => !foraDoMenu.includes(p))

  if (noMenu.length === 0 && !permitirNinguem) {
    return (
      <View style={{ gap: ESPACO.e4 }}>
        <Texto variante="rotulo">{rotulo}</Texto>
        <Texto variante="corpo" cor="textoSuave">
          {foraDoMenu.length > 0
            ? t('Ninguém pode ser escolhido agora: {{motivo}}.', {
                motivo: motivos.join(', ').toLowerCase(),
              })
            : t('Não há outra pessoa na comunidade para escolher.')}
        </Texto>
      </View>
    )
  }

  const opcoes = [
    ...(permitirNinguem ? [{ valor: NINGUEM, rotulo: t('Ninguém por enquanto') }] : []),
    ...noMenu.map((p) => {
      const obs = observacao?.(p)
      return { valor: p.vinculoId, rotulo: obs ? `${p.nome} (${obs})` : p.nome }
    }),
  ]

  return (
    <View style={{ gap: ESPACO.e4 }}>
      <CampoDeEscolha
        rotulo={rotulo}
        valor={valor ?? (permitirNinguem ? NINGUEM : null)}
        aoMudar={(v) => aoMudar(v === NINGUEM ? null : v)}
        opcoes={opcoes}
        textoVazio={t('Escolha a pessoa')}
        ajuda={ajuda}
        erro={erro}
      />
      {foraDoMenu.length > 0 ? (
        <Texto variante="legenda" cor="textoSuave">
          {t('{{n}} pessoa não aparece na lista: {{motivo}}.', {
            n: foraDoMenu.length,
            motivo: motivos.join(', ').toLowerCase(),
            plural: '{{n}} pessoas não aparecem na lista: {{motivo}}.',
          })}
        </Texto>
      ) : null}
    </View>
  )
}
