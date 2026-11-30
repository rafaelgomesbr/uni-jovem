import { describe, expect, it } from 'vitest'
import {
  ACOES_QUE_VALEM_EM_SO_CONSULTA,
  acaoDeLeitura,
  MATRIZ,
  valeEmSoConsulta,
  type Acao,
  type Recurso,
} from '../src/index.ts'

/** "Só para consulta" (ADR 0011): a fonte única do que continua valendo. */

const todas = Object.entries(MATRIZ).flatMap(([recurso, acoes]) =>
  Object.keys(acoes).map((acao) => [recurso as Recurso, acao] as const),
)

describe('o que vale em só consulta', () => {
  it('cada ação da lista existe na matriz e vale; nenhuma é repetida', () => {
    expect(new Set(ACOES_QUE_VALEM_EM_SO_CONSULTA).size).toBe(ACOES_QUE_VALEM_EM_SO_CONSULTA.length)
    for (const item of ACOES_QUE_VALEM_EM_SO_CONSULTA) {
      const [recurso, acao] = item.split('.') as [Recurso, string]
      expect(MATRIZ[recurso], item).toBeDefined()
      expect(Object.keys(MATRIZ[recurso]), item).toContain(acao)
      expect(valeEmSoConsulta(recurso, acao as Acao<Recurso>), item).toBe(true)
    }
  })

  it('traz os direitos que não dependem de pagamento', () => {
    expect([...ACOES_QUE_VALEM_EM_SO_CONSULTA].sort()).toEqual(
      [
        'vinculo.sair',
        'comunidade.aceitar_termo_do_admin',
        'comunidade.excluir',
        'comunidade.desfazer_exclusao',
        'exportacao.sem_contatos',
        'exportacao.com_contatos',
        'exportacao.baixar',
        'denuncia.criar',
        'denuncia.resolver',
        'bloqueio.criar',
        'bloqueio.desfazer',
        'pedido_oracao.excluir',
        'pedido_oracao.mudar_visibilidade',
        'ministerio.sair',
        'notificacao.configurar_proprias',
      ].sort(),
    )
  })

  it('leitura nunca é recusada; escrita fora da lista é', () => {
    for (const [recurso, acao] of todas) {
      const esperado =
        acaoDeLeitura(acao) ||
        (ACOES_QUE_VALEM_EM_SO_CONSULTA as readonly string[]).includes(`${recurso}.${acao}`)
      expect(valeEmSoConsulta(recurso, acao as Acao<Recurso>), `${recurso}.${acao}`).toBe(esperado)
    }
    expect(valeEmSoConsulta('evento', 'ler')).toBe(true)
    expect(valeEmSoConsulta('interesse', 'ler')).toBe(true)
    expect(valeEmSoConsulta('resumo', 'ver')).toBe(true)
    expect(valeEmSoConsulta('ao_vivo', 'acompanhar')).toBe(true)
    expect(valeEmSoConsulta('evento', 'criar')).toBe(false)
    expect(valeEmSoConsulta('pedido_oracao', 'editar')).toBe(false)
    expect(valeEmSoConsulta('comunidade', 'ver_codigo')).toBe(false)
  })
})
