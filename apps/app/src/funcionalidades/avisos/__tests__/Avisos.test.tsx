import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { onlineManager } from '@tanstack/react-query'
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router'
import { Alert } from 'react-native'

import { BASE, pedidosPara, renderizarTela } from '@/testes/telas'
import { reiniciarAcordeoesDaSessao } from '@/ui/Acordeao'
import { mostrarToast } from '@/ui/Toast'
import {
  confirmarAgora,
  desfazerAgora,
  haDesfazerPendente,
  mostrarDesfazer,
} from '@/ui/ToastComDesfazer'

import { avisosPorMes, diaDoAviso, etiquetaDoAviso, TelaAvisos } from '../TelaAvisos'
import { TelaAviso } from '../TelaAviso'
import { pessoasDoAviso, TelaNovoAviso, TODA_A_COMUNIDADE } from '../TelaNovoAviso'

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
jest.mock('@/ui/Toast', () => ({
  ...jest.requireActual('@/ui/Toast'),
  mostrarToast: jest.fn(),
}))
// O Desfazer é de verdade (5 s, `confirmarAgora`, `desfazerAgora`); o espião só lê o pedido.
jest.mock('@/ui/ToastComDesfazer', () => {
  const real = jest.requireActual('@/ui/ToastComDesfazer')
  return { ...real, mostrarDesfazer: jest.fn(real.mostrarDesfazer) }
})

const DOIS_DIAS = 2 * 24 * 60 * 60 * 1000

const AVISO = {
  id: '88888888-8888-4888-8888-000000000001',
  titulo: 'Ensaio na sexta',
  texto: 'Quem toca, chegue às 19:00.',
  estado: 'publicado',
  fixado: false,
  publicadoEm: new Date(Date.now() - DOIS_DIAS).toISOString(),
  visivelAte: null,
  criadoEm: '2026-11-12T12:00:00.000Z',
  atualizadoEm: '2026-11-12T12:00:00.000Z',
  versao: 4,
  autorNome: 'Ana Souza',
}

const RASCUNHO = {
  ...AVISO,
  id: '88888888-8888-4888-8888-000000000002',
  titulo: 'Retiro de março',
  estado: 'rascunho',
  publicadoEm: null,
}

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarAcordeoesDaSessao()
  onlineManager.setOnline(true)
  jest.mocked(useLocalSearchParams).mockReturnValue({})
})

