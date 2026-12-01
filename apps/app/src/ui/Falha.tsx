import { mensagemDoErro, SemConexao } from '@/servicos/erros'

import { useIdioma } from '@/i18n'
import { juntarFrases } from '@/utilidades/frases'

import { Aviso } from './Aviso'
import { EstadoVazio } from './EstadoVazio'
import { useAnunciar } from './useAnunciar'

interface PropsDoAvisoDeFalha {
  /** Erro de qualquer origem; a mensagem humana vem de `mensagemDoErro`. */
  erro?: unknown
  /** Texto próprio, no lugar da mensagem do erro. */
  mensagem?: string
  titulo?: string
  aoTentarDeNovo?: () => void
}

/**
 * Falha de uma ação ou de um bloco da tela (seção 2.12.23): o `Aviso` de
 * erro com título específico, a mensagem em linguagem humana e, quando dá,
 * o terciário "Tentar de novo". Sem conexão vira alerta. Sempre anunciado
 * (o papel `alert` não fala no iOS). Erro que pede ação não vai em toast.
 */
export function AvisoDeFalha({ erro, mensagem, titulo, aoTentarDeNovo }: PropsDoAvisoDeFalha) {
  const { t } = useIdioma()
  const semConexao = erro instanceof SemConexao
  return (
    <Aviso
      tipo={semConexao ? 'alerta' : 'erro'}
      titulo={titulo ?? (semConexao ? t('Sem conexão') : t('Não deu certo'))}
      anunciar
      {...(aoTentarDeNovo
        ? { acao: { titulo: t('Tentar de novo'), aoPressionar: aoTentarDeNovo } }
        : {})}
    >
      {mensagem ?? mensagemDoErro(erro)}
    </Aviso>
  )
}

interface PropsDoErroDaTela {
  erro: unknown
  /** Título próprio ("A programação não abriu"). */
  titulo?: string
  /** Completa "Não deu para carregar ..." ("a agenda", "as suas escalas"), quando não há título. */
  oQue?: string
  aoTentarDeNovo: () => void
  /** Saída que não depende da tela quebrada (ex.: "Voltar ao início" do limite de erro de rota). */
  acaoSecundaria?: { titulo: string; aoPressionar: () => void }
}

/**
 * Erro de tela inteira (2.12.23): um estado vazio com o ícone de erro e o
 * primário "Tentar de novo", no lugar do conteúdo que não carregou. Sem
 * internet é alerta, não erro: o título diz isso. Anunciado ao aparecer.
 */
export function ErroDaTela({
  erro,
  titulo,
  oQue,
  aoTentarDeNovo,
  acaoSecundaria,
}: PropsDoErroDaTela) {
  const { t } = useIdioma()
  const semConexao = erro instanceof SemConexao
  const tituloFinal =
    titulo ??
    (semConexao
      ? t('Sem conexão')
      : oQue
        ? t('Não deu para carregar {{oQue}}', { oQue })
        : t('Não deu para abrir'))
  const descricao = mensagemDoErro(erro)
  useAnunciar(juntarFrases([tituloFinal, descricao]))
  return (
    <EstadoVazio
      icone={semConexao ? 'semConexao' : 'erro'}
      titulo={tituloFinal}
      descricao={descricao}
      acao={{ titulo: t('Tentar de novo'), icone: 'sincronizar', aoPressionar: aoTentarDeNovo }}
      {...(acaoSecundaria ? { acaoSecundaria } : {})}
    />
  )
}
