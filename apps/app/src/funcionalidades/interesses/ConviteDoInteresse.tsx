import { areaDeInteresse, areasEmOrdem, type Idioma } from '@uj/dominio'
import { ALTURA, ESPACO, RAIO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Icone } from '@/ui/Icone'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { useMeusInteresses, useQuemQuerAjudar } from './consultas'
import { textoDeQuantasPessoas } from './TelaQuemQuerAjudar'

/** "Música: tocar, Cozinha e mais 2": as primeiras áreas marcadas, para caber numa linha. */
export function resumoDasAreas(
  ids: readonly string[],
  maximo = 2,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  const nomes = ids
    .map((id) => areaDeInteresse(id)?.nome)
    .filter((n): n is string => !!n)
    .map((n) => t(n))
  if (nomes.length <= maximo) return nomes.join(', ')
  const resto = nomes.length - maximo
  return t('{{nomes}} e mais {{n}}', { nomes: nomes.slice(0, maximo).join(', '), n: resto })
}

/**
 * O `areasEmFrase` de `@uj/dominio` no idioma do app (D102): "Cozinha, Música: tocar e
 * Recepção" e, passando de `maximo`, "... e mais 2". Na ordem do catálogo.
 */
export function areasEmFraseNoIdioma(
  ids: readonly string[],
  maximo = 3,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  const nomes = areasEmOrdem(ids).map((id) => t(areaDeInteresse(id)?.nome ?? id))
  if (nomes.length <= 1) return nomes[0] ?? ''
  if (nomes.length <= maximo) {
    return t('{{nomes}} e {{ultimo}}', {
      nomes: nomes.slice(0, -1).join(', '),
      ultimo: nomes.at(-1) ?? '',
    })
  }
  return t('{{nomes}} e mais {{n}}', {
    nomes: nomes.slice(0, maximo).join(', '),
    n: nomes.length - maximo,
  })
}

/**
 * O "Tenho interesse" no Início (D85). Quem ainda não marcou nada vê o convite, com cara de
 * convite ("Onde você quer servir?"); quem marcou vê uma linha com as áreas e "Mudar". Para a
 * liderança, a linha "N pessoas querem ajudar" leva à lista. Sem a rota na API (versão antiga) ou
 * sem rede, nada aparece: o Início não fica com um erro por causa disso.
 */
export function ConviteDoInteresse({
  comunidadeId,
  organiza,
}: {
  comunidadeId: string
  organiza: boolean
}) {
  const { cores } = useTema()
  const { t, idioma } = useIdioma()
  const meus = useMeusInteresses(comunidadeId)
  const todos = useQuemQuerAjudar(comunidadeId, organiza)
  if (!meus.data) return null
  const marcou = meus.data.areas.length > 0
  const quantos = todos.data?.pessoas.length ?? 0
  const novos = todos.data?.comAcompanhamento
    ? todos.data.pessoas.filter((p) => p.acompanhamento.estado === 'novo').length
    : 0
  const textoDaLista =
    novos > 0
      ? `${textoDeQuantasPessoas(quantos, idioma)}. ${t('{{n}} nova para ver', {
          n: novos,
          plural: '{{n}} novas para ver',
        })}`
      : textoDeQuantasPessoas(quantos, idioma)

  return (
    <View style={{ gap: ESPACO.e12 }}>
      {marcou ? (
        <Cartao
          aoPressionar={() => router.push('/tenho-interesse')}
          rotuloAcessivel={t('Você quer ajudar em: {{areas}}', {
            areas: resumoDasAreas(meus.data.areas, 99, idioma),
          })}
          dica={t('Abre Tenho interesse para mudar')}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
            <Icone nome="tenhoInteresse" cor={cores.destaque} tamanho={24} />
            <View style={{ flex: 1, minWidth: 0, gap: ESPACO.e4 }}>
              <Texto variante="apoio" cor="textoSuave">
                {t('Você quer ajudar em')}
              </Texto>
              <Texto variante="corpo" peso="medio">
                {resumoDasAreas(meus.data.areas, 2, idioma)}
              </Texto>
            </View>
            <Texto variante="apoio" peso="medio" style={{ color: cores.destaque }}>
              {t('Mudar')}
            </Texto>
          </View>
        </Cartao>
      ) : (
        <CartaoDeVidro>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
            <View
              style={{
                width: ALTURA.controle,
                height: ALTURA.controle,
                borderRadius: RAIO.pilula,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: cores.botaoTonal,
              }}
            >
              <Icone nome="tenhoInteresse" cor={cores.destaque} tamanho={26} />
            </View>
            <View style={{ flex: 1, minWidth: 0, gap: ESPACO.e4 }}>
              <Texto variante="tituloItem" accessibilityRole="header">
                {t('Onde você quer servir?')}
              </Texto>
              <Texto variante="apoio" cor="textoSuave">
                {t(
                  'Música, cozinha, Desbravadores, recepção... Marque o que você gosta de fazer e a liderança fica sabendo.',
                )}
              </Texto>
            </View>
          </View>
          <Botao
            titulo={t('Escolher áreas')}
            icone="tenhoInteresse"
            variante="secundario"
            aoPressionar={() => router.push('/tenho-interesse')}
          />
        </CartaoDeVidro>
      )}

      {organiza && quantos > 0 ? (
        <Cartao
          aoPressionar={() => router.push('/quem-quer-ajudar')}
          rotuloAcessivel={textoDaLista}
          dica={t('Abre a lista de quem quer ajudar')}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
            <Icone nome="pessoas" cor={cores.destaque} tamanho={24} />
            <Texto variante="corpo" peso="medio" style={{ flex: 1 }}>
              {textoDaLista}
            </Texto>
            <Icone nome="avancar" cor={cores.textoSuave} tamanho={20} />
          </View>
        </Cartao>
      ) : null}
    </View>
  )
}
