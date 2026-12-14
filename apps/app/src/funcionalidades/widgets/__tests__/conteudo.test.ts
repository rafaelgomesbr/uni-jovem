import type { RespostaDoInicioComMomento } from '@/funcionalidades/inicio/consultas'
import { INICIO } from '@/testes/fixturas'
import {
  aDias,
  aHoras,
  eventoDoMomento,
  inicioComMomento,
  liderDoMomento,
  momentoDeTeste,
  parteDoMomento,
} from '@/testes/momento'
import { FUSO } from '@/testes/telas'

import { linhaDoTempo, quadroDoEncontro, quadroParaResponder } from '../conteudo'

const ctx = {
  idioma: 'pt-BR' as const,
  fuso: FUSO,
  link: (c: string) => `unijovem:/${c}`,
  nomeDoApp: 'Blesseven',
}

function dados(...args: Parameters<typeof inicioComMomento>): RespostaDoInicioComMomento {
  return inicioComMomento(...args) as unknown as RespostaDoInicioComMomento
}

describe('quadro "Próximo encontro" (D144)', () => {
  test('sem sessão: pede para abrir o app, sem nenhum dado de conta', () => {
    const q = quadroDoEncontro(null, new Date(aDias(-1)), ctx)
    expect(q.tipo).toBe('fora')
    expect(q.vazioTitulo).toBe('Blesseven')
    expect(q.titulo).toBe('')
    expect(q.linha).toBe('Abra o Blesseven para ver o próximo encontro')
  })

  test('nada marcado: diz que não há encontro', () => {
    const q = quadroDoEncontro(
      dados(momentoDeTeste({ evento: null, estado: null, minutosParaInicio: null })),
      new Date(aDias(-1)),
      ctx,
    )
    expect(q.tipo).toBe('vazio')
    expect(q.vazioTitulo).toBe('Nada marcado')
  })

  test('véspera, com a parte confirmada: "Amanhã", a hora, o encontro e "Você: Vocal"', () => {
    const m = momentoDeTeste({ suaParte: [parteDoMomento({ estado: 'confirmada' })] })
    const q = quadroDoEncontro(dados(m), new Date(aHoras(-20)), ctx)
    expect(q).toMatchObject({
      tipo: 'encontro',
      rotulo: 'Amanhã',
      hora: '16:00',
      titulo: 'Sábado Jovem',
      parte: 'Você: Vocal',
      parteConfirmada: true,
      lugar: 'Salão da igreja',
      linha: 'Sábado Jovem, amanhã, 16:00',
      url: 'unijovem://evento/e1',
    })
  })

  test('a parte que espera resposta pede a resposta, em outra cor e com outro texto', () => {
    const m = momentoDeTeste({ suaParte: [parteDoMomento({ estado: 'pendente' })] })
    const q = quadroDoEncontro(dados(m), new Date(aDias(-5)), ctx)
    expect(q.parte).toBe('Responda: Vocal')
    expect(q.parteConfirmada).toBe(false)
  })

  test('quem lidera vê quantos confirmaram, a barra e quem lembrar', () => {
    const m = momentoDeTeste({ lider: liderDoMomento() })
    const q = quadroDoEncontro(dados(m), new Date(aDias(-2)), ctx)
    expect(q.ladoTitulo).toBe('9 de 11 confirmaram')
    expect(q.fracao).toBeCloseTo(9 / 11)
    expect(q.acao).toBe('Lembrar 2 pessoas')
    const um = quadroDoEncontro(
      dados(
        momentoDeTeste({
          lider: liderDoMomento({
            faltamResponder: [{ vinculoId: 'v1', nome: 'Davi Souza', funcoes: ['Baixo'] }],
            faltamResponderTotal: 1,
          }),
        }),
      ),
      new Date(aDias(-2)),
      ctx,
    )
    expect(um.acao).toBe('Lembrar Davi')
  })

  test('quem serve vê as músicas na coluna da direita', () => {
    const m = momentoDeTeste({ evento: eventoDoMomento({ musicas: 4 }) })
    const q = quadroDoEncontro(dados(m), new Date(aDias(-2)), ctx)
    expect(q.ladoTitulo).toBe('4 músicas')
    expect(q.acao).toBe('Ver o encontro')
  })

  test('o sol sobe conforme o encontro chega', () => {
    const m = dados(momentoDeTeste())
    const longe = quadroDoEncontro(m, new Date(aDias(-6)), ctx).sol
    const vespera = quadroDoEncontro(m, new Date(aHoras(-20)), ctx).sol
    const hora = quadroDoEncontro(m, new Date(aHoras(0.1)), ctx).sol
    expect(longe).toBeLessThan(vespera)
    expect(vespera).toBeLessThan(hora)
    expect(hora).toBe(1)
  })

  test('acontecendo: "Agora"; depois do fim, o quadro fica vazio', () => {
    const m = dados(momentoDeTeste())
    expect(quadroDoEncontro(m, new Date(aHoras(0.5)), ctx).rotulo).toBe('Agora')
    expect(quadroDoEncontro(m, new Date(aHoras(2)), ctx).tipo).toBe('vazio')
  })
})

