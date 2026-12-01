import { areaDeInteresse, areasEmOrdem, type AREAS_DE_INTERESSE, type Idioma } from '@uj/dominio'
import { criarTradutor } from '../idiomas/traducao.ts'

/**
 * Frases que a caixa do sino MONTA na hora (D102), além das gravadas pelos gatilhos (essas vêm do
 * catálogo do push): o assunto da notificação de interesse (D86), "Ana quer ajudar em Cozinha e
 * Recepção" e "Olga viu seu interesse em Cozinha e vai falar com você", com os nomes das áreas no
 * idioma do pedido.
 *
 * Os nomes das áreas em inglês e espanhol são os mesmos do catálogo do app
 * (`apps/app/src/i18n/catalogos/*.json`); o teste `textos-do-servidor` confere que não divergem.
 * Área nova em `@uj/dominio` sem tradução aqui é erro de tipo.
 */

type NomeDaArea = (typeof AREAS_DE_INTERESSE)[number]['nome']

const AREAS_EN: Readonly<Record<NomeDaArea, string>> = {
  'Ministério da Criança': "Children's Ministries",
  'Escola Sabatina infantil': "Children's Sabbath School",
  Aventureiros: 'Adventurers',
  Desbravadores: 'Pathfinders',
  'Ministério do Adolescente': 'Teen Ministries',
  'Ministério Jovem': 'Youth Ministries',
  'Classe jovem': 'Youth class',
  Universitários: 'University students',
  'Música: cantar': 'Music: singing',
  'Música: tocar': 'Music: playing',
  'Sonoplastia e projeção': 'Sound and projection',
  Recepção: 'Welcome team',
  Diaconato: 'Deacons',
  'Escola Sabatina': 'Sabbath School',
  'Ministério Pessoal': 'Personal Ministries',
  'Pequenos grupos': 'Small groups',
  Evangelismo: 'Evangelism',
  'Ação Solidária Adventista': 'Adventist Community Services',
  Cozinha: 'Kitchen',
  Intercessão: 'Intercession',
  'Ministério da Mulher': "Women's Ministries",
  'Ministério da Família': 'Family Ministries',
  Saúde: 'Health',
  'Ministério de Possibilidades': 'Possibility Ministries',
  Comunicação: 'Communication',
  Decoração: 'Decoration',
  'Limpeza e manutenção': 'Cleaning and upkeep',
  'Secretaria e tesouraria': 'Clerk and treasury',
}

const AREAS_ES: Readonly<Record<NomeDaArea, string>> = {
  'Ministério da Criança': 'Ministerio del Niño',
  'Escola Sabatina infantil': 'Escuela Sabática infantil',
  Aventureiros: 'Aventureros',
  Desbravadores: 'Conquistadores',
  'Ministério do Adolescente': 'Ministerio del Adolescente',
  'Ministério Jovem': 'Ministerio Joven',
  'Classe jovem': 'Clase de jóvenes',
  Universitários: 'Universitarios',
  'Música: cantar': 'Música: cantar',
  'Música: tocar': 'Música: tocar',
  'Sonoplastia e projeção': 'Sonido y proyección',
  Recepção: 'Recepción',
  Diaconato: 'Diaconado',
  'Escola Sabatina': 'Escuela Sabática',
  'Ministério Pessoal': 'Ministerio Personal',
  'Pequenos grupos': 'Grupos pequeños',
  Evangelismo: 'Evangelismo',
  'Ação Solidária Adventista': 'Acción Solidaria Adventista',
  Cozinha: 'Cocina',
  Intercessão: 'Intercesión',
  'Ministério da Mulher': 'Ministerio de la Mujer',
  'Ministério da Família': 'Ministerio de la Familia',
  Saúde: 'Salud',
  'Ministério de Possibilidades': 'Ministerio de Posibilidades',
  Comunicação: 'Comunicación',
  Decoração: 'Decoración',
  'Limpeza e manutenção': 'Limpieza y mantenimiento',
  'Secretaria e tesouraria': 'Secretaría y tesorería',
}

