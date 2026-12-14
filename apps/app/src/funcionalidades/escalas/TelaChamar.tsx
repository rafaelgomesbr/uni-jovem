import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { CartaoDeEsqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { ErroDaTela } from '@/ui/Falha'
import { Lista } from '@/ui/LinhaDeLista'
import { Tela } from '@/ui/Tela'
import { hojeNoFuso, instanteDeDataEHora } from '@/utilidades/datas'
import { parametro } from '@/utilidades/parametros'

import { useFusoDaComunidade, useMembros } from '../comunidade/consultas'
import { usePode } from '../comunidade/permissoes'
import { useEventosNoPeriodo } from '../eventos/consultas'
import { LinhaDoEvento } from '../eventos/LinhaDoEvento'
import { SemComunidade } from '../navegacao/SemComunidade'

/**
 * Rota `/chamar` (D126): "Chamar alguém para servir", do botão Novo. Primeiro a pessoa escolhe
 * em qual encontro já marcado; a escala dele abre a seguir. Só aparecem os encontros em que ela
 * pode montar a escala (a organização, ou quem lidera o ministério do encontro).
 */
export function TelaChamar() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  // "Chamar para servir" da tela da pessoa (D135): a escala abre com ela marcada.
  const pessoa = parametro(useLocalSearchParams<{ pessoa?: string }>().pessoa)
  const membros = useMembros(pessoa ? (comunidadeAtiva?.id ?? null) : null)
  const nome = membros.data?.find((m) => m.vinculoId === pessoa)?.nome ?? null
  const pode = usePode()
  const fuso = useFusoDaComunidade()
  // A hora de abrir a tela: o encontro que já acabou não entra (sem relógio correndo aqui).
  const [agora] = useState(() => Date.now())
  const proximos = useEventosNoPeriodo(
    comunidadeAtiva?.id ?? null,
    instanteDeDataEHora(hojeNoFuso(fuso), '00:00', fuso),
    null,
  )
  if (!comunidadeAtiva) return <SemComunidade />
  const meus = (proximos.data ?? []).filter(
    (e) =>
      e.status !== 'cancelado' &&
      new Date(e.inicio).getTime() + e.duracaoMin * 60_000 > agora &&
      pode('escala', 'atribuir', { proprio: false, ministerioId: e.ministerio?.id ?? null }),
  )
  return (
    <Tela
      pilha
      titulo={t('Em qual encontro?')}
      descricao={
        nome
          ? t('Escolha o encontro. A escala dele abre com {{nome}} já marcada.', { nome })
          : t('Escolha o encontro. A escala dele abre e você chama quem vai servir.')
      }
    >
      {proximos.isPending ? (
        <CartaoDeEsqueleto />
      ) : proximos.isError ? (
        <ErroDaTela
          erro={proximos.error}
          oQue={t('os encontros')}
          aoTentarDeNovo={() => void proximos.refetch()}
        />
      ) : meus.length ? (
        <Lista>
          {meus.map((e) => (
            <LinhaDoEvento
              key={e.id}
              evento={e}
              fuso={e.fuso}
              aoPressionar={() =>
                router.push({
                  pathname: '/evento/[eventoId]/escala',
                  params: pessoa ? { eventoId: e.id, pessoa } : { eventoId: e.id },
                })
              }
            />
          ))}
        </Lista>
      ) : (
        <EstadoVazio
          icone="agenda"
          titulo={t('Nenhum encontro marcado')}
          descricao={t('Marque o encontro primeiro. Depois é só chamar quem vai servir.')}
          acao={{
            titulo: t('Marcar um encontro'),
            aoPressionar: () => router.push('/evento/novo'),
          }}
        />
      )}
    </Tela>
  )
}
