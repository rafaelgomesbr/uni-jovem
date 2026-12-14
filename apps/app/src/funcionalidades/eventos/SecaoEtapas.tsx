import { useMutation, useQueryClient } from '@tanstack/react-query'
import { duracaoTotal } from '@uj/dominio'
import { ESPACO, RAIO } from '@uj/tokens'
import { useState } from 'react'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { voltarOu } from '@/ui/navegacao'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { DetalheDoEvento, Etapa } from '@/servicos/contratoDosEventos'
import { Acordeao } from '@/ui/Acordeao'
import { anunciar } from '@/ui/anunciar'
import { Aviso } from '@/ui/Aviso'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { mover } from '@/ui/BotoesDeOrdem'
import { Campo } from '@/ui/Campo'
import { comOpacidade } from '@/ui/cor'
import { CampoDeDuracao } from '@/ui/CampoDeDuracao'
import { Cartao } from '@/ui/Cartao'
import { DURACOES_DA_ETAPA } from '@/ui/duracoes'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { ColunaDeHora, Lista, RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { ListaParaOrdenar } from '@/ui/ListaParaOrdenar'
import { Texto } from '@/ui/Texto'
import { sombra, useTema } from '@/ui/tema'
import { mostrarToast } from '@/ui/Toast'
import type { ItemDoRepertorio } from '@/servicos/contratoDoRepertorio'
import { compartilharTexto } from '@/utilidades/compartilhar'
import { confirmar } from '@/utilidades/confirmar'
import { formatarDuracao, formatarHora } from '@/utilidades/datas'

import { usePode } from '../comunidade/permissoes'
import { naComunidade, useInvalidarEventos } from './consultas'
import { FolhaDeConvocar, useTirarDaConvocacao } from './Convocacao'
import { funcaoNoIdioma } from './funcaoNoIdioma'
import { useConvocadosEmEspera, useRemovidasEmEspera } from './convocadosOtimistas'
import { montarListaUnica, primeiroNome } from './listaDeQuemVai'
import { LinhaDaPessoaNaEquipe } from './QuemVai'
import { reordenarEtapas } from './regras'
import { juntarNomes } from './respostas'
import { textoDoRoteiro } from './textoDoRoteiro'
import { useUsarModelo } from './UsarModelo'

interface Props {
  evento: DetalheDoEvento
  comunidadeId: string
  /** Estado vazio de quem não monta etapas: volta para o encontro. Padrão: voltar. */
  aoVerVisaoGeral?: () => void
}

/**
 * Roteiro (D78, D119): uma linha do tempo em que cada etapa é um ACORDEÃO, sem abrir outra tela.
 * Fechada, mostra a hora, o nome e "15 min, com Ana e Bruno"; a que está acontecendo ganha o ponto coral. Aberta, mostra a descrição e quem cuida; quem organiza
 * edita ali mesmo (nome, duração e descrição, "Salvar etapa"), chama e tira gente e tem o botão de
 * texto "Remover etapa". No fim, o total, "Adicionar etapa", "Mudar a ordem" (arrastar ou Subir e
 * Descer, com todas as etapas à vista) e "Apagar o roteiro inteiro" (D115). O encontro
 * novo nasce sem etapas (D81): o estado vazio oferece "Começar do zero" e "Usar um modelo".
 */
export function SecaoEtapas({
  evento,
  comunidadeId,
  aoVerVisaoGeral = () => voltarOu('/agenda'),
}: Props) {
  const { t } = useIdioma()
  const pode = usePode()
  const gerenciar = pode('etapa', 'gerenciar')
  const [adicionando, setAdicionando] = useState(false)
  const base = `${naComunidade(comunidadeId)}/eventos/${evento.id}`
  const invalidar = useInvalidarEventos(comunidadeId)
  const modelo = useUsarModelo(evento, comunidadeId)
  const folha = gerenciar ? (
    <>
      <NovaEtapa
        aberta={adicionando}
        aoFechar={() => setAdicionando(false)}
        base={base}
        aoCriar={() => invalidar(evento.id)}
      />
      {modelo.folha}
    </>
  ) : null

  if (evento.etapas.length === 0) {
    return (
      <>
        <EstadoVazio
          icone="etapas"
          titulo={gerenciar ? t('Monte o roteiro do dia') : t('O roteiro ainda não foi montado.')}
          descricao={
            gerenciar
              ? t(
                  'O roteiro é seu: comece do zero, etapa por etapa, ou parta de um modelo e ajuste.',
                )
              : t('Quando a organização montar, ele aparece aqui.')
          }
          acao={
            gerenciar
              ? {
                  titulo: t('Começar do zero'),
                  icone: 'adicionar',
                  aoPressionar: () => setAdicionando(true),
                }
              : {
                  titulo: t('Voltar ao encontro'),
                  variante: 'secundario',
                  aoPressionar: aoVerVisaoGeral,
                }
          }
          {...(gerenciar
            ? {
                acaoSecundaria: {
                  titulo: t('Usar um modelo'),
                  icone: 'modelo' as const,
                  aoPressionar: modelo.abrir,
                },
              }
            : {})}
        />
        {folha}
      </>
    )
  }

  return (
    <>
      <Cartao lista>
        <RoteiroDoEncontro
          evento={evento}
          comunidadeId={comunidadeId}
          aoAdicionar={() => setAdicionando(true)}
        />
      </Cartao>
      {gerenciar ? <CompartilharORoteiro evento={evento} comunidadeId={comunidadeId} /> : null}
      {folha}
    </>
  )
}

/**
 * "Compartilhar o roteiro" (D105): manda a ordem do dia inteira (a hora de cada etapa, quem conduz
 * e as músicas) pela folha de compartilhar do aparelho, do jeito que a liderança já digita no
 * WhatsApp. É outro conteúdo, não o "Compartilhar" do topo (dia, hora e local). As músicas são
 * lidas na hora do toque; sem internet, sai o que o aparelho já tinha (ou o roteiro sem elas).
 */
export function CompartilharORoteiro({
  evento,
  comunidadeId,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
}) {
  const { t, idioma } = useIdioma()
  const consultas = useQueryClient()
  const [montando, setMontando] = useState(false)

  async function compartilhar() {
    setMontando(true)
    const chave = CHAVES.repertorio(comunidadeId, evento.id)
    let musicas: ItemDoRepertorio[]
    try {
      musicas = await consultas.fetchQuery({
        queryKey: chave,
        queryFn: () =>
          api
            .get<{ itens: ItemDoRepertorio[] }>(
              `${naComunidade(comunidadeId)}/eventos/${evento.id}/repertorio`,
            )
            .then((r) => r.itens),
      })
    } catch {
      musicas = consultas.getQueryData<ItemDoRepertorio[]>(chave) ?? []
    }
    const r = await compartilharTexto(textoDoRoteiro(evento, musicas, t, idioma))
    setMontando(false)
    if (r === 'copiado') mostrarToast({ texto: t('Texto copiado.'), tipo: 'info' })
    else if (r === 'falhou')
      mostrarToast({ texto: t('Não foi possível compartilhar agora.'), tipo: 'erro' })
  }

  return (
    <View style={{ marginTop: ESPACO.e12, alignItems: 'flex-start' }}>
      <Botao
        titulo={t('Compartilhar o roteiro')}
        icone="compartilhar"
        variante="secundario"
        carregando={montando}
        dica={t('Manda a hora de cada etapa, quem conduz e as músicas.')}
        aoPressionar={() => void compartilhar()}
      />
    </View>
  )
}

/**
 * "Apagar o roteiro inteiro" (D115): pergunta, diz o que fica (a escala e o repertório) e apaga as
 * etapas de uma vez.
 */
export function useApagarORoteiro(evento: DetalheDoEvento, comunidadeId: string) {
  const { t } = useIdioma()
  const invalidar = useInvalidarEventos(comunidadeId)
  const apagar = useMutation({
    mutationFn: () => api.delete(`${naComunidade(comunidadeId)}/eventos/${evento.id}/etapas`),
    onSuccess: async () => {
      mostrarToast({ texto: t('Roteiro apagado.') })
      await invalidar(evento.id)
    },
  })
  async function pedir() {
    const ok = await confirmar({
      titulo: t('Apagar o roteiro inteiro?'),
      mensagem: t(
        'As {{n}} etapas somem. Quem foi convocado continua na escala, e as músicas continuam no repertório.',
        { n: evento.etapas.length },
      ),
      confirmar: t('Apagar o roteiro'),
      destrutivo: true,
    })
    if (ok) apagar.mutate()
  }
  return { pedir: () => void pedir(), apagando: apagar.isPending, erro: apagar.error }
}

/**
 * As etapas como acordeões, dentro de um cartão lista (aqui ou dentro do acordeão "Roteiro" da
 * conferência). Sozinho, sem cartão: quem o usa põe a moldura.
 */
export function RoteiroDoEncontro({
  evento,
  comunidadeId,
  aoAdicionar,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
  /** Sem ele, a conferência usa o "Adicionar etapa" do próprio roteiro. */
  aoAdicionar?: () => void
}) {
  const { t } = useIdioma()
  const pode = usePode()
  const consultas = useQueryClient()
  const invalidar = useInvalidarEventos(comunidadeId)
  const gerenciar = pode('etapa', 'gerenciar')
  const [adicionandoAqui, setAdicionandoAqui] = useState(false)
  const [ordenando, setOrdenando] = useState(false)
  const modelo = useUsarModelo(evento, comunidadeId)
  const chave = CHAVES.evento(comunidadeId, evento.id)
  const base = `${naComunidade(comunidadeId)}/eventos/${evento.id}`

  const reordenar = useMutation({
    mutationFn: (ids: string[]) => api.put(`${base}/etapas/ordem`, { ids }),
    onMutate: async (ids) => {
      await consultas.cancelQueries({ queryKey: chave })
      const anterior = consultas.getQueryData<DetalheDoEvento>(chave)
      if (anterior) consultas.setQueryData(chave, reordenarEtapas(anterior, ids))
      return { anterior }
    },
    onError: (_erro, _ids, contexto) => {
      if (contexto?.anterior) consultas.setQueryData(chave, contexto.anterior)
    },
    onSettled: () => invalidar(evento.id),
  })

  function moverEtapa(de: number, para: number) {
    const etapa = evento.etapas[de]
    if (!etapa) return
    const ids = mover(
      evento.etapas.map((e) => e.id),
      de,
      para,
    )
    reordenar.mutate(ids)
    anunciar(
      t('{{etapa}} agora é a etapa {{n}} de {{total}}.', {
        etapa: etapa.titulo,
        n: para + 1,
        total: ids.length,
      }),
    )
  }

  const apagar = useApagarORoteiro(evento, comunidadeId)

  const total = duracaoTotal(evento.etapas)
  const passou = evento.etapas.length > 0 && total > evento.duracaoMin
  const adicionar = aoAdicionar ?? (() => setAdicionandoAqui(true))

  if (evento.etapas.length === 0) {
    // Roteiro vazio (D81): duas portas visíveis, sem presumir nenhum formato.
    return (
      <View style={{ paddingHorizontal: RECUO_DA_LISTA.texto, paddingVertical: ESPACO.e12 }}>
        <Texto variante="corpo" cor="textoSuave">
          {gerenciar
            ? t('O roteiro do dia está vazio. Monte do seu jeito.')
            : t('O roteiro ainda não foi montado.')}
        </Texto>
        {gerenciar ? (
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: ESPACO.e12,
              marginTop: ESPACO.e12,
            }}
          >
            <Botao titulo={t('Começar do zero')} icone="adicionar" aoPressionar={adicionar} />
            <Botao
              titulo={t('Usar um modelo')}
              icone="modelo"
              variante="secundario"
              aoPressionar={modelo.abrir}
            />
          </View>
        ) : null}
        {gerenciar ? modelo.folha : null}
        {gerenciar && !aoAdicionar ? (
          <NovaEtapa
            aberta={adicionandoAqui}
            aoFechar={() => setAdicionandoAqui(false)}
            base={base}
            aoCriar={() => invalidar(evento.id)}
          />
        ) : null}
      </View>
    )
  }

  const varias = evento.etapas.length > 1
  const etapaDeAgora = etapaEmCurso(evento)
  if (ordenando && gerenciar && varias) {
    return (
      <View style={{ paddingBottom: ESPACO.e16 }}>
        {reordenar.error ? (
          <AvisoDeFalha erro={reordenar.error} titulo={t('A ordem não mudou')} />
        ) : null}
        <View style={{ paddingHorizontal: RECUO_DA_LISTA.texto, paddingVertical: ESPACO.e12 }}>
          <Texto variante="corpo">{t('Segure nos pontinhos e arraste, ou use as setas.')}</Texto>
        </View>
        <ListaParaOrdenar
          itens={evento.etapas.map((e) => ({
            id: e.id,
            titulo: e.titulo,
            apoio: `${formatarHora(e.inicioPrevisto, evento.fuso)} · ${formatarDuracao(e.duracaoMin)}`,
          }))}
          aoMover={moverEtapa}
        />
        <View style={{ paddingHorizontal: RECUO_DA_LISTA.texto, paddingTop: ESPACO.e12 }}>
          <Botao titulo={t('Pronto')} larguraTotal aoPressionar={() => setOrdenando(false)} />
        </View>
      </View>
    )
  }

  return (
    <View>
      {reordenar.error ? (
        <AvisoDeFalha erro={reordenar.error} titulo={t('A ordem não mudou')} />
      ) : null}
      {apagar.erro ? (
        <AvisoDeFalha erro={apagar.erro} titulo={t('O roteiro não foi apagado')} />
      ) : null}
      <View style={{ paddingVertical: ESPACO.e8 }}>
        {evento.etapas.map((etapa, i) => (
          <EtapaEmAcordeao
            key={etapa.id}
            etapa={etapa}
            evento={evento}
            comunidadeId={comunidadeId}
            posicao={i}
            gerenciar={gerenciar}
            agora={etapa.id === etapaDeAgora}
          />
        ))}
      </View>
      {gerenciar ? (
        <View
          style={{
            paddingHorizontal: RECUO_DA_LISTA.texto,
            paddingBottom: RECUO_DA_LISTA.texto,
            gap: ESPACO.e12,
          }}
        >
          <ParDeBotoes larguraMinima={LARGURA_DE_MUDAR_A_ORDEM}>
            {varias ? (
              <Botao
                titulo={t('Mudar a ordem')}
                variante="secundario"
                aoPressionar={() => setOrdenando(true)}
              />
            ) : null}
            <Botao titulo={t('Adicionar etapa')} variante="secundario" aoPressionar={adicionar} />
          </ParDeBotoes>
          <Texto variante="apoio" tabular>
            {t('Total {{total}} de {{previsto}} previstos', {
              total: formatarDuracao(total),
              previsto: formatarDuracao(evento.duracaoMin),
            })}
          </Texto>
        </View>
      ) : null}
      {passou ? (
        <View style={{ paddingHorizontal: RECUO_DA_LISTA.texto, paddingBottom: ESPACO.e12 }}>
          <Aviso tipo="alerta" titulo={t('As etapas passam da duração')}>
            {t(
              'Somam {{total}}, mais que os {{previsto}} previstos. Ajuste as etapas ou a duração do encontro.',
              { total: formatarDuracao(total), previsto: formatarDuracao(evento.duracaoMin) },
            )}
          </Aviso>
        </View>
      ) : null}
      {gerenciar && varias ? (
        <View style={{ paddingHorizontal: RECUO_DA_LISTA.texto, paddingBottom: ESPACO.e16 }}>
          <Botao
            titulo={t('Apagar o roteiro inteiro')}
            variante="destrutivo"
            tamanho="compacto"
            carregando={apagar.apagando}
            aoPressionar={apagar.pedir}
          />
        </View>
      ) : null}
      {gerenciar && !aoAdicionar ? (
        <NovaEtapa
          aberta={adicionandoAqui}
          aoFechar={() => setAdicionandoAqui(false)}
          base={base}
          aoCriar={() => invalidar(evento.id)}
        />
      ) : null}
    </View>
  )
}

