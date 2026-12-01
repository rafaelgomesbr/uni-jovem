import {
  formatarDuracaoDaMusica,
  funcaoExataDaBanda,
  FUNCOES_DA_BANDA,
  lerDuracaoDaMusica,
  nomeDoTom,
} from '@uj/dominio'

import type { TipoDeConteudo } from '@/servicos/contratoDosModulos'
import type { NomeDoIcone } from '@/ui/Icone'

import { escreverLinhas, lerLinhas, linhasDosLinks, validarLinhas } from './links'

/** Ajuda do campo de links (D80). Mora aqui, e não no componente, para o `tipos` não importar tela. */
export const AJUDA_DOS_LINKS = 'Cole o link do Drive ou do YouTube.'

export interface DefinicaoDeCampo {
  campo: string
  rotulo: string
  obrigatorio?: boolean
  min?: number
  max: number
  multilinha?: boolean
  ajuda?: string
  /** Como o valor vai para a API. */
  formato?:
    | 'texto'
    | 'link'
    | 'links'
    | 'numero'
    | 'lista'
    | 'tom'
    | 'duracao'
    | 'cifra'
    | 'pessoa'
    | 'instrumentos'
  /** Para `numero`: o intervalo aceito (padrão 1 a 600) e a unidade mostrada ao lado. */
  faixa?: readonly [number, number]
  unidade?: string
}

export interface DefinicaoDoTipo {
  tipo: TipoDeConteudo
  plural: string
  singular: string
  /** "a música", "o músico": para frases. */
  artigo: 'a' | 'o'
  icone: NomeDoIcone
  /** Campo que dá nome ao item (título ou nome). */
  principal: 'titulo' | 'nome'
  campos: DefinicaoDeCampo[]
  /**
   * Músico e palestrante (D100): primeiro "Alguém da comunidade" (o nome acompanha o perfil) ou a
   * outra escolha, com o nome escrito. `deFora` é o texto dessa outra escolha.
   */
  pessoa?: { deFora: string }
  /** Campo de arquivamento: músicas arquivam; pessoas ficam inativas. */
  arquivo: {
    campo: 'arquivada' | 'ativo'
    arquivarRotulo: string
    reativarRotulo: string
    selo: string
  }
}

const observacoes: DefinicaoDeCampo = {
  campo: 'observacoes',
  rotulo: 'Observações',
  max: 2000,
  multilinha: true,
}

export const TIPOS_DE_CONTEUDO: Readonly<Record<TipoDeConteudo, DefinicaoDoTipo>> = {
  musicas: {
    tipo: 'musicas',
    plural: 'Músicas',
    singular: 'música',
    artigo: 'a',
    icone: 'musica',
    principal: 'titulo',
    campos: [
      { campo: 'titulo', rotulo: 'Título', obrigatorio: true, min: 1, max: 120 },
      { campo: 'artista', rotulo: 'Artista ou ministério', max: 120 },
      {
        campo: 'tom',
        rotulo: 'Tom',
        max: 12,
        formato: 'tom',
        ajuda: 'O tom original da música. Por exemplo: G, Am, F#m, Bb.',
      },
      {
        campo: 'andamentoBpm',
        rotulo: 'Andamento (batidas por minuto)',
        max: 3,
        formato: 'numero',
        faixa: [30, 300],
        unidade: 'bpm',
        ajuda: 'De 30 a 300. Pode deixar em branco.',
      },
      {
        campo: 'duracaoSeg',
        rotulo: 'Duração',
        max: 5,
        formato: 'duracao',
        ajuda: 'Minutos e segundos, como 3:45. Ajuda a somar o tempo do repertório.',
      },
      // D80: até 3 links do Drive ou do YouTube, cada um com nome opcional. Substitui o link único.
      {
        campo: 'links',
        rotulo: 'Links do Drive ou do YouTube',
        max: 3,
        formato: 'links',
        ajuda: AJUDA_DOS_LINKS,
      },
      { campo: 'cifra', rotulo: 'Cifra ou letra', max: 20000, multilinha: true, formato: 'cifra' },
      observacoes,
    ],
    arquivo: {
      campo: 'arquivada',
      arquivarRotulo: 'Arquivar música',
      reativarRotulo: 'Tirar do arquivo',
      selo: 'Arquivada',
    },
  },
  musicos: {
    tipo: 'musicos',
    plural: 'Músicos',
    singular: 'músico',
    artigo: 'o',
    icone: 'pessoa',
    principal: 'nome',
    pessoa: { deFora: 'Pessoa de fora' },
    campos: [
      { campo: 'nome', rotulo: 'Nome', obrigatorio: true, min: 2, max: 120, formato: 'pessoa' },
      {
        campo: 'instrumentos',
        rotulo: 'Instrumentos',
        max: 10,
        formato: 'instrumentos',
        ajuda: 'Toque em um ou mais. "Outro" abre um campo para escrever.',
      },
      observacoes,
    ],
    arquivo: {
      campo: 'ativo',
      arquivarRotulo: 'Marcar como inativo',
      reativarRotulo: 'Marcar como ativo',
      selo: 'Inativo',
    },
  },
  palestrantes: {
    tipo: 'palestrantes',
    plural: 'Palestrantes',
    singular: 'palestrante',
    artigo: 'o',
    icone: 'pessoa',
    principal: 'nome',
    pessoa: { deFora: 'Pessoa de fora' },
    campos: [
      { campo: 'nome', rotulo: 'Nome', obrigatorio: true, min: 2, max: 120, formato: 'pessoa' },
      { campo: 'origem', rotulo: 'De onde vem', max: 120, ajuda: 'Igreja, cidade ou ministério.' },
      { campo: 'temas', rotulo: 'Temas', max: 500, multilinha: true },
      observacoes,
    ],
    arquivo: {
      campo: 'ativo',
      arquivarRotulo: 'Marcar como inativo',
      reativarRotulo: 'Marcar como ativo',
      selo: 'Inativo',
    },
  },
}

