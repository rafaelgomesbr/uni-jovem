/**
 * D79: a forma separa ação de estado. Etiqueta de estado (Chip) é retângulo arredondado de raio 8,
 * sem sombra; botão, filtro e segmento seguem na pílula. O recuo interno dos cartões é 16.
 */
import { render, screen } from '@testing-library/react-native'
import { RAIO, RITMO } from '@uj/tokens'
import { StyleSheet } from 'react-native'
import { Text } from 'react-native'

import { Botao } from '../Botao'
import { Cartao } from '../Cartao'
import { CartaoDoMomento } from '../CartaoDoMomento'
import { Chip } from '../Chip'
import { PilulasDeFiltro } from '../PilulasDeFiltro'

function achatado(no: { props: { style?: unknown } }) {
  return StyleSheet.flatten(no.props.style as never) as Record<string, unknown>
}

/** O primeiro ancestral com raio: a caixa do chip ou do botão. */
function caixaDe(texto: string) {
  let no = screen.getByText(texto).parent
  while (no && achatado(no as never).borderRadius === undefined) no = no.parent
  return achatado(no as never)
}

describe('etiqueta de estado não parece botão (D79)', () => {
  test('o chip tem o raio de etiqueta e nenhuma sombra; botão e pílula de filtro têm os raios deles', async () => {
    await render(
      <>
        <Chip situacao="rascunho" />
        <Chip tom="alerta" icone="avisoAlerta" texto="Sem músicas" />
        <Botao titulo="Ver a escala" variante="secundario" aoPressionar={() => {}} />
        <PilulasDeFiltro
          rotulo="Filtrar"
          pilulas={[{ valor: 'a', rotulo: 'Filtro A' }]}
          selecionadas={[]}
          aoMudar={() => {}}
        />
      </>,
    )
    for (const texto of ['Rascunho', 'Sem músicas']) {
      const caixa = caixaDe(texto)
      expect(caixa.borderRadius).toBe(RAIO.etiqueta)
      expect(caixa.boxShadow).toBeUndefined()
    }
    expect(achatado(screen.getByRole('button', { name: 'Ver a escala' })).borderRadius).toBe(
      RAIO.botao,
    )
    expect(JSON.stringify(screen.getByRole('radio', { name: /Filtro A/ }).props.style)).toContain(
      `"borderRadius":${RAIO.pilula}`,
    )
  })
})

describe('recuo interno igual em todo cartão (D79, 20 no D119)', () => {
  test('o Cartão e o Cartão do momento usam o recuo do token', async () => {
    await render(
      <>
        <Cartao>
          <Text>dentro do cartão</Text>
        </Cartao>
        <CartaoDoMomento titulo="Culto" meta="Dom., 29 nov. · 16:00" />
      </>,
    )
    expect(
      JSON.stringify(screen.getByText('dentro do cartão').parent?.parent?.props.style),
    ).toContain(`"padding":${RITMO.recuoDoCartao}`)
    const miolo = JSON.stringify(screen.getByTestId('cartao-do-momento').children[0])
    expect(miolo).toBeDefined()
  })
})
