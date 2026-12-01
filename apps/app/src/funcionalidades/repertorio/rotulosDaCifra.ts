import { nomeDoTom, semitonsEntre, simbolosDeAcidente, type CifraPronta } from '@uj/dominio'

import { paraTraduzir, traduzirAgora, type Traduzir } from '@/i18n'

/**
 * Os textos dos controles da cifra (D82). Ficam num arquivo só para o leitor e o Modo palco dizerem
 * exatamente as mesmas palavras, e para os testes conferirem sem desenhar a tela.
 *
 * Idioma (D102): as constantes são a chave em português (traduza onde mostra, com `t(ROTULO_...)`);
 * as funções recebem o `t` da tela no fim. Sem ele, valem no idioma desta hora (os testes, em
 * português, chamam sem o `t`).
 */

type TomDaCifra = Pick<CifraPronta, 'tomQueSoa' | 'tomEstimado'>
type FormasDaCifra = Pick<CifraPronta, 'tomQueSoa' | 'tomQueSeToca'>

export const ROTULO_DESCER_TOM = paraTraduzir('Descer tom')
export const ROTULO_SUBIR_TOM = paraTraduzir('Subir tom')
export const ROTULO_DESCER_CASA = paraTraduzir('Descer casa')
export const ROTULO_SUBIR_CASA = paraTraduzir('Subir casa')
export const ROTULO_LETRA_MENOR = paraTraduzir('Letra menor')
export const ROTULO_LETRA_MAIOR = paraTraduzir('Letra maior')
/** Cada toque anda meio tom: a frase evita que "subir tom" pareça um salto grande. */
export const FRASE_DO_PASSO_DO_TOM = paraTraduzir('Cada toque sobe ou desce meio tom.')

/** O tom que soa, como a pessoa lê: "Tom A♭", "Tom provável G" ou "Sem tom informado". */
export function tituloDoTom(p: TomDaCifra, t: Traduzir = traduzirAgora): string {
  if (!p.tomQueSoa) return t('Sem tom informado')
  const tom = simbolosDeAcidente(p.tomQueSoa)
  return p.tomEstimado ? t('Tom provável {{tom}}', { tom }) : t('Tom {{tom}}', { tom })
}

/** "Capotraste: sem" ou "Capotraste na casa 2". */
export function fraseDoCapotraste(casa: number, t: Traduzir = traduzirAgora): string {
  return casa === 0 ? t('Capotraste: sem') : t('Capotraste na casa {{casa}}', { casa })
}

/**
 * Com capotraste, os acordes na tela são as FORMAS que a mão faz; o tom que soa é outro. Diz as
 * duas coisas em linguagem comum. Sem capotraste, nada a explicar.
 */
export function fraseDeComoTocar(
  p: FormasDaCifra,
  casa: number,
  t: Traduzir = traduzirAgora,
): string | null {
  if (casa === 0 || !p.tomQueSeToca || !p.tomQueSoa) return null
  const toca = simbolosDeAcidente(p.tomQueSeToca)
  const soa = simbolosDeAcidente(p.tomQueSoa)
  return t('Toque como se fosse em {{toca}}. O som sai em {{soa}}.', { toca, soa })
}

/** "Voltar ao tom do dia (A)": o botão que desfaz o ajuste pessoal e diz para onde volta. */
export function tituloDeVoltarAoTom(
  temTomDoDia: boolean,
  tom: string | null,
  t: Traduzir = traduzirAgora,
): string {
  if (!tom) return temTomDoDia ? t('Voltar ao tom do dia') : t('Voltar ao tom original')
  const escrito = simbolosDeAcidente(tom)
  return temTomDoDia
    ? t('Voltar ao tom do dia ({{tom}})', { tom: escrito })
    : t('Voltar ao tom original ({{tom}})', { tom: escrito })
}

/** O ajuste vale só neste aparelho: a frase tira a dúvida de quem teme ter mudado o tom do encontro. */
export function fraseDoAjustePessoal(
  temTomDoDia: boolean,
  tom: string | null,
  t: Traduzir = traduzirAgora,
): string {
  if (!tom) return t('Só para você: o tom salvo não mudou.')
  const escrito = simbolosDeAcidente(tom)
  return temTomDoDia
    ? t('Só para você: o tom do dia continua {{tom}}.', { tom: escrito })
    : t('Só para você: o tom da música continua {{tom}}.', { tom: escrito })
}

/**
 * A música diz um tom e a cifra está escrita em outro (o cadastro da biblioteca desatualizado).
 * Devolve os dois para o aviso; nulo quando não há conflito.
 */
export function tomDivergente(
  tomCadastrado: string | null | undefined,
  tomDaCifra: string | null | undefined,
): { cadastrado: string; daCifra: string } | null {
  const a = nomeDoTom(tomCadastrado)
  const b = nomeDoTom(tomDaCifra)
  // A♯ e B♭ são o mesmo tom: só diverge quando a nota ou o modo (maior ou menor) mudam.
  if (!a || !b || (semitonsEntre(a, b) === 0 && a.endsWith('m') === b.endsWith('m'))) return null
  return { cadastrado: simbolosDeAcidente(a), daCifra: simbolosDeAcidente(b) }
}

// ------------------------------------------------------------------ rolar sozinho (D100)

export const ROTULO_ROLAR_SOZINHO = paraTraduzir('Rolar sozinho')
export const ROTULO_PARAR = paraTraduzir('Parar')
export const ROTULO_MAIS_DEVAGAR = paraTraduzir('Mais devagar')
export const ROTULO_MAIS_RAPIDO = paraTraduzir('Mais rápido')
export const ROTULO_MARCAR_O_RITMO = paraTraduzir('Marcar o ritmo')
export const FRASE_ROLANDO = paraTraduzir('Rolando sozinho. Toque na cifra ou em Parar para parar.')
export const FRASE_PAROU = paraTraduzir('A rolagem parou.')
export const FRASE_CHEGOU_AO_FIM = paraTraduzir('A cifra chegou ao fim.')

/** "Ritmo: 72 batidas por minuto": sem sigla (bpm) para quem não é músico. */
export function fraseDoRitmo(ritmo: number, t: Traduzir = traduzirAgora): string {
  return t('Ritmo: {{ritmo}} batidas por minuto', { ritmo })
}

/** De onde veio o ritmo que a rolagem usa. */
export function fraseDaOrigemDoRitmo(
  origem: 'musica' | 'padrao' | 'escolhido',
  t: Traduzir = traduzirAgora,
): string {
  if (origem === 'musica') return t('Vem do andamento da música.')
  if (origem === 'escolhido') return t('Escolhido por você, guardado neste aparelho.')
  return t('A música não tem andamento cadastrado. Ajuste ou marque o ritmo.')
}

/** O botão de marcar o ritmo diz quantos toques faltam, enquanto a pessoa toca. */
export function tituloDoBotaoDoRitmo(
  toques: number,
  total: number,
  t: Traduzir = traduzirAgora,
): string {
  if (toques === 0) return t(ROTULO_MARCAR_O_RITMO)
  return t('Toque mais {{n}} vez', { n: total - toques, plural: 'Toque mais {{n}} vezes' })
}

export function fraseDeComoMarcar(total: number, t: Traduzir = traduzirAgora): string {
  return t('Toque {{total}} vezes no botão, no ritmo da música.', { total })
}
