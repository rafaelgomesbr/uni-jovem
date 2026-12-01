/**
 * "Sua versão" × "versão do servidor" de uma operação em conflito, em texto
 * humano. A pessoa escolhe; nada é decidido em silêncio (ADR 0005).
 */
import { paraTraduzir, traduzirAgora, type Traduzir } from '@/i18n'
import type { RetratoAoVivo } from '@/servicos/contratoDosEventos'

import { NOME_DA_SITUACAO } from '../aoVivo/tempo'
import { quandoNoAparelho } from './formatos'
import type { ComandoOffline, OperacaoNaFila } from './tipos'
import { retratoLocal } from './vistaLocal'

/** Em português (a chave): traduza onde mostra, com `t(ROTULO_DO_COMANDO[comando])`. */
export const ROTULO_DO_COMANDO: Readonly<Record<ComandoOffline, string>> = {
  iniciar: paraTraduzir('Iniciar'),
  avancar: paraTraduzir('Avançar etapa'),
  voltar: paraTraduzir('Voltar etapa'),
  ir_para: paraTraduzir('Ir para uma etapa'),
  pausar: paraTraduzir('Pausar'),
  retomar: paraTraduzir('Retomar'),
  encerrar: paraTraduzir('Encerrar'),
}

function ehRetrato(v: unknown): v is RetratoAoVivo {
  return !!v && typeof v === 'object' && 'situacao' in v && 'etapas' in v
}

function resumoDoAndamento(r: RetratoAoVivo, t: Traduzir): string[] {
  const atual = r.etapas.find((e) => e.situacao === 'atual')
  const concluidas = r.etapas.filter((e) => e.situacao === 'concluida').length
  return [
    t('Situação: {{situacao}}', { situacao: t(NOME_DA_SITUACAO[r.situacao]) }),
    atual ? t('Etapa atual: {{etapa}}', { etapa: atual.titulo }) : null,
    t('{{n}} de {{total}} etapas concluídas', { n: concluidas, total: r.etapas.length }),
    r.condutor?.nome ? t('Conduzido por {{nome}}', { nome: r.condutor.nome }) : null,
  ].filter((l): l is string => l !== null)
}

export function suaVersao(op: OperacaoNaFila, t: Traduzir = traduzirAgora): string[] {
  const quando = t('Feita em {{quando}}', { quando: quandoNoAparelho(op.criadaEm) })
  switch (op.tipo) {
    case 'tarefa.concluir':
      return [op.dados.concluida ? t('Concluir a tarefa') : t('Reabrir a tarefa'), quando]
    case 'checklist.marcar':
      return [op.dados.marcado ? t('Marcar o item') : t('Desmarcar o item'), quando]
    case 'ao_vivo.proposta': {
      const linhas = op.dados.comandos.map((c) =>
        t('{{comando}} às {{quando}}', {
          comando: t(ROTULO_DO_COMANDO[c.comando]),
          quando: quandoNoAparelho(c.ocorridoEm),
        }),
      )
      const base = op.contexto.baseAoVivo
      return base
        ? [...linhas, ...resumoDoAndamento(retratoLocal(base, op.dados.comandos, new Date()), t)]
        : linhas
    }
    case 'presenca.registrar':
      return [
        op.contexto.nome ? t('Presença de {{nome}}', { nome: op.contexto.nome }) : t('Presença'),
        quando,
      ]
    case 'inscricao.intencao':
      return [t('Intenção de inscrição'), quando]
  }
}

export function versaoDoServidor(op: OperacaoNaFila, t: Traduzir = traduzirAgora): string[] {
  const s = op.estadoDoServidor
  if (ehRetrato(s)) return resumoDoAndamento(s, t)
  if (s && typeof s === 'object') {
    const marca =
      (s as { concluida_em?: string | null }).concluida_em ??
      (s as { marcado_em?: string | null }).marcado_em
    if (marca) {
      return [t('Concluído em {{quando}} por outra pessoa', { quando: quandoNoAparelho(marca) })]
    }
    if (marca === null) return [t('Aberto no servidor')]
  }
  // A mensagem guardada é a da API (ou a do app), em português: a tradução vem do catálogo.
  return [op.mensagem ? t(op.mensagem) : t('O servidor tem outra versão.')]
}
