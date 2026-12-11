import { NIVEL, NOME_DO_PAPEL, type Papel } from './papeis.ts'

/**
 * Matriz papel × recurso × ação. É a ÚNICA fonte da verdade de permissão na
 * aplicação: a API consulta `permite`, a interface usa o mesmo resultado só
 * para esconder controles, e `docs/matriz-permissoes.md` é gerado daqui
 * (`npm run gerar:matriz`; o teste reprova se o documento divergir).
 *
 * O banco (RLS) é uma segunda camada independente: mesmo que a API erre, a
 * política da tabela segura a leitura e a escrita fora da comunidade.
 *
 * Negar por padrão: recurso ou ação que não estão aqui não são permitidos.
 */

export type Designacao = 'equipe_oracao'

export type Exigencia =
  /** Qualquer registro da comunidade, a partir deste papel. */
  | { tipo: 'papel'; minimo: Papel }
  /** Só registros da própria pessoa (autora, inscrita, escalada, responsável). */
  | { tipo: 'proprio'; minimo: Papel }
  /** Quem tem a designação, independentemente do papel. */
  | { tipo: 'designacao'; designacao: Designacao }
  /** Ação de plataforma: só o proprietário, com 2FA recente. */
  | { tipo: 'proprietario' }
  /**
   * Ação de plataforma que não destrói nada (ADR 0007): só o proprietário,
   * sem pedir o código do autenticador. Auditada.
   */
  | { tipo: 'criador' }
  /**
   * ADR 0010: quem lidera o ministério do registro (o encontro e o que é dele, a pessoa que
   * marcou uma área ligada ao ministério, o próprio ministério). Vale só com vínculo ativo e
   * só quando o alvo diz de qual ministério é: encontro "Geral" (sem ministério) não conta.
   */
  | { tipo: 'lider_do_ministerio' }

const papel = (minimo: Papel): Exigencia => ({ tipo: 'papel', minimo })
const proprio = (minimo: Papel = 'membro'): Exigencia => ({ tipo: 'proprio', minimo })
const proprietario: Exigencia = { tipo: 'proprietario' }
const criador: Exigencia = { tipo: 'criador' }
const lider: Exigencia = { tipo: 'lider_do_ministerio' }