/** Largura de "Adicionar etapa" na fonte padrão: abaixo dela os dois botões empilham. */
const LARGURA_DE_MUDAR_A_ORDEM = 148

/** Medidas da linha do tempo (D119): a coluna da hora, a do ponto e o fio que liga uma etapa à outra. */
const LINHA_DO_TEMPO = {
  altura: 66,
  antesDoTexto: 13,
  hora: 52,
  trilho: 22,
  ponto: 10,
  antesDoPonto: 6,
  halo: 5,
  fio: 2,
} as const

/** A etapa que está acontecendo agora, pelo relógio; só em encontro publicado. */
export function etapaEmCurso(
  evento: Pick<DetalheDoEvento, 'status' | 'etapas'>,
  agora: Date = new Date(),
): string | null {
  if (evento.status !== 'publicado') return null
  const t = agora.getTime()
  const atual = evento.etapas.find(
    (e) => Date.parse(e.inicioPrevisto) <= t && t < Date.parse(e.fimPrevisto),
  )
  return atual?.id ?? null
}

/** Uma etapa: o cabeçalho sempre à vista e, aberta, o que dá para ver e fazer ali mesmo. */
function EtapaEmAcordeao({
  etapa,
  evento,
  comunidadeId,
  posicao,
  gerenciar,
  agora,
}: {
  etapa: Etapa
  evento: DetalheDoEvento
  comunidadeId: string
  posicao: number
  gerenciar: boolean
  /** A etapa que está acontecendo: ponto coral com halo e "Agora." na linha de apoio. */
  agora: boolean
}) {
  const { t, idioma } = useIdioma()
  const { cores } = useTema()
  const [aberta, setAberta] = useState(false)
  const quantas = evento.etapas.length
  const pessoas = evento.atribuicoes.filter((a) => a.etapaId === etapa.id)
  const hora = formatarHora(etapa.inicioPrevisto, evento.fuso)
  const fim = formatarHora(etapa.fimPrevisto, evento.fuso)
  // Quem não tem o app (D122) entra no fim, com o nome como foi escrito.
  const deFora = etapa.responsavelDeFora?.trim() || null
  const nomes = juntarNomes(
    [...new Set(pessoas.map((p) => primeiroNome(p.nome))), ...(deFora ? [deFora] : [])],
    idioma,
  )
  // A função padrão ("Vocal", "integrante") sai no idioma; a escrita à mão, como foi escrita.
  const quem = [
    ...pessoas.map((p) => `${p.nome} (${funcaoNoIdioma(p.funcao, idioma)})`),
    ...(deFora ? [deFora] : []),
  ].join(', ')
  const duracao = formatarDuracao(etapa.duracaoMin)
  const resumo = nomes
    ? t('{{duracao}}, com {{nomes}}', { duracao, nomes })
    : t('{{duracao}}, ninguém ainda', { duracao })
  const partesDaFala = {
    n: posicao + 1,
    total: quantas,
    etapa: etapa.titulo,
    inicio: hora,
    fim,
    duracao,
    quem,
  }
  const falado = quem
    ? t(
        'Etapa {{n}} de {{total}}: {{etapa}}. Das {{inicio}} a {{fim}}, {{duracao}}. Com {{quem}}.',
        partesDaFala,
      )
    : t(
        'Etapa {{n}} de {{total}}: {{etapa}}. Das {{inicio}} a {{fim}}, {{duracao}}. Ninguém convocado.',
        partesDaFala,
      )
  return (
    <Acordeao
      recuo={RECUO_DA_LISTA.texto}
      aberto={aberta}
      aoAlternar={setAberta}
      rotuloRecolhido={t('{{fala}} Recolhida, toque para ver.', {
        fala: agora ? `${t('Agora.')} ${falado}` : falado,
      })}
      rotuloAberto={t('{{etapa}}. Aberta, toque para recolher.', { etapa: etapa.titulo })}
      cabecalho={() => (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            minHeight: LINHA_DO_TEMPO.altura,
            paddingTop: LINHA_DO_TEMPO.antesDoTexto,
          }}
        >
          <View style={{ minWidth: LINHA_DO_TEMPO.hora }}>
            <ColunaDeHora inicio={hora} />
          </View>
          <View style={{ width: LINHA_DO_TEMPO.trilho }}>
            {/* A linha desce até a próxima etapa. Com esta aberta, o conteúdo fica no caminho. */}
            {posicao < quantas - 1 && !aberta ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: (LINHA_DO_TEMPO.ponto - LINHA_DO_TEMPO.fio) / 2,
                  top: LINHA_DO_TEMPO.antesDoPonto + LINHA_DO_TEMPO.ponto + ESPACO.e4,
                  height: LINHA_DO_TEMPO.altura - LINHA_DO_TEMPO.ponto - ESPACO.e8,
                  width: LINHA_DO_TEMPO.fio,
                  borderRadius: RAIO.pilula,
                  backgroundColor: cores.separador,
                }}
              />
            ) : null}
            <View
              style={{
                width: LINHA_DO_TEMPO.ponto,
                height: LINHA_DO_TEMPO.ponto,
                marginTop: LINHA_DO_TEMPO.antesDoPonto,
                borderRadius: RAIO.pilula,
                backgroundColor: agora ? cores.primaria : cores.info,
                ...(agora
                  ? sombra(`0 0 0 ${LINHA_DO_TEMPO.halo}px ${comOpacidade(cores.primaria, 0.25)}`)
                  : {}),
              }}
            />
          </View>
          <View style={{ flex: 1, gap: ESPACO.e4 }}>
            <Texto variante="tituloItem">{etapa.titulo}</Texto>
            <Texto variante="apoio">
              {agora ? (
                <Texto variante="apoio" peso="forte" cor="destaque">
                  {`${t('Agora.')} `}
                </Texto>
              ) : null}
              {resumo}
            </Texto>
          </View>
        </View>
      )}
    >
      <CorpoDaEtapa
        key={`${etapa.id}-${etapa.versao}`}
        etapa={etapa}
        evento={evento}
        comunidadeId={comunidadeId}
        gerenciar={gerenciar}
      />
    </Acordeao>
  )
}

