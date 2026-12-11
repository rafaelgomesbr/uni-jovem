/**
 * As respostas dos convocados, em contas puras (D69): "9 de 11 responderam" e "Faltam: Bruno e
 * Camila". Quem tem duas partes conta uma vez só; quem aceitou ou recusou já respondeu.
 */
import type { Idioma } from '@uj/dominio'

import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { traduzirPara, type Traduzir } from '@/i18n/traduzir'
import type { Atribuicao } from '@/servicos/contratoDosEventos'

export function contarRespostas(
  atribuicoes: readonly Pick<Atribuicao, 'vinculoId' | 'estado' | 'nome'>[],
) {
  const convocados = new Set(atribuicoes.map((a) => a.vinculoId))
  const pendentes = new Map<string, string>()
  const aceitaram = new Set(
    atribuicoes.filter((a) => a.estado === 'confirmada').map((a) => a.vinculoId),
  )
  for (const a of atribuicoes) if (a.estado === 'pendente') pendentes.set(a.vinculoId, a.nome)
  return {
    convocados: convocados.size,
    /** Quem aceitou e não tem outra parte esperando resposta: "8 de 9 confirmaram". */
    confirmados: [...aceitaram].filter((v) => !pendentes.has(v)).length,
    pendentes: pendentes.size,
    responderam: convocados.size - pendentes.size,
    nomesPendentes: [...pendentes.values()],
  }
}

/** "Bruno", "Bruno e Camila" e "Bruno, Camila e Davi". */
export function juntarNomes(nomes: readonly string[], idioma: Idioma = idiomaAtivo()): string {
  if (nomes.length <= 1) return nomes.join('')
  return traduzirPara(idioma, '{{a}} e {{b}}', {
    a: nomes.slice(0, -1).join(', '),
    b: nomes.at(-1)!,
  })
}

/**
 * O botão depois do toque em "Lembrar": "Lembrando Davi" enquanto dá para desfazer e "Davi foi
 * lembrado" quando saiu. Com mais de uma pessoa (`nome` nulo), a frase não lista ninguém.
 */
export function textoDoLembrete(nome: string | null, saiu: boolean, t: Traduzir): string {
  if (nome)
    return saiu ? t('Lembrete enviado a {{nome}}', { nome }) : t('Lembrando {{nome}}', { nome })
  return saiu ? t('Lembrete enviado') : t('Lembrando quem falta')
}
