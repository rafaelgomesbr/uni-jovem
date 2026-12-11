import { ehEtapaDeLouvor, resumoDaBanda, type Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { View } from 'react-native'

import { idiomaAtivo, traduzirPara, useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Acordeao } from '@/ui/Acordeao'
import { Cartao } from '@/ui/Cartao'
import { type AcaoDoMenu } from '@/ui/FolhaNaTela'
import { Icone } from '@/ui/Icone'
import { LinhaDeLista, Lista, RECUO_DA_LISTA, SubtituloDaLista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { abrirLink } from '@/utilidades/compartilhar'
import {
  dataDoInstante,
  falarQuando,
  formatarDataPorExtenso,
  formatarDuracao,
  formatarHora,
  hojeNoFuso,
} from '@/utilidades/datas'
import { linkDoMapa } from '@/utilidades/mapas'

import { CalendarioEmFolha } from '../agenda/CalendarioEmFolha'
import { primeiraMaiuscula } from '../agenda/semanas'
import { CabecalhoDeAcordeao } from '../comunidade/CabecalhoDeAcordeao'
import { usePode } from '../comunidade/permissoes'
import { useInscricoes } from '../inscricoes/consultas'
import { usePacoteDoEvento } from '../offline/ProvedorOffline'
import { useLinhaDoRepertorio } from '../repertorio/linhaDoRepertorio'
import {
  AvisoDeStatus,
  InscricaoDoMembro,
  Preparacao,
  SobreOEncontro,
  temPreparacao,
} from './PartesDaPagina'
import { faseDoEncontro, pedeInscricao, podeIrAoVivo } from './regras'
import { contarRespostas } from './respostas'
import { SecaoDadosDoEncontro, type EdicaoNoResumo } from './SecaoDadosDoEncontro'

/** "8 de 9 confirmaram": a linha da Escala no Resumo, com o papel da banda que ainda está vago. */
function resumoDaEscala(evento: DetalheDoEvento, idioma: Idioma): string {
  const r = contarRespostas(evento.atribuicoes)
  if (r.convocados === 0) return traduzirPara(idioma, 'Ninguém na escala ainda.')
  const louvor = evento.etapas.find((e) => ehEtapaDeLouvor(e.titulo))
  const faltam = louvor
    ? resumoDaBanda(evento.atribuicoes.filter((a) => a.etapaId === louvor.id)).faltam
    : []
  const confirmaram = traduzirPara(idioma, '{{n}} de {{total}} confirmou', {
    n: r.confirmados,
    total: r.convocados,
    plural: '{{n}} de {{total}} confirmaram',
  })
  return faltam.length > 0
    ? `${confirmaram}. ${traduzirPara(idioma, 'Falta: {{funcoes}}.', {
        funcoes: faltam.map((f) => traduzirPara(idioma, f).toLocaleLowerCase()).join(', '),
      })}`
    : confirmaram
}

/** "3 tarefas, 1 atrasada": o que a Preparação diz fechada. */
export function resumoDaPreparacao(
  evento: DetalheDoEvento,
  agora: Date = new Date(),
  idioma: Idioma = idiomaAtivo(),
): string {
  const abertas = evento.tarefas.filter((x) => !x.concluidaEm)
  const atrasadas = abertas.filter((x) => x.prazo && new Date(x.prazo).getTime() < agora.getTime())
  const partes = [
    evento.tarefas.length > 0
      ? traduzirPara(idioma, '{{n}} tarefa', {
          n: evento.tarefas.length,
          plural: '{{n}} tarefas',
        })
      : null,
    atrasadas.length > 0
      ? traduzirPara(idioma, '{{n}} atrasada', { n: atrasadas.length, plural: '{{n}} atrasadas' })
      : null,
    evento.materiais.length > 0
      ? traduzirPara(idioma, '{{n}} material', {
          n: evento.materiais.length,
          plural: '{{n}} materiais',
        })
      : null,
  ].filter(Boolean)
  return partes.length > 0 ? partes.join(', ') : traduzirPara(idioma, 'Checklist, notas e anexos')
}

/** A linha "Inscrições: 12 inscritos", só no encontro que pede inscrição (D118) e só para quem pode ler a lista (o número vem dela). */
function LinhaDeInscricoes({
  evento,
  comunidadeId,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
}) {
  const { t } = useIdioma()
  const lista = useInscricoes(comunidadeId, evento.id)
  const confirmadas = lista.data?.contagem.confirmadas
  const texto =
    confirmadas === undefined
      ? t('Ver quem se inscreveu')
      : evento.capacidade
        ? t('{{confirmadas}} de {{n}} vaga preenchida', {
            confirmadas,
            n: evento.capacidade,
            plural: '{{confirmadas}} de {{n}} vagas preenchidas',
          })
        : confirmadas === 0
          ? t('Ninguém se inscreveu ainda.')
          : t('{{n}} inscrito.', { n: confirmadas, plural: '{{n}} inscritos.' })
  return (
    <LinhaDeLista
      icone="inscricoes"
      titulo={t('Inscrições')}
      descricao={texto}
      linhasDaDescricao={0}
      aoPressionar={() =>
        router.push({ pathname: '/evento/[eventoId]/inscricoes', params: { eventoId: evento.id } })
      }
    />
  )
}

/**
 * A linha do dia: "Sábado, 12 de dezembro" e "16:00 às 17:00". Um toque abre o calendário do mês, e o dia
 * escolhido lá leva a Agenda até ele.
 */
function LinhaDoDia({ evento, comunidadeId }: { evento: DetalheDoEvento; comunidadeId: string }) {
  const { t, idioma } = useIdioma()
  const [aberto, setAberto] = useState(false)
  const fim = new Date(Date.parse(evento.inicio) + evento.duracaoMin * 60_000).toISOString()
  const dia = primeiraMaiuscula(
    formatarDataPorExtenso(dataDoInstante(evento.inicio, evento.fuso), false, idioma),
  )
  return (
    <>
      <LinhaDeLista
        icone="calendario"
        titulo={dia}
        descricao={t('{{inicio}} às {{fim}}', {
          inicio: formatarHora(evento.inicio, evento.fuso),
          fim: formatarHora(fim, evento.fuso),
        })}
        rotuloAcessivel={t('{{quando}}, até {{fim}}. Duração prevista de {{duracao}}', {
          quando: falarQuando(evento.inicio, evento.fuso, idioma),
          fim: formatarHora(fim, evento.fuso),
          duracao: formatarDuracao(evento.duracaoMin),
        })}
        dica={t('Abre o calendário do mês')}
        aoPressionar={() => setAberto(true)}
      />
      {aberto ? (
        <CalendarioEmFolha
          aberta
          aoFechar={() => setAberto(false)}
          comunidadeId={comunidadeId}
          fuso={evento.fuso}
          hoje={hojeNoFuso(evento.fuso)}
          aoEscolherDia={(d) => {
            setAberto(false)
            router.push({ pathname: '/agenda', params: { dia: d } })
          }}
        />
      ) : null}
    </>
  )
}

/** A linha do lugar: o nome, a referência e, quando há endereço, o mapa do aparelho. */
function LinhaDoLugar({ evento }: { evento: DetalheDoEvento }) {
  const { t } = useIdioma()
  const { local } = evento
  const mapa = local ? linkDoMapa(local) : null
  const apoio = local
    ? [local.tipo === 'interno' ? null : local.endereco, local.referencia]
        .filter(Boolean)
        .join(', ')
    : t('A organização ainda vai definir.')
  const descricao = apoio || (mapa ? t('Toque para ver o caminho no mapa.') : '')
  return (
    <LinhaDeLista
      icone="local"
      titulo={local?.nome ?? t('Local a definir')}
      {...(descricao ? { descricao } : {})}
      linhasDaDescricao={0}
      {...(mapa && local
        ? {
            externo: true,
            rotuloAcessivel: t('{{local}}. {{apoio}} Como chegar', {
              local: local.nome,
              apoio: apoio ? `${apoio}.` : '',
            }),
            aoPressionar: () => void abrirLink(mapa),
          }
        : {})}
    />
  )
}

/**
 * A aba Resumo (D119), igual para quem organiza e para quem participa: o dia, o lugar, o repertório e
 * a escala numa lista só, cada linha levando aonde se resolve. Depois vem o que é de cada um: a inscrição
 * de quem participa; "Dados do encontro", a Preparação dobrada e as "Outras coisas" de quem organiza.
 */
export function ResumoDoEncontro({
  evento,
  comunidadeId,
  aoVerConvocados,
  outrasCoisas = [],
  checkinNaBarra = false,
  suaParte = null,
  edicao,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
  aoVerConvocados: () => void
  /** As ações que antes moravam no "Mais": aparecem aqui, sempre visíveis e com texto (D74). */
  outrasCoisas?: readonly AcaoDoMenu[]
  /** A barra já mostra "Marcar quem chegou": a linha igual do Resumo não aparece. */
  checkinNaBarra?: boolean
  /** "Sua parte" já respondida: logo depois da lista (pendente, ela fica no alto da tela). */
  suaParte?: ReactNode
  /** A seção "Dados do encontro" (só para quem edita, e com o encontro ainda vivo). */
  edicao?: EdicaoNoResumo
}) {
  const { cores } = useTema()
  const { t, idioma } = useIdioma()
  const pode = usePode()
  const guardado = usePacoteDoEvento(evento.id).data ?? null
  const fase = faseDoEncontro(evento)
  const registraPresenca = pode('presenca', 'registrar') && podeIrAoVivo(evento.status)
  const noPeriodoDoCheckin = fase === 'checkin' || fase === 'acontecendo'
  const params = { eventoId: evento.id }
  // Cancelado e encerrado não se editam (a API também recusa): sem a seção, sem convite a editar.
  const organiza = pode('evento', 'editar')
  const repertorio = useLinhaDoRepertorio(evento, comunidadeId)
  const podeEditar =
    pode('evento', 'editar') && evento.status !== 'cancelado' && evento.status !== 'encerrado'
  return (
    <>
      <AvisoDeStatus evento={evento} />
      {/* Com "Dados do encontro" aberto, o dia, a hora e o local já estão nos campos: não repete. */}
      {edicao && podeEditar && edicao.aberta ? null : (
        <Cartao lista>
          <Lista>
            <LinhaDoDia evento={evento} comunidadeId={comunidadeId} />
            <LinhaDoLugar evento={evento} />
            {repertorio}
            <LinhaDeLista
              icone="pessoas"
              titulo={t('Escala')}
              descricao={resumoDaEscala(evento, idioma)}
              linhasDaDescricao={0}
              aoPressionar={aoVerConvocados}
            />
            {/* Com o botão na barra, a linha seria o mesmo caminho duas vezes (pedido do dono,
                30/11/2026, sem redundância). Sem a barra (encerrado), fica. */}
            {registraPresenca && noPeriodoDoCheckin && !checkinNaBarra ? (
              <LinhaDeLista
                icone="qr"
                titulo={t('Marcar quem chegou')}
                descricao={t('Pelo nome ou pelo QR')}
                aoPressionar={() => router.push({ pathname: '/evento/[eventoId]/checkin', params })}
              />
            ) : null}
            {organiza && pode('inscricao', 'ler_lista') && pedeInscricao(evento) ? (
              <LinhaDeInscricoes evento={evento} comunidadeId={comunidadeId} />
            ) : null}
          </Lista>
        </Cartao>
      )}
      {suaParte}
      {organiza ? null : <InscricaoDoMembro evento={evento} comunidadeId={comunidadeId} />}
      <SobreOEncontro evento={evento} />
      {edicao && podeEditar ? (
        <SecaoDadosDoEncontro evento={evento} comunidadeId={comunidadeId} edicao={edicao} />
      ) : null}
      {guardado ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
          <Icone nome="confirmado" cor={cores.sucesso} tamanho={18} />
          <Texto variante="meta" cor="textoSuave">
            {t('Baixado para usar sem internet às {{hora}}', {
              hora: formatarHora(guardado.baixadoEm, evento.fuso),
            })}
          </Texto>
        </View>
      ) : null}
      {organiza || temPreparacao(evento) ? (
        <Acordeao
          chave={`preparacao-${evento.id}`}
          emCartao
          recuo={RECUO_DA_LISTA.texto}
          cabecalho={() => (
            <CabecalhoDeAcordeao
              icone="tarefas"
              titulo={t('Preparação')}
              apoio={resumoDaPreparacao(evento, undefined, idioma)}
            />
          )}
          rotuloRecolhido={t('Preparação: {{resumo}}. Recolhido.', {
            resumo: resumoDaPreparacao(evento, undefined, idioma),
          })}
          rotuloAberto={t('Preparação. Aberto.')}
        >
          <Preparacao evento={evento} comunidadeId={comunidadeId} />
        </Acordeao>
      ) : null}
      <OutrasCoisas itens={outrasCoisas} />
    </>
  )
}

/**
 * "Outras coisas" (D74): Copiar, Compartilhar (antes de publicar), Baixar para usar sem internet,
 * Cancelar ou adiar... como linhas sempre visíveis, com texto, no fim do Resumo. O que muda a vida de quem
 * participa ("Cancelar ou adiar") vem por último, com a consequência escrita.
 */
function OutrasCoisas({ itens }: { itens: readonly AcaoDoMenu[] }) {
  const { t } = useIdioma()
  if (itens.length === 0) return null
  const comuns = itens.filter((i) => !i.destrutiva)
  const grupos = [...new Set(comuns.map((i) => i.grupo ?? ''))]
  const destrutivas = itens.filter((i) => i.destrutiva)
  const linha = (i: AcaoDoMenu) => (
    <LinhaDeLista
      key={i.titulo}
      icone={i.icone}
      titulo={i.titulo}
      {...((i.motivo ?? i.descricao) ? { descricao: (i.motivo ?? i.descricao)! } : {})}
      linhasDaDescricao={0}
      destrutivo={i.destrutiva === true}
      desabilitada={!!i.motivo}
      semSeta={!i.navega}
      aoPressionar={() => void i.aoPressionar()}
    />
  )
  return (
    <Secao titulo={t('Outras coisas')}>
      <Cartao lista>
        <Lista>
          {grupos.flatMap((g) => [
            ...(g ? [<SubtituloDaLista key={`g-${g}`} texto={g} />] : []),
            ...comuns.filter((i) => (i.grupo ?? '') === g).map(linha),
          ])}
          {destrutivas.map(linha)}
        </Lista>
      </Cartao>
    </Secao>
  )
}
