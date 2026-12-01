import { Platform } from 'react-native'

/**
 * Origem das páginas públicas (`/e/:idPublico`). Na web é a mesma origem do
 * app; no celular, `EXPO_PUBLIC_URL_PUBLICA` ou, na falta dela, a URL da API
 * (as páginas públicas são servidas pelo mesmo servidor da API).
 */
export function origemPublica(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin
  const url = process.env.EXPO_PUBLIC_URL_PUBLICA || process.env.EXPO_PUBLIC_API_URL || ''
  return url.replace(/\/+$/, '')
}

export function linkPublicoDoEvento(idPublico: string): string {
  return `${origemPublica()}/e/${idPublico}`
}

/**
 * Página que leva às lojas (`/baixar`, servida pelo servidor da API, ADR 0012). Vai no fim
 * dos textos compartilhados para quem ainda não tem o app.
 */
export function linkParaBaixarOApp(): string {
  return `${origemPublica()}/baixar`
}

/**
 * Encontro dentro do app (`/app/evento/:id`): com o app instalado, a associação de domínio
 * (`/app/*`) abre o app; sem ele, abre a web, que pede para entrar e depois leva ao encontro.
 */
export function linkDoEncontroNoApp(eventoId: string): string {
  return `${origemPublica()}/app/evento/${eventoId}`
}
