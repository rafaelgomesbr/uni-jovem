import { quemQuerAjudarPorArea } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { Icone } from '@/ui/Icone'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { usePode } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useQuemQuerAjudar, type PessoaInteressada } from './consultas'
import { ICONE_DO_GRUPO } from './TelaTenhoInteresse'

/** "1 pessoa quer ajudar", "4 pessoas querem ajudar". */
export function textoDeQuantasPessoas(n: number): string {
  return n === 1 ? '1 pessoa quer ajudar' : `${n} pessoas querem ajudar`
}

/**
 * Rota `/quem-quer-ajudar` (D85, só organizador e admin): cada área com quem marcou interesse
 * nela, a mais procurada primeiro, e os recados por pessoa. É de onde a liderança tira nomes
 * para chamar em "Quem vai".
 */
export function TelaQuemQuerAjudar() {
  const { comunidadeAtiva } = useSessao()
  const pode = usePode()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo="Quem quer ajudar">
        <SemComunidade oQue="quem quer ajudar" />
      </Tela>
    )
  }
  if (!pode('interesse', 'ler')) {
    return (
      <Tela pilha titulo="Quem quer ajudar">
        <EstadoVazio
          icone="cadeado"
          titulo="Só a liderança vê esta lista."
          descricao="Você pode marcar as suas áreas em Tenho interesse."
          acao={{
            titulo: 'Abrir Tenho interesse',
            aoPressionar: () => router.replace('/tenho-interesse'),
          }}
        />
      </Tela>
    )
  }
  return <ListaDeQuemQuerAjudar comunidadeId={comunidadeAtiva.id} />
}

function ListaDeQuemQuerAjudar({ comunidadeId }: { comunidadeId: string }) {
  const consulta = useQuemQuerAjudar(comunidadeId)
  const { cores } = useTema()
  if (consulta.isPending) {
    return (
      <Tela pilha titulo="Quem quer ajudar">
        <Esqueleto rotulo="Carregando quem quer ajudar">
          <View style={{ gap: ESPACO.e16 }}>
            <LinhaDeEsqueleto altura={88} />
            <LinhaDeEsqueleto altura={88} />
          </View>
        </Esqueleto>
      </Tela>
    )
  }
  if (!consulta.data) {
    return (
      <Tela pilha titulo="Quem quer ajudar">
        <AvisoDeFalha
          erro={consulta.error}
          titulo="Não deu para carregar a lista."
          mensagem="Confira a internet e tente de novo."
          aoTentarDeNovo={() => void consulta.refetch()}
        />
      </Tela>
    )
  }
  const pessoas = consulta.data
  if (pessoas.length === 0) {
    return (
      <Tela pilha titulo="Quem quer ajudar">
        <EstadoVazio
          icone="tenhoInteresse"
          titulo="Ninguém marcou interesse ainda."
          descricao="Quando alguém disser em que área quer servir, aparece aqui. Que tal começar marcando as suas?"
          acao={{ titulo: 'Marcar os meus', aoPressionar: () => router.push('/tenho-interesse') }}
        />
      </Tela>
    )
  }
  const porArea = quemQuerAjudarPorArea(pessoas)
  const comRecado = pessoas.filter((p) => p.observacao)
  return (
    <Tela pilha titulo="Quem quer ajudar">
      <CartaoDeVidro>
        <Texto variante="tituloCartao">{textoDeQuantasPessoas(pessoas.length)}</Texto>
        <Texto variante="corpo" cor="textoSuave">
          Cada área com quem marcou interesse nela. Na hora de montar a equipe, chame por aqui.
        </Texto>
      </CartaoDeVidro>

      {porArea.map(({ area, pessoas: daArea }) => (
        <View key={area.id} style={{ gap: ESPACO.e8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
            <Icone nome={ICONE_DO_GRUPO[area.grupo]} cor={cores.destaque} tamanho={22} />
            <Texto variante="secao" accessibilityRole="header" style={{ flex: 1 }}>
              {area.nome}
            </Texto>
            <Texto variante="apoio" cor="textoSuave">
              {daArea.length === 1 ? '1 pessoa' : `${daArea.length} pessoas`}
            </Texto>
          </View>
          <Cartao lista>
            <Lista>
              {daArea.map((p) => (
                <LinhaDaPessoa key={p.vinculoId} pessoa={p} />
              ))}
            </Lista>
          </Cartao>
        </View>
      ))}

      {comRecado.length > 0 ? (
        <View style={{ gap: ESPACO.e8 }}>
          <Texto variante="secao" accessibilityRole="header">
            Recados
          </Texto>
          <Cartao lista>
            <Lista>
              {comRecado.map((p) => (
                <LinhaDaPessoa key={p.vinculoId} pessoa={p} comRecado />
              ))}
            </Lista>
          </Cartao>
        </View>
      ) : null}
    </Tela>
  )
}

function LinhaDaPessoa({
  pessoa,
  comRecado = false,
}: {
  pessoa: PessoaInteressada
  comRecado?: boolean
}) {
  return (
    <LinhaDeLista
      titulo={pessoa.nome}
      avatar={{ nome: pessoa.nome, dados: pessoa.avatar }}
      {...(comRecado && pessoa.observacao
        ? { descricao: pessoa.observacao, linhasDaDescricao: 4 }
        : {})}
      semSeta
    />
  )
}
