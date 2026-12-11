import { screen, userEvent, waitFor } from '@testing-library/react-native'
import { versiculoDoDia } from '@uj/conteudo'
import { router } from 'expo-router'

import { momentoDeTeste } from '@/testes/momento'
import { BASE, renderizarTela } from '@/testes/telas'

import {
  comecoDoVersiculo,
  reiniciarVersiculoDaSessao,
  semColchetes,
} from '../../versiculo/CartaoDoVersiculo'
import { resumoDasAreas } from '../../interesses/ConviteDoInteresse'
import { rotuloDoDia } from '../SuaSemana'
import { TelaInicio } from '../TelaInicio'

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

const INICIO_VAZIO = {
  proximosEventos: [],
  minhasEscalas: [],
  minhasTarefas: [],
  substituicoesAbertas: 0,
  // Sem encontro marcado: o cartão do momento é o vazio; a semana e o versículo são o que se testa aqui.
  momento: momentoDeTeste({ evento: null, estado: null, minutosParaInicio: null }),
}

/** Terça, 1/12/2026, meio-dia em Brasília: o relógio do servidor que o Início usa. */
const AGORA = '2026-12-01T15:00:00.000Z'

const SEMANA = [
  {
    id: 'e1',
    titulo: 'Culto Jovem',
    inicio: '2026-12-01T22:00:00.000Z',
    duracaoMin: 90,
    status: 'publicado',
    localNome: 'Salão da igreja',
    escala: [
      { nome: 'Rafa', funcao: 'violão', estado: 'pendente', etapaTitulo: 'Louvor', eu: true },
      { nome: 'Ana', funcao: 'vocal', estado: 'confirmada', etapaTitulo: 'Louvor', eu: false },
      { nome: 'Beto', funcao: 'projeção', estado: 'pendente', etapaTitulo: null, eu: false },
      { nome: 'Caio', funcao: 'som', estado: 'confirmada', etapaTitulo: null, eu: false },
      { nome: 'Duda', funcao: 'recepção', estado: 'confirmada', etapaTitulo: null, eu: false },
      { nome: 'Eva', funcao: 'oração', estado: 'confirmada', etapaTitulo: null, eu: false },
    ],
  },
  {
    id: 'e2',
    titulo: 'Ensaio do louvor',
    inicio: '2026-12-02T23:00:00.000Z',
    duracaoMin: 60,
    status: 'publicado',
    localNome: null,
    escala: [],
  },
]

const INICIO_DA_SEMANA = {
  ...INICIO_VAZIO,
  momento: momentoDeTeste({ evento: null, estado: null, minutosParaInicio: null, agora: AGORA }),
  semana: SEMANA,
}

const ok = (corpo: unknown) => () => ({ status: 200, corpo })
const rotasDeBase = (inicio: unknown = { ...INICIO_VAZIO, semana: [] }, extras = {}) => ({
  [`GET ${BASE}/inicio`]: ok(inicio),
  ...extras,
})

const PESSOA = {
  observacao: null,
  atualizadoEm: AGORA,
  avatar: null,
  temFoto: false,
  fotoVersao: null,
}

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarVersiculoDaSessao()
})

describe('texto do versículo na exibição (Q7)', () => {
  test('os colchetes do tradutor saem, as palavras ficam', () => {
    expect(semColchetes('Não [fostes] vós [que] me escolhestes')).toBe(
      'Não fostes vós que me escolhestes',
    )
    expect(semColchetes('Sem colchete nenhum')).toBe('Sem colchete nenhum')
  })

  test('o começo traz as primeiras palavras entre aspas e reticências, sem pontuação solta', () => {
    expect(
      comecoDoVersiculo('Não [fostes] vós que me escolhestes, mas eu vos escolhi e vos nomeei'),
    ).toBe('“Não fostes vós que me escolhestes, mas…”')
    // Curto demais para cortar: inteiro, sem reticências.
    expect(comecoDoVersiculo('Deus é amor.')).toBe('“Deus é amor”')
  })
})

