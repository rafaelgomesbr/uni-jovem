/**
 * Os textos próprios dos componentes de `ui/` seguem o idioma do app (D102): o "Fechar" e o
 * "Voltar" do cabeçalho, o erro de tela com "Tentar de novo", o estado do interruptor e os botões
 * de ordem. Quem chama traduz o que passa por prop; o componente traduz o que é dele.
 */
import type { Idioma } from '@uj/dominio'
import { render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'

import { definirIdiomaAtivo, ProvedorDeIdioma } from '@/i18n'
import { ErroDaApi } from '@/servicos/erros'

import { BotoesDeOrdem } from '../BotoesDeOrdem'
import { BotaoDeSaida } from '../CabecalhoDeTela'
import { ErroDaTela } from '../Falha'
import { Interruptor } from '../Interruptor'
import { frasePraDesfazer } from '../ToastComDesfazer'

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}))

afterEach(() => definirIdiomaAtivo('pt-BR'))

function noIdioma(idioma: Idioma, filhos: ReactNode) {
  return <ProvedorDeIdioma idiomaDaConta={idioma}>{filhos}</ProvedorDeIdioma>
}

describe.each([
  {
    idioma: 'en' as const,
    fechar: 'Close',
    voltar: 'Back',
    titulo: 'Could not open',
    tentar: 'Try again',
    ligado: 'On',
    subir: 'Move up Worship',
    lugar: 'Position 1 of 3. It is already the first.',
  },
  {
    idioma: 'es' as const,
    fechar: 'Cerrar',
    voltar: 'Volver',
    titulo: 'No se pudo abrir',
    tentar: 'Intentar de nuevo',
    ligado: 'Activado',
    subir: 'Subir Alabanza',
    lugar: 'Posición 1 de 3. Ya es el primero.',
  },
])('componentes de ui em $idioma', (e) => {
  test('o cabeçalho diz Fechar no modal e Voltar na pilha', async () => {
    await render(
      noIdioma(
        e.idioma,
        <>
          <BotaoDeSaida modal aoPressionar={() => undefined} />
          <BotaoDeSaida modal={false} aoPressionar={() => undefined} />
        </>,
      ),
    )
    expect(screen.getByRole('button', { name: e.fechar })).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: e.voltar })).toBeOnTheScreen()
  })

  test('o erro de tela tem título e "Tentar de novo" no idioma', async () => {
    await render(
      noIdioma(e.idioma, <ErroDaTela erro={new Error()} aoTentarDeNovo={() => undefined} />),
    )
    expect(screen.getByText(e.titulo)).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: e.tentar })).toBeOnTheScreen()
  })

  test('o interruptor diz o estado e os botões de ordem dizem a posição', async () => {
    await render(
      noIdioma(
        e.idioma,
        <>
          <Interruptor rotulo="X" ligado aoMudar={() => undefined} />
          <BotoesDeOrdem
            nome={e.idioma === 'en' ? 'Worship' : 'Alabanza'}
            posicao={0}
            total={3}
            aoSubir={() => undefined}
            aoDescer={() => undefined}
          />
        </>,
      ),
    )
    expect(screen.getByText(e.ligado)).toBeOnTheScreen()
    expect(screen.getByRole('button', { name: e.subir })).toHaveProp('accessibilityHint', e.lugar)
  })
})

describe('fora da tela', () => {
  test('mensagem da API e a frase do Desfazer saem no idioma ativo', () => {
    definirIdiomaAtivo('en')
    expect(new ErroDaApi(401, 'nao_autenticado', 'Entre para continuar.').mensagem).toBe(
      'Sign in to continue.',
    )
    expect(frasePraDesfazer(5)).toBe('You have 5 seconds to undo.')
    definirIdiomaAtivo('es')
    expect(new ErroDaApi(403, 'sem_permissao', 'Sua conta não está ativa.').mensagem).toBe(
      'Tu cuenta no está activa.',
    )
    expect(frasePraDesfazer(1)).toBe('Tienes 1 segundo para deshacer.')
  })
})
