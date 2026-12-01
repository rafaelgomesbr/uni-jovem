/**
 * O idioma em uso, para o código fora de componente (cliente da API, erros, avisos do sistema).
 * Quem decide é o `ProvedorDeIdioma`; aqui só fica a cópia. Na tela, use `useIdioma()`: o `t` e o
 * `idioma` de lá fazem a tela redesenhar quando a pessoa troca o idioma.
 */
import { IDIOMA_PADRAO, type Idioma } from '@uj/dominio'

import { traduzirPara, type OpcoesDoTexto } from './traduzir'

let atual: Idioma = IDIOMA_PADRAO

export function idiomaAtivo(): Idioma {
  return atual
}

/** Só o `ProvedorDeIdioma` chama (e os testes que precisam de outro idioma fora da tela). */
export function definirIdiomaAtivo(idioma: Idioma): void {
  atual = idioma
}

/**
 * `t` fora de componente: traduz no idioma desta hora. Num componente, prefira o `t` de
 * `useIdioma()` (com este, a tela não redesenha quando o idioma muda).
 */
export function traduzirAgora(chave: string, opcoes?: OpcoesDoTexto): string {
  return traduzirPara(atual, chave, opcoes)
}
