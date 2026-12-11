/**
 * D64, revisto no Amanhecer (D119): tokens e contraste dos controles (botões, campos, segmentos,
 * interruptor). A tabela de pares está em `pares.ts` e é medida aqui nos dois temas.
 */
import { describe, expect, it } from 'vitest'

import {
  ALTURA,
  BORDA,
  CLARO,
  contraste,
  comporCamadas,
  ELEVACAO,
  ESCURO,
  luminancia,
  MINIMO,
  MOVIMENTO_DE_ACESSO,
  MOVIMENTO_DOS_CONTROLES,
  paresObrigatorios,
  RAIO,
  RITMO,
  TIPO,
  type NomeDoTema,
} from '../src/index.ts'

const TEMAS_TODOS: readonly NomeDoTema[] = ['escuro', 'claro']

/** O par pelo nome (o teste falha se o apêndice A perder uma linha). */
function medir(tema: NomeDoTema, nome: string) {
  const par = paresObrigatorios(tema).find((p) => p.nome === nome)
  if (!par) throw new Error(`par ausente: ${nome}`)
  return { razao: contraste(par.frente, par.fundo), minimo: par.minimo }
}

describe('medidas dos controles', () => {
  it('botão: 54 grande e médio, 48 compacto (D119, nunca abaixo de 48); campo 56; cápsula no botão e raio 20 no campo', () => {
    expect(ALTURA.botao).toEqual({ grande: 54, medio: 54, compacto: 48 })
    expect(ALTURA.campo).toBe(56)
    expect(RAIO.pilula).toBe(999)
    expect(RAIO.campo).toBe(20)
    expect(BORDA.anel).toBe(2)
    expect(RITMO.entreCampos).toBe(20)
  })

  it('área de texto: de 3 a 8 linhas (100 a 210) e, em leitura, de 5 a 10 (164 a 294)', () => {
    const { padrao, leitura } = ALTURA.areaDeTexto
    // 16 de padding, linhas, 16 de padding e 2 de borda.
    expect(16 + padrao.linhaMinima * padrao.linha + 16 + 2).toBe(padrao.min)
    expect(16 + padrao.linhaMaxima * padrao.linha + 16 + 2).toBe(padrao.max)
    expect(16 + leitura.linhaMinima * leitura.linha + 16 + 2).toBe(leitura.min)
    expect(16 + leitura.linhaMaxima * leitura.linha + 16 + 2).toBe(leitura.max)
  })

  it('tipografia: botão 16/20 600, campo 16/22 400 (16 evita o zoom do Safari), teto de 2', () => {
    expect(TIPO.botao).toMatchObject({ tamanho: 16, altura: 20, peso: '600', teto: 2 })
    expect(TIPO.campo).toMatchObject({ tamanho: 16, altura: 22, peso: '400', teto: 2 })
  })

  it('interruptor 52 por 32; trilho 58 e polegar 48 dos segmentos; pílula de filtro 48', () => {
    expect(ALTURA.interruptorLargura).toBe(52)
    expect(ALTURA.interruptorAltura).toBe(32)
    expect(ALTURA.trilho).toBe(58)
    expect(ALTURA.polegar).toBe(48)
    expect(ALTURA.filtro).toBe(48)
  })

  it('movimento: foco 160 ms (saída 120), toque 90 ms, escala 0,97; MOVIMENTO_DE_ACESSO é apelido', () => {
    expect(MOVIMENTO_DOS_CONTROLES).toMatchObject({
      foco: 160,
      focoSaida: 120,
      toqueDentro: 90,
      escalaDoToque: 0.97,
      toqueReduzido: 80,
      esperaDoIndicador: 250,
    })
    expect(MOVIMENTO_DE_ACESSO.foco).toBe(MOVIMENTO_DOS_CONTROLES.foco)
    expect(MOVIMENTO_DE_ACESSO.toqueDentro).toBe(MOVIMENTO_DOS_CONTROLES.toqueDentro)
  })
})

