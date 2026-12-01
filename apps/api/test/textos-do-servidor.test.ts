import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { textoDoAviso } from '../src/cobranca/ciclo.ts'
import {
  emailAlertaDeSeguranca,
  emailCodigoDeVerificacao,
  emailContaExcluida,
  emailConviteJaTemConta,
  emailConviteParaComunidade,
  emailProvedorConectado,
  emailRedefinicaoDeSenha,
} from '../src/correio/textos.ts'
import { CATALOGOS_DO_SERVIDOR, idiomaDe, interpolar } from '../src/idiomas/traducao.ts'
import {
  FRASES_DO_PUSH,
  textoDaNotificacao,
  traduzirFraseDoPush,
} from '../src/notificacoes/textosDoPush.ts'
// Importado pelo efeito: registra o catálogo das páginas em CATALOGOS_DO_SERVIDOR.
import '../src/publico/textos.ts'

/**
 * F25-E02 (D102): os catálogos do servidor (push, e-mail e páginas públicas) em inglês e
 * espanhol. As chaves são o texto em português; faltar tradução já é erro de tipo, e aqui
 * conferimos o resto: as mesmas variáveis, nada vazio, nenhum travessão, e o push cobrindo todas
 * as frases que os gatilhos gravam.
 */

const variaveis = (texto: string) => [...texto.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort()
const TRAVESSAO = /[—–]/

describe('catálogos do servidor', () => {
  it('push, e-mail e páginas estão registrados', () => {
    expect(Object.keys(CATALOGOS_DO_SERVIDOR).sort()).toEqual([
      'e-mail',
      'push',
      'páginas públicas',
    ])
  })

  for (const [nome, catalogos] of Object.entries(CATALOGOS_DO_SERVIDOR)) {
    it(`${nome}: as mesmas chaves e variáveis nos dois idiomas, sem vazio nem travessão`, () => {
      const chaves = Object.keys(catalogos.en)
      expect(Object.keys(catalogos.es).sort()).toEqual([...chaves].sort())
      for (const chave of chaves) {
        expect(chave, 'chave').not.toMatch(TRAVESSAO)
        for (const idioma of ['en', 'es'] as const) {
          const traducao = catalogos[idioma][chave]!
          expect(traducao.trim(), `${idioma}: ${chave}`).not.toBe('')
          expect(traducao, `${idioma}: ${chave}`).not.toMatch(TRAVESSAO)
          expect(variaveis(traducao), `${idioma}: ${chave}`).toEqual(variaveis(chave))
          // A quebra de linha do português continua no mesmo número (e-mails em texto puro).
          expect(traducao.split('\n').length, `${idioma}: ${chave}`).toBe(chave.split('\n').length)
        }
      }
    })
  }
})

describe('push: o catálogo cobre o que os gatilhos gravam', () => {
  const PASTA = join(import.meta.dirname, '..', 'migracoes')

  /**
   * Cada texto literal dentro de `uj.enfileirar_notificacao(...)` nas migrações. Identificadores
   * (`'avisos'`, `'evento'`, `'cancelado'`) ficam de fora; pedaço de frase montada com `||` (o
   * nome do ministério no meio) precisa aparecer dentro de alguma frase do catálogo.
   */
  function literaisDosGatilhos(): string[] {
    const achados = new Set<string>()
    for (const arquivo of readdirSync(PASTA).filter((a) => a.endsWith('.sql'))) {
      const sql = readFileSync(join(PASTA, arquivo), 'utf8')
      for (const chamada of sql.matchAll(/perform uj\.enfileirar_notificacao\(([\s\S]*?)\);/g)) {
        for (const l of chamada[1]!.matchAll(/'((?:[^']|'')*)'/g)) {
          const texto = l[1]!.replace(/''/g, "'")
          if (/^[a-z_]*$/.test(texto)) continue
          achados.add(texto)
        }
      }
    }
    return [...achados]
  }

  it('acha as frases das migrações (sanidade da leitura)', () => {
    const literais = literaisDosGatilhos()
    expect(literais).toContain('Novo aviso')
    expect(literais).toContain('Você agora é líder do ministério ')
    expect(literais.length).toBeGreaterThan(40)
  })

  it('toda frase (ou pedaço de frase) dos gatilhos tem tradução', () => {
    const semTraducao = literaisDosGatilhos().filter(
      (literal) => !FRASES_DO_PUSH.some((frase) => frase.includes(literal.trim())),
    )
    expect(semTraducao).toEqual([])
  })
})

