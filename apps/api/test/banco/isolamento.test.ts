import type { InjectOptions } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { gerarToken, hmacDeToken } from '../../src/autenticacao/cripto.ts'
import { carregarConfig } from '../../src/config.ts'
import { correioDesligado } from '../../src/correio/correio.ts'
import { criarServidor } from '../../src/servidor.ts'
import {
  criarComunidade,
  criarConta,
  novoBanco,
  vincular,
  type BancoDeTeste,
} from '../apoio/banco.ts'
import { envDeTeste } from '../apoio/config.ts'
import { emBase64, imagem } from '../apoio/imagens.ts'
import { pessoaComSessao, type Pessoa } from '../apoio/pessoas.ts'

/**
 * SUÍTE DE ISOLAMENTO ENTRE COMUNIDADES (ADR 0002, item 6).
 *
 * Gerada do inventário de rotas do servidor: toda rota de comunidade precisa
 * ter um caso em CASOS, ou o teste "inventário" reprova. Para cada rota, a
 * administradora da comunidade A tenta:
 *   1. a rota com o id da comunidade B no caminho;
 *   2. a rota com o id de A no caminho e o id de um recurso de B;
 * e o esperado é 404 sempre, com os dados de B intactos no fim.
 */

const config = carregarConfig(envDeTeste())

/** Token verdadeiro da exportação de B: nem com ele A baixa o arquivo. */
const TOKEN_DE_B = 'token-da-exportacao-de-b-com-entropia-suficiente'

/** Imagem válida (PNG 8 × 8) para as rotas de envio de imagem. */
const PNG_PEQUENO =
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAEUlEQVQImWOI9r6NFTEMLQkAe/NgQcEglMgAAAAASUVORK5CYII='

