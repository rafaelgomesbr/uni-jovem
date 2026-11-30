import { router } from 'expo-router'

import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { ehRecusa, useFrequenciaDaPessoa } from './consultas'
import { diaDoEncontro, textoDaFrequencia } from './textos'

/**
 * A frequência de uma pessoa na ficha dela (F23): "Veio a 5 dos últimos 8 encontros. Última vez:
 * 12/11." e cada encontro com "Veio" ou "Faltou" em texto e ícone. Tocar abre o encontro. Quem
 * chama já decidiu que a pessoa pode ver; se a API recusar (403 ou 404), a seção some sem alarde.
 */
export function FrequenciaNaFicha({
  comunidadeId,
  vinculoId,
  ehVoce,
}: {
  comunidadeId: string
  vinculoId: string
  ehVoce: boolean
}) {
  const fuso = useFusoDaComunidade()
  const consulta = useFrequenciaDaPessoa(comunidadeId, vinculoId, true)
  const titulo = ehVoce ? 'Sua frequência' : 'Frequência'

  if (consulta.isPending) {
    return (
      <Esqueleto rotulo="Carregando a frequência">
        <CartaoDeEsqueleto titulo />
      </Esqueleto>
    )
  }
  if (consulta.error) {
    if (ehRecusa(consulta.error)) return null
    return (
      <AvisoDeFalha
        erro={consulta.error}
        titulo="Não deu para carregar a frequência"
        mensagem="Confira a internet e tente de novo."
        aoTentarDeNovo={() => void consulta.refetch()}
      />
    )
  }
  const f = consulta.data
  if (f.encontrosConsiderados === 0 || f.encontros.length === 0) {
    return (
      <Secao titulo={titulo}>
        <CartaoDeVidro>
          <Texto variante="corpo">
            A frequência aparece aqui quando a presença é marcada nos encontros.
          </Texto>
          <Botao
            titulo="Abrir a Agenda"
            icone="agenda"
            variante="secundario"
            tamanho="medio"
            aoPressionar={() => router.push('/agenda')}
          />
        </CartaoDeVidro>
      </Secao>
    )
  }
  const resumo = textoDaFrequencia(f, fuso)
  return (
    <Secao titulo={titulo}>
      <CartaoDeVidro>
        <Texto variante="corpo" peso="medio">
          {resumo}
        </Texto>
      </CartaoDeVidro>
      <CartaoDeVidro lista>
        <Lista>
          {f.encontros.map((e) => {
            const quando = diaDoEncontro(e.inicio, fuso)
            const situacao = e.presente ? 'Veio' : 'Faltou'
            return (
              <LinhaDeLista
                key={e.eventoId}
                icone={e.presente ? 'check' : 'fechar'}
                titulo={e.titulo}
                descricao={quando}
                extra={
                  <Chip
                    texto={situacao}
                    tom={e.presente ? 'sucesso' : 'neutro'}
                    icone={e.presente ? 'check' : 'fechar'}
                  />
                }
                rotuloAcessivel={`${e.titulo}, ${quando}. ${situacao}`}
                dica="Abre o encontro"
                aoPressionar={() =>
                  router.push({ pathname: '/evento/[eventoId]', params: { eventoId: e.eventoId } })
                }
              />
            )
          })}
        </Lista>
      </CartaoDeVidro>
    </Secao>
  )
}
