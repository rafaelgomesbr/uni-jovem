import type { Idioma } from '@uj/dominio'

import { paraTraduzir, type Traduzir } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import type { PedidoDeOracao } from '@/servicos/contratoDosModulos'
import { primeiroNome } from '@/utilidades/formatos'

/**
 * As palavras do mural de oração, por tipo (D121). Frase inteira em cada caso, nunca pedaço
 * colado: "Estou orando pelo agradecimento" não existe em português, e a tradução agradece.
 */

/** Nome genérico de quem publicou sem o nome (D55). */
export const ANONIMO = paraTraduzir('Anônimo')

/** Marca, só para quem escreveu, de que a publicação saiu sem o nome dela. */
export const MARCA_DO_ANONIMO = paraTraduzir('Você publicou como anônimo')

export function ehAgradecimento(p: Pick<PedidoDeOracao, 'tipo'>): boolean {
  return p.tipo === 'agradecimento'
}

/**
 * As frases faladas sobre a publicação: o botão de acompanhar, o "Mais ações", o "Ler tudo" e o
 * que a denúncia analisa. O nome vai em minúsculas, como no rótulo de sempre.
 */
export function falaDoPedido(p: PedidoDeOracao, t: Traduzir) {
  const nome = (p.autorNome ?? t('uma pessoa')).toLocaleLowerCase('pt-BR')
  if (ehAgradecimento(p)) {
    if (p.minha) {
      return {
        orando: t('Agradecer junto no seu agradecimento'),
        maisAcoes: t('Mais ações do seu agradecimento'),
        lerTudo: t('Ler tudo: seu agradecimento'),
        denuncia: t('o seu agradecimento'),
      }
    }
    if (p.anonimo) {
      return {
        orando: t('Agradecer junto no agradecimento anônimo'),
        maisAcoes: t('Mais ações do agradecimento anônimo'),
        lerTudo: t('Ler tudo: agradecimento anônimo'),
        denuncia: t('o agradecimento anônimo'),
      }
    }
    return {
      orando: t('Agradecer junto no agradecimento de {{nome}}', { nome }),
      maisAcoes: t('Mais ações do agradecimento de {{nome}}', { nome }),
      lerTudo: t('Ler tudo: agradecimento de {{nome}}', { nome }),
      denuncia: t('o agradecimento de {{nome}}', { nome }),
    }
  }
  if (p.minha) {
    return {
      orando: t('Estou orando pelo seu pedido'),
      maisAcoes: t('Mais ações do seu pedido'),
      lerTudo: t('Ler tudo: seu pedido'),
      denuncia: t('o seu pedido'),
    }
  }
  if (p.anonimo) {
    return {
      orando: t('Estou orando pelo pedido anônimo'),
      maisAcoes: t('Mais ações do pedido anônimo'),
      lerTudo: t('Ler tudo: pedido anônimo'),
      denuncia: t('o pedido anônimo'),
    }
  }
  return {
    orando: t('Estou orando pelo pedido de {{nome}}', { nome }),
    maisAcoes: t('Mais ações do pedido de {{nome}}', { nome }),
    lerTudo: t('Ler tudo: pedido de {{nome}}', { nome }),
    denuncia: t('o pedido de {{nome}}', { nome }),
  }
}

/** Quem assina, ao lado do avatar: "Você", "Anônimo" ou "Thiago". */
export function quemAssina(p: PedidoDeOracao, t: Traduzir): string {
  if (p.minha) return t('Você')
  if (p.anonimo) return t(ANONIMO)
  return primeiroNome(p.autorNome) || t('Uma pessoa')
}

/** O botão de acompanhar, antes e depois do toque. */
export function textoDeAcompanhar(p: PedidoDeOracao, t: Traduzir): string {
  if (ehAgradecimento(p)) return p.orando.euEstouOrando ? t('Agradecendo') : t('Agradeço junto')
  return p.orando.euEstouOrando ? t('Orando') : t('Estou orando')
}

/** "5 pessoas orando", "Você e mais 2 orando", "Ninguém orando ainda" (e o par do agradecimento). */
export function quantosOrando(p: PedidoDeOracao, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  const { total, euEstouOrando } = p.orando
  if (ehAgradecimento(p)) {
    if (total === 0) return t('Ninguém agradeceu junto ainda')
    if (euEstouOrando && total === 1) return t('Você está agradecendo junto')
    if (euEstouOrando) return t('Você e mais {{n}} agradecendo', { n: total - 1 })
    return t('{{n}} agradecendo', { n: total })
  }
  if (total === 0) return t('Ninguém orando ainda')
  if (euEstouOrando && total === 1) return t('Você está orando')
  if (euEstouOrando) return t('Você e mais {{n}} orando', { n: total - 1 })
  return t('{{n}} orando', { n: total })
}
