/**
 * Idiomas do app (F25, D102): português do Brasil, inglês e espanhol. A escolha é de cada pessoa
 * (`uj.contas.idioma`, migração 0043); nula quer dizer "seguir o celular". O app e a API usam esta
 * lista, e o banco confere a mesma com um `check`.
 */
export const IDIOMAS = ['pt-BR', 'en', 'es'] as const

export type Idioma = (typeof IDIOMAS)[number]

/** O idioma de sempre: o dos textos do código e a chave dos catálogos. */
export const IDIOMA_PADRAO: Idioma = 'pt-BR'

/** O nome de cada idioma escrito nele mesmo: quem não lê o idioma atual ainda acha o seu. */
export const NOME_DO_IDIOMA: Readonly<Record<Idioma, string>> = {
  'pt-BR': 'Português',
  en: 'English',
  es: 'Español',
}

export function ehIdioma(valor: unknown): valor is Idioma {
  return typeof valor === 'string' && (IDIOMAS as readonly string[]).includes(valor)
}

/**
 * O idioma do app para uma etiqueta BCP 47 (`es-AR`, `en`, `pt-PT`): espanhol para qualquer
 * `es-*`, inglês para qualquer `en-*`, português para `pt-*`. `null` para os demais.
 */
function idiomaConhecido(etiqueta: string): Idioma | null {
  const lingua = etiqueta.trim().toLowerCase().split(/[-_]/)[0]
  if (lingua === 'es') return 'es'
  if (lingua === 'en') return 'en'
  if (lingua === 'pt') return 'pt-BR'
  return null
}

/**
 * O idioma do app para as preferências do aparelho, em ordem: o primeiro da lista que o app
 * conhece vence (francês e inglês, nessa ordem, dá inglês); nenhum conhecido, português.
 */
export function idiomaDasPreferencias(etiquetas: readonly (string | null | undefined)[]): Idioma {
  for (const etiqueta of etiquetas) {
    const idioma = etiqueta ? idiomaConhecido(etiqueta) : null
    if (idioma) return idioma
  }
  return IDIOMA_PADRAO
}

/**
 * O idioma pedido num cabeçalho `Accept-Language` (`en-US,en;q=0.9,pt;q=0.8`), pela ordem do
 * peso `q`. Para quando a API passar a responder no idioma de quem pede.
 */
export function idiomaDoAcceptLanguage(cabecalho: string | null | undefined): Idioma {
  if (!cabecalho) return IDIOMA_PADRAO
  const pedidos = cabecalho
    .split(',')
    .map((parte, ordem) => {
      const [etiqueta = '', ...parametros] = parte.trim().split(';')
      const q = parametros
        .map((p) => /^\s*q=([0-9.]+)\s*$/.exec(p)?.[1])
        .find((v) => v !== undefined)
      const peso = q === undefined ? 1 : Number(q)
      return { etiqueta, peso: Number.isFinite(peso) ? peso : 0, ordem }
    })
    .filter((p) => p.etiqueta && p.etiqueta !== '*' && p.peso > 0)
    .sort((a, b) => b.peso - a.peso || a.ordem - b.ordem)
  return idiomaDasPreferencias(pedidos.map((p) => p.etiqueta))
}
