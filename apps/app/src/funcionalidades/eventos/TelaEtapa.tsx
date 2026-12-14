import { Redirect, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { ErroDaTela } from '@/ui/Falha'
import { Lista } from '@/ui/LinhaDeLista'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { parametro } from '@/utilidades/parametros'

import { NoEncontro, usePode } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useEvento } from './consultas'
import { AVISO_DE_RASCUNHO, FolhaDeConvocar, useTirarDaConvocacao } from './Convocacao'
import { useConvocadosEmEspera, useRemovidasEmEspera } from './convocadosOtimistas'
import { montarQuemVai, type PessoaNaLista } from './listaDeQuemVai'
import { EQUIPE_GERAL, LinhaDaPessoaNaEquipe } from './QuemVai'
import { NOVA_ETAPA } from './TelaMudarORoteiro'
import { UmaEtapa } from './TelaUmaEtapa'

export { EQUIPE_GERAL }

/**
 * Rota `/evento/[eventoId]/etapa/[etapaId]`: "Uma etapa" da versão C (D131), aberta de "Mudar o
 * roteiro" (`etapaId = nova` põe uma etapa no fim). Com `etapaId = geral` a rota segue sendo a
 * equipe do encontro inteiro (quem ajuda sem ser de uma etapa).
 */
export function TelaEtapa() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const params = useLocalSearchParams<{ eventoId: string; etapaId: string }>()
  const eventoId = parametro(params.eventoId)
  const etapaId = parametro(params.etapaId)
  const evento = useEvento(comunidadeAtiva?.id ?? null, eventoId)

  if (!comunidadeAtiva || !eventoId || !etapaId) {
    return (
      <Tela pilha>
        <SemComunidade oQue="o encontro" />
      </Tela>
    )
  }
  if (evento.isPending) {
    return (
      <Tela pilha>
        <Esqueleto rotulo={t('Carregando a equipe')}>
          <CartaoDeEsqueleto titulo />
          <CartaoDeEsqueleto />
        </Esqueleto>
      </Tela>
    )
  }
  if (evento.error) {
    return (
      <Tela pilha>
        <ErroDaTela erro={evento.error} aoTentarDeNovo={() => void evento.refetch()} />
      </Tela>
    )
  }
  if (etapaId !== EQUIPE_GERAL) {
    // "Uma etapa" da versão C (D131), ou uma etapa nova; etapa que não existe mais volta ao roteiro.
    const etapa = evento.data.etapas.find((e) => e.id === etapaId) ?? null
    if (etapaId !== NOVA_ETAPA && !etapa) {
      return <Redirect href={{ pathname: '/evento/[eventoId]/roteiro', params: { eventoId } }} />
    }
    return (
      <NoEncontro evento={evento.data}>
        <UmaEtapa evento={evento.data} etapa={etapa} comunidadeId={comunidadeAtiva.id} />
      </NoEncontro>
    )
  }
  return (
    <Tela
      pilha
      titulo={t('Para o encontro inteiro')}
      descricao={t('Equipe de {{titulo}}', { titulo: evento.data.titulo })}
    >
      <NoEncontro evento={evento.data}>
        <Equipe evento={evento.data} comunidadeId={comunidadeAtiva.id} />
      </NoEncontro>
    </Tela>
  )
}

function Equipe({ evento, comunidadeId }: { evento: DetalheDoEvento; comunidadeId: string }) {
  const { t, idioma } = useIdioma()
  const pode = usePode()
  const [convocando, setConvocando] = useState(false)
  const tirar = useTirarDaConvocacao(evento, comunidadeId)
  const emEspera = useConvocadosEmEspera(evento.id)
  const removidas = useRemovidasEmEspera()
  const atribuir = pode('escala', 'atribuir')
  const doEncontro = [
    ...evento.atribuicoes
      .filter((a) => !removidas.has(a.id))
      .map((a) => ({ ...a, emEspera: false })),
    ...emEspera.map((c) => ({
      id: c.chave,
      etapaId: c.etapaId,
      vinculoId: c.vinculoId,
      funcao: c.funcao,
      estado: 'pendente' as const,
      nome: c.nome,
      emEspera: true,
    })),
  ].filter((a) => a.etapaId === null)
  // Uma linha por pessoa, com todos os papéis dela.
  const { banda, equipe } = montarQuemVai(doEncontro, evento.etapas, idioma)
  const pessoas: PessoaNaLista[] = [...banda, ...equipe]

  const convocar = atribuir ? (
    <Botao
      titulo={t('Chamar alguém')}
      icone="adicionar"
      variante="terciario"
      alinhado
      aoPressionar={() => setConvocando(true)}
    />
  ) : undefined

  return (
    <>
      {atribuir && evento.status === 'rascunho' ? (
        <Aviso tipo="info">{t(AVISO_DE_RASCUNHO)}</Aviso>
      ) : null}
      {pessoas.length ? (
        <Cartao sobrancelha={t('Escala')} lista {...(convocar ? { acoes: convocar } : {})}>
          <Lista>
            {pessoas.map((p) => (
              <LinhaDaPessoaNaEquipe
                key={p.vinculoId}
                pessoa={p}
                aoTirar={atribuir ? (papeis) => tirar(p, papeis) : undefined}
              />
            ))}
          </Lista>
        </Cartao>
      ) : (
        <Cartao sobrancelha={t('Escala')} {...(convocar ? { acoes: convocar } : {})}>
          <Texto variante="corpo" cor="textoSuave">
            {t('Ninguém na escala ainda.')}
          </Texto>
        </Cartao>
      )}
      {atribuir ? (
        <FolhaDeConvocar
          evento={evento}
          etapa={null}
          comunidadeId={comunidadeId}
          aberta={convocando}
          aoFechar={() => setConvocando(false)}
        />
      ) : null}
    </>
  )
}