afterEach(() => {
  // Nenhuma espera de Desfazer vaza de um teste para o outro.
  if (haDesfazerPendente()) desfazerAgora()
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('lista de avisos (versão C): por mês, com a quem foi', () => {
  test('agrupa por mês; diz "Fixado", "Para todos" ou "Só para a Música", o dia e quem escreveu', async () => {
    jest.useFakeTimers({
      now: new Date('2026-12-14T15:00:00Z'),
      doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'],
    })
    await renderizarTela(<TelaAvisos />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/avisos`]: () => ({
          status: 200,
          corpo: {
            avisos: [
              {
                ...AVISO,
                id: 'a1',
                titulo: 'Ensaio do louvor às 15:00',
                fixado: true,
                publicadoEm: '2026-12-13T15:00:00Z',
              },
              {
                ...AVISO,
                id: 'a2',
                titulo: 'Novo horário do ensaio',
                texto: 'Passa a ser na terça, às 19:30.',
                publicadoEm: '2026-11-24T15:00:00Z',
                ministerioId: 'm1',
                ministerioNome: 'Música',
              },
              {
                ...AVISO,
                id: 'a3',
                titulo: 'Cestas de Natal',
                publicadoEm: '2026-12-02T15:00:00Z',
              },
            ],
          },
        }),
      },
    })
    expect(await screen.findByText('Dezembro')).toBeOnTheScreen()
    expect(screen.getByText('Novembro')).toBeOnTheScreen()
    expect(screen.getByText('Fixado')).toBeOnTheScreen()
    expect(screen.getByText('Ontem')).toBeOnTheScreen()
    expect(screen.getByText('Para todos')).toBeOnTheScreen()
    expect(screen.getByText('2 dez')).toBeOnTheScreen()
    expect(screen.getByText('Só para Música')).toBeOnTheScreen()
    // O leitor de tela ouve tudo numa frase só, com quem escreveu.
    expect(
      screen.getByRole('button', {
        name: 'Só para Música. 24 nov. Novo horário do ensaio. Passa a ser na terça, às 19:30. De Ana Souza.',
      }),
    ).toBeOnTheScreen()
    // Dezembro vem antes de novembro, e o fixado diz a quem foi embaixo.
    const textos = screen.getAllByText(/^(Dezembro|Novembro)$/).map((n) => n.props.children)
    expect(textos).toEqual(['Dezembro', 'Novembro'])
    expect(screen.getByText('Para todos.')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Novo aviso' })).toBeNull()
  })

  test('a organização vê o rascunho com "Rascunho" escrito e "Vai avisar 2 pessoas ao publicar"', async () => {
    await renderizarTela(<TelaAvisos />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/avisos`]: () => ({ status: 200, corpo: { avisos: [RASCUNHO, AVISO] } }),
      },
    })
    expect(await screen.findByText('Retiro de março')).toBeOnTheScreen()
    expect(screen.getByText('Rascunho')).toBeOnTheScreen()
    expect(await screen.findByText('Vai avisar 2 pessoas ao publicar.')).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Novo aviso' }))
    expect(router.push).toHaveBeenLastCalledWith('/avisos/novo')
  })

  test('vazio: o membro lê o que vai acontecer; a organização tem o botão', async () => {
    const vazio = () => ({ status: 200, corpo: { avisos: [] } })
    const membro = await renderizarTela(<TelaAvisos />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/avisos`]: vazio },
    })
    expect(await screen.findByText('Nenhum aviso por enquanto.')).toBeOnTheScreen()
    expect(screen.getByText('Os avisos da liderança aparecem aqui.')).toBeOnTheScreen()
    await membro.unmount()

    await renderizarTela(<TelaAvisos />, {
      papel: 'organizador',
      rotas: { [`GET ${BASE}/avisos`]: vazio },
    })
    expect(await screen.findByText('Escreva o primeiro aviso.')).toBeOnTheScreen()
    // Um só "Novo aviso" na tela (D98).
    expect(screen.getAllByRole('button', { name: 'Novo aviso' })).toHaveLength(1)
    await userEvent.setup().press(screen.getByRole('button', { name: 'Novo aviso' }))
    expect(router.push).toHaveBeenLastCalledWith('/avisos/novo')
  })

  test('erro: texto humano e "Tentar de novo"', async () => {
    await renderizarTela(<TelaAvisos />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/avisos`]: () => ({
          status: 500,
          corpo: { codigo: 'erro_interno', mensagem: 'falha' },
        }),
      },
    })
    expect(await screen.findByText('Não deu para carregar os avisos')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeOnTheScreen()
  })

  test('regras puras: mês, dia curto e etiqueta', () => {
    const agora = new Date('2026-12-14T15:00:00Z')
    const fuso = 'America/Sao_Paulo'
    const grupos = avisosPorMes(
      [
        { ...AVISO, id: 'x', publicadoEm: '2025-12-01T15:00:00Z' },
        { ...AVISO, id: 'y', publicadoEm: '2026-12-14T12:00:00Z' },
        { ...RASCUNHO, id: 'z', criadoEm: '2026-11-03T12:00:00Z' },
      ] as never,
      fuso,
      agora,
      'pt-BR',
    )
    expect(grupos.map((g) => [g.titulo, g.avisos.map((a) => a.id)])).toEqual([
      ['Dezembro', ['y']],
      ['Novembro', ['z']],
      ['Dezembro de 2025', ['x']],
    ])
    expect(diaDoAviso('2026-12-14T12:00:00Z', fuso, agora)).toBe('Hoje')
    expect(diaDoAviso('2026-12-13T12:00:00Z', fuso, agora)).toBe('Ontem')
    expect(diaDoAviso('2026-11-24T12:00:00Z', fuso, agora)).toBe('24 nov')
    expect(etiquetaDoAviso(RASCUNHO as never).texto).toBe('Rascunho')
    expect(etiquetaDoAviso({ ...AVISO, estado: 'despublicado' } as never).texto).toBe('Fora do ar')
    expect(etiquetaDoAviso({ ...AVISO, fixado: true } as never).texto).toBe('Fixado')
    expect(etiquetaDoAviso({ ...AVISO, ministerioNome: 'Recepção' } as never).texto).toBe(
      'Só para Recepção',
    )
  })
})

