import { useMutation, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import type { DetalheDaSerie } from '@/servicos/contratoDosEventos'
import { ehErroDaApi } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { CampoDeData, CampoDeHora } from '@/ui/CampoDeMomento'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { FolhaNaTela, MenuDeAcoes } from '@/ui/FolhaNaTela'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'
import {
  dataDoInstante,
  diaDaSemana,
  diasCurtos,
  formatarDataLocal,
  formatarDataPorExtenso,
  formatarDuracao,
  formatarHora,
  formatarQuando,
  hojeNoFuso,
  lerDataDigitada,
  lerHoraDigitada,
  type DataLocal,
} from '@/utilidades/datas'
import { parametro } from '@/utilidades/parametros'
import { voltarOu } from '@/ui/navegacao'

import { NoEncontro, usePode, usePodeEmAlgumMinisterio } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { naComunidade, useInvalidarEventos, useSerie } from './consultas'
import { EditorDeRegra } from './EditorDeRegra'
import { rascunhoDaRegra, regraDoRascunho, type RascunhoDaRegra } from './formulario'
import { ChipDoStatus } from './LinhaDoEvento'
import { descreverRegra } from './nomes'

/**
 * Rota `/serie/[serieId]` (3.4.6): a regra, as próximas datas, mudar a regra e encerrar. A
 * organização gerencia todas; quem lidera um ministério, as repetições dele (D92): a tela só sabe
 * de qual ministério a repetição é depois de abri-la, e a API confere de novo.
 */
export function TelaSerie() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const serieId = parametro(useLocalSearchParams<{ serieId: string }>().serieId)
  const talvez = podeEmAlgum('evento', 'editar')
  const serie = useSerie(comunidadeAtiva?.id ?? null, serieId, talvez)

  if (!comunidadeAtiva || !serieId) {
    return (
      <Tela pilha>
        <SemComunidade oQue="a repetição" />
      </Tela>
    )
  }
  // A API recusa a repetição do Geral ou de outro ministério para quem só lidera: 403, ou 404 (ela
  // não diz que a repetição existe). Tentar de novo daria sempre o mesmo: a saída é voltar.
  if (
    !talvez ||
    (ehErroDaApi(serie.error) && (serie.error.status === 403 || serie.error.status === 404))
  ) {
    return <SoQuemCuida />
  }
  if (serie.isPending) {
    return (
      <Tela pilha titulo={t('Repetição')}>
        <Esqueleto rotulo={t('Carregando a repetição')}>
          <CartaoDeEsqueleto titulo />
          <CartaoDeEsqueleto />
        </Esqueleto>
      </Tela>
    )
  }
  if (serie.error) {
    return (
      <Tela pilha titulo={t('Repetição')}>
        <ErroDaTela erro={serie.error} aoTentarDeNovo={() => void serie.refetch()} />
      </Tela>
    )
  }
  // As permissões dentro da repetição levam o ministério dela, como dentro de um encontro.
  return (
    <NoEncontro
      evento={{ ministerio: serie.data.ministerio_id ? { id: serie.data.ministerio_id } : null }}
    >
      <ConferirESerie serie={serie.data} comunidadeId={comunidadeAtiva.id} />
    </NoEncontro>
  )
}

export const TITULO_DE_SO_QUEM_CUIDA = paraTraduzir('Só quem cuida desta repetição pode ver')

function SoQuemCuida() {
  const { t } = useIdioma()
  return (
    <Tela pilha titulo={t('Repetição')}>
      <Aviso
        tipo="info"
        titulo={t(TITULO_DE_SO_QUEM_CUIDA)}
        // O "Voltar" do cabeçalho volta de onde a pessoa veio; aqui, o lugar onde as datas estão.
        acao={{ titulo: t('Ir para a Agenda'), aoPressionar: () => router.replace('/agenda') }}
      >
        {t(
          'Quem cuida é a organização ou quem lidera o ministério dela. Cada data da repetição aparece na Agenda como um encontro.',
        )}
      </Aviso>
    </Tela>
  )
}

