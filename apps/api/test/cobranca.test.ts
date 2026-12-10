import { describe, expect, it } from 'vitest'
import { linhaSobreACobranca } from '../src/cli/tarefas-diarias.ts'
import { avisoDeAtraso, faltasDaConfiguracao, textoDoAviso } from '../src/cobranca/ciclo.ts'
import { carregarConfig } from '../src/config.ts'
import { caminhoSemConsulta } from '../src/log.ts'
import { envDeTeste } from './apoio/config.ts'
import { gatewaySimulado, segredoConfere, CABECALHO_DO_SEGREDO } from '../src/cobranca/simulado.ts'
import {
  emReais,
  PISO_MENSAL_EM_CENTAVOS,
  PRECOS,
  valorDaCobranca,
} from '../src/cobranca/precos.ts'

/** Assinatura por igreja (ADR 0011): tabela de preços, avisos e o gateway simulado, sem banco. */

describe('tabela de preços (estudo de cobrança, seção 4)', () => {
  const dia = new Date('2027-03-10T12:00:00Z')
  const normal = { fundador: false, precoTravadoAte: null }

  it('Igreja R$ 149 ou R$ 1.490; Congregação R$ 119 ou R$ 1.200', () => {
    expect(valorDaCobranca({ plano: 'igreja', ciclo: 'mensal', ...normal }, dia)).toBe(149_00)
    expect(valorDaCobranca({ plano: 'igreja', ciclo: 'anual', ...normal }, dia)).toBe(1_490_00)
    expect(valorDaCobranca({ plano: 'congregacao', ciclo: 'mensal', ...normal }, dia)).toBe(119_00)
    expect(valorDaCobranca({ plano: 'congregacao', ciclo: 'anual', ...normal }, dia)).toBe(1_200_00)
  })

  it('fundador R$ 100 ou R$ 1.200 até o último dia travado (inclusive); depois, o do plano', () => {
    for (const plano of ['igreja', 'congregacao'] as const) {
      const f = { plano, fundador: true, precoTravadoAte: '2027-03-10' }
      expect(valorDaCobranca({ ...f, ciclo: 'mensal' }, dia)).toBe(100_00)
      expect(valorDaCobranca({ ...f, ciclo: 'anual' }, dia)).toBe(1_200_00)
      // Sem data: a cobrança ainda não ligou, o preço ainda não começou a contar.
      expect(valorDaCobranca({ ...f, ciclo: 'mensal', precoTravadoAte: null }, dia)).toBe(100_00)
    }
    const vencido = { plano: 'igreja' as const, fundador: true, precoTravadoAte: '2027-03-09' }
    expect(valorDaCobranca({ ...vencido, ciclo: 'mensal' }, dia)).toBe(149_00)
    // O dia é o de Brasília: 02:00 UTC do dia 11 ainda é dia 10 lá.
    const madrugada = new Date('2027-03-11T02:00:00Z')
    expect(
      valorDaCobranca({ ...vencido, precoTravadoAte: '2027-03-10', ciclo: 'mensal' }, madrugada),
    ).toBe(100_00)
  })

  it('nenhuma linha fica abaixo do piso de R$ 100 por mês (D90)', () => {
    for (const linha of Object.values(PRECOS)) {
      expect(linha.mensal).toBeGreaterThanOrEqual(PISO_MENSAL_EM_CENTAVOS)
      expect(linha.anual / 12).toBeGreaterThanOrEqual(PISO_MENSAL_EM_CENTAVOS)
    }
  })

  it('valor em reais para o e-mail', () => {
    expect(emReais(1_490_00)).toBe('R$ 1.490,00')
  })
})

describe('avisos de atraso', () => {
  it('dia 1, 7 e 14 depois do vencimento', () => {
    expect(avisoDeAtraso(0)).toBeNull()
    expect(avisoDeAtraso(1)).toBe('atraso_1')
    expect(avisoDeAtraso(6)).toBe('atraso_1')
    expect(avisoDeAtraso(7)).toBe('atraso_7')
    expect(avisoDeAtraso(14)).toBe('atraso_14')
    expect(avisoDeAtraso(30)).toBe('atraso_14')
  })

  it('os textos levam valor e link, sem travessão', () => {
    const c = {
      id: 'c',
      comunidade_id: 'm',
      nome: 'Igreja Central',
      valor_centavos: 149_00,
      vencimento: new Date('2027-01-10T12:00:00Z'),
      link: 'http://localhost/pagar/abc',
      plano: 'igreja' as const,
      ciclo: 'mensal' as const,
      tolerancia_ate: new Date('2027-01-25T12:00:00Z'),
    }
    for (const tipo of ['criada', 'atraso_1', 'atraso_7', 'atraso_14', 'so_leitura'] as const) {
      const t = textoDoAviso(tipo, c)
      expect(t.corpo).toContain('R$ 149,00')
      expect(t.corpo).toContain(c.link)
      expect(`${t.assunto}${t.corpo}`).not.toMatch(/[–—]/)
    }
  })
})

