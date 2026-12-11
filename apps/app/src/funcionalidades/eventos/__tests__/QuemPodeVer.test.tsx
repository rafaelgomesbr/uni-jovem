/**
 * "Quem pode ver?" (ADR 0014, pedido do dono de 11/12/2026): escolher ao criar e mudar depois, sem
 * excluir o encontro, na data avulsa e na repetição.
 */
import { screen, userEvent, waitFor } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'

import { escolherNaLista, escolhidaEm, opcoesDe } from '@/testes/escolha'
import { EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import { BASE, pedidosPara, renderizarTela, type MinisteriosDaPessoa } from '@/testes/telas'

import { quemVeDe, quemVePossivel } from '../formulario'
import { MetaDoEvento } from '../MetaDoEvento'
import { TelaEditarEvento } from '../TelaEditarEvento'
import { TelaNovoEvento } from '../TelaNovoEvento'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
}))
jest.mock('@/utilidades/confirmar', () => ({ confirmar: jest.fn(async () => true) }))

const MUSICA = '55555555-5555-4555-8555-000000000001'
const SERIE = '66666666-6666-4666-8666-000000000001'
const ok = (corpo: unknown) => () => ({ status: 200, corpo })
const daMusica = { id: MUSICA, nome: 'Música', arquivado: false }
const LIDER_DA_MUSICA: MinisteriosDaPessoa = [{ id: MUSICA, nome: 'Música', funcao: 'lider' }]
const LISTA = {
  ministerios: [
    {
      id: MUSICA,
      nome: 'Música',
      descricao: null,
      areas: [],
      arquivado: false,
      versao: 1,
      pessoas: 3,
      lideres: [],
      minhaFuncao: null,
    },
  ],
  euLidero: [],
  euParticipo: [],
}
const ROTAS = {
  [`GET ${BASE}/locais`]: ok({ locais: [] }),
  [`GET ${BASE}/modelos`]: ok({ embutidos: [], daComunidade: [] }),
  [`GET ${BASE}/ministerios`]: ok(LISTA),
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useLocalSearchParams).mockReturnValue({})
})

describe('as três respostas', () => {
  test('vêm dos dois campos da API; API sem o campo é a igreja toda', () => {
    expect(quemVeDe({ visibilidade: 'interna' })).toBe('igreja')
    expect(quemVeDe({ visibilidade: 'interna', soMinisterio: true })).toBe('ministerio')
    expect(quemVeDe({ visibilidade: 'publica', soMinisterio: false })).toBe('publico')
  })

  test('sem ministério não há "só o ministério"', () => {
    expect(quemVePossivel('ministerio', false)).toBe('igreja')
    expect(quemVePossivel('ministerio', true)).toBe('ministerio')
    expect(quemVePossivel('publico', false)).toBe('publico')
  })
})

describe('Novo encontro', () => {
  test('à vista, começa em "Toda a igreja"; "Só o ministério" aparece ao escolher um', async () => {
    await renderizarTela(<TelaNovoEvento />, { papel: 'organizador', rotas: ROTAS })
    await waitFor(() => expect(escolhidaEm('De qual ministério?')).toBe('Geral (toda a igreja)'))
    expect(escolhidaEm('Quem pode ver?')).toBe('Toda a igreja')
    expect(opcoesDe('Quem pode ver?')).toEqual(['Toda a igreja', 'Aberto ao público'])
    await escolherNaLista('De qual ministério?', 'Música')
    await escolherNaLista('Quem pode ver?', 'Só o ministério Música')
    expect(
      screen.getByText(
        'Veem só as pessoas do ministério, quem for convocado e quem organiza a igreja.',
      ),
    ).toBeOnTheScreen()
    // De volta ao Geral, a opção some e a tela mostra quem passa a ver.
    await escolherNaLista('De qual ministério?', 'Geral (toda a igreja)')
    expect(escolhidaEm('Quem pode ver?')).toBe('Toda a igreja')
  })
})