function ConferirESerie({ serie, comunidadeId }: { serie: DetalheDaSerie; comunidadeId: string }) {
  const pode = usePode()
  if (!pode('evento', 'editar')) return <SoQuemCuida />
  return <Serie serie={serie} comunidadeId={comunidadeId} />
}

/** Nenhuma ocorrência saiu do rascunho: a série pode ser excluída (senão, só encerrada). */
function soRascunhos(serie: DetalheDaSerie): boolean {
  return serie.ocorrencias.length > 0 && serie.ocorrencias.every((o) => o.status === 'rascunho')
}

function primeiraMaiuscula(texto: string): string {
  return texto.charAt(0).toLocaleUpperCase('pt-BR') + texto.slice(1)
}

function Serie({ serie, comunidadeId }: { serie: DetalheDaSerie; comunidadeId: string }) {
  const { t, idioma } = useIdioma()
  const pode = usePode()
  const invalidar = useInvalidarEventos(comunidadeId)
  const [menu, setMenu] = useState(false)
  const [editandoRegra, setEditandoRegra] = useState(false)
  const [encerrando, setEncerrando] = useState(false)
  const hora = serie.hora_local.slice(0, 5)
  const ativa = serie.estado !== 'encerrada'
  const podeEncerrar = ativa && pode('evento', 'cancelar_ou_adiar')
  const podeExcluir = ativa && pode('evento', 'excluir') && soRascunhos(serie)

  const excluir = useMutation({
    mutationFn: () =>
      api.delete<{ ok: boolean; apagados: number }>(
        `${naComunidade(comunidadeId)}/series/${serie.id}`,
      ),
    onSuccess: async (r) => {
      await invalidar()
      mostrarToast({
        texto:
          r.apagados === 1
            ? t('Repetição excluída com o rascunho dela.')
            : t('Repetição excluída com os {{n}} rascunhos dela.', { n: r.apagados }),
      })
      voltarOu('/agenda')
    },
  })

  async function pedirExclusao() {
    const ok = await confirmar({
      titulo: t('Excluir esta repetição?'),
      mensagem: t(
        'Nenhuma data foi publicada: a repetição e todas as datas em rascunho somem, sem avisar ninguém. Não dá para desfazer.',
      ),
      confirmar: t('Excluir repetição'),
      destrutivo: true,
    })
    if (ok) excluir.mutate()
  }

  return (
    <Tela
      pilha
      titulo={serie.titulo}
      descricao={t('Encontros que se repetem')}
      {...(podeEncerrar || podeExcluir
        ? {
            acoes: (
              <BotaoIcone
                icone="maisAcoes"
                rotulo={t('Mais ações')}
                circular
                aoPressionar={() => setMenu(true)}
              />
            ),
          }
        : {})}
    >
      {excluir.error ? (
        <AvisoDeFalha erro={excluir.error} titulo={t('A repetição não foi excluída')} />
      ) : null}
      {!ativa ? (
        <Aviso tipo="info" titulo={t('Repetição encerrada')}>
          {serie.encerrada_em
            ? t(
                'Encerrada em {{data}}. Ela não recebe mais alterações; para continuar os encontros, crie uma repetição nova.',
                { data: formatarDataLocal(dataDoInstante(serie.encerrada_em, serie.fuso)) },
              )
            : t(
                'Ela não recebe mais alterações; para continuar os encontros, crie uma repetição nova.',
              )}
        </Aviso>
      ) : null}

      <CartaoDeVidro
        sobrancelha={t('Regra')}
        comecaComTitulo
        titulo={descreverRegra(serie.regra, hora, idioma)}
        {...(ativa
          ? {
              acoes: (
                <Botao
                  titulo={t('Editar regra')}
                  variante="terciario"
                  alinhado
                  aoPressionar={() => setEditandoRegra(true)}
                />
              ),
            }
          : {})}
      >
        <Texto variante="meta" cor="textoSuave">
          {serie.fim_em
            ? t('Desde {{inicio}} até {{fim}}. As datas são criadas com 6 meses de antecedência.', {
                inicio: formatarDataLocal(serie.inicio_em),
                fim: formatarDataLocal(serie.fim_em),
              })
            : t(
                'Desde {{inicio}}, sem data para acabar. As datas são criadas com 6 meses de antecedência.',
                { inicio: formatarDataLocal(serie.inicio_em) },
              )}
        </Texto>
      </CartaoDeVidro>

      {serie.ocorrencias.length === 0 ? (
        <EstadoVazio
          icone="agenda"
          titulo={t('Nenhuma data futura')}
          descricao={t(
            'A repetição não tem datas pela frente. Mude a regra para criar as próximas.',
          )}
          acao={
            ativa
              ? { titulo: t('Editar regra'), aoPressionar: () => setEditandoRegra(true) }
              : {
                  titulo: t('Ver a agenda'),
                  aoPressionar: () =>
                    router.push({ pathname: '/agenda', params: { vista: 'lista' } }),
                }
          }
        />
      ) : (
        <CartaoDeVidro sobrancelha={t('Próximas datas')} lista>
          <Lista>
            {serie.ocorrencias.slice(0, 12).map((o) => {
              const dia = dataDoInstante(o.inicio, serie.fuso)
              const descricao = [
                formatarHora(o.inicio, serie.fuso),
                formatarDuracao(serie.duracao_min),
                o.editadoIndividualmente ? t('editada à parte') : null,
              ]
                .filter(Boolean)
                .join(' · ')
              return (
                <LinhaDeLista
                  key={o.id}
                  data={{
                    dia: String(Number(dia.slice(8, 10))),
                    mes: diasCurtos(idioma)[diaDaSemana(dia)] ?? '',
                  }}
                  titulo={primeiraMaiuscula(formatarDataPorExtenso(dia, false, idioma))}
                  descricao={descricao}
                  extra={<ChipDoStatus status={o.status} />}
                  rotuloAcessivel={`${formatarQuando(o.inicio, serie.fuso, idioma)}. ${descricao}`}
                  aoPressionar={() =>
                    router.push({ pathname: '/evento/[eventoId]', params: { eventoId: o.id } })
                  }
                />
              )
            })}
          </Lista>
        </CartaoDeVidro>
      )}

      {ativa ? (
        <EditarRegra
          serie={serie}
          comunidadeId={comunidadeId}
          aberta={editandoRegra}
          aoFechar={() => setEditandoRegra(false)}
        />
      ) : null}
      {podeEncerrar ? (
        <EncerrarSerie
          serie={serie}
          comunidadeId={comunidadeId}
          aberta={encerrando}
          aoFechar={() => setEncerrando(false)}
        />
      ) : null}
      <MenuDeAcoes
        aberto={menu}
        titulo={t('Mais ações')}
        aoFechar={() => setMenu(false)}
        acoes={[
          podeEncerrar && {
            titulo: t('Encerrar a repetição'),
            icone: 'cancelar',
            descricao: t('Rascunhos somem e as datas publicadas são canceladas'),
            destrutiva: true,
            aoPressionar: () => setEncerrando(true),
          },
          podeExcluir && {
            titulo: t('Excluir repetição'),
            icone: 'excluir',
            descricao: t('Nenhuma data foi publicada ainda'),
            destrutiva: true,
            aoPressionar: () => void pedirExclusao(),
          },
        ]}
      />
    </Tela>
  )
}