/** Corpo válido por rota, para que a validação não responda antes da checagem de acesso. */
const CASOS: Record<string, Record<string, unknown> | undefined> = {
  'GET /api/v1/c/:comunidadeId': undefined,
  'PATCH /api/v1/c/:comunidadeId': { nome: 'Tomada' },
  'GET /api/v1/c/:comunidadeId/membros': undefined,
  'PATCH /api/v1/c/:comunidadeId/membros/:vinculoId': { papel: 'membro' },
  'POST /api/v1/c/:comunidadeId/sair': undefined,
  'GET /api/v1/c/:comunidadeId/convites': undefined,
  'POST /api/v1/c/:comunidadeId/convites': { papel: 'admin' },
  'POST /api/v1/c/:comunidadeId/convites/:conviteId/revogar': undefined,
  'GET /api/v1/c/:comunidadeId/auditoria': undefined,
  // F7: eventos e programação
  'GET /api/v1/c/:comunidadeId/locais': undefined,
  'POST /api/v1/c/:comunidadeId/locais': { nome: 'Salão', tipo: 'interno' },
  'PATCH /api/v1/c/:comunidadeId/locais/:localId': { nome: 'Tomado' },
  'GET /api/v1/c/:comunidadeId/modelos': undefined,
  'POST /api/v1/c/:comunidadeId/modelos': { nome: 'Modelo', categoria: 'Outra', etapas: [] },
  'DELETE /api/v1/c/:comunidadeId/modelos/:modeloId': undefined,
  'GET /api/v1/c/:comunidadeId/eventos': undefined,
  // D77: limpar os próximos encontros (a contagem e a limpeza) e excluir a comunidade
  'GET /api/v1/c/:comunidadeId/eventos/limpar-proximos': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/limpar-proximos': {
    modo: 'apagar',
    confirmo: true,
    totalEsperado: 1,
  },
  'POST /api/v1/c/:comunidadeId/excluir': { nome: 'Comunidade B', confirmo: true },
  'POST /api/v1/c/:comunidadeId/exclusao/desfazer': undefined,
  'POST /api/v1/c/:comunidadeId/eventos': {
    titulo: 'Invasão',
    categoria: 'Outra',
    inicio: '2026-12-01T10:00:00-03:00',
    duracaoMin: 30,
  },
  // D78: vários dias de uma vez (um encontro por dia, tudo ou nada).
  'POST /api/v1/c/:comunidadeId/eventos/em-lote': {
    categoria: 'Outra',
    dias: [{ data: '2026-12-01', hora: '10:00' }],
  },
  'GET /api/v1/c/:comunidadeId/eventos/:eventoId': undefined,
  'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId': { versao: 1, titulo: 'Tomado' },
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/status': { status: 'publicado' },
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/duplicar': {
    inicio: '2026-12-01T10:00:00-03:00',
  },
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/etapas': { titulo: 'Etapa', duracaoMin: 5 },
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/etapas/modelo': { modelo: 'sabado_padrao' },
  'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId/etapas/:etapaId': { titulo: 'Tomada' },
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/etapas': undefined,
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/etapas/:etapaId': undefined,
  'PUT /api/v1/c/:comunidadeId/eventos/:eventoId/etapas/ordem': {
    ids: ['00000000-0000-4000-8000-000000000000'],
  },
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/atribuicoes': {
    vinculoId: '00000000-0000-4000-8000-000000000000',
  },
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/atribuicoes/:atribuicaoId': undefined,
  // D101: convocar quem ainda não tem o app (o eventoId de B é um encontro da comunidade B).
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/convites-de-convocacao': { funcao: 'Violão' },
  // Cancelar o link (o conviteId de B é um convite da comunidade B; o eventoId, um encontro dela).
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/convites-de-convocacao/:conviteId': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/tarefas': { titulo: 'Tarefa' },
  'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId/tarefas/:tarefaId': { titulo: 'Tomada' },
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/tarefas/:tarefaId': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/materiais': { nome: 'Material' },
  'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId/materiais/:materialId': { nome: 'Tomado' },
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/materiais/:materialId': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/checklist': { tipo: 'preparacao', texto: 'Item' },
  'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId/checklist/:itemId': { texto: 'Tomado' },
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/checklist/:itemId': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/notas': { texto: 'Nota' },
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/notas/:notaId': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/anexos': {
    titulo: 'Link',
    url: 'https://exemplo.test/x',
  },
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/anexos/:anexoId': undefined,
  // F8: recorrência
  'POST /api/v1/c/:comunidadeId/series': {
    regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [6] },
    horaLocal: '16:00',
    inicioEm: '2026-12-05',
    titulo: 'Série invasora',
    categoria: 'Outra',
  },
  'GET /api/v1/c/:comunidadeId/series/:serieId': undefined,
  'PATCH /api/v1/c/:comunidadeId/series/:serieId': {
    versao: 1,
    escopo: 'serie',
    mudancas: { titulo: 'Tomada' },
  },
  'POST /api/v1/c/:comunidadeId/series/:serieId/encerrar': {
    aPartirDe: '2026-12-05',
    motivo: 'Invasão',
  },
  'DELETE /api/v1/c/:comunidadeId/series/:serieId': undefined,
  // F9: escalas e disponibilidade
  'GET /api/v1/c/:comunidadeId/minhas-escalas': undefined,
  // D57: o cartão "Aguardando resposta" da aba Escalas.
  'GET /api/v1/c/:comunidadeId/convocacoes/aguardando-resposta': undefined,
  'POST /api/v1/c/:comunidadeId/atribuicoes/:atribuicaoId/confirmar': undefined,
  'POST /api/v1/c/:comunidadeId/atribuicoes/:atribuicaoId/recusar': undefined,
  'POST /api/v1/c/:comunidadeId/atribuicoes/:atribuicaoId/substituicao': { motivo: 'Invasão' },
  'GET /api/v1/c/:comunidadeId/substituicoes': undefined,
  'POST /api/v1/c/:comunidadeId/substituicoes/:substituicaoId/assumir': undefined,
  'POST /api/v1/c/:comunidadeId/substituicoes/:substituicaoId/cancelar': undefined,
  'GET /api/v1/c/:comunidadeId/disponibilidade': undefined,
  'PUT /api/v1/c/:comunidadeId/disponibilidade/:data': { disponivel: true },
  'DELETE /api/v1/c/:comunidadeId/disponibilidade/:data': undefined,
  // D141: "Todo domingo de manhã".
  'GET /api/v1/c/:comunidadeId/disponibilidade/semanal': undefined,
  'PUT /api/v1/c/:comunidadeId/disponibilidade/semanal': {
    diaSemana: 0,
    periodo: 'manha',
    naoPosso: true,
  },
  // D85: "Tenho interesse"
  'GET /api/v1/c/:comunidadeId/interesses': undefined,
  'GET /api/v1/c/:comunidadeId/interesses/meus': undefined,
  'PUT /api/v1/c/:comunidadeId/interesses/meus': { areas: ['cozinha'], observacao: 'Invasão' },
  // D86: acompanhamento de quem quer ajudar e "Limpar a lista".
  'PUT /api/v1/c/:comunidadeId/interesses/:vinculoId/acompanhamento': { estado: 'conversamos' },
  'POST /api/v1/c/:comunidadeId/interesses/limpar': {
    vinculoIds: ['00000000-0000-4000-8000-000000000000'],
  },
  // 0038: "Quero participar" de novo (lembra a liderança das áreas já marcadas).
  'POST /api/v1/c/:comunidadeId/interesses/lembrar': { areas: ['cozinha'] },
  // ADR 0010: ministérios (lista, criar, detalhe, renomear e arquivar, membros e líderes).
  'GET /api/v1/c/:comunidadeId/ministerios': undefined,
  'POST /api/v1/c/:comunidadeId/ministerios': { nome: 'Invasão' },
  'GET /api/v1/c/:comunidadeId/ministerios/:ministerioId': undefined,
  // 0037: arquivar levando os encontros futuros para o Geral também não alcança B.
  'PATCH /api/v1/c/:comunidadeId/ministerios/:ministerioId': {
    versao: 1,
    nome: 'Tomado',
    arquivado: true,
    futurosParaOGeral: true,
  },

  'POST /api/v1/c/:comunidadeId/ministerios/:ministerioId/membros': {
    vinculoId: '00000000-0000-4000-8000-000000000000',
  },
  'DELETE /api/v1/c/:comunidadeId/ministerios/:ministerioId/membros/:vinculoId': undefined,
  'PUT /api/v1/c/:comunidadeId/ministerios/:ministerioId/lideres/:vinculoId': undefined,
  'DELETE /api/v1/c/:comunidadeId/ministerios/:ministerioId/lideres/:vinculoId': undefined,
  // D97: convites de ministério (o conviteId de B é um convite da comunidade B).
  'POST /api/v1/c/:comunidadeId/ministerios/:ministerioId/convites': { funcao: 'membro' },
  'GET /api/v1/c/:comunidadeId/ministerios/:ministerioId/convites': undefined,
  'DELETE /api/v1/c/:comunidadeId/ministerios/:ministerioId/convites/:conviteId': undefined,
  // D123: QR da parede e pedidos ao ministério (o pedido de B é de alguém de B).
  'GET /api/v1/c/:comunidadeId/ministerios/:ministerioId/qr-da-parede': undefined,
  'PUT /api/v1/c/:comunidadeId/ministerios/:ministerioId/qr-da-parede': undefined,
  'DELETE /api/v1/c/:comunidadeId/ministerios/:ministerioId/qr-da-parede': undefined,
  'POST /api/v1/c/:comunidadeId/ministerios/:ministerioId/pedidos/:pedidoDeMinisterioId/aceitar':
    undefined,
  'DELETE /api/v1/c/:comunidadeId/ministerios/:ministerioId/pedidos/:pedidoDeMinisterioId':
    undefined,
  // F10
  'GET /api/v1/c/:comunidadeId/inicio': undefined,
  // D59: visão geral do Início (a minha e a da comunidade).
  'GET /api/v1/c/:comunidadeId/visao-geral': undefined,
  // D94 (0039): aniversariantes, frequência (lista e de uma pessoa) e resumo do mês.
  'GET /api/v1/c/:comunidadeId/aniversariantes': undefined,
  'GET /api/v1/c/:comunidadeId/frequencia': undefined,
  'GET /api/v1/c/:comunidadeId/membros/:vinculoId/frequencia': undefined,
  // D135: o resumo de uma pessoa (Serve em, Sabe fazer, Dias em que não pode).
  'GET /api/v1/c/:comunidadeId/membros/:vinculoId/perfil': undefined,
  'GET /api/v1/c/:comunidadeId/resumo': undefined,
  // F11
  'GET /api/v1/c/:comunidadeId/eventos/:eventoId/ao-vivo': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/ao-vivo': { comando: 'assumir', versao: 0 },
  // F12
  'GET /api/v1/c/:comunidadeId/eventos/:eventoId/inscricoes': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/inscricoes/eu': undefined,
  'GET /api/v1/c/:comunidadeId/inscricoes/eu': undefined,
  'POST /api/v1/c/:comunidadeId/inscricoes/:inscricaoId/cancelar': undefined,
  'GET /api/v1/c/:comunidadeId/eventos/:eventoId/checkin': undefined,
  'GET /api/v1/c/:comunidadeId/eventos/:eventoId/presencas': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/presencas': {
    chaveIdempotencia: '00000000-0000-4000-8000-000000000001',
    origem: 'manual',
    nomeAvulso: 'Invasor',
  },
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/presencas/:presencaId': undefined,
  // F15: pedidos de oração
  'GET /api/v1/c/:comunidadeId/oracao': undefined,
  'POST /api/v1/c/:comunidadeId/oracao': { texto: 'Invasão', visibilidade: 'comunidade' },
  'GET /api/v1/c/:comunidadeId/oracao/:pedidoId': undefined,
  'PATCH /api/v1/c/:comunidadeId/oracao/:pedidoId': { texto: 'Tomado' },
  'PUT /api/v1/c/:comunidadeId/oracao/:pedidoId/visibilidade': {
    de: 'comunidade',
    para: 'somente_eu',
  },
  'POST /api/v1/c/:comunidadeId/oracao/:pedidoId/respondido': { respondido: true },
  'POST /api/v1/c/:comunidadeId/oracao/:pedidoId/orando': undefined,
  'DELETE /api/v1/c/:comunidadeId/oracao/:pedidoId/orando': undefined,
  'DELETE /api/v1/c/:comunidadeId/oracao/:pedidoId': undefined,
  // F15: sugestões
  'GET /api/v1/c/:comunidadeId/sugestoes': undefined,
  'POST /api/v1/c/:comunidadeId/sugestoes': { titulo: 'Invasão', texto: 'Texto' },
  'GET /api/v1/c/:comunidadeId/sugestoes/:sugestaoId': undefined,
  'PATCH /api/v1/c/:comunidadeId/sugestoes/:sugestaoId': { status: 'recusada', resposta: 'Não' },
  'DELETE /api/v1/c/:comunidadeId/sugestoes/:sugestaoId': undefined,
  // F15: conteúdos
  'GET /api/v1/c/:comunidadeId/conteudos/musicas': undefined,
  'POST /api/v1/c/:comunidadeId/conteudos/musicas': { titulo: 'Invasão' },
  'GET /api/v1/c/:comunidadeId/conteudos/musicas/:musicaId': undefined,
  'PATCH /api/v1/c/:comunidadeId/conteudos/musicas/:musicaId': { versao: 1, titulo: 'Tomada' },
  'DELETE /api/v1/c/:comunidadeId/conteudos/musicas/:musicaId': undefined,
  'PUT /api/v1/c/:comunidadeId/conteudos/musicas/:musicaId/musicos': { musicoIds: [] },
  // D76: PDF anexado à música (o corpo de verdade é bruto; a rota responde 404 antes de olhar o corpo)
  'GET /api/v1/c/:comunidadeId/conteudos/musicas/:musicaId/pdf': undefined,
  'PUT /api/v1/c/:comunidadeId/conteudos/musicas/:musicaId/pdf': { pdf: 'invasao' },
  'DELETE /api/v1/c/:comunidadeId/conteudos/musicas/:musicaId/pdf': undefined,
  'GET /api/v1/c/:comunidadeId/conteudos/musicos': undefined,
  'POST /api/v1/c/:comunidadeId/conteudos/musicos': { nome: 'Invasor' },
  'GET /api/v1/c/:comunidadeId/conteudos/musicos/:musicoId': undefined,
  'PATCH /api/v1/c/:comunidadeId/conteudos/musicos/:musicoId': { versao: 1, nome: 'Tomado' },
  'DELETE /api/v1/c/:comunidadeId/conteudos/musicos/:musicoId': undefined,
  'GET /api/v1/c/:comunidadeId/conteudos/palestrantes': undefined,
  'POST /api/v1/c/:comunidadeId/conteudos/palestrantes': { nome: 'Invasor' },
  'GET /api/v1/c/:comunidadeId/conteudos/palestrantes/:palestranteId': undefined,
  'PATCH /api/v1/c/:comunidadeId/conteudos/palestrantes/:palestranteId': {
    versao: 1,
    nome: 'Tomado',
  },
  'DELETE /api/v1/c/:comunidadeId/conteudos/palestrantes/:palestranteId': undefined,
  'GET /api/v1/c/:comunidadeId/conteudos/dinamicas': undefined,
  'POST /api/v1/c/:comunidadeId/conteudos/dinamicas': { titulo: 'Invasão' },
  'GET /api/v1/c/:comunidadeId/conteudos/dinamicas/:dinamicaId': undefined,
  'PATCH /api/v1/c/:comunidadeId/conteudos/dinamicas/:dinamicaId': { versao: 1, titulo: 'Tomada' },
  'DELETE /api/v1/c/:comunidadeId/conteudos/dinamicas/:dinamicaId': undefined,
  // D61: repertório do encontro, avisar a banda e Meu repertório
  'GET /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio': {
    musicaId: '00000000-0000-4000-8000-000000000000',
  },
  'PATCH /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/:repertorioItemId': {
    tomDoDia: 'A',
  },
  // D80: cadastrar a música direto no repertório do encontro (música e item numa transação só)
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/nova-musica': {
    titulo: 'Invasão',
    links: [{ url: 'https://youtu.be/invasao' }],
  },
  'DELETE /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/:repertorioItemId': undefined,
  'PUT /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/ordem': {
    ids: ['00000000-0000-4000-8000-000000000000'],
  },
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/avisar': undefined,
  'GET /api/v1/c/:comunidadeId/meu-repertorio': undefined,
  // D66: pacote do repertório para usar sem internet (fatia 2 do modo músico)
  'GET /api/v1/c/:comunidadeId/eventos/:eventoId/repertorio/pacote': undefined,
  // D66: montar o sábado (igual ao último, lote, sugestões, lembrar), mural e cartão do momento
  'GET /api/v1/c/:comunidadeId/eventos/anteriores-para-copiar': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/copiar': { incluirMusicas: false },
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/atribuicoes/lote': {
    funcao: 'Bateria',
    vinculoIds: ['00000000-0000-4000-8000-000000000000'],
  },
  'GET /api/v1/c/:comunidadeId/eventos/:eventoId/sugestoes-de-convocacao': undefined,
  'POST /api/v1/c/:comunidadeId/eventos/:eventoId/lembrar-pendentes': undefined,
  'GET /api/v1/c/:comunidadeId/mural': undefined,
  // F15: avisos
  'GET /api/v1/c/:comunidadeId/avisos': undefined,
  'POST /api/v1/c/:comunidadeId/avisos': { titulo: 'Invasão', texto: 'Texto', publicar: true },
  'GET /api/v1/c/:comunidadeId/avisos/:avisoId': undefined,
  'PATCH /api/v1/c/:comunidadeId/avisos/:avisoId': { versao: 1, titulo: 'Tomado' },
  'POST /api/v1/c/:comunidadeId/avisos/:avisoId/publicar': undefined,
  'POST /api/v1/c/:comunidadeId/avisos/:avisoId/despublicar': undefined,
  'DELETE /api/v1/c/:comunidadeId/avisos/:avisoId': undefined,
  // F16: relatórios e exportações
  'GET /api/v1/c/:comunidadeId/relatorios/presenca': undefined,
  'GET /api/v1/c/:comunidadeId/relatorios/inscricoes': undefined,
  'GET /api/v1/c/:comunidadeId/relatorios/escalas': undefined,
  'GET /api/v1/c/:comunidadeId/relatorios/atividade': undefined,
  'GET /api/v1/c/:comunidadeId/exportacoes': undefined,
  'POST /api/v1/c/:comunidadeId/exportacoes': { tipo: 'membros', comContatos: true },
  'POST /api/v1/c/:comunidadeId/exportacoes/:exportacaoId/arquivo': { token: TOKEN_DE_B },
  'DELETE /api/v1/c/:comunidadeId/exportacoes/:exportacaoId': undefined,
  // F14: notificações (preferências e lista própria)
  'GET /api/v1/c/:comunidadeId/notificacoes': undefined,
  'GET /api/v1/c/:comunidadeId/notificacoes/preferencias': undefined,
  'PUT /api/v1/c/:comunidadeId/notificacoes/preferencias': { tipos: { avisos: false } },
  // F18: denúncias
  'POST /api/v1/c/:comunidadeId/denuncias': {
    recursoTipo: 'aviso',
    recursoId: '00000000-0000-4000-8000-000000000000',
    motivo: 'spam',
  },
  'GET /api/v1/c/:comunidadeId/denuncias': undefined,
  'PATCH /api/v1/c/:comunidadeId/denuncias/:denunciaId': {
    estado: 'procedente',
    retirarConteudo: true,
  },
  // F13: sincronização
  'POST /api/v1/c/:comunidadeId/sync/operacoes': {
    operacoes: [
      {
        chave: '00000000-0000-7000-8000-000000000001',
        vinculoId: '00000000-0000-4000-8000-000000000000',
        criadaEm: '2026-11-14T10:00:00-03:00',
        tipo: 'inscricao.intencao',
        dados: { eventoId: '00000000-0000-4000-8000-000000000000' },
      },
    ],
  },
  'GET /api/v1/c/:comunidadeId/sync/mudancas': undefined,
  // 29/11/2026: o ponto de partida do app que se atualiza sozinho.
  'GET /api/v1/c/:comunidadeId/sync/ponto': undefined,
  'GET /api/v1/c/:comunidadeId/eventos/:eventoId/pacote-offline': undefined,
  // D33: foto de perfil e logotipo
  'GET /api/v1/c/:comunidadeId/pessoas/:vinculoId/foto': undefined,
  'PUT /api/v1/c/:comunidadeId/logo': { imagem: PNG_PEQUENO },
  'DELETE /api/v1/c/:comunidadeId/logo': undefined,
  'GET /api/v1/c/:comunidadeId/logo': undefined,
  // D35: bloqueio individual
  'POST /api/v1/c/:comunidadeId/bloqueios': {
    recursoTipo: 'aviso',
    recursoId: '00000000-0000-4000-8000-000000000000',
  },
  'GET /api/v1/c/:comunidadeId/bloqueios': undefined,
  'DELETE /api/v1/c/:comunidadeId/bloqueios/:bloqueioId': undefined,
  // ADR 0007: código da comunidade, termo do administrador e pedidos de entrada
  'GET /api/v1/c/:comunidadeId/codigo': undefined,
  'POST /api/v1/c/:comunidadeId/codigo/trocar': undefined,
  'POST /api/v1/c/:comunidadeId/termo-do-admin': { aceite: true },
  'GET /api/v1/c/:comunidadeId/pedidos': undefined,
  'POST /api/v1/c/:comunidadeId/pedidos/:pedidoDeEntradaId/aceitar': undefined,
  'POST /api/v1/c/:comunidadeId/pedidos/:pedidoDeEntradaId/recusar': undefined,
}

