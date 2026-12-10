import { router } from 'expo-router'
import { useState } from 'react'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { ErroDaTela } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Tela } from '@/ui/Tela'
import { formatarData } from '@/utilidades/formatos'

import { VazioComSol } from '../entrada/VazioComSol'
import {
  estaAberto,
  SITUACAO_DO_PEDIDO_DE_ACESSO,
  TITULO_DOS_PEDIDOS_DE_ACESSO,
  useFilaDePedidosDeAcesso,
} from './pedidosDeAcesso'

const FILTROS = [
  { valor: 'abertos' as const, rotulo: paraTraduzir('Em aberto') },
  { valor: 'encerrados' as const, rotulo: paraTraduzir('Encerrados') },
]

/**
 * Fila de pedidos de acesso (ADR 0013), rota `/plataforma/pedidos-de-acesso`: quem pediu o app
 * para a igreja, pelo site ou pelo app. Os novos primeiro. Tocar abre o pedido.
 */
export function TelaPedidosDeAcesso() {
  const { conta } = useSessao()
  const { t, idioma } = useIdioma()
  const [filtro, setFiltro] = useState<'abertos' | 'encerrados'>('abertos')
  const fila = useFilaDePedidosDeAcesso()

  if (!conta?.criador) {
    return (
      <Tela pilha titulo={t(TITULO_DOS_PEDIDOS_DE_ACESSO)}>
        <EstadoVazio
          icone="seguranca"
          titulo={t('Área do Criador')}
          descricao={t('Só quem criou a plataforma acessa esta área.')}
          acao={{ titulo: t('Voltar para o início'), aoPressionar: () => router.replace('/') }}
        />
      </Tela>
    )
  }

  const visiveis = (fila.data ?? []).filter((p) => estaAberto(p) === (filtro === 'abertos'))
  return (
    <Tela pilha titulo={t(TITULO_DOS_PEDIDOS_DE_ACESSO)}>
      <PilulasDeFiltro
        rotulo={t('Mostrar pedidos')}
        pilulas={FILTROS.map((f) => ({ ...f, rotulo: t(f.rotulo) }))}
        selecionadas={[filtro]}
        aoMudar={([v]) => {
          if (v) setFiltro(v)
        }}
        sangrar
      />
      {fila.isPending ? (
        <Esqueleto rotulo={t('Carregando os pedidos')}>
          <CartaoDeEsqueleto />
          <CartaoDeEsqueleto />
        </Esqueleto>
      ) : fila.error ? (
        <ErroDaTela
          erro={fila.error}
          titulo={t('Os pedidos não abriram')}
          aoTentarDeNovo={() => void fila.refetch()}
        />
      ) : visiveis.length === 0 ? (
        <VazioComSol
          pose="pleno"
          titulo={
            filtro === 'abertos' ? t('Nenhum pedido esperando') : t('Nenhum pedido encerrado')
          }
          descricao={t(
            'Quando uma igreja pedir acesso pelo site ou pelo app, o pedido aparece aqui.',
          )}
        />
      ) : (
        <CartaoDeVidro lista>
          <Lista>
            {visiveis.map((p) => {
              const situacao = SITUACAO_DO_PEDIDO_DE_ACESSO[p.estado]
              const descricao = [
                p.cidade,
                p.nome,
                t('pedido em {{data}}', { data: formatarData(p.criadoEm, idioma) }),
              ].join(' · ')
              return (
                <LinhaDeLista
                  key={p.id}
                  avatar={{ nome: p.igreja }}
                  titulo={p.igreja}
                  descricao={descricao}
                  linhasDaDescricao={2}
                  extra={<Chip texto={t(situacao.texto)} tom={situacao.tom} />}
                  rotuloAcessivel={`${p.igreja}. ${descricao}. ${t(situacao.texto)}. ${t('Abrir')}`}
                  aoPressionar={() =>
                    router.push({
                      pathname: '/plataforma/pedido-de-acesso/[pedidoId]',
                      params: { pedidoId: p.id },
                    })
                  }
                />
              )
            })}
          </Lista>
        </CartaoDeVidro>
      )}
    </Tela>
  )
}
