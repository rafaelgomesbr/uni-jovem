/**
 * O nome da função de uma convocação no idioma do app (D102), para a Agenda, o Início e as etapas
 * (o mesmo tratamento de Quem vai e Convocar). Sem tela, para testar sem renderizar.
 */
import { funcaoExataDaBanda, type Idioma } from '@uj/dominio'

import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { paraTraduzir, traduzirPara } from '@/i18n/traduzir'

/** As duas funções padrão do encontro inteiro, gravadas em minúsculas pela API. */
const FUNCOES_DO_ENCONTRO: Readonly<Record<string, string>> = {
  responsável: paraTraduzir('Responsável'),
  integrante: paraTraduzir('Integrante'),
}

/**
 * "violão" vira "Acoustic guitar" em inglês e "Guitarra acústica" em espanhol. Só se traduzem as
 * funções padrão da banda (`FUNCOES_DA_BANDA`, a palavra inteira) e as duas do encontro; a função
 * escrita à mão ("Recepção", "Violão de 12 cordas") é nome dado pela comunidade e fica
 * como foi escrita. Em português nada muda: a pessoa lê o que o líder escreveu. Quem mostra
 * decide a inicial (a tradução já vem com maiúscula).
 */
export function funcaoNoIdioma(funcao: string, idioma: Idioma = idiomaAtivo()): string {
  if (idioma === 'pt-BR') return funcao
  const limpa = funcao.trim()
  const padrao = funcaoExataDaBanda(limpa) ?? FUNCOES_DO_ENCONTRO[limpa.toLocaleLowerCase('pt-BR')]
  return padrao ? traduzirPara(idioma, padrao) : funcao
}
