/**
 * Formato das respostas da API para eventos, séries, escalas, Início, ao vivo
 * e inscrições (F7 a F12). Só tipos: as regras moram na API e em `@uj/dominio`.
 * Datas chegam como texto ISO (o JSON não tem tipo de data).
 */
import type {
  EstadoAoVivo,
  ItemDeChecklistDoModelo,
  ModeloEmbutido,
  RegraDeRecorrencia,
  StatusDoEvento,
} from '@uj/dominio'

import type { PermissoesDaSerie } from './contratoDasPontas'
import type { AvisoDoInicio } from './contratoDosModulos'
import type { MinisterioDoEncontro } from './contratoDosMinisterios'

export type Visibilidade = 'interna' | 'publica'
export type TipoDeLocal = 'interno' | 'externo'

/** Item da lista `GET /eventos`. */
export interface ResumoDoEvento {
  id: string
  titulo: string
  categoria: string
  inicio: string
  duracaoMin: number
  fuso: string
  status: StatusDoEvento
  visibilidade: Visibilidade
  serieId: string | null
  versao: number
  localNome: string | null
  localTipo: TipoDeLocal | null
  quantidadeDeEtapas: number
  /** ADR 0010: o ministério do encontro; `null` é Geral (ausente em API anterior à 0034). */
  ministerio?: MinisterioDoEncontro | null
  /** D126: quantos foram chamados na escala (sem os que recusaram); ausente em API anterior. */
  convocados?: number
  /** D126: quantos dos chamados já confirmaram. */
  confirmados?: number
}

export interface Local {
  id: string
  nome: string
  tipo: TipoDeLocal
  endereco: string | null
  latitude: number | null
  longitude: number | null
  referencia: string | null
  arquivado?: boolean
  versao?: number
}

export interface Etapa {
  id: string
  ordem: number
  titulo: string
  descricao: string | null
  duracaoMin: number
  /**
   * Quem conduz sem ter conta no app (D122). Opcional: o pacote offline baixado antes da 0053 e a
   * API antiga não trazem o campo.
   */
  responsavelDeFora?: string | null
  versao: number
  inicioPrevisto: string
  fimPrevisto: string
}

export type EstadoDaAtribuicao = 'pendente' | 'confirmada' | 'recusada' | 'substituicao_pedida'

export interface Atribuicao {
  id: string
  etapaId: string | null
  vinculoId: string
  funcao: string
  estado: EstadoDaAtribuicao
  nome: string
}

interface ComResponsavel {
  responsavelVinculoId: string | null
  responsavelNome: string | null
}

export interface Tarefa extends ComResponsavel {
  id: string
  titulo: string
  descricao: string | null
  prazo: string | null
  concluidaEm: string | null
  versao: number
}

export interface Material extends ComResponsavel {
  id: string
  nome: string
  quantidade: string | null
  providenciadoEm: string | null
  versao: number
}

export type TipoDeChecklist = 'preparacao' | 'encerramento'

export interface ItemDeChecklist extends ComResponsavel {
  id: string
  tipo: TipoDeChecklist
  texto: string
  ordem: number
  marcadoEm: string | null
  versao: number
}

export interface Anexo {
  id: string
  tipo: 'link'
  titulo: string
  url: string
  criadoEm: string
}

export interface NotaInterna {
  id: string
  texto: string
  criadoEm: string
  autorContaId: string
}

/** `GET /eventos/:id`. Notas internas vêm vazias para quem não é organizador. */
/** `possoGerenciarSerie` (C2): o nome mora em `contratoDasPontas`. */
export interface DetalheDoEvento extends PermissoesDaSerie {
  id: string
  titulo: string
  descricao: string | null
  categoria: string
  inicio: string
  duracaoMin: number
  fuso: string
  status: StatusDoEvento
  motivoStatus: string | null
  visibilidade: Visibilidade
  /** ADR 0014: só o ministério do encontro vê. Ausente sem internet (o pacote não traz). */
  soMinisterio?: boolean
  /** D118: as pessoas precisam se inscrever? Ausente em pacote antigo: ver `pedeInscricao`. */
  comInscricao?: boolean
  /** D131: minutos antes da vez em que quem conduz a próxima etapa é avisado (1, 2 ou 5). */
  avisoDaVezMin?: number
  capacidade: number | null
  inscricaoAte: string | null
  listaDeEspera: boolean
  informacoesUteis: string | null
  serieId: string | null
  versao: number
  idPublico: string
  local: Local | null
  etapas: Etapa[]
  atribuicoes: Atribuicao[]
  tarefas: Tarefa[]
  materiais: Material[]
  checklist: ItemDeChecklist[]
  anexos: Anexo[]
  notas: NotaInterna[]
  /** ADR 0010: o ministério do encontro; `null` é Geral. */
  ministerio?: MinisterioDoEncontro | null
  /** A organização, ou quem lidera o ministério deste encontro: mostra os botões de organizar. */
  possoOrganizar?: boolean
}

