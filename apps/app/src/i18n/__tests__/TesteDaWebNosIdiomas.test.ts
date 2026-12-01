/**
 * O que o teste da web nos três idiomas (01/12/2026) achou fora dos componentes de `ui/`: datas
 * em inglês na ordem americana ("Sat, Dec 5", "March 15"), funções da banda em português no meio
 * do inglês, o placeholder do e-mail fixo, nomes repetidos na mesma tela e descrições do mural
 * que cortavam no espanhol.
 */
import {
  dataCurtaDoDia,
  diaEMesCurto,
  nomeDaParte,
  textoDaSuaParte,
} from '@/funcionalidades/agenda/semanas'
import { quandoFazAniversario, textoDoAniversario } from '@/funcionalidades/aniversario/aniversario'
import { funcaoNoIdioma } from '@/funcionalidades/eventos/funcaoNoIdioma'
import { descreverParte, textoDaFuncaoQueFalta } from '@/funcionalidades/inicio/momento'
import { dataCompacta, dataCompleta, dataCurta, diaEMes } from '@/funcionalidades/inicio/quando'
import { formatarDataPorExtenso, falarQuando } from '@/utilidades/datas'

import { tradutorPara, traduzirPara } from '../traduzir'

declare const __dirname: string

const SABADO = '2026-12-05'
// 05/12/2026, 16:00 em São Paulo.
const INICIO = '2026-12-05T19:00:00.000Z'
const FUSO = 'America/Sao_Paulo'

describe('datas em inglês na ordem britânica, em todo lugar', () => {
  test('por extenso, com e sem ano, e falado', () => {
    expect(formatarDataPorExtenso(SABADO, true, 'en')).toBe('Saturday 5 December 2026')
    expect(formatarDataPorExtenso(SABADO, false, 'en')).toBe('Saturday 5 December')
    expect(falarQuando(INICIO, FUSO, 'en')).toBe('Saturday 5 December 2026, at 16:00')
  })

  test('a linha da Agenda e os cartões do Início', () => {
    expect(diaEMesCurto(SABADO, 'en')).toBe('5 Dec')
    expect(dataCurtaDoDia(SABADO, 'en')).toBe('Sat 5 Dec')
    expect(dataCompleta(INICIO, FUSO, 'en')).toBe('Saturday 5 Dec')
    expect(dataCurta(INICIO, FUSO, 'en')).toBe('Sat 5 Dec')
    expect(dataCompacta(INICIO, FUSO, 'en')).toBe('Sat 5 Dec')
    expect(diaEMes(INICIO, FUSO, 'en')).toBe('5 Dec')
  })

  test('o aniversário', () => {
    expect(textoDoAniversario({ dia: 15, mes: 3 }, 'en')).toBe('15 March')
    expect(traduzirPara('en', 'Seu aniversário: {{data}}.', { data: '15 March' })).toBe(
      'Your birthday: 15 March.',
    )
    const em = { dia: 12, mes: 12, emDias: 7, ehHoje: false, data: '2026-12-12' }
    expect(quandoFazAniversario(em, SABADO, tradutorPara('en'), 'en')).toBe('Saturday 12/12')
  })

  test('português e espanhol continuam como eram', () => {
    expect(dataCurtaDoDia(SABADO, 'pt-BR')).toBe('Sáb., 5 de dez.')
    expect(dataCurtaDoDia(SABADO, 'es')).toBe('Sáb., 5 de dic.')
    expect(textoDoAniversario({ dia: 15, mes: 3 }, 'pt-BR')).toBe('15 de março')
    expect(textoDoAniversario({ dia: 15, mes: 3 }, 'es')).toBe('15 de marzo')
    expect(formatarDataPorExtenso(SABADO, true, 'es')).toBe('sábado, 5 de diciembre de 2026')
  })
})