/** Folha "Editar regra": dia, frequência, hora e a partir de quando valem. */
function EditarRegra({
  serie,
  comunidadeId,
  aberta,
  aoFechar,
}: {
  serie: DetalheDaSerie
  comunidadeId: string
  aberta: boolean
  aoFechar: () => void
}) {
  const { t, idioma } = useIdioma()
  const consultas = useQueryClient()
  const invalidar = useInvalidarEventos(comunidadeId)
  const [regra, setRegra] = useState<RascunhoDaRegra>(() =>
    rascunhoDaRegra(serie.regra, serie.fim_em),
  )
  const [hora, setHora] = useState<string | null>(serie.hora_local.slice(0, 5))
  const futuras = serie.ocorrencias.filter(
    (o) => o.status === 'rascunho' || o.status === 'publicado',
  )
  const [aPartirDe, setAPartirDe] = useState<string>('agora')
  const [erro, setErro] = useState<string | null>(null)
  const primeira = (
    serie.ocorrencias[0] ? dataDoInstante(serie.ocorrencias[0].inicio, serie.fuso) : serie.inicio_em
  ) as DataLocal

  const salvar = useMutation({
    mutationFn: (confirmarRecriacao: boolean) => {
      const { regra: nova } = regraDoRascunho(regra, primeira)
      const h = hora ? lerHoraDigitada(hora) : null
      return api.patch<{ afetadas: number; recriadas: number }>(
        `${naComunidade(comunidadeId)}/series/${serie.id}`,
        {
          versao: serie.versao,
          escopo: aPartirDe === 'agora' ? 'serie' : 'a_partir_de',
          ...(aPartirDe === 'agora' ? {} : { aPartirDoEvento: aPartirDe }),
          confirmarRecriacao,
          mudancas: {
            ...(nova ? { regra: nova } : {}),
            ...(h ? { horaLocal: h } : {}),
            fimEm: regra.fim.trim() ? lerDataDigitada(regra.fim) : null,
          },
        },
      )
    },
    onSuccess: async (r) => {
      mostrarToast({
        texto: t('Repetição atualizada: {{n}} data recriada.', {
          n: r.recriadas,
          plural: 'Repetição atualizada: {{n}} datas recriadas.',
        }),
      })
      aoFechar()
      await invalidar()
      await consultas.invalidateQueries({ queryKey: CHAVES.serie(comunidadeId, serie.id) })
    },
    onError: async (e) => {
      if (!ehErroDaApi(e, 'confirmar_recriacao')) return
      const ok = await confirmar({
        titulo: t('Recriar as próximas datas?'),
        mensagem: e.mensagem,
        confirmar: t('Recriar e perder as convocações'),
        destrutivo: true,
      })
      if (ok) salvar.mutate(true)
    },
  })

  return (
    <FolhaNaTela aberta={aberta} titulo={t('Editar regra')} aoFechar={aoFechar}>
      <Texto variante="corpo" cor="textoSuave">
        {t('As próximas datas que não foram editadas à parte são recriadas com a regra nova.')}
      </Texto>
      <EditorDeRegra
        regra={regra}
        aoMudar={setRegra}
        primeira={primeira}
        hora={hora ? lerHoraDigitada(hora) : null}
        semNaoRepete
      />
      <CampoDeHora rotulo={t('Hora de início')} valor={hora} aoMudar={setHora} erro={erro} />
      <ListaDeOpcoes
        rotulo={t('A partir de quando')}
        valor={aPartirDe}
        aoMudar={setAPartirDe}
        opcoes={[
          {
            valor: 'agora',
            rotulo: t('Toda a repetição, de agora em diante'),
            descricao: t('Vale para todas as próximas datas.'),
          },
          ...futuras.slice(0, 8).map((o) => ({
            valor: o.id,
            rotulo: t('A partir de {{quando}}', {
              quando: formatarQuando(o.inicio, serie.fuso, idioma),
            }),
            descricao: t('A repetição se divide nesta data; as anteriores ficam como estão.'),
          })),
        ]}
      />
      {salvar.error && !ehErroDaApi(salvar.error, 'confirmar_recriacao') ? (
        <AvisoDeFalha erro={salvar.error} titulo={t('A regra não mudou')} />
      ) : null}
      <Botao
        titulo={t('Salvar a regra')}
        tamanho="grande"
        larguraTotal
        carregando={salvar.isPending}
        aoPressionar={() => {
          if (!hora || !lerHoraDigitada(hora)) return setErro(t('Escolha a hora de início.'))
          setErro(null)
          salvar.mutate(false)
        }}
      />
    </FolhaNaTela>
  )
}

