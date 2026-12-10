import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  gerarMatrizMarkdown,
  MATRIZ,
  permite,
  permiteEmAlgumMinisterio,
  podeVerPedidoDeOracao,
  VISIBILIDADE_PADRAO_DE_ORACAO,
  type Acao,
  type Ator,
  type Papel,
  type Recurso,
} from '../src/index.ts'

/**
 * Especificação escrita À PARTE da implementação, célula a célula.
 * Notação: A = Administrador ou acima, O = Organizador ou acima, M = Membro ou
 * acima, "X:p" = só o próprio registro, "|" = qualquer uma, C = Criador com 2FA,
 * K = Criador com ou sem 2FA (ADR 0007: ações que não destroem nada), L = líder do ministério
 * do registro (ADR 0010: só com vínculo ativo e só quando o registro é do ministério que a
 * pessoa lidera; encontro Geral, sem ministério, nunca).
 * Se alguém acrescentar ação na matriz sem acrescentar aqui, o teste reprova.
 */
const ESPERADO: Record<string, string> = {
  'plataforma.criar_comunidade': 'K',
  'plataforma.suspender_comunidade': 'C',
  'plataforma.arquivar_comunidade': 'C',
  'plataforma.excluir_comunidade': 'C',
  'plataforma.nomear_admin': 'C',
  'plataforma.intervir_em_vinculo': 'C',
  'plataforma.transferir_propriedade': 'C',
  'plataforma.ler_auditoria_da_plataforma': 'C',
  'plataforma.ler_saude_da_plataforma': 'C',
  'plataforma.ler_comunidades': 'K',
  'plataforma.verificar_comunidade': 'K',
  'plataforma.ler_denuncias_de_comunidade': 'K',
  'plataforma.resolver_denuncia_de_comunidade': 'K',
  'plataforma.ler_assinaturas': 'K',
  'plataforma.alterar_assinatura': 'K',
  'plataforma.simular_pagamento': 'K',
  'plataforma.ler_pedidos_de_acesso': 'K',
  'plataforma.decidir_pedido_de_acesso': 'K',
  'comunidade.ler': 'M',
  'comunidade.configurar': 'A',
  'comunidade.trocar_logo': 'A',
  'comunidade.ver_codigo': 'A',
  'comunidade.trocar_codigo': 'A',
  'comunidade.aceitar_termo_do_admin': 'A',
  // D77: excluir a própria comunidade (30 dias de carência) e desfazer dentro da carência.
  'comunidade.excluir': 'A',
  'comunidade.desfazer_exclusao': 'A',
  'pedido_entrada.ler': 'O',
  'pedido_entrada.decidir': 'O',
  'vinculo.listar': 'M',
  'vinculo.ver_contato': 'O',
  'vinculo.alterar_papel': 'A',
  'vinculo.desativar': 'A',
  'vinculo.remover': 'A',
  'vinculo.designar_equipe_oracao': 'A',
  'vinculo.sair': 'M:p',
  'convite.listar': 'A',
  'convite.criar': 'A',
  'convite.revogar': 'A',
  'evento.ler': 'M',
  'evento.criar': 'O|L',
  'evento.editar': 'O|L',
  'evento.publicar': 'O|L',
  'evento.cancelar_ou_adiar': 'O|L',
  'evento.excluir': 'O|L',
  // D77: limpar de uma vez os próximos encontros (soma de excluir e cancelar_ou_adiar).
  'evento.limpar_proximos': 'O',
  'evento.ler_pacote_offline': 'M',
  'modelo.ler': 'O|L',
  'modelo.gerenciar': 'O',
  'etapa.ler': 'M',
  'etapa.gerenciar': 'O|L',
  'escala.ler': 'M',
  'escala.atribuir': 'O|L',
  'escala.confirmar': 'M:p',
  'escala.pedir_substituicao': 'M:p',
  'escala.assumir_substituicao': 'M',
  'disponibilidade.ler': 'O|M:p',
  'disponibilidade.informar': 'M:p',
  'interesse.ler': 'O|M:p|L',
  'interesse.informar': 'M:p',
  'interesse.acompanhar_pessoas': 'O|L',
  // ADR 0010: ministérios.
  'ministerio.ler': 'M',
  'ministerio.gerenciar': 'O',
  'ministerio.nomear_lider': 'O',
  'ministerio.gerenciar_membros': 'O|L',
  'ministerio.convidar': 'O|L',
  'ministerio.sair': 'M:p',
  'tarefa.ler': 'M',
  'tarefa.gerenciar': 'O|L',
  'tarefa.concluir': 'O|M:p|L',
  'material.ler': 'M',
  'material.gerenciar': 'O|L',
  'checklist.ler': 'M',
  'checklist.gerenciar': 'O|L',
  'checklist.marcar': 'O|M:p|L',
  'nota_interna.ler': 'O|L',
  'nota_interna.gerenciar': 'O|L',
  'anexo.ler': 'M',
  'anexo.gerenciar': 'O|L',
  'inscricao.ler_lista': 'O|L',
  'inscricao.inscrever_se': 'M:p',
  'inscricao.ler_proprias': 'M:p',
  'inscricao.cancelar': 'O|M:p',
  'inscricao.gerenciar': 'O',
  'presenca.ler': 'O|L',
  'presenca.registrar': 'O|L',
  'ao_vivo.acompanhar': 'M',
  'ao_vivo.conduzir': 'O|L',
  'sugestao.criar': 'M',
  'sugestao.ler': 'O|M:p',
  'sugestao.moderar': 'O',
  'pedido_oracao.criar': 'M',
  'pedido_oracao.editar': 'M:p',
  'pedido_oracao.excluir': 'M:p',
  'pedido_oracao.mudar_visibilidade': 'M:p',
  'pedido_oracao.marcar_respondido': 'M:p',
  'pedido_oracao.orar': 'M',
  'conteudo.ler': 'M',
  'conteudo.cadastrar': 'O|L',
  'conteudo.gerenciar': 'O',
  'aviso.ler': 'M',
  'aviso.publicar': 'O',
  'relatorio.ler': 'O',
  // D94: aniversários, frequência por pessoa e resumo do mês.
  'aniversario.ver': 'M',
  'frequencia.ver': 'O|M:p|L',
  'resumo.ver': 'O',
  'assinatura.ver': 'A',
  'exportacao.sem_contatos': 'O',
  'exportacao.com_contatos': 'A',
  'exportacao.baixar': 'O:p',
  'auditoria.ler': 'A',
  'denuncia.criar': 'M',
  'denuncia.ler': 'A',
  'denuncia.resolver': 'A',
  'bloqueio.criar': 'M',
  'bloqueio.ler_proprios': 'M:p',
  'bloqueio.desfazer': 'M:p',
  'notificacao.configurar_proprias': 'M',
  'sincronizacao.ler_mudancas': 'M',
  'sincronizacao.enviar_operacoes': 'M',
}