describe('novo aviso (versão C): mandar espera 5 s com Desfazer', () => {
  async function preencher() {
    await fireEvent.changeText(await screen.findByLabelText('Título'), 'Ensaio extra')
    await fireEvent.changeText(screen.getByLabelText('Recado'), 'Sexta, às 19h.')
  }

  test('à vista: Para quem, Título, Recado, Fixar e Tocar; o botão diz quantos recebem', async () => {
    await renderizarTela(<TelaNovoAviso />)
    expect(await screen.findByLabelText('Título')).toBeOnTheScreen()
    expect(screen.getByRole('radio', { name: /^Toda a comunidade/ })).toBeChecked()
    expect(screen.getByRole('switch', { name: /^Fixar no alto do Mural/ })).toBeOnTheScreen()
    expect(screen.getByRole('switch', { name: /^Tocar no celular/ })).not.toBeChecked()
    expect(screen.getByText('Desligado, o aviso chega em silêncio')).toBeOnTheScreen()
    expect(screen.queryByLabelText('Mostrar até')).toBeNull()
    // Ana está no teste com Bruno e Carla: ela não se avisa, são 2 pessoas.
    expect(await screen.findByRole('button', { name: 'Mandar para 2 pessoas' })).toBeOnTheScreen()
    // "Mostrar até" continua em "Mais opções".
    await userEvent.setup().press(screen.getByRole('button', { name: /^Mais opções/ }))
    expect(screen.getByText('Mostrar até', { exact: false })).toBeOnTheScreen()
  })

  test('para um ministério: o número é o de quem participa, e o aviso leva o ministério e o toque', async () => {
    const { servidor } = await renderizarTela(<TelaNovoAviso />, {
      rotas: {
        [`GET ${BASE}/ministerios`]: () => ({
          status: 200,
          corpo: {
            ministerios: [
              { id: 'm1', nome: 'Música', pessoas: 5, minhaFuncao: 'lider', lideres: [] },
              { id: 'm2', nome: 'Recepção', pessoas: 4, minhaFuncao: null, lideres: [] },
            ],
          },
        }),
        [`POST ${BASE}/avisos`]: () => ({ status: 200, corpo: { id: 'novo' } }),
      },
    })
    await preencher()
    await fireEvent.press(await screen.findByRole('radio', { name: /^Música/ }))
    expect(await screen.findByRole('button', { name: 'Mandar para 4 pessoas' })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('radio', { name: /^Recepção/ }))
    expect(await screen.findByRole('button', { name: 'Mandar para 4 pessoas' })).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('switch', { name: /^Tocar no celular/ }))
    expect(await screen.findByText('Ligado, o celular toca quando o aviso chega')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Mandar para 4 pessoas' }))
    await act(async () => confirmarAgora())
    await waitFor(() => expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)[0]!.corpo).toMatchObject({
      ministerioId: 'm2',
      tocar: true,
      publicar: true,
    })
  })

  test('quantas pessoas recebem', () => {
    const lista = [
      { id: 'm1', pessoas: 5, minhaFuncao: 'lider' as const },
      { id: 'm2', pessoas: 0, minhaFuncao: null },
    ]
    expect(pessoasDoAviso(TODA_A_COMUNIDADE, 14, lista)).toBe(14)
    expect(pessoasDoAviso('m1', 14, lista)).toBe(4)
    expect(pessoasDoAviso('m2', 14, lista)).toBe(0)
    expect(pessoasDoAviso('outro', 14, lista)).toBeNull()
    expect(pessoasDoAviso('m1', 14, undefined)).toBeNull()
  })

  test('mandar mostra o resultado na hora, mas a chamada só sai quando a espera acaba', async () => {
    const { servidor } = await renderizarTela(<TelaNovoAviso />, {
      rotas: { [`POST ${BASE}/avisos`]: () => ({ status: 200, corpo: { id: 'novo' } }) },
    })
    await preencher()
    await fireEvent.press(await screen.findByRole('button', { name: 'Mandar para 2 pessoas' }))

    expect(mostrarDesfazer).toHaveBeenCalledWith(
      expect.objectContaining({ texto: 'Mandando para 2 pessoas.' }),
    )
    // Na espera: o botão fica ocupado, o texto continua e nada saiu.
    expect(await screen.findByRole('button', { name: 'Mandar para 2 pessoas' })).toBeDisabled()
    expect(screen.getByLabelText('Título')).toHaveDisplayValue('Ensaio extra')
    expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)).toHaveLength(0)

    await act(async () => confirmarAgora())
    await waitFor(() => expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)[0]!.corpo).toEqual({
      titulo: 'Ensaio extra',
      texto: 'Sexta, às 19h.',
      fixado: false,
      visivelAte: null,
      publicar: true,
      tocar: false,
      ministerioId: null,
    })
    await waitFor(() => expect(router.back).toHaveBeenCalled())
    expect(mostrarToast).toHaveBeenCalledWith({ texto: 'Aviso mandado para 2 pessoas.' })
  })

  test('Desfazer: nada é enviado, o botão volta e o texto continua para editar', async () => {
    const { servidor } = await renderizarTela(<TelaNovoAviso />, {
      rotas: { [`POST ${BASE}/avisos`]: () => ({ status: 200, corpo: { id: 'novo' } }) },
    })
    await preencher()
    await fireEvent.press(await screen.findByRole('button', { name: 'Mandar para 2 pessoas' }))
    expect(mostrarDesfazer).toHaveBeenCalledTimes(1)

    await act(async () => desfazerAgora())
    expect(await screen.findByRole('button', { name: 'Mandar para 2 pessoas' })).toBeEnabled()
    expect(screen.getByLabelText('Recado')).toHaveDisplayValue('Sexta, às 19h.')
    expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)).toHaveLength(0)
    expect(router.back).not.toHaveBeenCalled()
  })

  test('aos 5 segundos, sozinho, o envio sai (e antes disso, não)', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] })
    const { servidor } = await renderizarTela(<TelaNovoAviso />, {
      rotas: { [`POST ${BASE}/avisos`]: () => ({ status: 200, corpo: { id: 'novo' } }) },
    })
    await preencher()
    await fireEvent.press(await screen.findByRole('button', { name: 'Mandar para 2 pessoas' }))
    await act(async () => {
      jest.advanceTimersByTime(4000)
    })
    expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)).toHaveLength(0)
    await act(async () => {
      jest.advanceTimersByTime(1100)
    })
    await waitFor(() => expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)).toHaveLength(1))
  })

  test('o segundo toque durante a espera não cria outro aviso', async () => {
    const { servidor } = await renderizarTela(<TelaNovoAviso />, {
      rotas: { [`POST ${BASE}/avisos`]: () => ({ status: 200, corpo: { id: 'novo' } }) },
    })
    await preencher()
    const publicar = await screen.findByRole('button', { name: 'Mandar para 2 pessoas' })
    await fireEvent.press(publicar)
    await fireEvent.press(publicar)
    expect(mostrarDesfazer).toHaveBeenCalledTimes(1)
    await act(async () => confirmarAgora())
    await waitFor(() => expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)).toHaveLength(1))
  })

  test('"Guardar rascunho" não avisa ninguém: sai direto, sem espera', async () => {
    const { servidor } = await renderizarTela(<TelaNovoAviso />, {
      rotas: { [`POST ${BASE}/avisos`]: () => ({ status: 200, corpo: { id: 'novo' } }) },
    })
    await preencher()
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar rascunho' }))
    await waitFor(() => expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)[0]!.corpo).toMatchObject({
      publicar: false,
    })
    expect(mostrarDesfazer).not.toHaveBeenCalled()
    await waitFor(() => expect(mostrarToast).toHaveBeenCalledWith({ texto: 'Rascunho guardado' }))
  })

  test('campos vazios: os erros aparecem e nada é enviado', async () => {
    await renderizarTela(<TelaNovoAviso />)
    await fireEvent.press(await screen.findByRole('button', { name: 'Mandar para 2 pessoas' }))
    expect(await screen.findByText('Dê um título ao aviso.')).toBeOnTheScreen()
    expect(screen.getByText('Escreva o aviso.')).toBeOnTheScreen()
    expect(mostrarDesfazer).not.toHaveBeenCalled()
  })

  test('falha ao publicar: o texto continua, o botão volta e a mensagem não promete o que não é verdade', async () => {
    await renderizarTela(<TelaNovoAviso />, {
      rotas: {
        [`POST ${BASE}/avisos`]: () => ({
          status: 500,
          corpo: { codigo: 'erro_interno', mensagem: 'falha' },
        }),
      },
    })
    await preencher()
    await fireEvent.press(await screen.findByRole('button', { name: 'Mandar para 2 pessoas' }))
    await act(async () => confirmarAgora())
    expect(await screen.findByText('Não deu para mandar')).toBeOnTheScreen()
    expect(screen.getByText(/Seu texto continua aqui\. Tente de novo\.$/)).toBeOnTheScreen()
    expect(screen.getByLabelText('Título')).toHaveDisplayValue('Ensaio extra')
    expect(await screen.findByRole('button', { name: 'Mandar para 2 pessoas' })).toBeEnabled()
    expect(router.back).not.toHaveBeenCalled()
  })

  test('sem internet: mandar desabilitado com o motivo escrito', async () => {
    await renderizarTela(<TelaNovoAviso />)
    await screen.findByRole('button', { name: 'Mandar para 2 pessoas' })
    await act(async () => onlineManager.setOnline(false))
    expect(await screen.findByText('Precisa de internet para avisar as pessoas.')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Mandar para 2 pessoas' })).toBeDisabled()
  })

  test('descartar: vazio não pergunta; com texto, pergunta; durante a espera, não (quem saiu quis mandar)', async () => {
    ;(router.canGoBack as jest.Mock).mockReturnValue(false)
    await renderizarTela(<TelaNovoAviso />)
    const prevenir = usePreventRemove as jest.Mock
    await screen.findByLabelText('Título')
    expect(prevenir).toHaveBeenLastCalledWith(false, expect.any(Function))
    await preencher()
    expect(prevenir).toHaveBeenLastCalledWith(true, expect.any(Function))
    await fireEvent.press(await screen.findByRole('button', { name: 'Mandar para 2 pessoas' }))
    await waitFor(() => expect(prevenir).toHaveBeenLastCalledWith(false, expect.any(Function)))
  })
})

