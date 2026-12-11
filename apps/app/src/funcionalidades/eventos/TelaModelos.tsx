import { useMutation, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { ModeloDaComunidade } from '@/servicos/contratoDosEventos'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { depoisDeFechar } from '@/ui/FolhaNaTela'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'

import { usePode } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { naComunidade, useModelos } from './consultas'
import { FolhaDoModelo, resumoDoModelo, type ModeloNaPrevia } from './PreviaDoModelo'

const usar = (modelo: string) => router.push({ pathname: '/evento/novo', params: { modelo } })

/**
 * Rota `/modelos` (3.4.6): cartões lista com os modelos da comunidade (criados aqui, em "Criar um
 * modelo", ou a partir de um encontro, em "Salvar como modelo") e os do app. Tocar abre a prévia
 * com as etapas, "Usar este modelo" e, para quem gerencia um da comunidade, "Apagar modelo" (D116).
 */
export function TelaModelos() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const pode = usePode()
  return (
    <Tela
      pilha
      titulo={t('Modelos')}
      descricao={t(
        'Roteiros prontos para começar um encontro. Toque num modelo para ver as etapas.',
      )}
    >
      {!comunidadeAtiva ? (
        <SemComunidade oQue="os modelos" />
      ) : pode('modelo', 'ler') ? (
        <ModelosDaComunidade
          comunidadeId={comunidadeAtiva.id}
          gerencia={pode('modelo', 'gerenciar')}
        />
      ) : (
        <Aviso tipo="info" titulo={t('Só a organização usa os modelos')}>
          {t('Organizadores e administradores montam encontros a partir deles.')}
        </Aviso>
      )}
    </Tela>
  )
}

function ModelosDaComunidade({
  comunidadeId,
  gerencia,
}: {
  comunidadeId: string
  gerencia: boolean
}) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const modelos = useModelos(comunidadeId, true)
  const [vendo, setVendo] = useState<ModeloNaPrevia | null>(null)
  const [previaAberta, setPreviaAberta] = useState(false)
  const ver = (m: ModeloNaPrevia) => {
    setVendo(m)
    setPreviaAberta(true)
  }
  const apagar = useMutation({
    mutationFn: (m: ModeloDaComunidade) =>
      api.delete(`${naComunidade(comunidadeId)}/modelos/${m.id}`),
    onSuccess: async () => {
      mostrarToast({ texto: t('Modelo apagado.') })
      await consultas.invalidateQueries({ queryKey: CHAVES.modelos(comunidadeId) })
    },
  })

  async function pedirApagar(m: ModeloDaComunidade) {
    const ok = await confirmar({
      titulo: t('Apagar o modelo {{nome}}?', { nome: m.nome }),
      mensagem: t('Os encontros criados com ele continuam iguais. Só o modelo some.'),
      confirmar: t('Apagar modelo'),
      destrutivo: true,
    })
    if (ok) apagar.mutate(m)
  }

  if (modelos.isPending) {
    return (
      <Esqueleto rotulo={t('Carregando os modelos')}>
        <CartaoDeEsqueleto />
        <CartaoDeEsqueleto />
      </Esqueleto>
    )
  }
  if (modelos.error) {
    return <ErroDaTela erro={modelos.error} aoTentarDeNovo={() => void modelos.refetch()} />
  }
  const { embutidos, daComunidade } = modelos.data
  const proprio = daComunidade.find((m) => m.id === vendo?.chave) ?? null
  return (
    <>
      {apagar.error ? (
        <AvisoDeFalha erro={apagar.error} titulo={t('O modelo não foi apagado')} />
      ) : null}
      {gerencia ? (
        <Botao
          titulo={t('Criar um modelo')}
          icone="adicionar"
          tamanho="grande"
          larguraTotal
          aoPressionar={() => router.push('/modelos/novo')}
        />
      ) : null}
      <Secao titulo={t('Da comunidade')}>
        {daComunidade.length === 0 ? (
          <EstadoVazio
            icone="modelo"
            titulo={t('Nenhum modelo próprio')}
            descricao={
              gerencia
                ? t(
                    'Crie um aqui em cima, ou abra um encontro que deu certo e use Salvar como modelo.',
                  )
                : t('Quando a organização criar um modelo, ele aparece aqui.')
            }
          />
        ) : (
          <CartaoDeVidro lista>
            <Lista>
              {daComunidade.map((m) => (
                <LinhaDeLista
                  key={m.id}
                  icone="modelo"
                  titulo={m.nome}
                  descricao={[m.categoria, resumoDoModelo(m.etapas, t)].join(' · ')}
                  dica={t('Mostra as etapas do modelo.')}
                  aoPressionar={() =>
                    ver({
                      chave: m.id,
                      nome: m.nome,
                      descricao: m.descricao,
                      etapas: m.etapas,
                      daComunidade: true,
                    })
                  }
                />
              ))}
            </Lista>
          </CartaoDeVidro>
        )}
      </Secao>
      <Secao titulo={t('Do app')}>
        <CartaoDeVidro lista>
          <Lista>
            {embutidos.map((m) => (
              <LinhaDeLista
                key={m.chave}
                icone="modelo"
                titulo={t(m.nome)}
                descricao={resumoDoModelo(m.etapas, t)}
                dica={t('Mostra as etapas do modelo.')}
                aoPressionar={() =>
                  ver({
                    chave: m.chave,
                    nome: t(m.nome),
                    etapas: m.etapas,
                    daComunidade: false,
                  })
                }
              />
            ))}
          </Lista>
        </CartaoDeVidro>
      </Secao>
      <FolhaDoModelo
        modelo={vendo}
        aberta={previaAberta}
        aoFechar={() => setPreviaAberta(false)}
        aoUsar={(m) => {
          setPreviaAberta(false)
          depoisDeFechar(() => usar(m.chave))
        }}
      >
        {gerencia && proprio ? (
          <Botao
            titulo={t('Apagar modelo')}
            variante="destrutivo"
            tamanho="grande"
            larguraTotal
            aoPressionar={() => {
              setPreviaAberta(false)
              depoisDeFechar(() => void pedirApagar(proprio))
            }}
          />
        ) : null}
      </FolhaDoModelo>
    </>
  )
}
