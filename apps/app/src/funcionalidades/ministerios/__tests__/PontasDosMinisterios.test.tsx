/**
 * As pontas da página do ministério (ADR 0010, revisão de 29/11/2026): reativar com nome repetido
 * (A5), arquivar perguntando o destino dos encontros marcados (M2), sair e "Quero participar" (M3),
 * "Nomear líder" no ministério sem líder (B1), tirar gente do arquivado (B2) e a etiqueta que se
 * toca e escreve "arquivado" (B5).
 *
 * Contratos novos da API, simulados aqui: `GET /ministerios/:id` traz `encontrosFuturos`; o
 * `PATCH` de arquivar aceita `futurosParaOGeral`; a pessoa sai sozinha pela rota de tirar membro,
 * com o próprio `vinculoId`.
 */
import { act, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'

import type { DetalheDoMinisterio, PessoaDoMinisterio } from '@/servicos/contratoDosMinisterios'
import { escolherNaLista, seletorDe } from '@/testes/escolha'
import { BASE, MEU_VINCULO, PESSOAS, pedidosPara, renderizarTela } from '@/testes/telas'
import { HospedeiroDeToast } from '@/ui/Toast'
import { confirmarAgora, desfazerAgora, reiniciarDesfazer } from '@/ui/ToastComDesfazer'
import { confirmar } from '@/utilidades/confirmar'

import { acaoVaiParaBaixo } from '../../navegacao/TelaDoApp'
import { EtiquetaDoMinisterio } from '../EtiquetaDoMinisterio'
import { MeusMinisterios } from '../MeusMinisterios'
import { TelaEditarMinisterio } from '../TelaFormularioDoMinisterio'
import { TelaMinisterio } from '../TelaMinisterio'
import {
  filtrarPorMinisterio,
  filtroValido,
  fraseDaTrocaDeMinisterio,
  fraseDosEncontrosFuturos,
  ministerioDoFiltro,
} from '../textos'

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
jest.mock('@/utilidades/confirmar', () => ({ confirmar: jest.fn(async () => true) }))

const MUSICA = '55555555-5555-4555-8555-000000000001'
const RECEPCAO = '55555555-5555-4555-8555-000000000002'
const [ANA, BRUNO, CARLA] = PESSOAS as [
  (typeof PESSOAS)[0],
  (typeof PESSOAS)[0],
  (typeof PESSOAS)[0],
]
const ok = (corpo: unknown) => () => ({ status: 200, corpo })

function pessoa(p: (typeof PESSOAS)[0], funcao: 'lider' | 'membro'): PessoaDoMinisterio {
  return {
    vinculoId: p.vinculoId,
    nome: p.nome,
    papel: 'membro',
    funcao,
    desde: '2026-11-29T18:00:00.000Z',
    avatar: null,
    temFoto: false,
    fotoVersao: null,
  }
}

function detalhe(parcial: Partial<DetalheDoMinisterio> = {}): DetalheDoMinisterio {
  return {
    id: MUSICA,
    nome: 'Música',
    descricao: 'Louvor dos sábados.',
    areas: ['musica_cantar', 'musica_tocar'],
    arquivado: false,
    arquivadoEm: null,
    versao: 3,
    lideres: [pessoa(BRUNO, 'lider')],
    membros: [pessoa(CARLA, 'membro')],
    proximosEncontros: [],
    encontrosFuturos: 0,
    minhaFuncao: null,
    possoGerenciar: true,
    possoNomearLider: true,
    possoGerenciarMembros: true,
    possoCriarEncontro: true,
    ...parcial,
  }
}

/** O membro comum que só vê o ministério (sem nenhum botão de mexer). */
const SO_VE = {
  possoGerenciar: false,
  possoNomearLider: false,
  possoGerenciarMembros: false,
  possoCriarEncontro: false,
}

function abrir(papel: 'organizador' | 'membro', m: DetalheDoMinisterio, extras = {}) {
  jest.mocked(useLocalSearchParams).mockReturnValue({ ministerioId: m.id })
  return renderizarTela(
    <>
      <TelaMinisterio />
      <HospedeiroDeToast />
    </>,
    {
      papel,
      rotas: {
        [`GET ${BASE}/ministerios/${m.id}`]: ok(m),
        [`GET ${BASE}/interesses`]: ok({ pessoas: [], foraDaLista: 0 }),
        ...extras,
      },
    },
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarDesfazer()
  jest.mocked(useLocalSearchParams).mockReturnValue({})
  jest.mocked(confirmar).mockResolvedValue(true)
})
afterEach(async () => {
  await act(async () => desfazerAgora())
  reiniciarDesfazer()
})

describe('regras puras', () => {
  test('troca de ministério: quem deixa de cuidar e quem passa a cuidar, em frase inteira', () => {
    expect(fraseDaTrocaDeMinisterio('Música', 'Recepção')).toBe(
      'Os líderes de Música deixam de cuidar deste encontro e os de Recepção passam a cuidar.',
    )
    expect(fraseDaTrocaDeMinisterio(null, 'Recepção', { varios: true })).toBe(
      'Os líderes de Recepção passam a cuidar destes encontros, junto com a organização.',
    )
    expect(fraseDaTrocaDeMinisterio('Música', null)).toBe(
      'Os líderes de Música deixam de cuidar deste encontro. Ele fica só com a organização.',
    )
  })

  test('encontros marcados para frente, no singular e no plural', () => {
    expect(fraseDosEncontrosFuturos(1)).toBe('Há 1 encontro marcado para frente.')
    expect(fraseDosEncontrosFuturos(4)).toBe('Há 4 encontros marcados para frente.')
  })

  test('filtro da Agenda: "Geral" pede à API `geral` e mostra só os sem ministério', () => {
    expect(ministerioDoFiltro('geral')).toBe('geral')
    expect(ministerioDoFiltro(`ministerio:${MUSICA}`)).toBe(MUSICA)
    expect(ministerioDoFiltro('meus')).toBeNull()
    const eventos = [
      { id: 'a', ministerio: { id: MUSICA } },
      { id: 'b', ministerio: null },
    ]
    expect(filtrarPorMinisterio(eventos, 'geral', []).map((e) => e.id)).toEqual(['b'])
  })

  test('filtro que não existe mais (ministério arquivado, nenhum "meu") volta para "todos"', () => {
    const lista = [{ id: MUSICA }]
    expect(filtroValido(`ministerio:${RECEPCAO}`, lista, [])).toBe('todos')
    expect(filtroValido(`ministerio:${MUSICA}`, lista, [])).toBe(`ministerio:${MUSICA}`)
    expect(filtroValido('meus', lista, [])).toBe('todos')
    expect(filtroValido('meus', lista, [MUSICA])).toBe('meus')
    // Enquanto a lista não chegou, o filtro escolhido fica.
    expect(filtroValido(`ministerio:${RECEPCAO}`, undefined, [])).toBe(`ministerio:${RECEPCAO}`)
  })

  test('320 de largura (ou fonte grande): "Novo encontro" desce para baixo do título', () => {
    expect(acaoVaiParaBaixo(320, 1)).toBe(true)
    expect(acaoVaiParaBaixo(390, 1)).toBe(false)
    expect(acaoVaiParaBaixo(390, 1.2)).toBe(true)
    expect(acaoVaiParaBaixo(1024, 1.35)).toBe(true)
  })
})

describe('A5: reativar com nome repetido', () => {
  test('quem gerencia edita também o arquivado; o 409 oferece "Mudar o nome e reativar"', async () => {
    await abrir('organizador', detalhe({ arquivado: true }), {
      [`PATCH ${BASE}/ministerios/${MUSICA}`]: () => ({
        status: 409,
        corpo: { erro: 'nome_repetido', mensagem: 'Já existe um ministério com este nome.' },
      }),
    })
    const usuario = userEvent.setup()
    expect(await screen.findByRole('button', { name: 'Editar o ministério' })).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Reativar o ministério' }))
    expect(await screen.findByText('Já existe um ministério com este nome')).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Mudar o nome e reativar' }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/ministerios/[ministerioId]/editar',
      params: { ministerioId: MUSICA, reativar: '1' },
    })
  })

  test('na edição com `reativar`, salvar manda o nome novo e reativa junto', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ ministerioId: MUSICA, reativar: '1' })
    const { servidor } = await renderizarTela(<TelaEditarMinisterio />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/ministerios/${MUSICA}`]: ok(detalhe({ arquivado: true })),
        [`PATCH ${BASE}/ministerios/${MUSICA}`]: ok({ id: MUSICA, versao: 4 }),
      },
    })
    expect(await screen.findByText('Mude o nome para reativar')).toBeOnTheScreen()
    await fireEvent.changeText(screen.getByLabelText('Nome do ministério'), 'Música da manhã')
    await userEvent.setup().press(screen.getByRole('button', { name: 'Reativar' }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', `${BASE}/ministerios/${MUSICA}`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'PATCH', `${BASE}/ministerios/${MUSICA}`)[0]?.corpo).toMatchObject(
      { versao: 3, nome: 'Música da manhã', arquivado: false },
    )
  })
})

describe('M2: arquivar com encontros marcados', () => {
  test('diz quantos são e oferece passar para o Geral, manter no ministério ou cancelar', async () => {
    const { servidor } = await abrir('organizador', detalhe({ encontrosFuturos: 3 }), {
      [`PATCH ${BASE}/ministerios/${MUSICA}`]: ok({ id: MUSICA, versao: 4 }),
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: 'Arquivar o ministério' }))
    expect(await screen.findByText('Há 3 encontros marcados para frente.')).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Arquivar e manter no ministério' }),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeOnTheScreen()
    // "Cancelar" é a saída: sem "Fechar" no topo que faça o mesmo (pedido do dono, 30/11/2026).
    expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull()
    // Uma folha com três saídas: o diálogo de duas não é usado.
    expect(confirmar).not.toHaveBeenCalled()
    await usuario.press(
      screen.getByRole('button', { name: 'Arquivar e passar os encontros para o Geral' }),
    )
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', `${BASE}/ministerios/${MUSICA}`)[0]?.corpo).toEqual({
        versao: 3,
        arquivado: true,
        futurosParaOGeral: true,
      }),
    )
  })

  test('sem encontros pela frente, a pergunta simples de antes', async () => {
    const { servidor } = await abrir('organizador', detalhe({ encontrosFuturos: 0 }), {
      [`PATCH ${BASE}/ministerios/${MUSICA}`]: ok({ id: MUSICA, versao: 4 }),
    })
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Arquivar o ministério' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Arquivar o ministério Música?' }),
    )
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PATCH', `${BASE}/ministerios/${MUSICA}`)[0]?.corpo).toEqual({
        versao: 3,
        arquivado: true,
      }),
    )
  })
})

describe('M3: sair e entrar', () => {
  test('quem não participa vê "Quero participar", que abre o Tenho interesse com as áreas marcadas', async () => {
    await abrir('membro', detalhe(SO_VE))
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Quero participar' }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/tenho-interesse',
      params: { areas: 'musica_cantar,musica_tocar' },
    })
    expect(screen.queryByRole('button', { name: 'Sair do ministério' })).toBeNull()
  })

  test('ministério sem áreas: o botão leva ao Tenho interesse sem marcar nada, e diz isso', async () => {
    await abrir('membro', detalhe({ ...SO_VE, areas: [] }))
    expect(await screen.findByText(/Este ministério ainda não tem áreas ligadas/)).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Quero participar' }))
    expect(router.push).toHaveBeenCalledWith({ pathname: '/tenho-interesse', params: {} })
  })

  test('quem participa sai sozinho: pergunta, some da lista e só chama a API depois do Desfazer', async () => {
    const caminho = `${BASE}/ministerios/${MUSICA}/membros/${MEU_VINCULO}`
    const { servidor } = await abrir(
      'membro',
      detalhe({
        ...SO_VE,
        minhaFuncao: 'membro',
        membros: [pessoa(ANA, 'membro'), pessoa(CARLA, 'membro')],
      }),
      { [`DELETE ${caminho}`]: ok({ ok: true }) },
    )
    const usuario = userEvent.setup()
    expect(await screen.findByText('Ana Souza')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Quero participar' })).toBeNull()
    await usuario.press(await screen.findByRole('button', { name: 'Sair do ministério' }))
    expect(confirmar).toHaveBeenCalledWith(
      expect.objectContaining({ titulo: 'Sair do ministério Música?', destrutivo: true }),
    )
    expect(await screen.findByText('Saindo do ministério Música.')).toBeOnTheScreen()
    expect(screen.queryByText('Ana Souza')).toBeNull()
    expect(pedidosPara(servidor, 'DELETE', caminho)).toHaveLength(0)
    await act(async () => confirmarAgora())
    await waitFor(() => expect(pedidosPara(servidor, 'DELETE', caminho)).toHaveLength(1))
  })

  test('desistir na pergunta não tira ninguém', async () => {
    jest.mocked(confirmar).mockResolvedValue(false)
    await abrir(
      'membro',
      detalhe({ ...SO_VE, minhaFuncao: 'membro', membros: [pessoa(ANA, 'membro')] }),
    )
    await userEvent.setup().press(await screen.findByRole('button', { name: 'Sair do ministério' }))
    expect(screen.getByText('Ana Souza')).toBeOnTheScreen()
    expect(screen.queryByText('Saindo do ministério Música.')).toBeNull()
  })

  test('"Meus ministérios" vazio leva à lista e diz como pedir para participar', async () => {
    await renderizarTela(<MeusMinisterios />, { papel: 'membro' })
    const linha = await screen.findByRole('button', { name: /^Ver os ministérios da igreja/ })
    expect(screen.getByText(/toque em Quero participar/)).toBeOnTheScreen()
    await userEvent.setup().press(linha)
    expect(router.push).toHaveBeenCalledWith('/ministerios')
  })
})

describe('B1 e B2: líder e arquivado', () => {
  test('ministério sem líder: "Nomear líder" escolhe qualquer pessoa da igreja e nomeia com Desfazer', async () => {
    const caminho = `${BASE}/ministerios/${MUSICA}/lideres/${BRUNO.vinculoId}`
    const { servidor } = await abrir('organizador', detalhe({ lideres: [] }), {
      [`PUT ${caminho}`]: ok({ vinculoId: BRUNO.vinculoId, funcao: 'lider' }),
    })
    const usuario = userEvent.setup()
    expect(screen.queryByText(/Toque numa pessoa abaixo/)).toBeNull()
    await usuario.press(await screen.findByRole('button', { name: 'Nomear líder' }))
    // O Bruno não está no ministério: o PUT de líder também o acrescenta.
    await waitFor(() => seletorDe('Quem vai liderar'))
    await escolherNaLista('Quem vai liderar', 'Bruno Lima')
    await usuario.press(screen.getByRole('button', { name: 'Nomear Bruno' }))
    expect(await screen.findByText(/Bruno vai ser líder do ministério Música/)).toBeOnTheScreen()
    expect(screen.getByText('Virando líder')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'PUT', caminho)).toHaveLength(0)
    await act(async () => confirmarAgora())
    await waitFor(() => expect(pedidosPara(servidor, 'PUT', caminho)).toHaveLength(1))
  })

  test('arquivado: a organização ainda tira gente do ministério', async () => {
    await abrir('organizador', detalhe({ arquivado: true, possoGerenciarMembros: false }))
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: 'Carla Dias. Membro' }))
    expect(await screen.findByRole('button', { name: 'Tirar do ministério' })).toBeOnTheScreen()
  })

  test('arquivado, para o membro comum: nada de tirar nem de participar', async () => {
    await abrir('membro', detalhe({ ...SO_VE, arquivado: true }))
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: 'Carla Dias. Membro' }))
    expect(
      await screen.findByRole('button', { name: 'Ver a ficha na comunidade' }),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Tirar do ministério' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Quero participar' })).toBeNull()
  })
})

describe('B5: a etiqueta do ministério', () => {
  test('"arquivado" escrito para todos; tocável abre a página do ministério', async () => {
    await renderizarTela(
      <EtiquetaDoMinisterio ministerio={{ id: MUSICA, nome: 'Música', arquivado: true }} tocavel />,
    )
    expect(await screen.findByText('Música (arquivado)')).toBeOnTheScreen()
    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Ministério Música, arquivado' }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/ministerios/[ministerioId]',
      params: { ministerioId: MUSICA },
    })
  })

  test('dentro de uma linha (sem `tocavel`) continua só etiqueta, sem botão próprio', async () => {
    await renderizarTela(
      <EtiquetaDoMinisterio ministerio={{ id: MUSICA, nome: 'Música', arquivado: false }} />,
    )
    expect(await screen.findByLabelText('Ministério Música')).toBeOnTheScreen()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
