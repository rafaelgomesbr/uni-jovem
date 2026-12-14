import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router } from 'expo-router'

import type { MinhaEscala } from '@/servicos/contratoDosEventos'
import { traduzirPara, type Traduzir } from '@/i18n'
import { BASE, FUSO, MEU_VINCULO, pedidosPara, renderizarTela } from '@/testes/telas'
import {
  formatarDataPorExtenso,
  hojeNoFuso,
  instanteDeDataEHora,
  somarDias,
} from '@/utilidades/datas'

import { encontrosDaEscala, resumoDosDias, TelaMinhaEscala } from '../TelaMinhaEscala'
import { nomeDaRegra, opcoesDaSemana } from '../regrasDaSemana'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  usePreventRemove: jest.fn(() => jest.fn()),
}))

const HOJE = hojeNoFuso(FUSO)
const t: Traduzir = (texto, v) => traduzirPara('pt-BR', texto, v)

function parte(p: Partial<MinhaEscala> & Pick<MinhaEscala, 'id' | 'eventoId'>): MinhaEscala {
  return {
    funcao: 'vocal',
    estado: 'confirmada',
    eventoTitulo: 'Sábado Jovem',
    eventoInicio: instanteDeDataEHora(somarDias(HOJE, 3), '19:00', FUSO),
    eventoStatus: 'publicado',
    etapaTitulo: null,
    substituicaoAberta: null,
    ...p,
  }
}

const ESCALAS: MinhaEscala[] = [
  parte({ id: 'a1', eventoId: 'e1' }),
  parte({ id: 'a2', eventoId: 'e1', funcao: 'violao', estado: 'pendente' }),
  parte({
    id: 'a3',
    eventoId: 'e2',
    eventoTitulo: 'Ensaio',
    eventoInicio: instanteDeDataEHora(somarDias(HOJE, 1), '20:00', FUSO),
  }),
  parte({ id: 'a4', eventoId: 'e3', eventoTitulo: 'Rascunho secreto', eventoStatus: 'rascunho' }),
]

beforeEach(() => jest.clearAllMocks())

describe('regras de "Minha escala" (D140)', () => {
  test('uma linha por encontro, em ordem; o que pede resposta manda na situação; rascunho fica fora', () => {
    const encontros = encontrosDaEscala(ESCALAS)
    expect(encontros.map((e) => e.titulo)).toEqual(['Ensaio', 'Sábado Jovem'])
    expect(encontros[1]?.situacao).toBe('pendente')
    expect(encontros[1]?.partes).toHaveLength(2)
  })

  test('o resumo dos dias diz quantos e quais', () => {
    expect(resumoDosDias([], t, 'pt-BR')).toBe(
      'Nenhum dia marcado. A liderança pode chamar você em qualquer dia.',
    )
    expect(resumoDosDias(['2026-12-18'], t, 'pt-BR')).toMatch(/^Você marcou 1 dia: 18/)
    expect(resumoDosDias(['2026-12-18', '2026-12-24', '2026-12-31'], t, 'pt-BR')).toMatch(
      /^Você marcou 3 dias: 18 .*, 24 .* e 31 /,
    )
  })
})

describe('"Todo domingo de manhã" (D141)', () => {
  test('o nome da regra, por dia e período', () => {
    expect(nomeDaRegra({ diaSemana: 0, periodo: 'manha' }, t)).toBe('Todo domingo de manhã')
    expect(nomeDaRegra({ diaSemana: 6, periodo: 'tarde' }, t)).toBe('Todo sábado à tarde')
    expect(nomeDaRegra({ diaSemana: 3, periodo: 'noite' }, t)).toBe('Toda quarta à noite')
  })

  test('oferece os horários dos encontros e os já marcados, sem repetir, na ordem da semana', () => {
    expect(
      opcoesDaSemana(
        [{ diaSemana: 3, periodo: 'noite' }],
        [
          { diaSemana: 6, periodo: 'tarde' },
          { diaSemana: 3, periodo: 'noite' },
          { diaSemana: 3, periodo: 'manha' },
        ],
      ),
    ).toEqual([
      { diaSemana: 3, periodo: 'manha' },
      { diaSemana: 3, periodo: 'noite' },
      { diaSemana: 6, periodo: 'tarde' },
    ])
    // Sem encontros nem regras, o exemplo do protótipo.
    expect(opcoesDaSemana([], [])).toEqual([{ diaSemana: 0, periodo: 'manha' }])
  })
})

