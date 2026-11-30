import type { QueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { ERROS_QUE_ENCERRAM_O_CONVITE, type RespostaDoAceite } from '@/servicos/contratoDosConvites'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { descartarConviteEmEspera } from './conviteEmEspera'

/** A frase do pedido de entrada pelo convite de ministério (a liderança avalia, não é promessa). */
export function fraseDoPedidoEnviado(igreja: string, ministerio: string): string {
  return `Seu pedido foi enviado. A liderança da ${igreja} vai avaliar o seu pedido. Se aprovar, você já entra no ministério ${ministerio}.`
}

/** A pessoa ficou dentro (entrou agora ou já estava): só aí a igreja do convite vira a ativa. */
export function ficouDentro(resposta: RespostaDoAceite | null | undefined): boolean {
  return resposta?.resultado === 'entrou' || resposta?.resultado === 'ja_participava'
}

/**
 * Depois do aceite: a sessão (`/eu`, com igrejas e ministérios) e, na igreja do convite, a lista e
 * o detalhe dos ministérios, para a pessoa aparecer neles na hora.
 */
export async function atualizarDepoisDoAceite(
  consultas: QueryClient,
  comunidadeId: string | null | undefined,
): Promise<void> {
  await Promise.all([
    consultas.invalidateQueries({ queryKey: CHAVES.eu }),
    comunidadeId
      ? consultas.invalidateQueries({ queryKey: CHAVES.ministerios(comunidadeId) })
      : Promise.resolve(),
  ])
}

/**
 * Convite de ministério de quem ainda não é da igreja, criado por organizador ou líder: vira pedido
 * de entrada. A tela diz o que acontece e quem decide, com uma saída só (o Início).
 */
export function PedidoDoMinisterio({ igreja, ministerio }: { igreja: string; ministerio: string }) {
  return (
    <Tela pilha semVoltar titulo="Pedido enviado">
      <Cartao
        variante="momento"
        pose="nascendo"
        etiqueta="Aguardando a liderança"
        titulo={`Ministério ${ministerio}`}
        acoes={
          <Botao
            titulo="Ir para o Início"
            aoPressionar={() => {
              descartarConviteEmEspera()
              router.replace('/')
            }}
          />
        }
      >
        <Texto variante="corpo">{fraseDoPedidoEnviado(igreja, ministerio)}</Texto>
        <Texto variante="apoio" cor="textoSuave">
          Quando aprovarem, o sino do app avisa.
        </Texto>
      </Cartao>
    </Tela>
  )
}

/** O código da API para o app que não entende convite de ministério (409). */
export const ATUALIZE_O_APP = 'atualize_o_app'

/**
 * A API pediu para atualizar o app antes de entrar no ministério. Este app manda
 * `entendeMinisterio`, então não deveria acontecer; se acontecer, a tela diz o que fazer em
 * palavras comuns e tem saída (o Início, ou entrar, para quem ainda não tem sessão).
 */
export function PrecisaAtualizar({ conectado }: { conectado: boolean }) {
  const [titulo, descricao] = ERROS_QUE_ENCERRAM_O_CONVITE[ATUALIZE_O_APP]!
  return (
    <Tela pilha semVoltar aurora={1}>
      <EstadoVazio
        icone="link"
        titulo={titulo}
        descricao={descricao}
        telaInteira
        acao={{
          titulo: conectado ? 'Ir para o Início' : 'Ir para entrar',
          aoPressionar: () => {
            descartarConviteEmEspera()
            router.replace(conectado ? '/' : '/entrar')
          },
        }}
      />
    </Tela>
  )
}

/**
 * Entrou no ministério (ou já fazia parte): abre a página dele, com a frase em toast. Sem o id do
 * ministério na resposta, devolve `false` e quem chamou segue o caminho de sempre.
 */
export function abrirOMinisterio(resposta: RespostaDoAceite, ministerio: string): boolean {
  if (!resposta.ministerioId || !ficouDentro(resposta)) return false
  descartarConviteEmEspera()
  router.replace({
    pathname: '/ministerios/[ministerioId]',
    params: { ministerioId: resposta.ministerioId },
  })
  mostrarToast({
    texto:
      resposta.resultado === 'entrou'
        ? `Você entrou no ministério ${ministerio}.`
        : `Você já faz parte do ministério ${ministerio}.`,
  })
  return true
}
