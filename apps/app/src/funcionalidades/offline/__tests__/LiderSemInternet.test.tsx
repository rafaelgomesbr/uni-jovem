import { onlineManager } from '@tanstack/react-query'
import { screen } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'

import { DetalheDoEvento } from '@/funcionalidades/eventos/DetalheDoEvento'
import { criarDeposito } from '@/funcionalidades/offline/deposito'
import { ProvedorOffline } from '@/funcionalidades/offline/ProvedorOffline'
import {
  guardarPacote,
  mudouALideranca,
  sincronizarParticao,
} from '@/funcionalidades/offline/sincronizador'
import type { PacoteOffline } from '@/funcionalidades/offline/tipos'
import { permissaoDoPacote } from '@/funcionalidades/offline/vistaLocal'
import { EVENTO_ID } from '@/testes/fixturas'
import {
  limparAparelho,
  MEU_VINCULO,
  pacoteDeTeste,
  servidorDeSincronizacao,
} from '@/testes/offline'
import { COMUNIDADE, renderizarTela } from '@/testes/telas'

/**
 * O líder do ministério sem internet (ADR 0010, E2, M7): a cópia do encontro do ministério dele
 * abre com o que tem quem organiza (conduzir o ao vivo, marcar o item de outra pessoa); a de outro
 * ministério, não. E a sincronização avisa quando a liderança pode ter mudado.
 */

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
  },
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
}))

const CONTA = 'conta-eu'

function pacoteDoMinisterio(ministerioId: string | null, possoOrganizar?: boolean): PacoteOffline {
  const base = pacoteDeTeste()
  return {
    ...base,
    evento: {
      ...base.evento,
      status: 'publicado',
      ministerioId,
      ...(possoOrganizar !== undefined ? { possoOrganizar } : {}),
    },
  }
}

beforeEach(() => {
  limparAparelho()
  onlineManager.setOnline(true)
  jest.mocked(useLocalSearchParams).mockReturnValue({ eventoId: EVENTO_ID })
})
afterAll(() => onlineManager.setOnline(true))

describe('permissaoDoPacote', () => {
  test('lê o ministério (com id ou objeto) e o possoOrganizar; pacote antigo cai no papel', () => {
    expect(permissaoDoPacote(pacoteDoMinisterio('m1', true))).toEqual({
      ministerio: { id: 'm1' },
      possoOrganizar: true,
    })
    expect(permissaoDoPacote(pacoteDoMinisterio(null))).toEqual({ ministerio: null })
    const comObjeto = pacoteDeTeste()
    comObjeto.evento.ministerio = { id: 'm2', nome: 'Recepção' }
    expect(permissaoDoPacote(comObjeto)).toEqual({ ministerio: { id: 'm2' } })
    const noAlto = { ...pacoteDoMinisterio('m1'), possoOrganizar: false }
    expect(permissaoDoPacote(noAlto)).toEqual({ ministerio: { id: 'm1' }, possoOrganizar: false })
    expect(permissaoDoPacote(pacoteDeTeste())).toBeNull()
  })
})

describe('a cópia do encontro, sem internet', () => {
  async function abrirSemRede(pacote: PacoteOffline, liderDe: string) {
    const deposito = criarDeposito()
    const p = await deposito.criar({
      contaId: CONTA,
      comunidadeId: COMUNIDADE,
      vinculoId: MEU_VINCULO,
      validadeDias: 7,
    })
    await guardarPacote(p, pacote)
    onlineManager.setOnline(false)
    await renderizarTela(
      <ProvedorOffline deposito={deposito}>
        <DetalheDoEvento comunidadeId={COMUNIDADE} eventoId={EVENTO_ID} />
      </ProvedorOffline>,
      { papel: 'membro', ministerios: [{ id: liderDe, nome: 'Música', funcao: 'lider' }] },
    )
    expect(await screen.findByText('Sem conexão: cópia deste aparelho')).toBeOnTheScreen()
  }

  test('o líder do ministério do encontro conduz o ao vivo, como quem organiza (E2)', async () => {
    await abrirSemRede(pacoteDoMinisterio('m1', true), 'm1')
    expect(
      screen.getByRole('button', { name: 'Conduzir ao vivo (só neste aparelho)' }),
    ).toBeOnTheScreen()
  })

  test('mesmo sem o possoOrganizar, a liderança da sessão vale para o ministério do encontro', async () => {
    await abrirSemRede(pacoteDoMinisterio('m1'), 'm1')
    expect(
      screen.getByRole('button', { name: 'Conduzir ao vivo (só neste aparelho)' }),
    ).toBeOnTheScreen()
  })

  test('o líder de outro ministério vê o andamento, como membro', async () => {
    await abrirSemRede(pacoteDoMinisterio('m1', false), 'm2')
    expect(screen.getByRole('button', { name: 'Ver o andamento guardado' })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Conduzir ao vivo/ })).toBeNull()
  })

  test('encontro Geral: o líder não conduz', async () => {
    await abrirSemRede(pacoteDoMinisterio(null), 'm1')
    expect(screen.getByRole('button', { name: 'Ver o andamento guardado' })).toBeOnTheScreen()
  })
})

describe('liderança que muda, vista pela sincronização (M7)', () => {
  test('mudança em ministerio_participantes acende o aviso; outras tabelas, não', async () => {
    expect(mudouALideranca([{ tabela: 'ministerio_participantes' }])).toBe(true)
    expect(mudouALideranca([{ tabela: 'eventos' }, { tabela: 'tarefas' }])).toBe(false)

    const deposito = criarDeposito()
    const p = await deposito.criar({
      contaId: CONTA,
      comunidadeId: COMUNIDADE,
      vinculoId: MEU_VINCULO,
      validadeDias: 7,
    })
    await guardarPacote(p, pacoteDeTeste())
    const servidor = servidorDeSincronizacao({
      mudancas: () => ({
        recomecar: false,
        mudancas: [
          { tabela: 'ministerio_participantes', id: 'x', operacao: 'delete', momento: '' },
        ],
        cursor: '2000:0',
        temMais: false,
      }),
    })
    expect((await sincronizarParticao(p, servidor.cliente)).liderancaMudou).toBe(true)

    const semNada = servidorDeSincronizacao()
    expect((await sincronizarParticao(p, semNada.cliente)).liderancaMudou).toBe(false)
  })
})
