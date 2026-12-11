/**
 * D65 e D67, revistos no Amanhecer (D119): a fundação visual. Valores de `cores.ts` e de
 * `docs/design/amanhecer/`, com os pares do céu e do vidro medidos nos dois temas
 * (4,5:1 para texto, 3:1 para componente).
 */
import { describe, expect, it } from 'vitest'

import {
  ALTURA,
  BARRA_DE_ABAS,
  CLARO,
  contraste,
  CURVAS,
  DESFAZER,
  DESLIZAR,
  ESCURO,
  MINIMO,
  MOMENTOS_EM_ORDEM,
  MOVIMENTO_DAS_TELAS,
  paresObrigatorios,
  POSE_DO_MOMENTO,
  POSES_DO_SOL,
  POSES_DO_SOL_EM_ORDEM,
  RAIO,
  SOL_POENTE,
  SOL_POR_MOMENTO,
  TEMAS,
  TIPO,
  TOAST,
  VIDRO,
  type NomeDoTema,
} from '../src/index.ts'

const TEMAS_TODOS: readonly NomeDoTema[] = ['escuro', 'claro']

function medir(tema: NomeDoTema, nome: string) {
  const par = paresObrigatorios(tema).find((p) => p.nome === nome)
  if (!par) throw new Error(`par inexistente: ${nome}`)
  return { ...par, razao: contraste(par.frente, par.fundo) }
}

