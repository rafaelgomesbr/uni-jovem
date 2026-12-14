import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { versiculoDoDia } from '@uj/conteudo'
import * as Notifications from 'expo-notifications'

import { BASE, COMUNIDADE, FUSO, pedidosPara, renderizarTela } from '@/testes/telas'
import type { VersiculoDaComunidade } from '@/servicos/contrato'
import { mostrarToast } from '@/ui/Toast'

import { reiniciarPermissaoParaTestes } from '../../notificacoes/permissao'
import { CartaoDoVersiculo } from '../CartaoDoVersiculo'
import { EscolhaDaLideranca } from '../EscolhaDaLideranca'
import { escolhidoDaComunidade, versiculoDeHoje } from '../daComunidade'
import { planejarVersiculos } from '../plano'
import { TelaVersiculo } from '../TelaVersiculo'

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

jest.mock('@/ui/Toast', () => ({ mostrarToast: jest.fn() }))

const LAMPADA = 'Lâmpada para os meus pés é a tua palavra, e luz para o meu caminho.'

const detalhe =
  (versiculo: VersiculoDaComunidade, meuPapel = 'admin') =>
  () => ({
    status: 200,
    corpo: {
      id: COMUNIDADE,
      nome: 'Jovens Centro',
      cor: '#5B4BDB',
      fuso: FUSO,
      estado: 'ativa',
      versao: 1,
      meuPapel,
      versiculo,
    },
  })

const ESCOLHIDO: VersiculoDaComunidade = {
  fonte: 'escolhido',
  texto: LAMPADA,
  referencia: 'Salmos 119:105',
  noInicio: true,
}
const SORTEADO: VersiculoDaComunidade = {
  fonte: 'sorteado',
  texto: null,
  referencia: null,
  noInicio: true,
}
const PREFERENCIAS = () => ({
  status: 200,
  corpo: { versiculo: { ativo: false, hora: '07:00' }, aparelhoAtual: { registrado: false } },
})

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarPermissaoParaTestes()
  // Notificações já permitidas no sistema: a tela não fica esperando a pergunta.
  ;(Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({
    granted: true,
    canAskAgain: true,
    status: 'granted',
    expires: 'never',
    ios: { status: 2 },
  })
})

describe('o versículo de hoje (D138)', () => {
  test('o escolhido vale completo; sem texto ou sem comunidade, volta à lista pronta', () => {
    const hoje = new Date(2026, 11, 14)
    expect(versiculoDeHoje(hoje, ESCOLHIDO)).toEqual({
      texto: LAMPADA,
      referencia: 'Salmos 119:105',
      daListaPronta: false,
      noInicio: true,
    })
    expect(escolhidoDaComunidade({ ...ESCOLHIDO, texto: null })).toBeNull()
    expect(versiculoDeHoje(hoje, undefined)).toMatchObject({
      referencia: versiculoDoDia(hoje).referencia,
      daListaPronta: true,
      noInicio: true,
    })
  })

  test('o lembrete do aparelho leva o escolhido todo dia', () => {
    const plano = planejarVersiculos(new Date(2026, 11, 14, 8), '07:00', 3, 'pt-BR', {
      texto: LAMPADA,
      referencia: 'Salmos 119:105',
    })
    expect(plano).toHaveLength(3)
    for (const v of plano) {
      expect(v.corpo).toBe(LAMPADA)
      expect(v.titulo).toBe('Versículo do dia: Salmos 119:105')
    }
  })
})

describe('no Início', () => {
  test('o escolhido pela liderança aparece, sem a sigla nem "Sobre a tradução"', async () => {
    await renderizarTela(<CartaoDoVersiculo fixoAberto />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}`]: detalhe(ESCOLHIDO, 'membro') },
    })
    expect(await screen.findByText(LAMPADA)).toBeOnTheScreen()
    expect(screen.getByText('Salmos 119:105')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: /^Sobre a tradução/ })).toBeNull()
  })

  test('fora do Início: o cartão some das telas de navegação', async () => {
    await renderizarTela(<CartaoDoVersiculo />, {
      papel: 'membro',
      rotas: { [`GET ${BASE}`]: detalhe({ ...SORTEADO, noInicio: false }, 'membro') },
    })
    await waitFor(() => expect(screen.queryByText(/Versículo do dia/)).toBeNull())
    expect(screen.queryByRole('button', { name: /^Versículo do dia/ })).toBeNull()
  })
})

describe('a escolha da administração, na tela do versículo', () => {
  test('"A liderança escolhe": escreve, salva e manda só o versículo', async () => {
    const { servidor } = await renderizarTela(<EscolhaDaLideranca />, {
      papel: 'admin',
      rotas: {
        [`GET ${BASE}`]: detalhe(SORTEADO),
        [`PATCH ${BASE}`]: () => ({ status: 200, corpo: { versao: 2 } }),
      },
    })
    await fireEvent.press(await screen.findByRole('radio', { name: /^A liderança escolhe/ }))
    expect(pedidosPara(servidor, 'PATCH', BASE)).toHaveLength(0)
    await fireEvent.press(await screen.findByRole('button', { name: 'Salvar o versículo' }))
    expect(
      await screen.findByText('Escreva o versículo e de onde ele é, como Salmos 119:105.'),
    ).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText('O versículo'), LAMPADA)
    await fireEvent.changeText(screen.getByLabelText('De onde é'), 'Salmos 119:105')
    await fireEvent.press(screen.getByRole('button', { name: 'Salvar o versículo' }))
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', BASE)).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', BASE)[0]!.corpo).toEqual({
      versiculo: { fonte: 'escolhido', texto: LAMPADA, referencia: 'Salmos 119:105' },
    })
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({
        texto: 'Versículo salvo. Todos veem no Início.',
      }),
    )
    // O detalhe é relido depois de salvar: o teste só acaba com ele de volta.
    await waitFor(() => expect(pedidosPara(servidor, 'GET', BASE)).toHaveLength(2))
    expect(await screen.findByRole('radio', { name: /^A liderança escolhe/ })).toBeOnTheScreen()
  })

  test('"Mostrar no Início" vale na hora', async () => {
    const { servidor } = await renderizarTela(<EscolhaDaLideranca />, {
      papel: 'admin',
      rotas: {
        [`GET ${BASE}`]: detalhe(ESCOLHIDO),
        [`PATCH ${BASE}`]: () => ({ status: 200, corpo: { versao: 2 } }),
      },
    })
    await fireEvent.press(await screen.findByRole('switch', { name: /^Mostrar no Início/ }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', BASE)[0]?.corpo).toEqual({
        versiculo: { noInicio: false },
      }),
    )
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({ texto: 'O versículo saiu do Início.' }),
    )
  })

  test('o membro só lê: nada de "De onde vem"', async () => {
    await renderizarTela(<TelaVersiculo />, {
      papel: 'membro',
      rotas: {
        [`GET ${BASE}`]: detalhe(ESCOLHIDO, 'membro'),
        'GET /api/v1/eu/notificacoes': PREFERENCIAS,
      },
    })
    expect(await screen.findByText(LAMPADA)).toBeOnTheScreen()
    expect(screen.queryByRole('radio', { name: /^A liderança escolhe/ })).toBeNull()
    expect(screen.queryByRole('switch', { name: /^Mostrar no Início/ })).toBeNull()
  })
})
