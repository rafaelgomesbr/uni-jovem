import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import { escolherNaLista, seletorDe } from '@/testes/escolha'
import { BASE, PESSOAS, pedidosPara, renderizarTela } from '@/testes/telas'

import { TelaConteudo } from '../TelaConteudo'
import { TelaConteudos } from '../TelaConteudos'
import { instrumentosNoFormulario, montarCorpo, TIPOS_DE_CONTEUDO } from '../tipos'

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

const BRUNO = PESSOAS[1]!
const CRIADO = '77777777-7777-4777-8777-000000000001'

const MUSICO_ANTIGO = {
  id: '77777777-7777-4777-8777-000000000002',
  nome: 'Zeca',
  instrumentos: ['violao', 'Voz', 'Flauta doce'],
  vinculoId: null,
  nomeDoMembro: null,
  observacoes: null,
  ativo: true,
  versao: 2,
  criadoEm: '2026-11-01T12:00:00.000Z',
  atualizadoEm: '2026-11-01T12:00:00.000Z',
}

const MUSICO_DA_COMUNIDADE = {
  ...MUSICO_ANTIGO,
  id: '77777777-7777-4777-8777-000000000003',
  nome: 'Bruno',
  instrumentos: ['Baixo'],
  vinculoId: BRUNO.vinculoId,
  nomeDoMembro: 'Bruno Lima',
}

function parametros(p: Record<string, string>) {
  jest.mocked(useLocalSearchParams).mockReturnValue(p)
}

