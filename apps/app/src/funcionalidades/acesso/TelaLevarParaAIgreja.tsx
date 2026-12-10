import { router } from 'expo-router'

import { NOME_DO_APP } from '@/constantes'
import { paraTraduzir, useIdioma } from '@/i18n'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { AvisoDeFalha } from '@/ui/Falha'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import { DemonstracaoDaEtapa } from '../onboarding/Demonstracoes'
import type { Demonstracao } from '../onboarding/missao'
import { useMeuPedidoDeAcesso } from './consultas'
import { MeuPedidoDeAcesso } from './MeuPedidoDeAcesso'

/** Três exemplos que rodam só no aparelho (não gravam nada): o que a igreja passa a ter. */
const EXEMPLOS: readonly { demo: NonNullable<Demonstracao>; titulo: string; texto: string }[] = [
  {
    demo: 'evento',
    titulo: paraTraduzir('O roteiro do culto'),
    texto: paraTraduzir('Cada etapa na ordem, com quem conduz. Mude a ordem para ver.'),
  },
  {
    demo: 'escala',
    titulo: paraTraduzir('A escala'),
    texto: paraTraduzir('Cada pessoa recebe a convocação e responde com um toque.'),
  },
  {
    demo: 'aoVivo',
    titulo: paraTraduzir('Na hora do culto'),
    texto: paraTraduzir('Todos acompanham a etapa de agora e a que vem depois.'),
  },
]

/**
 * "Levar para a minha igreja" (ADR 0013), rota `/levar-para-a-igreja`: mostra o app funcionando
 * com exemplos de mentira e termina em UMA ação, "Pedir acesso". Quem já pediu vê a situação do
 * pedido no lugar do botão. Regra das lojas: nenhum preço, nenhuma palavra de pagamento e nenhum
 * link para o site aqui.
 */
export function TelaLevarParaAIgreja() {
  const { t } = useIdioma()
  const pedido = useMeuPedidoDeAcesso()
  const atual = pedido.data ?? null
  // Com pedido esperando resposta ou já atendido, não há o que pedir de novo.
  const podePedir = !pedido.isPending && (atual === null || atual.estado === 'recusado')
  return (
    <Tela
      pilha
      titulo={t('Levar para a minha igreja')}
      descricao={t(
        'O {{app}} organiza o culto, as escalas e os ministérios da igreja. Veja três exemplos e peça o acesso para a sua.',
        { app: NOME_DO_APP },
      )}
      barraDeAcao={
        podePedir ? (
          <BarraDeAcao>
            <Botao
              titulo={t('Pedir acesso para a minha igreja')}
              tamanho="grande"
              aoPressionar={() => router.push('/pedir-acesso')}
            />
          </BarraDeAcao>
        ) : undefined
      }
    >
      {pedido.error ? (
        <AvisoDeFalha
          erro={pedido.error}
          titulo={t('Seu pedido não carregou')}
          aoTentarDeNovo={() => void pedido.refetch()}
        />
      ) : null}
      {atual ? <MeuPedidoDeAcesso pedido={atual} /> : null}
      {EXEMPLOS.map((e) => (
        <CartaoDeVidro
          key={e.demo}
          opaco
          sobrancelha={t(e.titulo)}
          extra={<Chip texto={t('Exemplo')} tom="neutro" />}
        >
          <Texto variante="corpo" cor="textoSuave">
            {t(e.texto)}
          </Texto>
          <DemonstracaoDaEtapa demo={e.demo} />
        </CartaoDeVidro>
      ))}
    </Tela>
  )
}
