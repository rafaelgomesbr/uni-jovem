/**
 * D131: "Mudar o roteiro" e "Uma etapa" da versão C. Quem organiza vê uma linha por etapa (hora,
 * nome e quem conduz), sobe e desce, escolhe o aviso da vez e abre cada etapa numa tela própria;
 * na etapa, escreve o nome de quem conduz e escolhe entre a comunidade e "Só o nome".
 */
import { screen, userEvent, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import { escolherNaLista } from '@/testes/escolha'
import { ETAPAS, EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import { BASE, COMUNIDADE, PESSOAS, pedidosPara, renderizarTela } from '@/testes/telas'
import { confirmar } from '@/utilidades/confirmar'
import { mostrarToast } from '@/ui/Toast'

import { RoteiroDoEncontroPorId } from '../TelasDoEncontro'
import { UmaEtapa } from '../TelaUmaEtapa'

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    setParams: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
}))
jest.mock('@/utilidades/confirmar', () => ({ confirmar: jest.fn(async () => true) }))
jest.mock('@/ui/Toast', () => ({
  ...jest.requireActual('@/ui/Toast'),
  mostrarToast: jest.fn(),
}))

const CAMINHO = `${BASE}/eventos/${EVENTO_ID}`
const CARLA = PESSOAS[2]!

beforeEach(() => jest.clearAllMocks())

function montarRoteiro(papel: 'organizador' | 'membro', rotas = {}, evento = eventoDeTeste()) {
  return renderizarTela(<RoteiroDoEncontroPorId eventoId={EVENTO_ID} />, {
    papel,
    rotas: {
      [`GET ${CAMINHO}`]: () => ({ status: 200, corpo: evento }),
      ...rotas,
    },
  })
}

function montarEtapa(
  indice: number | null,
  rotas = {},
  papel: 'organizador' | 'membro' = 'organizador',
) {
  const evento = eventoDeTeste()
  const etapa = indice === null ? null : evento.etapas[indice]!
  return renderizarTela(<UmaEtapa evento={evento} etapa={etapa} comunidadeId={COMUNIDADE} />, {
    papel,
    rotas: { [`GET ${CAMINHO}`]: () => ({ status: 200, corpo: evento }), ...rotas },
  })
}

