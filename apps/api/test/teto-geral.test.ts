import { describe, expect, it } from 'vitest'
import { carregarConfig } from '../src/config.ts'
import { criarServidor } from '../src/servidor.ts'
import { envDeTeste } from './apoio/config.ts'

/**
 * Teto geral por IP (D109): uma enxurrada vinda de um endereço para em 429 antes de chegar a
 * qualquer rota, sem atrapalhar os outros endereços nem a rota de saúde.
 */

const TETO = 60

/** Sem banco: basta um endereço que a API responde 404 para ver quem passou do teto. */
const ROTA = '/api/v1/nao-existe'

function servidor() {
  return criarServidor(carregarConfig(envDeTeste({ TETO_POR_IP_POR_MINUTO: String(TETO) })))
}

describe('teto geral por IP', () => {
  it('passou do teto no minuto: 429 em português, com Retry-After, em qualquer rota', async () => {
    const app = servidor()
    const de = { remoteAddress: '203.0.113.7' }
    for (let i = 0; i < TETO; i++) {
      const r = await app.inject({ method: 'GET', url: ROTA, ...de })
      expect(r.statusCode, `pedido ${i + 1}`).toBe(404)
    }
    for (const url of [ROTA, '/', '/api/v1/eu', '/robots.txt']) {
      const r = await app.inject({ method: 'GET', url, ...de })
      expect(r.statusCode, url).toBe(429)
      expect(r.json(), url).toEqual({
        erro: 'muitas_tentativas',
        mensagem: 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
      })
      const espera = Number(r.headers['retry-after'])
      expect(espera, url).toBeGreaterThan(0)
      expect(espera, url).toBeLessThanOrEqual(60)
    }
  })

  it('outro endereço não paga pela enxurrada, e a rota de saúde nunca é barrada', async () => {
    const app = servidor()
    for (let i = 0; i < TETO + 5; i++) {
      await app.inject({ method: 'GET', url: ROTA, remoteAddress: '203.0.113.7' })
    }
    const vizinho = await app.inject({
      method: 'GET',
      url: ROTA,
      remoteAddress: '203.0.113.8',
    })
    expect(vizinho.statusCode).toBe(404)
    const saude = await app.inject({
      method: 'GET',
      url: '/api/saude',
      remoteAddress: '203.0.113.7',
    })
    expect(saude.statusCode).toBe(200)
  })

  it('no IPv6, trocar de endereço dentro da mesma rede não zera a conta', async () => {
    const app = servidor()
    for (let i = 0; i < TETO; i++) {
      await app.inject({
        method: 'GET',
        url: ROTA,
        remoteAddress: `2001:db8:1:${i.toString(16)}::1`,
      })
    }
    const mesmaRede = await app.inject({
      method: 'GET',
      url: ROTA,
      remoteAddress: '2001:db8:1:ffff::9',
    })
    expect(mesmaRede.statusCode).toBe(429)
    const outraRede = await app.inject({
      method: 'GET',
      url: ROTA,
      remoteAddress: '2001:db8:2::1',
    })
    expect(outraRede.statusCode).toBe(404)
  })

  it('o padrão é alto o bastante para uma igreja inteira no mesmo Wi-Fi', () => {
    expect(carregarConfig(envDeTeste()).TETO_POR_IP_POR_MINUTO).toBe(3000)
  })
})