function CorpoDaEtapa({
  etapa,
  evento,
  comunidadeId,
  gerenciar,
}: {
  etapa: Etapa
  evento: DetalheDoEvento
  comunidadeId: string
  gerenciar: boolean
}) {
  const { t, idioma } = useIdioma()
  const pode = usePode()
  const invalidar = useInvalidarEventos(comunidadeId)
  const atribuir = pode('escala', 'atribuir')
  const [titulo, setTitulo] = useState(etapa.titulo)
  const [duracao, setDuracao] = useState(String(etapa.duracaoMin))
  const [descricao, setDescricao] = useState(etapa.descricao ?? '')
  const [deFora, setDeFora] = useState(etapa.responsavelDeFora ?? '')
  const [erro, setErro] = useState<string | null>(null)
  const [convocando, setConvocando] = useState(false)
  const tirar = useTirarDaConvocacao(evento, comunidadeId)
  const emEspera = useConvocadosEmEspera(evento.id)
  const removidas = useRemovidasEmEspera()
  const base = `${naComunidade(comunidadeId)}/eventos/${evento.id}/etapas/${etapa.id}`

  const salvar = useMutation({
    mutationFn: (corpo: object) => api.patch(base, { versao: etapa.versao, ...corpo }),
    onSuccess: async () => {
      mostrarToast({ texto: t('Etapa salva.') })
      await invalidar(evento.id)
    },
  })
  const remover = useMutation({
    mutationFn: () => api.delete(base),
    onSuccess: async () => {
      mostrarToast({ texto: t('Etapa removida.') })
      await invalidar(evento.id)
    },
  })

  async function pedirRemocao() {
    const ok = await confirmar({
      titulo: t('Remover a etapa {{etapa}}?', { etapa: etapa.titulo }),
      mensagem: t('As etapas seguintes sobem de posição e os horários são recalculados.'),
      confirmar: t('Remover etapa'),
      destrutivo: true,
    })
    if (ok) remover.mutate()
  }

  function enviar() {
    // A duração vem da lista: só o nome pode faltar.
    const falta = titulo.trim() ? null : t('Dê um nome à etapa.')
    setErro(falta)
    if (falta) return
    salvar.mutate({
      titulo: titulo.trim(),
      duracaoMin: Number(duracao),
      descricao: descricao.trim() || null,
      responsavelDeFora: deFora.trim() || null,
    })
  }

  const daEtapa = [
    ...evento.atribuicoes
      .filter((a) => !removidas.has(a.id))
      .map((a) => ({ ...a, emEspera: false })),
    ...emEspera.map((c) => ({
      id: c.chave,
      etapaId: c.etapaId,
      vinculoId: c.vinculoId,
      funcao: c.funcao,
      estado: 'pendente' as const,
      nome: c.nome,
      emEspera: true,
    })),
  ].filter((a) => a.etapaId === etapa.id)
  const pessoas = montarListaUnica(daEtapa, evento.etapas, idioma)
  const mudou =
    titulo.trim() !== etapa.titulo ||
    Number(duracao) !== etapa.duracaoMin ||
    (descricao.trim() || null) !== (etapa.descricao ?? null) ||
    (deFora.trim() || null) !== (etapa.responsavelDeFora ?? null)
  const deForaSalvo = etapa.responsavelDeFora?.trim() || null

  return (
    <View
      style={{
        paddingHorizontal: RECUO_DA_LISTA.texto,
        paddingBottom: ESPACO.e16,
        gap: ESPACO.e12,
      }}
    >
      {salvar.error ? (
        <AvisoDeFalha erro={salvar.error} titulo={t('A etapa não foi salva')} />
      ) : null}
      {remover.error ? (
        <AvisoDeFalha erro={remover.error} titulo={t('A etapa não foi removida')} />
      ) : null}

      {gerenciar ? (
        <>
          <Campo
            rotulo={t('Nome da etapa')}
            value={titulo}
            onChangeText={setTitulo}
            erro={erro}
            maxLength={120}
          />
          <CampoDeDuracao duracoes={DURACOES_DA_ETAPA} valor={duracao} aoMudar={setDuracao} />
          <Campo
            rotulo={t('Descrição')}
            opcional
            value={descricao}
            onChangeText={setDescricao}
            multiline
            maxLength={2000}
          />
          <CampoDeQuemEDeFora valor={deFora} aoMudar={setDeFora} />
          <View style={{ alignItems: 'flex-start' }}>
            <Botao
              titulo={t('Salvar etapa')}
              tamanho="compacto"
              variante="secundario"
              desabilitado={!mudou}
              carregando={salvar.isPending}
              rotuloAcessivel={t('Salvar a etapa {{etapa}}', { etapa: etapa.titulo })}
              aoPressionar={enviar}
            />
          </View>
        </>
      ) : etapa.descricao ? (
        <Texto variante="corpo">{etapa.descricao}</Texto>
      ) : null}

      <Texto variante="sobrancelha" cor="textoSuave">
        {t('Quem cuida')}
      </Texto>
      {/* Quem edita vê o nome no campo acima; os outros, aqui, junto da escala. */}
      {deForaSalvo && !gerenciar ? (
        <Texto variante="corpo">{t('{{nome}} (de fora do app)', { nome: deForaSalvo })}</Texto>
      ) : null}
      {pessoas.length ? (
        <Lista>
          {pessoas.map((p) => (
            <LinhaDaPessoaNaEquipe
              key={p.vinculoId}
              pessoa={p}
              aoTirar={atribuir ? (papeis) => tirar(p, papeis) : undefined}
            />
          ))}
        </Lista>
      ) : deForaSalvo ? null : (
        <Texto variante="corpo" cor="textoSuave">
          {t('Ninguém na escala ainda.')}
        </Texto>
      )}
      {atribuir ? (
        <View style={{ alignItems: 'flex-start' }}>
          <Botao
            titulo={t('Chamar alguém')}
            icone="adicionar"
            variante="terciario"
            alinhado
            rotuloAcessivel={t('Chamar alguém para {{etapa}}', { etapa: etapa.titulo })}
            aoPressionar={() => setConvocando(true)}
          />
        </View>
      ) : null}

      {gerenciar ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Botao
            titulo={t('Remover etapa')}
            variante="destrutivo"
            tamanho="compacto"
            rotuloAcessivel={t('Remover a etapa {{etapa}}', { etapa: etapa.titulo })}
            carregando={remover.isPending}
            aoPressionar={() => void pedirRemocao()}
          />
        </View>
      ) : null}

      {atribuir ? (
        <FolhaDeConvocar
          evento={evento}
          etapa={etapa}
          comunidadeId={comunidadeId}
          aberta={convocando}
          aoFechar={() => setConvocando(false)}
        />
      ) : null}
    </View>
  )
}

