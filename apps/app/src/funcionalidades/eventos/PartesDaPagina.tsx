import { ESPACO } from '@uj/tokens'
import { useState } from 'react'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import type { Atribuicao, DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Aviso } from '@/ui/Aviso'
import { Avatar } from '@/ui/Avatar'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'
import { abrirLink } from '@/utilidades/compartilhar'
import {
  dataDoInstante,
  falarQuando,
  formatarDataPorExtenso,
  formatarDuracao,
  formatarHora,
} from '@/utilidades/datas'
import { linkDoMapa } from '@/utilidades/mapas'

import { primeiraMaiuscula } from '../agenda/semanas'
import { useMeuVinculo } from '../comunidade/consultas'
import { usePodePeloPapel } from '../comunidade/permissoes'
import { MinhaInscricao } from '../inscricoes/MinhaInscricao'
import { pessoasDistintas } from './Convocacao'
import { funcaoNoIdioma } from './funcaoNoIdioma'
import { pedeInscricao } from './regras'
import { SecaoAnexos, SecaoChecklist, SecaoNotas } from './SecaoChecklist'
import { SecaoMateriais, SecaoTarefas } from './SecaoTarefas'

/** O aviso de encontro cancelado ou adiado, com o motivo (vale para todos). */
export function AvisoDeStatus({ evento }: { evento: DetalheDoEvento }) {
  const { t } = useIdioma()
  if (evento.status !== 'cancelado' && evento.status !== 'adiado') return null
  return (
    <Aviso
      tipo="alerta"
      titulo={evento.status === 'cancelado' ? t('Encontro cancelado') : t('Encontro adiado')}
    >
      {evento.motivoStatus
        ? t('Motivo: {{motivo}}', { motivo: evento.motivoStatus })
        : t('Sem motivo informado.')}
    </Aviso>
  )
}

/**
 * "Quando e onde" (D69): o dia por extenso, o horário com a duração, o local com a referência e o
 * "Como chegar" (abre o mapa do sistema; sem endereço, o botão não aparece e o texto diz "a definir").
 */
export function QuandoEOnde({ evento }: { evento: DetalheDoEvento }) {
  const { t, idioma } = useIdioma()
  const dia = dataDoInstante(evento.inicio, evento.fuso)
  const fim = new Date(Date.parse(evento.inicio) + evento.duracaoMin * 60_000).toISOString()
  const mapa = evento.local ? linkDoMapa(evento.local) : null
  const apoioDoLocal = evento.local
    ? [evento.local.tipo === 'interno' ? null : evento.local.endereco, evento.local.referencia]
        .filter(Boolean)
        .join(' · ')
    : t('A organização ainda vai definir.')
  return (
    <Secao titulo={t('Quando e onde')}>
      <CartaoDeVidro>
        <View
          accessible
          accessibilityLabel={t('{{quando}}, até {{fim}}. Duração prevista de {{duracao}}', {
            quando: falarQuando(evento.inicio, evento.fuso, idioma),
            fim: formatarHora(fim, evento.fuso),
            duracao: formatarDuracao(evento.duracaoMin),
          })}
          style={{ gap: ESPACO.e4 }}
        >
          <Texto variante="tituloItem">
            {primeiraMaiuscula(formatarDataPorExtenso(dia, false, idioma))}
          </Texto>
          <Texto variante="meta" cor="textoSuave" tabular>
            {`${t('{{inicio}} às {{fim}}', {
              inicio: formatarHora(evento.inicio, evento.fuso),
              fim: formatarHora(fim, evento.fuso),
            })} · ${formatarDuracao(evento.duracaoMin)}`}
          </Texto>
        </View>
        <View style={{ gap: ESPACO.e4 }}>
          <Texto variante="tituloItem">{evento.local?.nome ?? t('Local a definir')}</Texto>
          {apoioDoLocal ? (
            <Texto variante="meta" cor="textoSuave">
              {apoioDoLocal}
            </Texto>
          ) : null}
        </View>
        {mapa && evento.local ? (
          <View style={{ alignItems: 'flex-start' }}>
            <Botao
              titulo={t('Como chegar')}
              icone="local"
              variante="secundario"
              rotuloAcessivel={t('Como chegar: {{local}}', { local: evento.local.nome })}
              aoPressionar={() => void abrirLink(mapa)}
            />
          </View>
        ) : null}
      </CartaoDeVidro>
    </Secao>
  )
}

