import type { Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { formatarNumero, paraTraduzir, useIdioma } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import type { Agrupamento } from '@/servicos/contratoDosModulos'
import {
  dataDoInstante,
  formatarDataLocal,
  hojeNoFuso,
  nomesDosMeses,
  type DataLocal,
} from '@/utilidades/datas'
import { parametro } from '@/utilidades/parametros'
import { Aviso } from '@/ui/Aviso'
import { BotaoIcone } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { BlocoDeEsqueleto, CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { ErroDaTela } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Segmentos } from '@/ui/Segmentos'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { usePode } from '../comunidade/permissoes'
import { usePermissoesDaFrequencia } from '../frequencia/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useRelatorio, type FiltrosDoRelatorio, type TipoDeRelatorio } from './consultas'
import { GradeDeNumeros, GraficoDeBarras, Numero } from './GraficoDeBarras'
import { periodoDosUltimos, SeletorDePeriodo, type Periodo } from './SeletorDePeriodo'

const TIPOS: { valor: TipoDeRelatorio; rotulo: string }[] = [
  { valor: 'presenca', rotulo: paraTraduzir('Presença') },
  { valor: 'inscricoes', rotulo: paraTraduzir('Inscrições') },
  { valor: 'escalas', rotulo: paraTraduzir('Convocações') },
  { valor: 'atividade', rotulo: paraTraduzir('Atividade') },
]

const ehTipo = (v: string | null): v is TipoDeRelatorio => TIPOS.some((t) => t.valor === v)

/** Rótulo de um período agrupado ("nov/2026" ou "semana de 09/11/2026"). */
export function rotuloDoPeriodo(
  inicio: string,
  agrupar: Agrupamento,
  idioma: Idioma = idiomaAtivo(),
): string {
  const [a, m] = inicio.split('-').map(Number) as [number, number]
  if (agrupar === 'mes') return `${(nomesDosMeses(idioma)[m - 1] ?? '').slice(0, 3)}/${a}`
  const t = tradutorPara(idioma)
  return t('semana de {{data}}', { data: formatarDataLocal(inicio as DataLocal) })
}

/**
 * Rota `/relatorios?tipo=` (3.7.5). Só organizador para cima (a API também
 * confere). Cabeçalho com o só ícone "Exportar CSV"; pílulas de tipo e de
 * período; números em grade de 2 colunas com algarismos tabulares; gráficos
 * de barra em cartões; e o lembrete de que número não é desempenho.
 */
export function TelaRelatorios() {
  const pode = usePode()
  const { verResumo, verSumidos } = usePermissoesDaFrequencia()
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const doParametro = parametro(useLocalSearchParams<{ tipo?: string }>().tipo)
  const tipo: TipoDeRelatorio = ehTipo(doParametro) ? doParametro : 'presenca'
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Relatórios')}>
        <SemComunidade oQue={t('os relatórios')} />
      </Tela>
    )
  }
  if (!pode('relatorio', 'ler')) {
    return (
      <Tela pilha titulo={t('Relatórios')}>
        <Aviso tipo="alerta" titulo={t('Relatórios são da organização')}>
          {t(
            'Os relatórios da comunidade ficam com organizadores e administradores. Se precisar de um número, peça a quem organiza.',
          )}
        </Aviso>
      </Tela>
    )
  }
  return (
    <Tela
      pilha
      titulo={t('Relatórios')}
      descricao={t('Números agregados. Pedidos de oração nunca entram.')}
      acoes={
        <BotaoIcone
          icone="baixar"
          rotulo={t('Baixar planilha')}
          texto={t('Exportar')}
          circular
          aoPressionar={() => router.push('/relatorios/exportacoes')}
        />
      }
    >
      {verResumo || verSumidos ? (
        <CartaoDeVidro lista>
          <Lista>
            {verResumo ? (
              <LinhaDeLista
                icone="relatorio"
                titulo={t('Resumo do mês')}
                descricao={t('Os números do mês, para mandar à comissão')}
                aoPressionar={() => router.push('/resumo-do-mes')}
              />
            ) : null}
            {verSumidos ? (
              <LinhaDeLista
                icone="pessoas"
                titulo={t('Quem está sumido')}
                descricao={t('Quem faltou aos últimos encontros')}
                aoPressionar={() => router.push('/quem-esta-sumido')}
              />
            ) : null}
          </Lista>
        </CartaoDeVidro>
      ) : null}
      <PilulasDeFiltro
        rotulo={t('Relatório')}
        pilulas={TIPOS.map((tp) => ({ ...tp, rotulo: t(tp.rotulo) }))}
        selecionadas={[tipo]}
        aoMudar={(v) => {
          if (v[0]) router.setParams({ tipo: v[0] })
        }}
      />
      <Relatorios comunidadeId={comunidadeAtiva.id} tipo={tipo} />
      <Texto variante="legenda" cor="textoSuave">
        {t('Os números mostram participação, não desempenho.')}
      </Texto>
    </Tela>
  )
}

