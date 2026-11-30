import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import { BASE, pedidosPara, renderizarTela } from '@/testes/telas'
import { confirmarAgora, desfazerAgora, reiniciarDesfazer } from '@/ui/ToastComDesfazer'
import { abrirLink } from '@/utilidades/compartilhar'

import {
  contagemPorEstado,
  proximosPassos,
  resumoDaContagem,
  separarPorEstado,
  textoDoAcompanhamento,
  tituloDaSecao,
  type AcompanhamentoDaPessoa,
} from '../acompanhamento'
import { TelaQuemQuerAjudar } from '../TelaQuemQuerAjudar'

/**
 * Acompanhamento de quem quer ajudar (D86): "Novos primeiro" com a contagem por estado, a folha
 * da pessoa (quem é, áreas, recado, WhatsApp e os botões), "Chamar no WhatsApp" já marcando "Vou
 * falar" e "Limpar a lista", tudo com Desfazer: a API só é chamada depois da contagem.
 */

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => true),
    setParams: jest.fn(),
  },
  Stack: { Screen: () => null },
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
}))
jest.mock('@/utilidades/compartilhar', () => ({
  ...jest.requireActual('@/utilidades/compartilhar'),
  abrirLink: jest.fn(async () => true),
}))

const ok = (corpo: unknown) => () => ({ status: 200, corpo })

const acompanhamento = (
  estado: AcompanhamentoDaPessoa['estado'],
  porNome: string | null = null,
  porMim = false,
): AcompanhamentoDaPessoa => ({
  estado,
  porNome,
  porMim,
  em: estado === 'novo' ? null : '2026-11-28T12:00:00.000Z',
})

const pessoa = (
  vinculoId: string,
  nome: string,
  areas: string[],
  a: AcompanhamentoDaPessoa,
  extra: { whatsapp?: string | null; observacao?: string | null; areasNovas?: string[] } = {},
) => ({
  vinculoId,
  nome,
  areas,
  observacao: extra.observacao ?? null,
  atualizadoEm: '2026-11-29T12:00:00.000Z',
  avatar: null,
  temFoto: false,
  fotoVersao: null,
  papel: 'membro',
  desde: '2026-02-01T12:00:00.000Z',
  whatsapp: extra.whatsapp ?? null,
  areasNovas: extra.areasNovas ?? (a.estado === 'novo' ? areas : []),
  acompanhamento: a,
})

const LISTA = {
  pessoas: [
    pessoa('v1', 'Ana Lima', ['cozinha', 'musica_tocar'], acompanhamento('novo'), {
      whatsapp: '+55 11 91234-5678',
      observacao: 'Toco violão',
    }),
    pessoa('v2', 'Beto Reis', ['recepcao'], acompanhamento('vou_falar', 'Olga Dias')),
    pessoa('v3', 'Caio Melo', ['saude'], acompanhamento('conversamos', 'Ana Souza', true)),
  ],
  foraDaLista: 0,
}

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarDesfazer()
})
afterEach(async () => {
  await act(async () => desfazerAgora())
  reiniciarDesfazer()
})

async function abrir(rotas: Record<string, () => { status: number; corpo: unknown }> = {}) {
  return renderizarTela(<TelaQuemQuerAjudar />, {
    papel: 'organizador',
    rotas: { [`GET ${BASE}/interesses`]: ok(LISTA), ...rotas },
  })
}