const NIVEL_LETRA: Record<string, number> = { M: 10, O: 20, A: 30 }
const NIVEL_PAPEL: Record<Papel, number> = { membro: 10, organizador: 20, admin: 30 }

/** Situação da conta perante a plataforma: comum, Criador sem 2FA recente, Criador com 2FA. */
type Plataforma = 'comum' | 'criador_sem_2fa' | 'criador_com_2fa'
const PLATAFORMAS: Plataforma[] = ['comum', 'criador_sem_2fa', 'criador_com_2fa']

/**
 * A liderança de ministério (ADR 0010) diante do registro: não lidera nada; lidera o ministério
 * do registro (A no A); lidera outro (A no B); lidera A e o registro é Geral (sem ministério);
 * lidera A e o registro não diz o ministério.
 */
type Lideranca = 'nenhuma' | 'deste' | 'de_outro' | 'geral' | 'sem_campo'
const LIDERANCAS: Lideranca[] = ['nenhuma', 'deste', 'de_outro', 'geral', 'sem_campo']
const MIN_A = 'ministerio-a'
const MIN_B = 'ministerio-b'

function alvoDa(lideranca: Lideranca, proprio: boolean) {
  switch (lideranca) {
    case 'nenhuma':
    case 'deste':
      return { proprio, ministerioId: MIN_A }
    case 'de_outro':
      return { proprio, ministerioId: MIN_B }
    case 'geral':
      return { proprio, ministerioId: null }
    case 'sem_campo':
      return { proprio }
  }
}

