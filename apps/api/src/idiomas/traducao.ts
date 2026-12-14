import { ehIdioma, IDIOMA_PADRAO, idiomaDoAcceptLanguage, type Idioma } from '@uj/dominio'

/**
 * Textos que o servidor manda a pessoas (D102, F25-E02): push, e-mail e páginas públicas. As
 * mensagens de erro da API continuam em português (o app as traduz).
 *
 * Como no app, a chave é o próprio texto em português, com variáveis `{{nome}}`. Cada catálogo é
 * um objeto `en` e um `es` com as mesmas chaves: faltar uma tradução é erro de tipo, e o teste
 * `textos-do-servidor` confere as variáveis e o travessão.
 */

/** A etiqueta do `Intl` de cada idioma. Inglês na ordem dia, mês e ano, como no app. */
export const LOCAL_DO_INTL: Readonly<Record<Idioma, string>> = {
  'pt-BR': 'pt-BR',
  en: 'en-GB',
  es: 'es',
}

/** O idioma do navegador ou do app que fez o pedido (`Accept-Language`); sem ele, português. */
export function idiomaDoPedido(pedido: { headers: Record<string, unknown> }): Idioma {
  const cabecalho = pedido.headers['accept-language']
  return idiomaDoAcceptLanguage(typeof cabecalho === 'string' ? cabecalho : undefined)
}

/**
 * O idioma das páginas do site do produto (a página inicial e "Pedir acesso", D127): português,
 * a não ser que o endereço peça outro (`?idioma=en`). O produto é de igrejas do Brasil; seguir o
 * navegador abria em inglês para quem usa o computador em inglês. Convite, código e evento
 * continuam no idioma do navegador (D102), porque vão para cada pessoa.
 */
export function idiomaDoSite(pedido: { query?: unknown }): Idioma {
  const pedidoNaUrl = (pedido.query as Record<string, unknown> | undefined)?.['idioma']
  return ehIdioma(pedidoNaUrl) ? pedidoNaUrl : IDIOMA_PADRAO
}

/** `?idioma=en` para os links e o formulário do site; nada em português. */
export function sufixoDoIdioma(idioma: Idioma): string {
  return idioma === IDIOMA_PADRAO ? '' : `?idioma=${idioma}`
}

/**
 * O idioma de quem recebe: o escolhido na conta; sem escolha ("seguir o celular"), a reserva (o
 * idioma do pedido ou do aparelho); sem nenhum, português.
 */
export function idiomaDe(daConta: unknown, reserva?: Idioma | null): Idioma {
  if (ehIdioma(daConta)) return daConta
  return reserva ?? IDIOMA_PADRAO
}

export type Variaveis = Readonly<Record<string, string | number>>

/** Troca `{{nome}}` pelo valor. Variável sem valor fica como está (o teste pega). */
export function interpolar(texto: string, variaveis?: Variaveis): string {
  if (!variaveis) return texto
  return texto.replace(/\{\{(\w+)\}\}/g, (inteiro, nome: string) =>
    Object.hasOwn(variaveis, nome) ? String(variaveis[nome]) : inteiro,
  )
}

export interface Catalogos<K extends string> {
  en: Readonly<Record<K, string>>
  es: Readonly<Record<K, string>>
}

export type Tradutor<K extends string> = (idioma: Idioma, chave: K, variaveis?: Variaveis) => string

/** Todos os catálogos do servidor, para o teste conferir de uma vez. */
export const CATALOGOS_DO_SERVIDOR: Record<string, Catalogos<string>> = {}

export function criarTradutor<K extends string>(
  nome: string,
  catalogos: Catalogos<K>,
): Tradutor<K> {
  CATALOGOS_DO_SERVIDOR[nome] = catalogos
  return (idioma, chave, variaveis) =>
    interpolar(idioma === 'pt-BR' ? chave : (catalogos[idioma][chave] ?? chave), variaveis)
}
