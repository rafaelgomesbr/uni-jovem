import type { Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { View } from 'react-native'

import { idiomaAtivo, traduzirPara, useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Acordeao } from '@/ui/Acordeao'
import { Botao } from '@/ui/Botao'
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
import { LinhaDoTempoDoRoteiro } from './LinhaDoTempoDoRoteiro'
import { SecaoDadosDoEncontro, type EdicaoNoResumo } from './SecaoDadosDoEncontro'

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
 * O encontro numa página só (D126, versão C do Amanhecer), igual para quem organiza e para quem
 * participa, sem abas: no alto, o que é de cada um (o cartão "Falta 1 coisa para ficar pronto" de
 * quem organiza, ou a parte da pessoa); depois o roteiro em linha do tempo, "Quando e onde" e, para
 * quem organiza, "Organizar" (dados, presença, inscrições), a Preparação e as "Outras
 * coisas". A escala, o roteiro para mudar e o repertório abrem cada um na sua tela.
 */
export function PaginaDoEncontro({
  evento,
  comunidadeId,
  topo = null,
  depoisDoLugar = null,
  outrasCoisas = [],
  checkinNaBarra = false,
  edicao,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
  /** O que vem antes do roteiro: o cartão do preparo (quem organiza) ou a parte da pessoa. */
  topo?: ReactNode
  /** Depois de "Quando e onde": as partes já respondidas de quem organiza (o alto é do preparo). */
  depoisDoLugar?: ReactNode
  /** As ações que antes moravam no "Mais": aparecem aqui, sempre visíveis e com texto (D74). */
  outrasCoisas?: readonly AcaoDoMenu[]
  /** A barra já mostra "Marcar quem chegou": a linha igual não aparece. */
  checkinNaBarra?: boolean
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
  const organiza = pode('evento', 'editar')
  const gerencia = pode('etapa', 'gerenciar')
  const repertorio = useLinhaDoRepertorio(evento, comunidadeId)
  // Cancelado e encerrado não se editam (a API também recusa): sem a seção, sem convite a editar.
  const podeEditar = organiza && evento.status !== 'cancelado' && evento.status !== 'encerrado'
  const editando = !!(edicao && podeEditar && edicao.aberta)
  const acompanha =
    !organiza &&
    fase === 'acontecendo' &&
    evento.status === 'publicado' &&
    pode('ao_vivo', 'acompanhar')
  const servem = new Set(
    evento.atribuicoes.filter((a) => a.estado !== 'recusada').map((a) => a.vinculoId),
  ).size
  const linhaDoCheckin =
    registraPresenca && noPeriodoDoCheckin && !checkinNaBarra ? (
      <LinhaDeLista
        key="checkin"
        icone="qr"
        titulo={t('Presença')}
        descricao={t('Marcar quem chegou, pelo nome ou pelo QR')}
        aoPressionar={() => router.push({ pathname: '/evento/[eventoId]/checkin', params })}
      />
    ) : null
  const linhaDaInscricao =
    organiza && pode('inscricao', 'ler_lista') && pedeInscricao(evento) ? (
      <LinhaDeInscricoes key="inscricoes" evento={evento} comunidadeId={comunidadeId} />
    ) : null
  const organizar = [linhaDoCheckin, linhaDaInscricao].filter((l) => l !== null)
  return (
    <>
      <AvisoDeStatus evento={evento} />
      {acompanha ? (
        <Botao
          titulo={t('Acompanhar ao vivo')}
          icone="aoVivo"
          larguraTotal
          aoPressionar={() => router.push({ pathname: '/evento/[eventoId]/ao-vivo', params })}
        />
      ) : null}
      {topo}
      {organiza ? null : <InscricaoDoMembro evento={evento} comunidadeId={comunidadeId} />}

      <Secao
        titulo={t('Roteiro')}
        {...(evento.etapas.length > 0
          ? {
              acao: (
                <Texto variante="apoio" cor="textoSuave">
                  {formatarDuracao(evento.duracaoMin)}
                </Texto>
              ),
            }
          : {})}
      >
        {evento.etapas.length > 0 ? (
          <Cartao>
            <LinhaDoTempoDoRoteiro evento={evento} />
          </Cartao>
        ) : (
          <Texto variante="corpo" cor="textoSuave">
            {gerencia
              ? t('O roteiro ainda não tem etapas.')
              : t('O roteiro ainda não foi montado.')}
          </Texto>
        )}
        {gerencia ? (
          <View style={{ alignItems: 'center' }}>
            <Botao
              titulo={evento.etapas.length > 0 ? t('Mudar o roteiro') : t('Montar o roteiro')}
              variante="terciario"
              aoPressionar={() => router.push({ pathname: '/evento/[eventoId]/roteiro', params })}
            />
          </View>
        ) : null}
      </Secao>

      {/* Com "Dados do encontro" aberto, o dia, a hora e o local já estão nos campos: não repete. */}
      {editando ? null : (
        <Secao titulo={t('Quando e onde')}>
          <Cartao lista>
            <Lista>
              <LinhaDoDia evento={evento} comunidadeId={comunidadeId} />
              <LinhaDoLugar evento={evento} />
              {organiza ? null : repertorio}
              {organiza ? null : (
                <LinhaDeLista
                  icone="pessoas"
                  titulo={t('Quem serve')}
                  descricao={
                    servem === 0
                      ? t('Ninguém na escala ainda.')
                      : t('{{n}} pessoa', { n: servem, plural: '{{n}} pessoas' })
                  }
                  aoPressionar={() =>
                    router.push({ pathname: '/evento/[eventoId]/escala', params })
                  }
                />
              )}
            </Lista>
          </Cartao>
        </Secao>
      )}

      {depoisDoLugar}

      <SobreOEncontro evento={evento} />

      {organiza ? (
        <Secao titulo={t('Organizar')}>
          {edicao && podeEditar ? (
            <SecaoDadosDoEncontro evento={evento} comunidadeId={comunidadeId} edicao={edicao} />
          ) : null}
          {organizar.length > 0 ? (
            <Cartao lista>
              <Lista>{organizar}</Lista>
            </Cartao>
          ) : null}
        </Secao>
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