/**
 * O roteiro enxuto da página do membro (D69): as três primeiras etapas, "você" na que é dele e
 * "Ver tudo, 7 etapas". Sem roteiro, a frase diz o que aconteceu (e a organização monta na aba Roteiro).
 */
export function RoteiroEnxuto({ evento }: { evento: DetalheDoEvento }) {
  const { t } = useIdioma()
  const eu = useMeuVinculo()
  const [tudo, setTudo] = useState(false)
  const minhasEtapas = new Set(
    evento.atribuicoes
      .filter((a) => a.vinculoId === eu && a.estado !== 'recusada')
      .map((a) => a.etapaId),
  )
  const n = evento.etapas.length
  const mostradas = tudo ? evento.etapas : evento.etapas.slice(0, 3)
  return (
    <Secao titulo={t('Roteiro')}>
      {n === 0 ? (
        <CartaoDeVidro>
          <Texto variante="corpo" cor="textoSuave">
            {t('O roteiro ainda não foi montado.')}
          </Texto>
        </CartaoDeVidro>
      ) : (
        <CartaoDeVidro lista>
          <Lista>
            {mostradas.map((e) => (
              <LinhaDeLista
                key={e.id}
                hora={formatarHora(e.inicioPrevisto, evento.fuso)}
                titulo={e.titulo}
                descricao={formatarDuracao(e.duracaoMin)}
                {...(minhasEtapas.has(e.id)
                  ? { extra: <Chip texto={t('você')} tom="quente" /> }
                  : {})}
                rotuloAcessivel={
                  minhasEtapas.has(e.id)
                    ? t('{{hora}}, {{titulo}}, {{duracao}}, é a sua parte', {
                        hora: formatarHora(e.inicioPrevisto, evento.fuso),
                        titulo: e.titulo,
                        duracao: formatarDuracao(e.duracaoMin),
                      })
                    : `${formatarHora(e.inicioPrevisto, evento.fuso)}, ${e.titulo}, ${formatarDuracao(e.duracaoMin)}`
                }
              />
            ))}
          </Lista>
          {n > 3 ? (
            <View style={{ paddingHorizontal: ESPACO.e16, paddingBottom: ESPACO.e8 }}>
              <Botao
                titulo={tudo ? t('Ver menos') : t('Ver tudo, {{n}} etapas', { n })}
                variante="terciario"
                alinhado
                aoPressionar={() => setTudo((v) => !v)}
              />
            </View>
          ) : null}
        </CartaoDeVidro>
      )}
    </Secao>
  )
}

/** "Escala (9)": os avatares e "Ver todos", que abre a lista com a função de cada um. */
export function QuemServe({ evento }: { evento: DetalheDoEvento }) {
  const { t, idioma } = useIdioma()
  const [todos, setTodos] = useState(false)
  const ativas = evento.atribuicoes.filter((a) => a.estado !== 'recusada')
  const total = pessoasDistintas(evento.atribuicoes)
  if (total === 0) return null
  const unicas: Atribuicao[] = []
  for (const a of ativas) if (!unicas.some((u) => u.vinculoId === a.vinculoId)) unicas.push(a)
  const primeiras = unicas.slice(0, 5)
  return (
    <Secao titulo={t('Escala ({{n}})', { n: total })}>
      <CartaoDeVidro>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8, flexWrap: 'wrap' }}
        >
          <View style={{ flexDirection: 'row' }} accessibilityElementsHidden>
            {primeiras.map((a) => (
              <View key={a.vinculoId} style={{ marginRight: -ESPACO.e8 }}>
                <Avatar nome={a.nome} lado={36} decorativo />
              </View>
            ))}
          </View>
          {total > primeiras.length ? (
            <Texto variante="meta" cor="textoSuave" style={{ marginLeft: ESPACO.e12 }}>
              {`+${total - primeiras.length}`}
            </Texto>
          ) : null}
          <View style={{ flex: 1 }} />
          <Botao
            titulo={todos ? t('Ver menos') : t('Ver todos')}
            variante="terciario"
            aoPressionar={() => setTodos((v) => !v)}
          />
        </View>
        {todos ? (
          <Lista>
            {ativas.map((a) => (
              <LinhaDeLista
                key={a.id}
                avatar={{ nome: a.nome }}
                titulo={a.nome}
                descricao={funcaoNoIdioma(a.funcao, idioma)}
                semSeta
              />
            ))}
          </Lista>
        ) : null}
      </CartaoDeVidro>
    </Secao>
  )
}