export interface ModeloDaComunidade {
  id: string
  nome: string
  categoria: string
  descricao: string | null
  etapas: { titulo: string; duracaoMin: number; descricao?: string | null }[]
  checklist: ItemDeChecklistDoModelo[]
}

export interface RespostaDeModelos {
  embutidos: ModeloEmbutido[]
  daComunidade: ModeloDaComunidade[]
}

/** `GET /series/:id`. Esta rota responde em snake_case (colunas da tabela). */
export interface DetalheDaSerie {
  id: string
  regra: RegraDeRecorrencia
  hora_local: string
  fuso: string
  duracao_min: number
  inicio_em: string
  fim_em: string | null
  titulo: string
  descricao: string | null
  categoria: string
  local_id: string | null
  versao: number
  /** Encerrada: não recebe mais alterações (a API responde 409 `serie_encerrada`). */
  estado: 'ativa' | 'encerrada'
  encerrada_em: string | null
  /** ADR 0010 (D92): o ministério da repetição; `null` é o Geral. Ausente em API anterior. */
  ministerio_id?: string | null
  visibilidade?: Visibilidade
  /** ADR 0014: cada data nova nasce vista só pelo ministério. */
  so_ministerio?: boolean
  ocorrencias: {
    id: string
    inicio: string
    status: StatusDoEvento
    editadoIndividualmente: boolean
  }[]
}

// ------------------------------------------------------------ Início e escalas

export interface EventoDoInicio {
  id: string
  titulo: string
  categoria: string
  inicio: string
  duracaoMin: number
  status: StatusDoEvento
  localNome: string | null
  localTipo: TipoDeLocal | null
  /** ADR 0010: o ministério do encontro; `null` é Geral. */
  ministerio?: Pick<MinisterioDoEncontro, 'id' | 'nome'> | null
}

export interface EscalaDoInicio {
  id: string
  funcao: string
  estado: EstadoDaAtribuicao
  eventoId: string
  eventoTitulo: string
  eventoInicio: string
  etapaTitulo: string | null
}

export interface TarefaDoInicio {
  id: string
  titulo: string
  prazo: string | null
  eventoId: string
  eventoTitulo: string
}

/** Quem faz o quê num encontro da semana (D85). `eu` marca a parte da própria pessoa. */
export interface PessoaDaEscalaDaSemana {
  nome: string
  funcao: string
  estado: EstadoDaAtribuicao
  etapaTitulo: string | null
  eu: boolean
}

/** Encontro dos próximos 7 dias, com a escala (recusas não vêm). */
export interface EncontroDaSemana {
  id: string
  titulo: string
  inicio: string
  duracaoMin: number
  status: StatusDoEvento
  localNome: string | null
  escala: PessoaDaEscalaDaSemana[]
}

export interface RespostaDoInicio {
  proximosEventos: EventoDoInicio[]
  minhasEscalas: EscalaDoInicio[]
  minhasTarefas: TarefaDoInicio[]
  substituicoesAbertas: number
  /** Avisos publicados, fixados primeiro. Opcional: API antiga não manda. */
  avisos?: AvisoDoInicio[]
  /** "Sua semana" (D85). Opcional: API antiga não manda, e o bloco não aparece. */
  semana?: EncontroDaSemana[]
}

/** `GET /visao-geral?escopo=minha` (D59): só números da própria pessoa; texto de oração nunca vem. */
export interface MinhaVisaoGeral {
  escopo: 'minha'
  convocacoesParaResponder: number
  convocacoesProximas: number
  tarefasAbertas: number
  inscricoes: number
  /** Encontros em que a pessoa esteve, entre os que aconteceram nos últimos 30 dias. */
  presenca30dias: { presentes: number; encontros: number }
  oracoesAtivas: number
}

/** Encontro dos próximos 14 dias, com a situação das convocações (só contagens). */
export interface EncontroDaVisaoGeral {
  id: string
  titulo: string
  inicio: string
  fuso: string
  convocados: number
  semResposta: number
  recusadas: number
}

/** `GET /visao-geral?escopo=comunidade` (D59): organização; contagens e identificadores. */
export interface VisaoGeralDaComunidade {
  escopo: 'comunidade'
  pessoasAtivas: number
  proximosEncontros: EncontroDaVisaoGeral[]
  convocacoes: { semResposta: number; recusadas: number }
  pedidosDeEntrada: number
  /** Nulo para quem não pode ler denúncias (só administrador). */
  denunciasAbertas: number | null
  presencaMedia: { encontros: number; media: number | null }
  tarefasAtrasadas: number
}