function esperado(
  regra: string,
  papel: Papel | null,
  proprio: boolean,
  plataforma: Plataforma,
  lideranca: Lideranca,
): boolean {
  return regra.split('|').some((parte) => {
    if (parte === 'C') return plataforma === 'criador_com_2fa'
    if (parte === 'K') return plataforma !== 'comum'
    if (parte === 'L') return papel !== null && lideranca === 'deste'
    const [letra, escopo] = parte.split(':')
    if (papel === null) return false
    const nivelOk = NIVEL_PAPEL[papel] >= NIVEL_LETRA[letra!]!
    return escopo === 'p' ? nivelOk && proprio : nivelOk
  })
}

const PAPEIS_TESTADOS: (Papel | null)[] = [null, 'membro', 'organizador', 'admin']

describe('matriz de permissões', () => {
  it('a especificação cobre exatamente as ações da matriz', () => {
    const naMatriz = Object.entries(MATRIZ).flatMap(([r, acoes]) =>
      Object.keys(acoes).map((a) => `${r}.${a}`),
    )
    expect(new Set(naMatriz)).toEqual(new Set(Object.keys(ESPERADO)))
  })

  it('cada célula (papel × próprio × Criador × liderança de ministério) bate com a especificação', () => {
    let celulas = 0
    for (const [chave, regra] of Object.entries(ESPERADO)) {
      const [recurso, acao] = chave.split('.') as [Recurso, string]
      for (const papel of PAPEIS_TESTADOS) {
        for (const proprio of [false, true]) {
          for (const plataforma of PLATAFORMAS) {
            for (const lideranca of LIDERANCAS) {
              const ator: Ator = {
                papel,
                designacoes: [],
                proprietarioComDoisFatores: plataforma === 'criador_com_2fa',
                criador: plataforma !== 'comum',
                ministeriosQueLidera: lideranca === 'nenhuma' ? [] : [MIN_A],
              }
              const obtido = permite(
                ator,
                recurso,
                acao as Acao<typeof recurso>,
                alvoDa(lideranca, proprio),
              )
              expect(
                obtido,
                `${chave} papel=${papel} proprio=${proprio} ${plataforma} lideranca=${lideranca}`,
              ).toBe(esperado(regra, papel, proprio, plataforma, lideranca))
              celulas++
            }
          }
        }
      }
    }
    expect(celulas).toBe(Object.keys(ESPERADO).length * 24 * LIDERANCAS.length)
  })

  it('líder do ministério A mexe no encontro de A, não no de B nem no Geral (ADR 0010)', () => {
    const liderDeA: Ator = {
      papel: 'membro',
      designacoes: [],
      proprietarioComDoisFatores: false,
      ministeriosQueLidera: [MIN_A],
    }
    const membro: Ator = { papel: 'membro', designacoes: [], proprietarioComDoisFatores: false }
    const encontro = (ministerioId: string | null) => ({ proprio: false, ministerioId })
    for (const [recurso, acao] of [
      ['evento', 'criar'],
      ['evento', 'editar'],
      ['evento', 'publicar'],
      ['evento', 'cancelar_ou_adiar'],
      ['evento', 'excluir'],
      ['etapa', 'gerenciar'],
      ['escala', 'atribuir'],
      ['ao_vivo', 'conduzir'],
    ] as [Recurso, string][]) {
      const pode = (ator: Ator, alvo: { proprio: boolean; ministerioId: string | null }) =>
        permite(ator, recurso, acao as Acao<typeof recurso>, alvo)
      expect(pode(liderDeA, encontro(MIN_A)), `${recurso}.${acao} em A`).toBe(true)
      expect(pode(liderDeA, encontro(MIN_B)), `${recurso}.${acao} em B`).toBe(false)
      expect(pode(liderDeA, encontro(null)), `${recurso}.${acao} Geral`).toBe(false)
      expect(pode(membro, encontro(MIN_A)), `${recurso}.${acao} membro`).toBe(false)
    }
    // O que é da comunidade inteira continua da organização, mesmo para o líder.
    expect(permite(liderDeA, 'evento', 'limpar_proximos', encontro(MIN_A))).toBe(false)
    expect(permite(liderDeA, 'modelo', 'gerenciar', encontro(MIN_A))).toBe(false)
    expect(permite(liderDeA, 'conteudo', 'gerenciar', encontro(MIN_A))).toBe(false)
    expect(permite(liderDeA, 'inscricao', 'gerenciar', encontro(MIN_A))).toBe(false)
    expect(permite(liderDeA, 'inscricao', 'cancelar', encontro(MIN_A))).toBe(false)
    // O check-in e a lista de inscritos do encontro do ministério dele, sim; de outro, não.
    expect(permite(liderDeA, 'presenca', 'registrar', encontro(MIN_A))).toBe(true)
    expect(permite(liderDeA, 'presenca', 'registrar', encontro(MIN_B))).toBe(false)
    expect(permite(liderDeA, 'inscricao', 'ler_lista', encontro(null))).toBe(false)
    // Cadastra música nova (em algum ministério que lidera), mas não edita nem apaga as que existem.
    expect(permiteEmAlgumMinisterio(liderDeA, 'conteudo', 'cadastrar')).toBe(true)
    expect(permiteEmAlgumMinisterio(liderDeA, 'conteudo', 'gerenciar')).toBe(false)
    expect(permiteEmAlgumMinisterio(liderDeA, 'modelo', 'ler')).toBe(true)
    expect(permite(liderDeA, 'ministerio', 'nomear_lider', encontro(MIN_A))).toBe(false)
    expect(permite(liderDeA, 'ministerio', 'gerenciar', encontro(MIN_A))).toBe(false)
    expect(permite(liderDeA, 'ministerio', 'gerenciar_membros', encontro(MIN_A))).toBe(true)
    expect(permite(liderDeA, 'ministerio', 'gerenciar_membros', encontro(MIN_B))).toBe(false)
    // Sem vínculo ativo na comunidade, ser líder não vale.
    expect(permite({ ...liderDeA, papel: null }, 'evento', 'editar', encontro(MIN_A))).toBe(false)
  })

  it('quem quer ajudar em áreas de vários ministérios: basta liderar um deles', () => {
    const liderDeA: Ator = {
      papel: 'membro',
      designacoes: [],
      proprietarioComDoisFatores: false,
      ministeriosQueLidera: [MIN_A],
    }
    const pessoa = (ids: string[]) => ({ proprio: false, ministerioIds: ids })
    expect(permite(liderDeA, 'interesse', 'ler', pessoa([MIN_B, MIN_A]))).toBe(true)
    expect(permite(liderDeA, 'interesse', 'acompanhar_pessoas', pessoa([MIN_B]))).toBe(false)
    expect(permite(liderDeA, 'interesse', 'ler', pessoa([]))).toBe(false)
  })

  it('permiteEmAlgumMinisterio: o líder passa na porta das ações de líder; o membro comum, não', () => {
    const liderDeA: Ator = {
      papel: 'membro',
      designacoes: [],
      proprietarioComDoisFatores: false,
      ministeriosQueLidera: [MIN_A],
    }
    const membro: Ator = { papel: 'membro', designacoes: [], proprietarioComDoisFatores: false }
    const organizador: Ator = {
      papel: 'organizador',
      designacoes: [],
      proprietarioComDoisFatores: false,
    }
    expect(permiteEmAlgumMinisterio(liderDeA, 'evento', 'criar')).toBe(true)
    expect(permiteEmAlgumMinisterio(liderDeA, 'interesse', 'ler')).toBe(true)
    expect(permiteEmAlgumMinisterio(liderDeA, 'evento', 'limpar_proximos')).toBe(false)
    expect(permiteEmAlgumMinisterio(liderDeA, 'ministerio', 'gerenciar')).toBe(false)
    expect(permiteEmAlgumMinisterio(membro, 'evento', 'criar')).toBe(false)
    expect(permiteEmAlgumMinisterio(organizador, 'evento', 'criar')).toBe(true)
    expect(permiteEmAlgumMinisterio({ ...liderDeA, papel: null }, 'evento', 'criar')).toBe(false)
  })

  it('repertório e banda são de leitura para todo vínculo ativo; editar é da organização (D73)', () => {
    const como = (papel: Papel | null): Ator => ({
      papel,
      designacoes: [],
      proprietarioComDoisFatores: false,
    })
    // O repertório é `etapa.ler`, a banda são as convocações (`escala.ler`) e as músicas, a Biblioteca (`conteudo.ler`).
    for (const papel of ['membro', 'organizador', 'admin'] as const) {
      expect(permite(como(papel), 'etapa', 'ler'), `etapa.ler ${papel}`).toBe(true)
      expect(permite(como(papel), 'escala', 'ler'), `escala.ler ${papel}`).toBe(true)
      expect(permite(como(papel), 'conteudo', 'ler'), `conteudo.ler ${papel}`).toBe(true)
    }
    // Sem vínculo ativo (outra comunidade ou conta sem vínculo) nada disso vale.
    expect(permite(como(null), 'etapa', 'ler')).toBe(false)
    expect(permite(como(null), 'escala', 'ler')).toBe(false)
    expect(permite(como(null), 'conteudo', 'ler')).toBe(false)
    // Editar o repertório e convocar continuam só da organização.
    expect(permite(como('membro'), 'etapa', 'gerenciar')).toBe(false)
    expect(permite(como('membro'), 'escala', 'atribuir')).toBe(false)
    expect(permite(como('organizador'), 'etapa', 'gerenciar')).toBe(true)
    expect(permite(como('organizador'), 'escala', 'atribuir')).toBe(true)
  })

  it('ator sem o campo `criador` (como o app monta) não ganha ação de plataforma', () => {
    const comum: Ator = { papel: 'admin', designacoes: [], proprietarioComDoisFatores: false }
    expect(permite(comum, 'plataforma', 'criar_comunidade')).toBe(false)
    expect(permite(comum, 'plataforma', 'verificar_comunidade')).toBe(false)
  })

  it('o Criador sem 2FA recente cria e verifica, mas não suspende, exclui nem intervém', () => {
    const semProva: Ator = {
      papel: null,
      designacoes: [],
      proprietarioComDoisFatores: false,
      criador: true,
    }
    expect(permite(semProva, 'plataforma', 'criar_comunidade')).toBe(true)
    expect(permite(semProva, 'plataforma', 'verificar_comunidade')).toBe(true)
    for (const acao of [
      'suspender_comunidade',
      'arquivar_comunidade',
      'excluir_comunidade',
      'intervir_em_vinculo',
      'nomear_admin',
      'transferir_propriedade',
    ] as const) {
      expect(permite(semProva, 'plataforma', acao), acao).toBe(false)
    }
  })

  it('ação inexistente é negada', () => {
    const admin: Ator = { papel: 'admin', designacoes: [], proprietarioComDoisFatores: true }
    expect(permite(admin, 'evento', 'inventada' as never)).toBe(false)
  })

  it('o Criador sem vínculo não faz nada dentro da comunidade só por ser Criador', () => {
    const criadorSemVinculo: Ator = {
      papel: null,
      designacoes: [],
      proprietarioComDoisFatores: true,
    }
    expect(permite(criadorSemVinculo, 'evento', 'ler')).toBe(false)
    expect(permite(criadorSemVinculo, 'auditoria', 'ler')).toBe(false)
    expect(permite(criadorSemVinculo, 'plataforma', 'criar_comunidade')).toBe(true)
  })
})

