import { useMutation } from '@tanstack/react-query'
import { MODELOS_EMBUTIDOS } from '@uj/dominio'
import { router } from 'expo-router'
import { useState, type ReactNode } from 'react'

import { paraTraduzir, useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import { Botao } from '@/ui/Botao'
import { AvisoDeFalha } from '@/ui/Falha'
import { type AcaoDoMenu, depoisDeFechar, MenuDeAcoes } from '@/ui/FolhaNaTela'
import { mostrarToast } from '@/ui/Toast'

import { usePode } from '../comunidade/permissoes'
import { naComunidade, useInvalidarEventos, useModelos } from './consultas'
import { FolhaDoModelo, resumoDoModelo, type ModeloNaPrevia } from './PreviaDoModelo'

/**
 * Os nomes dos modelos do app (`MODELOS_EMBUTIDOS` de `@uj/dominio`), marcados para o extrator. As
 * etapas que o modelo cria continuam com os títulos em português (vêm do servidor).
 */
export const NOMES_DOS_MODELOS_DO_APP = [
  paraTraduzir('Encontro completo'),
  paraTraduzir('Reunião curta'),
  paraTraduzir('Só louvor'),
  paraTraduzir('Culto'),
] as const

/**
 * "Usar um modelo" (D81): o roteiro do encontro novo nasce vazio e a pessoa escolhe como montá-lo.
 * Esta é a segunda porta ("Começar do zero" é a primeira): uma lista com os modelos do app e, para
 * quem pode ler, os da comunidade. Tocar num modelo mostra as etapas dele (a prévia, D116); só
 * "Usar este modelo" monta o roteiro, e as etapas continuam todas editáveis. Quem cria modelos tem
 * "Criar um modelo" no fim da lista.
 */
export function useUsarModelo(evento: { id: string }, comunidadeId: string) {
  const { t } = useIdioma()
  const pode = usePode()
  const invalidar = useInvalidarEventos(comunidadeId)
  const [aberta, setAberta] = useState(false)
  const [vendo, setVendo] = useState<ModeloNaPrevia | null>(null)
  const [previaAberta, setPreviaAberta] = useState(false)
  const modelos = useModelos(comunidadeId, pode('modelo', 'ler') && aberta)
  const aplicar = useMutation({
    mutationFn: ({ chave }: { chave: string; nome: string }) =>
      api.post(`${naComunidade(comunidadeId)}/eventos/${evento.id}/etapas/modelo`, {
        modelo: chave,
      }),
    onSuccess: (_resposta, { nome }) => {
      mostrarToast({
        texto: t('Roteiro montado: {{nome}}. Ajuste as etapas como quiser.', { nome }),
      })
    },
    // Com sucesso ou não (409: o roteiro já tinha etapas), a tela mostra o que o servidor tem.
    onSettled: () => invalidar(evento.id),
  })

  function ver(modelo: ModeloNaPrevia) {
    setVendo(modelo)
    setPreviaAberta(true)
  }

  const todos: ModeloNaPrevia[] = [
    ...MODELOS_EMBUTIDOS.map((m) => ({
      chave: m.chave,
      nome: t(m.nome),
      etapas: m.etapas,
      daComunidade: false,
    })),
    ...(modelos.data?.daComunidade ?? []).map((m) => ({
      chave: m.id,
      nome: m.nome,
      descricao: m.descricao,
      etapas: m.etapas,
      daComunidade: true,
    })),
  ]
  const acoes: AcaoDoMenu[] = todos.map((m) => ({
    titulo: m.nome,
    icone: m.daComunidade ? 'modelo' : 'etapas',
    descricao: m.daComunidade
      ? t('Da comunidade. {{resumo}}', { resumo: resumoDoModelo(m.etapas, t) })
      : resumoDoModelo(m.etapas, t),
    navega: true,
    aoPressionar: () => ver(m),
  }))

  const folha: ReactNode = (
    <>
      <MenuDeAcoes
        aberto={aberta}
        titulo={t('Usar um modelo')}
        acoes={[
          ...acoes,
          pode('modelo', 'gerenciar') && {
            titulo: t('Criar um modelo'),
            icone: 'adicionar',
            descricao: t('Monte um roteiro para usar em vários encontros.'),
            navega: true,
            aoPressionar: () => router.push('/modelos/novo'),
          },
        ]}
        aoFechar={() => setAberta(false)}
      />
      <FolhaDoModelo
        modelo={vendo}
        aberta={previaAberta}
        aoFechar={() => setPreviaAberta(false)}
        aoUsar={(m) => {
          setPreviaAberta(false)
          aplicar.mutate({ chave: m.chave, nome: m.nome })
        }}
      >
        <Botao
          titulo={t('Ver outros modelos')}
          variante="secundario"
          tamanho="grande"
          larguraTotal
          aoPressionar={() => {
            setPreviaAberta(false)
            depoisDeFechar(() => setAberta(true))
          }}
        />
      </FolhaDoModelo>
      {aplicar.error ? (
        <AvisoDeFalha erro={aplicar.error} titulo={t('O roteiro não foi montado')} />
      ) : null}
    </>
  )

  return { abrir: () => setAberta(true), folha, montando: aplicar.isPending }
}
