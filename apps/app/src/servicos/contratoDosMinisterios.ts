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
  /** D135: a função que ela mais confirmou nos encontros deste ministério no último ano. */
  funcaoMaisFeita?: string | null
}

export interface EncontroDoMinisterio {
  id: string
  titulo: string
  inicio: string
  duracaoMin: number
  status: 'rascunho' | 'publicado' | 'adiado' | 'cancelado' | 'encerrado'
  /** D135: o cartão do próximo encontro diz onde é e quem falta responder. */
  localNome?: string | null
  escalados?: number
  semResposta?: number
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
  /** D135: quantas músicas a comunidade tem, só no ministério que toca e canta. */
  musicas?: number | null
  minhaFuncao: FuncaoNoMinisterio | null
  possoGerenciar: boolean
  possoNomearLider: boolean
  possoGerenciarMembros: boolean
  possoCriarEncontro: boolean
  /**
   * D123: quem pediu pelo QR da parede e espera resposta. Só chega cheio para quem decide (a
   * organização e o líder). Opcional: API anterior não manda.
   */
  pedidosParaEntrar?: PedidoParaEntrarNoMinisterio[]
  /** D123: o meu pedido pelo QR espera resposta. */
  pediParaEntrar?: boolean
}

/** Um pedido feito pelo QR da parede por quem já é da igreja (D123). */
export interface PedidoParaEntrarNoMinisterio {
  id: string
  vinculoId: string
  nome: string
  pediuEm: string
  avatar: DadosDoAvatar | null
  temFoto: boolean
  fotoVersao: string | null
}

/** `GET`, `PUT` `/ministerios/:id/qr-da-parede` (D123). */
export interface QrDaParede {
  codigo: string
  /** O endereço que vai no QR: `/entrar/m/<codigo>`. */
  link: string
  /** A página do cartaz para imprimir (`<link>/cartaz`). */
  cartaz: string
  criadoEm: string
}

/** `POST /qr/previa` (D123): o que o QR mostra antes de pedir. */
export interface PreviaDoQr {
  comunidade: { nome: string; cor: string; id: string | null }
  ministerio: { nome: string; id: string | null }
  /** Nula sem a conta aberta. */
  relacao: 'fora' | 'pedido_de_entrada' | 'membro' | 'pediu' | 'participa' | 'desativado' | null
}

/** `POST /qr/pedir` (D123). */
export interface ResultadoDoQr {
  resultado: 'pedido_de_entrada' | 'pedido_ao_ministerio' | 'ja_participa'
  comunidade: { nome: string; id: string | null }
  ministerio: { nome: string; id: string | null }
}

/** Corpo de `POST` e `PATCH /ministerios`. */
export interface DadosDoMinisterio {
  nome: string
  descricao: string | null
  areas: string[]
}
