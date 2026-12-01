import type { Paleta } from '@uj/tokens'
import { router } from 'expo-router'

import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { NomeDoIcone } from '@/ui/Icone'
import { IndicadorDeConexao } from '@/ui/IndicadorDeConexao'
import { StatusDoCabecalho } from '@/ui/StatusDoCabecalho'
import { useAnunciar } from '@/ui/useAnunciar'

import { horaNoAparelho } from './formatos'
import { useOffline, type Offline } from './ProvedorOffline'

export interface SinalDaSincronizacao {
  /** Até 22 caracteres: cabe na linha da pílula (seção 2.12.15). */
  texto: string
  /** O que o leitor de tela ouve, com o detalhe que não cabe no texto. */
  falado: string
  icone: NomeDoIcone
  cor: keyof Paleta
  tentarDeNovo: boolean
}

type Entrada = Pick<
  Offline,
  | 'online'
  | 'fase'
  | 'pendentes'
  | 'rejeitadas'
  | 'conflitos'
  | 'ultimaSincronizacao'
  | 'temParticao'
>

/**
 * O que o status diz, em ordem de urgência (tabela da 2.12.15). Sempre texto
 * e ícone: a cor só reforça. Só aparece com pendência, conflito, falha ou sem
 * conexão (D57); com tudo enviado, `null`.
 */
export function sinalDaSincronizacao(
  o: Entrada,
  t: Traduzir = traduzirAgora,
): SinalDaSincronizacao | null {
  const pendentes = t('{{n}} alteração pendente', {
    n: o.pendentes,
    plural: '{{n}} alterações pendentes',
  })
  if (!o.online) {
    return {
      texto: t('Sem conexão'),
      falado: o.pendentes
        ? t('Sem conexão. {{pendentes}}', { pendentes })
        : o.ultimaSincronizacao
          ? t('Sem conexão. Sincronizado às {{hora}}', {
              hora: horaNoAparelho(o.ultimaSincronizacao),
            })
          : t('Sem conexão'),
      icone: 'semConexao',
      cor: 'alerta',
      tentarDeNovo: false,
    }
  }
  // Sincronizando só aparece quando há o que enviar: a atualização de rotina fica quieta.
  if (o.fase === 'sincronizando' && o.pendentes) {
    return {
      texto: t('Sincronizando'),
      falado: t('Sincronizando'),
      icone: 'sincronizar',
      cor: 'destaque',
      tentarDeNovo: false,
    }
  }
  if (o.conflitos) {
    return {
      texto: t('{{n}} conflito', { n: o.conflitos, plural: '{{n}} conflitos' }),
      falado: t('{{n}} conflito a resolver', {
        n: o.conflitos,
        plural: '{{n}} conflitos a resolver',
      }),
      icone: 'erro',
      cor: 'alerta',
      tentarDeNovo: false,
    }
  }
  if (o.fase === 'falha') {
    return {
      texto: t('Falha. Tentar de novo'),
      falado: t('A sincronização falhou. Tentar de novo'),
      icone: 'erro',
      cor: 'erro',
      tentarDeNovo: true,
    }
  }
  if (o.rejeitadas) {
    return {
      texto: t('{{n}} recusada', { n: o.rejeitadas, plural: '{{n}} recusadas' }),
      falado: t('{{n}} alteração recusada', {
        n: o.rejeitadas,
        plural: '{{n}} alterações recusadas',
      }),
      icone: 'erro',
      cor: 'alerta',
      tentarDeNovo: false,
    }
  }
  if (o.pendentes) {
    return {
      texto: t('{{n}} pendente', { n: o.pendentes, plural: '{{n}} pendentes' }),
      falado: pendentes,
      icone: 'relogio',
      cor: 'alerta',
      tentarDeNovo: false,
    }
  }
  // Tudo enviado: nada a dizer (D57). "Sincronizado" não diz nada a quem não sabe o que é.
  return null
}

/**
 * Status da sincronização na linha da pílula (sem conexão, pendentes,
 * enviando, falha e conflitos). O toque abre Uso sem internet;
 * na falha, tenta de novo. Na web (sem modo offline), só o "Sem conexão".
 */
export function IndicadorDeSincronizacao() {
  const { t } = useIdioma()
  const offline = useOffline()
  const online = offline.online
  const disponivel = offline.disponivel

  // O status visual não é anunciado sozinho: avisa o leitor de tela quando a rede cai.
  // Sem modo offline, quem anuncia é o `IndicadorDeConexao` (um aviso só).
  useAnunciar(!online && disponivel ? t('Sem conexão com a internet') : null)

  if (!offline.disponivel) return <IndicadorDeConexao />
  const sinal = sinalDaSincronizacao(offline, t)
  if (!sinal) return null

  return (
    <StatusDoCabecalho
      icone={sinal.icone}
      cor={sinal.cor}
      texto={sinal.texto}
      rotulo={
        sinal.tentarDeNovo
          ? sinal.falado
          : t('{{situacao}}. Abrir Uso sem internet.', { situacao: sinal.falado })
      }
      aoPressionar={
        sinal.tentarDeNovo
          ? () => void offline.sincronizarAgora()
          : () => router.push('/pendencias')
      }
    />
  )
}
