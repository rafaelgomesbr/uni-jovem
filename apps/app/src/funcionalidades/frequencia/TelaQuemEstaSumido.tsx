import { router, useLocalSearchParams } from 'expo-router'

import { useSessao } from '@/estado/sessao'
import { ENCONTROS_PARA_SUMIR } from '@/servicos/contratoDaFrequencia'
import { ehErroDaApi } from '@/servicos/erros'
import { parametro } from '@/utilidades/parametros'
import { Aviso } from '@/ui/Aviso'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { ErroDaTela } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { useMinisterio } from '../ministerios/consultas'
import { SemComunidade } from '../navegacao/SemComunidade'
import { ehIndisponivel, useFrequencia } from './consultas'
import { usePermissoesDaFrequencia } from './permissoes'
import { textoDoSumido } from './textos'

const TITULO = 'Quem está sumido'

function SoDaLideranca() {
  return (
    <Aviso tipo="alerta" titulo="Esta lista é da liderança">
      Quem está sumido aparece para a organização e para quem lidera um ministério. Se quiser saber
      de alguém, fale com quem organiza.
    </Aviso>
  )
}

/**
 * Rota `/quem-esta-sumido` (F23): quem faltou aos últimos 3 encontros, com a última vez que veio
 * e a ficha a um toque. A organização vê todos; o líder, os membros dos ministérios dele (a API
 * filtra). Com `?ministerio=<id>` (a página do ministério), só quem participa daquele ministério.
 * Sem ninguém sumido, o vazio diz isso com todas as letras.
 */
export function TelaQuemEstaSumido() {
  const { comunidadeAtiva } = useSessao()
  const { verSumidos } = usePermissoesDaFrequencia()
  const fuso = useFusoDaComunidade()
  const ministerioId = parametro(useLocalSearchParams<{ ministerio?: string }>().ministerio)
  const consulta = useFrequencia(comunidadeAtiva?.id ?? null, verSumidos)
  const ministerio = useMinisterio(
    verSumidos ? (comunidadeAtiva?.id ?? null) : null,
    ministerioId ?? null,
  )

  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={TITULO}>
        <SemComunidade oQue="quem está sumido" />
      </Tela>
    )
  }
  if (!verSumidos) {
    return (
      <Tela pilha titulo={TITULO}>
        <SoDaLideranca />
      </Tela>
    )
  }
  if (consulta.isPending || (ministerioId && ministerio.isPending)) {
    return (
      <Tela pilha titulo={TITULO}>
        <Esqueleto rotulo="Carregando quem está sumido">
          <CartaoDeEsqueleto titulo />
          <CartaoDeEsqueleto />
        </Esqueleto>
      </Tela>
    )
  }
  const erro = consulta.error ?? (ministerioId ? ministerio.error : null)
  if (erro) {
    return (
      <Tela pilha titulo={TITULO}>
        {ehErroDaApi(consulta.error) && consulta.error.status === 403 ? (
          <SoDaLideranca />
        ) : ehIndisponivel(consulta.error) ? (
          <Aviso tipo="alerta" titulo="A lista ainda não está disponível">
            Tente mais tarde.
          </Aviso>
        ) : (
          <ErroDaTela
            erro={erro}
            titulo="Não deu para carregar a lista"
            aoTentarDeNovo={() => {
              void consulta.refetch()
              if (ministerioId) void ministerio.refetch()
            }}
          />
        )}
      </Tela>
    )
  }

  const { encontrosConsiderados, pessoas } = consulta.data!
  // Do ministério: líderes e membros ativos dele (a página de onde a pessoa veio).
  const doMinisterio = ministerioId && ministerio.data ? ministerio.data : null
  const participantes = doMinisterio
    ? new Set([...doMinisterio.lideres, ...doMinisterio.membros].map((p) => p.vinculoId))
    : null
  const sumidas = pessoas
    .filter((p) => p.sumida && (!participantes || participantes.has(p.vinculoId)))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const titulo = doMinisterio ? 'Quem está sumido no ministério' : TITULO

  return (
    <Tela
      pilha
      titulo={titulo}
      descricao={`${doMinisterio ? `Ministério ${doMinisterio.nome}: quem faltou` : 'Quem faltou'} aos últimos ${ENCONTROS_PARA_SUMIR} encontros. Vale uma mensagem ou uma ligação.`}
    >
      {encontrosConsiderados === 0 ? (
        <EstadoVazio
          icone="agenda"
          titulo="Ainda não dá para saber"
          descricao="A lista aparece quando a presença é marcada nos encontros."
          acao={{
            titulo: 'Abrir a Agenda',
            icone: 'agenda',
            aoPressionar: () => router.push('/agenda'),
          }}
        />
      ) : sumidas.length === 0 ? (
        <EstadoVazio
          icone="celebrar"
          titulo="Ninguém deixou de vir nos últimos encontros."
          descricao={`Quem faltar a ${ENCONTROS_PARA_SUMIR} encontros seguidos aparece aqui.`}
          acao={{
            titulo: 'Ver as pessoas',
            icone: 'pessoas',
            aoPressionar: () => router.push('/pessoas'),
          }}
        />
      ) : (
        <>
          <Texto variante="apoio" cor="textoSuave">
            {sumidas.length === 1 ? '1 pessoa' : `${sumidas.length} pessoas`}
          </Texto>
          <CartaoDeVidro lista>
            <Lista>
              {sumidas.map((p) => {
                const descricao = textoDoSumido(p, fuso)
                return (
                  <LinhaDeLista
                    key={p.vinculoId}
                    avatar={{ nome: p.nome }}
                    titulo={p.nome}
                    descricao={descricao}
                    linhasDaDescricao={3}
                    rotuloAcessivel={`${p.nome}. ${descricao}`}
                    dica="Abre a ficha da pessoa"
                    aoPressionar={() =>
                      router.push({
                        pathname: '/membro/[vinculoId]',
                        params: { vinculoId: p.vinculoId },
                      })
                    }
                  />
                )
              })}
            </Lista>
          </CartaoDeVidro>
        </>
      )}
    </Tela>
  )
}
