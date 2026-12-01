import type { DiaDaSemana, Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import { CampoDeData } from '@/ui/CampoDeMomento'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Segmentos } from '@/ui/Segmentos'
import { Texto } from '@/ui/Texto'
import {
  diaDaSemana,
  formatarDataPorExtenso,
  lerDataDigitada,
  nomesDosDias,
  type DataLocal,
} from '@/utilidades/datas'

import {
  previaDasDatas,
  regraDoRascunho,
  type RascunhoDaRegra,
  type Repeticao,
  type SemanaDoMes,
} from './formulario'
import { descreverRegra } from './nomes'

interface Props {
  regra: RascunhoDaRegra
  aoMudar: (regra: RascunhoDaRegra) => void
  /** Data da primeira ocorrência (já validada), base do mensal e da prévia. */
  primeira: DataLocal | null
  hora: string | null
  /** Esconde "Não repete" (ao editar uma série que já existe). */
  semNaoRepete?: boolean
  erroDoFim?: string | null
}

const ORDEM_DOS_DIAS: readonly DiaDaSemana[] = [0, 1, 2, 3, 4, 5, 6]

/** "Segunda-feira" vira "Segunda": cabe na pílula e continua claro para o leitor de tela. */
function nomeCurtoDoDia(d: DiaDaSemana, idioma: Idioma): string {
  const nome = nomesDosDias(idioma)[d].replace('-feira', '')
  return nome.charAt(0).toLocaleUpperCase('pt-BR') + nome.slice(1)
}

/**
 * Regra de repetição semanal ou mensal, com a prévia das próximas datas.
 * Fica dentro de um cartão de formulário: segmentos para a frequência,
 * pílulas para os dias e o "Repete até" pelo seletor de data.
 */