describe('as funções da banda no idioma; a escrita à mão como foi escrita', () => {
  test('funcaoNoIdioma', () => {
    expect(funcaoNoIdioma('Projeção', 'en')).toBe('Projection')
    expect(funcaoNoIdioma('violão', 'es')).toBe('Guitarra acústica')
    expect(funcaoNoIdioma('integrante', 'en')).toBe('Team member')
    expect(funcaoNoIdioma('responsável', 'es')).toBe('Responsable')
    // Escrita à mão: nome da comunidade, não se traduz (nem "Violão de 12 cordas").
    expect(funcaoNoIdioma('Recepção', 'en')).toBe('Recepção')
    expect(funcaoNoIdioma('Violão de 12 cordas', 'en')).toBe('Violão de 12 cordas')
    // Em português, o que o líder escreveu.
    expect(funcaoNoIdioma('voz', 'pt-BR')).toBe('voz')
  })

  test('a Agenda ("You: Louvor · Projection") e o Início', () => {
    expect(nomeDaParte({ funcao: 'Projeção', etapaTitulo: 'Louvor' }, 'en')).toBe(
      'Louvor · Projection',
    )
    expect(
      textoDaSuaParte([{ funcao: 'Projeção', etapaTitulo: 'Louvor', estado: 'pendente' }], 'en'),
    ).toBe('You: Louvor · Projection')
    expect(nomeDaParte({ funcao: 'Projeção', etapaTitulo: 'Louvor' }, 'pt-BR')).toBe(
      'Louvor · Projeção',
    )
    expect(descreverParte({ funcao: 'Vocal', etapaTitulo: 'Louvor' }, 'es')).toBe('Louvor · Voz')
    expect(textoDaFuncaoQueFalta(['Bateria'], 'en')).toBe('Missing: drums')
  })
})

describe('textos fixos que o teste da web achou', () => {
  test('"(opcional)" e o exemplo do e-mail', () => {
    expect(traduzirPara('en', '(opcional)')).toBe('(optional)')
    expect(traduzirPara('es', '(opcional)')).toBe('(opcional)')
    expect(traduzirPara('en', 'nome@exemplo.com')).toBe('name@example.com')
    expect(traduzirPara('es', 'nome@exemplo.com')).toBe('nombre@ejemplo.com')
  })

  test('nomes diferentes na mesma tela não saem iguais (D98)', () => {
    // Agenda: a aba e o título "Calendar"; o botão que abre o mês, outro nome.
    expect(traduzirPara('en', 'Calendário')).not.toBe(traduzirPara('en', 'Agenda'))
    expect(traduzirPara('es', 'Calendário')).not.toBe(traduzirPara('es', 'Agenda'))
    // Menu Mais e mural: "Relatórios" e "Denúncias" lado a lado.
    expect(traduzirPara('en', 'Denúncias')).not.toBe(traduzirPara('en', 'Relatórios'))
    expect(traduzirPara('es', 'Denúncias')).not.toBe(traduzirPara('es', 'Relatórios'))
  })

  test('as descrições dos atalhos do mural cabem nas duas linhas em inglês e espanhol', () => {
    const fs = require('node:fs') as { readFileSync: (p: string, e: string) => string }
    const fonte = fs.readFileSync(
      `${__dirname}/../../funcionalidades/comunidade/atalhosDoMural.ts`,
      'utf8',
    )
    // Só as descrições (entre `descricao:` e o `icone:` do mesmo atalho).
    const descricoes = [...fonte.matchAll(/descricao:([\s\S]*?)icone:/g)].flatMap((m) =>
      [...m[1]!.matchAll(/t\('([^']+)'\)/g)].map((t) => t[1]!),
    )
    expect(descricoes.length).toBeGreaterThan(10)
    // "Quién faltó a los últimos encuentros. Vale la pena enviar …" (69) cortava na segunda linha
    // num celular estreito; o português mais longo tem 65.
    const LIMITE = 62
    for (const pt of descricoes) {
      for (const idioma of ['en', 'es'] as const) {
        const traducao = traduzirPara(idioma, pt)
        expect({ pt, traducao, cabe: traducao.length <= Math.max(LIMITE, pt.length) }).toEqual({
          pt,
          traducao,
          cabe: true,
        })
      }
    }
  })
})
