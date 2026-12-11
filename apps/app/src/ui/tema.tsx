import { ELEVACAO, TEMAS, type NomeDoTema, type Paleta } from '@uj/tokens'
import { createContext, useContext, type ReactNode } from 'react'
import { useColorScheme } from 'react-native'

import { useAparencia } from '@/estado/aparencia'

/**
 * Onde o componente está desenhado:
 * - `fundo`: direto na tela;
 * - `cartao`: dentro de um cartão, de uma folha ou de um diálogo (sempre opacos);
 * - `inversa`: dentro do toast (paleta inversa).
 */
export type Superficie = 'fundo' | 'cartao' | 'inversa'

export interface Tema {
  /** A paleta em vigor: a base do tema ou, sob `ProvedorDeTemaInverso`, a inversa. */
  cores: Paleta
  /** As cores em vigor são escuras? (no inverso do escuro, não são). */
  escuro: boolean
  /** Tema do app (não muda dentro do inverso). */
  nome: NomeDoTema
  inverso: boolean
  superficie: Superficie
  /** Sombras do que flutua (toast, diálogo, folha), do tema do app. Cartão não tem sombra. */
  elevacao: (typeof ELEVACAO)[NomeDoTema]
}

const ContextoDoInverso = createContext(false)
/** Tema forçado (só o catálogo usa, para mostrar escuro e claro na mesma sessão). */
const ContextoDoTemaForcado = createContext<NomeDoTema | null>(null)
const ContextoDaSuperficie = createContext<Superficie>('fundo')

/**
 * Tema escuro por padrão, ou o escolhido em Perfil, Aparência (D121), com a paleta da superfície em
 * que está.
 */
export function useTema(): Tema {
  const doSistema: NomeDoTema = useColorScheme() === 'dark' ? 'escuro' : 'claro'
  const aparencia = useAparencia()
  const nome =
    useContext(ContextoDoTemaForcado) ?? (aparencia === 'sistema' ? doSistema : aparencia)
  const inverso = useContext(ContextoDoInverso)
  const superficie = useContext(ContextoDaSuperficie)
  const cores = inverso ? TEMAS[nome].inverso : TEMAS[nome].base
  return {
    cores,
    escuro: inverso ? nome === 'claro' : nome === 'escuro',
    nome,
    inverso,
    superficie,
    elevacao: ELEVACAO[nome],
  }
}

/**
 * Todo filho do toast lê a paleta inversa (claro no tema escuro, tinta no tema claro) sem código
 * especial.
 */
export function ProvedorDeTemaInverso({ children }: { children: ReactNode }) {
  return (
    <ContextoDoInverso.Provider value>
      <ContextoDaSuperficie.Provider value="inversa">{children}</ContextoDaSuperficie.Provider>
    </ContextoDoInverso.Provider>
  )
}

/** Força o tema dos filhos (catálogo de componentes). As telas seguem a aparência do app. */
export function ProvedorDeTemaForcado({
  nome,
  children,
}: {
  nome: NomeDoTema
  children: ReactNode
}) {
  return <ContextoDoTemaForcado.Provider value={nome}>{children}</ContextoDoTemaForcado.Provider>
}

/** Marca a superfície dos filhos (usado pelos cartões e pela folha). */
export function ProvedorDeSuperficie({
  superficie,
  children,
}: {
  superficie: Exclude<Superficie, 'inversa'>
  children: ReactNode
}) {
  return (
    <ContextoDaSuperficie.Provider value={superficie}>{children}</ContextoDaSuperficie.Provider>
  )
}

/** `boxShadow` de um nível de `elevacao`. */
export function sombra(valor: string): { boxShadow: string } {
  return { boxShadow: valor }
}