const FRASES_EN = {
  '{{nome}} quer ajudar em {{areas}}': '{{nome}} wants to help with {{areas}}',
  '{{nome}} quer ajudar': '{{nome}} wants to help',
  '{{quem}} viu seu interesse em {{areas}} e vai falar com você':
    '{{quem}} saw your interest in {{areas}} and will talk to you',
  '{{quem}} viu seu interesse e vai falar com você':
    '{{quem}} saw your interest and will talk to you',
  'A liderança viu seu interesse em {{areas}} e vai falar com você':
    'The leaders saw your interest in {{areas}} and will talk to you',
  'A liderança viu seu interesse e vai falar com você':
    'The leaders saw your interest and will talk to you',
  // Junção da lista de áreas: as mesmas chaves do app.
  '{{nomes}} e {{ultimo}}': '{{nomes}} and {{ultimo}}',
  '{{nomes}} e mais {{n}}': '{{nomes}} and {{n}} more',
} as const satisfies Record<string, string>

type Frase = keyof typeof FRASES_EN

const FRASES_ES: Readonly<Record<Frase, string>> = {
  '{{nome}} quer ajudar em {{areas}}': '{{nome}} quiere ayudar en {{areas}}',
  '{{nome}} quer ajudar': '{{nome}} quiere ayudar',
  '{{quem}} viu seu interesse em {{areas}} e vai falar com você':
    '{{quem}} vio tu interés en {{areas}} y va a hablar contigo',
  '{{quem}} viu seu interesse e vai falar com você':
    '{{quem}} vio tu interés y va a hablar contigo',
  'A liderança viu seu interesse em {{areas}} e vai falar com você':
    'Los líderes vieron tu interés en {{areas}} y van a hablar contigo',
  'A liderança viu seu interesse e vai falar com você':
    'Los líderes vieron tu interés y van a hablar contigo',
  '{{nomes}} e {{ultimo}}': '{{nomes}} y {{ultimo}}',
  '{{nomes}} e mais {{n}}': '{{nomes}} y {{n}} más',
}

/** Os nomes das áreas, para o teste comparar com o catálogo do app. */
export const NOMES_DAS_AREAS = { en: AREAS_EN, es: AREAS_ES } as const

const t = criarTradutor<Frase | NomeDaArea>('caixa do sino', {
  en: { ...FRASES_EN, ...AREAS_EN },
  es: { ...FRASES_ES, ...AREAS_ES },
})

/**
 * O `areasEmFrase` de `@uj/dominio` no idioma pedido: "Kitchen, Music: playing and Welcome team"
 * e, passando de `maximo`, "... and 2 more". Na ordem do catálogo; em português, igual ao domínio.
 */
export function areasEmFraseNoIdioma(idioma: Idioma, ids: readonly string[], maximo = 3): string {
  const nomes = areasEmOrdem(ids).map((id) => t(idioma, areaDeInteresse(id)!.nome as NomeDaArea))
  if (nomes.length <= 1) return nomes[0] ?? ''
  if (nomes.length <= maximo) {
    return t(idioma, '{{nomes}} e {{ultimo}}', {
      nomes: nomes.slice(0, -1).join(', '),
      ultimo: nomes.at(-1)!,
    })
  }
  return t(idioma, '{{nomes}} e mais {{n}}', {
    nomes: nomes.slice(0, maximo).join(', '),
    n: nomes.length - maximo,
  })
}

export interface InteresseDaNotificacao {
  /** Quem quer ajudar (para a liderança). */
  nome: string
  areas: readonly string[]
  /** A notificação é da própria pessoa ("viu seu interesse"). */
  paraMim: boolean
  /** O primeiro nome de quem da liderança vai falar; nulo vira "A liderança". */
  quem: string | null
}

/**
 * O assunto da notificação de interesse, só dentro do app: "Ana quer ajudar em Cozinha e Música:
 * tocar" para a liderança; "Olga viu seu interesse em Cozinha e vai falar com você" para a pessoa.
 * Frase inteira por idioma (a ordem das palavras muda); os nomes de pessoa voltam iguais.
 */
export function assuntoDoInteresseNoIdioma(idioma: Idioma, i: InteresseDaNotificacao): string {
  const areas = areasEmFraseNoIdioma(idioma, i.areas)
  if (i.paraMim) {
    if (i.quem === null) {
      return areas
        ? t(idioma, 'A liderança viu seu interesse em {{areas}} e vai falar com você', { areas })
        : t(idioma, 'A liderança viu seu interesse e vai falar com você')
    }
    return areas
      ? t(idioma, '{{quem}} viu seu interesse em {{areas}} e vai falar com você', {
          quem: i.quem,
          areas,
        })
      : t(idioma, '{{quem}} viu seu interesse e vai falar com você', { quem: i.quem })
  }
  return areas
    ? t(idioma, '{{nome}} quer ajudar em {{areas}}', { nome: i.nome, areas })
    : t(idioma, '{{nome}} quer ajudar', { nome: i.nome })
}