export const MATRIZ = {
  plataforma: {
    // ADR 0007 (revisa D12 e D31): criar comunidade não pede o código do autenticador.
    criar_comunidade: [criador],
    suspender_comunidade: [proprietario],
    arquivar_comunidade: [proprietario],
    excluir_comunidade: [proprietario],
    nomear_admin: [proprietario],
    intervir_em_vinculo: [proprietario],
    transferir_propriedade: [proprietario],
    ler_auditoria_da_plataforma: [proprietario],
    // Painel de saúde: só números agregados, sem conteúdo nem pessoa.
    ler_saude_da_plataforma: [proprietario],
    // ADR 0007: lista de comunidades, verificar e desverificar, denúncias de
    // comunidade. Não destroem nada e ficam na auditoria.
    ler_comunidades: [criador],
    verificar_comunidade: [criador],
    ler_denuncias_de_comunidade: [criador],
    resolver_denuncia_de_comunidade: [criador],
    // ADR 0011 (protótipo de cobrança): ver a situação de cada igreja, marcar isenta ou piloto,
    // trocar plano e ciclo e, só com o gateway simulado fora da produção, simular o pagamento.
    // Não destroem nada e ficam na auditoria.
    ler_assinaturas: [criador],
    alterar_assinatura: [criador],
    simular_pagamento: [criador],
    // ADR 0013: a fila de pedidos de acesso das igrejas (site e app). Decidir inclui atender,
    // que cria a comunidade com o convite de administrador para quem pediu.
    ler_pedidos_de_acesso: [criador],
    decidir_pedido_de_acesso: [criador],
  },
  comunidade: {
    ler: [papel('membro')],
    configurar: [papel('admin')],
    // Enviar ou remover o logotipo (D33). Ver o logotipo é `ler`.
    trocar_logo: [papel('admin')],
    // Código de entrada da comunidade (ADR 0007): ver, com QR e link, e trocar.
    ver_codigo: [papel('admin')],
    trocar_codigo: [papel('admin')],
    // Aceite do termo do administrador (TC-16) por quem foi promovido depois
    // da criação, ou a cada versão nova do termo.
    aceitar_termo_do_admin: [papel('admin')],
    // Excluir a PRÓPRIA comunidade (D77, ADR 0009): só a administração, com 30 dias de
    // carência. Não é `plataforma.excluir_comunidade` (essa é do Criador, com 2FA).
    excluir: [papel('admin')],
    desfazer_exclusao: [papel('admin')],
  },
  pedido_entrada: {
    // Pedidos de quem quer entrar (código com aprovação ou busca).
    ler: [papel('organizador')],
    decidir: [papel('organizador')],
  },
  vinculo: {
    listar: [papel('membro')],
    ver_contato: [papel('organizador')],
    alterar_papel: [papel('admin')],
    desativar: [papel('admin')],
    remover: [papel('admin')],
    designar_equipe_oracao: [papel('admin')],
    sair: [proprio('membro')],
  },
  convite: {
    listar: [papel('admin')],
    criar: [papel('admin')],
    revogar: [papel('admin')],
  },
  evento: {
    ler: [papel('membro')],
    // ADR 0010: o líder do ministério cria, edita, publica, cancela e exclui os encontros do
    // ministério dele (criar já marcado com ele). Encontro Geral segue só da organização.
    criar: [papel('organizador'), lider],
    editar: [papel('organizador'), lider],
    publicar: [papel('organizador'), lider],
    cancelar_ou_adiar: [papel('organizador'), lider],
    excluir: [papel('organizador'), lider],
    // Limpar de uma vez os próximos encontros (D77): apagar sem avisar ou cancelar e
    // avisar. É a soma de `excluir` e `cancelar_ou_adiar`, as duas já do organizador.
    limpar_proximos: [papel('organizador')],
    // Pacote para uso sem internet (F13): o mesmo que a pessoa já lê, com validade.
    ler_pacote_offline: [papel('membro')],
  },
  modelo: {
    // D89: o líder usa os modelos da comunidade para montar o encontro do ministério dele (só lê;
    // criar e apagar modelo continua da organização). O modelo não tem ministério: aqui `lider`
    // quer dizer "lidera ALGUM ministério". `permite` sem ministério no alvo não o deixa passar;
    // a API usa `exigirEmAlgumMinisterio`, e a RLS de 0037 confere o mesmo.
    ler: [papel('organizador'), lider],
    gerenciar: [papel('organizador')],
  },
  etapa: {
    ler: [papel('membro')],
    // O roteiro e o repertório do encontro (ADR 0010: também o líder do ministério do encontro).
    gerenciar: [papel('organizador'), lider],
  },
  escala: {
    ler: [papel('membro')],
    // Convocar e tirar da escala, lembrar quem não respondeu e avisar a banda.
    atribuir: [papel('organizador'), lider],
    confirmar: [proprio('membro')],
    pedir_substituicao: [proprio('membro')],
    assumir_substituicao: [papel('membro')],
  },
  disponibilidade: {
    ler: [papel('organizador'), proprio('membro')],
    informar: [proprio('membro')],
  },
  // "Tenho interesse" (D85): a pessoa marca as áreas em que quer servir; a liderança vê todas.
  interesse: {
    // ADR 0010: o líder vê quem marcou uma área ligada a um ministério que ele lidera.
    ler: [papel('organizador'), proprio('membro'), lider],
    informar: [proprio('membro')],
    // D86: "Vou falar com a pessoa", "Já conversamos" e "Limpar a lista" (sem apagar o que ela marcou).
    acompanhar_pessoas: [papel('organizador'), lider],
  },
  // ADR 0010: os ministérios da comunidade. Todos veem; a organização monta e nomeia líderes; o
  // líder acrescenta e tira membros do próprio ministério. Ninguém se torna líder sozinho.
  ministerio: {
    ler: [papel('membro')],
    gerenciar: [papel('organizador')],
    nomear_lider: [papel('organizador')],
    gerenciar_membros: [papel('organizador'), lider],
    // D97: link de convite do ministério (WhatsApp). A organização convida para qualquer
    // ministério ativo; o líder, só para o dele. Prometer a LIDERANÇA no link é `nomear_lider`.
    // Quem ainda não é da comunidade só entra direto se quem convidou é admin; senão, vira
    // pedido de entrada (ADR 0004, seção de 30/11/2026).
    convidar: [papel('organizador'), lider],
    // Sair do ministério por conta própria (inclusive o líder): ninguém precisa pedir a outra
    // pessoa para deixar de participar.
    sair: [proprio('membro')],
  },
  // Tarefas, materiais, checklist, notas internas e anexos são do encontro: o líder do
  // ministério do encontro cuida deles como a organização (ADR 0010).
  tarefa: {
    ler: [papel('membro')],
    gerenciar: [papel('organizador'), lider],
    concluir: [papel('organizador'), proprio('membro'), lider],
  },
  material: {
    ler: [papel('membro')],
    gerenciar: [papel('organizador'), lider],
  },
  checklist: {
    ler: [papel('membro')],
    gerenciar: [papel('organizador'), lider],
    marcar: [papel('organizador'), proprio('membro'), lider],
  },
  nota_interna: {
    ler: [papel('organizador'), lider],
    gerenciar: [papel('organizador'), lider],
  },
  anexo: {
    ler: [papel('membro')],
    gerenciar: [papel('organizador'), lider],
  },
  inscricao: {
    // O líder configura a inscrição do encontro do ministério dele (`evento.editar`) e por isso
    // também vê a lista e faz o check-in dele; cancelar a inscrição de outra pessoa e o resto
    // continuam da organização.
    ler_lista: [papel('organizador'), lider],
    inscrever_se: [proprio('membro')],
    // As próprias inscrições na comunidade (evento, estado e código de entrada).
    ler_proprias: [proprio('membro')],
    cancelar: [papel('organizador'), proprio('membro')],
    gerenciar: [papel('organizador')],
  },
  presenca: {
    ler: [papel('organizador'), lider],
    registrar: [papel('organizador'), lider],
  },
  ao_vivo: {
    acompanhar: [papel('membro')],
    // Conduzir o andamento é parte do encontro (ADR 0010: também o líder do ministério dele).
    conduzir: [papel('organizador'), lider],
  },
  sugestao: {
    criar: [papel('membro')],
    ler: [papel('organizador'), proprio('membro')],
    moderar: [papel('organizador')],
  },
  pedido_oracao: {
    // Leitura depende da visibilidade do pedido: ver `podeVerPedidoDeOracao`.
    criar: [papel('membro')],
    editar: [proprio('membro')],
    excluir: [proprio('membro')],
    mudar_visibilidade: [proprio('membro')],
    marcar_respondido: [proprio('membro')],
    // "Estou orando": qualquer vínculo, mas só em pedido que a pessoa já vê.
    orar: [papel('membro')],
  },
  conteudo: {
    ler: [papel('membro')],
    // Quem lidera algum ministério cadastra música nova na biblioteca da comunidade (para montar o
    // repertório do encontro dele); editar e apagar as que existem continua da organização. A
    // música não tem ministério: aqui `lider` quer dizer "lidera ALGUM ministério". `permite` sem
    // ministério no alvo não o deixa passar; a API usa `exigirEmAlgumMinisterio`, e a RLS de 0037
    // confere o mesmo. O PDF da música que o líder cadastrou segue a mesma porta (0038).
    cadastrar: [papel('organizador'), lider],
    gerenciar: [papel('organizador')],
  },
  aviso: {
    ler: [papel('membro')],
    publicar: [papel('organizador')],
  },
  relatorio: {
    ler: [papel('organizador')],
  },
  // D94: os aniversários (só dia e mês) de quem escolheu mostrar, para a comunidade lembrar.
  aniversario: {
    ver: [papel('membro')],
  },
  // D94: presença por pessoa nos últimos encontros e quem sumiu. A organização vê todos; o líder,
  // quem está num ministério que ele lidera (só os encontros desse ministério); a pessoa, a sua.
  frequencia: {
    ver: [papel('organizador'), proprio('membro'), lider],
  },
  // D94: o resumo do mês para a comissão da igreja (só números, sem nomes).
  resumo: {
    ver: [papel('organizador')],
  },
  // ADR 0011: só a administração fica sabendo que a assinatura precisa de atenção (sem preço,
  // plano nem link no app: regra das lojas). Quem cuida do pagamento recebe o e-mail.
  assinatura: {
    ver: [papel('admin')],
  },
  exportacao: {
    sem_contatos: [papel('organizador')],
    com_contatos: [papel('admin')],
    // Só a própria exportação (dona), dentro da validade; a com contatos, só admin.
    baixar: [proprio('organizador')],
  },
  auditoria: {
    ler: [papel('admin')],
  },
  denuncia: {
    // Só conteúdo que a pessoa vê (o banco confere); quem denunciou não aparece na fila.
    criar: [papel('membro')],
    ler: [papel('admin')],
    resolver: [papel('admin')],
  },
  bloqueio: {
    // Bloquear quem escreveu algo que a pessoa vê (Apple 1.2, D35): só esconde o
    // conteúdo dessa pessoa para quem bloqueou. Ninguém vê os bloqueios de outra
    // pessoa, nem administradores; quem foi bloqueado não fica sabendo.
    criar: [papel('membro')],
    ler_proprios: [proprio('membro')],
    desfazer: [proprio('membro')],
  },
  notificacao: {
    // Preferências e lista das PRÓPRIAS notificações nesta comunidade.
    configurar_proprias: [papel('membro')],
  },
  sincronizacao: {
    // O log já vem filtrado pelo que a pessoa pode ver; cada operação revalida a própria regra.
    ler_mudancas: [papel('membro')],
    enviar_operacoes: [papel('membro')],
  },
} as const satisfies Record<string, Record<string, readonly Exigencia[]>>