describe('Quem quer ajudar: acompanhamento (D86)', () => {
  test('novos primeiro, com a contagem por estado e quem vai falar com quem', async () => {
    await abrir()
    expect(await screen.findByText('3 pessoas querem ajudar')).toBeOnTheScreen()
    expect(screen.getByText('1 novo, 1 com alguém para falar, 1 já atendido')).toBeOnTheScreen()
    const arvore = JSON.stringify(screen.toJSON())
    expect(arvore.indexOf('Novo (1)')).toBeLessThan(arvore.indexOf('Alguém vai falar (1)'))
    expect(arvore.indexOf('Alguém vai falar (1)')).toBeLessThan(
      arvore.indexOf('Já conversamos (1)'),
    )
    expect(screen.getByText(/Olga vai falar com Beto/)).toBeOnTheScreen()
    expect(screen.getByText(/Você já conversou com Caio/)).toBeOnTheScreen()
  })

  test('tocar na pessoa mostra quem é; "Chamar no WhatsApp" abre e marca "Vou falar" depois do Desfazer', async () => {
    const { servidor } = await abrir({
      [`PUT ${BASE}/interesses/v1/acompanhamento`]: ok({ vinculoId: 'v1', estado: 'vou_falar' }),
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: /^Ana Lima\. Novo/ }))
    expect(screen.getByText('Membro')).toBeOnTheScreen()
    expect(screen.getByText('Na comunidade desde 01/02/2026')).toBeOnTheScreen()
    expect(screen.getByText('• Música: tocar (marcou agora)')).toBeOnTheScreen()
    expect(screen.getByText('Toco violão')).toBeOnTheScreen()

    await usuario.press(screen.getByRole('button', { name: 'Chamar no WhatsApp' }))
    expect(abrirLink).toHaveBeenCalledWith('https://wa.me/5511912345678')
    expect(pedidosPara(servidor, 'PUT', `${BASE}/interesses/v1/acompanhamento`)).toHaveLength(0)
    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PUT', `${BASE}/interesses/v1/acompanhamento`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'PUT', `${BASE}/interesses/v1/acompanhamento`)[0]?.corpo).toEqual({
      estado: 'vou_falar',
    })
  })

  test('sem WhatsApp no perfil: a folha diz e oferece a ficha; Desfazer não manda nada', async () => {
    const { servidor } = await abrir()
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: /^Beto Reis\./ }))
    expect(
      screen.getByText(
        'Beto não pôs WhatsApp no perfil. Converse no próximo encontro ou veja na ficha se há e-mail.',
      ),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Ver a ficha na comunidade' })).toBeOnTheScreen()
    await usuario.press(screen.getByRole('button', { name: 'Já conversamos' }))
    await act(async () => desfazerAgora())
    expect(pedidosPara(servidor, 'PUT', `${BASE}/interesses/v2/acompanhamento`)).toHaveLength(0)
    expect(screen.getByText(/Olga vai falar com Beto/)).toBeOnTheScreen()
  })

  test('"Limpar a lista" tira quem já conversou e só chama a API depois da contagem', async () => {
    const { servidor } = await abrir({
      [`POST ${BASE}/interesses/limpar`]: ok({ tiradas: ['v3'] }),
    })
    await usuario().press(await screen.findByRole('button', { name: 'Limpar a lista' }))
    expect(screen.queryByText('Caio Melo')).toBeNull()
    expect(pedidosPara(servidor, 'POST', `${BASE}/interesses/limpar`)).toHaveLength(0)
    await act(async () => confirmarAgora())
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${BASE}/interesses/limpar`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'POST', `${BASE}/interesses/limpar`)[0]?.corpo).toEqual({
      vinculoIds: ['v3'],
    })
  })

  test('API antiga (sem acompanhamento): todo mundo aparece como novo', async () => {
    await renderizarTela(<TelaQuemQuerAjudar />, {
      papel: 'organizador',
      rotas: {
        [`GET ${BASE}/interesses`]: ok({
          pessoas: [{ vinculoId: 'v9', nome: 'Zeca', areas: ['cozinha'], observacao: null }],
        }),
      },
    })
    expect(await screen.findByText('Novo (1)')).toBeOnTheScreen()
  })
})

function usuario() {
  return userEvent.setup()
}

describe('regras do acompanhamento (puras)', () => {
  const lista = LISTA.pessoas
  test('contagem, resumo e seções na ordem', () => {
    expect(contagemPorEstado(lista)).toEqual({ novo: 1, vou_falar: 1, conversamos: 1 })
    expect(resumoDaContagem([lista[0]!])).toBe('1 novo')
    expect(separarPorEstado(lista).map((s) => s.estado)).toEqual([
      'novo',
      'vou_falar',
      'conversamos',
    ])
    expect(tituloDaSecao('novo', 3)).toBe('Novos (3)')
  })

  test('quem cuida, em palavras, com o nome de quem saiu da liderança escondido', () => {
    expect(textoDoAcompanhamento(lista[1]!)).toBe('Olga vai falar com Beto')
    expect(
      textoDoAcompanhamento({ ...lista[1]!, acompanhamento: acompanhamento('vou_falar') }),
    ).toBe('Alguém da liderança vai falar com Beto')
    expect(textoDoAcompanhamento(lista[0]!)).toBe('Novo: ninguém da liderança falou ainda')
  })

  test('os botões oferecem só o que muda, "Voltar para Novo" por último', () => {
    expect(proximosPassos('novo').map((p) => p.titulo)).toEqual([
      'Vou falar com a pessoa',
      'Já conversamos',
    ])
    expect(proximosPassos('vou_falar').map((p) => p.titulo)).toEqual([
      'Já conversamos',
      'Voltar para Novo',
    ])
  })
})

describe('Quem quer ajudar do líder do ministério (ADR 0010, M4, M5)', () => {
  const LIDER = [{ id: 'm1', nome: 'Música', funcao: 'lider' as const }]
  const ministerio = (areas: string[]) => ({
    id: 'm1',
    nome: 'Música',
    descricao: null,
    areas,
    arquivado: false,
    versao: 1,
    pessoas: 1,
    lideres: [{ vinculoId: 'eu', nome: 'Ana Souza' }],
    minhaFuncao: 'lider',
  })
  const ministerios = (areas: string[]) =>
    ok({ ministerios: [ministerio(areas)], euLidero: ['m1'], euParticipo: ['m1'] })

  test('o WhatsApp vem para o líder: "Chamar no WhatsApp" aparece; sem número, o caminho verdadeiro', async () => {
    await renderizarTela(<TelaQuemQuerAjudar />, {
      papel: 'membro',
      ministerios: LIDER,
      rotas: {
        [`GET ${BASE}/interesses`]: ok({
          pessoas: [
            pessoa('v1', 'Ana Lima', ['musica_tocar'], acompanhamento('novo'), {
              whatsapp: '+55 11 91234-5678',
            }),
            pessoa('v2', 'Beto Reis', ['musica_cantar'], acompanhamento('novo')),
          ],
          foraDaLista: 0,
        }),
        [`GET ${BASE}/ministerios`]: ministerios(['musica_tocar', 'musica_cantar']),
      },
    })
    const usuario = userEvent.setup()
    await usuario.press(await screen.findByRole('button', { name: /^Ana Lima\./ }))
    await usuario.press(screen.getByRole('button', { name: 'Chamar no WhatsApp' }))
    expect(abrirLink).toHaveBeenCalledWith('https://wa.me/5511912345678')
    await act(async () => desfazerAgora())

    await usuario.press(screen.getByRole('button', { name: /^Beto Reis\./ }))
    expect(
      screen.getByText(
        'Beto não pôs WhatsApp no perfil. Converse no próximo encontro ou peça ajuda à organização.',
      ),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Chamar no WhatsApp' })).toBeNull()
  })

  test('ministério sem área ligada: o vazio diz o porquê e leva ao ministério, sem "Marcar os meus"', async () => {
    await renderizarTela(<TelaQuemQuerAjudar />, {
      papel: 'membro',
      ministerios: LIDER,
      rotas: {
        [`GET ${BASE}/interesses`]: ok({ pessoas: [], foraDaLista: 0 }),
        [`GET ${BASE}/ministerios`]: ministerios([]),
      },
    })
    expect(
      await screen.findByText(
        'O ministério Música ainda não está ligado a nenhuma área de interesse. Peça à organização para ligar.',
      ),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Marcar os meus' })).toBeNull()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Abrir o ministério Música' }))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/ministerios/[ministerioId]',
      params: { ministerioId: 'm1' },
    })
  })

  test('com áreas ligadas e ninguém ainda: o vazio do líder não manda marcar as próprias áreas', async () => {
    await renderizarTela(<TelaQuemQuerAjudar />, {
      papel: 'membro',
      ministerios: LIDER,
      rotas: {
        [`GET ${BASE}/interesses`]: ok({ pessoas: [], foraDaLista: 0 }),
        [`GET ${BASE}/ministerios`]: ministerios(['musica_tocar']),
      },
    })
    expect(
      await screen.findByText('Ninguém marcou as áreas do seu ministério ainda.'),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Marcar os meus' })).toBeNull()
  })
})