describe('Mudar o roteiro (D131)', () => {
  test('o título e o resumo dizem quantas etapas, quanto tempo e a hora do fim', async () => {
    await montarRoteiro('organizador')
    expect(await screen.findByRole('header', { name: 'Mudar o roteiro' })).toBeOnTheScreen()
    expect(screen.getByText('3 etapas, 30 min. Termina às 16:30.')).toBeOnTheScreen()
    expect(screen.getByText('15 min, com Bruno')).toBeOnTheScreen()
    expect(screen.getByText('5 min, ninguém ainda')).toBeOnTheScreen()
  })

  test('tocar numa etapa abre "Uma etapa"; "Pôr mais uma etapa" abre a etapa nova', async () => {
    const usuario = userEvent.setup()
    await montarRoteiro('organizador')
    await usuario.press(
      await screen.findByRole('button', {
        name: 'Louvor, às 16:05. 15 min, com Bruno. Abrir a etapa.',
      }),
    )
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/evento/[eventoId]/etapa/[etapaId]',
      params: { eventoId: EVENTO_ID, etapaId: ETAPAS[1] },
    })
    await usuario.press(screen.getByRole('button', { name: 'Pôr mais uma etapa' }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/evento/[eventoId]/etapa/[etapaId]',
      params: { eventoId: EVENTO_ID, etapaId: 'nova' },
    })
  })

  test('subir e descer ficam sempre à vista e mandam a ordem nova', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montarRoteiro('organizador', {
      [`PUT ${CAMINHO}/etapas/ordem`]: () => ({ status: 200, corpo: { ok: true } }),
    })
    expect(await screen.findByRole('button', { name: 'Subir Boas-vindas' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Descer Encerramento' })).toBeDisabled()
    await usuario.press(screen.getByRole('button', { name: 'Descer Boas-vindas' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PUT', `${CAMINHO}/etapas/ordem`)[0]?.corpo).toEqual({
        ids: [ETAPAS[1], ETAPAS[0], ETAPAS[2]],
      }),
    )
  })

  test('"Avisar quem conduz a próxima etapa": 2 minutos é o padrão e o toque guarda na hora', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montarRoteiro('organizador', {
      [`PATCH ${CAMINHO}`]: () => ({ status: 200, corpo: { id: EVENTO_ID, versao: 4 } }),
    })
    expect(await screen.findByRole('radio', { name: '2 minutos antes' })).toBeChecked()
    await usuario.press(screen.getByRole('radio', { name: '5 minutos antes' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', CAMINHO)[0]?.corpo).toEqual({
        versao: 3,
        avisoDaVezMin: 5,
      }),
    )
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({
        texto: 'Quem conduz recebe o aviso 5 min antes.',
      }),
    )
  })

  test('etapas que passam da duração do encontro: o aviso diz quanto somam', async () => {
    const base = eventoDeTeste()
    await montarRoteiro('organizador', {}, { ...base, duracaoMin: 20 })
    expect(await screen.findByText('As etapas passam da duração')).toBeOnTheScreen()
  })

  test('"Compartilhar o roteiro" e "Apagar o roteiro inteiro" continuam aqui (D105, D115)', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montarRoteiro('organizador', {
      [`DELETE ${CAMINHO}/etapas`]: () => ({ status: 200, corpo: { apagadas: 3 } }),
    })
    expect(await screen.findByRole('button', { name: /^Compartilhar o roteiro/ })).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Apagar o roteiro inteiro' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: 'Apagar o roteiro inteiro?',
        mensagem:
          'As 3 etapas somem. Quem foi convocado continua na escala, e as músicas continuam no repertório.',
        destrutivo: true,
      }),
    )
    await waitFor(() =>
      expect(pedidosPara(servidor, 'DELETE', `${CAMINHO}/etapas`)).toHaveLength(1),
    )
  })

  test('o membro segue vendo o roteiro para ler, sem mudar nada', async () => {
    await montarRoteiro('membro')
    expect(await screen.findByRole('header', { name: 'Roteiro' })).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Pôr mais uma etapa' })).toBeNull()
    expect(screen.queryByRole('radio', { name: '2 minutos antes' })).toBeNull()
  })
})