function Relatorios({ comunidadeId, tipo }: { comunidadeId: string; tipo: TipoDeRelatorio }) {
  const { t } = useIdioma()
  const fuso = useFusoDaComunidade()
  const hoje = hojeNoFuso(fuso)
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoDosUltimos(90, hoje))
  const [agrupar, setAgrupar] = useState<Agrupamento>('mes')
  const filtros: FiltrosDoRelatorio = { ...periodo, agrupar }
  return (
    <>
      <SeletorDePeriodo hoje={hoje} periodo={periodo} aoMudar={setPeriodo} />
      {tipo === 'presenca' ? (
        <Segmentos
          rotulo={t('Agrupar por')}
          valor={agrupar}
          aoMudar={setAgrupar}
          segmentos={[
            { valor: 'semana', rotulo: t('Semana') },
            { valor: 'mes', rotulo: t('Mês') },
          ]}
        />
      ) : null}
      {tipo === 'presenca' ? (
        <Presenca comunidadeId={comunidadeId} filtros={filtros} fuso={fuso} />
      ) : tipo === 'inscricoes' ? (
        <Inscricoes comunidadeId={comunidadeId} filtros={filtros} fuso={fuso} />
      ) : tipo === 'escalas' ? (
        <Escalas comunidadeId={comunidadeId} filtros={filtros} />
      ) : (
        <Atividade comunidadeId={comunidadeId} filtros={filtros} />
      )}
    </>
  )
}

interface PropsDoRelatorio {
  comunidadeId: string
  filtros: FiltrosDoRelatorio
}

/** Carregando (esqueleto da grade e de um gráfico) ou erro com "Tentar de novo". */
function Estado({
  consulta,
}: {
  consulta: { isPending: boolean; error: unknown; refetch: () => unknown }
}) {
  const { t } = useIdioma()
  if (consulta.isPending) {
    return (
      <Esqueleto rotulo={t('Calculando o relatório')}>
        <View style={{ flexDirection: 'row', gap: ESPACO.e12 }}>
          <View style={{ flex: 1 }}>
            <BlocoDeEsqueleto altura={96} />
          </View>
          <View style={{ flex: 1 }}>
            <BlocoDeEsqueleto altura={96} />
          </View>
        </View>
        <CartaoDeEsqueleto titulo />
      </Esqueleto>
    )
  }
  return (
    <ErroDaTela
      erro={consulta.error}
      titulo={t('Não deu para calcular o relatório')}
      aoTentarDeNovo={() => void consulta.refetch()}
    />
  )
}

const dataCurta = (iso: string, fuso: string) => formatarDataLocal(dataDoInstante(iso, fuso))

function Presenca({ comunidadeId, filtros, fuso }: PropsDoRelatorio & { fuso: string }) {
  const { t, idioma } = useIdioma()
  const r = useRelatorio(comunidadeId, 'presenca', filtros)
  if (!r.data) return <Estado consulta={r} />
  const { totais, porPeriodo, porEvento } = r.data
  return (
    <>
      <GradeDeNumeros>
        <Numero rotulo={t('encontros')} valor={totais.eventos} />
        <Numero rotulo={t('presenças')} valor={totais.presentes} />
        <Numero
          rotulo={t('média por encontro')}
          valor={formatarNumero(totais.mediaPorEvento, idioma)}
        />
        <Numero rotulo={t('membros diferentes')} valor={totais.membrosDistintos} />
      </GradeDeNumeros>
      <GraficoDeBarras
        titulo={filtros.agrupar === 'mes' ? t('Presenças por mês') : t('Presenças por semana')}
        barras={porPeriodo.map((p) => ({
          rotulo: t('{{periodo}} ({{n}} encontro)', {
            periodo: rotuloDoPeriodo(p.inicio, filtros.agrupar, idioma),
            n: p.eventos,
            plural: '{{periodo}} ({{n}} encontros)',
          }),
          valor: p.presentes,
          texto: `${p.presentes}`,
        }))}
      />
      <GraficoDeBarras
        titulo={t('Presenças por encontro')}
        barras={porEvento.map((e) => ({
          rotulo: `${e.titulo}, ${dataCurta(e.inicio, fuso)}`,
          valor: e.presentes,
        }))}
      />
    </>
  )
}