/** A próxima data que ainda vai acontecer (o padrão de "encerrar a partir de"). */
function proximaOcorrencia(serie: DetalheDaSerie): DataLocal {
  const agora = Date.now()
  const proxima = serie.ocorrencias.find(
    (o) =>
      new Date(o.inicio).getTime() >= agora &&
      (o.status === 'rascunho' || o.status === 'publicado' || o.status === 'adiado'),
  )
  return proxima ? dataDoInstante(proxima.inicio, serie.fuso) : hojeNoFuso(serie.fuso)
}

/** "2 datas canceladas e 1 rascunho apagado", para a confirmação depois de encerrar. */
function resumoDoEncerramento(r: { apagados: number; cancelados: number }, t: Traduzir): string {
  const partes = [
    r.cancelados
      ? t('{{n}} data cancelada', { n: r.cancelados, plural: '{{n}} datas canceladas' })
      : null,
    r.apagados
      ? t('{{n}} rascunho apagado', { n: r.apagados, plural: '{{n}} rascunhos apagados' })
      : null,
  ].filter((p): p is string => p !== null)
  return partes.length
    ? t('Repetição encerrada: {{partes}}.', {
        partes: partes.reduce((a, b) => t('{{a}} e {{b}}', { a, b })),
      })
    : t('Repetição encerrada.')
}

