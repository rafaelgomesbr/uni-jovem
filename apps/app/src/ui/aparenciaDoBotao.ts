import { comOpacidade } from './cor'
import type { Tema } from './tema'

/**
 * Hierarquia (D64, D119): `primario` (coral cheio, no máximo um visível por tela), `secundario`
 * (véu claro, sem borda), `feito` (verde com o check: a ação acabou de dar certo), `terciario` (só
 * texto), `destrutivo` (fundo rosado) e `destrutivoCheio` (a confirmação final).
 */
export type VarianteDoBotao =
  'primario' | 'secundario' | 'feito' | 'terciario' | 'destrutivo' | 'destrutivoCheio'

export interface AparenciaDoBotao {
  fundo: string
  /** Degradê por cima do `fundo`, de cima para baixo (primário). */
  degrade: readonly [string, string] | null
  /** Cor da camada de "pressionado": uma `View` que só muda de opacidade (`''` sem camada). */
  camadaDeToque: string
  /** Cor da camada com o ponteiro em cima (web); `''` sem camada. */
  camadaDeHover: string
  texto: string
  /** Contorno: só com "Aumentar contraste" e no botão alternável marcado. */
  borda: string | null
  /** Espessura da borda (2 com "Aumentar contraste"). */
  larguraDaBorda: number
}

/** Preferências de acessibilidade que mudam o desenho do botão. */
export interface PreferenciasDoBotao {
  aumentarContraste?: boolean
  reduzirTransparencia?: boolean
}

type TemaDoBotao = Pick<Tema, 'cores' | 'escuro'>

type BaseDaAparencia = Omit<AparenciaDoBotao, 'larguraDaBorda' | 'degrade'> &
  Partial<Pick<AparenciaDoBotao, 'degrade'>>

/**
 * Cores de cada variante em cada estado. Só o primário tem degradê e um fio de luz em cima (D119).
 * Sem `opacity`: tudo é cor. Desabilitado não vira cinza: o primário continua coral apagado, para ainda
 * ler como "a ação principal, ainda não".
 */
export function aparenciaDoBotao(
  variante: VarianteDoBotao,
  inativo: boolean,
  { cores, escuro }: TemaDoBotao,
  marcado = false,
  { aumentarContraste = false, reduzirTransparencia = false }: PreferenciasDoBotao = {},
): AparenciaDoBotao {
  const comContorno = (a: BaseDaAparencia): AparenciaDoBotao =>
    // Aumentar contraste: borda de 2 na cor do texto nos que têm fundo.
    aumentarContraste && variante !== 'terciario'
      ? { ...a, degrade: null, borda: cores.texto, larguraDaBorda: 2 }
      : { degrade: null, ...a, larguraDaBorda: a.borda ? 1 : 0 }
  const semCamadas = { camadaDeToque: '', camadaDeHover: '' }

  if (inativo) {
    switch (variante) {
      case 'primario':
        return comContorno({
          fundo: cores.quenteFundo,
          ...semCamadas,
          texto: comOpacidade(cores.destaque, 0.7),
          borda: null,
        })
      case 'destrutivoCheio':
        return comContorno({
          fundo: cores.erroFundo,
          ...semCamadas,
          texto: comOpacidade(cores.erro, 0.7),
          borda: null,
        })
      case 'terciario':
        return comContorno({
          fundo: 'transparent',
          ...semCamadas,
          texto: comOpacidade(cores.destaque, 0.5),
          borda: null,
        })
      // `feito` é o próprio aviso de que acabou: continua verde, sem toque.
      case 'feito':
        break
      case 'secundario':
      case 'destrutivo':
        return comContorno({
          fundo: reduzirTransparencia ? cores.botaoTonalOpaco : cores.tonal,
          ...semCamadas,
          texto: comOpacidade(cores.textoSuave, 0.7),
          borda: null,
        })
    }
  }

  switch (variante) {
    case 'primario':
      return comContorno({
        fundo: cores.primaria,
        degrade: [cores.primariaTopo, cores.primariaBase],
        camadaDeToque: cores.primariaPressionada,
        camadaDeHover: escuro ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)',
        texto: cores.sobrePrimaria,
        borda: null,
      })
    case 'feito':
      return comContorno({
        fundo: cores.sucessoFundo,
        camadaDeToque: cores.sucessoFundo,
        camadaDeHover: comOpacidade(cores.sucessoFundo, 0.5),
        texto: cores.sucesso,
        borda: null,
      })
    case 'secundario':
      // Alternável marcado ("Orando"): o mesmo verde do que deu certo (o check vem do ícone).
      if (marcado)
        return aparenciaDoBotao('feito', false, { cores, escuro }, false, { aumentarContraste })
      return comContorno({
        fundo: reduzirTransparencia ? cores.botaoTonalOpaco : cores.botaoTonal,
        camadaDeToque: cores.botaoTonalPressionado,
        camadaDeHover: cores.botaoTonalPressionado,
        texto: cores.texto,
        borda: null,
      })
    case 'terciario':
      return comContorno({
        fundo: 'transparent',
        camadaDeToque: cores.quenteFundo,
        camadaDeHover: comOpacidade(cores.quenteFundo, 0.5),
        texto: cores.destaque,
        borda: null,
      })
    case 'destrutivo':
      return comContorno({
        fundo: cores.erroFundo,
        // Escurece de leve em vez de clarear: o texto `erro` só ganha contraste.
        camadaDeToque: escuro ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.05)',
        camadaDeHover: escuro ? 'rgba(0,0,0,0.06)' : 'rgba(0,0,0,0.03)',
        texto: cores.erro,
        borda: null,
      })
    case 'destrutivoCheio':
      return comContorno({
        fundo: cores.erroCheio,
        camadaDeToque: 'rgba(0,0,0,0.08)',
        camadaDeHover: 'rgba(0,0,0,0.04)',
        texto: cores.sobreErro,
        borda: null,
      })
  }
}