function Inscricoes({ comunidadeId, filtros, fuso }: PropsDoRelatorio & { fuso: string }) {
  const { t } = useIdioma()
  const r = useRelatorio(comunidadeId, 'inscricoes', filtros)
  if (!r.data) return <Estado consulta={r} />
  const { totais, porEvento } = r.data
  return (
    <>
      <GradeDeNumeros>
        <Numero rotulo={t('inscrições confirmadas')} valor={totais.confirmadas} />
        <Numero rotulo={t('compareceram')} valor={totais.compareceram} />
        <Numero rotulo={t('faltaram')} valor={totais.faltaram} />
        <Numero
          rotulo={t('taxa de comparecimento')}
          valor={
            totais.taxaDeComparecimento === null
              ? t('sem dados')
              : `${totais.taxaDeComparecimento}%`
          }
        />
        <Numero rotulo={t('na lista de espera')} valor={totais.espera} />
        <Numero rotulo={t('presentes sem inscrição')} valor={totais.presentesSemInscricao} />
      </GradeDeNumeros>
      <Texto variante="legenda" cor="textoSuave">
        {t('Faltas e comparecimento só contam encontros que já aconteceram.')}
      </Texto>
      <GraficoDeBarras
        titulo={t('Confirmadas e presentes por encontro')}
        barras={porEvento.map((e) => ({
          rotulo: e.realizado
            ? `${e.titulo}, ${dataCurta(e.inicio, fuso)}`
            : t('{{encontro}}, {{data}} (ainda não aconteceu)', {
                encontro: e.titulo,
                data: dataCurta(e.inicio, fuso),
              }),
          valor: e.confirmadas,
          texto: e.realizado
            ? t('{{n}} de {{total}}', { n: e.compareceram, total: e.confirmadas })
            : t('{{n}} confirmadas', { n: e.confirmadas }),
        }))}
      />
    </>
  )
}

function Escalas({ comunidadeId, filtros }: PropsDoRelatorio) {
  const { t } = useIdioma()
  const r = useRelatorio(comunidadeId, 'escalas', filtros)
  if (!r.data) return <Estado consulta={r} />
  const { totais, porPessoa } = r.data
  return (
    <>
      <GradeDeNumeros>
        <Numero rotulo={t('convocações')} valor={totais.escalas} />
        <Numero rotulo={t('cumpridas')} valor={totais.cumpridas} />
        <Numero rotulo={t('recusadas')} valor={totais.recusadas} />
        <Numero rotulo={t('sem resposta')} valor={totais.semResposta} />
        <Numero rotulo={t('substituições pedidas')} valor={totais.substituicoesPedidas} />
        <Numero rotulo={t('substituições assumidas')} valor={totais.substituicoesAssumidas} />
      </GradeDeNumeros>
      <GraficoDeBarras
        titulo={t('Convocações por pessoa')}
        barras={porPessoa.map((p) => ({
          rotulo: p.nome,
          valor: p.escalas,
          texto: t('{{n}} de {{total}} cumpridas', { n: p.cumpridas, total: p.escalas }),
        }))}
      />
      <Texto variante="legenda" cor="textoSuave">
        {t('Não há ranking entre pessoas.')}
      </Texto>
    </>
  )
}

const NOMES_DA_ATIVIDADE: Record<string, string> = {
  eventosRealizados: paraTraduzir('Encontros realizados'),
  eventosPrevistos: paraTraduzir('Encontros previstos'),
  eventosCancelados: paraTraduzir('Encontros cancelados'),
  inscricoes: paraTraduzir('Inscrições'),
  presencas: paraTraduzir('Presenças'),
  novosVinculos: paraTraduzir('Pessoas novas na comunidade'),
  avisosPublicados: paraTraduzir('Avisos publicados'),
  sugestoesRecebidas: paraTraduzir('Sugestões recebidas'),
  sugestoesAceitas: paraTraduzir('Sugestões aceitas'),
  substituicoesPedidas: paraTraduzir('Substituições pedidas'),
}

function Atividade({ comunidadeId, filtros }: PropsDoRelatorio) {
  const { t } = useIdioma()
  const r = useRelatorio(comunidadeId, 'atividade', filtros)
  if (!r.data) return <Estado consulta={r} />
  const a = r.data.atividade as unknown as Record<string, number>
  return (
    <GraficoDeBarras
      titulo={t('Atividade no período')}
      barras={Object.keys(NOMES_DA_ATIVIDADE).map((k) => ({
        rotulo: t(NOMES_DA_ATIVIDADE[k]!),
        valor: a[k] ?? 0,
      }))}
    />
  )
}
