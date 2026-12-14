import { useSessao } from '@/estado/sessao'
import { useIdioma, type Traduzir } from '@/i18n'
import { Aviso } from '@/ui/Aviso'
import { Tela } from '@/ui/Tela'

import { SemComunidade } from '../navegacao/SemComunidade'
import { usePedidosDeEntrada } from './consultas'
import { usePode } from './permissoes'
import { SecaoPedidos } from './SecaoPedidos'

/** "Pelo código ou pelo QR", quando todos chegaram pelo mesmo caminho; senão, nada. */
function subtituloDosPedidos(origens: (string | null | undefined)[], t: Traduzir): string | null {
  if (origens.length === 0) return null
  const [primeira] = origens
  if (!origens.every((o) => o === primeira)) return null
  const n = origens.length
  if (primeira === 'codigo')
    return n === 1
      ? t('Pediu pelo código ou pelo QR da parede.')
      : t('Todas pediram pelo código ou pelo QR da parede.')
  if (primeira === 'busca')
    return n === 1
      ? t('Achou a comunidade pela busca.')
      : t('Todas acharam a comunidade pela busca.')
  return null
}

/**
 * Rota `/pedidos-de-entrada`: "2 pessoas querem entrar" da versão C (D136). Só os pedidos (ADR
 * 0007, administração e organizador): os convites moram no Convidar, junto de quem os cria. O
 * toque na notificação de pedido chega aqui com `?segmento=pedidos`, que segue valendo.
 */
export function TelaPedidosEConvites() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Pedidos de entrada')}>
        <SemComunidade oQue={t('os pedidos de entrada')} />
      </Tela>
    )
  }
  return <Conteudo comunidade={comunidadeAtiva} />
}

function Conteudo({
  comunidade,
}: {
  comunidade: NonNullable<ReturnType<typeof useSessao>['comunidadeAtiva']>
}) {
  const { t } = useIdioma()
  const pode = usePode()
  const verPedidos = pode('pedido_entrada', 'ler')
  const pedidos = usePedidosDeEntrada(comunidade.id, verPedidos)
  const ativa = comunidade.estado === 'ativa'
  if (!verPedidos) {
    return (
      <Tela pilha titulo={t('Pedidos de entrada')}>
        <Aviso tipo="alerta" titulo={t('Pedidos de entrada são da organização')}>
          {t(
            'Quem organiza a comunidade decide quem entra. Se alguém quer entrar, peça à liderança.',
          )}
        </Aviso>
      </Tela>
    )
  }

  const lista = pedidos.data ?? []
  const n = lista.length
  const titulo =
    n === 0
      ? t('Pedidos de entrada')
      : t('1 pessoa quer entrar', { n, plural: '{{n}} pessoas querem entrar' })
  const subtitulo = subtituloDosPedidos(
    lista.map((p) => p.origem),
    t,
  )

  return (
    <Tela pilha titulo={titulo} {...(subtitulo ? { descricao: subtitulo } : {})}>
      <SecaoPedidos comunidade={comunidade} pedidos={pedidos} podeAlterar={ativa} />
    </Tela>
  )
}
