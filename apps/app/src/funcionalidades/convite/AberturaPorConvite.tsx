import * as Application from 'expo-application'
import { router, usePathname } from 'expo-router'
import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'

import type { EstadoDaSessao } from '@/estado/sessao'
import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'

import {
  avisarConvitePendente,
  guardarConvitePendente,
  reconhecerConvite,
  type ConvitePendente,
} from '../autenticacao/convitePendente'
import { carregarConviteGuardado } from './conviteEmEspera'

/** Marca, no aparelho, que o referenciador da instalação já foi lido (vale uma vez só). */
export const CHAVE_DO_REFERENCIADOR = 'uj.convite.referenciador-tratado'

/** Só o que parece link do convite ou do código passa: o referenciador comum é `utm_source=...`. */
const PARECE_LINK = /\/convite#t=|\/convite\?t=|\/entrar\//

/**
 * O convite que veio no referenciador da instalação do Google Play (ADR 0012): a página do
 * convite manda a pessoa à loja com `referrer=<link do convite>`. A loja pode devolver o valor já
 * decodificado ou ainda codificado (uma ou duas vezes): as três formas são tentadas.
 */
export function conviteDoReferenciador(bruto: string | null | undefined): ConvitePendente | null {
  if (!bruto) return null
  let texto = bruto.trim()
  for (let i = 0; i < 3 && texto; i++) {
    if (PARECE_LINK.test(texto)) {
      const achado = reconhecerConvite(texto)
      if (achado) return achado
    }
    let proximo: string
    try {
      proximo = decodeURIComponent(texto)
    } catch {
      return null
    }
    if (proximo === texto) return null
    texto = proximo
  }
  return null
}

/**
 * Primeira abertura no Android: lê o referenciador da instalação uma vez só (marca antes de ler,
 * para nunca abrir o mesmo convite duas vezes, nem se a leitura falhar). Nada vai para log.
 */
export async function lerConviteDaInstalacao(): Promise<ConvitePendente | null> {
  if (Platform.OS !== 'android') return null
  if (await lerPreferenciaLocal<boolean>(CHAVE_DO_REFERENCIADOR)) return null
  await gravarPreferenciaLocal(CHAVE_DO_REFERENCIADOR, true)
  try {
    return conviteDoReferenciador(await Application.getInstallReferrerAsync())
  } catch {
    // Instalado fora do Google Play, ou o serviço da loja não respondeu: segue sem convite.
    return null
  }
}

/** Abre o convite: o link vai à tela do convite; o código, à tela do código da comunidade. */
function abrir(convite: ConvitePendente) {
  guardarConvitePendente(convite)
  if (convite.tipo === 'convite') router.push('/convite')
  else router.push({ pathname: '/entrar/[codigo]', params: { codigo: convite.codigo } })
}

/**
 * Sem interface, montado uma vez na raiz do app, depois da navegação. Na abertura:
 * 1. traz de volta o convite que ficou guardado no aparelho (o sistema pode ter fechado o app
 *    enquanto a pessoa criava a conta); com sessão aberta, leva direto ao convite; sem sessão, a
 *    entrada mostra "Seu convite está guardado";
 * 2. no Android, a primeira abertura depois de instalar pela página do convite abre o convite
 *    sozinha.
 */
export function AberturaPorConvite({ estado }: { estado: EstadoDaSessao }) {
  const feito = useRef(false)
  // O app pode ter aberto já no convite (link tocado com o app fechado): aí não empilha outro.
  const caminho = usePathname()
  const jaNoConvite = caminho === '/convite'
  useEffect(() => {
    if (estado === 'carregando' || feito.current) return
    feito.current = true
    // Uma vez por abertura, até o fim: a sessão mudar no meio (entrou) não cancela o convite.
    void (async () => {
      const daInstalacao = await lerConviteDaInstalacao()
      if (daInstalacao) {
        abrir(daInstalacao)
        return
      }
      if (!(await carregarConviteGuardado())) return
      avisarConvitePendente()
      if (estado === 'autenticado' && !jaNoConvite) router.push('/convite')
    })()
  }, [estado, jaNoConvite])
  return null
}
