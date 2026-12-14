import { useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'

import { registrarAoEncerrarSessao } from '@/estado/aoEncerrarSessao'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import {
  agendarVersiculos,
  cancelarVersiculos,
  configurarApresentacao,
  tokenDoAparelho,
} from '@/servicos/notificacoesDoSistema'

import { escolhidoDaComunidade, useVersiculoDaComunidade } from '../versiculo/daComunidade'
import { fusoAtual, planejarVersiculos } from '../versiculo/plano'
import { usePreferenciasDaConta } from './consultas'
import { usePermissaoDoSistema } from './permissao'

// A preferência é da conta: ao sair, este aparelho para de mostrar o versículo dela.
registrarAoEncerrarSessao(() => cancelarVersiculos())

function diaLocal(d = new Date()): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

/**
 * Sem interface: mantém o aparelho em dia com a conta.
 * - Reagenda os próximos 30 versículos ao abrir o app, quando a preferência
 *   ou a permissão mudam, e ao voltar ao app com outro fuso ou em outro dia.
 * - Registra o token nativo de push na API quando há permissão, ao abrir e a
 *   cada volta ao app (o token pode mudar e o registro é idempotente).
 * Na web, as funções do sistema não fazem nada.
 */
export function AgendadorDoAparelho() {
  const preferencias = usePreferenciasDaConta()
  const permissao = usePermissaoDoSistema()
  // O título da notificação segue o idioma: trocar o idioma reagenda os versículos.
  const { idioma } = useIdioma()
  const [marca, setMarca] = useState(() => ({ fuso: fusoAtual(), dia: diaLocal() }))
  const enviando = useRef(false)
  const versiculo = preferencias.data?.versiculo
  // D138: o versículo que a liderança escolheu vai no lembrete; sem ele, o da lista pronta.
  const escolhido = escolhidoDaComunidade(useVersiculoDaComunidade())
  const textoEscolhido = escolhido?.texto ?? null
  const referenciaEscolhida = escolhido?.referencia ?? null

  useEffect(() => {
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return
      const agora = { fuso: fusoAtual(), dia: diaLocal() }
      setMarca((antes) => (antes.fuso === agora.fuso && antes.dia === agora.dia ? antes : agora))
    })
    return () => assinatura.remove()
  }, [])

  const ativo = versiculo?.ativo
  const hora = versiculo?.hora
  useEffect(() => {
    if (ativo === undefined || hora === undefined || permissao === null) return
    configurarApresentacao()
    const doLider =
      textoEscolhido && referenciaEscolhida
        ? { texto: textoEscolhido, referencia: referenciaEscolhida }
        : null
    agendarVersiculos(
      ativo ? planejarVersiculos(new Date(), hora, undefined, idioma, doLider) : [],
    ).catch(() => {
      // Falha do sistema ao agendar: tenta de novo na próxima abertura.
    })
  }, [ativo, hora, permissao, marca, idioma, textoEscolhido, referenciaEscolhida])

  // A cada abertura e a cada volta ao app (não só na primeira): se o envio falhou
  // sem rede, ou a API descartou o token, o aparelho volta a receber avisos sem
  // depender de fechar e abrir o app. O registro é idempotente.
  useEffect(() => {
    if (permissao !== 'concedida') return
    const enviar = () => {
      if (enviando.current) return
      enviando.current = true
      void (async () => {
        try {
          const t = await tokenDoAparelho()
          if (t) await api.put('/api/v1/eu/notificacoes/aparelho', t)
        } catch {
          // Sem rede agora: tenta de novo na próxima volta ao app.
        } finally {
          enviando.current = false
        }
      })()
    }
    enviar()
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'active') enviar()
    })
    return () => assinatura.remove()
  }, [permissao])

  return null
}