describe('gateway simulado', () => {
  const base = { urlPublica: 'http://localhost:8081', segredoDoAviso: 's'.repeat(40) }

  it('link com token de 128 bits, que não é o id externo', async () => {
    const g = gatewaySimulado({ ...base, ambiente: 'desenvolvimento' })
    const c = await g.criarCobranca({
      comunidadeId: 'x',
      nomeDaComunidade: 'X',
      valorEmCentavos: 100,
      ciclo: 'mensal',
      vencimento: new Date(),
      chaveDeIdempotencia: 'k',
    })
    expect(c.link).toMatch(/^http:\/\/localhost:8081\/pagar\/[A-Za-z0-9_-]{22}$/)
    expect(c.link).not.toContain(c.idExterno)
    expect(c.tokenHash).toHaveLength(32)
  })

  it('confere o segredo; recusa errado, ausente, corpo inválido e qualquer aviso em produção', () => {
    const corpo = { id: 'a', tipo: 'pagamento_confirmado', cobranca: 'sim_1' }
    const g = gatewaySimulado({ ...base, ambiente: 'desenvolvimento' })
    expect(g.conferirAviso({ [CABECALHO_DO_SEGREDO]: base.segredoDoAviso }, corpo)).toEqual({
      idExterno: 'a',
      tipo: 'pagamento_confirmado',
      cobrancaIdExterno: 'sim_1',
    })
    expect(g.conferirAviso({ [CABECALHO_DO_SEGREDO]: 'errado' }, corpo)).toBeNull()
    expect(g.conferirAviso({}, corpo)).toBeNull()
    expect(g.conferirAviso({ [CABECALHO_DO_SEGREDO]: base.segredoDoAviso }, { id: 1 })).toBeNull()
    const semSegredo = gatewaySimulado({
      ...base,
      segredoDoAviso: undefined,
      ambiente: 'desenvolvimento',
    })
    expect(semSegredo.conferirAviso({ [CABECALHO_DO_SEGREDO]: '' }, corpo)).toBeNull()
    const prod = gatewaySimulado({ ...base, ambiente: 'producao' })
    expect(prod.conferirAviso({ [CABECALHO_DO_SEGREDO]: base.segredoDoAviso }, corpo)).toBeNull()
  })

  it('comparação de segredo', () => {
    expect(segredoConfere('abc', 'abc')).toBe(true)
    expect(segredoConfere('abc', 'abd')).toBe(false)
    expect(segredoConfere(undefined, 'abc')).toBe(false)
    expect(segredoConfere('abc', undefined)).toBe(false)
  })
})

describe('registro técnico e configuração', () => {
  it('o token do link de pagamento não entra no caminho registrado', () => {
    const token = 'AbCdEfGhIjKlMnOpQrStUv'
    expect(caminhoSemConsulta(`/pagar/${token}`)).toBe('/pagar/[token]')
    expect(caminhoSemConsulta(`/pagar/${token}?x=1`)).toBe('/pagar/[token]')
    // A página do gateway real (`/assinatura/:token`) usa o mesmo tipo de token.
    expect(caminhoSemConsulta(`/assinatura/${token}`)).toBe('/assinatura/[token]')
    expect(caminhoSemConsulta(`/assinatura/${token}?trocar=1`)).toBe('/assinatura/[token]')
    expect(caminhoSemConsulta('/api/v1/gateway/aviso')).toBe('/api/v1/gateway/aviso')
  })

  it('GATEWAY_AVISO_SEGREDO e SUPORTE_EMAIL vazios valem como ausentes: a API sobe', () => {
    const c = carregarConfig(envDeTeste({ GATEWAY_AVISO_SEGREDO: '', SUPORTE_EMAIL: ' ' }))
    expect(c.GATEWAY_AVISO_SEGREDO).toBeUndefined()
    expect(c.SUPORTE_EMAIL).toBeUndefined()
    // Preenchido, a regra de sempre: curto demais derruba, com o nome e sem o valor.
    expect(() => carregarConfig(envDeTeste({ GATEWAY_AVISO_SEGREDO: 'curto' }))).toThrow(
      /GATEWAY_AVISO_SEGREDO precisa de pelo menos 32/,
    )
  })

  it('a tarefa diária diz o que falta quando a cobrança está ligada (sem valores)', () => {
    const config = carregarConfig(envDeTeste())
    const correio = { modo: 'desligado' as const, enviar: async () => undefined }
    expect(faltasDaConfiguracao({ config, correio })).toEqual([
      'GATEWAY_AVISO_SEGREDO',
      'EMAIL_MODO',
    ])
    expect(linhaSobreACobranca({ ligada: false }, [])).toBeNull()
    expect(linhaSobreACobranca({ ligada: true, cobrancas_criadas: 0 }, [])).toBeNull()
    expect(
      linhaSobreACobranca(
        { ligada: true, erro: 'configuracao_incompleta', faltas: ['GATEWAY_AVISO_SEGREDO'] },
        [],
      ),
    ).toBe('Cobrança ligada, mas o ciclo não rodou: falta GATEWAY_AVISO_SEGREDO no .env.')
    expect(
      linhaSobreACobranca({ ligada: true, erro: 'sem_configuracao' }, [
        'JWT_SEGREDO é obrigatório',
      ]),
    ).toContain('JWT_SEGREDO é obrigatório')
  })
})
