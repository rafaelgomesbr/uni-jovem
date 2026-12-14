import { router } from 'expo-router'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Tela } from '@/ui/Tela'

import { SemComunidade } from '../navegacao/SemComunidade'
import { useAtalhosDoMural } from './atalhosDoMural'
import { useMural } from './consultas'

/**
 * "Ajustes de Jovens Esperança" (rota `/ajustes-da-comunidade`, versão C, D133): o que só a
 * liderança mexe, aberto de Suas comunidades. Pedidos de entrada e convites, relatórios, lugares,
 * modelos, denúncias, configurações e código, cada linha só para quem a matriz deixa. Era a
 * "Organização" dobrada na aba Comunidade.
 */
export function TelaAjustesDaComunidade() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const ativa = comunidadeAtiva?.estado === 'ativa'
  const { organizacao, verPedidosEConvites, verPedidos } = useAtalhosDoMural(ativa)
  const mural = useMural(comunidadeAtiva?.id ?? null)
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Ajustes da comunidade')}>
        <SemComunidade />
      </Tela>
    )
  }
  const pedidos = verPedidos ? (mural.data?.organizacao?.pedidosDeEntrada ?? 0) : 0
  const textoDosPedidos = t('{{n}} pedido', { n: pedidos, plural: '{{n}} pedidos' })
  const nada = organizacao.length === 0 && !verPedidosEConvites
  return (
    <Tela pilha titulo={t('Ajustes de {{nome}}', { nome: comunidadeAtiva.nome })}>
      {nada ? (
        <EstadoVazio
          icone="ajustes"
          titulo={t('Só a liderança mexe nos ajustes')}
          descricao={t('Fale com quem administra a comunidade se algo precisar mudar.')}
          acao={{ titulo: t('Voltar'), variante: 'secundario', aoPressionar: () => router.back() }}
        />
      ) : (
        <Cartao lista>
          <Lista>
            {[
              ...(verPedidosEConvites
                ? [
                    <LinhaDeLista
                      key="pedidos"
                      icone="convidar"
                      titulo={t('Pedidos de entrada e convites')}
                      descricao={t('Quem pediu para entrar e os convites criados.')}
                      rotuloAcessivel={
                        pedidos
                          ? t('Pedidos de entrada e convites. {{n}} pedido esperando', {
                              n: pedidos,
                              plural: 'Pedidos de entrada e convites. {{n}} pedidos esperando',
                            })
                          : t('Pedidos de entrada e convites')
                      }
                      {...(pedidos > 0
                        ? { extra: <Chip situacao="novo" texto={textoDosPedidos} /> }
                        : {})}
                      aoPressionar={() => router.push('/pedidos-de-entrada')}
                    />,
                  ]
                : []),
              ...organizacao.map((i) => (
                <LinhaDeLista
                  key={i.rotulo}
                  icone={i.icone}
                  titulo={i.rotulo}
                  descricao={i.descricao}
                  rotuloAcessivel={`${i.rotulo}. ${i.descricao}`}
                  aoPressionar={() => router.push(i.href)}
                />
              )),
            ]}
          </Lista>
        </Cartao>
      )}
    </Tela>
  )
}

/** Quem vê a linha "Ajustes de ..." em Suas comunidades: quem tem ao menos um ajuste para mexer. */
export function useTemAjustesDaComunidade(ativa: boolean): boolean {
  const { organizacao, verPedidosEConvites } = useAtalhosDoMural(ativa)
  return organizacao.length > 0 || verPedidosEConvites
}