describe('versículo do dia no Início', () => {
  test('uma linha recolhida com o começo do texto; tocar abre o texto inteiro, a tradução e a atribuição', async () => {
    const v = versiculoDoDia(new Date())
    await renderizarTela(<TelaInicio />, { rotas: rotasDeBase() })

    const botao = await screen.findByRole('button', {
      name: `Versículo do dia, ${v.referencia}. Recolhido. Toque para ler.`,
    })
    expect(botao).toBeCollapsed()
    await screen.findByText('Sua semana')
    // Recolhido: o começo do texto entre aspas, sem o texto inteiro, sem a tradução e sem colchetes.
    expect(screen.getByText(comecoDoVersiculo(v.texto))).toBeOnTheScreen()
    expect(screen.queryByText(semColchetes(v.texto))).toBeNull()
    expect(screen.queryByText(/BLIVRE/)).toBeNull()
    expect(screen.queryByText(/[[\]]/)).toBeNull()

    const usuario = userEvent.setup()
    await usuario.press(botao)

    expect(screen.getByText(semColchetes(v.texto))).toBeOnTheScreen()
    expect(screen.getByText(`${v.referencia} · BLIVRE`)).toBeOnTheScreen()
    // A atribuição da licença segue ao alcance enquanto o texto está aberto.
    await usuario.press(screen.getByRole('button', { name: /^Sobre a tradução: Bíblia Livre/ }))
    expect(router.push).toHaveBeenCalledWith('/versiculo/traducao')
    // "Horário e notificação" saiu do cartão: mora no Perfil e na tela cheia.
    expect(screen.queryByRole('button', { name: /^Horário e notificação/ })).toBeNull()
    const aberto = screen.getByRole('button', {
      name: `Versículo do dia, ${v.referencia}. Aberto. Toque para recolher.`,
    })
    expect(aberto).toBeExpanded()

    await usuario.press(aberto)
    expect(screen.queryByText(semColchetes(v.texto))).toBeNull()
    expect(
      screen.getByRole('button', {
        name: `Versículo do dia, ${v.referencia}. Recolhido. Toque para ler.`,
      }),
    ).toBeCollapsed()
  })

  test('a linha que abre e recolhe tem alvo de pelo menos 44 pt', async () => {
    const v = versiculoDoDia(new Date())
    await renderizarTela(<TelaInicio />, { rotas: rotasDeBase() })
    const botao = await screen.findByRole('button', {
      name: `Versículo do dia, ${v.referencia}. Recolhido. Toque para ler.`,
    })
    await screen.findByText('Sua semana')
    const estilo = (Array.isArray(botao.props.style) ? botao.props.style : [botao.props.style])
      .flat()
      .reduce(
        (a: Record<string, unknown>, s: Record<string, unknown> | null) => ({ ...a, ...s }),
        {},
      )
    expect(estilo.minHeight).toBeGreaterThanOrEqual(44)
  })
})

