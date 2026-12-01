import { traduzirAgora } from '@/i18n/idiomaAtivo'
import { paraTraduzir, type Traduzir } from '@/i18n/traduzir'
import { fusoDoAparelho } from '@/utilidades/datas'

/** Fuso padrão de comunidade nova (premissa P1). */
export const FUSO_PADRAO = 'America/Sao_Paulo'

/** Fusos do Brasil, com nomes que as pessoas reconhecem (em português; as funções traduzem). */
const FUSOS_DO_BRASIL = [
  {
    valor: 'America/Sao_Paulo',
    rotulo: paraTraduzir('Horário de Brasília'),
    descricao: paraTraduzir('A maior parte do país'),
  },
  {
    valor: 'America/Manaus',
    rotulo: paraTraduzir('Amazonas e Roraima'),
    descricao: paraTraduzir('Uma hora a menos'),
  },
  {
    valor: 'America/Cuiaba',
    rotulo: paraTraduzir('Mato Grosso e Mato Grosso do Sul'),
    descricao: paraTraduzir('Uma hora a menos'),
  },
  {
    valor: 'America/Porto_Velho',
    rotulo: paraTraduzir('Rondônia'),
    descricao: paraTraduzir('Uma hora a menos'),
  },
  {
    valor: 'America/Rio_Branco',
    rotulo: paraTraduzir('Acre'),
    descricao: paraTraduzir('Duas horas a menos'),
  },
  {
    valor: 'America/Noronha',
    rotulo: paraTraduzir('Fernando de Noronha'),
    descricao: paraTraduzir('Uma hora a mais'),
  },
] as const

export interface OpcaoDeFuso {
  valor: string
  rotulo: string
  descricao: string
}

/** Opções de fuso: as do Brasil, mais a atual e a do aparelho quando forem outras. */
export function opcoesDeFuso(atual?: string | null, t: Traduzir = traduzirAgora): OpcaoDeFuso[] {
  const opcoes: OpcaoDeFuso[] = FUSOS_DO_BRASIL.map((f) => ({
    valor: f.valor,
    rotulo: t(f.rotulo),
    descricao: t(f.descricao),
  }))
  const extras = [
    { valor: atual, descricao: paraTraduzir('Fuso atual da comunidade') },
    { valor: fusoDoAparelho(), descricao: paraTraduzir('Fuso deste aparelho') },
  ]
  for (const { valor, descricao } of extras) {
    if (valor && !opcoes.some((o) => o.valor === valor)) {
      opcoes.push({ valor, rotulo: valor.replace(/_/g, ' '), descricao: t(descricao) })
    }
  }
  return opcoes
}

export function nomeDoFuso(fuso: string, t: Traduzir = traduzirAgora): string {
  const rotulo = FUSOS_DO_BRASIL.find((f) => f.valor === fuso)?.rotulo
  return rotulo ? t(rotulo) : fuso.replace(/_/g, ' ')
}
