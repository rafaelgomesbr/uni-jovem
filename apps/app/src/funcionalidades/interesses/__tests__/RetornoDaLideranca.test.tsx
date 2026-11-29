import { render, screen } from '@testing-library/react-native'

import { RetornoDaLideranca } from '../TelaTenhoInteresse'

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }))

describe('retorno da liderança no Tenho interesse (D86)', () => {
  test('a liderança assumiu: diz quem vai falar', async () => {
    await render(
      <RetornoDaLideranca
        acompanhamento={{ estado: 'vou_falar', quemVaiFalar: 'Olga' }}
        temAreas
        semWhatsapp={false}
      />,
    )
    expect(screen.getByText('A liderança viu o seu interesse')).toBeOnTheScreen()
    expect(screen.getByText('Olga vai falar com você.')).toBeOnTheScreen()
    expect(screen.queryByText('Quer que falem com você pelo WhatsApp?')).toBeNull()
  })

  test('sem WhatsApp no perfil: convida a pôr, com o caminho', async () => {
    await render(
      <RetornoDaLideranca
        acompanhamento={{ estado: 'novo', quemVaiFalar: null }}
        temAreas
        semWhatsapp
      />,
    )
    expect(screen.getByText('Quer que falem com você pelo WhatsApp?')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Colocar meu WhatsApp' })).toBeOnTheScreen()
  })

  test('nada marcado ainda: nada aparece', async () => {
    await render(<RetornoDaLideranca acompanhamento={null} temAreas={false} semWhatsapp />)
    expect(screen.queryByText('Quer que falem com você pelo WhatsApp?')).toBeNull()
  })
})