describe('músico: alguém da comunidade ou outra pessoa (D100)', () => {
  beforeEach(() => jest.clearAllMocks())

  test('alguém da comunidade: escolhe na lista e vai o vínculo com o nome do perfil', async () => {
    parametros({ tipo: 'musicos' })
    const { servidor } = await renderizarTela(<TelaConteudo novo />, {
      papel: 'organizador',
      rotas: {
        [`POST ${BASE}/conteudos/musicos`]: () => ({
          status: 200,
          corpo: { id: CRIADO, versao: 1 },
        }),
      },
    })
    // A primeira decisão é quem é; "Alguém da comunidade" já vem marcado.
    expect(await screen.findByRole('radio', { name: /Alguém da comunidade/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Pessoa de fora/ })).toBeOnTheScreen()
    await waitFor(() => seletorDe('Escolha o músico'))
    await escolherNaLista('Escolha o músico', 'Bruno Lima')
    // Instrumentos em pílulas, várias de uma vez.
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Baixo' }))
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Vocal' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${BASE}/conteudos/musicos`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'POST', `${BASE}/conteudos/musicos`)[0]!.corpo).toEqual({
      nome: 'Bruno Lima',
      vinculoId: BRUNO.vinculoId,
      instrumentos: ['Baixo', 'Vocal'],
    })
  })

  test('sem escolher a pessoa, explica em vez de salvar', async () => {
    parametros({ tipo: 'musicos' })
    const { servidor } = await renderizarTela(<TelaConteudo novo />, { papel: 'organizador' })
    await fireEvent.press(await screen.findByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('Escolha a pessoa da comunidade.')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', `${BASE}/conteudos/musicos`)).toHaveLength(0)
  })

  test('textos em palavras comuns: a pergunta tem artigo e o tipo, e o erro diz o que fazer', async () => {
    parametros({ tipo: 'musicos' })
    await renderizarTela(<TelaConteudo novo />, { papel: 'organizador' })
    expect(await screen.findByText('Quem é o músico?')).toBeOnTheScreen()
    expect(
      screen.getByRole('radio', { name: 'Alguém da comunidade' }).props.accessibilityHint,
    ).toBe('Escolha na lista de pessoas.')
    // Músico e palestrante dizem o mesmo: "Pessoa de fora" (antes o músico dizia "Outra pessoa").
    expect(TIPOS_DE_CONTEUDO.musicos.pessoa?.deFora).toBe('Pessoa de fora')
    expect(TIPOS_DE_CONTEUDO.palestrantes.pessoa?.deFora).toBe('Pessoa de fora')
    await fireEvent.press(screen.getByRole('radio', { name: 'Pessoa de fora' }))
    // "Escreva o nome." já aparece como explicação da opção; o erro do campo é a segunda vez.
    expect(screen.getAllByText('Escreva o nome.')).toHaveLength(1)
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findAllByText('Escreva o nome.')).toHaveLength(2)
    expect(montarCorpo(TIPOS_DE_CONTEUDO.musicos, { __quem: 'fora', nome: '' })).toEqual({
      erros: { nome: 'Escreva o nome.' },
    })
  })

  test('outra pessoa: nome escrito, "Outro" abre o campo e entra na lista', async () => {
    parametros({ tipo: 'musicos' })
    const { servidor } = await renderizarTela(<TelaConteudo novo />, {
      papel: 'organizador',
      rotas: {
        [`POST ${BASE}/conteudos/musicos`]: () => ({
          status: 200,
          corpo: { id: CRIADO, versao: 1 },
        }),
      },
    })
    await fireEvent.press(await screen.findByRole('radio', { name: /Pessoa de fora/ }))
    await fireEvent.changeText(screen.getByLabelText(/^Nome/), 'Joana Convidada')
    expect(screen.queryByLabelText(/^Qual instrumento/)).toBeNull()
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Outro' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))
    // "Outro" marcado e vazio: pede o nome do instrumento.
    expect(await screen.findByText('Escreva qual é o outro instrumento.')).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText(/^Qual instrumento/), 'Flauta, Cajón')
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Violão' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${BASE}/conteudos/musicos`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'POST', `${BASE}/conteudos/musicos`)[0]!.corpo).toEqual({
      nome: 'Joana Convidada',
      instrumentos: ['Violão', 'Flauta', 'Cajón'],
    })
  })

  test('editar um músico antigo: o que bate com a lista vem marcado, o resto em "Outro"', async () => {
    expect(instrumentosNoFormulario(['violao', 'Voz', 'Flauta doce'])).toEqual({
      instrumentos: 'Violão|Vocal|Outro',
      __outroInstrumento: 'Flauta doce',
    })
    parametros({ tipo: 'musicos', itemId: MUSICO_ANTIGO.id })
    const { servidor } = await renderizarTela(<TelaConteudo />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/conteudos/musicos/${MUSICO_ANTIGO.id}`]: () => ({
          status: 200,
          corpo: MUSICO_ANTIGO,
        }),
        [`PATCH ${BASE}/conteudos/musicos/${MUSICO_ANTIGO.id}`]: () => ({
          status: 200,
          corpo: { id: MUSICO_ANTIGO.id, versao: 3 },
        }),
      },
    })
    await fireEvent.press(await screen.findByRole('button', { name: 'Editar o músico' }))
    expect(await screen.findByRole('radio', { name: /Pessoa de fora/ })).toBeChecked()
    expect(screen.getByDisplayValue('Zeca')).toBeOnTheScreen()
    expect(screen.getByRole('checkbox', { name: 'Violão' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Vocal' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Outro' })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: 'Bateria' })).not.toBeChecked()
    expect(screen.getByDisplayValue('Flauta doce')).toBeOnTheScreen()
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() =>
      expect(
        pedidosPara(servidor, 'PATCH', `${BASE}/conteudos/musicos/${MUSICO_ANTIGO.id}`),
      ).toHaveLength(1),
    )
    expect(
      pedidosPara(servidor, 'PATCH', `${BASE}/conteudos/musicos/${MUSICO_ANTIGO.id}`)[0]!.corpo,
    ).toMatchObject({
      nome: 'Zeca',
      vinculoId: null,
      instrumentos: ['Violão', 'Vocal', 'Flauta doce'],
      versao: 2,
    })
  })

  test('na lista e no detalhe, o ligado a um membro aparece com o nome atual do perfil', async () => {
    parametros({ tipo: 'musicos' })
    await renderizarTela(<TelaConteudos />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/conteudos/musicos`]: () => ({
          status: 200,
          corpo: { itens: [MUSICO_DA_COMUNIDADE, MUSICO_ANTIGO] },
        }),
      },
    })
    expect(await screen.findByText('Bruno Lima')).toBeOnTheScreen()
    expect(screen.queryByText('Bruno')).toBeNull()
    expect(screen.getByText('Zeca')).toBeOnTheScreen()
  })

  test('detalhe: o nome atual no título e "Quem é" nos detalhes', async () => {
    parametros({ tipo: 'musicos', itemId: MUSICO_DA_COMUNIDADE.id })
    await renderizarTela(<TelaConteudo />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}/conteudos/musicos/${MUSICO_DA_COMUNIDADE.id}`]: () => ({
          status: 200,
          corpo: MUSICO_DA_COMUNIDADE,
        }),
      },
    })
    expect(await screen.findByRole('header', { name: 'Bruno Lima' })).toBeOnTheScreen()
    expect(screen.getByText('Alguém da comunidade')).toBeOnTheScreen()
    expect(screen.getByText('Baixo')).toBeOnTheScreen()
  })
})

describe('palestrante: alguém da comunidade ou pessoa de fora, e de onde vem (D100)', () => {
  beforeEach(() => jest.clearAllMocks())

  test('pessoa de fora com "De onde vem"', async () => {
    parametros({ tipo: 'palestrantes' })
    const { servidor } = await renderizarTela(<TelaConteudo novo />, {
      papel: 'organizador',
      rotas: {
        [`POST ${BASE}/conteudos/palestrantes`]: () => ({
          status: 200,
          corpo: { id: CRIADO, versao: 1 },
        }),
      },
    })
    await fireEvent.press(await screen.findByRole('radio', { name: /Pessoa de fora/ }))
    expect(screen.getByText('Quem é o palestrante?')).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText(/^Nome/), 'Pr. Visitante')
    await fireEvent.changeText(screen.getByLabelText(/^De onde vem/), 'Igreja do Bairro')
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${BASE}/conteudos/palestrantes`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'POST', `${BASE}/conteudos/palestrantes`)[0]!.corpo).toEqual({
      nome: 'Pr. Visitante',
      origem: 'Igreja do Bairro',
    })
  })

  test('alguém da comunidade: vai o vínculo', () => {
    const r = montarCorpo(TIPOS_DE_CONTEUDO.palestrantes, {
      __quem: 'comunidade',
      vinculoId: BRUNO.vinculoId,
      nome: 'Bruno Lima',
      origem: 'Daqui',
    })
    expect(r).toEqual({
      corpo: {
        nome: 'Bruno Lima',
        vinculoId: BRUNO.vinculoId,
        origem: 'Daqui',
        temas: null,
        observacoes: null,
      },
    })
  })
})

describe('dinâmicas saíram do app (D100)', () => {
  beforeEach(() => jest.clearAllMocks())

  test('a Biblioteca tem Músicas, Músicos e Palestrantes; link antigo de dinâmicas abre Músicas', async () => {
    parametros({ tipo: 'dinamicas' })
    const { servidor } = await renderizarTela(<TelaConteudos />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/conteudos/musicas`]: () => ({ status: 200, corpo: { itens: [] } }),
      },
    })
    expect(await screen.findByText('Nenhuma música cadastrada')).toBeOnTheScreen()
    expect(screen.queryByText('Dinâmicas')).toBeNull()
    expect(screen.getByText('Palestrantes')).toBeOnTheScreen()
    expect(servidor.pedidos.some((p) => p.url.includes('dinamicas'))).toBe(false)
    expect(router.replace).not.toHaveBeenCalled()
  })
})
