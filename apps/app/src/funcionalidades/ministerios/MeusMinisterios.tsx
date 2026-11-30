import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { participacoesAtivas } from '@/servicos/contratoDasPontas'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'

import { usePode } from '../comunidade/permissoes'
import { useMinisterios } from './consultas'
import { seloDaMinhaFuncao } from './textos'

/**
 * "Meus ministérios" no Perfil (ADR 0010): onde a pessoa lidera e participa na comunidade ativa,
 * com o atalho para a página de cada um. Sem nenhum, uma linha leva à lista da igreja. Numa
 * igreja que ainda não tem ministérios, a lista estaria vazia: a organização ganha "Criar o primeiro
 * ministério" e, para os demais, a seção nem aparece.
 */
export function MeusMinisterios() {
  const { comunidadeAtiva } = useSessao()
  const cria = usePode()('ministerio', 'gerenciar')
  // Quem lidera vem primeiro: é o que pede ação.
  const meus = participacoesAtivas(comunidadeAtiva?.ministerios).sort((a, b) =>
    a.funcao === b.funcao ? a.nome.localeCompare(b.nome, 'pt-BR') : a.funcao === 'lider' ? -1 : 1,
  )
  // Só sem nenhum ministério dela: saber se a igreja tem algum para oferecer.
  const daIgreja = useMinisterios(comunidadeAtiva?.id ?? null, {
    ativo: !!comunidadeAtiva && meus.length === 0,
  })
  if (!comunidadeAtiva) return null
  const igrejaSemMinisterios = meus.length === 0 && daIgreja.data?.ministerios.length === 0
  if (igrejaSemMinisterios && !cria) return null
  return (
    <View style={{ gap: ESPACO.e8 }}>
      <Texto variante="secao" accessibilityRole="header">
        Meus ministérios
      </Texto>
      <Cartao lista>
        <Lista>
          {igrejaSemMinisterios ? (
            <LinhaDeLista
              icone="adicionar"
              titulo="Criar o primeiro ministério"
              descricao="A igreja ainda não tem ministérios, como Música e Recepção."
              linhasDaDescricao={3}
              dica="Abre o formulário de ministério novo"
              aoPressionar={() => router.push('/ministerios/novo')}
            />
          ) : meus.length === 0 ? (
            <LinhaDeLista
              icone="comunidade"
              titulo="Ver os ministérios da igreja"
              descricao="Você ainda não participa de nenhum. Escolha um e toque em Quero participar."
              linhasDaDescricao={3}
              dica="Abre a lista dos ministérios"
              aoPressionar={() => router.push('/ministerios')}
            />
          ) : (
            meus.map((m) => {
              const selo = seloDaMinhaFuncao(m.funcao)
              return (
                <LinhaDeLista
                  key={m.id}
                  icone="comunidade"
                  titulo={m.nome}
                  {...(selo
                    ? { extra: <Chip texto={selo.texto} tom={selo.tom} icone={selo.icone} /> }
                    : {})}
                  rotuloAcessivel={`${m.nome}. ${selo?.texto ?? ''}`}
                  dica="Abre o ministério"
                  aoPressionar={() =>
                    router.push({
                      pathname: '/ministerios/[ministerioId]',
                      params: { ministerioId: m.id },
                    })
                  }
                />
              )
            })
          )}
        </Lista>
      </Cartao>
    </View>
  )
}