describe('cores do Amanhecer (D119)', () => {
  it('escuro: cartão, céu, vidro, fundos revelados, toast e palco', () => {
    expect(ESCURO).toMatchObject({
      superficie: '#1D193C',
      superficieElevada: '#221B52',
      vidroTinta: 'rgba(30,24,78,0.62)',
      vidroTopo: 'rgba(255,255,255,0.13)',
      brilhoAurora: 'rgba(255,112,92,0.62)',
      brilhoVioleta: 'rgba(116,96,255,0.50)',
      solMeio: '#FFAE78',
      aceitarFundo: '#17513B',
      recusarFundo: '#4A2B4B',
      toastFundo: '#2C2566',
      palco: '#07061A',
    })
  })

  it('claro: cartão branco, vidro claro, toast índigo', () => {
    expect(CLARO).toMatchObject({
      superficie: '#FFFFFF',
      superficieElevada: '#FAF8FF',
      vidroTinta: 'rgba(255,255,255,0.30)',
      vidroTopo: 'rgba(255,255,255,0.78)',
      aceitarFundo: '#DFF3E8',
      recusarFundo: '#FCE4EA',
      toastFundo: '#2A2266',
    })
  })

  it('os inversos herdam os campos novos (nenhum token novo fica indefinido)', () => {
    for (const tema of TEMAS_TODOS) {
      for (const paleta of [TEMAS[tema].base, TEMAS[tema].inverso]) {
        expect(paleta.ceuTopo).toMatch(/^#/)
        expect(paleta.toastFundo).toMatch(/^#/)
        expect(paleta.aceitarFundo).toMatch(/^#/)
        expect(paleta.vidroTinta).toMatch(/^rgba/)
      }
    }
  })

  it('vidro: cartão e folha a 26, barra a 22, com a tinta de cada tema', () => {
    expect(VIDRO.cartao.desfoque).toBe(26)
    expect(VIDRO.barra).toMatchObject({
      desfoque: 22,
      escuro: 'rgba(38,31,88,0.66)',
      claro: 'rgba(255,255,255,0.72)',
    })
    expect(VIDRO.folha).toMatchObject({
      desfoque: 26,
      escuro: 'rgba(34,27,82,0.80)',
      claro: 'rgba(250,248,255,0.90)',
    })
  })

  it('toast: sempre escuro com texto claro, "Desfazer" em #FFB59E', () => {
    expect(TOAST).toEqual({ texto: '#F7F4FF', textoSuave: '#C8C2EA', acao: '#FFB59E' })
  })
})

describe('formas, tipografia e medidas', () => {
  it('raios: cartão 26, vidro 28, folha 40; barra de abas de 72 com raio 36 (cápsula)', () => {
    expect(RAIO).toMatchObject({ cartao: 26, vidro: 28, folha: 40, barra: 36 })
    expect(BARRA_DE_ABAS.altura).toBe(72)
    expect(RAIO.barra).toBe(BARRA_DE_ABAS.altura / 2)
    expect(ALTURA.linhaAlta).toBe(72)
  })

  it('tipografia (D119): corpo 16/24, título do momento 29/33, contador 40/48 tabular', () => {
    expect(TIPO.corpo).toMatchObject({ tamanho: 16, altura: 24 })
    expect(TIPO.tituloMomento).toMatchObject({ tamanho: 29, altura: 33, peso: '600' })
    expect(TIPO.contador).toMatchObject({ tamanho: 40, altura: 48, tabular: true })
    expect(TIPO.tituloCartao).toMatchObject({ tamanho: 23, altura: 28 })
  })
})

describe('movimento (seção 9 da especificação)', () => {
  it('curvas novas: nasce e a da pílula', () => {
    expect(CURVAS.nasce).toEqual([0.16, 1, 0.3, 1])
    expect(CURVAS.pilula).toEqual([0.34, 1.3, 0.5, 1])
  })

  it('a cascata de entrada (D119) termina em 1040 ms: 8 passos de 55 mais 600', () => {
    const { cascata } = MOVIMENTO_DAS_TELAS
    expect(cascata.maximo * cascata.passo + cascata.duracao).toBe(1040)
    expect(cascata.deslocamento).toBe(18)
  })

  it('durações: aba 160 e 120, gota 480, pilha 350 e 300, folha 340 e 240, toast 200 e 160', () => {
    const m = MOVIMENTO_DAS_TELAS
    expect([m.abaDissolve, m.abaDissolveSai, m.gota.duracao]).toEqual([160, 120, 480])
    expect([m.pilhaIda, m.pilhaVolta, m.folhaIda, m.folhaVolta]).toEqual([350, 300, 340, 240])
    expect([m.toast.entra, m.toast.sai, m.sol.pose, m.sol.passoDoRaio]).toEqual([200, 160, 600, 40])
    expect(m.dissolver).toBe(120)
    expect(m.esqueleto).toMatchObject({ pulso: 1200, opacidadeMinima: 0.5, aparece: 160 })
  })

  it('Desfazer: 5 s (WCAG 2.2.1) e o anúncio fala os segundos', () => {
    expect(DESFAZER.segundos).toBe(5)
    expect(MOVIMENTO_DAS_TELAS.toast.contagem).toBe(DESFAZER.segundos * 1000)
    expect(DESFAZER.anuncio(5)).toBe('Desfazer disponível por 5 segundos')
  })

  it('deslizar: aceita além de 40%, revela além de 20%, nunca passa de 55% e 38%', () => {
    expect(DESLIZAR.limiarParaAceitar).toBe(0.4)
    expect(DESLIZAR.limiarParaRevelar).toBe(0.2)
    expect(DESLIZAR.maximoParaDireita).toBe(0.55)
    expect(DESLIZAR.maximoParaEsquerda).toBe(0.38)
    expect(DESLIZAR.aberturaDaEsquerda).toBe(0.34)
  })
})

describe('as cinco poses do sol e a luz de cada momento (seção 7)', () => {
  it('são cinco, na ordem: antes do amanhecer, nascendo, pleno, radiante, poente', () => {
    expect(POSES_DO_SOL_EM_ORDEM).toEqual(['escondido', 'nascendo', 'pleno', 'radiante', 'poente'])
    expect(Object.keys(POSES_DO_SOL)).toHaveLength(5)
  })

  it('a tabela da seção 7: translação do corpo, raios, halo e barras', () => {
    expect(POSES_DO_SOL.escondido).toMatchObject({
      corpoY: 215,
      raios: { opacidade: 0, escala: 0.55 },
      halo: { opacidade: 0.35 },
    })
    expect(POSES_DO_SOL.nascendo).toMatchObject({
      corpoY: 108,
      raios: { opacidade: 0, escala: 0.7 },
    })
    expect(POSES_DO_SOL.pleno).toMatchObject({ corpoY: 0, raios: { opacidade: 1, escala: 1 } })
    expect(POSES_DO_SOL.radiante).toMatchObject({
      raios: { escala: 1.14 },
      halo: { opacidade: 1, escala: 1.15 },
    })
    expect(POSES_DO_SOL.poente).toMatchObject({
      corpoY: 62,
      raios: { opacidade: 0.55, escala: 0.78 },
      barra1: 0.55,
      poente: true,
    })
    expect(SOL_POENTE.escuro.corpoBase).toBe('#D4508A')
    expect(SOL_POENTE.claro.corpoTopo).toBe('#D9650C')
  })

  it('cada momento tem uma pose, e o sol do céu sobe até "agora" e desce no "fim"', () => {
    expect(MOMENTOS_EM_ORDEM.map((m) => POSE_DO_MOMENTO[m])).toEqual([
      'escondido',
      'nascendo',
      'pleno',
      'radiante',
      'poente',
    ])
    // O sol do céu (D119) sobe até "agora" e desce no "fim".
    expect(MOMENTOS_EM_ORDEM.map((m) => SOL_POR_MOMENTO[m])).toEqual([0.12, 0.74, 0.88, 1, 0.12])
  })
})

describe('contraste do céu e do vidro (D119), nos dois temas', () => {
  for (const tema of TEMAS_TODOS) {
    it(`${tema}: todos os pares "D119" passam (4,5:1 texto, 3:1 componente)`, () => {
      const pares = paresObrigatorios(tema).filter((p) => p.nome.startsWith('D119'))
      expect(pares.length).toBeGreaterThanOrEqual(40)
      const falhas = pares
        .map((p) => ({ ...p, razao: Number(contraste(p.frente, p.fundo).toFixed(2)) }))
        .filter((p) => p.razao < p.minimo)
        .map((p) => `${p.nome}: ${p.razao} (mínimo ${p.minimo})`)
      expect(falhas).toEqual([])
    })
  }

  it('escuro: texto no vidro sobre o disco do sol tem 4,5:1 ou mais (a margem curta)', () => {
    const par = medir('escuro', 'D119: texto no vidro sobre o sol')
    expect(par.razao).toBeGreaterThanOrEqual(MINIMO.texto)
    // Margem curta de propósito: se este número cair, escureça a tinta do vidro ou o meio do sol.
    expect(par.razao).toBeLessThan(4.8)
  })

  it('a saudação direto sobre a aurora passa nos dois temas', () => {
    for (const tema of TEMAS_TODOS) {
      expect(medir(tema, 'D119: saudação sobre a aurora').razao).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('"Desfazer" no toast: 7,9:1 no escuro e 8,1:1 no claro', () => {
    expect(medir('escuro', 'Desfazer no toast').razao).toBeCloseTo(7.9, 1)
    expect(medir('claro', 'Desfazer no toast').razao).toBeCloseTo(8.13, 1)
  })

  it('o preenchimento da barra de progresso contra o trilho passa 3:1', () => {
    for (const tema of TEMAS_TODOS) {
      expect(medir(tema, 'progresso: primaria contra o trilho').razao).toBeGreaterThan(3)
    }
  })

  it('o fundo do deslizar leva texto legível sobre o aceitar e o recusar', () => {
    for (const tema of TEMAS_TODOS) {
      expect(medir(tema, 'texto sobre aceitarFundo').razao).toBeGreaterThanOrEqual(4.5)
      expect(medir(tema, 'erro sobre recusarFundo').razao).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('a aba sobre o botão coral que passa por baixo da barra ainda se lê', () => {
    for (const tema of TEMAS_TODOS) {
      expect(
        medir(tema, 'D119: textoSuave na barra sobre o botão coral').razao,
      ).toBeGreaterThanOrEqual(MINIMO.texto)
    }
  })
})