/**
 * O tipo existe no app? As dinâmicas saíram do app (D100; a tabela e as rotas da API continuam,
 * e dá para voltar): `?tipo=dinamicas` de um link antigo não é tipo e a Biblioteca abre em Músicas.
 */
export function ehTipoDeConteudo(v: string | null): v is TipoDeConteudo {
  return v !== null && Object.hasOwn(TIPOS_DE_CONTEUDO, v)
}

/** Está arquivado (música) ou inativo (músico e palestrante)? */
export function estaArquivado(def: DefinicaoDoTipo, item: Record<string, unknown>): boolean {
  return def.arquivo.campo === 'arquivada' ? item['arquivada'] === true : item['ativo'] === false
}

// ------------------------------------------------------------------ pessoa e instrumentos (D100)

/** Chaves do formulário que não são colunas: quem é a pessoa e o texto de "Outro". */
export const CAMPO_DE_QUEM = '__quem'
export const CAMPO_DO_VINCULO = 'vinculoId'
export const CAMPO_DO_OUTRO_INSTRUMENTO = '__outroInstrumento'
export type QuemE = 'comunidade' | 'fora'
/** As pílulas marcadas viajam no formulário como um texto só, separadas por esta barra. */
const SEPARADOR_DAS_PILULAS = '|'
export const INSTRUMENTO_OUTRO = 'Outro'

export function lerPilulas(valor: string | undefined): string[] {
  return (valor ?? '').split(SEPARADOR_DAS_PILULAS).filter(Boolean)
}

export function escreverPilulas(pilulas: readonly string[]): string {
  return pilulas.join(SEPARADOR_DAS_PILULAS)
}

/**
 * Quem é, pelo formulário: o que a pessoa escolheu. Sem escolha (cadastro novo), "Alguém da
 * comunidade", que é o caso comum; a edição sempre chega com a escolha feita (`valoresIniciais`).
 */
export function quemE(valores: Record<string, string>): QuemE {
  const escolhido = valores[CAMPO_DE_QUEM]
  return escolhido === 'fora' ? 'fora' : 'comunidade'
}

/**
 * Os instrumentos salvos no formulário: os que batem com a lista da banda viram pílula marcada
 * (o nome da lista, "violao" vira "Violão"); os outros vão para "Outro", como foram escritos.
 */
export function instrumentosNoFormulario(salvos: unknown): Record<string, string> {
  const lista = Array.isArray(salvos)
    ? salvos.filter((x): x is string => typeof x === 'string')
    : []
  const marcadas: string[] = []
  const outros: string[] = []
  for (const item of lista) {
    const funcao = funcaoExataDaBanda(item)
    if (funcao && funcao !== INSTRUMENTO_OUTRO) {
      if (!marcadas.includes(funcao)) marcadas.push(funcao)
    } else if (item.trim()) {
      outros.push(item.trim())
    }
  }
  if (outros.length) marcadas.push(INSTRUMENTO_OUTRO)
  return {
    instrumentos: escreverPilulas(marcadas),
    [CAMPO_DO_OUTRO_INSTRUMENTO]: outros.join(', '),
  }
}