describe('Uma etapa (D131)', () => {
  test('o alto diz a posição e a hora; muda o nome e o tempo e "Guardar etapa" volta', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montarEtapa(0, {
      [`PATCH ${CAMINHO}/etapas/${ETAPAS[0]}`]: () => ({ status: 200, corpo: { ok: true } }),
    })
    expect(await screen.findByText('Etapa 1 de 3, às 16:00.')).toBeOnTheScreen()
    const nome = screen.getByLabelText('Nome da etapa')
    await usuario.clear(nome)
    await usuario.type(nome, 'Acolhida')
    await escolherNaLista('Quanto tempo', '8 min')
    await usuario.press(screen.getByRole('button', { name: 'Guardar etapa' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', `${CAMINHO}/etapas/${ETAPAS[0]}`)[0]?.corpo).toEqual({
        versao: 1,
        titulo: 'Acolhida',
        duracaoMin: 8,
        descricao: null,
        responsavelDeFora: null,
      }),
    )
    await waitFor(() => expect(router.back).toHaveBeenCalled())
    expect(mostrarToast).toHaveBeenCalledWith({ texto: 'Etapa guardada.' })
  })

  test('quem conduz: escrever o nome acha a pessoa da comunidade, e guardar a convoca', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montarEtapa(1, {
      [`PATCH ${CAMINHO}/etapas/${ETAPAS[1]}`]: () => ({ status: 200, corpo: { ok: true } }),
      [`POST ${CAMINHO}/atribuicoes/lote`]: () => ({
        status: 200,
        corpo: { convocadas: 1, jaEstavam: 0 },
      }),
    })
    // Quem já conduz aparece em cima.
    expect(await screen.findByText('Bruno Lima')).toBeOnTheScreen()
    // Sem acento e em minúscula também acha.
    await usuario.type(screen.getByLabelText('Pôr alguém'), 'carla')
    await usuario.press(await screen.findByRole('button', { name: /^Carla Dias/ }))
    expect(
      await screen.findByText('Vai ser chamado ao guardar. Recebe o aviso da vez.'),
    ).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Guardar etapa' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)[0]?.corpo).toEqual({
        funcao: 'responsável',
        etapaId: ETAPAS[1],
        vinculoIds: [CARLA.vinculoId],
      }),
    )
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({
        texto: 'Etapa guardada. 1 pessoa foi chamada.',
      }),
    )
  })

  test('quem não tem o app entra por "Só o nome" e ninguém é convocado (D122)', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montarEtapa(0, {
      [`PATCH ${CAMINHO}/etapas/${ETAPAS[0]}`]: () => ({ status: 200, corpo: { ok: true } }),
    })
    await usuario.type(await screen.findByLabelText('Pôr alguém'), 'Pr. Sérgio')
    await usuario.press(await screen.findByRole('button', { name: /^Só o nome: Pr\. Sérgio/ }))
    expect(await screen.findByText('De fora do app. Ninguém é avisado.')).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Guardar etapa' }))
    await waitFor(() =>
      expect(
        pedidosPara(servidor, 'PATCH', `${CAMINHO}/etapas/${ETAPAS[0]}`)[0]?.corpo,
      ).toMatchObject({ responsavelDeFora: 'Pr. Sérgio' }),
    )
    expect(pedidosPara(servidor, 'POST', `${CAMINHO}/atribuicoes/lote`)).toHaveLength(0)
  })

  test('sem nome, a etapa não é guardada e o campo diz o porquê', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montarEtapa(null)
    expect(
      await screen.findByText('Entra no fim do roteiro. Depois você muda a ordem.'),
    ).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Guardar etapa' }))
    expect(await screen.findByText('Dê um nome à etapa.')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'POST', `${CAMINHO}/etapas`)).toHaveLength(0)
  })

  test('a etapa nova vai para o fim do roteiro com 10 min', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montarEtapa(null, {
      [`POST ${CAMINHO}/etapas`]: () => ({ status: 201, corpo: { id: 'etapa-nova' } }),
    })
    await usuario.type(await screen.findByLabelText('Nome da etapa'), 'Oração')
    await usuario.press(screen.getByRole('button', { name: 'Guardar etapa' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${CAMINHO}/etapas`)[0]?.corpo).toEqual({
        titulo: 'Oração',
        duracaoMin: 10,
        descricao: null,
        responsavelDeFora: null,
      }),
    )
    expect(screen.queryByRole('button', { name: 'Tirar esta etapa' })).toBeNull()
  })

  test('"Tirar esta etapa" pergunta antes, apaga e volta ao roteiro', async () => {
    const usuario = userEvent.setup()
    const { servidor } = await montarEtapa(2, {
      [`DELETE ${CAMINHO}/etapas/${ETAPAS[2]}`]: () => ({ status: 200, corpo: { ok: true } }),
    })
    await usuario.press(await screen.findByRole('button', { name: 'Tirar esta etapa' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Tirar a etapa Encerramento?', destrutivo: true }),
    )
    await waitFor(() =>
      expect(pedidosPara(servidor, 'DELETE', `${CAMINHO}/etapas/${ETAPAS[2]}`)).toHaveLength(1),
    )
    await waitFor(() => expect(router.back).toHaveBeenCalled())
  })
})