interface Rota {
  metodo: string
  url: string
}

let b: BancoDeTeste
let app: ReturnType<typeof criarServidor>
let adminA: Pessoa
let adminB: Pessoa
let comA: string
let comB: string
const idsDeB: Record<string, string> = {}

beforeAll(async () => {
  b = await novoBanco()
  app = criarServidor(config, {
    api: b.api,
    auth: b.auth,
    correio: correioDesligado(),
    fatorDeLimitePorIp: 100,
  })
  await app.ready()
  comA = await criarComunidade(b, 'Comunidade A')
  comB = await criarComunidade(b, 'Comunidade B')
  adminA = await pessoaComSessao(b, app, config, 'Admin A')
  adminB = await pessoaComSessao(b, app, config, 'Admin B')
  await vincular(b, adminA.id, comA, 'admin')
  idsDeB['vinculoId'] = await vincular(b, adminB.id, comB, 'admin')
  const { rows } = await b.su.query<{ id: string }>(
    `insert into uj.convites (comunidade_id, papel, token_hmac, expira_em, criado_por)
     values ($1, 'membro', $2, now() + interval '7 days', $3) returning id`,
    [comB, hmacDeToken(gerarToken(), config.CONVITE_SEGREDO), adminB.id],
  )
  idsDeB['conviteId'] = rows[0]!.id
  // D85: B tem um interesse marcado; A não lê, não troca e não apaga.
  await b.su.query(
    `insert into uj.interesses (comunidade_id, vinculo_id, areas, observacao)
     values ($1, $2, '{musica_tocar}', 'Toco teclado')`,
    [comB, idsDeB['vinculoId']],
  )

  // Um exemplar de cada recurso de evento em B (inserido pelo dono do banco).
  const um = async (sql: string, params: unknown[]) =>
    (await b.dono.query<{ id: string }>(sql, params)).rows[0]!.id
  idsDeB['localId'] = await um(
    "insert into uj.locais (comunidade_id, nome, tipo) values ($1, 'Salão de B', 'interno') returning id",
    [comB],
  )
  idsDeB['modeloId'] = await um(
    "insert into uj.modelos (comunidade_id, nome, categoria, criado_por) values ($1, 'Modelo de B', 'Outra', $2) returning id",
    [comB, adminB.id],
  )
  const eventoId = await um(
    `insert into uj.eventos (comunidade_id, titulo, categoria, inicio, duracao_min, fuso, criado_por, status)
     values ($1, 'Evento de B', 'Outra', now(), 60, 'America/Sao_Paulo', $2, 'publicado') returning id`,
    [comB, adminB.id],
  )
  idsDeB['eventoId'] = eventoId
  // ADR 0010: B tem um ministério, com a admin de B como líder, e o evento é dele.
  idsDeB['ministerioId'] = await um(
    "insert into uj.ministerios (comunidade_id, nome, areas) values ($1, 'Música de B', '{musica_tocar}') returning id",
    [comB],
  )
  await um(
    "insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id, funcao) values ($1, $2, $3, 'lider') returning id",
    [comB, idsDeB['ministerioId'], idsDeB['vinculoId']],
  )
  await b.dono.query('update uj.eventos set ministerio_id = $2 where id = $1', [
    eventoId,
    idsDeB['ministerioId'],
  ])
  idsDeB['serieId'] = await um(
    `insert into uj.series (comunidade_id, regra, hora_local, fuso, duracao_min, inicio_em, titulo, categoria, criado_por)
     values ($1, '{"frequencia":"semanal","intervaloSemanas":1,"diasDaSemana":[6]}', '16:00', 'America/Sao_Paulo', 60, current_date, 'Série de B', 'Outra', $2) returning id`,
    [comB, adminB.id],
  )
  idsDeB['etapaId'] = await um(
    "insert into uj.etapas (comunidade_id, evento_id, ordem, titulo, duracao_min) values ($1, $2, 0, 'Louvor', 15) returning id",
    [comB, eventoId],
  )
  idsDeB['atribuicaoId'] = await um(
    'insert into uj.atribuicoes (comunidade_id, evento_id, vinculo_id) values ($1, $2, $3) returning id',
    [comB, eventoId, idsDeB['vinculoId']],
  )
  idsDeB['tarefaId'] = await um(
    "insert into uj.tarefas (comunidade_id, evento_id, titulo) values ($1, $2, 'Tarefa de B') returning id",
    [comB, eventoId],
  )
  idsDeB['materialId'] = await um(
    "insert into uj.materiais (comunidade_id, evento_id, nome) values ($1, $2, 'Material de B') returning id",
    [comB, eventoId],
  )
  idsDeB['itemId'] = await um(
    "insert into uj.checklist_itens (comunidade_id, evento_id, tipo, texto) values ($1, $2, 'preparacao', 'Item de B') returning id",
    [comB, eventoId],
  )
  idsDeB['notaId'] = await um(
    "insert into uj.notas_internas (comunidade_id, evento_id, texto, autor_conta_id) values ($1, $2, 'Nota de B', $3) returning id",
    [comB, eventoId, adminB.id],
  )
  idsDeB['substituicaoId'] = await um(
    'insert into uj.substituicoes (comunidade_id, atribuicao_id, pedida_por) values ($1, $2, $3) returning id',
    [comB, idsDeB['atribuicaoId'], idsDeB['vinculoId']],
  )
  idsDeB['data'] = '2026-12-05'
  idsDeB['inscricaoId'] = await um(
    "insert into uj.inscricoes (comunidade_id, evento_id, origem, nome, telefone, estado, consentimento_em) values ($1, $2, 'publica', 'Pessoa de B', '+5511900000000', 'confirmada', now()) returning id",
    [comB, eventoId],
  )
  idsDeB['presencaId'] = await um(
    "insert into uj.presencas (comunidade_id, evento_id, inscricao_id, origem, registrada_por, chave_idempotencia) values ($1, $2, $3, 'manual', $4, gen_random_uuid()) returning id",
    [comB, eventoId, idsDeB['inscricaoId'], idsDeB['vinculoId']],
  )
  // F15 e F16: um exemplar de cada recurso novo em B.
  idsDeB['pedidoId'] = await um(
    `insert into uj.pedidos_oracao (comunidade_id, autor_conta_id, texto_cifrado, visibilidade)
     values ($1, $2, decode('01' || repeat('ab', 40), 'hex'), 'comunidade') returning id`,
    [comB, adminB.id],
  )
  idsDeB['sugestaoId'] = await um(
    "insert into uj.sugestoes (comunidade_id, autor_conta_id, titulo, texto) values ($1, $2, 'Sugestão de B', 'Texto') returning id",
    [comB, adminB.id],
  )
  idsDeB['musicaId'] = await um(
    "insert into uj.musicas (comunidade_id, titulo, criado_por) values ($1, 'Música de B', $2) returning id",
    [comB, adminB.id],
  )
  // D76: a música de B tem um PDF (gravado pelo dono do banco, que não precisa do aceite).
  await b.dono.query(
    `insert into uj.musica_pdfs (comunidade_id, musica_id, nome, conteudo, tamanho, hash, direito_confirmado_em)
     values ($1, $2, 'pdf-de-b.pdf', $3::bytea, 9, sha256($3::bytea), now())`,
    [comB, idsDeB['musicaId'], Buffer.from('%PDF-1.4\n', 'latin1')],
  )
  idsDeB['musicoId'] = await um(
    "insert into uj.musicos (comunidade_id, nome, criado_por) values ($1, 'Músico de B', $2) returning id",
    [comB, adminB.id],
  )
  await um(
    'insert into uj.musica_musicos (comunidade_id, musica_id, musico_id) values ($1, $2, $3) returning id',
    [comB, idsDeB['musicaId'], idsDeB['musicoId']],
  )
  idsDeB['repertorioItemId'] = await um(
    `insert into uj.repertorio_itens (comunidade_id, evento_id, etapa_id, musica_id, ordem, tom_do_dia)
     values ($1, $2, $3, $4, 0, 'G') returning id`,
    [comB, eventoId, idsDeB['etapaId'], idsDeB['musicaId']],
  )
  idsDeB['palestranteId'] = await um(
    "insert into uj.palestrantes (comunidade_id, nome, criado_por) values ($1, 'Palestrante de B', $2) returning id",
    [comB, adminB.id],
  )
  idsDeB['dinamicaId'] = await um(
    "insert into uj.dinamicas (comunidade_id, titulo, criado_por) values ($1, 'Dinâmica de B', $2) returning id",
    [comB, adminB.id],
  )
  idsDeB['avisoId'] = await um(
    "insert into uj.avisos (comunidade_id, titulo, texto, estado, criado_por) values ($1, 'Aviso de B', 'Texto', 'publicado', $2) returning id",
    [comB, adminB.id],
  )
  idsDeB['exportacaoId'] = await um(
    `insert into uj.exportacoes (comunidade_id, dono_conta_id, tipo, com_contatos, token_hash, nome_arquivo, conteudo, linhas)
     values ($1, $2, 'membros', true, sha256(convert_to($3, 'UTF8')), 'membros.csv', 'Nome;E-mail', 0) returning id`,
    [comB, adminB.id, TOKEN_DE_B],
  )
  idsDeB['denunciaId'] = await um(
    `insert into uj.denuncias (comunidade_id, recurso_tipo, recurso_id, denunciante_conta_id, motivo)
     values ($1, 'aviso', $2, $3, 'spam') returning id`,
    [comB, idsDeB['avisoId'], adminB.id],
  )
  await b.dono.query(
    `insert into uj.preferencias_notificacao (comunidade_id, conta_id, tipo, ativo)
     values ($1, $2, 'avisos', true)`,
    [comB, adminB.id],
  )
  // D33: B tem logotipo e a admin de B tem foto (pela API, como o app faria).
  const logoB = await app.inject({
    method: 'PUT',
    url: `/api/v1/c/${comB}/logo`,
    headers: adminB.auth,
    payload: { imagem: emBase64(await imagem('png', 32, 32)) },
  })
  expect(logoB.statusCode).toBe(200)
  const fotoB = await app.inject({
    method: 'PUT',
    url: '/api/v1/eu/foto',
    headers: adminB.auth,
    payload: { imagem: emBase64(await imagem('jpeg', 32, 32)) },
  })
  expect(fotoB.statusCode).toBe(200)
  idsDeB['anexoId'] = await um(
    "insert into uj.anexos (comunidade_id, evento_id, titulo, url, criado_por) values ($1, $2, 'Link de B', 'https://exemplo.test/b', $3) returning id",
    [comB, eventoId, adminB.id],
  )
  // D35: a admin de B bloqueou uma pessoa de B.
  const pessoaDeB = await criarConta(b, 'Pessoa de B')
  idsDeB['vinculoDaPessoaDeB'] = await vincular(b, pessoaDeB, comB, 'membro')
  idsDeB['bloqueioId'] = await um(
    'insert into uj.bloqueios (comunidade_id, conta_id, bloqueada_conta_id) values ($1, $2, $3) returning id',
    [comB, adminB.id, pessoaDeB],
  )
  // ADR 0007: B tem código e um pedido de entrada pendente de alguém de fora.
  await b.su.query(
    `update uj.comunidades set modo_entrada = 'codigo_com_aprovacao',
            codigo_semente = decode(md5('b'), 'hex'), codigo_hmac = sha256('b'::bytea),
            codigo_gerado_em = now()
      where id = $1`,
    [comB],
  )
  // D123: B tem o QR da parede no ministério e um pedido de quem é de B.
  await b.dono.query(
    `insert into uj.qr_da_parede (ministerio_id, comunidade_id, codigo, criado_por)
     values ($1, $2, 'qrDeBqrDeBqrDeBqrDeB12', $3)`,
    [idsDeB['ministerioId'], comB, adminB.id],
  )
  const membroDeB = await criarConta(b, 'Membro de B que pediu')
  const vinculoDoMembroDeB = await vincular(b, membroDeB, comB, 'membro')
  idsDeB['pedidoDeMinisterioId'] = await um(
    `insert into uj.pedidos_de_ministerio (comunidade_id, ministerio_id, vinculo_id)
     values ($1, $2, $3) returning id`,
    [comB, idsDeB['ministerioId'], vinculoDoMembroDeB],
  )
  const deFora = await criarConta(b, 'Quem pede para entrar em B')
  idsDeB['pedidoDeEntradaId'] = await um(
    `insert into uj.pedidos_de_entrada (comunidade_id, conta_id, origem, mensagem,
                                        consentimento_versao, consentimento_forma)
     values ($1, $2, 'busca', 'Mensagem para B', 3, 'ios') returning id`,
    [comB, deFora],
  )
})

