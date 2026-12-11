import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native'
import { Alert } from 'react-native'

import { normalizarListaDeAssinaturas } from '@/servicos/contratoDaAssinatura'
import { pedidosPara, renderizarTela, respostaEu } from '@/testes/telas'
import { mostrarToast } from '@/ui/Toast'

import {
  TelaAssinaturas,
  TEXTO_DA_COBRANCA_DESLIGADA,
  TEXTO_DA_COBRANCA_LIGADA,
} from '../TelaAssinaturas'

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

jest.mock('@/ui/Toast', () => ({
  ...jest.requireActual('@/ui/Toast'),
  mostrarToast: jest.fn(),
}))

const LISTA = '/api/v1/plataforma/assinaturas'
const NORTE = '99999999-9999-4999-8999-000000000001'
const SUL = '99999999-9999-4999-8999-000000000002'

function euCriador() {
  const base = respostaEu('membro')
  return () => ({
    status: 200,
    corpo: { conta: { ...base.conta, criador: true, doisFatores: true }, comunidades: [] },
  })
}

const ASSINATURAS = () => ({
  status: 200,
  corpo: {
    cobrancaAtiva: false,
    assinaturas: [
      {
        comunidadeId: NORTE,
        nome: 'Jovens Norte',
        situacao: 'teste',
        plano: 'igreja',
        ciclo: 'mensal',
        piloto: false,
        fundador: false,
        testeAte: '2027-01-29T12:00:00.000Z',
        pagoAte: null,
        toleranciaAte: null,
        ultimaCobranca: null,
      },
      {
        // O formato da API: a comunidade aninhada.
        comunidade: { id: SUL, nome: 'Jovens Sul', estado: 'ativa' },
        situacao: 'em_atraso',
        plano: 'congregacao',
        ciclo: 'anual',
        piloto: true,
        podeSimular: true,
        testeAte: null,
        pagoAte: '2026-11-10T12:00:00.000Z',
        toleranciaAte: '2026-12-10T12:00:00.000Z',
        ultimaCobranca: {
          situacao: 'vencida',
          vencimento: '2026-11-10T12:00:00.000Z',
          valorCentavos: 10000,
          link: 'https://gateway.exemplo/pagar',
        },
      },
    ],
  },
})

/** Confirma todo diálogo nativo (o último botão é o que confirma). */
function confirmarTudo() {
  jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, b) => b?.at(-1)?.onPress?.())
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.useRealTimers()
})

/** A lista com outros campos no topo (o interruptor geral) e em cada igreja. */
function listaCom(topo: Record<string, unknown>, porIgreja: Record<string, unknown> = {}) {
  const base = ASSINATURAS().corpo
  return () => ({
    status: 200,
    corpo: {
      ...base,
      ...topo,
      assinaturas: base.assinaturas.map((a) => ({ ...a, ...porIgreja })),
    },
  })
}

async function abrirFolha(nome: string) {
  const linha = await screen.findByRole('button', { name: new RegExp(`^${nome}\\.`) })
  await fireEvent.press(linha)
  // A folha abre com o título da igreja.
  expect(await screen.findByRole('switch', { name: /Igreja isenta/ })).toBeOnTheScreen()
}

async function salvar() {
  await fireEvent.press(screen.getByRole('button', { name: 'Salvar mudanças' }))
  // A confirmação espera a folha sair (350 ms no iOS).
  await act(async () => {
    await new Promise((r) => setTimeout(r, 400))
  })
}

