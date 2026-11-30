import { useQuery } from '@tanstack/react-query'
import { act } from '@testing-library/react-native'
import { Text } from 'react-native'

import { api } from '@/servicos/api'
import { BASE, pedidosPara, renderizarTela, screen } from '@/testes/telas'

import { AtualizacaoAutomatica, INTERVALO_DA_ATUALIZACAO_MS } from '../AtualizacaoAutomatica'

/** Uma tela aberta qualquer: mostra quantas vezes a lista veio do servidor. */
function Sonda() {
  const lista = useQuery({
    queryKey: ['comunidade', 'sonda'],
    queryFn: () => api.get<{ versao: number }>(`${BASE}/sonda`),
    staleTime: Infinity,
  })
  return (
    <>
      <AtualizacaoAutomatica />
      <Text>{`versão ${lista.data?.versao ?? 0}`}</Text>
    </>
  )
}

async function passar(ms: number) {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(ms)
  })
}

describe('atualização automática', () => {
  beforeEach(() => {
    jest.useFakeTimers({ advanceTimers: true })
  })
  afterEach(() => {
    jest.useRealTimers()
  })

  test('outra pessoa mudou algo na comunidade: a tela aberta se atualiza sozinha', async () => {
    let versao = 1
    let mudou = false
    const { servidor } = await renderizarTela(<Sonda />, {
      papel: 'admin',
      rotas: {
        [`GET ${BASE}/sonda`]: () => ({ status: 200, corpo: { versao } }),
        [`GET ${BASE}/sync/ponto`]: () => ({ status: 200, corpo: { cursor: '10:0' } }),
        [`GET ${BASE}/sync/mudancas`]: () => ({
          status: 200,
          corpo: mudou
            ? { recomecar: false, mudancas: [{ tabela: 'interesses' }], cursor: '12:0' }
            : { recomecar: false, mudancas: [], cursor: '10:0' },
        }),
      },
    })
    expect(await screen.findByText('versão 1')).toBeOnTheScreen()
    await passar(INTERVALO_DA_ATUALIZACAO_MS)
    // Sem mudança: nada é relido.
    expect(pedidosPara(servidor, 'GET', `${BASE}/sonda`)).toHaveLength(1)

    versao = 2
    mudou = true
    await passar(INTERVALO_DA_ATUALIZACAO_MS)
    expect(await screen.findByText('versão 2')).toBeOnTheScreen()
    // Continua de onde parou: o cursor novo vai no pedido seguinte.
    mudou = false
    await passar(INTERVALO_DA_ATUALIZACAO_MS)
    const ultimo = pedidosPara(servidor, 'GET', `${BASE}/sync/mudancas`).at(-1)!
    expect(ultimo.url).toContain('cursor=12%3A0')
  })

  test('sem rede ou com erro do servidor: a tela continua como está e tenta de novo depois', async () => {
    let falhar = true
    const { servidor } = await renderizarTela(<Sonda />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/sonda`]: () => ({ status: 200, corpo: { versao: 1 } }),
        [`GET ${BASE}/sync/ponto`]: () =>
          falhar
            ? { status: 503, corpo: { erro: 'indisponivel', mensagem: 'Fora do ar.' } }
            : { status: 200, corpo: { cursor: '5:0' } },
        [`GET ${BASE}/sync/mudancas`]: () => ({
          status: 200,
          corpo: { recomecar: false, mudancas: [], cursor: '5:0' },
        }),
      },
    })
    expect(await screen.findByText('versão 1')).toBeOnTheScreen()
    await passar(INTERVALO_DA_ATUALIZACAO_MS)
    falhar = false
    await passar(INTERVALO_DA_ATUALIZACAO_MS * 2)
    expect(pedidosPara(servidor, 'GET', `${BASE}/sync/mudancas`).length).toBeGreaterThan(0)
    expect(screen.getByText('versão 1')).toBeOnTheScreen()
  })

  test('liderança tirada ou dada (ministerio_participantes): a sessão e a comunidade são relidas (M7)', async () => {
    let mudou = false
    const { servidor } = await renderizarTela(<Sonda />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/sonda`]: () => ({ status: 200, corpo: { versao: 1 } }),
        [`GET ${BASE}/sync/ponto`]: () => ({ status: 200, corpo: { cursor: '10:0' } }),
        [`GET ${BASE}/sync/mudancas`]: () => ({
          status: 200,
          corpo: mudou
            ? {
                recomecar: false,
                mudancas: [{ tabela: 'ministerio_participantes' }],
                cursor: '11:0',
              }
            : { recomecar: false, mudancas: [], cursor: '10:0' },
        }),
      },
    })
    expect(await screen.findByText('versão 1')).toBeOnTheScreen()
    await passar(INTERVALO_DA_ATUALIZACAO_MS)
    const antes = pedidosPara(servidor, 'GET', '/api/v1/eu').length
    mudou = true
    await passar(INTERVALO_DA_ATUALIZACAO_MS)
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10)
    })
    expect(pedidosPara(servidor, 'GET', '/api/v1/eu').length).toBeGreaterThan(antes)
  })
})