/** "Adicionar etapa" numa folha: Nome e Duração lado a lado (2 para 1) e "Salvar etapa". */
function NovaEtapa({
  aberta,
  aoFechar,
  base,
  aoCriar,
}: {
  aberta: boolean
  aoFechar: () => void
  base: string
  aoCriar: () => Promise<void>
}) {
  const { t } = useIdioma()
  const [titulo, setTitulo] = useState('')
  const [duracao, setDuracao] = useState('10')
  const [deFora, setDeFora] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const criar = useMutation({
    mutationFn: (corpo: { titulo: string; duracaoMin: number; responsavelDeFora: string | null }) =>
      api.post(`${base}/etapas`, corpo),
    onSuccess: aoCriar,
  })

  function salvar() {
    // A duração vem da lista: só o nome pode faltar.
    const falta = titulo.trim() ? null : t('Dê um nome à etapa.')
    setErro(falta)
    if (falta) return
    criar.mutate(
      {
        titulo: titulo.trim(),
        duracaoMin: Number(duracao),
        responsavelDeFora: deFora.trim() || null,
      },
      {
        onSuccess: () => {
          mostrarToast({ texto: t('Etapa {{etapa}} adicionada.', { etapa: titulo.trim() }) })
          setTitulo('')
          setDuracao('10')
          setDeFora('')
          aoFechar()
        },
      },
    )
  }

  return (
    <FolhaNaTela aberta={aberta} titulo={t('Adicionar etapa')} aoFechar={aoFechar}>
      <Campo
        rotulo={t('Nome da etapa')}
        value={titulo}
        onChangeText={setTitulo}
        erro={erro}
        exemplo={t('Louvor')}
        maxLength={120}
      />
      <CampoDeDuracao duracoes={DURACOES_DA_ETAPA} valor={duracao} aoMudar={setDuracao} />
      <CampoDeQuemEDeFora valor={deFora} aoMudar={setDeFora} />
      {criar.error ? <AvisoDeFalha erro={criar.error} titulo={t('A etapa não foi salva')} /> : null}
      <Botao
        titulo={t('Salvar etapa')}
        tamanho="grande"
        larguraTotal
        carregando={criar.isPending}
        aoPressionar={salvar}
      />
    </FolhaNaTela>
  )
}

/**
 * Quem conduz a etapa sem ter conta no app (D122): o pregador convidado, "diáconos", "Equipe de
 * Louvor". Quem tem o app continua sendo convocado em "Quem cuida", e recebe o aviso.
 */
function CampoDeQuemEDeFora({ valor, aoMudar }: { valor: string; aoMudar: (v: string) => void }) {
  const { t } = useIdioma()
  return (
    <Campo
      rotulo={t('Quem conduz, de fora do app')}
      opcional
      ajuda={t('Para quem não usa o app, como um pastor convidado ou um grupo.')}
      exemplo={t('Pr. Sérgio')}
      value={valor}
      onChangeText={aoMudar}
      maxLength={80}
    />
  )
}