describe('Assinaturas, no painel do Criador (ADR 0011)', () => {
  test('lista as igrejas com a situação em palavras, plano, ciclo, piloto e até quando, sem valores', async () => {
    await renderizarTela(<TelaAssinaturas />, {
      rotas: { 'GET /api/v1/eu': euCriador(), [`GET ${LISTA}`]: ASSINATURAS },
    })
    expect(await screen.findByText('Jovens Norte')).toBeOnTheScreen()
    // A situação no chip da linha (e no filtro), sempre com a palavra.
    expect(screen.getAllByText('Em teste')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /^Jovens Norte\. Em teste\./ })).toBeOnTheScreen()
    expect(screen.getByText(/Plano Igreja · Mensal/)).toBeOnTheScreen()
    expect(screen.getByText(/Teste até 29\/01\/2027/)).toBeOnTheScreen()
    expect(screen.getAllByText('Atrasada')).toHaveLength(2)
    expect(screen.getByText(/Plano Congregação · Anual · Piloto/)).toBeOnTheScreen()
    expect(screen.getByText(/Tolerância até 10\/12\/2026/)).toBeOnTheScreen()
    // Nem o valor nem o link da cobrança chegam à tela.
    expect(screen.queryByText(/R\$/)).toBeNull()
    expect(screen.queryByText(/100/)).toBeNull()
    expect(screen.queryByText(/gateway/)).toBeNull()

    // Filtro por situação.
    await fireEvent.press(screen.getByRole('radio', { name: 'Atrasada' }))
    expect(screen.queryByText('Jovens Norte')).toBeNull()
    expect(screen.getByText('Jovens Sul')).toBeOnTheScreen()
  })

  test('marca a igreja como isenta com confirmação, e "Desfazer" volta ao que era', async () => {
    confirmarTudo()
    const { servidor } = await renderizarTela(<TelaAssinaturas />, {
      rotas: {
        'GET /api/v1/eu': euCriador(),
        [`GET ${LISTA}`]: ASSINATURAS,
        [`PATCH ${LISTA}/${NORTE}`]: () => ({ status: 200, corpo: { ok: true } }),
      },
    })
    await abrirFolha('Jovens Norte')
    await fireEvent.press(screen.getByRole('switch', { name: /Igreja isenta/ }))
    await salvar()

    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)[0]?.corpo).toEqual({ isenta: true })
    expect(Alert.alert).toHaveBeenCalledWith(
      'Mudar a assinatura de Jovens Norte?',
      expect.stringContaining('Fica isenta'),
      expect.anything(),
      expect.anything(),
    )

    // O toast oferece "Desfazer", que manda o contrário.
    await waitFor(() => expect(mostrarToast).toHaveBeenCalled())
    const pedido = jest.mocked(mostrarToast).mock.calls[0]?.[0]
    expect(pedido?.texto).toBe('Assinatura de Jovens Norte atualizada.')
    await act(async () => {
      pedido?.acao?.aoPressionar()
    })
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)).toHaveLength(2))
    expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)[1]?.corpo).toEqual({ isenta: false })
  })

  test('liga o piloto (90 dias) e muda o ciclo num pedido só', async () => {
    confirmarTudo()
    const { servidor } = await renderizarTela(<TelaAssinaturas />, {
      rotas: {
        'GET /api/v1/eu': euCriador(),
        [`GET ${LISTA}`]: ASSINATURAS,
        [`PATCH ${LISTA}/${NORTE}`]: () => ({ status: 200, corpo: { ok: true } }),
      },
    })
    await abrirFolha('Jovens Norte')
    await fireEvent.press(screen.getByRole('switch', { name: /Piloto \(90 dias\)/ }))
    await fireEvent.press(
      within(screen.getByLabelText('Ciclo')).getByRole('radio', { name: 'Anual' }),
    )
    await salvar()
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)[0]?.corpo).toEqual({
      piloto: true,
      ciclo: 'anual',
    })
  })

  test('"Simular pagamento" só aparece na igreja que a API marca com podeSimular', async () => {
    await renderizarTela(<TelaAssinaturas />, {
      rotas: { 'GET /api/v1/eu': euCriador(), [`GET ${LISTA}`]: ASSINATURAS },
    })
    await abrirFolha('Jovens Norte')
    expect(screen.queryByRole('button', { name: 'Simular pagamento' })).toBeNull()
  })

  test('sem podeSimular em nenhuma igreja (produção), o botão nunca aparece', async () => {
    await renderizarTela(<TelaAssinaturas />, {
      rotas: {
        'GET /api/v1/eu': euCriador(),
        [`GET ${LISTA}`]: listaCom({ simulacaoDisponivel: true }, { podeSimular: false }),
      },
    })
    await abrirFolha('Jovens Sul')
    expect(screen.queryByRole('button', { name: 'Simular pagamento' })).toBeNull()
  })

  test('"Simular pagamento" aparece e funciona onde a rota existe', async () => {
    confirmarTudo()
    const { servidor } = await renderizarTela(<TelaAssinaturas />, {
      rotas: {
        'GET /api/v1/eu': euCriador(),
        [`GET ${LISTA}`]: ASSINATURAS,
        [`POST ${LISTA}/${SUL}/simular-pagamento`]: () => ({ status: 200, corpo: { ok: true } }),
      },
    })
    await abrirFolha('Jovens Sul')
    await fireEvent.press(screen.getByRole('button', { name: 'Simular pagamento' }))
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400))
    })
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${LISTA}/${SUL}/simular-pagamento`)).toHaveLength(1),
    )
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({ texto: 'Pagamento simulado para Jovens Sul.' }),
    )
  })

  test('cobrança desligada: o alto da tela diz, com palavra e ícone, que ninguém é cobrado', async () => {
    await renderizarTela(<TelaAssinaturas />, {
      rotas: { 'GET /api/v1/eu': euCriador(), [`GET ${LISTA}`]: ASSINATURAS },
    })
    expect(await screen.findByText('Cobrança desligada')).toBeOnTheScreen()
    expect(screen.getByText(TEXTO_DA_COBRANCA_DESLIGADA)).toBeOnTheScreen()
    expect(TEXTO_DA_COBRANCA_DESLIGADA).toBe(
      'A cobrança está desligada: nenhuma igreja é cobrada e ninguém fica só para consulta.',
    )
    expect(screen.queryByText('Cobrança ligada')).toBeNull()
  })

  test('cobrança ligada: o alto da tela avisa', async () => {
    await renderizarTela(<TelaAssinaturas />, {
      rotas: { 'GET /api/v1/eu': euCriador(), [`GET ${LISTA}`]: listaCom({ cobrancaAtiva: true }) },
    })
    expect(await screen.findByText('Cobrança ligada')).toBeOnTheScreen()
    expect(screen.getByText(TEXTO_DA_COBRANCA_LIGADA)).toBeOnTheScreen()
    expect(screen.queryByText(TEXTO_DA_COBRANCA_DESLIGADA)).toBeNull()
  })

  test('sem o campo cobrancaAtiva (API anterior), não adivinha', async () => {
    await renderizarTela(<TelaAssinaturas />, {
      rotas: {
        'GET /api/v1/eu': euCriador(),
        [`GET ${LISTA}`]: listaCom({ cobrancaAtiva: undefined }),
      },
    })
    expect(await screen.findByText('Jovens Norte')).toBeOnTheScreen()
    expect(screen.queryByText('Cobrança ligada')).toBeNull()
    expect(screen.queryByText('Cobrança desligada')).toBeNull()
  })

  test('Fundador: o interruptor só aparece com o campo, sem valor em reais, e Desfazer volta', async () => {
    confirmarTudo()
    const { servidor } = await renderizarTela(<TelaAssinaturas />, {
      rotas: {
        'GET /api/v1/eu': euCriador(),
        [`GET ${LISTA}`]: ASSINATURAS,
        [`PATCH ${LISTA}/${NORTE}`]: () => ({ status: 200, corpo: { ok: true } }),
      },
    })
    await abrirFolha('Jovens Norte')
    const interruptor = screen.getByRole('switch', {
      name: /Fundador \(preço travado por 24 meses\)/,
    })
    expect(screen.queryByText(/R\$/)).toBeNull()
    await fireEvent.press(interruptor)
    await salvar()
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)).toHaveLength(1))
    expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)[0]?.corpo).toEqual({
      fundador: true,
    })
    expect(Alert.alert).toHaveBeenCalledWith(
      'Mudar a assinatura de Jovens Norte?',
      expect.stringContaining('Vira fundadora, com o preço travado por 24 meses.'),
      expect.anything(),
      expect.anything(),
    )
    await waitFor(() => expect(mostrarToast).toHaveBeenCalled())
    await act(async () => {
      jest.mocked(mostrarToast).mock.calls[0]?.[0]?.acao?.aoPressionar()
    })
    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)).toHaveLength(2))
    expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)[1]?.corpo).toEqual({
      fundador: false,
    })
  })

  test('sem o campo fundador na igreja, o interruptor nem aparece', async () => {
    await renderizarTela(<TelaAssinaturas />, {
      rotas: { 'GET /api/v1/eu': euCriador(), [`GET ${LISTA}`]: ASSINATURAS },
    })
    await abrirFolha('Jovens Sul')
    expect(screen.queryByRole('switch', { name: /Fundador/ })).toBeNull()
  })

  test('com a chave ligada, a API pede o código do autenticador: o pedido do código abre e o mesmo pedido volta', async () => {
    confirmarTudo()
    let provou = false
    const { servidor } = await renderizarTela(<TelaAssinaturas />, {
      rotas: {
        'GET /api/v1/eu': euCriador(),
        [`GET ${LISTA}`]: listaCom({ cobrancaAtiva: true }),
        [`PATCH ${LISTA}/${NORTE}`]: () =>
          provou
            ? { status: 200, corpo: { ok: true } }
            : {
                status: 403,
                corpo: {
                  erro: 'segundo_fator_necessario',
                  mensagem: 'Confirme com o código do autenticador.',
                },
              },
        'POST /api/auth/2fa/provar': () => {
          provou = true
          return { status: 200, corpo: { acesso: 'token-com-prova' } }
        },
      },
    })
    await abrirFolha('Jovens Norte')
    await fireEvent.press(screen.getByRole('switch', { name: /Piloto \(90 dias\)/ }))
    await salvar()

    // O pedido do código, com o motivo, e não um erro técnico.
    expect(await screen.findByText('Código do autenticador')).toBeOnTheScreen()
    expect(screen.getByText(/Para mudar a assinatura, digite/)).toBeOnTheScreen()
    expect(screen.queryByText('A assinatura não mudou')).toBeNull()
    await fireEvent.changeText(screen.getByLabelText('Código do app autenticador'), '123456')
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar' }))

    await waitFor(() => expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)).toHaveLength(2))
    expect(pedidosPara(servidor, 'POST', '/api/auth/2fa/provar')[0]?.corpo).toEqual({
      codigo: '123456',
    })
    expect(pedidosPara(servidor, 'PATCH', `${LISTA}/${NORTE}`)[1]?.corpo).toEqual({ piloto: true })
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith(
        expect.objectContaining({ texto: 'Assinatura de Jovens Norte atualizada.' }),
      ),
    )
  })

  test('cobrança por igreja (D120): fora dela, o chip e o filtro dizem; ligar pede confirmação e manda ligada', async () => {
    confirmarTudo()
    const { servidor } = await renderizarTela(<TelaAssinaturas />, {
      rotas: {
        'GET /api/v1/eu': euCriador(),
        [`GET ${LISTA}`]: listaCom(
          { cobrancaAtiva: true },
          { cobrancaLigadaEm: null, cobrancaLigadaPor: null, envios: [] },
        ),
        [`POST ${LISTA}/${NORTE}/cobranca`]: () => ({ status: 200, corpo: { ok: true } }),
      },
    })
    expect(
      await screen.findByRole('button', { name: /^Jovens Norte\. Fora da cobrança\./ }),
    ).toBeOnTheScreen()
    expect(screen.getByText(/O teste só começa quando você ligar a cobrança/)).toBeOnTheScreen()
    // Atrasada não está fora: já entrou na cobrança antes.
    expect(screen.getByRole('button', { name: /^Jovens Sul\. Atrasada\./ })).toBeOnTheScreen()

    await fireEvent.press(screen.getByRole('radio', { name: 'Fora da cobrança' }))
    expect(screen.queryByText('Jovens Sul')).toBeNull()

    await abrirFolha('Jovens Norte')
    await fireEvent.press(screen.getByRole('button', { name: 'Ligar a cobrança desta igreja' }))
    await act(async () => {
      await new Promise((r) => setTimeout(r, 400))
    })
    expect(Alert.alert).toHaveBeenCalledWith(
      'Ligar a cobrança de Jovens Norte?',
      expect.stringContaining('O teste de 60 dias começa hoje.'),
      expect.anything(),
      expect.anything(),
    )
    await waitFor(() =>
      expect(pedidosPara(servidor, 'POST', `${LISTA}/${NORTE}/cobranca`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'POST', `${LISTA}/${NORTE}/cobranca`)[0]?.corpo).toEqual({
      ligada: true,
    })
    await waitFor(() =>
      expect(mostrarToast).toHaveBeenCalledWith({ texto: 'Cobrança de Jovens Norte ligada.' }),
    )
  })

  test('igreja ligada: quando e por quem, o que já saiu e o que vem; tirar só no teste', async () => {
    await renderizarTela(<TelaAssinaturas />, {
      rotas: {
        'GET /api/v1/eu': euCriador(),
        [`GET ${LISTA}`]: listaCom(
          { cobrancaAtiva: true },
          {
            cobrancaLigadaEm: '2026-12-01T12:00:00.000Z',
            cobrancaLigadaPor: 'Rafa',
            envios: [
              { tipo: 'criada', enviadoEm: '2026-11-03T12:00:00.000Z', administradores: 2 },
              { tipo: 'atraso_1', enviadoEm: '2026-11-11T12:00:00.000Z', administradores: 1 },
            ],
          },
        ),
      },
    })
    await abrirFolha('Jovens Sul')
    expect(screen.getByText('Ligada em 01/12/2026 por Rafa')).toBeOnTheScreen()
    expect(
      screen.getByText('E-mail da cobrança enviado em 03/11/2026 para 2 administradores'),
    ).toBeOnTheScreen()
    expect(
      screen.getByText('Lembrete de atraso do 1º dia enviado em 11/11/2026 para 1 administrador'),
    ).toBeOnTheScreen()
    expect(screen.getByText('Sem pagamento, fica só para consulta em 10/12/2026')).toBeOnTheScreen()
    // Atrasada: tirar não vale (o caminho é a isenção).
    expect(screen.queryByRole('button', { name: 'Tirar da cobrança' })).toBeNull()
  })

  test('nenhum valor nem link chega ao formato do app (nada é guardado)', () => {
    const lista = normalizarListaDeAssinaturas({
      cobrancaAtiva: true,
      assinaturas: [
        {
          comunidade: { id: SUL, nome: 'Jovens Sul' },
          situacao: 'em_atraso',
          fundador: true,
          precoTravadoAte: '2028-11-30',
          valorEmCentavos: 10000,
          ultimaCobranca: {
            situacao: 'pendente',
            vencimento: '2026-12-10T12:00:00.000Z',
            valorEmCentavos: 10000,
            link: 'https://gateway.exemplo/pagar',
          },
        },
      ],
    })
    expect(lista.cobrancaAtiva).toBe(true)
    expect(lista.assinaturas[0]?.fundador).toBe(true)
    expect(JSON.stringify(lista)).not.toMatch(/valor|10000|link|http|preco/i)
  })

  test('quem não é o Criador não vê a lista nem a busca', async () => {
    const { servidor } = await renderizarTela(<TelaAssinaturas />, {
      papel: 'admin',
      rotas: { [`GET ${LISTA}`]: ASSINATURAS },
    })
    expect(await screen.findByText('Área do Criador')).toBeOnTheScreen()
    expect(pedidosPara(servidor, 'GET', LISTA)).toHaveLength(0)
  })

  test('API anterior (sem a rota da lista): um estado vazio com saída, sem erro técnico', async () => {
    await renderizarTela(<TelaAssinaturas />, { rotas: { 'GET /api/v1/eu': euCriador() } })
    expect(
      await screen.findByText('Assinaturas ainda não chegaram a este servidor'),
    ).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Voltar para a Plataforma' })).toBeOnTheScreen()
  })
})