export type Recurso = keyof typeof MATRIZ
export type Acao<R extends Recurso> = keyof (typeof MATRIZ)[R] & string

export interface Ator {
  /** Papel do vínculo ATIVO na comunidade do contexto; null sem vínculo. */
  papel: Papel | null
  designacoes: readonly Designacao[]
  /** Proprietário da plataforma, com 2FA recente já conferido pela API. */
  proprietarioComDoisFatores: boolean
  /**
   * Proprietário da plataforma, mesmo sem o 2FA recente (conferido no banco
   * pela API). Sem o campo, vale `proprietarioComDoisFatores`.
   */
  criador?: boolean
  /**
   * ADR 0010: ids dos ministérios ATIVOS que a pessoa lidera nesta comunidade (lidos do banco
   * pela API). Sem o campo, nenhum.
   */
  ministeriosQueLidera?: readonly string[]
}

export interface Alvo {
  /** O registro pertence à própria pessoa (autora, inscrita, escalada, responsável). */
  proprio: boolean
  /**
   * ADR 0010: o ministério do registro (o do encontro ou o próprio ministério). `null` é o
   * encontro Geral. Sem o campo, a liderança não conta.
   */
  ministerioId?: string | null
  /** Vários ministérios possíveis (quem quer ajudar em áreas de mais de um): basta liderar um. */
  ministerioIds?: readonly string[]
}

