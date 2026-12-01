import { router } from 'expo-router'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { MenuDeAcoes } from '@/ui/FolhaNaTela'
import type { DataLocal } from '@/utilidades/datas'

import { dataCurtaDoEncontro } from '../agenda/semanas'
import { usePodeEmAlgumMinisterio } from '../comunidade/permissoes'
import { useAnterioresParaCopiar } from './consultas'

/**
 * Folha "Novo encontro" (D69, seção 3.3, D81): "Em branco" (recomendado: o encontro nasce sem
 * roteiro e a pessoa monta as etapas do jeito dela), "A partir de um modelo" e, por último, "Igual
 * ao último encontro" (leva à conferência da cópia). Copiar é um atalho que a pessoa escolhe, nunca
 * o padrão. Sem encontro realizado para copiar, a cópia continua à vista, desabilitada com o motivo
 * escrito: a pessoa sabe por que não pode, em vez de achar que o app não tem o recurso. Com a data
 * de um dia do calendário (`data`), as demais opções já nascem nela.
 */
export function FolhaNovaProgramacao({
  aberta,
  aoFechar,
  data,
}: {
  aberta: boolean
  aoFechar: () => void
  /** O dia já escolhido (Agenda). Sem ele, a pessoa escolhe o dia no calendário. */
  data?: DataLocal
}) {
  const { t, idioma } = useIdioma()
  // Modelos de roteiro: a organização e quem lidera um ministério.
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const { comunidadeAtiva } = useSessao()
  const comData = data ? { data } : {}
  const anteriores = useAnterioresParaCopiar(comunidadeAtiva?.id ?? null, aberta)
  const ultimo = anteriores.data?.opcoes[0] ?? null
  const semAnterior = anteriores.isSuccess && anteriores.data.opcoes.length === 0

  return (
    <MenuDeAcoes
      aberto={aberta}
      titulo={t('Novo encontro')}
      aoFechar={aoFechar}
      acoes={[
        {
          titulo: t('Em branco'),
          icone: 'adicionar',
          descricao: t('Você monta o roteiro do dia do seu jeito'),
          chip: t('Recomendado'),
          navega: true,
          aoPressionar: () =>
            router.push(data ? { pathname: '/evento/novo', params: { data } } : '/evento/novo'),
        },
        podeEmAlgum('modelo', 'ler') && {
          titulo: t('A partir de um modelo'),
          icone: 'duplicar',
          descricao: t('Escolha um formato pronto para o roteiro'),
          navega: true,
          aoPressionar: () =>
            router.push({ pathname: '/evento/novo', params: { modelo: 'escolher', ...comData } }),
        },
        {
          titulo: t('Igual ao último encontro'),
          icone: 'copiar',
          descricao: ultimo
            ? t('{{titulo}}, {{data}}: o roteiro e a equipe já vêm', {
                titulo: ultimo.titulo,
                data: dataCurtaDoEncontro(ultimo.inicio, ultimo.fuso, idioma),
              })
            : t('Copia o roteiro e a equipe, numa data nova'),
          motivo: semAnterior ? t('Ainda não há um encontro realizado para copiar.') : null,
          navega: true,
          aoPressionar: () => router.push('/evento/igual-ao-ultimo'),
        },
      ]}
    />
  )
}