/** Os valores iniciais do formulário de edição, a partir do registro salvo. */
export function valoresIniciais(
  def: DefinicaoDoTipo,
  registro: Record<string, unknown>,
): Record<string, string> {
  const valores: Record<string, string> = {}
  for (const c of def.campos) {
    if (c.formato === 'instrumentos')
      Object.assign(valores, instrumentosNoFormulario(registro[c.campo]))
    else valores[c.campo] = textoParaMostrar(c, registro[c.campo])
  }
  if (def.pessoa) {
    const vinculo = typeof registro['vinculoId'] === 'string' ? registro['vinculoId'] : ''
    valores[CAMPO_DO_VINCULO] = vinculo
    valores[CAMPO_DE_QUEM] = vinculo ? 'comunidade' : 'fora'
    // Ligada a alguém da comunidade, o nome é o atual do perfil (o salvo pode ter ficado velho).
    valores[def.principal] = nomeDoItem(def, registro)
  }
  return valores
}

/**
 * O nome que a tela mostra: o atual do membro, quando o músico ou o palestrante está ligado a
 * alguém da comunidade (a API manda `nomeDoMembro`); senão, o nome salvo.
 */
export function nomeDoItem(def: DefinicaoDoTipo, item: Record<string, unknown>): string {
  const doMembro = item['nomeDoMembro']
  if (def.pessoa && typeof doMembro === 'string' && doMembro) return doMembro
  return String(item[def.principal] ?? '')
}

/** "Da comunidade" ou "Pessoa de fora", para a linha de detalhes. */
export function textoDeQuemE(def: DefinicaoDoTipo, item: Record<string, unknown>): string | null {
  if (!def.pessoa) return null
  return typeof item['vinculoId'] === 'string' && item['vinculoId']
    ? 'Alguém da comunidade'
    : def.pessoa.deFora
}

/** Texto do campo para o formulário. */
export function textoDoCampo(valor: unknown): string {
  if (valor === null || valor === undefined) return ''
  if (Array.isArray(valor)) return valor.join(', ')
  return String(valor)
}

/** O valor do registro como o formulário e a leitura mostram (duração em minutos e segundos). */
export function textoParaMostrar(c: DefinicaoDeCampo, valor: unknown): string {
  // Os links viajam no formulário como um texto só (ver `links.ts`); sem nenhum, é vazio.
  if (c.formato === 'links') return escreverLinhas(linhasDosLinks(valor))
  if (c.formato === 'duracao')
    return formatarDuracaoDaMusica(typeof valor === 'number' ? valor : null)
  return textoDoCampo(valor)
}

/** Texto curto de aviso de direitos autorais, mostrado junto da cifra (D61). */
export const AVISO_DE_DIREITOS =
  'A cifra e a letra ficam só dentro da comunidade e não são públicas. Cadastre só o que a sua comunidade pode usar: por licença própria, autorização ou domínio público.'

export const TEXTO_DA_CONFIRMACAO_DE_DIREITOS =
  'Confirmo que a minha comunidade pode usar esta letra e cifra'

/** Chave interna do formulário para a confirmação de direitos (não vai no corpo como campo). */
export const CAMPO_DA_CONFIRMACAO = '__direitos'

/**
 * A cifra é nova ou mudou? Só nesse caso o aviso de direitos exige confirmação.
 * Cifra apagada ou igual à salva não pede nada.
 */
export function exigeConfirmarDireitos(
  def: DefinicaoDoTipo,
  valores: Record<string, string>,
  cifraSalva: string | null,
): boolean {
  if (def.tipo !== 'musicas') return false
  const nova = (valores['cifra'] ?? '').trim()
  return nova !== '' && nova !== (cifraSalva ?? '').trim()
}

/**
 * Valida o formulário e monta o corpo. Campos vazios viram `null` (apagam o
 * valor na edição); na criação, campos vazios simplesmente não vão.
 */