describe('tela "Minha escala"', () => {
  function rotas(inicial: { data: string; disponivel: boolean; vinculo_id?: string }[] = []) {
    // O servidor guarda o que a pessoa marca: depois de gravar, a lista volta com o dia.
    let dias = [...inicial]
    let regras: { diaSemana: number; periodo: string }[] = []
    return {
      [`GET ${BASE}/disponibilidade/semanal`]: () => ({
        status: 200,
        corpo: { regras, horarios: [{ diaSemana: 6, periodo: 'tarde' }] },
      }),
      [`PUT ${BASE}/disponibilidade/semanal`]: (p: { corpo?: unknown }) => {
        const c = p.corpo as { diaSemana: number; periodo: string; naoPosso: boolean }
        regras = regras.filter((r) => r.diaSemana !== c.diaSemana || r.periodo !== c.periodo)
        if (c.naoPosso) regras.push({ diaSemana: c.diaSemana, periodo: c.periodo })
        return { status: 200, corpo: { ok: true } }
      },
      [`GET ${BASE}/minhas-escalas`]: () => ({ status: 200, corpo: { escalas: ESCALAS } }),
      [`GET ${BASE}/disponibilidade`]: () => ({
        status: 200,
        corpo: {
          disponibilidade: dias.map((d) => ({
            vinculo_id: MEU_VINCULO,
            observacao: null,
            nome: 'Ana Souza',
            ...d,
          })),
        },
      }),
      [`PUT ${BASE}/disponibilidade/${HOJE}`]: () => {
        dias = [...dias.filter((d) => d.data !== HOJE), { data: HOJE, disponivel: false }]
        return { status: 200, corpo: { ok: true } }
      },
      [`DELETE ${BASE}/disponibilidade/${HOJE}`]: () => {
        dias = dias.filter((d) => d.data !== HOJE)
        return { status: 200, corpo: { ok: true } }
      },
    }
  }

  test('as partes com a situação em palavras; tocar abre o encontro', async () => {
    await renderizarTela(<TelaMinhaEscala />, { papel: 'membro', rotas: rotas() })
    expect(await screen.findByText('Espera a sua resposta')).toBeOnTheScreen()
    expect(screen.getByText('Você confirmou')).toBeOnTheScreen()
    expect(screen.getByText(/^Vocal, /)).toBeOnTheScreen()
    expect(screen.queryByText('Rascunho secreto')).toBeNull()
    await fireEvent.press(screen.getByRole('button', { name: /^Sábado Jovem\./ }))
    expect(router.push).toHaveBeenLastCalledWith({
      pathname: '/evento/[eventoId]',
      params: { eventoId: 'e1' },
    })
  })

  test('tocar num dia marca "não posso" (com texto) e grava; tocar de novo desmarca', async () => {
    const { servidor } = await renderizarTela(<TelaMinhaEscala />, {
      papel: 'membro',
      rotas: rotas(),
    })
    const nome = formatarDataPorExtenso(HOJE, false, 'pt-BR')
    const dia = await screen.findByRole('checkbox', { name: `${nome}, hoje` })
    expect(dia).not.toBeChecked()
    await fireEvent.press(dia)
    expect(await screen.findByRole('checkbox', { name: `${nome}, hoje, não posso` })).toBeChecked()
    expect(screen.getByText(/^Você marcou 1 dia: /)).toBeOnTheScreen()
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PUT', `${BASE}/disponibilidade/${HOJE}`)[0]?.corpo).toEqual({
        disponivel: false,
      }),
    )
  })

  test('um dia já marcado desmarca com DELETE: volta ao neutro, sem dizer "posso"', async () => {
    const { servidor } = await renderizarTela(<TelaMinhaEscala />, {
      papel: 'membro',
      rotas: rotas([{ data: HOJE, disponivel: false }]),
    })
    const nome = formatarDataPorExtenso(HOJE, false, 'pt-BR')
    await fireEvent.press(await screen.findByRole('checkbox', { name: `${nome}, hoje, não posso` }))
    await waitFor(() =>
      expect(pedidosPara(servidor, 'DELETE', `${BASE}/disponibilidade/${HOJE}`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'PUT', `${BASE}/disponibilidade/${HOJE}`)).toHaveLength(0)
  })

  test('quem organiza vê só os próprios dias, nunca os de outra pessoa', async () => {
    await renderizarTela(<TelaMinhaEscala />, {
      papel: 'organizador',
      rotas: rotas([{ data: HOJE, disponivel: false, vinculo_id: 'outra-pessoa' }]),
    })
    const nome = formatarDataPorExtenso(HOJE, false, 'pt-BR')
    expect(await screen.findByRole('checkbox', { name: `${nome}, hoje` })).not.toBeChecked()
    expect(
      screen.getByText('Nenhum dia marcado. A liderança pode chamar você em qualquer dia.'),
    ).toBeOnTheScreen()
  })

  test('dia que passou não se marca (na grade fica desabilitado; na lista, de fonte grande, nem aparece)', async () => {
    const ontem = somarDias(HOJE, -1)
    await renderizarTela(<TelaMinhaEscala />, { papel: 'membro', rotas: rotas() })
    await screen.findByRole('checkbox', { name: new RegExp(', hoje') })
    const passado = screen.queryByRole('checkbox', {
      name: formatarDataPorExtenso(ontem, false, 'pt-BR'),
    })
    if (passado) expect(passado).toBeDisabled()
  })

  test('"Toda semana": ligar o horário do encontro grava a regra e o interruptor fica ligado', async () => {
    const { servidor } = await renderizarTela(<TelaMinhaEscala />, {
      papel: 'membro',
      rotas: rotas(),
    })
    const chave = await screen.findByRole('switch', { name: /Todo sábado à tarde/ })
    expect(chave).not.toBeChecked()
    await fireEvent.press(chave)
    await waitFor(() =>
      expect(pedidosPara(servidor, 'PUT', `${BASE}/disponibilidade/semanal`)).toHaveLength(1),
    )
    expect(pedidosPara(servidor, 'PUT', `${BASE}/disponibilidade/semanal`)[0]?.corpo).toEqual({
      diaSemana: 6,
      periodo: 'tarde',
      naoPosso: true,
    })
    await waitFor(() =>
      expect(screen.getByRole('switch', { name: /Todo sábado à tarde/ })).toBeChecked(),
    )
    expect(screen.getByText('Não posso')).toBeOnTheScreen()
  })
})