export function EditorDeRegra({
  regra: r,
  aoMudar,
  primeira,
  hora,
  semNaoRepete = false,
  erroDoFim,
}: Props) {
  const { t, idioma } = useIdioma()
  const mudar = (parcial: Partial<RascunhoDaRegra>) => aoMudar({ ...r, ...parcial })
  const { regra } = primeira ? regraDoRascunho(r, primeira) : { regra: null }
  const fim = r.fim.trim() ? lerDataDigitada(r.fim) : null
  const previa = regra && primeira ? previaDasDatas(regra, primeira, fim) : []
  const nomeDoDia = primeira
    ? nomesDosDias(idioma)[diaDaSemana(primeira)]
    : t('dia da data escolhida')

  const repeticoes: { valor: Repeticao; rotulo: string }[] = [
    ...(semNaoRepete ? [] : [{ valor: 'nao' as const, rotulo: t('Não repete') }]),
    { valor: 'semanal', rotulo: t('Toda semana') },
    { valor: 'mensal', rotulo: t('Todo mês') },
  ]
  const descricaoDaRegra = regra ? descreverRegra(regra, hora ?? undefined, idioma) : ''

  return (
    <View style={{ gap: ESPACO.e16 }}>
      <Segmentos
        rotulo={t('Repetição')}
        valor={r.repeticao}
        aoMudar={(v) => mudar({ repeticao: v })}
        segmentos={repeticoes}
      />
      {r.repeticao === 'semanal' ? (
        <>
          <View style={{ gap: ESPACO.e8 }}>
            <Texto variante="rotulo" cor="textoSuave">
              {t('Dias da semana')}
            </Texto>
            <PilulasDeFiltro
              rotulo={t('Dias da semana')}
              multipla
              sangrar={false}
              pilulas={ORDEM_DOS_DIAS.map((d) => ({
                valor: String(d) as `${DiaDaSemana}`,
                rotulo: nomeCurtoDoDia(d, idioma),
              }))}
              selecionadas={r.diasDaSemana.map((d) => String(d) as `${DiaDaSemana}`)}
              aoMudar={(v) =>
                mudar({ diasDaSemana: v.map((d) => Number(d) as DiaDaSemana).sort() })
              }
            />
            <Texto variante="legenda" cor="textoSuave">
              {t('Sem marcar nenhum, vale o dia da data escolhida ({{dia}}).', { dia: nomeDoDia })}
            </Texto>
          </View>
          <Segmentos
            rotulo={t('Frequência')}
            valor={String(r.intervaloSemanas) as '1' | '2' | '3' | '4'}
            aoMudar={(v) => mudar({ intervaloSemanas: Number(v) as 1 | 2 | 3 | 4 })}
            segmentos={[
              { valor: '1', rotulo: t('Toda semana') },
              { valor: '2', rotulo: t('A cada {{n}}', { n: 2 }) },
              { valor: '3', rotulo: t('A cada {{n}}', { n: 3 }) },
              { valor: '4', rotulo: t('A cada {{n}}', { n: 4 }) },
            ]}
          />
        </>
      ) : null}
      {r.repeticao === 'mensal' ? (
        <>
          <ListaDeOpcoes
            rotulo={t('Em que dia do mês')}
            valor={r.modoMensal}
            aoMudar={(v) => mudar({ modoMensal: v })}
            opcoes={[
              {
                valor: 'dia_do_mes',
                rotulo: primeira
                  ? t('Sempre no dia {{dia}}', { dia: Number(primeira.slice(8, 10)) })
                  : t('No mesmo dia'),
                descricao: t('Mês sem esse dia (como 31) fica sem encontro.'),
              },
              {
                valor: 'semana_do_mes',
                rotulo: t('Num(a) {{dia}} do mês', { dia: nomeDoDia }),
                descricao: t('Escolha qual logo abaixo.'),
              },
            ]}
          />
          {r.modoMensal === 'semana_do_mes' ? (
            <View style={{ gap: ESPACO.e8 }}>
              <Texto variante="rotulo" cor="textoSuave">
                {t('Qual {{dia}} do mês', { dia: nomeDoDia })}
              </Texto>
              <PilulasDeFiltro
                rotulo={t('Qual {{dia}} do mês', { dia: nomeDoDia })}
                sangrar={false}
                pilulas={[
                  { valor: '1', rotulo: t('1ª') },
                  { valor: '2', rotulo: t('2ª') },
                  { valor: '3', rotulo: t('3ª') },
                  { valor: '4', rotulo: t('4ª') },
                  { valor: '-1', rotulo: t('Última') },
                ]}
                selecionadas={[String(r.semanaDoMes) as '1' | '2' | '3' | '4' | '-1']}
                aoMudar={(v) => {
                  if (v[0]) mudar({ semanaDoMes: Number(v[0]) as SemanaDoMes })
                }}
              />
            </View>
          ) : null}
        </>
      ) : null}
      {r.repeticao !== 'nao' ? (
        <>
          <CampoDeData
            rotulo={t('Repete até')}
            opcional
            valor={r.fim.trim() || null}
            aoMudar={(v) => mudar({ fim: v })}
            erro={erroDoFim ?? null}
            ajuda={t(
              'Em branco, repete sem data para acabar. As datas são criadas com 6 meses de antecedência.',
            )}
            {...(primeira ? { minimo: primeira } : {})}
          />
          {regra ? (
            <View
              accessible
              accessibilityLabel={t('{{regra}}. Próximas datas: {{datas}}', {
                regra: descricaoDaRegra,
                datas: previa.map((d) => formatarDataPorExtenso(d, true, idioma)).join('; '),
              })}
              style={{ gap: ESPACO.e4 }}
            >
              <Texto variante="tituloItem">{descricaoDaRegra}</Texto>
              <Texto variante="meta" cor="textoSuave">
                {previa.length
                  ? t('Próximas datas: {{datas}}', {
                      datas: previa.map((d) => formatarDataPorExtenso(d, false, idioma)).join('; '),
                    })
                  : t('Próximas datas: nenhuma com essa regra.')}
              </Texto>
            </View>
          ) : (
            <Texto variante="legenda" cor="textoSuave">
              {t('Escolha a data para ver as próximas ocorrências.')}
            </Texto>
          )}
        </>
      ) : null}
    </View>
  )
}
