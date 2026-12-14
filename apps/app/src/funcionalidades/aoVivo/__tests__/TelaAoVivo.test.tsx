import { onlineManager } from '@tanstack/react-query'
import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import { criarDeposito } from '@/funcionalidades/offline/deposito'
import { ProvedorOffline } from '@/funcionalidades/offline/ProvedorOffline'
import { guardarPacote } from '@/funcionalidades/offline/sincronizador'
import { ETAPAS, EVENTO_ID, minutos, retratoDeTeste } from '@/testes/fixturas'
import { limparAparelho, pacoteDeTeste } from '@/testes/offline'
import { BASE, COMUNIDADE, MEU_VINCULO, pedidosPara, renderizarTela } from '@/testes/telas'
import { HospedeiroDeToast } from '@/ui/Toast'
import { confirmarAgora, desfazerAgora } from '@/ui/ToastComDesfazer'

import { AoVivo } from '../TelaAoVivo'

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

const CAMINHO = `${BASE}/eventos/${EVENTO_ID}/ao-vivo`
/** O long polling fica "pendurado", como a API faz até a versão mudar. */
const pendurado = () => new Promise<never>(() => {})

function rotas(retrato = retratoDeTeste(), extra = {}) {
  return {
    [`GET ${CAMINHO}`]: () => ({ status: 200, corpo: retrato }),
    [`GET ${CAMINHO}?depoisDaVersao=${retrato.versao}`]: pendurado,
    ...extra,
  }
}

function montar(papel: 'organizador' | 'membro', rotasDaTela: Record<string, never> | object) {
  return renderizarTela(
    <>
      <AoVivo comunidadeId={COMUNIDADE} eventoId={EVENTO_ID} />
      <HospedeiroDeToast />
    </>,
    { papel, rotas: rotasDaTela as never },
  )
}

/** A etapa seguinte à de agora (Louvor) é "Encerramento", que é a última. */
const retratoNaPrimeira = () =>
  retratoDeTeste({
    versao: 2,
    etapaAtualId: ETAPAS[0],
    atrasoMin: 0,
    etapas: retratoDeTeste().etapas.map((e, i) => ({
      ...e,
      situacao: i === 0 ? 'atual' : 'proxima',
      inicioReal: i === 0 ? minutos(2) : null,
    })),
  })

beforeEach(() => {
  jest.clearAllMocks()
  onlineManager.setOnline(true)
  desfazerAgora()
})
afterEach(() => desfazerAgora())
afterAll(() => onlineManager.setOnline(true))

/** O retrato em que a pessoa que olha conduz a etapa de índice `i`. */
const retratoComAMinha = (i: number, parcial = {}) =>
  retratoDeTeste({
    souCondutor: false,
    etapas: retratoDeTeste().etapas.map((e, k) => ({
      ...e,
      pessoas: k === i ? ['Carla'] : [],
      minha: k === i,
    })),
    ...parcial,
  })