/** Folha "Encerrar a série": a partir de que dia, o motivo e o destrutivo cheio. */
function EncerrarSerie({
  serie,
  comunidadeId,
  aberta,
  aoFechar,
}: {
  serie: DetalheDaSerie
  comunidadeId: string
  aberta: boolean
  aoFechar: () => void
}) {
  const { t } = useIdioma()
  const invalidar = useInvalidarEventos(comunidadeId)
  const [data, setData] = useState<string | null>(() => proximaOcorrencia(serie))
  const [motivo, setMotivo] = useState('')
  const [erros, setErros] = useState<{ data?: string; motivo?: string }>({})
  const encerrar = useMutation({
    mutationFn: (corpo: { aPartirDe: string; motivo: string }) =>
      api.post<{ apagados: number; cancelados: number; estado: 'ativa' | 'encerrada' }>(
        `${naComunidade(comunidadeId)}/series/${serie.id}/encerrar`,
        corpo,
      ),
    onSuccess: async (r) => {
      await invalidar()
      mostrarToast({ texto: resumoDoEncerramento(r, t) })
      aoFechar()
      voltarOu('/agenda')
    },
  })

  async function pedir() {
    const d = data ? lerDataDigitada(data) : null
    const novos = {
      ...(d ? {} : { data: t('Escolha o dia a partir do qual a repetição acaba.') }),
      ...(motivo.trim().length >= 3 ? {} : { motivo: t('Explique o motivo.') }),
    }
    setErros(novos)
    if (!d || Object.keys(novos).length) return
    const ok = await confirmar({
      titulo: t('Encerrar a repetição?'),
      mensagem: t('Nenhuma data a partir de {{data}} vai acontecer. Não dá para desfazer.', {
        data: formatarDataLocal(d),
      }),
      confirmar: t('Encerrar a repetição'),
      destrutivo: true,
    })
    if (ok) encerrar.mutate({ aPartirDe: d, motivo: motivo.trim() })
  }

  return (
    <FolhaNaTela aberta={aberta} titulo={t('Encerrar a repetição')} aoFechar={aoFechar}>
      <Aviso tipo="alerta" titulo={t('Quem participa é avisado')}>
        {t(
          'A partir do dia escolhido, rascunhos somem e encontros publicados são cancelados com o motivo, que vai para quem está convocado e inscrito.',
        )}
      </Aviso>
      <CampoDeData
        rotulo={t('A partir do dia')}
        valor={data}
        aoMudar={setData}
        erro={erros.data ?? null}
        ajuda={t('Começa pela próxima data da repetição.')}
      />
      <Campo
        rotulo={t('Motivo')}
        value={motivo}
        onChangeText={setMotivo}
        erro={erros.motivo ?? null}
        multiline
        maxLength={500}
      />
      {encerrar.error ? (
        <AvisoDeFalha erro={encerrar.error} titulo={t('A repetição não foi encerrada')} />
      ) : null}
      <Botao
        titulo={t('Encerrar e avisar')}
        tamanho="grande"
        variante="destrutivoCheio"
        larguraTotal
        carregando={encerrar.isPending}
        aoPressionar={() => void pedir()}
      />
    </FolhaNaTela>
  )
}
