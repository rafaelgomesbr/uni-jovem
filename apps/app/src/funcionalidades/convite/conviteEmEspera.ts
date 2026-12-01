import { Platform } from 'react-native'

import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'

/**
 * Convite aberto por quem ainda precisa entrar ou criar a conta (ADR 0012). O token é um segredo
 * de uso único que vale até 7 dias: a leitura fica em memória (as telas leem na hora, sem
 * esperar), e no celular uma cópia vai para o cofre do aparelho (SecureStore, cifrado). Assim,
 * se o sistema fechar o app enquanto a pessoa instala, cria a conta ou busca o e-mail, o convite
 * continua lá quando ela volta. Na web, só memória: o computador pode ser da igreja, de todos.
 * Nunca vai para log. Sai quando o convite é aceito, quando a pessoa desiste dele e depois de 7
 * dias (o convite já venceu no servidor).
 */
let tokenEmEspera: string | null = null

const CHAVE = 'uj.convite.em-espera'
/** O mesmo teto da validade do convite no servidor: depois disso não há o que guardar. */
export const VALIDADE_DO_CONVITE_GUARDADO_MS = 7 * 24 * 60 * 60 * 1000

interface Guardado {
  token: string
  guardadoEm: number
}

const noAparelho = () => Platform.OS !== 'web'

export function guardarConviteEmEspera(token: string, agora = Date.now()): void {
  tokenEmEspera = token
  if (noAparelho()) {
    void gravarPreferenciaLocal(CHAVE, { token, guardadoEm: agora } satisfies Guardado)
  }
}

export function lerConviteEmEspera(): string | null {
  return tokenEmEspera
}

export function descartarConviteEmEspera(): void {
  tokenEmEspera = null
  if (noAparelho()) void gravarPreferenciaLocal(CHAVE, null)
}

/**
 * Traz para a memória o convite que ficou no cofre do aparelho (uma vez, ao abrir o app). O que
 * passou de 7 dias é apagado. Um convite que já está na memória (link aberto agora) vence o
 * guardado. Devolve o token em espera depois disso.
 */
export async function carregarConviteGuardado(agora = Date.now()): Promise<string | null> {
  if (!noAparelho()) return tokenEmEspera
  const guardado = await lerPreferenciaLocal<Guardado>(CHAVE)
  if (!guardado || typeof guardado.token !== 'string' || typeof guardado.guardadoEm !== 'number') {
    return tokenEmEspera
  }
  if (agora - guardado.guardadoEm >= VALIDADE_DO_CONVITE_GUARDADO_MS) {
    await gravarPreferenciaLocal(CHAVE, null)
    return tokenEmEspera
  }
  if (tokenEmEspera === null) tokenEmEspera = guardado.token
  return tokenEmEspera
}

/** Só os testes: esquece a memória sem mexer no cofre (simula o app aberto de novo). */
export function esquecerMemoriaDoConviteParaTeste(): void {
  tokenEmEspera = null
}
