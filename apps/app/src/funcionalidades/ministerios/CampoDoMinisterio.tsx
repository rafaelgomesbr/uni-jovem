import { ESPACO } from '@uj/tokens'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { participacoesAtivas } from '@/servicos/contratoDasPontas'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { Icone } from '@/ui/Icone'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { ministeriosQueLidera, useOrganizaAComunidade } from '../comunidade/permissoes'
import { useMinisterios } from './consultas'
import { escolhaDoMinisterio, ministerioIdDaEscolha, type OpcaoDeMinisterio } from './textos'

export interface EscolhaDoMinisterio {
  /** Há o que escolher (a igreja tem ministérios, ou a pessoa lidera algum). */
  mostrar: boolean
  carregando: boolean
  opcoes: OpcaoDeMinisterio[]
  /** O valor marcado na lista (`geral` ou o id); `null` enquanto o líder de vários não escolheu. */
  valor: string | null
  mudar: (valor: string) => void
  /** O `ministerioId` para o corpo (`null` é Geral). */
  ministerioId: string | null
  /** Ainda falta escolher (quem lidera vários ministérios e não é da organização). */
  falta: boolean
  /** Mudou em relação ao que o encontro já tinha (só para editar). */
  mudou: boolean
  /** A pessoa tocou numa opção (mesmo que seja a que já estava). */
  tocado: boolean
  /** O nome da opção marcada ("Música", "Geral (toda a igreja)"); `null` sem escolha. */
  nome: string | null
}

/**
 * O estado do "De qual ministério?" (ADR 0010). A organização vê "Geral (toda a igreja)" e todos os
 * ministérios; quem só lidera vê os dele, e liderando um só ele já vem marcado. `atual` é o
 * ministério do encontro que já existe; `inicial`, o pedido de fora (a página do ministério abre o
 * Novo encontro já nele).
 */
export function useEscolhaDoMinisterio({
  comunidadeId,
  atual,
  inicial = null,
}: {
  comunidadeId: string
  atual?: { id: string; nome: string } | null
  inicial?: string | null
}): EscolhaDoMinisterio {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const organiza = useOrganizaAComunidade()
  const lidero = ministeriosQueLidera(comunidadeAtiva)
  // A organização precisa da lista inteira; quem só lidera já tem os dele na sessão.
  const lista = useMinisterios(comunidadeId, { ativo: organiza })
  const daSessao = participacoesAtivas(comunidadeAtiva?.ministerios).filter(
    (m) => m.funcao === 'lider',
  )
  const ministerios = organiza ? (lista.data?.ministerios ?? []) : daSessao
  const { mostrar, opcoes, padrao } = escolhaDoMinisterio({
    organiza,
    ministerios,
    lidero,
    ...(atual !== undefined ? { atual } : {}),
    t,
  })
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const pedido = inicial && opcoes.some((o) => o.valor === inicial) ? inicial : null
  const valor = escolhido ?? pedido ?? padrao
  const original = atual === undefined ? undefined : (atual?.id ?? null)
  return {
    mostrar,
    carregando: organiza && lista.isPending,
    opcoes,
    valor,
    mudar: setEscolhido,
    ministerioId: ministerioIdDaEscolha(valor),
    falta: mostrar && valor === null,
    mudou: original !== undefined && ministerioIdDaEscolha(valor) !== original,
    tocado: escolhido !== null,
    nome: opcoes.find((o) => o.valor === valor)?.rotulo ?? null,
  }
}

/**
 * "De qual ministério?" (ADR 0010): a lista de opções com o nome escrito, a explicação de quem
 * cuida do encontro e o erro em texto quando falta escolher.
 */
export function CampoDoMinisterio({
  escolha,
  erro = null,
  desabilitado = false,
}: {
  escolha: EscolhaDoMinisterio
  erro?: string | null
  desabilitado?: boolean
}) {
  const { t } = useIdioma()
  const { cores } = useTema()
  if (!escolha.mostrar) return null
  // Um título só: o da lista, dentro do cartão (como o rótulo de um campo).
  return (
    <CartaoDeVidro opaco intervalo={ESPACO.e8}>
      {escolha.carregando ? (
        <Esqueleto rotulo={t('Carregando os ministérios')}>
          <LinhaDeEsqueleto altura={56} />
        </Esqueleto>
      ) : (
        <ListaDeOpcoes
          rotulo={t('De qual ministério?')}
          valor={escolha.valor}
          aoMudar={(v) => {
            if (!desabilitado) escolha.mudar(v)
          }}
          opcoes={escolha.opcoes}
        />
      )}
      <Texto variante="apoio" cor="textoSuave">
        {t(
          'Os líderes do ministério também cuidam deste encontro. Todos da igreja continuam vendo.',
        )}
      </Texto>
      {erro ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
          <Icone nome="erroDeCampo" cor={cores.erro} tamanho={16} />
          <Texto variante="legenda" style={{ flex: 1 }}>
            {erro}
          </Texto>
        </View>
      ) : null}
    </CartaoDeVidro>
  )
}