describe('visibilidade de pedidos de oração', () => {
  const autor = 'conta-autora'
  const ver = (
    visibilidade: 'somente_eu' | 'equipe_oracao' | 'comunidade',
    contaId: string,
    papel: Papel | null,
    equipe = false,
  ) =>
    podeVerPedidoDeOracao(
      { autorContaId: autor, visibilidade },
      { contaId, papel, designacoes: equipe ? ['equipe_oracao'] : [] },
    )

  it('o padrão é o mais restrito', () => {
    expect(VISIBILIDADE_PADRAO_DE_ORACAO).toBe('somente_eu')
  })

  it('"Somente eu": só a autora; admin não vê', () => {
    expect(ver('somente_eu', autor, 'membro')).toBe(true)
    expect(ver('somente_eu', 'outra', 'admin')).toBe(false)
    expect(ver('somente_eu', 'outra', 'admin', true)).toBe(false)
  })

  it('"Equipe de oração": só quem tem a designação, qualquer que seja o papel', () => {
    expect(ver('equipe_oracao', 'outra', 'membro', true)).toBe(true)
    expect(ver('equipe_oracao', 'outra', 'admin', false)).toBe(false)
    expect(ver('equipe_oracao', 'outra', null, true)).toBe(false)
  })

  it('"Comunidade": membros ativos; sem vínculo, não', () => {
    expect(ver('comunidade', 'outra', 'membro')).toBe(true)
    expect(ver('comunidade', 'outra', null)).toBe(false)
  })
})

describe('documento da matriz', () => {
  it('docs/matriz-permissoes.md está igual ao gerado do código', () => {
    const arquivo = join(import.meta.dirname, '..', '..', '..', 'docs', 'matriz-permissoes.md')
    expect(readFileSync(arquivo, 'utf8')).toBe(gerarMatrizMarkdown())
  })
})