describe('cores dos controles nos dois temas', () => {
  it('o foco é coral em tudo (o topo do botão principal) e não existe mais amarelo de foco', () => {
    expect(ESCURO.foco).toBe(ESCURO.primariaTopo)
    expect(CLARO.foco).toBe(CLARO.primariaTopo)
    expect(ESCURO.foco.toUpperCase()).not.toBe('#FFD166')
    expect(CLARO.foco.toUpperCase()).not.toBe('#4B3FC4')
  })

  it('valores do Amanhecer (D119): campo, degradê, tonal e exemplo', () => {
    expect(ESCURO).toMatchObject({
      campoFundo: '#2E2956',
      campoBorda: '#A099CC',
      campoExemplo: '#ABA4D3',
      primariaTopo: '#FF9272',
      primariaBase: '#FF7F5F',
      botaoTonal: 'rgba(255,255,255,0.11)',
      botaoTonalPressionado: 'rgba(255,255,255,0.19)',
      botaoTonalOpaco: '#37325F',
      focoHalo: 'rgba(255,146,114,0.24)',
    })
    expect(CLARO).toMatchObject({
      campoFundo: '#F0EEFA',
      campoBorda: '#7F7A9D',
      campoExemplo: '#655F8A',
      primariaTopo: '#C9431F',
      primariaBase: '#BC3B18',
      botaoTonal: 'rgba(92,74,190,0.09)',
      botaoTonalPressionado: 'rgba(92,74,190,0.17)',
      botaoTonalOpaco: '#ECE9F8',
      focoHalo: 'rgba(201,67,31,0.18)',
    })
  })

  it('o campo é um degrau acima do cartão no escuro (não um poço): mais claro que a superfície', () => {
    expect(luminancia(ESCURO.campoFundo)).toBeGreaterThan(luminancia(ESCURO.superficie))
    expect(luminancia(ESCURO.campoFundo)).toBeGreaterThan(luminancia(ESCURO.fundo))
  })

  it('o degradê só clareia o topo no escuro (o texto escuro só ganha contraste)', () => {
    expect(luminancia(ESCURO.primariaTopo)).toBeGreaterThan(luminancia(ESCURO.primariaBase))
  })

  it('o realce do primário está nos dois temas', () => {
    expect(ELEVACAO.escuro.realceDoBotao).toBe('inset 0px 1px 0px rgba(255,255,255,0.35)')
    expect(ELEVACAO.claro.realceDoBotao).toBe('inset 0px 1px 0px rgba(255,255,255,0.35)')
  })

  it('o desabilitado do primário continua coral apagado e legível o bastante (informativo, não é exigência)', () => {
    for (const [tema, paleta] of [
      ['escuro', ESCURO],
      ['claro', CLARO],
    ] as const) {
      const fundo = comporCamadas([paleta.superficie, paleta.quenteFundo])
      const texto = comporCamadas([
        fundo,
        tema === 'escuro' ? 'rgba(255,177,153,0.7)' : 'rgba(138,46,18,0.7)',
      ])
      // 3,95 no escuro e 3,66 no claro no documento; piso informativo de 3:1 para não parecer quebrado.
      expect(contraste(texto, fundo)).toBeGreaterThan(3)
    }
  })
})

describe('pares de contraste dos controles (pares.ts)', () => {
  const TEXTO: readonly string[] = [
    'campoExemplo (exemplo) sobre campoFundo',
    'destaque ("Mostrar") sobre campoFundo',
    'sobrePrimaria sobre primaria',
    'D119: sobrePrimaria no topo do botão',
    'D119: sobrePrimaria na base do botão',
    'sobrePrimaria sobre primariaPressionada',
    'sobreErro sobre erroCheio',
    'texto sobre botaoTonal no cartão',
    'texto sobre botaoTonal na tela',
    'texto sobre botaoTonalPressionado',
    'texto sobre botaoTonalOpaco',
    'sobreSelecao sobre selecao',
    'segmento inativo: textoSuave sobre o trilho',
    'segmento inativo na tela: textoSuave sobre o trilho',
    'segmento inativo: textoSuave sobre o trilho opaco',
    'filtro inativo: texto sobre o tonal na tela',
  ]
  const INTERFACE: readonly string[] = [
    'campoBorda contra superficie',
    'campoBorda contra fundo',
    'campoBorda contra superficieElevada',
    'campoBorda contra campoFundo',
    'foco contra superficie',
    'foco contra fundo',
    'foco contra campoFundo',
    'erro (borda do campo) contra campoFundo',
    'sucesso (borda do campo) contra campoFundo',
    'primaria contra superficie',
    'selecao contra superficie',
    'polegar ligado (sobrePrimaria sobre primaria)',
    'progresso: primaria contra o trilho',
  ]

  for (const tema of TEMAS_TODOS) {
    it(`tema ${tema}: os pares de texto passam 4,5:1 e os de interface, 3:1`, () => {
      const falhas = [...TEXTO, ...INTERFACE].flatMap((nome) => {
        const { razao, minimo } = medir(tema, nome)
        return razao >= minimo ? [] : [`${nome}: ${razao.toFixed(2)} (mínimo ${minimo})`]
      })
      expect(falhas).toEqual([])
    })

    it(`tema ${tema}: texto vale 4,5 e componente 3 (nenhum par ficou com o piso trocado)`, () => {
      for (const nome of TEXTO) expect(medir(tema, nome).minimo).toBe(MINIMO.texto)
      for (const nome of INTERFACE) expect(medir(tema, nome).minimo).toBe(MINIMO.interface)
    })
  }

  it('a borda do campo passa 3:1 contra o cartão, a tela, a folha e o próprio fundo, nos dois temas', () => {
    for (const tema of TEMAS_TODOS) {
      for (const nome of [
        'campoBorda contra superficie',
        'campoBorda contra fundo',
        'campoBorda contra superficieElevada',
        'campoBorda contra campoFundo',
      ]) {
        expect(medir(tema, nome).razao).toBeGreaterThanOrEqual(3)
      }
    }
  })

  it('a borda do campo no escuro tem folga: 6,3:1 do cartão e 5,05:1 do próprio fundo (D119)', () => {
    expect(medir('escuro', 'campoBorda contra superficie').razao).toBeCloseTo(6.31, 1)
    expect(medir('escuro', 'campoBorda contra campoFundo').razao).toBeCloseTo(5.05, 1)
  })
})