describe('Sua semana (D85)', () => {
  test('cada dia com os encontros; a sua parte primeiro, com a situação em palavra; a escala resumida', async () => {
    await renderizarTela(<TelaInicio />, { papel: 'membro', rotas: rotasDeBase(INICIO_DA_SEMANA) })
    expect(await screen.findByText('Sua semana')).toBeOnTheScreen()
    expect(screen.getByText('Hoje')).toBeOnTheScreen()
    expect(screen.getByText('Amanhã')).toBeOnTheScreen()
    expect(screen.getByText('Você: Louvor · Violão')).toBeOnTheScreen()
    expect(screen.getByText('Aguardando resposta')).toBeOnTheScreen()
    expect(screen.getByText('Ana · Louvor · Vocal')).toBeOnTheScreen()
    // Quatro pessoas à mostra; a quinta vira "e mais 1 pessoa".
    expect(screen.queryByText(/^Eva/)).toBeNull()
    expect(screen.getByText('e mais 1 pessoa')).toBeOnTheScreen()
    expect(screen.getByText('Ninguém foi convocado para servir ainda.')).toBeOnTheScreen()
    // Cada dia da faixa é um botão que diz o que há nele (D113).
    expect(screen.getByRole('button', { name: 'Hoje, 1 encontro' })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Amanhã, 1 encontro' })).toBeOnTheScreen()
    expect(
      screen.getByRole('button', { name: 'Sábado, 5 de dezembro, nenhum encontro' }),
    ).toBeOnTheScreen()
  })

  describe('sem repetir o cartão do alto e com os dias tocáveis (D113)', () => {
    const proximo = (id: string, titulo: string, inicio: string) => ({
      id,
      titulo,
      inicio,
      categoria: 'culto',
      duracaoMin: 60,
      status: 'publicado',
      localNome: null,
      localTipo: null,
    })
    const comDestaque = (semana: unknown[], proximos: unknown[] = []) => ({
      ...INICIO_VAZIO,
      proximosEventos: proximos,
      momento: momentoDeTeste({
        agora: AGORA,
        evento: {
          ...momentoDeTeste().evento!,
          id: 'e1',
          titulo: 'Culto Jovem',
          inicio: '2026-12-01T22:00:00.000Z',
        },
      }),
      semana,
    })

    test('o encontro em destaque não aparece de novo na semana; os outros sim', async () => {
      await renderizarTela(<TelaInicio />, {
        papel: 'membro',
        rotas: rotasDeBase(comDestaque(SEMANA)),
      })
      expect(
        await screen.findByRole('button', { name: /^20:00, Ensaio do louvor\./ }),
      ).toBeOnTheScreen()
      expect(screen.queryByRole('button', { name: /^19:00, Culto Jovem\./ })).toBeNull()
    })

    test('tocar no dia mostra o que há nele, inclusive o do destaque; "Ver a semana toda" desfaz', async () => {
      await renderizarTela(<TelaInicio />, {
        papel: 'membro',
        rotas: rotasDeBase(comDestaque(SEMANA)),
      })
      const usuario = userEvent.setup()
      const hoje = await screen.findByRole('button', { name: 'Hoje, 1 encontro' })
      expect(hoje).not.toBeSelected()
      await usuario.press(hoje)
      expect(screen.getByRole('button', { name: 'Hoje, 1 encontro' })).toBeSelected()
      expect(screen.getByRole('button', { name: /^19:00, Culto Jovem\./ })).toBeOnTheScreen()
      expect(screen.queryByRole('button', { name: /^20:00, Ensaio do louvor\./ })).toBeNull()

      await usuario.press(screen.getByRole('button', { name: 'Ver a semana toda' }))
      expect(screen.getByRole('button', { name: /^20:00, Ensaio do louvor\./ })).toBeOnTheScreen()
      expect(screen.queryByRole('button', { name: /^19:00, Culto Jovem\./ })).toBeNull()
    })

    test('só o do destaque na semana: diz que não há outro e mostra os de depois', async () => {
      await renderizarTela(<TelaInicio />, {
        papel: 'membro',
        rotas: rotasDeBase(
          comDestaque(SEMANA.slice(0, 1), [
            proximo('e1', 'Culto Jovem', '2026-12-01T22:00:00.000Z'),
            proximo('e9', 'Vigília', '2026-12-12T22:00:00.000Z'),
          ]),
        ),
      })
      expect(
        await screen.findByText('Nenhum outro encontro nos próximos 7 dias.'),
      ).toBeOnTheScreen()
      expect(screen.getByText('Sábado, 12 de dezembro · 19:00')).toBeOnTheScreen()
      await userEvent.setup().press(screen.getByRole('button', { name: /^Vigília/ }))
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/evento/[eventoId]',
        params: { eventoId: 'e9' },
      })
    })

    test('quem organiza marca um encontro no dia tocado; o membro não vê o botão', async () => {
      await renderizarTela(<TelaInicio />, {
        papel: 'organizador',
        rotas: rotasDeBase(comDestaque(SEMANA)),
      })
      const usuario = userEvent.setup()
      expect(await screen.findByRole('button', { name: 'Novo encontro' })).toBeOnTheScreen()
      await usuario.press(
        screen.getByRole('button', { name: 'Sábado, 5 de dezembro, nenhum encontro' }),
      )
      expect(screen.getByText('Nenhum encontro neste dia.')).toBeOnTheScreen()
      await usuario.press(screen.getByRole('button', { name: 'Novo encontro neste dia' }))
      await usuario.press(await screen.findByRole('button', { name: /^Em branco/ }))
      // A folha fecha antes de navegar.
      await waitFor(() =>
        expect(router.push).toHaveBeenCalledWith({
          pathname: '/evento/novo',
          params: { data: '2026-12-05' },
        }),
      )
    })

    test('membro: sem "Novo encontro"', async () => {
      await renderizarTela(<TelaInicio />, {
        papel: 'membro',
        rotas: rotasDeBase(comDestaque(SEMANA)),
      })
      await screen.findByText('Sua semana')
      expect(screen.queryByRole('button', { name: /^Novo encontro/ })).toBeNull()
    })

    test('sem encontro marcado, o cartão do alto já diz "Marcar o próximo encontro": um botão só', async () => {
      await renderizarTela(<TelaInicio />, { papel: 'organizador', rotas: rotasDeBase() })
      await screen.findByText('Sua semana')
      expect(screen.queryByRole('button', { name: 'Novo encontro' })).toBeNull()
    })
  })

  test('tocar no encontro abre o encontro', async () => {
    await renderizarTela(<TelaInicio />, { papel: 'membro', rotas: rotasDeBase(INICIO_DA_SEMANA) })
    const cartao = await screen.findByRole('button', { name: /^19:00, Culto Jovem\./ })
    await userEvent.setup().press(cartao)
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/evento/[eventoId]',
      params: { eventoId: 'e1' },
    })
  })

  test('semana vazia: uma frase, sem lista', async () => {
    await renderizarTela(<TelaInicio />, { papel: 'membro', rotas: rotasDeBase() })
    expect(await screen.findByText(/^Nenhum encontro nos próximos 7 dias\./)).toBeOnTheScreen()
  })

  test('"Seu resumo" saiu do Início', async () => {
    await renderizarTela(<TelaInicio />, { papel: 'membro', rotas: rotasDeBase(INICIO_DA_SEMANA) })
    await screen.findByText('Sua semana')
    expect(screen.queryByText('Seu resumo')).toBeNull()
  })

  test('rotuloDoDia: hoje, amanhã e por extenso', () => {
    expect(rotuloDoDia('2026-12-01', '2026-12-01')).toBe('Hoje')
    expect(rotuloDoDia('2026-12-02', '2026-12-01')).toBe('Amanhã')
    expect(rotuloDoDia('2026-12-05', '2026-12-01')).toBe('Sábado, 5 de dezembro')
  })
})

