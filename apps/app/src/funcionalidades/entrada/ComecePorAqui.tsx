import { podeCriarComunidade, POLITICAS } from '@uj/dominio'
import { router } from 'expo-router'

import { useIdioma } from '@/i18n'
import { Botao } from '@/ui/Botao'

import { useMeuPedidoDeAcesso } from '../acesso/consultas'
import { MeuPedidoDeAcesso } from '../acesso/MeuPedidoDeAcesso'
import { CartaoDoVersiculo } from '../versiculo/CartaoDoVersiculo'
import { MeusPedidos } from './MeusPedidos'
import { VazioComSol } from './VazioComSol'

/**
 * "Comece por aqui" (UX v3, fluxo a): UMA pergunta e UMA ação principal. Quem recebeu um código ou
 * um link é a maioria, então "Tenho um código" é o único botão grande; procurar a comunidade e
 * levar o app para a própria igreja são links de texto, com o mesmo alvo de 44 pt mas sem o
 * mesmo peso. Com a política `somente_criador` (ADR 0013), o segundo link leva à apresentação
 * que termina em "Pedir acesso"; se a política voltar a ser livre, volta o "Criar uma
 * comunidade". Antes dela, os pedidos de entrada da própria conta (com "Cancelar pedido"), se
 * houver. O sol atrás do horizonte diz "ainda não" sem ocupar uma linha de texto. O versículo do
 * dia continua por último (o Início sem comunidade o mostrava e não atrapalha a decisão).
 */
export function ComecePorAqui() {
  const { t } = useIdioma()
  const criaSozinha = podeCriarComunidade(POLITICAS.comunidade, {
    criador: false,
    emailConfirmado: true,
  })
  // Quem pediu o app para a igreja vê a situação já no Início (falha aqui não ocupa a tela: a
  // situação completa, com "tentar de novo", fica em "Levar para a minha igreja").
  const pedidoDeAcesso = useMeuPedidoDeAcesso(!criaSozinha).data ?? null
  return (
    <>
      {pedidoDeAcesso ? <MeuPedidoDeAcesso pedido={pedidoDeAcesso} /> : null}
      <MeusPedidos />
      <VazioComSol
        titulo={t('Você recebeu um código ou um link?')}
        descricao={t('Com ele você entra no seu grupo em poucos segundos.')}
        acao={{ titulo: t('Tenho um código'), aoPressionar: () => router.push('/tenho-um-codigo') }}
        rodape={
          <>
            <Botao
              titulo={t('Procurar minha comunidade')}
              variante="terciario"
              aoPressionar={() => router.push('/procurar-comunidade')}
            />
            {criaSozinha ? (
              <Botao
                titulo={t('Criar uma comunidade')}
                variante="terciario"
                aoPressionar={() => router.push('/criar-comunidade')}
              />
            ) : (
              <Botao
                titulo={t('Levar para a minha igreja')}
                variante="terciario"
                aoPressionar={() => router.push('/levar-para-a-igreja')}
              />
            )}
          </>
        }
      />
      <CartaoDoVersiculo />
    </>
  )
}