function atende(exigencia: Exigencia, ator: Ator, alvo: Alvo | undefined): boolean {
  switch (exigencia.tipo) {
    case 'proprietario':
      return ator.proprietarioComDoisFatores
    case 'criador':
      return ator.criador === true || ator.proprietarioComDoisFatores
    case 'designacao':
      return ator.papel !== null && ator.designacoes.includes(exigencia.designacao)
    case 'papel':
      return ator.papel !== null && NIVEL[ator.papel] >= NIVEL[exigencia.minimo]
    case 'proprio':
      return (
        ator.papel !== null &&
        NIVEL[ator.papel] >= NIVEL[exigencia.minimo] &&
        alvo?.proprio === true
      )
    case 'lider_do_ministerio': {
      const meus = ator.ministeriosQueLidera ?? []
      if (ator.papel === null || meus.length === 0 || !alvo) return false
      const doAlvo = [
        ...(alvo.ministerioId ? [alvo.ministerioId] : []),
        ...(alvo.ministerioIds ?? []),
      ]
      return doAlvo.some((m) => meus.includes(m))
    }
  }
}

export function permite<R extends Recurso>(
  ator: Ator,
  recurso: R,
  acao: Acao<R>,
  alvo?: Alvo,
): boolean {
  const exigencias = (MATRIZ[recurso] as Record<string, readonly Exigencia[] | undefined>)[acao]
  if (!exigencias) return false
  return exigencias.some((e) => atende(e, ator, alvo))
}

/**
 * A pessoa pode fazer a ação em ALGUM registro? Para a API recusar cedo (403) quem não tem como,
 * antes de procurar o registro, e para o app decidir se mostra o botão (ex.: "Novo encontro" para
 * quem lidera um ministério). Quem lidera algum ministério passa aqui nas ações de líder; a
 * conferência com o ministério do registro vem depois, com `permite`.
 */
export function permiteEmAlgumMinisterio<R extends Recurso>(
  ator: Ator,
  recurso: R,
  acao: Acao<R>,
  alvo?: Alvo,
): boolean {
  if (permite(ator, recurso, acao, alvo)) return true
  const exigencias = (MATRIZ[recurso] as Record<string, readonly Exigencia[] | undefined>)[acao]
  if (!exigencias?.some((e) => e.tipo === 'lider_do_ministerio')) return false
  return ator.papel !== null && (ator.ministeriosQueLidera?.length ?? 0) > 0
}

