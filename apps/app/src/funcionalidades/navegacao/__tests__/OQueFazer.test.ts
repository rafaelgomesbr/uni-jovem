/**
 * D126: o botão Novo abre "O que você quer fazer?" com as ações do papel. Quem organiza vê as da
 * liderança; quem lidera só um ministério não vê o que é da igreja inteira; quem serve vê as suas.
 */
import { permite, permiteEmAlgumMinisterio, type Ator, type Papel } from '@uj/dominio'

import { traduzirPara } from '@/i18n/traduzir'

import { acoesDoNovo } from '../OQueFazer'

const t = (chave: string, opcoes?: Record<string, unknown>) =>
  traduzirPara('pt-BR', chave, opcoes as never)

function ator(papel: Papel, ministeriosQueLidera: string[] = []): Ator {
  return { papel, designacoes: [], proprietarioComDoisFatores: false, ministeriosQueLidera }
}

function titulos(a: Ator) {
  return acoesDoNovo(
    t as never,
    (recurso, acao, alvo) => permite(a, recurso, acao, alvo),
    (recurso, acao) => permiteEmAlgumMinisterio(a, recurso, acao),
  ).map((x) => `${x.titulo} -> ${String(x.destino)}`)
}

describe('acoesDoNovo', () => {
  it('a administração vê as quatro ações da liderança, na ordem do protótipo', () => {
    expect(titulos(ator('admin'))).toEqual([
      'Marcar um encontro -> /evento/novo',
      'Chamar alguém para servir -> /chamar',
      'Mandar um aviso -> /avisos/novo',
      'Convidar uma pessoa -> /convidar',
    ])
  })

  it('a organização não convida (o convite é da administração)', () => {
    expect(titulos(ator('organizador'))).toEqual([
      'Marcar um encontro -> /evento/novo',
      'Chamar alguém para servir -> /chamar',
      'Mandar um aviso -> /avisos/novo',
    ])
  })

  it('quem lidera um ministério marca e chama, sem aviso para a igreja toda', () => {
    expect(titulos(ator('membro', ['ministerio-musica']))).toEqual([
      'Marcar um encontro -> /evento/novo',
      'Chamar alguém para servir -> /chamar',
    ])
  })

  it('quem serve vê as suas quatro ações', () => {
    expect(titulos(ator('membro'))).toEqual([
      'Pedir oração -> /oracao/novo',
      'Agradecer -> /oracao/novo?tipo=agradecimento',
      'Avisar que não posso num dia -> /agenda?vista=disponibilidade',
      'Sugerir uma música -> /sugestoes/nova?sobre=musica',
    ])
  })

  it('sem vínculo, nenhuma ação (o Novo fica vazio)', () => {
    expect(titulos({ ...ator('membro'), papel: null })).toEqual([])
  })
})