afterAll(async () => {
  await app.close()
  await b.encerrar()
})

function rotasDeComunidade(): Rota[] {
  return app.rotas().filter((r) => r.url.startsWith('/api/v1/c/:comunidadeId'))
}

function montar(url: string, comunidade: string, recursos: Record<string, string>): string {
  return url
    .replace(':comunidadeId', comunidade)
    .replace(/:(\w+)/g, (_, nome: string) => recursos[nome] ?? `faltou-${nome}`)
}

function pedir(r: Rota, comunidade: string, quem: Pessoa | null, corpo?: Record<string, unknown>) {
  const opcoes: InjectOptions = {
    method: r.metodo as 'GET',
    url: montar(r.url, comunidade, idsDeB),
  }
  if (quem) opcoes.headers = quem.auth
  const payload = corpo ?? CASOS[`${r.metodo} ${r.url}`]
  if (payload) opcoes.payload = payload
  return app.inject(opcoes)
}

/** Retrato de tudo que é de B: qualquer escrita indevida muda este retrato. */
async function estadoDeB() {
  const { rows } = await b.su.query(
    `select (select json_agg(row(papel, estado) order by id) from uj.vinculos where comunidade_id = $1) as v,
            (select json_agg(row(revogado_em) order by id) from uj.convites where comunidade_id = $1) as c,
            (select nome from uj.comunidades where id = $1) as nome,
            (select json_agg(row(nome, arquivado) order by id) from uj.locais where comunidade_id = $1) as l,
            (select count(*) from uj.modelos where comunidade_id = $1) as m,
            (select json_agg(row(titulo, status, versao, ministerio_id) order by id) from uj.eventos where comunidade_id = $1) as e,
            (select json_agg(row(nome, descricao, areas, arquivado_em, versao) order by id) from uj.ministerios where comunidade_id = $1) as mi,
            (select json_agg(row(ministerio_id, vinculo_id, funcao) order by id) from uj.ministerio_participantes where comunidade_id = $1) as mp,
            (select json_agg(row(titulo, ordem) order by id) from uj.etapas where comunidade_id = $1) as et,
            (select count(*) from uj.atribuicoes where comunidade_id = $1) as a,
            (select json_agg(row(titulo, concluida_em) order by id) from uj.tarefas where comunidade_id = $1) as t,
            (select json_agg(row(nome) order by id) from uj.materiais where comunidade_id = $1) as ma,
            (select json_agg(row(texto, marcado_em) order by id) from uj.checklist_itens where comunidade_id = $1) as ck,
            (select count(*) from uj.notas_internas where comunidade_id = $1) as n,
            (select count(*) from uj.anexos where comunidade_id = $1) as an,
            (select json_agg(row(titulo, fim_em, versao, estado) order by id) from uj.series where comunidade_id = $1) as s,
            (select json_agg(row(estado, assumida_por) order by id) from uj.substituicoes where comunidade_id = $1) as sb,
            (select json_agg(row(estado, vinculo_id) order by id) from uj.atribuicoes where comunidade_id = $1) as at,
            (select count(*) from uj.disponibilidades where comunidade_id = $1) as d,
            (select count(*) from uj.indisponibilidades_semanais where comunidade_id = $1) as ds,
            (select json_agg(row(areas, observacao, acompanhamento, acompanhado_por, fora_da_lista_em, avisos_por_area) order by id) from uj.interesses where comunidade_id = $1) as it,
            (select json_agg(row(estado) order by id) from uj.inscricoes where comunidade_id = $1) as i,
            (select count(*) from uj.presencas where comunidade_id = $1) as p,
            (select json_agg(row(texto_cifrado, visibilidade, respondido_em, versao) order by id) from uj.pedidos_oracao where comunidade_id = $1) as po,
            (select count(*) from uj.intercessoes where comunidade_id = $1) as io,
            (select json_agg(row(status, resposta, versao) order by id) from uj.sugestoes where comunidade_id = $1) as sg,
            (select json_agg(row(titulo, versao, links, link) order by id) from uj.musicas where comunidade_id = $1) as mu,
            (select json_agg(row(nome, versao) order by id) from uj.musicos where comunidade_id = $1) as mo,
            (select count(*) from uj.musica_musicos where comunidade_id = $1) as mm,
            (select json_agg(row(musica_id, nome, encode(hash, 'hex')) order by id) from uj.musica_pdfs where comunidade_id = $1) as pf,
            (select json_agg(row(musica_id, ordem, tom_do_dia, nota, versao) order by id) from uj.repertorio_itens where comunidade_id = $1) as rp,
            (select count(*) from uj.notificacoes where comunidade_id = $1) as nt,
            (select json_agg(row(nome, versao) order by id) from uj.palestrantes where comunidade_id = $1) as pa,
            (select json_agg(row(titulo, versao) order by id) from uj.dinamicas where comunidade_id = $1) as di,
            (select json_agg(row(titulo, estado, fixado, versao) order by id) from uj.avisos where comunidade_id = $1) as av,
            (select json_agg(row(downloads, baixada_em) order by id) from uj.exportacoes where comunidade_id = $1) as ex,
            (select json_agg(row(estado, conteudo_retirado) order by id) from uj.denuncias where comunidade_id = $1) as dn,
            (select json_agg(row(tipo, ativo) order by id) from uj.preferencias_notificacao where comunidade_id = $1) as pn,
            (select count(*) from uj.sync_operacoes where comunidade_id = $1) as so,
            (select count(*) from uj.andamento_comandos where comunidade_id = $1) as ac,
            (select encode(hash, 'hex') from uj.logos_comunidades where comunidade_id = $1) as lg,
            (select json_agg(row(conta_id, bloqueada_conta_id) order by id) from uj.bloqueios where comunidade_id = $1) as bl,
            (select json_agg(row(estado, mensagem, decidido_por) order by id) from uj.pedidos_de_entrada where comunidade_id = $1) as pe,
            (select json_agg(row(codigo, criado_em) order by ministerio_id) from uj.qr_da_parede where comunidade_id = $1) as qr,
            (select json_agg(row(ministerio_id, vinculo_id) order by id) from uj.pedidos_de_ministerio where comunidade_id = $1) as pm,
            (select row(encode(codigo_hmac, 'hex'), modo_entrada, encontravel, cidade, verificacao, estado, exclusao_agendada_para)::text from uj.comunidades where id = $1) as cod,
            (select count(*) from uj.exclusoes_de_comunidade where comunidade_id = $1) as ex2,
            (select count(*) from uj.consentimentos where comunidade_id = $1) as cs,
            (select json_agg(encode(f.hash, 'hex') order by f.conta_id) from uj.fotos_contas f
               join uj.vinculos v on v.conta_id = f.conta_id where v.comunidade_id = $1) as fo`,
    [comB],
  )
  return rows[0]
}

