/**
 * O que o teste da web nos três idiomas (01/12/2026) achou nos componentes de `ui/`: o
 * "(opcional)" fixo em português, o ponto duplicado no anúncio do erro ("encontro.. Confira") e o
 * Esc que não fechava as folhas na web.
 */
import type { Idioma } from '@uj/dominio'
import { act, cleanup, render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'

import { definirIdiomaAtivo, ProvedorDeIdioma, traduzirAgora } from '@/i18n'
import { juntarFrases } from '@/utilidades/frases'

import { Campo } from '../Campo'
import { AvisoDeFalha } from '../Falha'
import { FolhaNaTela } from '../FolhaNaTela'

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}))

afterEach(() => definirIdiomaAtivo('pt-BR'))

function noIdioma(idioma: Idioma, filhos: ReactNode) {
  return <ProvedorDeIdioma idiomaDaConta={idioma}>{filhos}</ProvedorDeIdioma>
}

describe('"(opcional)" no rótulo do campo', () => {
  test.each([
    ['pt-BR' as const, '(opcional)'],
    ['en' as const, '(optional)'],
    ['es' as const, '(opcional)'],
  ])('em %s: %s', async (idioma, opcional) => {
    await render(noIdioma(idioma, <Campo rotulo="Descrição" opcional />))
    expect(screen.getByText(opcional)).toBeOnTheScreen()
    if (idioma === 'en') expect(screen.queryByText('(opcional)')).toBeNull()
  })
})

describe('título e texto do aviso juntos, sem ponto duplicado', () => {
  test('juntarFrases só põe o ponto quando falta', () => {
    expect(juntarFrases(['Não deu para carregar o encontro.', 'Confira a internet.'])).toBe(
      'Não deu para carregar o encontro. Confira a internet.',
    )
    expect(juntarFrases(['Sem conexão', 'Confira a internet.'])).toBe(
      'Sem conexão. Confira a internet.',
    )
    expect(juntarFrases(['Quer mesmo?', null, '', 'Não dá para desfazer.'])).toBe(
      'Quer mesmo? Não dá para desfazer.',
    )
    expect(juntarFrases(['Disse “sim.”', 'Pronto'])).toBe('Disse “sim.” Pronto')
    expect(juntarFrases([null, undefined, false])).toBe('')
  })

  test.each([
    ['pt-BR' as const, 'Não deu para carregar o encontro. Confira a internet e tente de novo.'],
    ['en' as const, 'Could not load the meeting. Check your internet and try again.'],
  ])('o anúncio do erro do Início em %s', async (idioma, falado) => {
    const anuncio = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
      .mockImplementation(() => undefined)
    const simples = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => undefined)
    definirIdiomaAtivo(idioma)
    await render(
      noIdioma(
        idioma,
        <AvisoDeFalha
          titulo={traduzirAgora('Não deu para carregar o encontro.')}
          mensagem={traduzirAgora('Confira a internet e tente de novo.')}
        />,
      ),
    )
    const ditos = [...anuncio.mock.calls, ...simples.mock.calls].map((c) => c[0])
    expect(ditos).toContain(falado)
    expect(ditos.some((d) => d.includes('..'))).toBe(false)
    anuncio.mockRestore()
    simples.mockRestore()
  })
})

describe('Esc fecha a folha na web', () => {
  // O Jest roda sem navegador: a `window` ganha um alvo de eventos de verdade só neste bloco.
  const alvo = new EventTarget()
  const janela = globalThis as unknown as Record<string, unknown>
  const antes = {
    addEventListener: janela.addEventListener,
    removeEventListener: janela.removeEventListener,
  }

  beforeEach(() => {
    janela.addEventListener = alvo.addEventListener.bind(alvo)
    janela.removeEventListener = alvo.removeEventListener.bind(alvo)
  })
  afterEach(async () => {
    // O foco vai ao título 50 ms depois de abrir: espera, e desmonta antes de devolver a `window`
    // (a folha tira o ouvinte ao sair).
    await act(() => new Promise((pronto) => setTimeout(pronto, 60)))
    await cleanup()
    janela.addEventListener = antes.addEventListener
    janela.removeEventListener = antes.removeEventListener
  })

  async function teclar(tecla: string, jaTratado = false) {
    const evento = new Event('keydown', { cancelable: true })
    Object.defineProperty(evento, 'key', { value: tecla })
    if (jaTratado) evento.preventDefault()
    await act(async () => {
      alvo.dispatchEvent(evento)
    })
  }

  test('na web, Esc chama aoFechar; outra tecla não', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    const aoFechar = jest.fn()
    await render(
      <FolhaNaTela aberta titulo="Mais ações" aoFechar={aoFechar}>
        {null}
      </FolhaNaTela>,
    )
    await teclar('Enter')
    expect(aoFechar).not.toHaveBeenCalled()
    await teclar('Escape')
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })

  test('com uma folha por cima de outra, o Esc fecha só a de cima', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    const deBaixo = jest.fn()
    const deCima = jest.fn()
    await render(
      <>
        <FolhaNaTela aberta titulo="Folha de baixo" aoFechar={deBaixo}>
          {null}
        </FolhaNaTela>
        <FolhaNaTela aberta titulo="Folha de cima" aoFechar={deCima}>
          {null}
        </FolhaNaTela>
      </>,
    )
    await teclar('Escape')
    expect(deCima).toHaveBeenCalledTimes(1)
    expect(deBaixo).not.toHaveBeenCalled()
  })

  test('o diálogo de confirmação aberto por cima trata o Esc antes: a folha fica', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    const aoFechar = jest.fn()
    await render(
      <FolhaNaTela aberta titulo="Mais ações" aoFechar={aoFechar}>
        {null}
      </FolhaNaTela>,
    )
    await teclar('Escape', true)
    expect(aoFechar).not.toHaveBeenCalled()
  })

  test('folha fechada e celular não escutam o teclado', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    const aoFechar = jest.fn()
    await render(
      <FolhaNaTela aberta titulo="No celular" aoFechar={aoFechar}>
        {null}
      </FolhaNaTela>,
    )
    await teclar('Escape')
    jest.replaceProperty(Platform, 'OS', 'web')
    await render(
      <FolhaNaTela aberta={false} titulo="Fechada" aoFechar={aoFechar}>
        {null}
      </FolhaNaTela>,
    )
    await teclar('Escape')
    expect(aoFechar).not.toHaveBeenCalled()
  })
})
