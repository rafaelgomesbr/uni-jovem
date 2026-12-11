import { fireEvent, render, screen } from '@testing-library/react-native'
import { RAIO, TEMAS } from '@uj/tokens'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { CampoDeData, CampoDeHora } from '../CampoDeMomento'

// No iOS, o seletor nativo só mede a altura: a largura vem do pai. Dentro da
// meia coluna "Data | Hora" o calendário saía cortado e a roda de horas sumia
// (largura 0). Por isso o seletor abre numa folha da largura da tela.
function DataEHora() {
  const [data, setData] = useState<string | null>('2026-11-21')
  const [hora, setHora] = useState<string | null>('16:00')
  return (
    <View style={{ flexDirection: 'row' }}>
      <View style={{ flex: 1.4 }}>
        <CampoDeData rotulo="Data" valor={data} aoMudar={setData} />
      </View>
      <View style={{ flex: 1 }}>
        <CampoDeHora rotulo="Hora" valor={hora} aoMudar={setHora} />
      </View>
    </View>
  )
}

describe('CampoDeMomento no iOS', () => {
  test('a data abre numa folha com o calendário na largura toda e só "Pronto" fecha', async () => {
    await render(<DataEHora />)
    expect(screen.queryByTestId('seletor-de-data')).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: /^Data:/ }))

    const seletor = screen.getByTestId('seletor-de-data')
    expect(seletor.props.display).toBe('inline')
    expect(seletor.props.style).toMatchObject({ alignSelf: 'stretch' })
    expect(screen.getByRole('header', { name: 'Escolher a data' })).toBeOnTheScreen()
    // A data já vale a cada toque: um "Fechar" ao lado de "Pronto" sugeria descartar (pedido do
    // dono, 30/11/2026, sem redundância).
    expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull()

    await fireEvent.press(screen.getByRole('button', { name: 'Pronto' }))
    expect(screen.queryByTestId('seletor-de-data')).toBeNull()
  })

  test('a hora abre a roda numa folha, sem depender da coluna estreita', async () => {
    await render(<DataEHora />)

    await fireEvent.press(screen.getByRole('button', { name: /^Hora:/ }))

    const seletor = screen.getByTestId('seletor-de-data')
    expect(seletor.props.display).toBe('spinner')
    expect(seletor.props.style).toMatchObject({ alignSelf: 'stretch' })
    expect(screen.getByRole('header', { name: 'Escolher o horário' })).toBeOnTheScreen()
  })
})

describe('CampoDeMomento: a mesma caixa do Campo (D64)', () => {
  test('vazio, mostra "Escolher" em `campoExemplo`, e a caixa tem 56 e raio 16', async () => {
    await render(<CampoDeData rotulo="Data" valor={null} aoMudar={() => {}} />)
    const exemplo = screen.getByText('Escolher')
    expect(exemplo).toHaveStyle({
      color: TEMAS.claro.base.campoExemplo,
      fontSize: 16,
      lineHeight: 22,
    })
    const caixa = screen.getByRole('button', { name: /^Data:/ })
    expect(StyleSheet.flatten(caixa.props.style as never)).toMatchObject({
      minHeight: 56,
      borderRadius: RAIO.campo,
      backgroundColor: TEMAS.claro.base.campoFundo,
    })
  })

  test('com valor, o texto é `texto`; o anel de foco liga enquanto o seletor está aberto', async () => {
    await render(<CampoDeData rotulo="Data" valor="2026-11-21" aoMudar={() => {}} />)
    expect(screen.getByText(/21/)).toHaveStyle({ color: TEMAS.claro.base.texto })
    const anel = () =>
      StyleSheet.flatten(screen.getByTestId('momento-data-anel').props.style as never) as {
        opacity: number
      }
    expect(anel().opacity).toBe(0)
    await fireEvent.press(screen.getByRole('button', { name: /^Data:/ }))
    expect(anel().opacity).toBe(1)
    await fireEvent.press(screen.getByRole('button', { name: 'Pronto' }))
    expect(anel().opacity).toBe(0)
  })
})
