import { screen, userEvent } from '@testing-library/react-native'
import { useLocalSearchParams } from 'expo-router'

import { ETAPAS, EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import { eventoDoMomento, inicioComMomento, momentoDeTeste } from '@/testes/momento'
import { BASE, PESSOAS, renderizarTela } from '@/testes/telas'

import { TelaConteudo } from '../../conteudos/TelaConteudo'
import { FolhaDeAdicionarMusicas, TEXTO_PECA_A_ORGANIZACAO } from '../FolhaDeAdicionarMusicas'
import { TelaLouvor } from '../TelaLouvor'

/**
 * O líder de um ministério no Louvor e na biblioteca (ADR 0010, A1, E3): cadastra música nova
 * (`conteudo.cadastrar`), vê "Convocar" na banda do encontro do ministério dele e só dele; quem
 * não organiza nem lidera lê "Peça à organização para cadastrar a música" no lugar do botão.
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

const LIDER_DA_MUSICA = [{ id: 'm1', nome: 'Música', funcao: 'lider' as const }]
const LIDER_DA_RECEPCAO = [{ id: 'm2', nome: 'Recepção', funcao: 'lider' as const }]
const MUSICA_NA_BIBLIOTECA = {
  id: '99999999-9999-4999-8999-000000000009',
  titulo: 'Outra canção',
  artista: null,
  tom: 'C',
  arquivada: false,
  temCifra: true,
  temPdf: false,
}

beforeEach(() => jest.clearAllMocks())

function rotasDoEncontroDaMusica(possoOrganizar?: boolean) {
  return {
    [`GET ${BASE}/inicio`]: () => ({
      status: 200,
      corpo: inicioComMomento(momentoDeTeste({ evento: eventoDoMomento({ id: EVENTO_ID }) })),
    }),
    [`GET ${BASE}/eventos/${EVENTO_ID}`]: () => ({
      status: 200,
      corpo: eventoDeTeste({
        ministerio: { id: 'm1', nome: 'Música' },
        ...(possoOrganizar !== undefined ? { possoOrganizar } : {}),
        atribuicoes: [
          {
            id: 'atr-1',
            etapaId: ETAPAS[1],
            vinculoId: PESSOAS[1]!.vinculoId,
            funcao: 'Violão',
            estado: 'pendente',
            nome: 'Bruno Lima',
          },
        ],
      }),
    }),
  }
}

describe('Louvor do líder do ministério (E3)', () => {
  test('o líder da Música vê o que falta e o caminho de convocar no encontro da Música', async () => {
    await renderizarTela(<TelaLouvor />, {
      papel: 'membro',
      ministerios: LIDER_DA_MUSICA,
      rotas: rotasDoEncontroDaMusica(true),
    })
    expect(await screen.findByText(/Falta: /)).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Ver os convocados' })).toBeOnTheScreen()
    // E cadastra música nova: a Biblioteca diz isso.
    expect(screen.getByText('Cadastre músicas, cifras, tons e andamento.')).toBeOnTheScreen()
  })

  test('o líder de outro ministério vê a banda como membro', async () => {
    await renderizarTela(<TelaLouvor />, {
      papel: 'membro',
      ministerios: LIDER_DA_RECEPCAO,
      rotas: rotasDoEncontroDaMusica(),
    })
    expect(await screen.findByText(/^Quem toca: /)).toBeOnTheScreen()
    expect(screen.queryByText(/Falta: /)).toBeNull()
  })
})

describe('cadastrar música nova (A1)', () => {
  function abrirAFolha(opcoes: { ministerios?: typeof LIDER_DA_MUSICA } = {}) {
    return renderizarTela(
      <FolhaDeAdicionarMusicas
        aberta
        aoFechar={() => undefined}
        comunidadeId="11111111-1111-4111-8111-111111111111"
        eventoId={EVENTO_ID}
        jaNoRepertorio={new Set()}
      />,
      {
        papel: 'membro',
        ...opcoes,
        rotas: {
          [`GET ${BASE}/conteudos/musicas`]: () => ({
            status: 200,
            corpo: { itens: [MUSICA_NA_BIBLIOTECA] },
          }),
        },
      },
    )
  }

  test('quem lidera um ministério vê "Cadastrar nova música" na folha', async () => {
    await abrirAFolha({ ministerios: LIDER_DA_MUSICA })
    expect(await screen.findByRole('button', { name: 'Cadastrar nova música' })).toBeOnTheScreen()
  })

  test('quem não organiza nem lidera lê o caminho, sem o botão', async () => {
    await abrirAFolha()
    expect(
      await screen.findByText(`Não achou a música? ${TEXTO_PECA_A_ORGANIZACAO}`),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Cadastrar nova música' })).toBeNull()
    // A busca que não acha também não oferece cadastrar.
    await userEvent.setup().type(screen.getByLabelText('Buscar na biblioteca'), 'Oceanos')
    expect(
      await screen.findByText(`Não achou “Oceanos”? ${TEXTO_PECA_A_ORGANIZACAO}`),
    ).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Cadastrar a música Oceanos' })).toBeNull()
  })

  test('a rota de música nova barra quem não pode, com a mensagem clara', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tipo: 'musicas' })
    await renderizarTela(<TelaConteudo novo />, { papel: 'membro' })
    expect(await screen.findByText('Peça à organização para cadastrar a música')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Salvar' })).toBeNull()
  })

  test('a rota de música nova abre para quem lidera um ministério', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tipo: 'musicas' })
    await renderizarTela(<TelaConteudo novo />, { papel: 'membro', ministerios: LIDER_DA_MUSICA })
    expect(await screen.findByLabelText(/^Título/)).toBeOnTheScreen()
    expect(
      screen.getByText(
        'Ela entra na biblioteca da comunidade. Editar ou apagar depois é com a organização.',
      ),
    ).toBeOnTheScreen()
  })

  test('músico novo continua só da organização, mesmo para o líder', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ tipo: 'musicos' })
    await renderizarTela(<TelaConteudo novo />, { papel: 'membro', ministerios: LIDER_DA_MUSICA })
    expect(await screen.findByText('Só a organização cadastra')).toBeOnTheScreen()
  })
})
