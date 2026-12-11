import { router } from 'expo-router'
import { useState } from 'react'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import type {
  FiltroDeOracao,
  FiltroDeRespondidos,
  FiltroDeTipoDeOracao,
} from '@/servicos/contratoDosModulos'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { ErroDaTela } from '@/ui/Falha'
import { LinhaDePilulas, PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Tela } from '@/ui/Tela'

import { useAtalhosDoMural } from '../comunidade/atalhosDoMural'
import { VazioComSol } from '../comunidade/VazioComSol'
import { SemComunidade } from '../navegacao/SemComunidade'
import { CartaoDoPedido } from './CartaoDoPedido'
import { usePedidosDeOracao } from './consultas'

function novoPedido() {
  router.push('/oracao/novo')
}

function novoAgradecimento() {
  router.push({ pathname: '/oracao/novo', params: { tipo: 'agradecimento' } })
}

/**
 * Uma escolha só, em vez de três turmas de filtro combinadas (D121): é o que se procura de fato, e
 * ninguém precisa entender que "Meus" e "Respondidos" somam.
 */
type Vista = 'todos' | 'pedidos' | 'agradecimentos' | 'meus' | 'respondidos'

const CONSULTA_DA_VISTA: Readonly<
  Record<Vista, readonly [FiltroDeOracao, FiltroDeRespondidos, FiltroDeTipoDeOracao]>
> = {
  todos: ['todos', 'incluir', 'todos'],
  pedidos: ['todos', 'incluir', 'pedido'],
  agradecimentos: ['todos', 'incluir', 'agradecimento'],
  meus: ['meus', 'incluir', 'todos'],
  respondidos: ['todos', 'somente', 'pedido'],
}

/**
 * Rota `/oracao` (3.7.1, D121): pedidos e agradecimentos, um cartão para cada, com "Pedir oração" e
 * "Agradecer" no alto e uma linha de pílulas para escolher o que ver.
 */
export function TelaOracao() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const { podePublicarOracao } = useAtalhosDoMural(comunidadeAtiva?.estado === 'ativa')
  return (
    <Tela pilha titulo={t('Vamos orar')} descricao={t('Peça, agradeça e ore junto.')}>
      {comunidadeAtiva ? (
        <>
          {podePublicarOracao ? (
            <ParDeBotoes larguraMinima={140}>
              <Botao
                titulo={t('Pedir oração')}
                variante="secundario"
                icone="coracao"
                aoPressionar={novoPedido}
              />
              <Botao
                titulo={t('Agradecer')}
                variante="secundario"
                icone="oracao"
                aoPressionar={novoAgradecimento}
              />
            </ParDeBotoes>
          ) : null}
          <ListaDeOracao comunidadeId={comunidadeAtiva.id} />
        </>
      ) : (
        <SemComunidade oQue={t('os pedidos de oração')} />
      )}
    </Tela>
  )
}

function ListaDeOracao({ comunidadeId }: { comunidadeId: string }) {
  const { t } = useIdioma()
  const [vista, setVista] = useState<Vista>('todos')
  const pedidos = usePedidosDeOracao(comunidadeId, ...CONSULTA_DA_VISTA[vista])
  const vazio: Readonly<Record<Vista, readonly [string, string]>> = {
    todos: [
      t('Nada por aqui ainda.'),
      t('Os pedidos e agradecimentos da comunidade aparecem aqui.'),
    ],
    pedidos: [
      t('Nenhum pedido ainda.'),
      t('Quem pedir oração aparece aqui. O seu pedido começa visível só para você.'),
    ],
    agradecimentos: [
      t('Nenhum agradecimento ainda.'),
      t('Recebeu uma resposta? Conte aqui, com ou sem o seu nome.'),
    ],
    meus: [
      t('Você ainda não escreveu nada.'),
      t('Os seus pedidos e agradecimentos ficam aqui, com quem pode ver cada um.'),
    ],
    respondidos: [
      t('Nenhum pedido respondido.'),
      t('Quando um pedido for marcado como respondido, ele aparece aqui.'),
    ],
  }

  return (
    <>
      <LinhaDePilulas>
        <PilulasDeFiltro
          rotulo={t('O que mostrar')}
          selecionadas={[vista]}
          aoMudar={(v) => {
            if (v[0]) setVista(v[0])
          }}
          pilulas={[
            { valor: 'todos', rotulo: t('Todos') },
            { valor: 'pedidos', rotulo: t('Pedidos') },
            { valor: 'agradecimentos', rotulo: t('Agradecimentos') },
            { valor: 'meus', rotulo: t('Meus') },
            { valor: 'respondidos', rotulo: t('Respondidos') },
          ]}
        />
      </LinhaDePilulas>
      {pedidos.isPending ? (
        <Esqueleto rotulo={t('Carregando os pedidos')}>
          <CartaoDeEsqueleto />
          <CartaoDeEsqueleto />
        </Esqueleto>
      ) : pedidos.error ? (
        <ErroDaTela
          erro={pedidos.error}
          oQue={t('os pedidos')}
          aoTentarDeNovo={() => void pedidos.refetch()}
        />
      ) : pedidos.data.length === 0 ? (
        <VazioComSol titulo={vazio[vista][0]} descricao={vazio[vista][1]} pose="nascendo" />
      ) : (
        pedidos.data.map((p) => (
          <CartaoDoPedido key={p.id} pedido={p} comunidadeId={comunidadeId} />
        ))
      )}
    </>
  )
}
