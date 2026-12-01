import { router, useLocalSearchParams } from 'expo-router'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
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

const TITULO = paraTraduzir('Quem está sumido')

function SoDaLideranca() {
  const { t } = useIdioma()
  return (
    <Aviso tipo="alerta" titulo={t('Esta lista é da liderança')}>
      {t(
        'Quem está sumido aparece para a organização e para quem lidera um ministério. Se quiser saber de alguém, fale com quem organiza.',
      )}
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
  const { t } = useIdioma()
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
      <Tela pilha titulo={t(TITULO)}>
        <SemComunidade oQue="quem está sumido" />
      </Tela>
    )
  }
  if (!verSumidos) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <SoDaLideranca />
      </Tela>
    )
  }
  if (consulta.isPending || (ministerioId && ministerio.isPending)) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <Esqueleto rotulo={t('Carregando quem está sumido')}>
          <CartaoDeEsqueleto titulo />
          <CartaoDeEsqueleto />
        </Esqueleto>
      </Tela>
    )
  }
  const erro = consulta.error ?? (ministerioId ? ministerio.error : null)
  if (erro) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        {ehErroDaApi(consulta.error) && consulta.error.status === 403 ? (
          <SoDaLideranca />
        ) : ehIndisponivel(consulta.error) ? (
          <Aviso tipo="alerta" titulo={t('A lista ainda não está disponível')}>
            {t('Tente mais tarde.')}
          </Aviso>
        ) : (
          <ErroDaTela
            erro={erro}
            titulo={t('Não deu para carregar a lista')}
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
  const titulo = doMinisterio ? t('Quem está sumido no ministério') : t(TITULO)

  return (
    <Tela
      pilha
      titulo={titulo}
      descricao={
        doMinisterio
          ? t(
              'Ministério {{ministerio}}: quem faltou aos últimos {{total}} encontros. Vale uma mensagem ou uma ligação.',
              { ministerio: doMinisterio.nome, total: ENCONTROS_PARA_SUMIR },
            )
          : t('Quem faltou aos últimos {{total}} encontros. Vale uma mensagem ou uma ligação.', {
              total: ENCONTROS_PARA_SUMIR,
            })
      }
    >
      {encontrosConsiderados === 0 ? (
        <EstadoVazio
          icone="agenda"
          titulo={t('Ainda não dá para saber')}
          descricao={t('A lista aparece quando a presença é marcada nos encontros.')}
          acao={{
            titulo: t('Abrir a Agenda'),
            icone: 'agenda',
            aoPressionar: () => router.push('/agenda'),
          }}
        />
      ) : sumidas.length === 0 ? (
        <EstadoVazio
          icone="celebrar"
          titulo={t('Ninguém deixou de vir nos últimos encontros.')}
          descricao={t('Quem faltar a {{total}} encontros seguidos aparece aqui.', {
            total: ENCONTROS_PARA_SUMIR,
          })}
          acao={{
            titulo: t('Ver as pessoas'),
            icone: 'pessoas',
            aoPressionar: () => router.push('/pessoas'),
          }}
        />
      ) : (
        <>
          <Texto variante="apoio" cor="textoSuave">
            {t('{{n}} pessoa', { n: sumidas.length, plural: '{{n}} pessoas' })}
          </Texto>
          <CartaoDeVidro lista>
            <Lista>
              {sumidas.map((p) => {
                const descricao = textoDoSumido(p, fuso, new Date(), t)
                return (
                  <LinhaDeLista
                    key={p.vinculoId}
                    avatar={{ nome: p.nome }}
                    titulo={p.nome}
                    descricao={descricao}
                    linhasDaDescricao={3}
                    rotuloAcessivel={`${p.nome}. ${descricao}`}
                    dica={t('Abre a ficha da pessoa')}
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