describe('ao vivo na versão C (D131)', () => {
  describe('quem acompanha', () => {
    test('vê "Acontecendo agora", a etapa, o cronômetro e o que vem depois, sem botões', async () => {
      const { servidor } = await montar('membro', rotas())

      expect(await screen.findByRole('header', { name: 'Louvor' })).toBeOnTheScreen()
      expect(screen.getByText('Acontecendo agora')).toBeOnTheScreen()
      expect(screen.getByText('Etapa 2 de 3')).toBeOnTheScreen()
      expect(screen.getByText('para acabar, de 15 min')).toBeOnTheScreen()
      // Embaixo, a etapa seguinte com a hora prevista pelo andamento real.
      expect(screen.getByText('Depois')).toBeOnTheScreen()
      expect(screen.getByText(/^Encerramento, às \d{2}:\d{2}$/)).toBeOnTheScreen()
      // Conexão normal não vira chip (D98); nenhum botão de condução.
      expect(screen.queryByText('Conectado')).toBeNull()
      expect(screen.queryByRole('button', { name: /^Passar para/ })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Mais ações' })).toBeNull()
      await waitFor(() =>
        expect(servidor.pedidos.some((p) => p.url.endsWith('?depoisDaVersao=3'))).toBe(true),
      )
    })

    test('o tempo que resta é o número grande, e a fala diz para que ele serve', async () => {
      await montar('membro', rotas())
      expect(await screen.findByText(/^1[0-2]:\d{2}$/)).toBeOnTheScreen()
      expect(screen.getByLabelText(/^Faltam .* para acabar a etapa\.$/)).toBeOnTheScreen()
    })

    test('passou do tempo: "+" no número e o aviso em texto, não só na cor', async () => {
      await montar('membro', rotas(retratoDeTeste({ agora: minutos(30) })))
      expect(await screen.findByText('Passou do tempo, de 15 min')).toBeOnTheScreen()
      expect(screen.getByText(/^\+\d{2}:\d{2}$/)).toBeOnTheScreen()
      expect(screen.getByLabelText(/^Passou .* do tempo da etapa\.$/)).toBeOnTheScreen()
    })

    test('quem conduz a próxima vê "A próxima etapa é sua" e marca "Comecei agora"', async () => {
      const depois = retratoComAMinha(2, { versao: 4, etapaAtualId: ETAPAS[2] })
      const { servidor } = await montar(
        'membro',
        rotas(retratoComAMinha(2), {
          [`GET ${CAMINHO}?depoisDaVersao=4`]: pendurado,
          [`POST ${CAMINHO}`]: () => ({ status: 200, corpo: depois }),
        }),
      )

      expect(await screen.findByText('A próxima etapa é sua')).toBeOnTheScreen()
      expect(screen.getByRole('header', { name: 'Encerramento' })).toBeOnTheScreen()
      expect(screen.getByText(/^para a sua vez, às \d{2}:\d{2}$/)).toBeOnTheScreen()
      // A etapa de agora fica embaixo, quieta.
      expect(screen.getByText(/^Louvor, desde as \d{2}:\d{2}$/)).toBeOnTheScreen()

      await userEvent.setup().press(screen.getByRole('button', { name: 'Comecei agora' }))
      await waitFor(() =>
        expect(pedidosPara(servidor, 'POST', CAMINHO)[0]?.corpo).toEqual({
          comando: 'passar_a_vez',
          versao: 3,
          etapaId: ETAPAS[1],
        }),
      )
    })

    test('perto da vez (o aviso já saiu), "Prepare-se"', async () => {
      await montar('membro', rotas(retratoComAMinha(2, { agora: minutos(21) })))
      expect(await screen.findByText('Prepare-se')).toBeOnTheScreen()
    })

    test('quem conduz a de agora vê "Você conduz agora" e marca "Terminei"', async () => {
      const { servidor } = await montar(
        'membro',
        rotas(retratoComAMinha(1), {
          [`POST ${CAMINHO}`]: () => ({ status: 200, corpo: retratoComAMinha(1, { versao: 4 }) }),
          [`GET ${CAMINHO}?depoisDaVersao=4`]: pendurado,
        }),
      )
      expect(await screen.findByText('Você conduz agora')).toBeOnTheScreen()
      expect(screen.getByText('do seu tempo, de 15 min')).toBeOnTheScreen()
      await userEvent.setup().press(screen.getByRole('button', { name: 'Terminei' }))
      await waitFor(() =>
        expect(pedidosPara(servidor, 'POST', CAMINHO)[0]?.corpo).toMatchObject({
          comando: 'passar_a_vez',
          etapaId: ETAPAS[1],
        }),
      )
    })
  })

  describe('quem conduz', () => {
    test('o primário NOMEIA a próxima etapa e avança com a versão que a tela conhece', async () => {
      const depois = retratoDeTeste({ versao: 4, etapaAtualId: ETAPAS[2] })
      const { servidor } = await montar(
        'organizador',
        rotas(retratoNaPrimeira(), {
          [`GET ${CAMINHO}?depoisDaVersao=4`]: pendurado,
          [`POST ${CAMINHO}`]: () => ({ status: 200, corpo: depois }),
        }),
      )
      const usuario = userEvent.setup()

      await usuario.press(await screen.findByRole('button', { name: 'Passar para Louvor' }))
      await waitFor(() =>
        expect(pedidosPara(servidor, 'POST', CAMINHO)[0]?.corpo).toEqual({
          comando: 'avancar',
          versao: 2,
        }),
      )
      // Voltar e pausar ficam em "Mais ações", com texto.
      await usuario.press(screen.getByRole('button', { name: 'Mais ações' }))
      expect(await screen.findByRole('button', { name: /^Etapa anterior/ })).toBeOnTheScreen()
      expect(screen.getByRole('button', { name: /^Pausar/ })).toBeOnTheScreen()
    })

    test('o cartão diz quem recebe o aviso da vez e quando ele saiu', async () => {
      const comCarla = (agora: string) =>
        retratoDeTeste({
          avisoDaVezMin: 2,
          agora,
          etapas: retratoDeTeste().etapas.map((e, k) => ({
            ...e,
            pessoas: k === 2 ? ['Carla'] : [],
          })),
        })
      await montar('organizador', rotas(comCarla(minutos(10))))
      expect(await screen.findByText('Carla recebe o aviso 2 min antes')).toBeOnTheScreen()
      expect(screen.getByText('Com Carla')).toBeOnTheScreen()
    })

    test('o aviso já saiu: "Carla recebeu o aviso"', async () => {
      await montar(
        'organizador',
        rotas(
          retratoDeTeste({
            agora: minutos(21),
            etapas: retratoDeTeste().etapas.map((e, k) => ({
              ...e,
              pessoas: k === 2 ? ['Carla'] : [],
            })),
          }),
        ),
      )
      expect(await screen.findByText('Carla recebeu o aviso')).toBeOnTheScreen()
    })

    test('na última, "Encerrar o encontro" mostra o resultado na hora e só envia depois dos 5 s', async () => {
      const ultima = retratoDeTeste({
        versao: 5,
        etapaAtualId: ETAPAS[2],
        etapas: retratoDeTeste().etapas.map((e, i) => ({
          ...e,
          situacao: i < 2 ? 'concluida' : 'atual',
        })),
      })
      const encerrado = retratoDeTeste({ versao: 6, situacao: 'encerrado' })
      const { servidor } = await montar(
        'organizador',
        rotas(ultima, {
          [`GET ${CAMINHO}?depoisDaVersao=6`]: pendurado,
          [`POST ${CAMINHO}`]: () => ({ status: 200, corpo: encerrado }),
        }),
      )
      const usuario = userEvent.setup()

      expect(await screen.findByText('É a última etapa')).toBeOnTheScreen()
      await usuario.press(await screen.findByRole('button', { name: 'Encerrar o encontro' }))

      // Já aparece encerrado, com o aviso e o Desfazer; nada foi enviado ainda.
      expect(await screen.findByText('Encontro encerrado.')).toBeOnTheScreen()
      expect(screen.getByText('Encerrando o ao vivo para quem acompanha.')).toBeOnTheScreen()
      expect(screen.queryByRole('button', { name: 'Encerrar o encontro' })).toBeNull()
      expect(pedidosPara(servidor, 'POST', CAMINHO)).toHaveLength(0)

      // Aos 5 s (ou ao sair da tela), o comando sai.
      await act(async () => confirmarAgora())
      await waitFor(() =>
        expect(pedidosPara(servidor, 'POST', CAMINHO)[0]?.corpo).toEqual({
          comando: 'encerrar',
          versao: 5,
        }),
      )
    })

    test('Desfazer volta o ao vivo ao que era e nada é enviado', async () => {
      const { servidor } = await montar('organizador', rotas())
      const usuario = userEvent.setup()

      await usuario.press(await screen.findByRole('button', { name: 'Mais ações' }))
      await usuario.press(await screen.findByRole('button', { name: /^Encerrar o ao vivo/ }))
      await waitFor(() => expect(screen.getByText('Encontro encerrado.')).toBeOnTheScreen())

      await usuario.press(await screen.findByRole('button', { name: 'Desfazer' }))
      expect(await screen.findByRole('header', { name: 'Louvor' })).toBeOnTheScreen()
      expect(screen.queryByText('Encontro encerrado.')).toBeNull()
      expect(pedidosPara(servidor, 'POST', CAMINHO)).toHaveLength(0)
    })

    test('antes de começar: "Iniciar o encontro" e o horário previsto', async () => {
      const naoIniciado = retratoDeTeste({
        situacao: 'nao_iniciado',
        etapaAtualId: null,
        etapaIniciadaEm: null,
        iniciadoEm: null,
        atrasoMin: null,
        condutor: null,
        souCondutor: false,
        etapas: retratoDeTeste().etapas.map((e) => ({
          ...e,
          inicioReal: null,
          situacao: 'proxima' as const,
        })),
      })
      await montar('organizador', rotas(naoIniciado))
      expect(await screen.findByText('Ainda não começou')).toBeOnTheScreen()
      expect(screen.getByText(/^Previsto: \d{2}:\d{2}$/)).toBeOnTheScreen()
      expect(screen.getByRole('button', { name: 'Iniciar o encontro' })).toBeOnTheScreen()
      expect(screen.queryByRole('button', { name: 'Pausar' })).toBeNull()
    })

    test('409: a tela troca para o estado atual, avisa e só oferece "Assumir a condução"', async () => {
      const atual = retratoDeTeste({
        versao: 5,
        etapaAtualId: ETAPAS[2],
        condutor: { vinculoId: 'outro', nome: 'Bruno Lima', ate: '2026-11-21T20:00:00.000Z' },
        souCondutor: false,
        etapas: retratoDeTeste().etapas.map((e, i) => ({
          ...e,
          situacao: i < 2 ? 'concluida' : 'atual',
        })),
      })
      await montar(
        'organizador',
        rotas(retratoDeTeste(), {
          [`GET ${CAMINHO}?depoisDaVersao=5`]: pendurado,
          [`POST ${CAMINHO}`]: () => ({
            status: 409,
            corpo: {
              erro: 'conduzido_por_outra_pessoa',
              mensagem: 'Outra pessoa está conduzindo agora.',
              atual,
            },
          }),
        }),
      )

      await userEvent
        .setup()
        .press(await screen.findByRole('button', { name: 'Passar para Encerramento' }))

      expect(
        await screen.findByText('O andamento mudou. Outra pessoa está conduzindo agora.'),
      ).toBeOnTheScreen()
      expect(
        screen.getByText('Bruno Lima está conduzindo. Você está acompanhando.'),
      ).toBeOnTheScreen()
      expect(screen.queryByRole('button', { name: /^Passar para/ })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Encerrar o encontro' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Assumir a condução' })).toBeOnTheScreen()
    })

    test('encerrado: quem organiza pode marcar o próximo sábado', async () => {
      await montar(
        'organizador',
        rotas(
          retratoDeTeste({
            situacao: 'encerrado',
            versao: 9,
            encerradoEm: minutos(40),
            etapas: retratoDeTeste().etapas.map((e) => ({ ...e, situacao: 'concluida' as const })),
          }),
        ),
      )
      expect(await screen.findByText('Encontro encerrado.')).toBeOnTheScreen()
      await userEvent
        .setup()
        .press(screen.getByRole('button', { name: 'Marcar o próximo encontro' }))
      // Do zero: o roteiro é a pessoa que monta; copiar o último é um atalho da tela de novo encontro.
      expect(router.push).toHaveBeenCalledWith('/evento/novo')
    })
  })

  describe('os três estados', () => {
    test('carregando: esqueleto com a forma do cartão', async () => {
      await montar('membro', { [`GET ${CAMINHO}`]: pendurado })
      expect(await screen.findByLabelText('Carregando o andamento')).toBeOnTheScreen()
    })

    test('erro: texto humano e "Tentar de novo"', async () => {
      let n = 0
      await montar('membro', {
        [`GET ${CAMINHO}`]: () =>
          ++n === 1
            ? { status: 500, corpo: { erro: 'x', mensagem: 'Falhou.' } }
            : { status: 200, corpo: retratoDeTeste() },
        [`GET ${CAMINHO}?depoisDaVersao=3`]: pendurado,
      })
      expect(await screen.findByText('Não deu para conectar.')).toBeOnTheScreen()
      await userEvent.setup().press(screen.getByRole('button', { name: 'Tentar de novo' }))
      expect(await screen.findByRole('header', { name: 'Louvor' })).toBeOnTheScreen()
    })

    test('vazio: encontro sem roteiro leva a montar o roteiro', async () => {
      await montar('organizador', rotas(retratoDeTeste({ etapas: [], etapaAtualId: null })))
      expect(await screen.findByText('Este encontro não tem roteiro.')).toBeOnTheScreen()
      await userEvent.setup().press(screen.getByRole('button', { name: 'Montar o roteiro' }))
      expect(router.push).toHaveBeenCalledWith({
        pathname: '/evento/[eventoId]',
        params: { eventoId: EVENTO_ID },
      })
    })
  })

  describe('sem internet', () => {
    test('sem o encontro baixado: explica e oferece baixar (com Wi-Fi)', async () => {
      limparAparelho()
      onlineManager.setOnline(false)
      await montar('organizador', rotas())
      expect(await screen.findByText(/Sem internet e sem o encontro no aparelho/)).toBeOnTheScreen()
      expect(
        screen.getByText(
          'Para conduzir sem internet, baixe o encontro antes. Faça isso com Wi-Fi.',
        ),
      ).toBeOnTheScreen()
      expect(screen.getByRole('button', { name: 'Baixar o encontro' })).toBeOnTheScreen()
      expect(screen.getByText('Sem conexão')).toBeOnTheScreen()
    })

    test('com o encontro baixado: continua conduzindo e a proposta entra na fila', async () => {
      limparAparelho()
      const deposito = criarDeposito()
      const p = await deposito.criar({
        contaId: 'conta-eu',
        comunidadeId: COMUNIDADE,
        vinculoId: MEU_VINCULO,
        validadeDias: 7,
      })
      await guardarPacote(p, pacoteDeTeste())
      onlineManager.setOnline(false)
      await renderizarTela(
        <ProvedorOffline deposito={deposito}>
          <AoVivo comunidadeId={COMUNIDADE} eventoId={EVENTO_ID} />
        </ProvedorOffline>,
        { papel: 'organizador', rotas: rotas() },
      )

      expect(
        await screen.findByText('Você pode continuar. As mudanças vão quando a internet voltar.'),
      ).toBeOnTheScreen()
      expect(screen.getByText('Sem conexão')).toBeOnTheScreen()
      await userEvent
        .setup()
        .press(await screen.findByRole('button', { name: 'Iniciar o encontro' }))

      await waitFor(async () => {
        const particao = await deposito.abrir('conta-eu', COMUNIDADE)
        expect((await particao!.operacoes()).map((o) => o.tipo)).toEqual(['ao_vivo.proposta'])
      })
    })

    /**
     * ADR 0010 (E2): sem internet o encontro não chega, e o ministério vem da cópia do aparelho
     * (`evento.ministerioId` e `possoOrganizar` no pacote). O líder do ministério do encontro, que
     * é membro da igreja, continua com os controles; o de outro ministério só acompanha.
     */
    async function abrirComoLiderSemRede(liderDe: string) {
      limparAparelho()
      const deposito = criarDeposito()
      const p = await deposito.criar({
        contaId: 'conta-eu',
        comunidadeId: COMUNIDADE,
        vinculoId: MEU_VINCULO,
        validadeDias: 7,
      })
      const base = pacoteDeTeste()
      await guardarPacote(p, {
        ...base,
        evento: { ...base.evento, status: 'publicado', ministerioId: 'm1' },
      })
      onlineManager.setOnline(false)
      await renderizarTela(
        <ProvedorOffline deposito={deposito}>
          <AoVivo comunidadeId={COMUNIDADE} eventoId={EVENTO_ID} />
        </ProvedorOffline>,
        {
          papel: 'membro',
          ministerios: [{ id: liderDe, nome: 'Música', funcao: 'lider' }],
          rotas: rotas(),
        },
      )
    }

    test('o líder do ministério do encontro continua conduzindo sem internet', async () => {
      await abrirComoLiderSemRede('m1')
      expect(
        await screen.findByText('Você pode continuar. As mudanças vão quando a internet voltar.'),
      ).toBeOnTheScreen()
      expect(await screen.findByRole('button', { name: 'Iniciar o encontro' })).toBeOnTheScreen()
    })

    test('o líder de outro ministério só acompanha o andamento guardado', async () => {
      await abrirComoLiderSemRede('m2')
      expect(
        await screen.findByText(/Este é o andamento da última sincronização/),
      ).toBeOnTheScreen()
      expect(screen.queryByRole('button', { name: 'Iniciar o encontro' })).toBeNull()
    })
  })
})
