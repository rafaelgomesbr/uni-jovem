/**
 * Ministérios (ADR 0010, D89): o formato das respostas da API, pelo contrato
 * `docs/design/v3/ministerios-api.md`. Só tipos: as regras moram na API e em `@uj/dominio`.
 */
import type { FuncaoNoMinisterio, Papel } from '@uj/dominio'

import type { DadosDoAvatar } from '@/ui/Avatar'

import type { GuardadosDoMinisterio, MarcaDeGuardada } from './contratoDasPontas'
import type { CamposDeConviteNoMinisterio } from './contratoDosConvites'

/**
 * Um ministério em que a pessoa está (`GET /eu`, `GET /c/:id`, `GET /membros`). Com `guardada`
 * (C3, pessoa desativada), NÃO é participação ativa: leia por `participacoesAtivas`.
 */
export interface MinisterioDaPessoa extends MarcaDeGuardada {
  id: string
  nome: string
  funcao: FuncaoNoMinisterio
}

/** A etiqueta do ministério num encontro; `null` é o encontro Geral (toda a igreja). */
export interface MinisterioDoEncontro {
  id: string
  nome: string
  arquivado?: boolean
}

/** Item de `GET /c/:id/ministerios`. */
export interface ResumoDoMinisterio {
  id: string
  nome: string
  descricao: string | null
  areas: string[]
  arquivado: boolean
  versao: number
  /** Líderes e membros, juntos. */
  pessoas: number
  lideres: { vinculoId: string; nome: string }[]
  minhaFuncao: FuncaoNoMinisterio | null
}

export interface ListaDeMinisterios {
  ministerios: ResumoDoMinisterio[]
  euLidero: string[]
  euParticipo: string[]
}

export interface PessoaDoMinisterio {
  vinculoId: string
  nome: string
  papel: Papel
  funcao: FuncaoNoMinisterio
  desde: string
  avatar: DadosDoAvatar | null
  temFoto: boolean
  fotoVersao: string | null
}

export interface EncontroDoMinisterio {
  id: string
  titulo: string
  inicio: string
  duracaoMin: number
  status: 'rascunho' | 'publicado' | 'adiado' | 'cancelado' | 'encerrado'
}

/**
 * `GET /c/:id/ministerios/:ministerioId`. `guardados` (C3) só chega para a organização;
 * `possoConvidar` (convites de ministério), quando a API mandar.
 */
export interface DetalheDoMinisterio extends GuardadosDoMinisterio, CamposDeConviteNoMinisterio {
  id: string
  nome: string
  descricao: string | null
  areas: string[]
  arquivado: boolean
  arquivadoEm: string | null
  versao: number
  lideres: PessoaDoMinisterio[]
  membros: PessoaDoMinisterio[]
  proximosEncontros: EncontroDoMinisterio[]
  /**
   * Quantos encontros do ministério ainda vão acontecer (todos, não só os 10 de
   * `proximosEncontros`): a pergunta de arquivar diz o número. Opcional: API anterior não manda.
   */
  encontrosFuturos?: number
  minhaFuncao: FuncaoNoMinisterio | null
  possoGerenciar: boolean
  possoNomearLider: boolean
  possoGerenciarMembros: boolean
  possoCriarEncontro: boolean
}

/** Corpo de `POST` e `PATCH /ministerios`. */
export interface DadosDoMinisterio {
  nome: string
  descricao: string | null
  areas: string[]
}