describe('detalhe do aviso', () => {
  test('membro lê: título, quem publicou, o texto; sem botões de organização', async () => {
    ;(useLocalSearchParams as jest.Mock).mockReturnValue({ avisoId: AVISO.id })
    await renderizarTela(<TelaAviso />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}/avisos/${AVISO.id}`]: () => ({ status: 200, corpo: AVISO }) },
    })
    expect(await screen.findByText('Quem toca, chegue às 19:00.')).toBeOnTheScreen()
    expect(screen.getByText(/^Para todos · Por Ana Souza/)).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Fixar no topo' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Publicar/ })).toBeNull()
  })

  test('o rascunho publica com o número de pessoas e espera o Desfazer', async () => {
    ;(useLocalSearchParams as jest.Mock).mockReturnValue({ avisoId: RASCUNHO.id })
    const { servidor } = await renderizarTela(<TelaAviso />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/avisos/${RASCUNHO.id}`]: () => ({ status: 200, corpo: RASCUNHO }),
        [`POST ${BASE}/avisos/${RASCUNHO.id}/publicar`]: () => ({
          status: 200,
          corpo: { id: RASCUNHO.id },
        }),
      },
    })
    expect(await screen.findByText(/Ninguém foi avisado ainda/)).toBeOnTheScreen()
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Publicar e avisar 2 pessoas' }),
    )
    expect(mostrarDesfazer).toHaveBeenCalledWith(
      expect.objectContaining({ texto: 'Publicando e avisando 2 pessoas.' }),
    )
    expect(await screen.findByRole('button', { name: 'Publicando…' })).toBeDisabled()
    expect(pedidosPara(servidor, 'POST', `${BASE}/avisos/${RASCUNHO.id}/publicar`)).toHaveLength(0)

    await act(async () => desfazerAgora())
    expect(await screen.findByRole('button', { name: 'Publicar e avisar 2 pessoas' })).toBeEnabled()
    expect(pedidosPara(servidor, 'POST', `${BASE}/avisos/${RASCUNHO.id}/publicar`)).toHaveLength(0)

    await fireEvent.press(screen.getByRole('button', { name: 'Publicar e avisar 2 pessoas' }))
    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${BASE}/avisos/${RASCUNHO.id}/publicar`)).toHaveLength(
        1,
      ),
    )
  })

  test('organizador fixa com a versão e despublica com confirmação', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, b) => b?.at(-1)?.onPress?.())
    ;(useLocalSearchParams as jest.Mock).mockReturnValue({ avisoId: AVISO.id })
    const { servidor } = await renderizarTela(<TelaAviso />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/avisos/${AVISO.id}`]: () => ({ status: 200, corpo: AVISO }),
        [`PATCH ${BASE}/avisos/${AVISO.id}`]: () => ({ status: 200, corpo: { id: AVISO.id } }),
        [`POST ${BASE}/avisos/${AVISO.id}/despublicar`]: () => ({
          status: 200,
          corpo: { id: AVISO.id },
        }),
      },
    })
    await fireEvent.press(await screen.findByRole('button', { name: 'Fixar no topo' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', `${BASE}/avisos/${AVISO.id}`)[0]?.corpo).toEqual({
        versao: 4,
        fixado: true,
      }),
    )
    // Despublicar fica na folha "Mais ações", com confirmação.
    await fireEvent.press(screen.getByRole('button', { name: 'Mais ações' }))
    await fireEvent.press(await screen.findByRole('button', { name: 'Despublicar' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${BASE}/avisos/${AVISO.id}/despublicar`)).toHaveLength(
        1,
      ),
    )
  })

  test('aviso que sumiu: erro humano com "Tentar de novo"', async () => {
    ;(useLocalSearchParams as jest.Mock).mockReturnValue({ avisoId: 'inexistente' })
    await renderizarTela(<TelaAviso />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/avisos/inexistente`]: () => ({
          status: 404,
          corpo: { codigo: 'nao_encontrado', mensagem: 'não' },
        }),
      },
    })
    expect(await screen.findByText('Não deu para abrir o aviso')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeOnTheScreen()
  })
})
