import { podeCriarComunidade, POLITICAS } from '@uj/dominio'
import { router } from 'expo-router'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'

import { useMeuPedidoDeAcesso } from '../acesso/consultas'
import { MeuPedidoDeAcesso } from '../acesso/MeuPedidoDeAcesso'
import { MeusPedidos } from './MeusPedidos'

/**
 * "Falta só a sua igreja" (versão C, D142): os três caminhos numa lista, cada um com o que a
 * pessoa precisa ter em mãos. Quem recebeu um convite é a maioria, por isso vem primeiro. Com a
 * política `somente_criador` (ADR 0013), o terceiro leva à apresentação que termina em "Pedir
 * acesso"; se a política voltar a ser livre, volta "Criar uma comunidade". Antes deles, os pedidos
 * da própria conta (com "Cancelar pedido"), se houver. Na conta sem comunidade, "Sair da conta"
 * fica no fim: é a única saída dessa tela.
 */
export function ComecePorAqui({ comSair = false }: { comSair?: boolean }) {
  const { t } = useIdioma()
  const { sair } = useSessao()
  const criaSozinha = podeCriarComunidade(POLITICAS.comunidade, {
    criador: false,
    emailConfirmado: true,
  })
  // Quem pediu o app para a igreja vê a situação já aqui (falha aqui não ocupa a tela: a situação
  // completa, com "tentar de novo", fica em "Levar para a minha igreja").
  const pedidoDeAcesso = useMeuPedidoDeAcesso(!criaSozinha).data ?? null
  return (
    <>
      {pedidoDeAcesso ? <MeuPedidoDeAcesso pedido={pedidoDeAcesso} /> : null}
      <MeusPedidos />
      <Cartao lista>
        <Lista>
          <LinhaDeLista
            icone="sino"
            titulo={t('Tenho um convite')}
            descricao={t('Um código ou o QR da parede')}
            aoPressionar={() => router.push('/tenho-um-codigo')}
          />
          <LinhaDeLista
            icone="local"
            titulo={t('Procurar a minha igreja')}
            descricao={t('Pelo nome ou pela cidade')}
            aoPressionar={() => router.push('/procurar-comunidade')}
          />
          {criaSozinha ? (
            <LinhaDeLista
              icone="inicio"
              titulo={t('Criar uma comunidade')}
              descricao={t('Leva um minuto')}
              aoPressionar={() => router.push('/criar-comunidade')}
            />
          ) : (
            <LinhaDeLista
              icone="inicio"
              titulo={t('Levar para a minha igreja')}
              descricao={t('Veja três exemplos antes de pedir o acesso')}
              aoPressionar={() => router.push('/levar-para-a-igreja')}
            />
          )}
        </Lista>
      </Cartao>
      {comSair ? (
        <Botao
          titulo={t('Sair da conta')}
          variante="terciario"
          tamanho="compacto"
          style={{ alignSelf: 'center' }}
          aoPressionar={() => void sair()}
        />
      ) : null}
    </>
  )
}