describe('mudar depois de criado', () => {
  const caminho = `${BASE}/eventos/${EVENTO_ID}`

  function editar(
    papel: 'organizador' | 'membro',
    evento: ReturnType<typeof eventoDeTeste>,
    extras = {},
  ) {
    jest.mocked(useLocalSearchParams).mockReturnValue({ eventoId: EVENTO_ID })
    return renderizarTela(<TelaEditarEvento />, {
      papel,
      ministerios: papel === 'membro' ? LIDER_DA_MUSICA : [],
      rotas: {
        ...ROTAS,
        [`GET ${caminho}`]: ok(evento),
        [`PATCH ${caminho}`]: ok({ id: EVENTO_ID, versao: 9 }),
        ...extras,
      },
    })
  }

  test('a líder restringe ao ministério: só esse campo vai', async () => {
    const evento = eventoDeTeste({
      visibilidade: 'interna',
      ministerio: daMusica,
      possoOrganizar: true,
    })
    const { servidor } = await editar('membro', evento)
    await waitFor(() => expect(escolhidaEm('Quem pode ver?')).toBe('Toda a igreja'))
    await escolherNaLista('Quem pode ver?', 'Só o ministério Música')
    await userEvent.setup().press(screen.getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', caminho)).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', caminho)[0]?.corpo).toEqual({
      versao: evento.versao,
      soMinisterio: true,
    })
  })

  test('a organização passa o encontro da igreja toda para um ministério, visto só por ele', async () => {
    const evento = eventoDeTeste({ visibilidade: 'interna', ministerio: null })
    const { servidor } = await editar('organizador', evento)
    await waitFor(() => expect(escolhidaEm('De qual ministério?')).toBe('Geral (toda a igreja)'))
    await escolherNaLista('De qual ministério?', 'Música')
    await escolherNaLista('Quem pode ver?', 'Só o ministério Música')
    await userEvent.setup().press(screen.getByRole('button', { name: 'Salvar alterações' }))
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', caminho)).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', caminho)[0]?.corpo).toEqual({
      versao: evento.versao,
      ministerioId: MUSICA,
      soMinisterio: true,
    })
  })

  test('na repetição, vai para as próximas datas; sem mexer nele, não vai', async () => {
    const serie = {
      id: SERIE,
      regra: { frequencia: 'semanal', intervaloSemanas: 1, diasDaSemana: [6] },
      hora_local: '16:00:00',
      fuso: 'America/Sao_Paulo',
      duracao_min: 120,
      inicio_em: '2026-11-07',
      fim_em: null,
      titulo: 'Outro título',
      descricao: null,
      categoria: 'Encontro',
      local_id: null,
      versao: 4,
      estado: 'ativa',
      encerrada_em: null,
      ministerio_id: MUSICA,
      visibilidade: 'interna',
      so_ministerio: false,
      ocorrencias: [],
    }
    const daSerie = `${BASE}/series/${SERIE}`
    const rotas = {
      [`GET ${daSerie}`]: ok(serie),
      [`PATCH ${daSerie}`]: ok({ afetadas: 3, recriadas: 0 }),
    }
    // Esta data tem uma escolha própria (só o ministério), diferente da repetição.
    const evento = eventoDeTeste({
      serieId: SERIE,
      visibilidade: 'interna',
      soMinisterio: true,
      ministerio: daMusica,
    })
    const salvarNaRepeticao = async () => {
      const usuario = userEvent.setup()
      await usuario.press(screen.getByRole('radio', { name: 'Toda a repetição' }))
      await usuario.press(screen.getByRole('button', { name: 'Salvar alterações' }))
    }
    const primeira = await editar('organizador', evento, rotas)
    await screen.findByRole('radio', { name: 'Toda a repetição' })
    await salvarNaRepeticao()
    await waitFor(() => expect(pedidosPara(primeira.servidor, 'PATCH', daSerie)).toHaveLength(1))
    expect(pedidosPara(primeira.servidor, 'PATCH', daSerie)[0]?.corpo).not.toHaveProperty(
      'mudancas.soMinisterio',
    )
    await primeira.unmount()

    const segunda = await editar('organizador', evento, rotas)
    await screen.findByRole('radio', { name: 'Toda a repetição' })
    await escolherNaLista('Quem pode ver?', 'Aberto ao público')
    await escolherNaLista('Quem pode ver?', 'Só o ministério Música')
    await salvarNaRepeticao()
    await waitFor(() => expect(pedidosPara(segunda.servidor, 'PATCH', daSerie)).toHaveLength(1))
    expect(pedidosPara(segunda.servidor, 'PATCH', daSerie)[0]?.corpo).toMatchObject({
      mudancas: { soMinisterio: true },
    })
  })
})

test('a página do encontro diz que é só para o ministério', async () => {
  await renderizarTela(
    <MetaDoEvento
      evento={eventoDeTeste({
        visibilidade: 'interna',
        soMinisterio: true,
        ministerio: daMusica,
      })}
    />,
    { papel: 'membro', rotas: {} },
  )
  expect(await screen.findByText('Só para o ministério')).toBeOnTheScreen()
})
