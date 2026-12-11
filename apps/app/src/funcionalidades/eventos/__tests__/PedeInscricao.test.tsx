/**
 * "As pessoas precisam se inscrever?" (D118): a resposta começa em "Não", e vagas, espera e prazo só
 * aparecem com "Sim".
 */
import { screen, userEvent, waitFor } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'

import { EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import { BASE, pedidosPara, renderizarTela } from '@/testes/telas'

import { mudancasDoEvento, rascunhoDoEvento, rascunhoVazio, validarRascunho } from '../formulario'
import { pedeInscricao } from '../regras'
import { TelaEditarEvento } from '../TelaEditarEvento'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
}))
jest.mock('@/utilidades/confirmar', () => ({ confirmar: jest.fn(async () => true) }))

const PERGUNTA = 'As pessoas precisam se inscrever?'
const ok = (corpo: unknown) => () => ({ status: 200, corpo })
const caminho = `${BASE}/eventos/${EVENTO_ID}`
const comum = { visibilidade: 'interna', capacidade: null, listaDeEspera: false } as const
const validar = (r: ReturnType<typeof rascunhoVazio>) =>
  validarRascunho(r, { fuso: 'America/Sao_Paulo', duracaoOpcional: true })

describe('a regra', () => {
  test('vale a resposta; pacote antigo, sem a resposta, segue a regra de antes', () => {
    const e = { ...comum, inscricaoAte: null }
    expect(pedeInscricao({ ...e, comInscricao: true })).toBe(true)
    expect(pedeInscricao({ ...e, visibilidade: 'publica', comInscricao: false })).toBe(false)
    expect(pedeInscricao(e)).toBe(false)
    expect(pedeInscricao({ ...e, capacidade: 10 })).toBe(true)
    expect(pedeInscricao({ ...e, visibilidade: 'publica' })).toBe(true)
  })

  test('com "Não", o que ficou escrito em vagas não vai nem dá erro', () => {
    const r = {
      ...rascunhoVazio(),
      titulo: 'Culto',
      categoria: 'Culto',
      data: '2027-04-03',
      hora: '19:00',
      capacidade: '0',
    }
    expect(validar({ ...r, comInscricao: true }).erros.capacidade).toBeDefined()
    expect(validar(r).dados).toMatchObject({ comInscricao: false, capacidade: null })
  })

  test('abrir ao público manda a resposta junto; a API não precisa supor', () => {
    const base = eventoDeTeste({ ...comum, comInscricao: false })
    const { dados } = validar({ ...rascunhoDoEvento(base), quemVe: 'publico' })
    expect(mudancasDoEvento(base, dados!, null)).toEqual({
      visibilidade: 'publica',
      comInscricao: false,
    })
  })
})

describe('no formulário', () => {
  beforeEach(() => jest.mocked(useLocalSearchParams).mockReturnValue({ eventoId: EVENTO_ID }))

  test('começa em "Não" e sem vagas; ligar mostra as vagas e grava', async () => {
    const evento = eventoDeTeste({ ...comum, comInscricao: false })
    const { servidor } = await renderizarTela(<TelaEditarEvento />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/locais`]: ok({ locais: [] }),
        [`GET ${BASE}/ministerios`]: ok({ ministerios: [], euLidero: [], euParticipo: [] }),
        [`GET ${caminho}`]: ok(evento),
        [`PATCH ${caminho}`]: ok({ id: EVENTO_ID, versao: 9 }),
      },
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: 'Mais opções' }))
    const pergunta = await screen.findByRole('switch', { name: PERGUNTA })
    expect(pergunta).not.toBeChecked()
    expect(screen.queryByText('Lista de espera')).toBeNull()
    await usuario.press(pergunta)
    expect(await screen.findByText('Lista de espera')).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', caminho)).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', caminho)[0]?.corpo).toEqual({
      versao: evento.versao,
      comInscricao: true,
    })
  })
})