describe('push: tradução das frases gravadas', () => {
  it('frase fixa nos três idiomas', () => {
    expect(traduzirFraseDoPush('en', 'Nova convocação')).toBe('New call to serve')
    expect(traduzirFraseDoPush('es', 'Nova convocação')).toBe('Nueva convocatoria')
    expect(traduzirFraseDoPush('pt-BR', 'Nova convocação')).toBe('Nova convocação')
  })

  it('o primeiro nome e o nome do ministério voltam iguais, no lugar certo da frase', () => {
    expect(
      traduzirFraseDoPush(
        'en',
        'Ana pediu para você assumir uma escala. Abra o app para responder.',
      ),
    ).toBe('Ana asked you to take their place on the schedule. Open the app to answer.')
    expect(traduzirFraseDoPush('es', 'Você agora é líder do ministério Louvor e Artes.')).toBe(
      'Ahora eres líder del ministerio Louvor e Artes.',
    )
    // A frase mais específica vence: o ministério não engole "pelo seu convite".
    expect(
      traduzirFraseDoPush('en', 'Uma pessoa entrou no ministério Recepção pelo seu convite.'),
    ).toBe('Someone joined the Recepção ministry with your invitation.')
    expect(traduzirFraseDoPush('en', 'Uma pessoa entrou no ministério Recepção.')).toBe(
      'Someone joined the Recepção ministry.',
    )
  })

  it('"Alguém" (sem nome) não vira nome próprio na tradução', () => {
    expect(
      traduzirFraseDoPush(
        'es',
        'Alguém pediu para você assumir uma escala. Abra o app para responder.',
      ),
    ).toBe('Alguien te pidió que tomes su turno. Abre la app para responder.')
  })

  it('nome com caractere especial de troca ($&) entra literal', () => {
    expect(traduzirFraseDoPush('en', 'Você agora faz parte do ministério $& e $1.')).toBe(
      'You are now part of the $& e $1 ministry.',
    )
  })

  it('frase desconhecida (gatilho novo sem tradução) segue em português', () => {
    expect(traduzirFraseDoPush('en', 'Uma frase nova de um gatilho futuro.')).toBe(
      'Uma frase nova de um gatilho futuro.',
    )
    expect(textoDaNotificacao('es', 'Novo aviso', 'Frase sem tradução.')).toEqual({
      titulo: 'Nuevo aviso',
      corpo: 'Frase sem tradução.',
    })
  })
})

describe('idioma de quem recebe', () => {
  it('a conta vence; sem escolha, a reserva; sem nada, português', () => {
    expect(idiomaDe('en', 'es')).toBe('en')
    expect(idiomaDe(null, 'es')).toBe('es')
    expect(idiomaDe('fr', null)).toBe('pt-BR')
    expect(idiomaDe(undefined)).toBe('pt-BR')
  })

  it('interpolar troca só as variáveis conhecidas', () => {
    expect(interpolar('Olá, {{nome}} e {{outro}}', { nome: 'Ana' })).toBe('Olá, Ana e {{outro}}')
  })
})

