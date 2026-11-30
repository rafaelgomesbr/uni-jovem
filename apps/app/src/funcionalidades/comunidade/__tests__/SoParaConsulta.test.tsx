import { onlineManager, useMutation } from '@tanstack/react-query'
import { act, fireEvent, screen } from '@testing-library/react-native'
import { MATRIZ, valeEmSoConsulta, type Acao, type Papel, type Recurso } from '@uj/dominio'
import { Text } from 'react-native'

import { AvisoDaAssinatura } from '@/funcionalidades/inicio/AvisoDaAssinatura'
import { api } from '@/servicos/api'
import {
  MENSAGEM_ASSINATURA_PRECISA_DE_ATENCAO,
  MENSAGEM_SO_PARA_CONSULTA,
  MENSAGEM_SO_PARA_CONSULTA_DO_ADMIN,
} from '@/servicos/contratoDaAssinatura'
import { mensagemDoErro } from '@/servicos/erros'
import { BASE, COMUNIDADE, FUSO, pedidosPara, renderizarTela, respostaEu } from '@/testes/telas'
import { reiniciarAcordeoesDaSessao } from '@/ui/Acordeao'
import { Botao } from '@/ui/Botao'
import { Tela } from '@/ui/Tela'

import { TelaNovaSugestao } from '@/funcionalidades/sugestoes/TelaNovaSugestao'

import {
  acaoContinuaNaConsulta,
  MOTIVO_SO_PARA_CONSULTA,
  travaDeGravacao,
  usePode,
} from '../permissoes'
import { FaixaNasTelas } from '../SoParaConsulta'
import { TelaComunidade } from '../TelaComunidade'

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

const EU = '/api/v1/eu'

/** `GET /eu` com os campos da assinatura (ADR 0011) na comunidade de teste. */
function euCom(papel: Papel, campos: Record<string, unknown>) {
  const base = respostaEu(papel)
  return () => ({
    status: 200,
    corpo: { ...base, comunidades: base.comunidades.map((c) => ({ ...c, ...campos })) },
  })
}

/** O detalhe da comunidade de teste, como em `renderizarTela`. */
function detalhe(papel: Papel) {
  return {
    id: COMUNIDADE,
    nome: 'Jovens Centro',
    cor: '#5B4BDB',
    fuso: FUSO,
    estado: 'ativa',
    validadeOfflineDias: 14,
    retencaoInscricoesDias: 90,
    versao: 1,
    meuPapel: papel,
  }
}

const MURAL = () => ({
  status: 200,
  corpo: {
    avisos: { total: 0, destaque: null },
    oracao: { novos: 0 },
    pessoas: { total: 3 },
    organizacao: null,
  },
})

const AS_ACOES = [
  ['evento', 'criar'],
  ['evento', 'editar'],
  ['escala', 'atribuir'],
  ['presenca', 'registrar'],
  ['aviso', 'publicar'],
  ['convite', 'criar'],
  ['evento', 'ler'],
  ['vinculo', 'sair'],
  ['exportacao', 'sem_contatos'],
  ['comunidade', 'excluir'],
] as const

/** Mostra, em texto, o que a matriz da interface libera para a pessoa da sessão. */
function Matriz() {
  // A lista mistura recursos: aqui a pergunta vai com o par solto (a matriz confere de verdade).
  const pode = usePode() as (r: string, a: string, alvo?: { proprio: boolean }) => boolean
  return (
    <>
      {AS_ACOES.map(([r, a]) => (
        <Text key={`${r}.${a}`}>
          {`${r}.${a}=${pode(r, a, a === 'sair' ? { proprio: true } : undefined) ? 'sim' : 'não'}`}
        </Text>
      ))}
    </>
  )
}

/** Uma gravação qualquer, como as telas fazem: a mutação e a mensagem do erro na tela. */
function Gravar() {
  const m = useMutation({ mutationFn: () => api.post(`${BASE}/avisos`, { titulo: 'Ensaio' }) })
  return (
    <>
      <Botao titulo="Publicar" aoPressionar={() => m.mutate()} />
      {m.error ? <Text>{mensagemDoErro(m.error)}</Text> : null}
    </>
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  reiniciarAcordeoesDaSessao()
  onlineManager.setOnline(true)
})

