/**
 * Idiomas do app (D102). Guia para quem traduz uma tela: `docs/i18n.md`.
 */
export { CHAVE_DO_IDIOMA, ProvedorDeIdioma, useIdioma } from './ProvedorDeIdioma'
export type { EscolhaDeIdioma, ValorDoIdioma } from './ProvedorDeIdioma'
export { definirIdiomaAtivo, idiomaAtivo, traduzirAgora } from './idiomaAtivo'
export { formatarNumero, localDoIntl } from './formatos'
export { paraTraduzir, tradutorPara, traduzirPara } from './traduzir'
export type { OpcoesDoTexto, Traduzir } from './traduzir'