describe('e-mails nos três idiomas', () => {
  it('português sai igual ao de antes (quebras de linha inclusive)', () => {
    expect(emailAlertaDeSeguranca('pt-BR', 15)).toEqual({
      assunto: 'Alerta de segurança do Uni Jovem',
      corpo: [
        'Houve várias tentativas de código de verificação erradas na sua conta.',
        'Por segurança, o código extra ao entrar ficou bloqueado por 15 minutos.',
        '',
        'Se não foi você, alguém pode conhecer a sua senha: troque-a assim que puder,',
        'em Perfil > Segurança ou pela opção "Esqueci a senha".',
      ].join('\n'),
    })
    expect(emailContaExcluida('pt-BR').corpo).toContain(
      'foi excluída, como você pediu. Seus dados pessoais foram apagados\ne, onde você aparecia',
    )
  })

  it('o código de verificação nunca vai no assunto, em nenhum idioma', () => {
    for (const idioma of ['pt-BR', 'en', 'es'] as const) {
      const m = emailCodigoDeVerificacao(idioma, {
        primeiroNome: 'Ana',
        codigo: '123456',
        minutos: 10,
        jaTemConta: true,
      })
      expect(m.assunto).not.toContain('123456')
      expect(m.corpo).toContain('123456')
      expect(m.corpo).toContain('Ana')
    }
    expect(
      emailCodigoDeVerificacao('es', { primeiroNome: 'Ana', codigo: '123456', minutos: 10 }),
    ).toEqual({
      assunto: 'Tu código de verificación de Uni Jovem',
      corpo: [
        '¡Hola, Ana!',
        '',
        'Tu código de verificación es 123456.',
        'Vale por 10 minutos.',
        '',
        'Si no pediste este código, puedes ignorar este mensaje.',
      ].join('\n'),
    })
  })

  it('cada e-mail tem assunto e texto em inglês e espanhol, com link e dados no lugar', () => {
    const link = 'https://unijovem.exemplo.test/redefinir-senha#t=abc'
    const en = emailRedefinicaoDeSenha('en', { link, minutos: 30 })
    expect(en.assunto).toBe('Reset your Uni Jovem password')
    expect(en.corpo).toContain(link)
    expect(en.corpo).toContain('within 30 minutes')
    expect(emailConviteJaTemConta('es', 'Bia').corpo).toContain('¡Hola, Bia!')
    expect(emailProvedorConectado('en', 'Google').assunto).toBe('Google connected to your account')
    const convite = emailConviteParaComunidade('en', {
      link: 'https://x.test/convite#t=1',
      expiraEm: new Date('2026-12-08T12:00:00Z'),
    })
    expect(convite.assunto).toBe('You are invited to Uni Jovem')
    expect(convite.corpo).toContain('valid until 08/12/2026')
    for (const m of [en, convite, emailContaExcluida('es'), emailAlertaDeSeguranca('es', 15)]) {
      expect(m.corpo).not.toMatch(TRAVESSAO)
      expect(m.corpo).not.toMatch(/\{\{\w+\}\}/)
    }
  })

  it('aviso de cobrança no idioma do admin, com o valor em reais', () => {
    const c = {
      id: 'c1',
      comunidade_id: 'x',
      nome: 'Igreja Central',
      valor_centavos: 14_900,
      vencimento: new Date('2026-12-10T15:00:00Z'),
      link: 'https://pagar.exemplo.test/1',
      plano: 'igreja' as const,
      ciclo: 'mensal' as const,
      tolerancia_ate: new Date('2026-12-25T15:00:00Z'),
    }
    const pt = textoDoAviso('criada', c)
    expect(pt.corpo).toContain('plano Igreja, mensal')
    expect(pt.corpo).toContain('10/12/2026')
    const en = textoDoAviso('criada', c, 'en')
    expect(en.assunto).toBe('Uni Jovem: subscription for Igreja Central')
    expect(en.corpo).toContain('(Church plan, monthly)')
    expect(en.corpo).toContain('R$ 149,00')
    expect(en.corpo).toContain('due on 10/12/2026')
    const es = textoDoAviso('atraso_7', c, 'es')
    expect(es.assunto).toBe('Uni Jovem: cobro pendiente de Igreja Central')
    expect(es.corpo).toContain('Hasta el 25/12/2026')
  })
})