describe('isolamento entre comunidades', () => {
  it('inventário: toda rota de comunidade tem caso de isolamento', () => {
    const semCaso = rotasDeComunidade()
      .map((r) => `${r.metodo} ${r.url}`)
      .filter((chave) => !(chave in CASOS))
    expect(semCaso).toEqual([])
    expect(rotasDeComunidade().length).toBe(Object.keys(CASOS).length)
  })

  it('A não alcança nada de B pelo caminho, em nenhuma rota (404)', async () => {
    const antes = await estadoDeB()
    for (const r of rotasDeComunidade()) {
      const resposta = await pedir(r, comB, adminA)
      expect(resposta.statusCode, `${r.metodo} ${r.url}`).toBe(404)
    }
    expect(await estadoDeB()).toEqual(antes)
  })

  it('A não alcança recurso de B trocando só o id do recurso (404)', async () => {
    const antes = await estadoDeB()
    // `:data` (disponibilidade) não é id de recurso: fica fora deste ataque.
    const comRecurso = rotasDeComunidade().filter((r) => /:(?!comunidadeId|data\b)\w+/.test(r.url))
    expect(comRecurso.length).toBeGreaterThan(0)
    for (const r of comRecurso) {
      const resposta = await pedir(r, comA, adminA)
      expect(resposta.statusCode, `${r.metodo} ${r.url}`).toBe(404)
    }
    expect(await estadoDeB()).toEqual(antes)
  })

  it('ids inválidos ou inexistentes dão 404, sem erro interno', async () => {
    for (const id of ['nao-e-uuid', '00000000-0000-0000-0000-000000000000', "1' or '1'='1"]) {
      const r = await app.inject({
        method: 'GET',
        url: `/api/v1/c/${encodeURIComponent(id)}/membros`,
        headers: adminA.auth,
      })
      expect(r.statusCode).toBe(404)
    }
  })

  it('rotas de plataforma recusam quem não é o Criador (403)', async () => {
    const plataforma = app.rotas().filter((r) => r.url.startsWith('/api/v1/plataforma'))
    expect(plataforma.length).toBeGreaterThan(0)
    for (const r of plataforma) {
      const resposta = await pedir(r, comB, adminA, {})
      expect(resposta.statusCode, `${r.metodo} ${r.url}`).toBe(403)
    }
  })

  it('sem sessão, toda rota /api/v1 responde 401', async () => {
    for (const r of app.rotas().filter((x) => x.url.startsWith('/api/v1/'))) {
      const resposta = await pedir(r, comA, null)
      expect(resposta.statusCode, `${r.metodo} ${r.url}`).toBe(401)
    }
  })
})