describe('Tenho interesse no Início (D85)', () => {
  test('quem não marcou nada vê o convite, que leva à tela', async () => {
    await renderizarTela(<TelaInicio />, {
      papel: 'membro',
      rotas: rotasDeBase(undefined, {
        [`GET ${BASE}/interesses/meus`]: ok({ areas: [], observacao: null, atualizadoEm: null }),
      }),
    })
    expect(await screen.findByText('Onde você quer servir?')).toBeOnTheScreen()
    await userEvent.setup().press(screen.getByRole('button', { name: 'Escolher áreas' }))
    expect(router.push).toHaveBeenCalledWith('/tenho-interesse')
  })

  test('quem marcou vê as áreas numa linha e pode mudar', async () => {
    await renderizarTela(<TelaInicio />, {
      papel: 'membro',
      rotas: rotasDeBase(undefined, {
        [`GET ${BASE}/interesses/meus`]: ok({
          areas: ['musica_tocar', 'recepcao', 'cozinha'],
          observacao: null,
          atualizadoEm: AGORA,
        }),
      }),
    })
    expect(await screen.findByText('Música: tocar, Recepção e mais 1')).toBeOnTheScreen()
    expect(screen.queryByText('Onde você quer servir?')).toBeNull()
  })

  test('a liderança vê quantas pessoas querem ajudar e vai para a lista', async () => {
    await renderizarTela(<TelaInicio />, {
      papel: 'organizador',
      rotas: rotasDeBase(undefined, {
        [`GET ${BASE}/interesses/meus`]: ok({ areas: [], observacao: null, atualizadoEm: null }),
        [`GET ${BASE}/interesses`]: ok({
          pessoas: [
            { ...PESSOA, vinculoId: 'v1', nome: 'Ana', areas: ['cozinha'] },
            { ...PESSOA, vinculoId: 'v2', nome: 'Beto', areas: ['asa'] },
          ],
        }),
      }),
    })
    const linha = await screen.findByRole('button', { name: '2 pessoas querem ajudar' })
    await userEvent.setup().press(linha)
    expect(router.push).toHaveBeenCalledWith('/quem-quer-ajudar')
  })

  test('com o acompanhamento (D86), o cartão diz quantas pessoas ainda são novas', async () => {
    const acompanhamento = (estado: string) => ({ estado, porNome: null, porMim: false, em: null })
    await renderizarTela(<TelaInicio />, {
      papel: 'organizador',
      rotas: rotasDeBase(undefined, {
        [`GET ${BASE}/interesses/meus`]: ok({ areas: [], observacao: null, atualizadoEm: null }),
        [`GET ${BASE}/interesses`]: ok({
          pessoas: [
            { ...PESSOA, vinculoId: 'v1', nome: 'Ana', acompanhamento: acompanhamento('novo') },
            {
              ...PESSOA,
              vinculoId: 'v2',
              nome: 'Beto',
              acompanhamento: acompanhamento('conversamos'),
            },
          ],
          foraDaLista: 0,
        }),
      }),
    })
    expect(
      await screen.findByRole('button', { name: '2 pessoas querem ajudar. 1 nova para ver' }),
    ).toBeOnTheScreen()
  })

  test('API sem a rota: nada aparece e o Início segue', async () => {
    await renderizarTela(<TelaInicio />, { papel: 'membro', rotas: rotasDeBase() })
    await screen.findByText('Sua semana')
    expect(screen.queryByText('Onde você quer servir?')).toBeNull()
  })

  test('resumoDasAreas: as duas primeiras e "e mais N", só o que existe no catálogo', () => {
    expect(resumoDasAreas(['cozinha'])).toBe('Cozinha')
    expect(resumoDasAreas(['cozinha', 'desbravadores'])).toBe('Cozinha, Desbravadores')
    expect(resumoDasAreas(['a-que-sumiu', 'cozinha'])).toBe('Cozinha')
  })
})