// ------------------------------------------------------------ pedidos de oração

export const VISIBILIDADES_DE_ORACAO = ['somente_eu', 'equipe_oracao', 'comunidade'] as const
export type VisibilidadeDeOracao = (typeof VISIBILIDADES_DE_ORACAO)[number]

/**
 * O que se publica no mural de oração (D121): o pedido ou o agradecimento. As mesmas garantias
 * valem para os dois (cifra, quem vê, anonimato, denúncia); só o agradecimento não tem resposta.
 */
export const TIPOS_DE_ORACAO = ['pedido', 'agradecimento'] as const
export type TipoDeOracao = (typeof TIPOS_DE_ORACAO)[number]

/** Todo pedido começa no público mais restrito. */
export const VISIBILIDADE_PADRAO_DE_ORACAO: VisibilidadeDeOracao = 'somente_eu'

export const QUEM_VE_O_PEDIDO: Readonly<Record<VisibilidadeDeOracao, string>> = {
  somente_eu: 'Só você.',
  equipe_oracao:
    'Você e as pessoas designadas para a equipe de oração desta comunidade. Administradores não veem, a menos que estejam na equipe.',
  comunidade: 'Você e todos os membros ativos desta comunidade.',
}

/**
 * Quem lê um pedido. Ser admin ou proprietário da plataforma NÃO dá acesso:
 * a regra só olha autoria, designação e vínculo ativo.
 */
export function podeVerPedidoDeOracao(
  pedido: { autorContaId: string; visibilidade: VisibilidadeDeOracao },
  ator: { contaId: string; papel: Papel | null; designacoes: readonly Designacao[] },
): boolean {
  if (ator.contaId === pedido.autorContaId) return true
  if (ator.papel === null) return false
  switch (pedido.visibilidade) {
    case 'somente_eu':
      return false
    case 'equipe_oracao':
      return ator.designacoes.includes('equipe_oracao')
    case 'comunidade':
      return true
  }
}

// ------------------------------------------------------------ documento gerado

function descrever(e: Exigencia): string {
  switch (e.tipo) {
    case 'proprietario':
      return 'Criador (2FA)'
    case 'criador':
      return 'Criador (sem 2FA)'
    case 'designacao':
      return 'equipe de oração'
    case 'papel':
      return `${NOME_DO_PAPEL[e.minimo]} ou acima`
    case 'proprio':
      return `${NOME_DO_PAPEL[e.minimo]} ou acima, só o próprio`
    case 'lider_do_ministerio':
      return 'líder do ministério do registro'
  }
}

export function gerarMatrizMarkdown(): string {
  const linhas = [
    '# Matriz de permissões',
    '',
    '> Gerado de `packages/dominio/src/permissoes.ts` por `npm run gerar:matriz`. Não edite à mão:',
    '> o teste `matriz-documento` reprova quando este arquivo diverge do código.',
    '',
    'Hierarquia: Administrador (30) > Organizador (20) > Membro (10). "Criador" é o proprietário',
    'da plataforma, um atributo global e não um papel de comunidade. Tudo que não está listado é negado.',
    '',
    '"Líder do ministério do registro" (ADR 0010) não é papel: é quem lidera o ministério ativo do',
    'encontro (ou o próprio ministério, ou o ligado às áreas da pessoa). Encontro sem ministério',
    '("Geral") não tem líder.',
    '',
    '| Recurso | Ação | Quem pode |',
    '| --- | --- | --- |',
  ]
  for (const [recurso, acoes] of Object.entries(MATRIZ)) {
    for (const [acao, exigencias] of Object.entries(
      acoes as Record<string, readonly Exigencia[]>,
    )) {
      linhas.push(`| ${recurso} | ${acao} | ${exigencias.map(descrever).join('; ')} |`)
    }
  }
  linhas.push(
    '',
    '## Pedidos de oração',
    '',
    '| Visibilidade | Quem lê |',
    '| --- | --- |',
    ...VISIBILIDADES_DE_ORACAO.map((v) => `| ${v} | ${QUEM_VE_O_PEDIDO[v]} |`),
    '',
    'Administradores e o Criador não recebem acesso automático a pedidos de outras pessoas.',
    '',
  )
  return linhas.join('\n')
}