describe('isolamento no corpo e nos filtros (F13, F14, F18)', () => {
  it('fila offline em A citando recursos de B: tudo rejeitado, B intacto', async () => {
    const antes = await estadoDeB()
    const vinculoA = (
      await b.su.query<{ id: string }>(
        'select id from uj.vinculos where conta_id = $1 and comunidade_id = $2',
        [adminA.id, comA],
      )
    ).rows[0]!.id
    const env = (n: number) => ({
      chave: `00000000-0000-7000-8000-00000000010${n}`,
      vinculoId: vinculoA,
      criadaEm: new Date().toISOString(),
    })
    const r = await app.inject({
      method: 'POST',
      url: `/api/v1/c/${comA}/sync/operacoes`,
      headers: adminA.auth,
      payload: {
        operacoes: [
          {
            ...env(1),
            tipo: 'tarefa.concluir',
            dados: { tarefaId: idsDeB['tarefaId'], concluida: true },
          },
          {
            ...env(2),
            tipo: 'checklist.marcar',
            dados: { itemId: idsDeB['itemId'], marcado: true },
          },
          {
            ...env(3),
            tipo: 'presenca.registrar',
            dados: { eventoId: idsDeB['eventoId'], inscricaoId: idsDeB['inscricaoId'] },
          },
          { ...env(4), tipo: 'inscricao.intencao', dados: { eventoId: idsDeB['eventoId'] } },
          {
            ...env(5),
            tipo: 'ao_vivo.proposta',
            dados: {
              eventoId: idsDeB['eventoId'],
              versaoBase: 0,
              comandos: [{ comando: 'iniciar', ocorridoEm: new Date().toISOString() }],
            },
          },
        ],
      },
    })
    expect(r.statusCode).toBe(200)
    const status = (r.json().resultados as { status: string }[]).map((x) => x.status)
    expect(status).toEqual(['rejeitada', 'rejeitada', 'rejeitada', 'rejeitada', 'rejeitada'])
    expect(await estadoDeB()).toEqual(antes)
  })

  it('presença em evento de B citando o vínculo de alguém de A: 404 na rota, recusada na fila e no banco', async () => {
    const vinculoA = (
      await b.su.query<{ id: string }>(
        'select id from uj.vinculos where conta_id = $1 and comunidade_id = $2',
        [adminA.id, comA],
      )
    ).rows[0]!.id
    const presencasDeA = async () =>
      (await b.su.query('select id from uj.presencas where vinculo_id = $1', [vinculoA])).rows
    // Quem age é a admin de B, no PRÓPRIO evento, citando a pessoa de A.
    const rota = await app.inject({
      method: 'POST',
      url: `/api/v1/c/${comB}/eventos/${idsDeB['eventoId']}/presencas`,
      headers: adminB.auth,
      payload: {
        chaveIdempotencia: '00000000-0000-4000-8000-0000000000a1',
        origem: 'manual',
        vinculoId: vinculoA,
      },
    })
    expect(rota.statusCode).toBe(404)
    const fila = await app.inject({
      method: 'POST',
      url: `/api/v1/c/${comB}/sync/operacoes`,
      headers: adminB.auth,
      payload: {
        operacoes: [
          {
            chave: '00000000-0000-7000-8000-0000000000a2',
            vinculoId: idsDeB['vinculoId'],
            criadaEm: new Date().toISOString(),
            tipo: 'presenca.registrar',
            dados: { eventoId: idsDeB['eventoId'], vinculoId: vinculoA },
          },
        ],
      },
    })
    expect(fila.statusCode).toBe(200)
    expect(fila.json().resultados[0].status).toBe('rejeitada')
    // O próprio banco recusa, mesmo vindo do dono (gatilho, não só a rota).
    await expect(
      b.dono.query(
        `insert into uj.presencas (comunidade_id, evento_id, vinculo_id, origem, registrada_por, chave_idempotencia)
         values ($1, $2, $3, 'manual', $4, gen_random_uuid())`,
        [comB, idsDeB['eventoId'], vinculoA, idsDeB['vinculoId']],
      ),
    ).rejects.toMatchObject({ code: '23503' })
    expect(await presencasDeA()).toEqual([])
    // E nada de B aparece no "exportar meus dados" da pessoa de A.
    const exportado = await app.inject({
      method: 'GET',
      url: '/api/v1/eu/exportar',
      headers: adminA.auth,
    })
    expect(exportado.json().presencas).toEqual([])
  })

  it('bloquear em A quem escreveu em B (aviso, pedido, sugestão ou vínculo de B): 404, nada gravado', async () => {
    const antes = await estadoDeB()
    const bloqueiosDeA = async () =>
      (await b.su.query('select 1 from uj.bloqueios where conta_id = $1', [adminA.id])).rows
    for (const corpo of [
      { recursoTipo: 'aviso', recursoId: idsDeB['avisoId'] },
      { recursoTipo: 'pedido_oracao', recursoId: idsDeB['pedidoId'] },
      { recursoTipo: 'sugestao', recursoId: idsDeB['sugestaoId'] },
      { vinculoId: idsDeB['vinculoId'] },
      { vinculoId: idsDeB['vinculoDaPessoaDeB'] },
    ]) {
      const r = await app.inject({
        method: 'POST',
        url: `/api/v1/c/${comA}/bloqueios`,
        headers: adminA.auth,
        payload: corpo,
      })
      expect(r.statusCode, JSON.stringify(corpo)).toBe(404)
    }
    expect(await bloqueiosDeA()).toEqual([])
    // A lista de A nunca traz o bloqueio feito em B.
    const lista = await app.inject({
      method: 'GET',
      url: `/api/v1/c/${comA}/bloqueios`,
      headers: adminA.auth,
    })
    expect(lista.json()).toEqual({ bloqueios: [] })
    expect(await estadoDeB()).toEqual(antes)
  })

  it('denunciar em A um aviso de B: 404, nada gravado', async () => {
    const antes = await estadoDeB()
    const r = await app.inject({
      method: 'POST',
      url: `/api/v1/c/${comA}/denuncias`,
      headers: adminA.auth,
      payload: { recursoTipo: 'aviso', recursoId: idsDeB['avisoId'], motivo: 'spam' },
    })
    expect(r.statusCode).toBe(404)
    expect(await estadoDeB()).toEqual(antes)
  })

  it('"minhas inscrições" em A nunca traz a inscrição da mesma pessoa em B', async () => {
    // Uma conta presente nas duas comunidades, inscrita num evento de B.
    const nasDuas = await pessoaComSessao(b, app, config, 'Pessoa Nas Duas')
    await vincular(b, nasDuas.id, comA, 'membro')
    const vinculoEmB = await vincular(b, nasDuas.id, comB, 'membro')
    const inscricaoEmB = (
      await b.dono.query<{ id: string }>(
        `insert into uj.inscricoes (comunidade_id, evento_id, origem, vinculo_id, nome, estado)
         values ($1, $2, 'membro', $3, 'Pessoa Nas Duas', 'confirmada') returning id`,
        [comB, idsDeB['eventoId'], vinculoEmB],
      )
    ).rows[0]!.id
    for (const periodo of ['proximas', 'todas']) {
      const r = await app.inject({
        method: 'GET',
        url: `/api/v1/c/${comA}/inscricoes/eu?periodo=${periodo}`,
        headers: nasDuas.auth,
      })
      expect(r.statusCode).toBe(200)
      expect(r.json()).toEqual({ inscricoes: [] })
    }
    // Em B, a mesma pessoa vê a sua (o evento de B começou agora e dura 60 min).
    const emB = await app.inject({
      method: 'GET',
      url: `/api/v1/c/${comB}/inscricoes/eu`,
      headers: nasDuas.auth,
    })
    expect(emB.json().inscricoes.map((i: { inscricaoId: string }) => i.inscricaoId)).toEqual([
      inscricaoEmB,
    ])
    // E a admin de A, que não está em B, recebe 404 em B, como em toda rota.
    const deFora = await app.inject({
      method: 'GET',
      url: `/api/v1/c/${comB}/inscricoes/eu`,
      headers: adminA.auth,
    })
    expect(deFora.statusCode).toBe(404)
  })

  it('ministério de B no corpo e no filtro em A (ADR 0010): 404 ou nada, B intacto', async () => {
    const antes = await estadoDeB()
    const comoA = (method: 'GET' | 'POST' | 'PATCH', url: string, payload?: object) =>
      app.inject({ method, url, headers: adminA.auth, ...(payload ? { payload } : {}) })
    // Encontro novo de A marcado com o ministério de B.
    const criar = await comoA('POST', `/api/v1/c/${comA}/eventos`, {
      titulo: 'Invasão',
      categoria: 'Outra',
      inicio: '2026-12-01T10:00:00-03:00',
      duracaoMin: 30,
      ministerioId: idsDeB['ministerioId'],
    })
    expect(criar.statusCode).toBe(404)
    const lote = await comoA('POST', `/api/v1/c/${comA}/eventos/em-lote`, {
      categoria: 'Outra',
      ministerioId: idsDeB['ministerioId'],
      dias: [{ data: '2026-12-01', hora: '10:00' }],
    })
    expect(lote.statusCode).toBe(404)
    // Um encontro de A, trocado para o ministério de B.
    const evA = await comoA('POST', `/api/v1/c/${comA}/eventos`, {
      titulo: 'Encontro de A',
      categoria: 'Outra',
      inicio: '2026-12-02T10:00:00-03:00',
      duracaoMin: 30,
    })
    expect(evA.statusCode).toBe(200)
    const trocar = await comoA('PATCH', `/api/v1/c/${comA}/eventos/${evA.json().id}`, {
      versao: evA.json().versao,
      ministerioId: idsDeB['ministerioId'],
    })
    expect(trocar.statusCode).toBe(404)
    // A Agenda de A filtrada pelo ministério de B: 404, como um id trocado no caminho (D91).
    const agenda = await comoA(
      'GET',
      `/api/v1/c/${comA}/eventos?ministerio=${idsDeB['ministerioId']}`,
    )
    expect(agenda.statusCode).toBe(404)
    // Ministério de A com a pessoa de B no corpo.
    const minA = await comoA('POST', `/api/v1/c/${comA}/ministerios`, { nome: 'Música de A' })
    expect(minA.statusCode).toBe(200)
    const trazer = await comoA('POST', `/api/v1/c/${comA}/ministerios/${minA.json().id}/membros`, {
      vinculoId: idsDeB['vinculoDaPessoaDeB'],
    })
    expect(trazer.statusCode).toBe(404)
    // Aviso de A para o ministério de B (D134): criar ou trocar dá 404.
    const avisoNovo = await comoA('POST', `/api/v1/c/${comA}/avisos`, {
      titulo: 'Invasão',
      texto: 'Para a Música de B.',
      ministerioId: idsDeB['ministerioId'],
    })
    expect(avisoNovo.statusCode).toBe(404)
    const avisoA = await comoA('POST', `/api/v1/c/${comA}/avisos`, {
      titulo: 'Aviso de A',
      texto: 'Para todos de A.',
    })
    expect(avisoA.statusCode).toBe(200)
    const trocarAviso = await comoA('PATCH', `/api/v1/c/${comA}/avisos/${avisoA.json().id}`, {
      versao: avisoA.json().versao,
      ministerioId: idsDeB['ministerioId'],
    })
    expect(trocarAviso.statusCode).toBe(404)
    // E o banco recusa mesmo vindo do dono: participante de outra comunidade, encontro com
    // ministério de outra comunidade.
    const vinculoA = (
      await b.su.query<{ id: string }>(
        'select id from uj.vinculos where conta_id = $1 and comunidade_id = $2',
        [adminA.id, comA],
      )
    ).rows[0]!.id
    await expect(
      b.dono.query(
        `insert into uj.ministerio_participantes (comunidade_id, ministerio_id, vinculo_id)
         values ($1, $2, $3)`,
        [comA, idsDeB['ministerioId'], vinculoA],
      ),
    ).rejects.toMatchObject({ code: '23503' })
    await expect(
      b.dono.query('update uj.eventos set ministerio_id = $2 where id = $1', [
        evA.json().id,
        idsDeB['ministerioId'],
      ]),
    ).rejects.toMatchObject({ code: '23503' })
    await expect(
      b.dono.query('update uj.avisos set ministerio_id = $2 where id = $1', [
        avisoA.json().id,
        idsDeB['ministerioId'],
      ]),
    ).rejects.toMatchObject({ code: '23503' })
    expect(await estadoDeB()).toEqual(antes)
  })

  it('o log de mudanças de A nunca traz registro de B', async () => {
    const r = await app.inject({
      method: 'GET',
      url: `/api/v1/c/${comA}/sync/mudancas?limite=1000`,
      headers: adminA.auth,
    })
    expect(r.statusCode).toBe(200)
    const ids = new Set((r.json().mudancas as { id: string }[]).map((m) => m.id))
    for (const id of Object.values(idsDeB)) expect(ids.has(id)).toBe(false)
    expect(ids.has(comB)).toBe(false)
  })
})