/** A inscrição da própria pessoa: o cartão com o QR ou o "Inscrever-me", mais as vagas. */
export function InscricaoDoMembro({
  evento,
  comunidadeId,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
}) {
  const { t } = useIdioma()
  // Só o papel: com a comunidade só para consulta, a inscrição (e o QR) continua à vista (ADR 0011).
  const pode = usePodePeloPapel()
  if (!pode('inscricao', 'inscrever_se', { proprio: true })) return null
  if (evento.status !== 'publicado' || !pedeInscricao(evento)) return null
  const vagas = [
    evento.capacidade
      ? t('{{n}} vaga', { n: evento.capacidade, plural: '{{n}} vagas' })
      : t('Sem limite de vagas'),
    evento.capacidade && evento.listaDeEspera ? t('lista de espera') : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <Secao titulo={t('Inscrição')}>
      <CartaoDeVidro>
        <Texto variante="meta" cor="textoSuave">
          {t('Inscrição: {{vagas}}', { vagas })}
        </Texto>
        <MinhaInscricao evento={evento} comunidadeId={comunidadeId} secundario />
      </CartaoDeVidro>
    </Secao>
  )
}

/** "Sobre o encontro": a descrição e as informações úteis. */
export function SobreOEncontro({ evento }: { evento: DetalheDoEvento }) {
  const { t } = useIdioma()
  if (!evento.descricao && !evento.informacoesUteis) return null
  return (
    <Secao titulo={t('Sobre o encontro')}>
      <CartaoDeVidro>
        {evento.descricao ? <Texto variante="leitura">{evento.descricao}</Texto> : null}
        {evento.informacoesUteis ? (
          <>
            {evento.descricao ? (
              <Texto variante="sobrancelha" style={{ marginTop: ESPACO.e4 }}>
                {t('Informações úteis')}
              </Texto>
            ) : null}
            <Texto variante="leitura">{evento.informacoesUteis}</Texto>
          </>
        ) : null}
      </CartaoDeVidro>
    </Secao>
  )
}

/** Há tarefas, materiais, checklist ou anexos a mostrar? */
export function temPreparacao(evento: DetalheDoEvento): boolean {
  return (
    evento.tarefas.length +
      evento.materiais.length +
      evento.checklist.length +
      evento.anexos.length >
    0
  )
}

/** "Preparação" (só se tiver algo, ou para quem organiza): tarefas, materiais, checklist, notas e anexos. */
export function Preparacao({
  evento,
  comunidadeId,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
}) {
  return (
    <View style={{ gap: ESPACO.e16 }}>
      <SecaoTarefas evento={evento} comunidadeId={comunidadeId} />
      <SecaoMateriais evento={evento} comunidadeId={comunidadeId} />
      <SecaoChecklist evento={evento} comunidadeId={comunidadeId} />
      <SecaoNotas evento={evento} comunidadeId={comunidadeId} />
      <SecaoAnexos evento={evento} comunidadeId={comunidadeId} />
    </View>
  )
}
