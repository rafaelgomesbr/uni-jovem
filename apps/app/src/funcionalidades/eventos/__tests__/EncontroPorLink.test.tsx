/**
 * ADR 0012: o encontro aberto por link (`/app/evento/:id`) não diz de qual comunidade é. Na
 * comunidade ativa, segue como sempre; em outra comunidade da pessoa, o app troca para ela (e
 * diz); em nenhuma, a frase humana com o caminho do Início.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { Text } from 'react-native'

import * as comunidadeAtivaSalva from '@/estado/comunidadeAtivaSalva'
import { EVENTO_ID, eventoDeTeste } from '@/testes/fixturas'
import { BASE, COMUNIDADE, pedidosPara, renderizarTela, respostaEu } from '@/testes/telas'
import { mostrarToast } from '@/ui/Toast'

import { EncontroPorLink, TEXTO_DE_ENCONTRO_DE_FORA } from '../EncontroPorLink'

jest.mock('@/ui/Toast', () => ({
  ...jest.requireActual('@/ui/Toast'),
  mostrarToast: jest.fn(),
}))

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: jest.fn(() => ({})),
  usePreventRemove: jest.fn(() => jest.fn()),
}))

const OUTRA = '99999999-9999-4999-8999-000000000001'
const NA_ATIVA = `GET ${BASE}/eventos/${EVENTO_ID}`
const NA_OUTRA = `GET /api/v1/c/${OUTRA}/eventos/${EVENTO_ID}`
const NAO_ACHOU = () => ({ status: 404, corpo: { erro: 'nao_encontrado', mensagem: 'Não achou.' } })

/** A pessoa é de duas comunidades: a de teste (ativa) e a Jovens Norte. */
function duasComunidades() {
  const eu = respostaEu('membro')
  return {
    'GET /api/v1/eu': () => ({
      status: 200,
      corpo: {
        ...eu,
        comunidades: [
          ...eu.comunidades,
          { ...eu.comunidades[0]!, id: OUTRA, nome: 'Jovens Norte', cor: '#C2410C' },
        ],
      },
    }),
  }
}

function montar(rotas: object) {
  return renderizarTela(
    <EncontroPorLink comunidadeId={COMUNIDADE} eventoId={EVENTO_ID}>
      <Text>O encontro</Text>
    </EncontroPorLink>,
    { papel: 'membro', rotas: rotas as never },
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useLocalSearchParams).mockReturnValue({})
})

test('na comunidade ativa: o encontro abre como sempre, sem procurar nas outras', async () => {
  const { servidor } = await montar({
    ...duasComunidades(),
    [NA_ATIVA]: () => ({ status: 200, corpo: eventoDeTeste() }),
  })
  expect(await screen.findByText('O encontro')).toBeOnTheScreen()
  expect(pedidosPara(servidor, 'GET', `/api/v1/c/${OUTRA}/eventos/${EVENTO_ID}`)).toHaveLength(0)
})

test('o encontro é de outra comunidade da pessoa: o app troca para ela', async () => {
  const trocar = jest.spyOn(comunidadeAtivaSalva, 'gravarComunidadeAtiva')
  await montar({
    ...duasComunidades(),
    [NA_ATIVA]: NAO_ACHOU,
    [NA_OUTRA]: () => ({ status: 200, corpo: eventoDeTeste() }),
  })
  await waitFor(() => expect(trocar).toHaveBeenCalledWith('conta-eu', OUTRA))
  expect(screen.queryByText(TEXTO_DE_ENCONTRO_DE_FORA)).toBeNull()
  // A troca nunca é muda: a pessoa sabe em que igreja está agora.
  await waitFor(() =>
    expect(mostrarToast).toHaveBeenCalledWith({
      texto: 'Este encontro é da Jovens Norte. O app passou para essa comunidade.',
    }),
  )
  expect(mostrarToast).toHaveBeenCalledTimes(1)
})

test('de nenhuma comunidade da pessoa: a frase humana e o caminho do Início', async () => {
  await montar({ ...duasComunidades(), [NA_ATIVA]: NAO_ACHOU, [NA_OUTRA]: NAO_ACHOU })
  expect(await screen.findByText(TEXTO_DE_ENCONTRO_DE_FORA)).toBeOnTheScreen()
  expect(screen.queryByText('O encontro')).toBeNull()
  await fireEvent.press(screen.getByRole('button', { name: 'Ir para o Início' }))
  expect(router.replace).toHaveBeenCalledWith('/')
})
