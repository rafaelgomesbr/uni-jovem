import type { QueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import type { Idioma } from '@uj/dominio'
import { useEffect } from 'react'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import {
  fimDoConviteTraduzido,
  type ConvocacaoDoConvite,
  type RespostaDoAceite,
} from '@/servicos/contratoDosConvites'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { compartilharTexto } from '@/utilidades/compartilhar'

import { descartarConviteEmEspera } from './conviteEmEspera'
import { diaDaConvocacao } from './convocacao'

/** A frase do pedido de entrada pelo convite de ministério (a liderança avalia, não é promessa). */
export function fraseDoPedidoEnviado(
  igreja: string,
  ministerio: string,
  t: Traduzir = traduzirAgora,
): string {
  return t(
    'Seu pedido foi enviado. A liderança da {{igreja}} vai avaliar o seu pedido. Se aprovar, você já entra no ministério {{ministerio}}.',
    { igreja, ministerio },
  )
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
  const { t } = useIdioma()
  return (
    <Tela pilha semVoltar titulo={t('Pedido enviado')}>
      <Cartao
        variante="momento"
        pose="nascendo"
        etiqueta={t('Aguardando a liderança')}
        titulo={t('Ministério {{ministerio}}', { ministerio })}
        acoes={
          <Botao
            titulo={t('Ir para o Início')}
            aoPressionar={() => {
              descartarConviteEmEspera()
              router.replace('/')
            }}
          />
        }
      >
        <Texto variante="corpo">{fraseDoPedidoEnviado(igreja, ministerio, t)}</Texto>
        <Texto variante="apoio" cor="textoSuave">
          {t('Quando aprovarem, o sino do app avisa.')}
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
  const { t } = useIdioma()
  const [titulo, descricao] = fimDoConviteTraduzido(ATUALIZE_O_APP, t)!
  return (
    <Tela pilha semVoltar aurora={1}>
      <EstadoVazio
        icone="link"
        titulo={titulo}
        descricao={descricao}
        telaInteira
        acao={{
          titulo: conectado ? t('Ir para o Início') : t('Ir para entrar'),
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
        ? traduzirAgora('Você entrou no ministério {{ministerio}}.', { ministerio })
        : traduzirAgora('Você já faz parte do ministério {{ministerio}}.', { ministerio }),
  })
  return true
}

/**
 * ADR 0012: aceitou a convocação (ou já estava confirmado nela): abre o encontro, com a frase em
 * toast. Quem chamou já trocou para a igreja do convite. Sem o encontro na resposta (API
 * anterior), devolve `false` e quem chamou segue o caminho de sempre.
 */
export function abrirOEncontro(resposta: RespostaDoAceite, titulo: string): boolean {
  if (!resposta.eventoId || !ficouDentro(resposta)) return false
  descartarConviteEmEspera()
  router.replace({ pathname: '/evento/[eventoId]', params: { eventoId: resposta.eventoId } })
  mostrarToast({
    texto:
      resposta.resultado === 'entrou'
        ? traduzirAgora('Pronto. Você está confirmado em {{titulo}}.', { titulo })
        : traduzirAgora('Você já estava confirmado em {{titulo}}.', { titulo }),
  })
  return true
}

/** O que vai para quem convidou: "Não vou poder ir a Sábado Jovem (sábado, 5/12). Obrigado pelo convite!" */
export function mensagemDeNaoPossoIr(
  c: Pick<ConvocacaoDoConvite, 'titulo' | 'inicio' | 'fuso'>,
  t: Traduzir = traduzirAgora,
  idioma?: Idioma,
) {
  return t('Não vou poder ir a {{titulo}} ({{dia}}). Obrigado pelo convite!', {
    titulo: c.titulo,
    dia: diaDaConvocacao(c.inicio, c.fuso, idioma),
  })
}

/**
 * "Não posso ir" no convite de convocação: nada é criado (nem conta, nem participação) e nada vai
 * ao servidor. Uma ação só (revisão de 01/12/2026): avisar quem convidou, com a mensagem pronta,
 * pela folha de compartilhar do celular (o WhatsApp aparece nela). Sem sessão não há "Ir para
 * entrar": quem não vai não precisa de conta. O convite guardado sai do aparelho ao chegar aqui;
 * o link continua valendo até vencer, se a pessoa mudar de ideia.
 */
export function NaoPossoIr({
  conectado,
  convocacao,
}: {
  conectado: boolean
  convocacao: Pick<ConvocacaoDoConvite, 'titulo' | 'inicio' | 'fuso'>
}) {
  const { t, idioma } = useIdioma()
  useEffect(() => {
    descartarConviteEmEspera()
  }, [])

  async function avisar() {
    const r = await compartilharTexto(mensagemDeNaoPossoIr(convocacao, t, idioma))
    if (r === 'copiado') {
      mostrarToast({
        texto: t('O WhatsApp não abriu aqui; a mensagem foi copiada. Cole na conversa.'),
        tipo: 'info',
      })
    } else if (r === 'falhou') {
      mostrarToast({
        texto: t('Não deu para abrir o WhatsApp agora. Tente de novo.'),
        tipo: 'erro',
      })
    }
  }

  return (
    <Tela pilha semVoltar={!conectado} aurora={1}>
      <EstadoVazio
        icone="compartilhar"
        titulo={t('Avise quem convidou')}
        descricao={t('Nada foi feito no app. Se mudar de ideia, toque no link de novo.')}
        telaInteira
        acao={{ titulo: t('Avisar pelo WhatsApp'), aoPressionar: () => void avisar() }}
      />
    </Tela>
  )
}
