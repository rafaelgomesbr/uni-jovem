import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'

import { seloDaMinhaFuncao } from './textos'

/**
 * "Meus ministérios" no Perfil (ADR 0010): onde a pessoa lidera e participa na comunidade ativa,
 * com o atalho para a página de cada um. Sem nenhum, uma linha leva à lista da igreja.
 */
export function MeusMinisterios() {
  const { comunidadeAtiva } = useSessao()
  if (!comunidadeAtiva) return null
  // Quem lidera vem primeiro: é o que pede ação.
  const meus = [...(comunidadeAtiva.ministerios ?? [])].sort((a, b) =>
    a.funcao === b.funcao ? a.nome.localeCompare(b.nome, 'pt-BR') : a.funcao === 'lider' ? -1 : 1,
  )
  return (
    <View style={{ gap: ESPACO.e8 }}>
      <Texto variante="secao" accessibilityRole="header">
        Meus ministérios
      </Texto>
      <Cartao lista>
        <Lista>
          {meus.length === 0 ? (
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
