import { useMutation, useQueryClient } from '@tanstack/react-query'
import { duracaoTotal } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { DetalheDoEvento, Etapa } from '@/servicos/contratoDosEventos'
import { Acordeao } from '@/ui/Acordeao'
import { anunciar } from '@/ui/anunciar'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { BotoesDeOrdem, mover } from '@/ui/BotoesDeOrdem'
import { Campo } from '@/ui/Campo'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { ColunaDeHora, Lista, RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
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
import { montarQuemVai, type PessoaNaLista } from './listaDeQuemVai'
import { LinhaDaPessoaNaEquipe } from './QuemVai'
import { reordenarEtapas } from './regras'
import { textoDoRoteiro } from './textoDoRoteiro'
import { useUsarModelo } from './UsarModelo'

interface Props {
  evento: DetalheDoEvento
  comunidadeId: string
  /** Estado vazio de quem não monta etapas: volta para o resumo. */
  aoVerVisaoGeral: () => void
}

/**
 * Roteiro (D78): cada etapa é um ACORDEÃO na própria aba, sem abrir outra tela. Fechada, mostra a
 * hora, o nome e "15 min · Com Ana, Bruno". Aberta, mostra a descrição e quem cuida; quem organiza
 * edita ali mesmo (nome, duração e descrição, "Salvar etapa"), sobe e desce a etapa, chama e tira
 * gente e tem o botão de texto "Remover etapa". No fim, o total e "Adicionar etapa". O encontro
 * novo nasce sem etapas (D81): o estado vazio oferece "Começar do zero" e "Usar um modelo".
 */
export function SecaoEtapas({ evento, comunidadeId, aoVerVisaoGeral }: Props) {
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
                  titulo: t('Ver o resumo'),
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
      <CartaoDeVidro lista>
        <RoteiroDoEncontro
          evento={evento}
          comunidadeId={comunidadeId}
          aoAdicionar={() => setAdicionando(true)}
        />
      </CartaoDeVidro>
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
function CompartilharORoteiro({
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

  return (
    <View>
      {reordenar.error ? (
        <AvisoDeFalha erro={reordenar.error} titulo={t('A ordem não mudou')} />
      ) : null}
      {evento.etapas.map((etapa, i) => (
        <View key={etapa.id}>
          {i > 0 ? <Divisor /> : null}
          <EtapaEmAcordeao
            etapa={etapa}
            evento={evento}
            comunidadeId={comunidadeId}
            posicao={i}
            gerenciar={gerenciar}
            aoMover={moverEtapa}
          />
        </View>
      ))}
      <View style={{ paddingHorizontal: RECUO_DA_LISTA.texto, paddingVertical: ESPACO.e12 }}>
        <Texto variante="apoio" tabular>
          {t('Total {{total}} de {{previsto}} previstos', {
            total: formatarDuracao(total),
            previsto: formatarDuracao(evento.duracaoMin),
          })}
        </Texto>
        {gerenciar ? (
          <View style={{ alignItems: 'flex-start' }}>
            <Botao
              titulo={t('Adicionar etapa')}
              icone="adicionar"
              variante="terciario"
              alinhado
              aoPressionar={adicionar}
            />
          </View>
        ) : null}
      </View>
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

function Divisor() {
  const { cores } = useTema()
  return (
    <View
      style={{
        height: StyleSheet.hairlineWidth,
        marginLeft: RECUO_DA_LISTA.texto,
        backgroundColor: cores.separador,
      }}
    />
  )
}

/** Uma etapa: o cabeçalho sempre à vista e, aberta, o que dá para ver e fazer ali mesmo. */
function EtapaEmAcordeao({
  etapa,
  evento,
  comunidadeId,
  posicao,
  gerenciar,
  aoMover,
}: {
  etapa: Etapa
  evento: DetalheDoEvento
  comunidadeId: string
  posicao: number
  gerenciar: boolean
  aoMover: (de: number, para: number) => void
}) {
  const { t, idioma } = useIdioma()
  const quantas = evento.etapas.length
  const pessoas = evento.atribuicoes.filter((a) => a.etapaId === etapa.id)
  const hora = formatarHora(etapa.inicioPrevisto, evento.fuso)
  const fim = formatarHora(etapa.fimPrevisto, evento.fuso)
  const nomes = pessoas.map((p) => p.nome.split(' ')[0]).join(', ')
  // A função padrão ("Vocal", "integrante") sai no idioma; a escrita à mão, como foi escrita.
  const quem = pessoas.map((p) => `${p.nome} (${funcaoNoIdioma(p.funcao, idioma)})`).join(', ')
  const duracao = formatarDuracao(etapa.duracaoMin)
  const resumo = `${duracao} · ${nomes ? t('Com {{nomes}}', { nomes }) : t('Ninguém convocado')}`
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
      rotuloRecolhido={t('{{fala}} Recolhida, toque para ver.', { fala: falado })}
      rotuloAberto={t('{{etapa}}. Aberta, toque para recolher.', { etapa: etapa.titulo })}
      cabecalho={() => (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e12 }}>
          {/* Horário em coluna fixa e tabular; linha primária 17/600 e secundária 15/400 suave (D83). */}
          <ColunaDeHora inicio={hora} />
          <View style={{ flex: 1, gap: ESPACO.e4 }}>
            <Texto variante="tituloItem">{etapa.titulo}</Texto>
            <Texto variante="apoio">{resumo}</Texto>
          </View>
        </View>
      )}
    >
      <CorpoDaEtapa
        key={`${etapa.id}-${etapa.versao}`}
        etapa={etapa}
        evento={evento}
        comunidadeId={comunidadeId}
        posicao={posicao}
        gerenciar={gerenciar}
        aoMover={aoMover}
      />
    </Acordeao>
  )
}

function CorpoDaEtapa({
  etapa,
  evento,
  comunidadeId,
  posicao,
  gerenciar,
  aoMover,
}: {
  etapa: Etapa
  evento: DetalheDoEvento
  comunidadeId: string
  posicao: number
  gerenciar: boolean
  aoMover: (de: number, para: number) => void
}) {
  const { t, idioma } = useIdioma()
  const pode = usePode()
  const invalidar = useInvalidarEventos(comunidadeId)
  const atribuir = pode('escala', 'atribuir')
  const [titulo, setTitulo] = useState(etapa.titulo)
  const [duracao, setDuracao] = useState(String(etapa.duracaoMin))
  const [descricao, setDescricao] = useState(etapa.descricao ?? '')
  const [erros, setErros] = useState<{ titulo?: string; duracao?: string }>({})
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
    const minutos = Number(duracao)
    const novos = {
      ...(titulo.trim() ? {} : { titulo: t('Dê um nome à etapa.') }),
      ...(Number.isInteger(minutos) && minutos >= 1 && minutos <= 600
        ? {}
        : { duracao: t('Use de 1 a 600 minutos.') }),
    }
    setErros(novos)
    if (Object.keys(novos).length) return
    salvar.mutate({
      titulo: titulo.trim(),
      duracaoMin: minutos,
      descricao: descricao.trim() || null,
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
  const { banda, equipe } = montarQuemVai(daEtapa, evento.etapas, idioma)
  const pessoas: PessoaNaLista[] = [...banda, ...equipe]
  const algumErro = !!(erros.titulo || erros.duracao)
  const mudou =
    titulo.trim() !== etapa.titulo ||
    Number(duracao) !== etapa.duracaoMin ||
    (descricao.trim() || null) !== (etapa.descricao ?? null)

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
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e12 }}>
            <View style={{ flex: 2 }}>
              <Campo
                rotulo={t('Nome da etapa')}
                value={titulo}
                onChangeText={setTitulo}
                erro={erros.titulo ?? null}
                maxLength={120}
                reservarApoio={algumErro}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Campo
                rotulo={t('Duração')}
                value={duracao}
                onChangeText={(v) => setDuracao(v.replace(/\D/g, ''))}
                erro={erros.duracao ?? null}
                sufixo="min"
                keyboardType="number-pad"
                maxLength={3}
                reservarApoio={algumErro}
              />
            </View>
          </View>
          <Campo
            rotulo={t('Descrição')}
            opcional
            value={descricao}
            onChangeText={setDescricao}
            multiline
            maxLength={2000}
          />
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
      {pessoas.length ? (
        <Lista>
          {pessoas.map((p) => (
            <LinhaDaPessoaNaEquipe
              key={p.vinculoId}
              pessoa={p}
              aoTirar={atribuir ? () => tirar(p, p.papeis) : undefined}
            />
          ))}
        </Lista>
      ) : (
        <Texto variante="corpo" cor="textoSuave">
          {t('Ninguém foi convocado para servir ainda.')}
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
          <BotoesDeOrdem
            nome={etapa.titulo}
            posicao={posicao}
            total={evento.etapas.length}
            aoSubir={() => aoMover(posicao, posicao - 1)}
            aoDescer={() => aoMover(posicao, posicao + 1)}
          />
          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <Botao
              titulo={t('Remover etapa')}
              variante="destrutivo"
              tamanho="compacto"
              rotuloAcessivel={t('Remover a etapa {{etapa}}', { etapa: etapa.titulo })}
              carregando={remover.isPending}
              aoPressionar={() => void pedirRemocao()}
            />
          </View>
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
  const [erros, setErros] = useState<{ titulo?: string; duracao?: string }>({})
  const criar = useMutation({
    mutationFn: (corpo: { titulo: string; duracaoMin: number }) =>
      api.post(`${base}/etapas`, corpo),
    onSuccess: aoCriar,
  })

  function salvar() {
    const minutos = Number(duracao)
    const novos = {
      ...(titulo.trim() ? {} : { titulo: t('Dê um nome à etapa.') }),
      ...(Number.isInteger(minutos) && minutos >= 1 && minutos <= 600
        ? {}
        : { duracao: t('Use de 1 a 600 minutos.') }),
    }
    setErros(novos)
    if (Object.keys(novos).length) return
    criar.mutate(
      { titulo: titulo.trim(), duracaoMin: minutos },
      {
        onSuccess: () => {
          mostrarToast({ texto: t('Etapa {{etapa}} adicionada.', { etapa: titulo.trim() }) })
          setTitulo('')
          setDuracao('10')
          aoFechar()
        },
      },
    )
  }

  const algumErro = !!(erros.titulo || erros.duracao)
  return (
    <FolhaNaTela aberta={aberta} titulo={t('Adicionar etapa')} aoFechar={aoFechar}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e12 }}>
        <View style={{ flex: 2 }}>
          <Campo
            rotulo={t('Nome da etapa')}
            value={titulo}
            onChangeText={setTitulo}
            erro={erros.titulo ?? null}
            exemplo={t('Louvor')}
            maxLength={120}
            reservarApoio={algumErro}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Campo
            rotulo={t('Duração')}
            value={duracao}
            onChangeText={setDuracao}
            erro={erros.duracao ?? null}
            sufixo="min"
            keyboardType="number-pad"
            maxLength={3}
            reservarApoio={algumErro}
          />
        </View>
      </View>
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
