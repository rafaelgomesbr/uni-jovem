/**
 * O leitor de cifra em inglês e em espanhol (D102): os controles mudam de idioma, a cifra não. O
 * nome das notas e dos acordes (A, F♯m) é internacional e continua igual; "Tom" vira "Key" e "Tono",
 * "Capotraste" vira "Capo" e "Cejilla".
 */
import { render, screen, userEvent } from '@testing-library/react-native'
import type { Idioma } from '@uj/dominio'

import { ProvedorDeIdioma } from '@/i18n'

import { LeitorDeCifra } from '../LeitorDeCifra'

const CIFRA = '{key: G}\n[G]Sobre a rocha eu [D]firmo os meus pés\n[Em]Quando o vento [C]vem'
const PRIMEIRA = 'Sobre a rocha eu firmo os meus pés'

async function abrirEm(idioma: Idioma) {
  await render(
    <ProvedorDeIdioma idiomaDaConta={idioma}>
      <LeitorDeCifra cifra={CIFRA} tomOriginal="G" tomDoDia="A" />
    </ProvedorDeIdioma>,
  )
}

describe('leitor de cifra no idioma da pessoa (D102)', () => {
  test('em inglês: Key, Capo e os botões em inglês; a letra e os acordes não mudam', async () => {
    await abrirEm('en')
    expect(screen.getByText('Key A')).toBeOnTheScreen()
    expect(screen.getByText('Capo: none')).toBeOnTheScreen()
    expect(screen.getByText('Text size')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Larger text' })).toBeOnTheScreen()
    expect(screen.getByLabelText(`${PRIMEIRA}. Chords: A, E`)).toBeOnTheScreen()

    await userEvent.setup().press(screen.getByRole('button', { name: 'Key up' }))
    expect(screen.getByText('Key B♭')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Back to the key of the day (A)' })).toBeOnTheScreen()
    expect(screen.queryByText(/Tom/)).toBeNull()
  })

  test('em espanhol: Tono, Cejilla e os botões em espanhol, tratando por tú', async () => {
    await abrirEm('es')
    expect(screen.getByText('Tono A')).toBeOnTheScreen()
    expect(screen.getByText('Cejilla: sin')).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: 'Subir traste' })).toBeOnTheScreen()
    expect(screen.getByLabelText(`${PRIMEIRA}. Acordes: A, E`)).toBeOnTheScreen()

    await userEvent.setup().press(screen.getByRole('button', { name: 'Bajar tono' }))
    expect(screen.getByText('Tono A♭')).toBeOnTheScreen()
    expect(screen.getByText('Solo para ti: el tono del día sigue en A.')).toBeOnTheScreen()
  })
})
