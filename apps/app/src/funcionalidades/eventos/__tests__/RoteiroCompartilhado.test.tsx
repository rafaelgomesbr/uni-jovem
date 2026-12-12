/**
 * D105: "Compartilhar o roteiro". A liderança de uma igreja manda a ordem do culto no WhatsApp,
 * digitada à mão toda semana; o app monta o mesmo texto com a hora de cada etapa, quem conduz e
 * as músicas. O texto é conferido contra a doxologia real que a igreja mandou.
 */
import { act, screen, userEvent, waitFor } from '@testing-library/react-native'
import { MODELO_CULTO, calcularHorarios } from '@uj/dominio'
import { Share } from 'react-native'

import { EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import { BASE, COMUNIDADE, renderizarTela } from '@/testes/telas'
import { HospedeiroDeToast } from '@/ui/Toast'

import { DetalheDoEvento } from '../DetalheDoEvento'
import { textoDoRoteiro } from '../textoDoRoteiro'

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

const FUSO = 'America/Sao_Paulo'
// Sábado, 05/12/2026, 10:40 em Brasília.
const INICIO_DO_CULTO = '2026-12-05T13:40:00.000Z'

/** O culto da doxologia: as etapas do modelo "Culto", com os horários que o servidor calcula. */
function culto() {
  const horarios = calcularHorarios(new Date(INICIO_DO_CULTO), MODELO_CULTO.etapas)
  const etapas = MODELO_CULTO.etapas.map((e, i) => ({
    id: `etapa-${i}`,
    ordem: i,
    titulo: e.titulo,
    descricao: null,
    duracaoMin: e.duracaoMin,
    versao: 1,
    inicioPrevisto: horarios[i]!.inicio.toISOString(),
    fimPrevisto: horarios[i]!.fim.toISOString(),
  }))
  const pessoa = (id: string, etapa: number, nome: string, funcao = 'responsável') => ({
    id,
    etapaId: `etapa-${etapa}`,
    vinculoId: `vinculo-${id}`,
    funcao,
    estado: 'confirmada' as const,
    nome,
  })
  return eventoDeTeste({
    titulo: 'Culto divino',
    inicio: INICIO_DO_CULTO,
    fuso: FUSO,
    duracaoMin: 85,
    local: {
      id: 'local-1',
      nome: 'Universitária',
      tipo: 'interno',
      endereco: null,
      latitude: null,
      longitude: null,
      referencia: null,
    },
    etapas,
    atribuicoes: [
      pessoa('a', 0, 'Tamires'),
      pessoa('b', 1, 'Eli'),
      pessoa('c', 4, 'Rafael'),
      pessoa('d', 5, 'Rafael', 'Pregador'),
      // Quem recusou não aparece no roteiro.
      { ...pessoa('e', 5, 'Caio'), estado: 'recusada' as const },
    ],
  })
}

const MUSICAS = [
  { etapaId: 'etapa-2', titulo: 'Te agradeço', ordem: 0 },
  { etapaId: 'etapa-3', titulo: 'Aclame ao Senhor', ordem: 1 },
  { etapaId: 'etapa-3', titulo: 'Teu Santo Nome', ordem: 2 },
  { etapaId: 'etapa-3', titulo: 'Perto de Jesus', ordem: 3 },
  { etapaId: null, titulo: 'Permaneça em mim', ordem: 4 },
]

describe('texto do roteiro (D105)', () => {
  test('sai como a doxologia: hora, etapa, quem conduz e as músicas de cada parte', () => {
    expect(textoDoRoteiro(culto(), MUSICAS, (c) => c, 'pt-BR')).toBe(
      [
        '*Culto divino*',
        'sábado, 5 de dezembro',
        'Universitária',
        '',
        '10:40 Anúncios: Tamires',
        '10:45 Adoração infantil: Eli',
        '10:55 Dízimos e ofertas',
        '   ♪ Te agradeço',
        '11:10 Louvor',
        '   ♪ Aclame ao Senhor',
        '   ♪ Teu Santo Nome',
        '   ♪ Perto de Jesus',
        '11:28 Oração intercessora: Rafael',
        '11:30 Sermão: Rafael (Pregador)',
        '12:00 Oração final',
        '',
        'Músicas',
        '   ♪ Permaneça em mim',
      ].join('\n'),
    )
  })

  test('sem local e sem músicas, só as etapas', () => {
    const texto = textoDoRoteiro({ ...culto(), local: null }, [], (c) => c, 'pt-BR')
    expect(texto.split('\n').slice(0, 4)).toEqual([
      '*Culto divino*',
      'sábado, 5 de dezembro',
      '',
      '10:40 Anúncios: Tamires',
    ])
    expect(texto).not.toContain('Músicas')
    expect(texto).not.toContain('Caio')
  })
  test('quem conduz sem ter o app entra no fim, como foi escrito (D122)', () => {
    const evento = culto()
    const etapas = evento.etapas.map((e, i) =>
      i === 5
        ? { ...e, responsavelDeFora: 'Pr. Sérgio (Associação)' }
        : i === 6
          ? { ...e, responsavelDeFora: '  Pr. Alceu e diáconos  ' }
          : e,
    )
    const linhas = textoDoRoteiro({ ...evento, etapas }, [], (c) => c, 'pt-BR').split('\n')
    expect(linhas).toContain('11:30 Sermão: Rafael (Pregador), Pr. Sérgio (Associação)')
    expect(linhas).toContain('12:00 Oração final: Pr. Alceu e diáconos')
  })
})

describe('aba Roteiro: Compartilhar o roteiro', () => {
  const CAMINHO = `${BASE}/eventos/${EVENTO_ID}`

  function montar(papel: 'organizador' | 'membro') {
    return renderizarTela(
      <>
        <DetalheDoEvento comunidadeId={COMUNIDADE} eventoId={EVENTO_ID} abaInicial="roteiro" />
        <HospedeiroDeToast />
      </>,
      {
        papel,
        rotas: {
          [`GET ${CAMINHO}`]: () => ({ status: 200, corpo: culto() }),
          [`GET ${CAMINHO}/inscricoes`]: () => ({
            status: 200,
            corpo: { contagem: { confirmadas: 0, espera: 0, presentes: 0 }, inscricoes: [] },
          }),
          [`GET ${BASE}/minhas-escalas`]: () => ({ status: 200, corpo: { escalas: [] } }),
          [`GET ${CAMINHO}/repertorio`]: () => ({ status: 200, corpo: { itens: MUSICAS } }),
        },
      },
    )
  }

  test('quem organiza manda o roteiro inteiro, com as músicas lidas na hora', async () => {
    const compartilhar = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined })
    await montar('organizador')
    await userEvent
      .setup()
      .press(await screen.findByRole('button', { name: 'Compartilhar o roteiro' }))
    await waitFor(() => expect(compartilhar).toHaveBeenCalledTimes(1))
    const { message } = compartilhar.mock.calls[0]![0] as { message: string }
    expect(message).toContain('10:40 Anúncios: Tamires')
    expect(message).toContain('   ♪ Te agradeço')
    expect(message).toContain('11:30 Sermão: Rafael (Pregador)')
    await act(async () => {})
    compartilhar.mockRestore()
  })

  test('o membro não tem o botão', async () => {
    await montar('membro')
    expect(await screen.findByText('Anúncios')).toBeOnTheScreen()
    expect(screen.queryByRole('button', { name: 'Compartilhar o roteiro' })).toBeNull()
  })
})
