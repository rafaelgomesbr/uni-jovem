import { describe, expect, it } from 'vitest'
import {
  calcularHorarios,
  duracaoTotal,
  ehModeloEmbutido,
  MODELO_CULTO,
  MODELO_SABADO_PADRAO,
  MODELOS_EMBUTIDOS,
  podeMudarStatus,
} from '../src/index.ts'

describe('programação', () => {
  it('o Sábado padrão tem as 7 etapas do pedido e soma uma hora', () => {
    expect(MODELO_SABADO_PADRAO.etapas.map((e) => e.titulo)).toEqual([
      'Boas-vindas',
      'Louvor',
      'Oração intercessora',
      'Dinâmica',
      'Estudo da lição',
      'Brinde',
      'Encerramento',
    ])
    expect(duracaoTotal(MODELO_SABADO_PADRAO.etapas)).toBe(60)
  })

  it('os modelos do app são poucos, de chave única, com etapas e até uma hora (D81)', () => {
    expect(MODELOS_EMBUTIDOS.map((m) => m.chave)).toEqual([
      'sabado_padrao',
      'reuniao_curta',
      'so_louvor',
      'culto',
      'ensaio',
      'acao_social',
    ])
    expect(new Set(MODELOS_EMBUTIDOS.map((m) => m.nome)).size).toBe(MODELOS_EMBUTIDOS.length)
    for (const m of MODELOS_EMBUTIDOS) {
      expect(m.etapas.length).toBeGreaterThan(0)
      // Só o culto (D105) e a ação social (D130) passam de uma hora.
      const teto = m.chave === 'culto' ? 90 : m.chave === 'acao_social' ? 120 : 60
      expect(duracaoTotal(m.etapas)).toBeLessThanOrEqual(teto)
    }
    expect(ehModeloEmbutido('so_louvor')).toBe(true)
    expect(ehModeloEmbutido('inexistente')).toBe(false)
  })

  it('o Culto segue a doxologia real: das 10:40 à oração final das 12:00 (D105)', () => {
    expect(MODELO_CULTO.etapas.map((e) => e.titulo)).toEqual([
      'Anúncios',
      'Adoração infantil',
      'Dízimos e ofertas',
      'Louvor',
      'Oração intercessora',
      'Sermão',
      'Oração final',
    ])
    const inicio = new Date('2026-12-05T13:40:00.000Z') // 10:40 em Brasília
    const horas = calcularHorarios(inicio, MODELO_CULTO.etapas).map((h) =>
      h.inicio.toISOString().slice(11, 16),
    )
    // 10:40, 10:45, 10:55, 11:10, 11:28, 11:30 e 12:00, como na doxologia que a igreja mandou.
    expect(horas).toEqual(['13:40', '13:45', '13:55', '14:10', '14:28', '14:30', '15:00'])
    expect(duracaoTotal(MODELO_CULTO.etapas)).toBe(85)
  })

  it('horários em sequência a partir do início', () => {
    const inicio = new Date('2026-11-21T19:00:00.000Z')
    const h = calcularHorarios(inicio, [{ duracaoMin: 5 }, { duracaoMin: 15 }])
    expect(h.map((x) => [x.inicio.toISOString(), x.fim.toISOString()])).toEqual([
      ['2026-11-21T19:00:00.000Z', '2026-11-21T19:05:00.000Z'],
      ['2026-11-21T19:05:00.000Z', '2026-11-21T19:20:00.000Z'],
    ])
  })

  it('transições de status', () => {
    expect(podeMudarStatus('rascunho', 'publicado')).toBe(true)
    expect(podeMudarStatus('rascunho', 'cancelado')).toBe(false)
    expect(podeMudarStatus('cancelado', 'publicado')).toBe(false)
    expect(podeMudarStatus('adiado', 'publicado')).toBe(true)
  })
})
