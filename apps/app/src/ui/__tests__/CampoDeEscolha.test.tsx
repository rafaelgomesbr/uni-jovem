import { fireEvent, render, screen } from '@testing-library/react-native'
import { useState } from 'react'

import { escolherNaLista, escolhidaEm, opcoesDe, seletorDe } from '@/testes/escolha'

import { CampoDeEscolha } from '../CampoDeEscolha'
import { CampoDeEscolha as CampoDeEscolhaNaWeb } from '../CampoDeEscolha.web'
import type { Opcao } from '../ListaDeOpcoes'

/**
 * O campo de escolha sobre o seletor do próprio aparelho (pedido do dono, 01/12/2026): o `Picker`
 * do @expo/ui no iOS e no Android (dublê em `jest.setup.ts`) e o `<select>` do navegador na web.
 */

const OPCOES: Opcao<string>[] = [
  { valor: 'todos', rotulo: 'Todos os ministérios' },
  { valor: 'geral', rotulo: 'Geral', descricao: 'Só os encontros de toda a igreja' },
  { valor: 'arquivado', rotulo: 'Dança', desabilitada: true },
  { valor: 'musica', rotulo: 'Música' },
]

function Escolha({
  inicial = null,
  desabilitado = false,
  erro,
  aoMudar,
  web = false,
}: {
  inicial?: string | null
  desabilitado?: boolean
  erro?: string
  aoMudar?: (v: string) => void
  web?: boolean
}) {
  const [valor, setValor] = useState<string | null>(inicial)
  const Campo = web ? CampoDeEscolhaNaWeb : CampoDeEscolha
  return (
    <Campo
      rotulo="Ministério"
      valor={valor}
      aoMudar={(v) => {
        setValor(v)
        aoMudar?.(v)
      }}
      opcoes={OPCOES}
      desabilitado={desabilitado}
      erro={erro}
    />
  )
}

describe('CampoDeEscolha (seletor nativo)', () => {
  test('rótulo visível acima, "Escolha..." enquanto nada foi escolhido, e escolher pelo menu', async () => {
    const aoMudar = jest.fn()
    await render(<Escolha aoMudar={aoMudar} />)
    expect(screen.getByText('Ministério')).toBeOnTheScreen()
    expect(seletorDe('Ministério').props.accessibilityLabel).toBe('Ministério')
    expect(escolhidaEm('Ministério')).toBe('Escolha...')
    // A desabilitada não entra no menu do sistema (ele não mostra linha apagada).
    expect(opcoesDe('Ministério')).toEqual([
      'Escolha...',
      'Todos os ministérios',
      'Geral',
      'Música',
    ])

    await escolherNaLista('Ministério', 'Geral')
    expect(aoMudar).toHaveBeenCalledWith('geral')
    expect(escolhidaEm('Ministério')).toBe('Geral')
    // Escolhido, o "Escolha..." sai do menu, e a descrição da opção aparece embaixo do campo.
    expect(opcoesDe('Ministério')).toEqual(['Todos os ministérios', 'Geral', 'Música'])
    expect(screen.getByText('Só os encontros de toda a igreja')).toBeOnTheScreen()
  })

  test('escolher a mesma opção, o "Escolha..." ou uma desabilitada não chama aoMudar', async () => {
    const aoMudar = jest.fn()
    await render(<Escolha inicial="musica" aoMudar={aoMudar} />)
    await fireEvent(seletorDe('Ministério'), 'valueChange', 'musica')
    await fireEvent(seletorDe('Ministério'), 'valueChange', 'arquivado')
    expect(aoMudar).not.toHaveBeenCalled()
  })

  test('a opção desabilitada que já estava escolhida continua à vista', async () => {
    await render(<Escolha inicial="arquivado" />)
    expect(escolhidaEm('Ministério')).toBe('Dança')
  })

  test('desabilitado: o menu não abre nem muda', async () => {
    const aoMudar = jest.fn()
    await render(<Escolha desabilitado aoMudar={aoMudar} />)
    expect(seletorDe('Ministério').props.accessibilityState).toEqual({ disabled: true })
    await fireEvent(seletorDe('Ministério'), 'valueChange', 'geral')
    expect(aoMudar).not.toHaveBeenCalled()
  })

  test('erro em texto embaixo do campo', async () => {
    await render(<Escolha erro="Escolha o ministério." />)
    expect(screen.getByText('Escolha o ministério.')).toBeOnTheScreen()
  })
})

describe('CampoDeEscolha na web (<select> do navegador)', () => {
  function select() {
    return screen.getByLabelText('Ministério')
  }

  test('o select nativo, com "Escolha..." que não se escolhe de volta, e a mudança', async () => {
    const aoMudar = jest.fn()
    await render(<Escolha web aoMudar={aoMudar} />)
    expect(select().type).toBe('select')
    expect(select().props.value).toBe(
      (select().children[0] as unknown as { props: { value: string } }).props.value,
    )
    const opcoes = (
      select().children as unknown as { props: { label: string; disabled: boolean } }[]
    ).map((o) => [o.props.label, o.props.disabled])
    expect(opcoes).toEqual([
      ['Escolha...', true],
      ['Todos os ministérios', false],
      ['Geral', false],
      ['Música', false],
    ])
    await fireEvent(select(), 'change', { currentTarget: { value: 'geral' } })
    expect(aoMudar).toHaveBeenCalledWith('geral')
    expect(select().props.value).toBe('geral')
    expect(screen.getByText('Só os encontros de toda a igreja')).toBeOnTheScreen()
  })

  test('foco visível: o anel e o halo só com o foco', async () => {
    await render(<Escolha web />)
    expect(select().props.style.boxShadow).toBe('none')
    await fireEvent(select(), 'focus')
    expect(select().props.style.boxShadow).toMatch(/inset 0 0 0 1px .*, 0 0 0 \d+px /)
    await fireEvent(select(), 'blur')
    expect(select().props.style.boxShadow).toBe('none')
  })

  test('erro e desabilitado chegam ao select', async () => {
    await render(<Escolha web erro="Escolha o ministério." desabilitado />)
    expect(select().props['aria-invalid']).toBe(true)
    expect(select().props.disabled).toBe(true)
    expect(screen.getByText('Escolha o ministério.')).toBeOnTheScreen()
  })
})