/** `GET /convocacoes/aguardando-resposta` (D57): só contagens, para a organização. */
export interface EncontroAguardandoResposta {
  id: string
  titulo: string
  inicio: string
  fuso: string
  /** Convocados que ainda não responderam. */
  pendentes: number
  /** Convocados que avisaram que não podem ir. */
  recusadas: number
}

export interface MinhaEscala extends EscalaDoInicio {
  eventoStatus: StatusDoEvento
  /** Id do pedido de substituição em aberto, se houver. */
  substituicaoAberta: string | null
}

export interface Substituicao {
  id: string
  pedidaPor: string
  minha: boolean
  possoAssumir: boolean
  dirigida: boolean
  motivo: string | null
  funcao: string
  evento: { id: string; titulo: string; inicio: string }
  etapa: string | null
}

export interface Disponibilidade {
  vinculo_id: string
  data: string
  disponivel: boolean
  observacao: string | null
  nome: string | null
}

// ------------------------------------------------------------ ao vivo

/** `pulada`: o ao vivo foi encerrado antes de a etapa acontecer. */
export type SituacaoDaEtapaAoVivo = 'concluida' | 'atual' | 'proxima' | 'pulada'

export interface EtapaAoVivo {
  id: string
  titulo: string
  duracaoMin: number
  inicioPrevisto: string
  fimPrevisto: string
  inicioReal: string | null
  situacao: SituacaoDaEtapaAoVivo
  /** Primeiro nome de quem conduz pelo app (D131). Ausente na cópia antiga do aparelho. */
  pessoas?: string[]
  /** Quem conduz de fora do app (D122): só o nome, ninguém é avisado. */
  deFora?: string | null
  /** A pessoa que olha está escalada nesta etapa. */
  minha?: boolean
}

export interface RetratoAoVivo extends EstadoAoVivo {
  evento: { id: string; titulo: string; status: StatusDoEvento; inicio: string }
  versao: number
  condutor: { vinculoId: string; nome: string | null; ate: string } | null
  souCondutor: boolean
  /** Minutos antes da vez em que quem conduz a próxima etapa é avisado (1, 2 ou 5; D131). */
  avisoDaVezMin?: number
  atrasoMin: number | null
  etapas: EtapaAoVivo[]
  /** Relógio do servidor no momento da resposta (corrige o relógio do aparelho). */
  agora: string
}

export type ComandoDoAoVivo =
  'assumir' | 'liberar' | 'iniciar' | 'avancar' | 'voltar' | 'pausar' | 'retomar' | 'encerrar'

// ------------------------------------------------------------ inscrições e presença

export type EstadoDaInscricao = 'confirmada' | 'espera' | 'cancelada'

export interface Inscricao {
  id: string
  origem: 'publica' | 'membro'
  nome: string
  telefone: string | null
  email: string | null
  estado: EstadoDaInscricao
  codigoCheckin: string
  criadoEm: string
  promovidaEm: string | null
  presente: boolean
}

export interface ListaDeInscricoes {
  contagem: { confirmadas: number; espera: number; presentes: number }
  inscricoes: Inscricao[]
}

/** Resposta de `POST /inscricoes/eu` (idempotente: devolve a existente). */
export interface MinhaInscricao {
  inscricaoId: string
  estado: EstadoDaInscricao
  codigoCheckin: string
}

/** Item de `GET /inscricoes/eu` (as próprias inscrições, com o evento). */
export interface InscricaoMinha extends MinhaInscricao {
  criadaEm: string
  presente: boolean
  evento: {
    id: string
    titulo: string
    inicio: string
    duracaoMin: number
    fuso: string
    status: StatusDoEvento
    localNome: string | null
  }
}

export interface RespostaDasMinhasInscricoes {
  inscricoes: InscricaoMinha[]
}

export interface InscritoParaCheckin {
  inscricaoId: string
  vinculoId: string | null
  nome: string
  /** Já mascarado pela API. */
  telefone: string | null
  codigo: string
  estado: EstadoDaInscricao
  presente: boolean
}

export interface ListaDeCheckin {
  inscritos: InscritoParaCheckin[]
  membros: { vinculoId: string; nome: string; presente: boolean }[]
  geradoEm: string
}

export interface Presenca {
  id: string
  origem: 'qr' | 'manual' | 'offline'
  ocorridaEm: string
  inscricaoId: string | null
  vinculoId: string | null
  nome: string | null
}

export interface ListaDePresencas {
  total: number
  presencas: Presenca[]
}
