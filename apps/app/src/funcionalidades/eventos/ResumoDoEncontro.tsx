import { ehEtapaDeLouvor, resumoDaBanda, type Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { idiomaAtivo, traduzirPara, useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Acordeao } from '@/ui/Acordeao'
import { type AcaoDoMenu } from '@/ui/FolhaNaTela'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Icone } from '@/ui/Icone'
import { LinhaDeLista, Lista, SubtituloDaLista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { formatarHora } from '@/utilidades/datas'

import { usePode } from '../comunidade/permissoes'
import { useInscricoes } from '../inscricoes/consultas'
import { usePacoteDoEvento } from '../offline/ProvedorOffline'
import { CartaoDoRepertorioNoEncontro } from '../repertorio/CartaoDoRepertorioNoEncontro'
import { contarRespostas, juntarNomes } from './respostas'
import { faseDoEncontro, podeIrAoVivo } from './regras'
import { AvisoDeStatus, Preparacao, QuandoEOnde, SobreOEncontro } from './PartesDaPagina'
import { SecaoDadosDoEncontro, type EdicaoNoResumo } from './SecaoDadosDoEncontro'

/** "9 de 11 responderam. Faltam: Bruno e Camila. Falta: bateria.": a linha dos Convocados no Resumo. */
function resumoDosConvocadosDoEncontro(evento: DetalheDoEvento, idioma: Idioma): string {
  const r = contarRespostas(evento.atribuicoes)
  if (r.convocados === 0) return traduzirPara(idioma, 'Ninguém foi convocado para servir ainda.')
  const louvor = evento.etapas.find((e) => ehEtapaDeLouvor(e.titulo))
  const faltam = louvor
    ? resumoDaBanda(evento.atribuicoes.filter((a) => a.etapaId === louvor.id)).faltam
    : []
  return [
    // Uma vez só: com todos respondidos, "Todos responderam." no lugar da contagem.
    r.pendentes > 0
      ? traduzirPara(idioma, '{{responderam}} de {{convocados}} responderam. Faltam: {{nomes}}.', {
          responderam: r.responderam,
          convocados: r.convocados,
          nomes: juntarNomes(r.nomesPendentes, idioma),
        })
      : traduzirPara(idioma, 'Todos responderam.'),
    faltam.length > 0
      ? traduzirPara(idioma, 'Falta: {{funcoes}}.', {
          funcoes: faltam.map((f) => traduzirPara(idioma, f).toLocaleLowerCase()).join(', '),
        })
      : null,
  ]
    .filter(Boolean)
    .join(' ')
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

/** A linha "Quem vem participar: 12 inscritos", só para quem pode ler a lista (o número vem dela). */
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
      titulo={t('Quem vem participar')}
      descricao={texto}
      linhasDaDescricao={0}
      aoPressionar={() =>
        router.push({ pathname: '/evento/[eventoId]/inscricoes', params: { eventoId: evento.id } })
      }
    />
  )
}

/**
 * A aba Resumo da organização (D69, seção 3.4): quando e onde com "Como chegar", os Convocados
 * ("9 de 11 responderam. Faltam: ..."), o Louvor ("Montar o repertório"), o Check-in (de 2 h antes
 * até o fim), as Inscrições e a Preparação dobrada. Cada linha leva ao lugar onde se resolve.
 */
export function ResumoDoEncontro({
  evento,
  comunidadeId,
  aoVerConvocados,
  outrasCoisas = [],
  checkinNaBarra = false,
  edicao,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
  aoVerConvocados: () => void
  /** As ações que antes moravam no "Mais": aparecem aqui, sempre visíveis e com texto (D74). */
  outrasCoisas?: readonly AcaoDoMenu[]
  /** A barra já mostra "Marcar quem chegou": a linha igual do Resumo não aparece. */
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
  // Cancelado e encerrado não se editam (a API também recusa): sem a seção, sem convite a editar.
  const podeEditar =
    pode('evento', 'editar') && evento.status !== 'cancelado' && evento.status !== 'encerrado'
  return (
    <>
      <AvisoDeStatus evento={evento} />
      {edicao && podeEditar ? (
        <SecaoDadosDoEncontro evento={evento} comunidadeId={comunidadeId} edicao={edicao} />
      ) : null}
      {/* Com "Dados do encontro" aberto, o dia, a hora e o local já estão nos campos: não repete. */}
      {edicao && podeEditar && edicao.aberta ? null : <QuandoEOnde evento={evento} />}
      <CartaoDeVidro lista>
        <Lista>
          <LinhaDeLista
            icone="escalas"
            titulo={t('Quem serve')}
            descricao={resumoDosConvocadosDoEncontro(evento, idioma)}
            linhasDaDescricao={0}
            aoPressionar={aoVerConvocados}
          />
          {/* Com o botão na barra, a linha seria o mesmo caminho duas vezes (pedido do dono,
              30/11/2026, sem redundância). Sem a barra (encerrado, ou com a edição aberta), fica. */}
          {registraPresenca && noPeriodoDoCheckin && !checkinNaBarra ? (
            <LinhaDeLista
              icone="qr"
              titulo={t('Marcar quem chegou')}
              descricao={t('Pelo nome ou pelo QR')}
              aoPressionar={() => router.push({ pathname: '/evento/[eventoId]/checkin', params })}
            />
          ) : null}
          {pode('inscricao', 'ler_lista') ? (
            <LinhaDeInscricoes evento={evento} comunidadeId={comunidadeId} />
          ) : null}
        </Lista>
      </CartaoDeVidro>
      {/* D112: a diferença entre as duas listas, dita onde elas aparecem juntas. */}
      {pode('inscricao', 'ler_lista') ? (
        <Texto variante="legenda" cor="textoSuave">
          {t(
            'Convocado é quem a liderança chamou para uma função. Inscrito é quem avisou que vem participar. Quem foi convocado não precisa se inscrever.',
          )}
        </Texto>
      ) : null}
      <CartaoDoRepertorioNoEncontro evento={evento} comunidadeId={comunidadeId} />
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
      <Acordeao
        chave={`preparacao-${evento.id}`}
        cabecalho={() => (
          <View style={{ flex: 1, gap: ESPACO.e4 }}>
            <Texto variante="tituloItem">{t('Preparação')}</Texto>
            <Texto variante="meta" cor="textoSuave">
              {resumoDaPreparacao(evento, undefined, idioma)}
            </Texto>
          </View>
        )}
        rotuloRecolhido={t('Preparação: {{resumo}}. Recolhido.', {
          resumo: resumoDaPreparacao(evento, undefined, idioma),
        })}
        rotuloAberto={t('Preparação. Aberto.')}
      >
        <Preparacao evento={evento} comunidadeId={comunidadeId} />
      </Acordeao>
      <SobreOEncontro evento={evento} />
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
      <CartaoDeVidro lista>
        <Lista>
          {grupos.flatMap((g) => [
            ...(g ? [<SubtituloDaLista key={`g-${g}`} texto={g} />] : []),
            ...comuns.filter((i) => (i.grupo ?? '') === g).map(linha),
          ])}
          {destrutivas.map(linha)}
        </Lista>
      </CartaoDeVidro>
    </Secao>
  )
}
