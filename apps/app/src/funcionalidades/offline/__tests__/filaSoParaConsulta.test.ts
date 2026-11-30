import { criarDeposito } from '@/funcionalidades/offline/deposito'
import { enviarFila, registrarAcao } from '@/funcionalidades/offline/fila'
import type { ClienteDaApi } from '@/servicos/api'
import { MENSAGEM_SO_PARA_CONSULTA } from '@/servicos/contratoDaAssinatura'
import { ErroDaApi } from '@/servicos/erros'
import { aoFicarSoParaConsulta } from '@/servicos/sinalDeSoConsulta'
import { EVENTO_ID, limparAparelho, MEU_VINCULO } from '@/testes/offline'

const CONTA = 'conta-eu'
const COMUNIDADE = '11111111-1111-4111-8111-111111111111'

async function particao() {
  return criarDeposito().criar({
    contaId: CONTA,
    comunidadeId: COMUNIDADE,
    vinculoId: MEU_VINCULO,
    validadeDias: 7,
  })
}

const concluir = (tarefaId: string) =>
  ({
    tipo: 'tarefa.concluir',
    dados: { tarefaId, concluida: true },
    eventoId: EVENTO_ID,
    descricao: `Concluir a tarefa ${tarefaId}`,
  }) as const

beforeEach(limparAparelho)

describe('fila offline numa comunidade só para consulta (ADR 0011)', () => {
  test('409 no lote: tudo fica recusado com a frase do app, o contexto é relido e nada volta sozinho', async () => {
    const p = await particao()
    await registrarAcao(p, concluir('tar-1'))
    await registrarAcao(p, concluir('tar-2'))
    const post = jest.fn(async () => {
      throw new ErroDaApi(409, 'comunidade_so_leitura', MENSAGEM_SO_PARA_CONSULTA)
    })
    const cliente = { post } as unknown as Pick<ClienteDaApi, 'post'>
    const relidas: (string | null)[] = []
    const parar = aoFicarSoParaConsulta((id) => relidas.push(id))

    const resumo = await enviarFila(p, cliente)
    expect(resumo.rejeitadas).toBe(2)
    expect(relidas).toEqual([COMUNIDADE])
    const ops = await p.operacoes()
    expect(ops.map((o) => o.estado)).toEqual(['rejeitada', 'rejeitada'])
    expect(ops.every((o) => o.mensagem === MENSAGEM_SO_PARA_CONSULTA)).toBe(true)
    expect(ops.every((o) => o.motivo === 'comunidade_so_leitura')).toBe(true)

    // A sincronização seguinte não envia de novo (sem laço de tentativas).
    await enviarFila(p, cliente)
    expect(post).toHaveBeenCalledTimes(1)
    parar()
  })

  test('recusa por operação com o motivo comunidade_so_leitura: a frase do app e a releitura', async () => {
    const p = await particao()
    await registrarAcao(p, concluir('tar-1'))
    const [op] = await p.operacoes()
    const post = jest.fn(async () => ({
      resultados: [
        {
          chave: op!.chave,
          status: 'rejeitada',
          motivo: 'comunidade_so_leitura',
          mensagem: 'Texto do servidor.',
        },
      ],
      servidorEm: new Date().toISOString(),
    }))
    const relidas: (string | null)[] = []
    const parar = aoFicarSoParaConsulta((id) => relidas.push(id))

    const resumo = await enviarFila(p, { post } as unknown as Pick<ClienteDaApi, 'post'>)
    expect(resumo.rejeitadas).toBe(1)
    expect(relidas).toEqual([COMUNIDADE])
    const [depois] = await p.operacoes()
    expect(depois?.estado).toBe('rejeitada')
    expect(depois?.mensagem).toBe(MENSAGEM_SO_PARA_CONSULTA)
    parar()
  })
})