describe('só para consulta (ADR 0011)', () => {
  test('interruptor desligado (sem soLeitura): a matriz e a aba Comunidade ficam como antes', async () => {
    await renderizarTela(
      <>
        <FaixaNasTelas />
        <TelaComunidade />
        <Matriz />
      </>,
      { papel: 'admin', rotas: { [`GET ${BASE}/mural`]: MURAL } },
    )
    expect(await screen.findByRole('button', { name: 'Novo aviso' })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Convidar' })).toBeOnTheScreen()
    for (const [r, a] of AS_ACOES) expect(screen.getByText(`${r}.${a}=sim`)).toBeOnTheScreen()
    expect(screen.queryByTestId('faixa-so-para-consulta')).toBeNull()
    expect(screen.queryByText(MENSAGEM_SO_PARA_CONSULTA)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Excluir a comunidade' })).toBeNull()
  })

  test('soLeitura false explícito também não muda nada', async () => {
    await renderizarTela(
      <>
        <FaixaNasTelas />
        <Matriz />
      </>,
      {
        papel: 'admin',
        rotas: {
          [`GET ${EU}`]: euCom('admin', { soLeitura: false, assinaturaPrecisaDeAtencao: false }),
        },
      },
    )
    expect(await screen.findByText('evento.criar=sim')).toBeOnTheScreen()
    expect(screen.queryByTestId('faixa-so-para-consulta')).toBeNull()
  })

  test('soLeitura: a faixa aparece e criar, editar, convocar e marcar presença travam', async () => {
    await renderizarTela(
      <>
        <FaixaNasTelas />
        <TelaComunidade />
        <Matriz />
      </>,
      {
        papel: 'admin',
        rotas: {
          [`GET ${EU}`]: euCom('admin', { soLeitura: true }),
          [`GET ${BASE}/mural`]: MURAL,
        },
      },
    )
    // A faixa, com texto e o cadeado, logo abaixo do cabeçalho da tela. Para o ADMIN, a frase
    // aponta para o e-mail que ele recebeu (ele é o administrador: "fale com ele" não serve).
    expect(await screen.findByTestId('faixa-so-para-consulta')).toBeOnTheScreen()
    expect(screen.getByText(MENSAGEM_SO_PARA_CONSULTA_DO_ADMIN)).toBeOnTheScreen()
    expect(screen.getByLabelText(MENSAGEM_SO_PARA_CONSULTA_DO_ADMIN)).toBeOnTheScreen()
    expect(screen.queryByText(MENSAGEM_SO_PARA_CONSULTA)).toBeNull()
    expect(screen.queryByText(/Fale com o administrador/)).toBeNull()

    for (const acao of [
      'evento.criar',
      'evento.editar',
      'escala.atribuir',
      'presenca.registrar',
      'aviso.publicar',
      'convite.criar',
    ]) {
      expect(screen.getByText(`${acao}=não`)).toBeOnTheScreen()
    }
    // Ler, sair, exportar e excluir a comunidade continuam (os direitos não dependem de pagamento).
    for (const acao of [
      'evento.ler',
      'vinculo.sair',
      'exportacao.sem_contatos',
      'comunidade.excluir',
    ]) {
      expect(screen.getByText(`${acao}=sim`)).toBeOnTheScreen()
    }
    // Nenhuma ação rápida grava; a exclusão da comunidade segue alcançável para a administração.
    expect(screen.queryByRole('button', { name: 'Novo aviso' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Convidar' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Pedir oração' })).toBeNull()
  })

  test('soLeitura no detalhe da comunidade (GET /c/:id, onde a API manda) também vale', async () => {
    await renderizarTela(
      <>
        <FaixaNasTelas />
        <Tela pilha titulo="Encontro">
          <Matriz />
        </Tela>
      </>,
      {
        papel: 'organizador',
        rotas: {
          [`GET ${BASE}`]: () => ({
            status: 200,
            corpo: { ...detalhe('organizador'), soLeitura: true },
          }),
        },
      },
    )
    expect(await screen.findByTestId('faixa-so-para-consulta')).toBeOnTheScreen()
    expect(screen.getByText('evento.criar=não')).toBeOnTheScreen()
    expect(screen.getByText('presenca.registrar=não')).toBeOnTheScreen()
    expect(screen.getByText('evento.ler=sim')).toBeOnTheScreen()
  })

  test('a faixa de quem não é admin manda falar com o administrador', async () => {
    await renderizarTela(
      <>
        <FaixaNasTelas />
        <Tela pilha titulo="Encontro">
          <Matriz />
        </Tela>
      </>,
      { papel: 'membro', rotas: { [`GET ${EU}`]: euCom('membro', { soLeitura: true }) } },
    )
    expect(await screen.findByTestId('faixa-so-para-consulta')).toBeOnTheScreen()
    expect(screen.getByText(MENSAGEM_SO_PARA_CONSULTA)).toBeOnTheScreen()
    expect(screen.queryByText(MENSAGEM_SO_PARA_CONSULTA_DO_ADMIN)).toBeNull()
  })

  test('paridade com @uj/dominio: cada célula da matriz segue valeEmSoConsulta (fonte única)', () => {
    const celulas = Object.entries(MATRIZ).flatMap(([recurso, acoes]) =>
      Object.keys(acoes).map((acao) => [recurso, acao] as const),
    )
    expect(celulas.length).toBeGreaterThan(50)
    for (const [recurso, acao] of celulas) {
      // O app só soma a regra do método da API: `ver_*` é servido por GET, que nunca é recusado.
      const esperado =
        valeEmSoConsulta(recurso as Recurso, acao as Acao<Recurso>) || acao.startsWith('ver_')
      expect([`${recurso}.${acao}`, acaoContinuaNaConsulta(recurso, acao)]).toEqual([
        `${recurso}.${acao}`,
        esperado,
      ])
    }
  })

  test('os direitos que não dependem de pagamento continuam; gravação de membro trava', () => {
    for (const [r, a] of [
      ['evento', 'ler'],
      ['vinculo', 'listar'],
      ['ao_vivo', 'acompanhar'],
      ['comunidade', 'ver_codigo'],
      ['vinculo', 'sair'],
      ['exportacao', 'com_contatos'],
      ['comunidade', 'desfazer_exclusao'],
      ['denuncia', 'criar'],
      ['denuncia', 'resolver'],
      ['bloqueio', 'criar'],
      ['bloqueio', 'desfazer'],
      ['pedido_oracao', 'excluir'],
      ['pedido_oracao', 'mudar_visibilidade'],
      ['ministerio', 'sair'],
      ['notificacao', 'configurar_proprias'],
    ] as const) {
      expect([`${r}.${a}`, acaoContinuaNaConsulta(r, a)]).toEqual([`${r}.${a}`, true])
    }
    for (const [r, a] of [
      ['escala', 'confirmar'],
      ['escala', 'pedir_substituicao'],
      ['escala', 'assumir_substituicao'],
      ['disponibilidade', 'informar'],
      ['interesse', 'informar'],
      ['inscricao', 'inscrever_se'],
      ['sugestao', 'criar'],
      ['pedido_oracao', 'criar'],
      ['pedido_oracao', 'orar'],
      ['pedido_oracao', 'editar'],
      ['aviso', 'publicar'],
      ['comunidade', 'configurar'],
    ] as const) {
      expect([`${r}.${a}`, acaoContinuaNaConsulta(r, a)]).toEqual([`${r}.${a}`, false])
    }
  })

  test('a trava de um botão de membro: a consulta vence a falta de internet', () => {
    expect(travaDeGravacao(false)).toEqual({ travado: false, motivo: undefined })
    expect(travaDeGravacao(false, true, 'Precisa de internet.')).toEqual({
      travado: true,
      motivo: 'Precisa de internet.',
    })
    expect(travaDeGravacao(true, true, 'Precisa de internet.')).toEqual({
      travado: true,
      motivo: MOTIVO_SO_PARA_CONSULTA,
    })
    expect(MOTIVO_SO_PARA_CONSULTA).toBe('Só para consulta')
  })

  test('tela de gravação de membro (nova sugestão): "Enviar" travado, com o motivo escrito', async () => {
    const { servidor } = await renderizarTela(<TelaNovaSugestao />, {
      papel: 'membro',
      rotas: { [`GET ${EU}`]: euCom('membro', { soLeitura: true }) },
    })
    const enviar = await screen.findByRole('button', { name: 'Enviar' })
    expect(enviar).toBeDisabled()
    expect(enviar).toHaveProp('accessibilityHint', MOTIVO_SO_PARA_CONSULTA)
    expect(screen.getByText(MOTIVO_SO_PARA_CONSULTA)).toBeOnTheScreen()
    await fireEvent.press(enviar)
    expect(pedidosPara(servidor, 'POST', `${BASE}/sugestoes`)).toHaveLength(0)
  })

  test('409 comunidade_so_leitura: a frase do app na tela, o contexto relido uma vez e nada repetido', async () => {
    let soLeitura = false
    const { servidor } = await renderizarTela(
      <>
        <FaixaNasTelas />
        <Tela pilha titulo="Novo aviso">
          <Gravar />
        </Tela>
      </>,
      {
        papel: 'organizador',
        rotas: {
          [`GET ${EU}`]: () => euCom('organizador', { soLeitura })(),
          [`POST ${BASE}/avisos`]: () => {
            soLeitura = true
            return {
              status: 409,
              corpo: { erro: 'comunidade_so_leitura', mensagem: 'Texto qualquer do servidor.' },
            }
          },
        },
      },
    )
    expect(await screen.findByRole('button', { name: 'Publicar' })).toBeOnTheScreen()
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    const antes = pedidosPara(servidor, 'GET', EU).length
    expect(screen.queryByTestId('faixa-so-para-consulta')).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }))

    // A mensagem humana é a do app (nunca fala de dinheiro), mesmo que a API mande outra.
    expect((await screen.findAllByText(MENSAGEM_SO_PARA_CONSULTA)).length).toBeGreaterThan(0)
    expect(screen.queryByText('Texto qualquer do servidor.')).toBeNull()
    // O contexto volta do servidor e a faixa aparece (a frase fica no erro e na faixa).
    expect(await screen.findByTestId('faixa-so-para-consulta')).toBeOnTheScreen()
    expect(screen.getAllByText(MENSAGEM_SO_PARA_CONSULTA)).toHaveLength(2)
    expect(pedidosPara(servidor, 'GET', EU)).toHaveLength(antes + 1)
    // Sem laço: a gravação foi uma vez só, e reler não pede de novo.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50))
    })
    expect(pedidosPara(servidor, 'POST', `${BASE}/avisos`)).toHaveLength(1)
    expect(pedidosPara(servidor, 'GET', EU)).toHaveLength(antes + 1)
  })
})

