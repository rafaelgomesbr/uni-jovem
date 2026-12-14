import { NOME_DO_PAPEL, type Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import type { UseQueryResult } from '@tanstack/react-query'
import { router } from 'expo-router'
import { View } from 'react-native'

import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import type { Membro } from '@/servicos/contrato'
import { participacoesAtivas } from '@/servicos/contratoDasPontas'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'
import { nomesDosMeses } from '@/utilidades/datas'
import { formatarData } from '@/utilidades/formatos'

import { juntarNomes } from '../eventos/respostas'
import { useFusoDaComunidade, type PerfilDaPessoa } from './consultas'
import { ministeriosQueLidera } from './ministeriosDaPessoa'
import { etiquetaDaFuncao } from '../eventos/Convocacao'
import { chaveDaRegra, nomeDaRegra } from '../escalas/regrasDaSemana'

/** "Organização. Lidera Música." · "Membro. Na Música e na Recepção." · "Membro." */
export function fraseDaPessoa(
  m: Pick<Membro, 'papel' | 'ministerios'>,
  t: Traduzir = traduzirAgora,
  idioma: Idioma = idiomaAtivo(),
): string {
  const papel = t(NOME_DO_PAPEL[m.papel])
  const lidera = ministeriosQueLidera(m as Membro).map((x) => x.nome)
  if (lidera.length) {
    return t('{{papel}}. Lidera {{ministerios}}.', {
      papel,
      ministerios: juntarNomes(lidera, idioma),
    })
  }
  const participa = participacoesAtivas(m.ministerios).map((x) => x.nome)
  if (participa.length) {
    return t('{{papel}}. Serve em {{ministerios}}.', {
      papel,
      ministerios: juntarNomes(participa, idioma),
    })
  }
  return `${papel}.`
}

/**
 * Os dias por mês, como se fala: "20 e 21 de dezembro", "3 de janeiro". Recebe `AAAA-MM-DD` em
 * ordem; devolve uma frase por mês.
 */
export function diasPorMes(
  datas: readonly string[],
  t: Traduzir = traduzirAgora,
  idioma: Idioma = idiomaAtivo(),
): string[] {
  const meses = new Map<string, number[]>()
  for (const d of datas) {
    const chave = d.slice(0, 7)
    meses.set(chave, [...(meses.get(chave) ?? []), Number(d.slice(8, 10))])
  }
  return [...meses.entries()].map(([chave, dias]) =>
    t('{{dias}} de {{mes}}', {
      dias: juntarNomes(
        dias.map((n) => String(n)),
        idioma,
      ),
      mes: nomesDosMeses(idioma)[Number(chave.slice(5, 7)) - 1] ?? '',
    }),
  )
}

/**
 * "Serve em" (os próximos encontros, com a função), "Sabe fazer" (o que já fez) e, para quem monta
 * escalas, "Dias em que não pode". O que a API não manda (a RLS esconde os dias de quem não pode
 * ver), a tela não inventa.
 */
export function ServeESabe({
  perfil,
  nome,
  mostrarDias,
}: {
  perfil: UseQueryResult<PerfilDaPessoa>
  nome: string
  mostrarDias: boolean
}) {
  const { t, idioma } = useIdioma()
  const fuso = useFusoDaComunidade()
  if (perfil.isPending) return <LinhaDeEsqueleto altura={72} />
  if (perfil.error) {
    return (
      <AvisoDeFalha
        erro={perfil.error}
        titulo={t('Não deu para ver onde {{nome}} serve', { nome })}
        aoTentarDeNovo={() => void perfil.refetch()}
      />
    )
  }
  const { serve, sabeFazer, naoPode } = perfil.data
  const naSemana = perfil.data.naoPodeNaSemana ?? []
  const meses = nomesDosMeses(idioma)
  return (
    <>
      <Secao titulo={t('Serve em')} estilo="titulo" contagem={serve.length}>
        {serve.length ? (
          <Cartao lista>
            <Lista>
              {serve.map((s) => {
                const dia = new Intl.DateTimeFormat('en-CA', {
                  timeZone: fuso,
                  year: 'numeric',
                  month: '2-digit',
                  day: '2-digit',
                }).format(new Date(s.inicio))
                const funcoes = s.funcoes.map((f) => etiquetaDaFuncao(f, t)).join(', ')
                const situacao = s.confirmou ? t('Confirmou') : t('Ainda não respondeu')
                return (
                  <LinhaDeLista
                    key={s.eventoId}
                    data={{
                      dia: String(Number(dia.slice(8, 10))),
                      mes: (meses[Number(dia.slice(5, 7)) - 1] ?? '').slice(0, 3).toUpperCase(),
                    }}
                    titulo={s.titulo}
                    descricao={`${funcoes}. ${situacao}.`}
                    aoPressionar={() =>
                      router.push({
                        pathname: '/evento/[eventoId]',
                        params: { eventoId: s.eventoId },
                      })
                    }
                  />
                )
              })}
            </Lista>
          </Cartao>
        ) : (
          <Texto variante="corpo" cor="textoSuave">
            {t('Nenhum encontro nos próximos dois meses.')}
          </Texto>
        )}
      </Secao>
      {sabeFazer.length ? (
        <Secao titulo={t('Sabe fazer')} estilo="titulo">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
            {sabeFazer.map((f) => (
              <Chip key={f} texto={etiquetaDaFuncao(f, t)} tom="neutro" />
            ))}
          </View>
        </Secao>
      ) : null}
      {mostrarDias ? (
        <Secao titulo={t('Dias em que não pode')} estilo="titulo">
          <Cartao intervalo={ESPACO.e4}>
            {naSemana.map((r) => (
              <Texto key={chaveDaRegra(r)} variante="corpo" peso="forte">
                {nomeDaRegra(r, t)}
              </Texto>
            ))}
            {naoPode.length ? (
              <>
                {diasPorMes(
                  naoPode.map((d) => d.data),
                  t,
                  idioma,
                ).map((frase) => (
                  <Texto key={frase} variante="corpo" peso="forte">
                    {frase}
                  </Texto>
                ))}
                <Texto variante="apoio" cor="textoSuave">
                  {t('Avisou em {{data}}.', {
                    data: formatarData(
                      naoPode
                        .map((d) => d.avisouEm)
                        .sort()
                        .at(-1) ?? naoPode[0]!.avisouEm,
                      idioma,
                    ),
                  })}
                </Texto>
              </>
            ) : naSemana.length ? null : (
              <Texto variante="corpo" cor="textoSuave">
                {t('{{nome}} não avisou nenhum dia.', { nome })}
              </Texto>
            )}
          </Cartao>
        </Secao>
      ) : null}
    </>
  )
}
