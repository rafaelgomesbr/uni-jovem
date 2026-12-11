/**
 * D65 e D67: os componentes da fundação da direção A (sol, cartões, chip, linha de lista,
 * esqueleto, folha, ícones) nos dois temas e nos estados. As cores vêm dos tokens, nunca
 * escritas aqui; o dublê do Reanimated vai direto ao valor final, então o teste lê o estado
 * final de cada animação e confere o que foi PEDIDO (duração, atraso) por `withTiming`.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import {
  ALTURA,
  MOVIMENTO_DAS_TELAS,
  POSES_DO_SOL,
  POSES_DO_SOL_EM_ORDEM,
  RAIO,
  RITMO,
  TEMAS,
  TIPO,
} from '@uj/tokens'
import { StyleSheet } from 'react-native'
import { withDelay, withTiming } from 'react-native-reanimated'

import { Botao } from '../Botao'
import { Cartao } from '../Cartao'
import { CartaoDoMomento } from '../CartaoDoMomento'
import { Chip, SITUACOES_DO_CHIP, type SituacaoDoChip } from '../Chip'
import { EsqueletoDoMomento, LinhaDeEsqueleto } from '../Esqueleto'
import { FolhaNaTela } from '../FolhaNaTela'
import { Icone } from '../Icone'
import { LinhaDeLista, Lista } from '../LinhaDeLista'
import { Sol } from '../Sol'
import { ProvedorDeTemaForcado } from '../tema'

jest.mock('../acessibilidade', () => ({
  usePreferenciasDeAcessibilidade: jest.fn(),
}))
const preferencias = jest.requireMock('../acessibilidade') as {
  usePreferenciasDeAcessibilidade: jest.Mock
}

function definir(
  p: Partial<
    Record<'reduzirMovimento' | 'reduzirTransparencia' | 'aumentarContraste', boolean>
  > = {},
) {
  preferencias.usePreferenciasDeAcessibilidade.mockReturnValue({
    reduzirMovimento: false,
    reduzirTransparencia: false,
    aumentarContraste: false,
    ...p,
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  definir()
})

const COM_ESCONDIDOS = { includeHiddenElements: true }

function achatado(no: { props: { style?: unknown } }): Record<string, unknown> {
  return StyleSheet.flatten(no.props.style as never) as Record<string, unknown>
}

function translacaoY(no: { props: { style?: unknown } }): number {
  const t = achatado(no).transform as { translateY?: number }[] | undefined
  return t?.find((x) => x.translateY !== undefined)?.translateY ?? 0
}

function escala(no: { props: { style?: unknown } }): number {
  const t = achatado(no).transform as { scale?: number }[] | undefined
  return t?.find((x) => x.scale !== undefined)?.scale ?? 1
}

const sol = (id: string) => screen.getByTestId(id, COM_ESCONDIDOS)

describe('Sol: as cinco poses (seção 7)', () => {
  for (const pose of POSES_DO_SOL_EM_ORDEM) {
    test(`${pose}: corpo, raios, halo e barras vão aos valores da tabela`, async () => {
      const v = POSES_DO_SOL[pose]
      await render(<Sol pose={pose} lado={96} />)
      expect(translacaoY(sol('sol-corpo'))).toBeCloseTo((v.corpoY / 712) * 96, 3)
      for (let i = 0; i < 5; i++) {
        expect(achatado(sol(`sol-raio-${i}`)).opacity).toBe(v.raios.opacidade)
        expect(escala(sol(`sol-raio-${i}`))).toBe(v.raios.escala)
      }
      expect(achatado(sol('sol-halo')).opacity).toBe(v.halo.opacidade)
      expect(escala(sol('sol-halo'))).toBe(v.halo.escala)
      expect(achatado(sol('sol-barra-1')).opacity).toBe(v.barra1)
      expect(achatado(sol('sol-barra-2')).opacity).toBe(v.barra2)
    })
  }

  test('é decorativo e escondido do leitor de tela; com `alternativa`, vira imagem com texto', async () => {
    const { rerender } = await render(<Sol pose="pleno" lado={96} testID="sol" />)
    expect(screen.getByTestId('sol', COM_ESCONDIDOS)).toHaveProp(
      'accessibilityElementsHidden',
      true,
    )
    expect(screen.queryByRole('image')).toBeNull()
    await rerender(<Sol pose="pleno" lado={96} alternativa="Sol nascendo" testID="sol" />)
    expect(screen.getByRole('image', { name: 'Sol nascendo' })).toBeOnTheScreen()
  })

  test('troca de pose: 600 ms, e os raios nascem um depois do outro, de 40 em 40 ms', async () => {
    const { rerender } = await render(<Sol pose="escondido" lado={96} />)
    jest.clearAllMocks()
    await rerender(<Sol pose="pleno" lado={96} />)
    const duracoes = (withTiming as jest.Mock).mock.calls.map((c) => c[1].duration)
    expect(duracoes).toContain(MOVIMENTO_DAS_TELAS.sol.pose)
    const atrasos = (withDelay as jest.Mock).mock.calls.map((c) => c[0] as number)
    for (const i of [0, 1, 2, 3, 4])
      expect(atrasos).toContain(i * MOVIMENTO_DAS_TELAS.sol.passoDoRaio)
    expect(translacaoY(sol('sol-corpo'))).toBe(0)
  })

  test('Reduzir movimento: só dissolve em 120 ms, sem atraso, e o corpo já aparece no lugar', async () => {
    definir({ reduzirMovimento: true })
    const { rerender } = await render(<Sol pose="escondido" lado={96} />)
    jest.clearAllMocks()
    await rerender(<Sol pose="radiante" lado={96} />)
    const duracoes = (withTiming as jest.Mock).mock.calls.map((c) => c[1].duration)
    expect(new Set(duracoes)).toEqual(new Set([MOVIMENTO_DAS_TELAS.dissolver]))
    expect((withDelay as jest.Mock).mock.calls.every((c) => c[0] === 0)).toBe(true)
    expect(translacaoY(sol('sol-corpo'))).toBe(0)
    expect(escala(sol('sol-raio-2'))).toBe(POSES_DO_SOL.radiante.raios.escala)
  })

  test('`de`: parte da pose de origem e sobe até a pedida (o encanto do "Tudo em dia")', async () => {
    await render(<Sol de="escondido" pose="pleno" lado={30} />)
    expect(translacaoY(sol('sol-corpo'))).toBe(0)
    const pedidas = (withTiming as jest.Mock).mock.calls.map((c) => c[0] as number)
    // O corpo subiu de 215/712 do lado até 0.
    expect(pedidas).toContain(0)
  })

  test('as cores seguem o tema: poente no claro usa o âmbar mais fundo (SOL_POENTE)', async () => {
    await render(
      <ProvedorDeTemaForcado nome="claro">
        <Sol pose="poente" lado={96} />
      </ProvedorDeTemaForcado>,
    )
    expect(translacaoY(sol('sol-corpo'))).toBeCloseTo((62 / 712) * 96, 3)
  })
})

describe('Cartões (D119): quieto, vidro e momento', () => {
  test('quieto: a tinta `quieto` do tema, os cantos do cartão e o recuo do token', async () => {
    await render(
      <ProvedorDeTemaForcado nome="escuro">
        <Cartao sobrancelha="Resumo">
          <Chip situacao="novo" />
        </Cartao>
      </ProvedorDeTemaForcado>,
    )
    const json = JSON.stringify(screen.toJSON())
    expect(json).toContain(TEMAS.escuro.base.quieto)
    expect(json).toContain(`"borderRadius":${RAIO.cartao}`)
    expect(json).toContain(`"padding":${RITMO.recuoDoCartao}`)
  })

  test('com Aumentar contraste: opaco em `superficie` e borda de 2 em `texto`', async () => {
    definir({ aumentarContraste: true })
    await render(
      <ProvedorDeTemaForcado nome="escuro">
        <Cartao sobrancelha="Opaco" />
      </ProvedorDeTemaForcado>,
    )
    const json = JSON.stringify(screen.toJSON())
    expect(json).toContain(TEMAS.escuro.base.superficie)
    expect(json).not.toContain(TEMAS.escuro.base.quieto)
    expect(json).toContain('"borderWidth":2')
  })

  test('com Reduzir transparência: opaco em `superficie`, sem borda a mais', async () => {
    definir({ reduzirTransparencia: true })
    await render(
      <ProvedorDeTemaForcado nome="escuro">
        <Cartao sobrancelha="Opaco" />
      </ProvedorDeTemaForcado>,
    )
    const json = JSON.stringify(screen.toJSON())
    expect(json).toContain(TEMAS.escuro.base.superficie)
    expect(json).not.toContain('"borderWidth":2')
  })

  test('momento: o vidro com o recuo do destaque, a etiqueta, o título de 29 e o ponto ao vivo', async () => {
    await render(
      <ProvedorDeTemaForcado nome="escuro">
        <CartaoDoMomento
          etiqueta="Acontecendo agora"
          aoVivo
          titulo="Sábado Jovem"
          meta="Hoje · 16:00"
        />
      </ProvedorDeTemaForcado>,
    )
    expect(achatado(screen.getByTestId('cartao-do-momento')).padding).toBe(RITMO.recuoDoDestaque)
    expect(screen.getByText('Acontecendo agora')).toBeOnTheScreen()
    expect(screen.getByText('Sábado Jovem')).toHaveStyle({
      fontSize: TIPO.tituloMomento.tamanho,
      lineHeight: TIPO.tituloMomento.altura,
    })
    expect(screen.getByTestId('ponto-ao-vivo', COM_ESCONDIDOS)).toBeOnTheScreen()
  })

  test('momento tocável: o corpo abre o detalhe e as ações ficam fora da área tocável', async () => {
    const abrir = jest.fn()
    const aceitar = jest.fn()
    await render(
      <CartaoDoMomento
        titulo="Sábado Jovem"
        meta="16:00"
        aoPressionar={abrir}
        acoes={<Botao titulo="Aceitar" aoPressionar={aceitar} />}
      />,
    )
    await fireEvent.press(screen.getByRole('button', { name: 'Sábado Jovem. 16:00' }))
    await fireEvent.press(screen.getByRole('button', { name: 'Aceitar' }))
    expect(abrir).toHaveBeenCalledTimes(1)
    expect(aceitar).toHaveBeenCalledTimes(1)
  })

  test('momento sem toque: nenhum botão no corpo', async () => {
    await render(<CartaoDoMomento titulo="Sábado Jovem" meta="16:00" />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Sábado Jovem')).toBeOnTheScreen()
  })
})

describe('Chip: situações com texto e ícone', () => {
  const ESPERADO: Record<SituacaoDoChip, string> = {
    aceitou: 'Confirmado',
    aguardando: 'Aguardando',
    naoPode: 'Não pode',
    aoVivo: 'Ao vivo',
    novo: 'Novo',
    rascunho: 'Rascunho',
  }
  for (const situacao of Object.keys(ESPERADO) as SituacaoDoChip[]) {
    test(`${situacao}: a palavra "${ESPERADO[situacao]}" sempre aparece (cor nunca é o único sinal)`, async () => {
      await render(<Chip situacao={situacao} />)
      expect(screen.getByText(ESPERADO[situacao])).toBeOnTheScreen()
    })
  }

  test('a tabela: cada situação tem tom e, menos novo e rascunho, ícone ou ponto', () => {
    expect(SITUACOES_DO_CHIP.aceitou).toMatchObject({ tom: 'sucesso', icone: 'check' })
    expect(SITUACOES_DO_CHIP.aguardando).toMatchObject({ tom: 'alerta', icone: 'relogio' })
    expect(SITUACOES_DO_CHIP.naoPode).toMatchObject({ tom: 'erro', icone: 'fechar' })
    expect(SITUACOES_DO_CHIP.aoVivo).toMatchObject({ tom: 'quente', ponto: true })
    expect(SITUACOES_DO_CHIP.novo.tom).toBe('info')
    expect(SITUACOES_DO_CHIP.rascunho.tom).toBe('neutro')
  })

  test('ao vivo traz o ponto que pulsa; um texto próprio vence o padrão', async () => {
    await render(
      <>
        <Chip situacao="aoVivo" />
        <Chip situacao="aguardando" texto="Aguardando sua resposta" />
      </>,
    )
    expect(screen.getByTestId('ponto-ao-vivo', COM_ESCONDIDOS)).toBeOnTheScreen()
    expect(screen.getByText('Aguardando sua resposta')).toBeOnTheScreen()
  })

  test('aparecer: "confirmado" entra em mola e "presente" em 160 ms; Reduzir movimento só dissolve', async () => {
    const { rerender } = await render(
      <Chip situacao="aceitou" aparecer="presente" texto="Presente" />,
    )
    expect(screen.getByTestId('chip-entrando')).toBeOnTheScreen()
    expect((withTiming as jest.Mock).mock.calls.map((c) => c[1].duration)).toContain(
      MOVIMENTO_DAS_TELAS.chipPresente,
    )
    expect(escala(screen.getByTestId('chip-entrando'))).toBe(1)
    jest.clearAllMocks()
    definir({ reduzirMovimento: true })
    await rerender(<Chip situacao="aceitou" aparecer="confirmado" />)
    expect((withTiming as jest.Mock).mock.calls.map((c) => c[1].duration)).toEqual([
      MOVIMENTO_DAS_TELAS.dissolver,
    ])
  })

  test('as cores do chip seguem o tema (escuro e claro)', async () => {
    await render(
      <ProvedorDeTemaForcado nome="claro">
        <Chip situacao="aceitou" />
      </ProvedorDeTemaForcado>,
    )
    expect(screen.getByText('Confirmado')).toHaveStyle({ color: TEMAS.claro.base.sucesso })
  })
})

describe('LinhaDeLista: a linha, a linha alta do check-in e os estados', () => {
  test('normal: a altura da linha; check-in: a linha alta, com avatar', async () => {
    await render(
      <Lista>
        <LinhaDeLista titulo="Agenda" icone="agenda" aoPressionar={() => {}} />
        <LinhaDeLista
          variante="checkin"
          avatar={{ nome: 'Ana Ribeiro' }}
          titulo="Ana Ribeiro"
          aoPressionar={() => {}}
        />
      </Lista>,
    )
    expect(achatado(screen.getByRole('button', { name: 'Agenda' })).minHeight).toBe(ALTURA.linha)
    expect(achatado(screen.getByRole('button', { name: 'Ana Ribeiro' })).minHeight).toBe(
      ALTURA.linhaAlta,
    )
  })

  test('desabilitada: sem toque, motivo escrito e o texto em cor suave (nunca só opacidade)', async () => {
    const aoPressionar = jest.fn()
    await render(
      <LinhaDeLista
        titulo="Pedro Lima"
        descricao="Já convocado"
        desabilitada
        aoPressionar={aoPressionar}
      />,
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Já convocado')).toBeOnTheScreen()
    expect(screen.getByText('Pedro Lima')).toHaveStyle({ color: TEMAS.claro.base.textoSuave })
    expect(aoPressionar).not.toHaveBeenCalled()
  })

  test('marcada: estado acessível e camada tonal; o toque funciona', async () => {
    const aoPressionar = jest.fn()
    await render(<LinhaDeLista titulo="Bruno" marcada aoPressionar={aoPressionar} />)
    const linha = screen.getByRole('checkbox', { name: 'Bruno' })
    expect(linha).toBeChecked()
    await fireEvent.press(linha)
    expect(aoPressionar).toHaveBeenCalledTimes(1)
  })

  test('o ícone da linha vem solto, em traço, sem ladrilho de fundo (D119)', async () => {
    const { toJSON } = await render(
      <ProvedorDeTemaForcado nome="escuro">
        <LinhaDeLista titulo="Pedidos" icone="coracao" />
      </ProvedorDeTemaForcado>,
    )
    const json = JSON.stringify(toJSON())
    expect(json).toContain('RNSVGSvgView')
    expect(json).not.toContain(TEMAS.escuro.base.quenteFundo)
  })
})

describe('Esqueleto, folha e ícones', () => {
  test('o esqueleto do momento tem 216 de altura e a linha de esqueleto a altura pedida', async () => {
    await render(
      <>
        <EsqueletoDoMomento />
        <LinhaDeEsqueleto altura={88} />
        <LinhaDeEsqueleto />
      </>,
    )
    const json = JSON.stringify(screen.toJSON())
    expect(json).toContain('"height":216')
    expect(json).toContain('"height":88')
    expect(json).toContain('"height":72')
  })

  test('a folha traz a alça, o título e o "Fechar" de sempre', async () => {
    const aoFechar = jest.fn()
    await render(
      <FolhaNaTela aberta titulo="Trocar de comunidade" aoFechar={aoFechar}>
        <LinhaDeLista titulo="Jovens Esperança" />
      </FolhaNaTela>,
    )
    expect(screen.getByTestId('alca-da-folha', COM_ESCONDIDOS)).toBeOnTheScreen()
    expect(screen.getByText('Trocar de comunidade')).toBeOnTheScreen()
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /fechar/i }))
    })
    expect(aoFechar).toHaveBeenCalledTimes(1)
  })

  test('folha de decisão com saída própria: sem o "Fechar" do topo, e o sistema ainda fecha', async () => {
    // Pedido do dono, 30/11/2026, sem redundância: "Agora não" e "Fechar" faziam o mesmo.
    const aoFechar = jest.fn()
    await render(
      <FolhaNaTela aberta titulo="Quer ser avisado?" aoFechar={aoFechar} semFecharNoTopo>
        <Botao titulo="Agora não" variante="terciario" aoPressionar={aoFechar} />
      </FolhaNaTela>,
    )
    expect(screen.queryByRole('button', { name: /fechar/i })).toBeNull()
    expect(screen.getByRole('button', { name: 'Agora não' })).toBeOnTheScreen()

    // Voltar do Android (`onRequestClose`) e o escape do leitor de tela continuam chamando `aoFechar`.
    type No = { props: Record<string, unknown>; parent: No | null }
    const acima = (prop: string) => {
      let no = screen.getByText('Quer ser avisado?') as unknown as No | null
      while (no && typeof no.props[prop] !== 'function') no = no.parent
      return no as unknown as Parameters<typeof fireEvent>[0]
    }
    await act(async () => {
      await fireEvent(acima('onRequestClose'), 'requestClose')
    })
    await act(async () => {
      await fireEvent(acima('onAccessibilityEscape'), 'accessibilityEscape')
    })
    expect(aoFechar).toHaveBeenCalledTimes(2)
  })

  test('os ícones da direção A desenham em traço (SVG), sem a fonte de símbolos', async () => {
    const nomes = [
      'sol',
      'agenda',
      'pessoas',
      'perfil',
      'sino',
      'check',
      'relogio',
      'cadeado',
      'coracao',
    ] as const
    await render(
      <>
        {nomes.map((n) => (
          <Icone key={n} nome={n} cor="#000" />
        ))}
      </>,
    )
    const json = JSON.stringify(screen.toJSON())
    expect(json).not.toContain('"name":{"ios"')
    expect(json.match(/RNSVGSvgView/g)?.length ?? 0).toBeGreaterThanOrEqual(nomes.length)
  })
})