describe('linha do tempo do iPhone', () => {
  test('o "Em 2 dias" vira "Amanhã", "Hoje", "Agora" e, no fim, o vazio, sem o app aberto', () => {
    const entradas = linhaDoTempo(dados(momentoDeTeste()), new Date(aDias(-2)), ctx)
    const rotulos = entradas.map((e) => e.props.rotulo)
    expect(rotulos[0]).toBe('Em 2 dias')
    expect(rotulos).toEqual(expect.arrayContaining(['Amanhã', 'Hoje', 'Agora']))
    expect(entradas.at(-1)?.props.tipo).toBe('vazio')
    // O fim do encontro é uma entrada exata.
    expect(entradas.at(-1)?.data.getTime()).toBe(Date.parse(INICIO) + 3_600_000)
    // Ordenada e sem duas entradas iguais em seguida.
    for (let i = 1; i < entradas.length; i++) {
      expect(entradas[i]!.data.getTime()).toBeGreaterThan(entradas[i - 1]!.data.getTime())
      expect(entradas[i]!.props).not.toEqual(entradas[i - 1]!.props)
    }
    expect(entradas.length).toBeLessThan(200)
  })
})

describe('quadro "Para responder" (D144)', () => {
  const escala = (parcial: Record<string, unknown> = {}) => ({
    id: 'a1',
    funcao: 'Vocal',
    estado: 'pendente',
    eventoId: 'e1',
    eventoTitulo: 'Noite de Louvor',
    eventoInicio: INICIO,
    etapaTitulo: 'Louvor',
    ...parcial,
  })

  test('a convocação mais próxima que espera resposta, e quantas mais', () => {
    const d = dados(momentoDeTeste(), {
      minhasEscalas: [
        escala({ id: 'a2', eventoId: 'e2', eventoTitulo: 'Depois', eventoInicio: aDias(7) }),
        escala(),
        escala({ id: 'a3', estado: 'confirmada' }),
      ],
    })
    const q = quadroParaResponder(d, new Date(aDias(-2)), ctx)
    expect(q).toMatchObject({
      tipo: 'pendente',
      titulo: 'Noite de Louvor',
      parte: 'Você: Vocal',
      mais: 'E mais 1',
      acao: 'Responder',
      url: 'unijovem://evento/e1',
    })
    expect(q.quando).toContain('16:00')
  })

  test('nada esperando: diz isso; sem sessão: pede para abrir o app', () => {
    const vazio = quadroParaResponder(dados(momentoDeTeste()), new Date(aDias(-2)), ctx)
    expect(vazio.tipo).toBe('vazio')
    expect(vazio.vazioTitulo).toBe('Nada esperando você')
    expect(quadroParaResponder(null, new Date(), ctx).tipo).toBe('fora')
  })

  test('convocação de encontro que já passou não aparece', () => {
    const d = dados(momentoDeTeste(), { minhasEscalas: [escala({ eventoInicio: aDias(-1) })] })
    expect(quadroParaResponder(d, new Date(aDias(0)), ctx).tipo).toBe('vazio')
  })
})