export function montarCorpo(
  def: DefinicaoDoTipo,
  valores: Record<string, string>,
): { erros: Record<string, string> } | { corpo: Record<string, unknown> } {
  const erros: Record<string, string> = {}
  const corpo: Record<string, unknown> = {}
  for (const c of def.campos) {
    if (c.formato === 'pessoa') {
      Object.assign(corpo, corpoDaPessoa(c, valores, erros))
      continue
    }
    if (c.formato === 'instrumentos') {
      corpo[c.campo] = corpoDosInstrumentos(c, valores, erros)
      continue
    }
    if (c.formato === 'links') {
      const r = validarLinhas(lerLinhas(valores[c.campo]))
      Object.assign(erros, r.erros)
      // Lista vazia apaga os links na edição; na criação, vazio não vai.
      corpo[c.campo] = r.links
      continue
    }
    const bruto = (valores[c.campo] ?? '').trim()
    if (!bruto) {
      if (c.obrigatorio) erros[c.campo] = `Informe ${c.rotulo.toLowerCase()}.`
      // A API aceita lista vazia, não nula, para os instrumentos.
      corpo[c.campo] = c.formato === 'lista' ? [] : null
      continue
    }
    if (c.min && bruto.length < c.min) erros[c.campo] = `${c.rotulo}: mínimo de ${c.min} letras.`
    switch (c.formato) {
      case 'link':
        if (!/^https:\/\/\S+$/.test(bruto)) erros[c.campo] = 'Use um link que comece com https://.'
        corpo[c.campo] = bruto
        break
      case 'numero': {
        const [de, ate] = c.faixa ?? [1, 600]
        const n = Number(bruto)
        if (!Number.isInteger(n) || n < de || n > ate) {
          erros[c.campo] = `Use um número de ${de} a ${ate}.`
        }
        corpo[c.campo] = n
        break
      }
      case 'duracao': {
        const segundos = lerDuracaoDaMusica(bruto)
        if (segundos === null) erros[c.campo] = 'Use minutos e segundos, como 3:45.'
        corpo[c.campo] = segundos
        break
      }
      case 'tom': {
        const tom = nomeDoTom(bruto)
        if (tom === null) erros[c.campo] = 'Use um tom como G, Am, F#m ou Bb.'
        corpo[c.campo] = tom
        break
      }
      case 'lista': {
        const itens = bruto
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean)
        if (itens.length > 10 || itens.some((x) => x.length > 40)) {
          erros[c.campo] = 'Até 10 itens, cada um com até 40 letras.'
        }
        corpo[c.campo] = itens
        break
      }
      default:
        corpo[c.campo] = bruto
    }
  }
  return Object.keys(erros).length ? { erros } : { corpo }
}

/**
 * "Alguém da comunidade": vai o vínculo e o nome do perfil (a API guarda o nome também, para a
 * lista funcionar sem o membro). "Pessoa de fora": vai o nome escrito e nenhum vínculo.
 */
function corpoDaPessoa(
  c: DefinicaoDeCampo,
  valores: Record<string, string>,
  erros: Record<string, string>,
): Record<string, unknown> {
  const nome = (valores[c.campo] ?? '').trim()
  if (quemE(valores) === 'comunidade') {
    const vinculo = valores[CAMPO_DO_VINCULO] ?? ''
    if (!vinculo) erros[c.campo] = 'Escolha a pessoa da comunidade.'
    return { [c.campo]: nome || null, [CAMPO_DO_VINCULO]: vinculo || null }
  }
  if (!nome) erros[c.campo] = 'Escreva o nome.'
  else if (c.min && nome.length < c.min) erros[c.campo] = `${c.rotulo}: mínimo de ${c.min} letras.`
  return { [c.campo]: nome || null, [CAMPO_DO_VINCULO]: null }
}

/** As pílulas marcadas (sem "Outro") e o que foi escrito em "Outro", separado por vírgula. */
function corpoDosInstrumentos(
  c: DefinicaoDeCampo,
  valores: Record<string, string>,
  erros: Record<string, string>,
): string[] {
  const marcadas = lerPilulas(valores[c.campo])
  const daLista = marcadas.filter(
    (m) => m !== INSTRUMENTO_OUTRO && (FUNCOES_DA_BANDA as readonly string[]).includes(m),
  )
  const outros = marcadas.includes(INSTRUMENTO_OUTRO)
    ? (valores[CAMPO_DO_OUTRO_INSTRUMENTO] ?? '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
    : []
  if (marcadas.includes(INSTRUMENTO_OUTRO) && outros.length === 0) {
    erros[CAMPO_DO_OUTRO_INSTRUMENTO] = 'Escreva qual é o outro instrumento.'
  }
  const itens = [...daLista, ...outros]
  if (itens.length > c.max || outros.some((x) => x.length > 40)) {
    erros[CAMPO_DO_OUTRO_INSTRUMENTO] = `Até ${c.max} instrumentos, cada um com até 40 letras.`
  }
  return itens
}
