import type { Acao, Recurso } from './permissoes.ts'

/**
 * "Só para consulta" (ADR 0011): a comunidade cuja assinatura ficou sem pagamento continua
 * lendo tudo e não grava. Esta é a FONTE ÚNICA do que continua valendo nesse estado: a API
 * (`apps/api/src/rotas/contexto.ts`) recusa o resto com `409 comunidade_so_leitura`, e o app usa
 * a mesma lista para decidir que botão trava. O banco libera os mesmos caminhos (migração 0040:
 * as funções e políticas destas ações usam o nível sem a cobrança).
 *
 * Os direitos da pessoa e da administração não dependem de pagamento: sair, exportar e excluir os
 * próprios dados, excluir a comunidade (e desfazer), denunciar e resolver denúncia, bloquear e
 * desbloquear, apagar ou esconder o próprio pedido de oração, sair de um ministério e escolher as
 * próprias notificações. Exportar e excluir a própria conta não têm comunidade no caminho e nem
 * passam por esta regra.
 */

/** Toda ação da matriz, no formato `recurso.acao`. */
export type AcaoDaMatriz = { [R in Recurso]: `${R}.${Acao<R>}` }[Recurso]

export const ACOES_QUE_VALEM_EM_SO_CONSULTA = [
  'vinculo.sair',
  'comunidade.aceitar_termo_do_admin',
  'comunidade.excluir',
  'comunidade.desfazer_exclusao',
  'exportacao.sem_contatos',
  'exportacao.com_contatos',
  'exportacao.baixar',
  'denuncia.criar',
  'denuncia.resolver',
  'bloqueio.criar',
  'bloqueio.desfazer',
  'pedido_oracao.excluir',
  'pedido_oracao.mudar_visibilidade',
  'ministerio.sair',
  'notificacao.configurar_proprias',
] as const satisfies readonly AcaoDaMatriz[]

const VALEM: ReadonlySet<string> = new Set(ACOES_QUE_VALEM_EM_SO_CONSULTA)

/**
 * A ação só lê (`ler`, `ler_*`, `listar`, `ver`, `acompanhar`). Leitura nunca é recusada em só
 * consulta (nem na comunidade suspensa).
 */
export function acaoDeLeitura(acao: string): boolean {
  return (
    acao === 'ler' ||
    acao === 'ver' ||
    acao.startsWith('ler_') ||
    acao === 'listar' ||
    acao === 'acompanhar'
  )
}

/**
 * A ação continua valendo numa comunidade só para consulta? Leitura sempre; escrita, só as da
 * lista. A API soma a isto a regra do método: pedido GET ou HEAD nunca é recusado por só consulta,
 * mesmo quando a porta da rota é uma ação de escrita (ex.: ver o código usa `ver_codigo`).
 */
export function valeEmSoConsulta<R extends Recurso>(recurso: R, acao: Acao<R>): boolean {
  return acaoDeLeitura(acao) || VALEM.has(`${recurso}.${acao}`)
}