describe('aviso da assinatura no Início (ADR 0011)', () => {
  test('o admin com assinaturaPrecisaDeAtencao vê o aviso, sem botão nem link', async () => {
    await renderizarTela(<AvisoDaAssinatura />, {
      papel: 'admin',
      rotas: { [`GET ${EU}`]: euCom('admin', { assinaturaPrecisaDeAtencao: true }) },
    })
    expect(await screen.findByText(MENSAGEM_ASSINATURA_PRECISA_DE_ATENCAO)).toBeOnTheScreen()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })

  test('o campo no detalhe da comunidade (onde a API manda) também mostra o aviso ao admin', async () => {
    await renderizarTela(
      <>
        <FaixaNasTelas />
        <AvisoDaAssinatura />
      </>,
      {
        papel: 'admin',
        rotas: {
          [`GET ${BASE}`]: () => ({
            status: 200,
            corpo: { ...detalhe('admin'), assinaturaPrecisaDeAtencao: true },
          }),
        },
      },
    )
    expect(await screen.findByText(MENSAGEM_ASSINATURA_PRECISA_DE_ATENCAO)).toBeOnTheScreen()
  })

  test('o membro não vê o aviso, mesmo que o campo venha', async () => {
    await renderizarTela(
      <>
        <AvisoDaAssinatura />
        <Matriz />
      </>,
      {
        papel: 'membro',
        rotas: { [`GET ${EU}`]: euCom('membro', { assinaturaPrecisaDeAtencao: true }) },
      },
    )
    expect(await screen.findByText('evento.ler=sim')).toBeOnTheScreen()
    expect(screen.queryByText(MENSAGEM_ASSINATURA_PRECISA_DE_ATENCAO)).toBeNull()
  })

  test('sem o campo, nem o admin vê', async () => {
    await renderizarTela(
      <>
        <AvisoDaAssinatura />
        <Matriz />
      </>,
      { papel: 'admin' },
    )
    expect(await screen.findByText('evento.ler=sim')).toBeOnTheScreen()
    expect(screen.queryByText(MENSAGEM_ASSINATURA_PRECISA_DE_ATENCAO)).toBeNull()
  })
})
