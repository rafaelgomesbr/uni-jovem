import { useSyncExternalStore } from 'react'
import { Appearance, Platform } from 'react-native'

import { gravarPreferenciaLocal, lerPreferenciaLocal } from './preferenciaLocal'

/**
 * A aparência do app neste aparelho (D121): começa no escuro, o tema em que o "Amanhecer" foi
 * aprovado, e só muda quando a pessoa escolhe outra no Perfil. Não é dado pessoal nem vai para a
 * conta: o celular de um pode ser claro e o computador, escuro.
 */
export const APARENCIAS = ['escuro', 'claro', 'sistema'] as const
export type Aparencia = (typeof APARENCIAS)[number]

export const APARENCIA_PADRAO: Aparencia = 'escuro'
export const CHAVE_DA_APARENCIA = 'uj.aparencia'

let atual: Aparencia = APARENCIA_PADRAO
let carregada = false
const ouvintes = new Set<() => void>()

function ehAparencia(valor: unknown): valor is Aparencia {
  return APARENCIAS.some((a) => a === valor)
}

function aplicar(nova: Aparencia) {
  atual = nova
  // No celular, o teclado, os alertas e os seletores são do sistema: acompanham o app.
  if (Platform.OS !== 'web') {
    Appearance.setColorScheme(nova === 'sistema' ? 'auto' : nova === 'claro' ? 'light' : 'dark')
  }
  for (const ouvinte of ouvintes) ouvinte()
}

/** Lê a escolha guardada. Chamada uma vez, na abertura, antes da primeira tela. */
export async function carregarAparencia(): Promise<void> {
  if (carregada) return
  const salva = await lerPreferenciaLocal<string>(CHAVE_DA_APARENCIA)
  if (carregada) return
  carregada = true
  aplicar(ehAparencia(salva) ? salva : APARENCIA_PADRAO)
}

/** Troca na hora, no app inteiro, e guarda neste aparelho. */
export function escolherAparencia(nova: Aparencia): void {
  carregada = true
  aplicar(nova)
  void gravarPreferenciaLocal(CHAVE_DA_APARENCIA, nova)
}

function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
  }
}

export function useAparencia(): Aparencia {
  const ler = () => atual
  return useSyncExternalStore(assinar, ler, ler)
}

/** A escolha deste aparelho já foi lida? A abertura espera: a primeira tela já nasce no tema certo. */
export function useAparenciaPronta(): boolean {
  const ler = () => carregada
  return useSyncExternalStore(assinar, ler, ler)
}

/** Só os testes: um aparelho novo (`null`) ou com a escolha dada. */
export function definirAparenciaParaTeste(aparencia: Aparencia | null): void {
  atual = aparencia ?? APARENCIA_PADRAO
  carregada = aparencia !== null
  for (const ouvinte of ouvintes) ouvinte()
}
