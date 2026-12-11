import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useEffect, useRef, type ReactNode } from 'react'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, traduzirAgora, useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import { ehErroDaApi } from '@/servicos/erros'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Tela } from '@/ui/Tela'
import { mostrarToast } from '@/ui/Toast'

import { naComunidade, useEvento } from './consultas'

export const TITULO_DE_ENCONTRO_DE_FORA = paraTraduzir(
  'Não encontramos este encontro nas suas comunidades',
)
export const TEXTO_DE_ENCONTRO_DE_FORA = paraTraduzir(
  'Ele pode ser só para um ministério, ser de uma comunidade da qual você não faz parte ou ter sido removido. Fale com quem mandou o link.',
)

/** A frase depois da troca: a pessoa precisa saber que o app mudou de comunidade sozinho. */
export function fraseDaTroca(comunidade: string): string {
  return traduzirAgora('Este encontro é da {{comunidade}}. O app passou para essa comunidade.', {
    comunidade,
  })
}

/** "Não achou" nesta comunidade: o encontro é de outra (ou não existe). */
const naoAchou = (erro: unknown) =>
  ehErroDaApi(erro) && (erro.status === 404 || erro.status === 403)

/**
 * Encontro aberto por link (`/app/evento/:id`, ADR 0012): o link não diz de qual comunidade ele
 * é. Na comunidade ativa, segue como sempre (a mesma consulta do detalhe, sem pedido a mais). Se
 * nela o encontro não existe, procura nas outras comunidades da pessoa, uma de cada vez, e troca
 * para a primeira que o tem. Em nenhuma: uma frase humana e o caminho do Início. Sem sessão, o
 * guarda do app já guardou o endereço e volta a ele depois de entrar.
 */
export function EncontroPorLink({
  comunidadeId,
  eventoId,
  children,
}: {
  comunidadeId: string
  eventoId: string
  children: ReactNode
}) {
  const { comunidades, trocarComunidade } = useSessao()
  const { t } = useIdioma()
  const naAtiva = useEvento(comunidadeId, eventoId)
  const procurar = naAtiva.isError && naoAchou(naAtiva.error)
  const outras = comunidades.map((c) => c.id).filter((id) => id !== comunidadeId)

  const busca = useQuery({
    queryKey: ['encontro-por-link', eventoId, comunidadeId, outras.join(',')],
    queryFn: async () => {
      for (const id of outras) {
        try {
          await api.get(`${naComunidade(id)}/eventos/${eventoId}`)
          return id
        } catch (erro) {
          if (!naoAchou(erro)) throw erro
        }
      }
      return null
    },
    enabled: procurar,
    retry: false,
    staleTime: Infinity,
  })

  const achada = busca.data ?? null
  const trocada = useRef<string | null>(null)
  // A navegação mora na sessão: trocar a comunidade ativa remonta o encontro na comunidade certa.
  // Uma troca por comunidade achada (a função da sessão muda a cada render).
  const nomeDaAchada = comunidades.find((c) => c.id === achada)?.nome ?? null
  useEffect(() => {
    if (!achada || trocada.current === achada) return
    trocada.current = achada
    void (async () => {
      await trocarComunidade(achada)
      // Trocar sem dizer deixaria a pessoa achando que está na igreja de antes.
      if (nomeDaAchada) mostrarToast({ texto: fraseDaTroca(nomeDaAchada) })
    })()
  }, [achada, trocarComunidade, nomeDaAchada])

  if (!procurar) return <>{children}</>
  if (busca.isPending || achada) {
    return (
      <Tela pilha>
        <Esqueleto rotulo={t('Procurando o encontro')}>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      </Tela>
    )
  }
  // Erro de rede na busca: o detalhe já sabe dizer "sem internet" e oferecer "Tentar de novo".
  if (busca.isError) return <>{children}</>
  return (
    <Tela pilha>
      <EstadoVazio
        icone="agenda"
        titulo={t(TITULO_DE_ENCONTRO_DE_FORA)}
        descricao={t(TEXTO_DE_ENCONTRO_DE_FORA)}
        telaInteira
        acao={{ titulo: t('Ir para o Início'), aoPressionar: () => router.replace('/') }}
      />
    </Tela>
  )
}
