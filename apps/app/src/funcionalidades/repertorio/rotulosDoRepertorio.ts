import {
  formatarDuracaoDaMusica,
  metadadosDaCifra,
  tipoDoLinkDeMusica,
  type LinkDaMusica,
} from '@uj/dominio'

import { traduzirAgora, type Traduzir } from '@/i18n'
import type { ItemDoRepertorio } from '@/servicos/contratoDoRepertorio'

interface DadosDaMusica {
  tomDoDia: string | null
  tomOriginal: string | null
  andamentoBpm: number | null
  duracaoSeg: number | null
  artista?: string | null
  /** Cifra inteira (Meu repertório): sem ela não há como saber do capotraste que a cifra declara. */
  cifra?: string | null
  /** Só a informação de que há cifra (lista do repertório, que não traz o texto). */
  temCifra?: boolean
  /** PDF anexado (D76): com PDF a música não está "sem cifra", e a linha diz "PDF" em texto. */
  temPdf?: boolean
  /** Links do Drive e do YouTube (D80): a linha diz "Links: YouTube" em texto, sem abrir nada. */
  links?: readonly LinkDaMusica[] | null
}

/** "Links: YouTube e Drive", no idioma (os nomes dos sites não se traduzem). */
function textoDosLinks(links: readonly LinkDaMusica[] | null | undefined, t: Traduzir): string {
  const tipos = new Set((links ?? []).map((l) => tipoDoLinkDeMusica(l.url)))
  const youtube = tipos.has('youtube')
  const drive = tipos.has('drive')
  if (youtube && drive) return t('Links: YouTube e Drive')
  if (youtube) return t('Links: YouTube')
  if (drive) return t('Links: Drive')
  return ''
}

/**
 * "Tom A (original G) · Capotraste 2 · 72 bpm · 4:05": o que a linha de uma música do repertório
 * diz, sempre em texto. O capotraste só aparece quando a própria cifra o declara (`{capo: 2}`).
 * O `t` da tela vem no fim (sem ele, vale o idioma desta hora).
 */
export function descricaoDaMusica(
  d: DadosDaMusica,
  { artista = false } = {},
  t: Traduzir = traduzirAgora,
): string {
  const partes: string[] = []
  const tom = d.tomDoDia ?? d.tomOriginal
  if (!tom) {
    partes.push(t('Tom não informado'))
  } else if (d.tomDoDia && d.tomOriginal && d.tomDoDia !== d.tomOriginal) {
    partes.push(
      t('Tom {{tom}} (original {{original}})', { tom: d.tomDoDia, original: d.tomOriginal }),
    )
  } else {
    partes.push(t('Tom {{tom}}', { tom }))
  }
  const capo = d.cifra ? metadadosDaCifra(d.cifra).capotraste : null
  if (capo) partes.push(t('Capotraste {{casa}}', { casa: capo }))
  if (d.andamentoBpm) partes.push(t('{{bpm}} bpm', { bpm: d.andamentoBpm }))
  const duracao = formatarDuracaoDaMusica(d.duracaoSeg)
  if (duracao) partes.push(duracao)
  const semCifra = d.cifra !== undefined ? !(d.cifra && d.cifra.trim()) : d.temCifra === false
  if (d.temPdf) partes.push(semCifra ? t('PDF') : t('Cifra e PDF'))
  else if (semCifra) partes.push(t('Sem cifra'))
  const links = textoDosLinks(d.links, t)
  if (links) partes.push(links)
  if (artista && d.artista) partes.push(t('de {{artista}}', { artista: d.artista }))
  return partes.join(' · ')
}

/**
 * O que a linha de uma música do repertório do encontro diz, em texto: "Tom A (original G) · 72 bpm ·
 * 4:05 · de Novo Tom". O artista vem com "de", para não ler como "mudou de tom" (auditoria de UX, 44).
 */
export function descricaoDoItem(item: ItemDoRepertorio, t: Traduzir = traduzirAgora): string {
  return descricaoDaMusica(
    {
      tomDoDia: item.tomDoDia,
      tomOriginal: item.tomOriginal,
      andamentoBpm: item.andamentoBpm,
      duracaoSeg: item.duracaoSeg,
      artista: item.artista,
      temCifra: item.temCifra,
      temPdf: item.temPdf === true,
      ...(item.links ? { links: item.links } : {}),
    },
    { artista: true },
    t,
  )
}

/** "Sua parte: Violão" ou "Sua parte: Vocal e Violão" (sem repetir a mesma função). */
export function textoDaParte(funcoes: readonly string[], t: Traduzir = traduzirAgora): string {
  const unicas = [...new Set(funcoes.map((f) => f.trim()).filter(Boolean))]
  if (unicas.length === 0) return t('Sua parte no louvor')
  if (unicas.length === 1) return t('Sua parte: {{funcao}}', { funcao: unicas[0]! })
  return t('Sua parte: {{funcoes}} e {{ultima}}', {
    funcoes: unicas.slice(0, -1).join(', '),
    ultima: unicas[unicas.length - 1]!,
  })
}
