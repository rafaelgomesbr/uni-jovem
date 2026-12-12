import { useMutation } from '@tanstack/react-query'
import { areaDeInteresse, NOME_DA_FUNCAO_NO_MINISTERIO } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useRef, useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import { guardadosDoMinisterio, type GuardadoNoMinisterio } from '@/servicos/contratoDasPontas'
import type { DetalheDoMinisterio, PessoaDoMinisterio } from '@/servicos/contratoDosMinisterios'
import { ehErroDaApi } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { mostrarDesfazer } from '@/ui/ToastComDesfazer'
import { confirmar } from '@/utilidades/confirmar'
import { formatarHora } from '@/utilidades/datas'
import { parametro } from '@/utilidades/parametros'

import { dataCurtaDoEncontro } from '../agenda/semanas'
import { useFusoDaComunidade, usePessoasAtivas } from '../comunidade/consultas'
import { useOrganizaAComunidade, useSoParaConsulta } from '../comunidade/permissoes'
import { SeletorDePessoa } from '../comunidade/SeletorDePessoa'
import { primeiroNome } from '../interesses/acompanhamento'
import { useQuemQuerAjudar, type PessoaInteressada } from '../interesses/consultas'
import { SemComunidade } from '../navegacao/SemComunidade'
import { NOME_DO_STATUS } from '../eventos/nomes'
import { usePermissoesDaFrequencia } from '../frequencia/permissoes'
import { chamadasDosMinisterios, useInvalidarMinisterios, useMinisterio } from './consultas'
import { quemConvidaNoMinisterio } from './convites'
import { SecaoConvitesDoMinisterio } from './SecaoConvitesDoMinisterio'
import { SecaoPedidosParaEntrar } from './SecaoPedidosParaEntrar'
import {
  frasesDoMinisterio,
  fraseDosEncontrosFuturos,
  mensagemDeSairDoMinisterio,
  nomesEmFrase,
  seloDaMinhaFuncao,
  textoDasPessoas,
} from './textos'

/** Ninguém se nomeia líder (S1 na API): a frase que explica por que o próprio nome não aparece. */
export const FRASE_DE_NAO_SE_NOMEAR = paraTraduzir(
  'Outra pessoa da organização precisa nomear você.',
)

/** Rota `/ministerios/[ministerioId]`: a página de um ministério (ADR 0010). */
export function TelaMinisterio() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const ministerioId = parametro(useLocalSearchParams<{ ministerioId: string }>().ministerioId)
  if (!comunidadeAtiva || !ministerioId) {
    return (
      <Tela pilha titulo={t('Ministério')}>
        <SemComunidade oQue={t('o ministério')} />
      </Tela>
    )
  }
  return <Carregar comunidadeId={comunidadeAtiva.id} ministerioId={ministerioId} />
}

function Carregar({ comunidadeId, ministerioId }: { comunidadeId: string; ministerioId: string }) {
  const { t } = useIdioma()
  const detalhe = useMinisterio(comunidadeId, ministerioId)
  if (detalhe.isPending) {
    return (
      <Tela pilha titulo={t('Ministério')}>
        <Esqueleto rotulo={t('Carregando o ministério')}>
          <View style={{ gap: ESPACO.e16 }}>
            <LinhaDeEsqueleto altura={88} />
            <LinhaDeEsqueleto altura={72} />
            <LinhaDeEsqueleto altura={72} />
          </View>
        </Esqueleto>
      </Tela>
    )
  }
  if (!detalhe.data) {
    // Ministério de outra comunidade ou que a pessoa não vê: a mesma frase do 404, sem termo técnico.
    const sumiu = ehErroDaApi(detalhe.error) && detalhe.error.status === 404
    return (
      <Tela pilha titulo={t('Ministério')}>
        {sumiu ? (
          <EstadoVazio
            icone="comunidade"
            titulo={t('Não deu para abrir este ministério.')}
            descricao={t('Ele pode ter saído da igreja ou você mudou de comunidade.')}
            acao={{
              titulo: t('Ver os ministérios'),
              aoPressionar: () => router.replace('/ministerios'),
            }}
          />
        ) : (
          <AvisoDeFalha
            erro={detalhe.error}
            titulo={t('Não deu para abrir o ministério.')}
            mensagem={t('Confira a internet e tente de novo.')}
            aoTentarDeNovo={() => void detalhe.refetch()}
          />
        )}
      </Tela>
    )
  }
  return <Pagina comunidadeId={comunidadeId} m={detalhe.data} />
}

/** Arquivar ou reativar; ao arquivar com encontros pela frente, para onde eles vão. */
interface PedidoDeArquivar {
  arquivado: boolean
  futurosParaOGeral?: boolean
}

/** Uma pessoa que está entrando no ministério e ainda espera a contagem do Desfazer. */
interface Entrando {
  vinculoId: string
  nome: string
  vez: number
}

/**
 * A página do ministério: quem lidera, as pessoas, os próximos encontros (tocar abre o encontro) e
 * "Quem quer ajudar" das áreas dele, com "Trazer para o ministério". Cada botão aparece conforme os
 * `posso*` que a API mandou: a organização monta e nomeia líderes; o líder acrescenta e tira membros.
 * Acrescentar, tirar e nomear têm Desfazer (D74); tirar a liderança pergunta antes.
 */
function Pagina({ comunidadeId, m }: { comunidadeId: string; m: DetalheDoMinisterio }) {
  const { t, idioma } = useIdioma()
  const fuso = useFusoDaComunidade()
  const invalidar = useInvalidarMinisterios(comunidadeId)
  const [tiradas, setTiradas] = useState<ReadonlySet<string>>(new Set())
  const [entrando, setEntrando] = useState<readonly Entrando[]>([])
  const [promovidas, setPromovidas] = useState<ReadonlySet<string>>(new Set())
  const [aberta, setAberta] = useState<string | null>(null)
  const [acrescentando, setAcrescentando] = useState(false)
  const [nomeandoLider, setNomeandoLider] = useState(false)
  // Quem está virando líder sem ser do ministério ainda (o PUT de líder também acrescenta).
  const [lideresNovos, setLideresNovos] = useState<readonly Entrando[]>([])
  const [perguntandoArquivar, setPerguntandoArquivar] = useState(false)
  // A pessoa pediu para sair: a página já mostra como fica, até a contagem do Desfazer acabar.
  const [saindo, setSaindo] = useState(false)
  const { conta, comunidadeAtiva } = useSessao()
  const soConsulta = useSoParaConsulta()
  // Convidar por link (WhatsApp): a organização e o líder deste ministério.
  const convida = quemConvidaNoMinisterio({
    papel: comunidadeAtiva?.papel,
    ministerio: m,
    soConsulta,
  }).pode
  const pessoasDaIgreja = usePessoasAtivas(comunidadeId)
  const meuVinculo = pessoasDaIgreja.pessoas.find((p) => p.contaId === conta?.id)?.vinculoId ?? null
  const vez = useRef(0)
  const interessados = useQuemQuerAjudar(
    comunidadeId,
    m.possoGerenciarMembros && m.areas.length > 0,
  )

  const arquivar = useMutation({
    mutationFn: ({ arquivado, futurosParaOGeral }: PedidoDeArquivar) =>
      chamadasDosMinisterios.editar(comunidadeId, m.id, {
        versao: m.versao,
        arquivado,
        ...(futurosParaOGeral !== undefined ? { futurosParaOGeral } : {}),
      }),
    onSuccess: async (_r, { arquivado, futurosParaOGeral }) => {
      setPerguntandoArquivar(false)
      await invalidar()
      mostrarToast({
        texto: !arquivado
          ? t('Ministério {{nome}} reativado.', { nome: m.nome })
          : futurosParaOGeral
            ? t('Ministério {{nome}} arquivado. Os próximos encontros passaram para o Geral.', {
                nome: m.nome,
              })
            : t('Ministério {{nome}} arquivado. Os encontros continuam com o nome dele.', {
                nome: m.nome,
              }),
      })
    },
  })
  // Reativar com um nome que outro ministério ativo já usa: a saída é mudar o nome antes.
  const nomeRepetidoAoReativar =
    ehErroDaApi(arquivar.error, 'nome_repetido') && arquivar.variables?.arquivado === false
  const tirarLider = useMutation({
    mutationFn: (vinculoId: string) =>
      chamadasDosMinisterios.tirarLider(comunidadeId, m.id, vinculoId),
    onSuccess: async (_r, vinculoId) => {
      await invalidar()
      const guardado = guardados.find((p) => p.vinculoId === vinculoId)
      if (guardado) {
        mostrarToast({
          texto: frasesDoMinisterio.tirandoLiderGuardado(primeiroNome(guardado.nome), t),
        })
        return
      }
      const nome = [...m.lideres].find((p) => p.vinculoId === vinculoId)?.nome ?? t('A pessoa')
      mostrarToast({ texto: frasesDoMinisterio.tirandoLider(primeiroNome(nome), t) })
    },
  })

  // C3: participações de pessoas desativadas, guardadas para quando voltarem (só a organização vê).
  // Não entram em líderes, membros nem na contagem: não são participação ativa.
  const guardados = m.possoNomearLider ? guardadosDoMinisterio(m) : []
  // O que a tela mostra: o servidor, com o que ainda espera a contagem do Desfazer.
  const participantes = new Set([...m.lideres, ...m.membros].map((p) => p.vinculoId))
  const tiradasOuEu = saindo && meuVinculo ? new Set([...tiradas, meuVinculo]) : tiradas
  const lideres = [
    ...m.lideres,
    ...m.membros
      .filter((p) => promovidas.has(p.vinculoId))
      .map((p) => ({ ...p, funcao: 'lider' as const })),
  ].filter((p) => !tiradasOuEu.has(p.vinculoId))
  const membros = m.membros.filter(
    (p) => !tiradasOuEu.has(p.vinculoId) && !promovidas.has(p.vinculoId),
  )
  const novos = entrando.filter((e) => !participantes.has(e.vinculoId))
  const lideresDeFora = lideresNovos.filter((e) => !participantes.has(e.vinculoId))
  const total = lideres.length + membros.length + novos.length + lideresDeFora.length
  const minhaFuncao = saindo ? null : m.minhaFuncao
  const organiza = useOrganizaAComunidade()
  const { verSumidos } = usePermissoesDaFrequencia()
  // F23: quem lidera ESTE ministério (ou a organização) tem o caminho fixo para os sumidos dele.
  const veSumidosDoMinisterio = verSumidos && !m.arquivado && (minhaFuncao === 'lider' || organiza)

  function devolver(ids: readonly string[]) {
    setTiradas((atual) => new Set([...atual].filter((id) => !ids.includes(id))))
  }
  function esquecerEntrada(daVez: number) {
    setEntrando((atual) => atual.filter((e) => e.vez !== daVez))
  }
  function esquecerPromocao(vinculoId: string) {
    setPromovidas((atual) => new Set([...atual].filter((id) => id !== vinculoId)))
  }

  function acrescentar(vinculoId: string, nome: string) {
    const daVez = ++vez.current
    setEntrando((atual) => [...atual, { vinculoId, nome, vez: daVez }])
    const ela = primeiroNome(nome)
    mostrarDesfazer({
      texto: frasesDoMinisterio.acrescentando(ela, m.nome, t),
      textoDaFalha: t('Não deu para acrescentar {{ela}}. Toque em Tentar de novo.', { ela }),
      aoDesfazer: () => esquecerEntrada(daVez),
      aoFalhar: () => esquecerEntrada(daVez),
      aoConfirmar: async () => {
        await chamadasDosMinisterios.acrescentar(comunidadeId, m.id, vinculoId)
        await invalidar()
        esquecerEntrada(daVez)
      },
    })
  }

  function tirar(p: PessoaDoMinisterio) {
    setAberta(null)
    setTiradas((atual) => new Set([...atual, p.vinculoId]))
    const ela = primeiroNome(p.nome)
    mostrarDesfazer({
      texto: frasesDoMinisterio.tirando(ela, m.nome, t),
      textoDaFalha: t('Não deu para tirar {{ela}} do ministério. Toque em Tentar de novo.', {
        ela,
      }),
      aoDesfazer: () => devolver([p.vinculoId]),
      aoFalhar: () => devolver([p.vinculoId]),
      aoConfirmar: async () => {
        await chamadasDosMinisterios.tirar(comunidadeId, m.id, p.vinculoId)
        await invalidar()
        devolver([p.vinculoId])
      },
    })
  }

  async function pedirParaTirar(p: PessoaDoMinisterio) {
    // Tirar um líder do ministério tira também a liderança: pergunta antes, em frase inteira.
    if (p.funcao === 'lider') {
      const ok = await confirmar({
        titulo: t('Tirar {{ela}} do ministério?', { ela: primeiroNome(p.nome) }),
        mensagem: t(
          '{{ela}} é líder do ministério {{nome}}. Saindo, deixa de organizar os encontros dele.',
          { ela: primeiroNome(p.nome), nome: m.nome },
        ),
        confirmar: t('Tirar do ministério'),
        destrutivo: true,
      })
      if (!ok) return
    }
    tirar(p)
  }

  function nomear(p: PessoaDoMinisterio) {
    setAberta(null)
    setPromovidas((atual) => new Set([...atual, p.vinculoId]))
    const ela = primeiroNome(p.nome)
    mostrarDesfazer({
      texto: frasesDoMinisterio.nomeando(ela, m.nome, t),
      textoDaFalha: t('Não deu para nomear {{ela}} líder. Toque em Tentar de novo.', { ela }),
      aoDesfazer: () => esquecerPromocao(p.vinculoId),
      aoFalhar: () => esquecerPromocao(p.vinculoId),
      aoConfirmar: async () => {
        await chamadasDosMinisterios.nomearLider(comunidadeId, m.id, p.vinculoId)
        await invalidar()
        esquecerPromocao(p.vinculoId)
      },
    })
  }

  /** "Nomear líder" no ministério sem líder: a pessoa pode não estar nele ainda (o PUT acrescenta). */
  function nomearDeFora(vinculoId: string, nome: string) {
    const participante = [...m.lideres, ...m.membros].find((p) => p.vinculoId === vinculoId)
    if (participante) return nomear(participante)
    const daVez = ++vez.current
    setLideresNovos((atual) => [...atual, { vinculoId, nome, vez: daVez }])
    const ela = primeiroNome(nome)
    const esquecer = () => setLideresNovos((atual) => atual.filter((e) => e.vez !== daVez))
    mostrarDesfazer({
      texto: frasesDoMinisterio.nomeando(ela, m.nome, t),
      textoDaFalha: t('Não deu para nomear {{ela}} líder. Toque em Tentar de novo.', { ela }),
      aoDesfazer: esquecer,
      aoFalhar: esquecer,
      aoConfirmar: async () => {
        await chamadasDosMinisterios.nomearLider(comunidadeId, m.id, vinculoId)
        await invalidar()
        esquecer()
      },
    })
  }

  /** Sair do ministério sozinho: pergunta, mostra já fora e só chama a API depois do Desfazer. */
  async function pedirParaSair() {
    if (!meuVinculo) return
    const lider = m.minhaFuncao === 'lider'
    const ultimoLider = lider && !m.lideres.some((p) => p.vinculoId !== meuVinculo)
    const ok = await confirmar({
      titulo: t('Sair do ministério {{nome}}?', { nome: m.nome }),
      mensagem: mensagemDeSairDoMinisterio(m.nome, { lider, ultimoLider }, t),
      confirmar: t('Sair do ministério'),
      destrutivo: true,
    })
    if (!ok) return
    const eu = meuVinculo
    setSaindo(true)
    mostrarDesfazer({
      texto: t('Saindo do ministério {{nome}}.', { nome: m.nome }),
      textoDaFalha: t('Não deu para sair do ministério. Toque em Tentar de novo.'),
      aoDesfazer: () => setSaindo(false),
      aoFalhar: () => setSaindo(false),
      aoConfirmar: async () => {
        await chamadasDosMinisterios.tirar(comunidadeId, m.id, eu)
        await invalidar()
        setSaindo(false)
      },
    })
  }

  /** "Quero participar": o Tenho interesse já com as áreas deste ministério marcadas. */
  function quererParticipar() {
    router.push({
      pathname: '/tenho-interesse',
      params: m.areas.length > 0 ? { areas: m.areas.join(',') } : {},
    })
  }

  async function pedirParaTirarLideranca(p: PessoaDoMinisterio) {
    const ela = primeiroNome(p.nome)
    const ok = await confirmar({
      titulo: t('Tirar a liderança de {{ela}}?', { ela }),
      mensagem: t(
        '{{ela}} continua no ministério {{nome}} como membro, mas deixa de organizar os encontros dele.',
        { ela, nome: m.nome },
      ),
      confirmar: t('Tirar a liderança'),
      destrutivo: true,
    })
    if (!ok) return
    setAberta(null)
    tirarLider.mutate(p.vinculoId)
  }

  /** O líder desativado (C3): a liderança guardada sai; se ele for reativado, volta como membro. */
  async function pedirParaTirarLiderancaGuardada(p: GuardadoNoMinisterio) {
    const ela = primeiroNome(p.nome)
    const ok = await confirmar({
      titulo: t('Tirar a liderança de {{ela}}?', { ela }),
      mensagem: t(
        '{{ela}} está desativado na comunidade. Se voltar, volta ao ministério {{nome}} como membro, sem organizar os encontros dele.',
        { ela, nome: m.nome },
      ),
      confirmar: t('Tirar a liderança'),
      destrutivo: true,
    })
    if (ok) tirarLider.mutate(p.vinculoId)
  }

  async function pedirParaArquivar() {
    // Com encontros pela frente, a pessoa escolhe o destino deles numa folha (três saídas).
    if (futuros > 0) {
      arquivar.reset()
      setPerguntandoArquivar(true)
      return
    }
    const ok = await confirmar({
      titulo: t('Arquivar o ministério {{nome}}?', { nome: m.nome }),
      mensagem: t(
        'Ele sai da lista e os líderes deixam de organizar os encontros dele. Os encontros que já existem continuam com o nome. Dá para reativar depois.',
      ),
      confirmar: t('Arquivar'),
      destrutivo: true,
    })
    if (ok) arquivar.mutate({ arquivado: true })
  }

  const futuros = m.encontrosFuturos ?? m.proximosEncontros.length
  const selo = seloDaMinhaFuncao(minhaFuncao)
  const selecionada = [...lideres, ...membros].find((p) => p.vinculoId === aberta) ?? null
  const areas = m.areas.map((a) => areaDeInteresse(a)?.nome ?? a)
  const paraTrazer = (interessados.data?.pessoas ?? []).filter(
    (p) =>
      p.ministerios.some(
        (x) => x.id === m.id && !x.jaParticipa && !participantes.has(p.vinculoId),
      ) && !entrando.some((e) => e.vinculoId === p.vinculoId),
  )
  const novoEncontro = () => router.push({ pathname: '/evento/novo', params: { ministerio: m.id } })
  const editarMinisterio = (reativar = false) =>
    router.push({
      pathname: '/ministerios/[ministerioId]/editar',
      params: { ministerioId: m.id, ...(reativar ? { reativar: '1' } : {}) },
    })

  return (
    <Tela
      pilha
      titulo={m.nome}
      descricao={textoDasPessoas(total, t)}
      {...(m.possoGerenciar
        ? {
            acoes: (
              <BotaoIcone
                icone="editar"
                texto={t('Editar')}
                rotulo={t('Editar o ministério')}
                dica={t('Muda o nome, a descrição e as áreas ligadas.')}
                aoPressionar={() => editarMinisterio()}
              />
            ),
          }
        : {})}
    >
      {m.arquivado ? (
        <Aviso
          tipo="alerta"
          titulo={t('Ministério arquivado')}
          {...(m.possoGerenciar
            ? {
                acao: {
                  titulo: t('Reativar o ministério'),
                  aoPressionar: () => arquivar.mutate({ arquivado: false }),
                },
              }
            : {})}
        >
          {t(
            'Ele não recebe encontros nem pessoas novas, e os líderes não organizam os encontros dele.',
          )}
        </Aviso>
      ) : null}
      {nomeRepetidoAoReativar ? (
        <Aviso
          tipo="erro"
          titulo={t('Já existe um ministério com este nome')}
          acao={{
            titulo: t('Mudar o nome e reativar'),
            aoPressionar: () => editarMinisterio(true),
          }}
        >
          {t(
            'Outro ministério ativo já se chama {{nome}}. Para reativar este, escolha um nome diferente.',
            { nome: m.nome },
          )}
        </Aviso>
      ) : arquivar.error && !perguntandoArquivar ? (
        <AvisoDeFalha erro={arquivar.error} titulo={t('Não deu para mudar o ministério')} />
      ) : null}
      {tirarLider.error ? (
        <AvisoDeFalha erro={tirarLider.error} titulo={t('Não deu para tirar a liderança')} />
      ) : null}

      {selo || m.descricao || areas.length > 0 ? (
        <View style={{ gap: ESPACO.e8 }}>
          {selo ? (
            <View style={{ flexDirection: 'row' }}>
              <Chip texto={selo.texto} tom={selo.tom} icone={selo.icone} />
            </View>
          ) : null}
          {m.descricao ? <Texto variante="corpo">{m.descricao}</Texto> : null}
          {areas.length > 0 ? (
            <Texto variante="apoio" cor="textoSuave">
              {t('Ligado às áreas do Tenho interesse: {{areas}}.', {
                areas: nomesEmFrase(areas, t),
              })}
            </Texto>
          ) : null}
        </View>
      ) : null}

      {!m.arquivado && minhaFuncao === null && m.pediParaEntrar ? (
        <Aviso tipo="info" titulo={t('Você pediu para entrar')}>
          {t('A liderança do ministério recebeu o seu pedido e vai responder.')}
        </Aviso>
      ) : !m.arquivado && minhaFuncao === null && !m.possoGerenciarMembros ? (
        <View style={{ gap: ESPACO.e8 }}>
          <Botao
            titulo={t('Quero participar')}
            icone="tenhoInteresse"
            larguraTotal
            dica={
              m.areas.length > 0
                ? t('Abre o Tenho interesse com as áreas deste ministério já marcadas.')
                : t('Abre o Tenho interesse para você marcar o que gosta de fazer.')
            }
            aoPressionar={quererParticipar}
          />
          <Texto variante="apoio" cor="textoSuave">
            {m.areas.length > 0
              ? t('Você confirma no Tenho interesse e os líderes do ministério ficam sabendo.')
              : t(
                  'Este ministério ainda não tem áreas ligadas: no Tenho interesse, marque o que você gosta de fazer e a liderança fala com você.',
                )}
          </Texto>
        </View>
      ) : null}

      <Secao
        titulo={t('Próximos encontros')}
        estilo="titulo"
        {...(m.possoCriarEncontro && m.proximosEncontros.length > 0
          ? {
              acao: (
                <Botao
                  titulo={t('Novo encontro')}
                  icone="adicionar"
                  variante="terciario"
                  tamanho="compacto"
                  aoPressionar={novoEncontro}
                />
              ),
            }
          : {})}
      >
        {m.proximosEncontros.length === 0 ? (
          <Cartao>
            <Texto variante="corpo" cor="textoSuave">
              {t('Nenhum encontro deste ministério marcado.')}
            </Texto>
            {m.possoCriarEncontro ? (
              <View style={{ marginTop: ESPACO.e12, alignItems: 'flex-start' }}>
                <Botao
                  titulo={t('Novo encontro do ministério')}
                  icone="adicionar"
                  variante="secundario"
                  aoPressionar={novoEncontro}
                />
              </View>
            ) : null}
          </Cartao>
        ) : (
          <Cartao lista>
            <Lista>
              {m.proximosEncontros.map((e) => {
                const quando = `${dataCurtaDoEncontro(e.inicio, fuso, idioma)}, ${formatarHora(e.inicio, fuso)}`
                const situacao = e.status === 'publicado' ? null : t(NOME_DO_STATUS[e.status])
                return (
                  <LinhaDeLista
                    key={e.id}
                    icone="eventos"
                    titulo={e.titulo}
                    descricao={quando}
                    {...(situacao ? { extra: <Chip texto={situacao} tom="neutro" /> } : {})}
                    rotuloAcessivel={[e.titulo, quando, situacao].filter(Boolean).join('. ')}
                    dica={t('Abre o encontro')}
                    aoPressionar={() =>
                      router.push({ pathname: '/evento/[eventoId]', params: { eventoId: e.id } })
                    }
                  />
                )
              })}
            </Lista>
          </Cartao>
        )}
      </Secao>

      <Secao
        titulo={m.lideres.length === 1 ? t('Líder do ministério') : t('Líderes do ministério')}
        estilo="titulo"
      >
        {lideres.length === 0 && lideresDeFora.length === 0 ? (
          <Cartao>
            <Texto variante="corpo" cor="textoSuave">
              {m.possoNomearLider && !m.arquivado
                ? t('Ninguém lidera este ministério ainda. O líder organiza os encontros dele.')
                : t('Ninguém lidera este ministério ainda.')}
            </Texto>
            {m.possoNomearLider && !m.arquivado ? (
              <View style={{ marginTop: ESPACO.e12, alignItems: 'flex-start' }}>
                <Botao
                  titulo={t('Nomear líder')}
                  icone="missao"
                  variante="secundario"
                  dica={t('Abre a lista da igreja para escolher quem lidera.')}
                  aoPressionar={() => setNomeandoLider(true)}
                />
              </View>
            ) : null}
          </Cartao>
        ) : (
          <Cartao lista>
            <Lista>
              {[
                ...lideres.map((p) => (
                  <LinhaDaPessoa
                    key={p.vinculoId}
                    pessoa={p}
                    emEspera={promovidas.has(p.vinculoId)}
                    aoAbrir={() => setAberta(p.vinculoId)}
                  />
                )),
                ...lideresDeFora.map((e) => (
                  <LinhaDeLista
                    key={`lider-${e.vinculoId}`}
                    avatar={{ nome: e.nome }}
                    titulo={e.nome}
                    descricao={t('Virando líder')}
                    semSeta
                  />
                )),
              ]}
            </Lista>
          </Cartao>
        )}
      </Secao>

      {veSumidosDoMinisterio ? (
        <Cartao lista>
          <Lista>
            <LinhaDeLista
              icone="pessoa"
              titulo={t('Quem está sumido no ministério')}
              descricao={t('Quem do ministério faltou aos últimos encontros')}
              dica={t('Abre a lista de quem está sumido, só deste ministério')}
              aoPressionar={() =>
                router.push({ pathname: '/quem-esta-sumido', params: { ministerio: m.id } })
              }
            />
          </Lista>
        </Cartao>
      ) : null}

      {m.possoGerenciarMembros ? (
        <SecaoPedidosParaEntrar
          comunidadeId={comunidadeId}
          ministerio={{ id: m.id, nome: m.nome }}
          pedidos={m.pedidosParaEntrar ?? []}
        />
      ) : null}

      <Secao titulo={t('Pessoas do ministério')} estilo="titulo">
        {membros.length === 0 && novos.length === 0 ? (
          <Cartao>
            <Texto variante="corpo" cor="textoSuave">
              {m.possoGerenciarMembros
                ? t('Ninguém além dos líderes ainda. Acrescente quem faz parte deste ministério.')
                : t('Ninguém além dos líderes ainda.')}
            </Texto>
          </Cartao>
        ) : (
          <Cartao lista>
            <Lista>
              {[
                ...membros.map((p) => (
                  <LinhaDaPessoa
                    key={p.vinculoId}
                    pessoa={p}
                    aoAbrir={() => setAberta(p.vinculoId)}
                  />
                )),
                ...novos.map((e) => (
                  <LinhaDeLista
                    key={`novo-${e.vinculoId}`}
                    avatar={{ nome: e.nome }}
                    titulo={e.nome}
                    descricao={t('Entrando no ministério')}
                    semSeta
                  />
                )),
              ]}
            </Lista>
          </Cartao>
        )}
        {m.possoGerenciarMembros ? (
          <Botao
            titulo={t('Acrescentar pessoa')}
            icone="adicionar"
            variante="secundario"
            dica={t('Abre a lista da igreja para escolher quem entra.')}
            aoPressionar={() => setAcrescentando(true)}
          />
        ) : null}
        {convida ? (
          <Botao
            titulo={t('Convidar para o ministério')}
            icone="convidar"
            variante="secundario"
            dica={t('Cria um link para mandar pelo WhatsApp, a uma pessoa ou a um grupo.')}
            aoPressionar={() =>
              router.push({
                pathname: '/ministerios/[ministerioId]/convidar',
                params: { ministerioId: m.id },
              })
            }
          />
        ) : null}
        {convida ? (
          <Botao
            titulo={t('QR para colar na parede')}
            icone="qr"
            variante="secundario"
            dica={t('Quem ler o QR pede para entrar. Você aceita ou recusa aqui.')}
            aoPressionar={() =>
              router.push({
                pathname: '/ministerios/[ministerioId]/qr-da-parede',
                params: { ministerioId: m.id },
              })
            }
          />
        ) : null}
      </Secao>

      {convida ? (
        <SecaoConvitesDoMinisterio
          comunidadeId={comunidadeId}
          ministerio={{ id: m.id, nome: m.nome }}
        />
      ) : null}

      {guardados.length > 0 ? (
        <Secao
          titulo={t('Desativados, guardados aqui')}
          estilo="titulo"
          rodape={t(
            'Estão desativados na comunidade. Se forem reativados, voltam a este ministério.',
          )}
        >
          <Cartao lista>
            <Lista>
              {guardados.map((p) => (
                <LinhaDoGuardado
                  key={p.vinculoId}
                  pessoa={p}
                  ocupado={tirarLider.isPending && tirarLider.variables === p.vinculoId}
                  aoTirarLideranca={() => void pedirParaTirarLiderancaGuardada(p)}
                />
              ))}
            </Lista>
          </Cartao>
        </Secao>
      ) : null}

      {paraTrazer.length > 0 ? (
        <Secao
          titulo={t('Quem quer ajudar')}
          estilo="titulo"
          rodape={t(
            'Marcaram uma área deste ministério em Tenho interesse e ainda não participam.',
          )}
        >
          <Cartao lista>
            <Lista>
              {paraTrazer.map((p) => (
                <LinhaDeQuemQuerAjudar
                  key={p.vinculoId}
                  pessoa={p}
                  areasDoMinisterio={m.areas}
                  aoTrazer={() => acrescentar(p.vinculoId, p.nome)}
                />
              ))}
            </Lista>
          </Cartao>
        </Secao>
      ) : null}

      {minhaFuncao !== null && meuVinculo ? (
        <Botao
          titulo={t('Sair do ministério')}
          icone="sair"
          variante="secundario"
          dica={t('Pergunta antes. Dá para desfazer logo depois.')}
          aoPressionar={() => void pedirParaSair()}
        />
      ) : null}

      {m.possoGerenciar && !m.arquivado ? (
        <Botao
          titulo={t('Arquivar o ministério')}
          icone="documento"
          variante="destrutivo"
          carregando={arquivar.isPending}
          dica={t('Ele sai da lista. Dá para reativar depois.')}
          aoPressionar={() => void pedirParaArquivar()}
        />
      ) : null}

      <FolhaNaTela
        aberta={selecionada !== null}
        titulo={selecionada?.nome ?? t('Pessoa')}
        aoFechar={() => setAberta(null)}
      >
        {selecionada ? (
          <AcoesDaPessoa
            pessoa={selecionada}
            ministerio={m}
            souEu={selecionada.vinculoId === meuVinculo}
            aoNomear={() => nomear(selecionada)}
            aoTirarLideranca={() => void pedirParaTirarLideranca(selecionada)}
            aoTirar={() => void pedirParaTirar(selecionada)}
            aoFechar={() => setAberta(null)}
          />
        ) : null}
      </FolhaNaTela>

      <FolhaDeAcrescentar
        aberta={acrescentando}
        comunidadeId={comunidadeId}
        titulo={t('Acrescentar ao ministério {{nome}}', { nome: m.nome })}
        rotulo={t('Quem vai entrar')}
        verbo={t('Acrescentar')}
        legenda={t('A pessoa recebe um aviso depois da contagem. Dá para desfazer.')}
        jaEstao={[...participantes, ...entrando.map((e) => e.vinculoId)]}
        aoFechar={() => setAcrescentando(false)}
        aoEscolher={(vinculoId, nome) => {
          setAcrescentando(false)
          acrescentar(vinculoId, nome)
        }}
      />

      <FolhaDeAcrescentar
        aberta={nomeandoLider}
        comunidadeId={comunidadeId}
        titulo={t('Líder do ministério {{nome}}', { nome: m.nome })}
        rotulo={t('Quem vai liderar')}
        verbo={t('Nomear')}
        legenda={
          t(
            'Quem ainda não está no ministério entra já como líder. A pessoa recebe um aviso depois da contagem. Dá para desfazer.',
          ) +
          (meuVinculo
            ? ` ${t('Seu nome não aparece aqui: {{motivo}}', {
                motivo: t(FRASE_DE_NAO_SE_NOMEAR).toLowerCase(),
              })}`
            : '')
        }
        // Ninguém se nomeia líder (a API recusa sempre): o próprio nome nem aparece.
        jaEstao={[
          ...lideres.map((p) => p.vinculoId),
          ...lideresDeFora.map((e) => e.vinculoId),
          ...(meuVinculo ? [meuVinculo] : []),
        ]}
        aoFechar={() => setNomeandoLider(false)}
        aoEscolher={(vinculoId, nome) => {
          setNomeandoLider(false)
          nomearDeFora(vinculoId, nome)
        }}
      />

      <FolhaNaTela
        aberta={perguntandoArquivar}
        titulo={t('Arquivar o ministério {{nome}}?', { nome: m.nome })}
        aoFechar={() => setPerguntandoArquivar(false)}
        // "Cancelar" embaixo é a saída (pedido do dono, 30/11/2026, sem redundância).
        semFecharNoTopo
      >
        <Texto variante="corpo" peso="medio">
          {fraseDosEncontrosFuturos(futuros, t)}
        </Texto>
        <Texto variante="corpo">
          {t(
            'O ministério sai da lista e os líderes deixam de organizar os encontros dele. Dá para reativar depois. O que fazer com os encontros marcados?',
          )}
        </Texto>
        {arquivar.error ? (
          <AvisoDeFalha erro={arquivar.error} titulo={t('Não deu para arquivar')} />
        ) : null}
        <Botao
          titulo={t('Arquivar e passar os encontros para o Geral')}
          icone="documento"
          variante="destrutivo"
          larguraTotal
          carregando={arquivar.isPending && arquivar.variables?.futurosParaOGeral === true}
          desabilitado={arquivar.isPending}
          dica={t('A organização passa a cuidar deles.')}
          aoPressionar={() => arquivar.mutate({ arquivado: true, futurosParaOGeral: true })}
        />
        <Botao
          titulo={t('Arquivar e manter no ministério')}
          icone="documento"
          variante="destrutivo"
          larguraTotal
          carregando={arquivar.isPending && arquivar.variables?.futurosParaOGeral === false}
          desabilitado={arquivar.isPending}
          dica={t('Eles continuam com o nome do ministério, e a organização cuida deles.')}
          aoPressionar={() => arquivar.mutate({ arquivado: true, futurosParaOGeral: false })}
        />
        <Botao
          titulo={t('Cancelar')}
          variante="secundario"
          larguraTotal
          aoPressionar={() => setPerguntandoArquivar(false)}
        />
      </FolhaNaTela>
    </Tela>
  )
}

function LinhaDaPessoa({
  pessoa: p,
  emEspera = false,
  aoAbrir,
}: {
  pessoa: PessoaDoMinisterio
  emEspera?: boolean
  aoAbrir: () => void
}) {
  const { t } = useIdioma()
  const funcao = t(NOME_DA_FUNCAO_NO_MINISTERIO[p.funcao])
  const descricao = emEspera ? t('Virando líder') : funcao
  return (
    <LinhaDeLista
      avatar={{ nome: p.nome, dados: p.avatar }}
      titulo={p.nome}
      descricao={descricao}
      rotuloAcessivel={`${p.nome}. ${descricao}`}
      dica={t('Abre o que dá para fazer com a pessoa')}
      aoPressionar={aoAbrir}
    />
  )
}

/** Uma participação guardada (C3): o nome, "Líder" ou "Membro" e "desativado", escritos. */
function LinhaDoGuardado({
  pessoa: p,
  ocupado,
  aoTirarLideranca,
}: {
  pessoa: GuardadoNoMinisterio
  ocupado: boolean
  aoTirarLideranca: () => void
}) {
  const { t } = useIdioma()
  const descricao = t('{{funcao}}, desativado na comunidade', {
    funcao: t(NOME_DA_FUNCAO_NO_MINISTERIO[p.funcao]),
  })
  return (
    <LinhaDeLista
      avatar={{ nome: p.nome }}
      titulo={p.nome}
      descricao={descricao}
      linhasDaDescricao={2}
      rotuloAcessivel={`${p.nome}. ${descricao}`}
      semSeta
      {...(p.funcao === 'lider'
        ? {
            extra: (
              <Botao
                titulo={t('Tirar a liderança')}
                tamanho="compacto"
                variante="secundario"
                carregando={ocupado}
                rotuloAcessivel={t('Tirar a liderança de {{nome}}', { nome: p.nome })}
                aoPressionar={aoTirarLideranca}
              />
            ),
          }
        : {})}
    />
  )
}

function LinhaDeQuemQuerAjudar({
  pessoa: p,
  areasDoMinisterio,
  aoTrazer,
}: {
  pessoa: PessoaInteressada
  areasDoMinisterio: readonly string[]
  aoTrazer: () => void
}) {
  // Só as áreas deste ministério: o resto do que a pessoa marcou é assunto de outros.
  const { t } = useIdioma()
  const daqui = p.areas.filter((a) => areasDoMinisterio.includes(a))
  const areas = (daqui.length > 0 ? daqui : p.areas).map((a) => areaDeInteresse(a)?.nome ?? a)
  return (
    <LinhaDeLista
      avatar={{ nome: p.nome, dados: p.avatar }}
      titulo={p.nome}
      descricao={t('Quer ajudar em {{areas}}', { areas: nomesEmFrase(areas, t) })}
      linhasDaDescricao={3}
      semSeta
      extra={
        <Botao
          titulo={t('Trazer')}
          tamanho="compacto"
          variante="secundario"
          rotuloAcessivel={t('Trazer {{nome}} para o ministério', { nome: p.nome })}
          aoPressionar={aoTrazer}
        />
      }
    />
  )
}

/** A folha de uma pessoa do ministério: o que quem vê pode fazer com ela, em botões grandes. */
function AcoesDaPessoa({
  pessoa: p,
  ministerio: m,
  souEu,
  aoNomear,
  aoTirarLideranca,
  aoTirar,
  aoFechar,
}: {
  pessoa: PessoaDoMinisterio
  ministerio: DetalheDoMinisterio
  /** A folha é da própria pessoa: ela não se nomeia líder (a API recusa sempre). */
  souEu: boolean
  aoNomear: () => void
  aoTirarLideranca: () => void
  aoTirar: () => void
  aoFechar: () => void
}) {
  const { t } = useIdioma()
  const ela = primeiroNome(p.nome)
  const ehLider = p.funcao === 'lider'
  // No arquivado, a organização ainda tira gente (a API devolve `possoGerenciarMembros` falso lá).
  const podeTirar = m.arquivado
    ? m.possoGerenciar
    : ehLider
      ? m.possoNomearLider
      : m.possoGerenciarMembros
  return (
    <View style={{ gap: ESPACO.e12 }}>
      <Texto variante="corpo">
        {ehLider
          ? t('{{ela}} é líder do ministério {{nome}}: organiza os encontros dele.', {
              ela,
              nome: m.nome,
            })
          : t('{{ela}} participa do ministério {{nome}}.', { ela, nome: m.nome })}
      </Texto>
      {m.possoNomearLider && !m.arquivado && !ehLider ? (
        souEu ? (
          <Texto variante="apoio" cor="textoSuave">
            {t('Para você ser líder do ministério {{nome}}: {{motivo}}', {
              nome: m.nome,
              motivo: t(FRASE_DE_NAO_SE_NOMEAR).toLowerCase(),
            })}
          </Texto>
        ) : (
          <Botao
            titulo={t('Nomear {{ela}} líder do ministério', { ela })}
            icone="missao"
            larguraTotal
            dica={t('{{ela}} passa a organizar os encontros do ministério {{nome}}.', {
              ela,
              nome: m.nome,
            })}
            aoPressionar={aoNomear}
          />
        )
      ) : null}
      {m.possoNomearLider && ehLider ? (
        <Botao
          titulo={t('Tirar a liderança')}
          icone="cancelar"
          variante="secundario"
          larguraTotal
          dica={t('{{ela}} continua no ministério como membro.', { ela })}
          aoPressionar={aoTirarLideranca}
        />
      ) : null}
      {podeTirar ? (
        <Botao
          titulo={t('Tirar do ministério')}
          icone="excluir"
          variante="destrutivo"
          larguraTotal
          dica={t('Dá para desfazer logo depois.')}
          aoPressionar={aoTirar}
        />
      ) : null}
      <Botao
        titulo={t('Ver a ficha na comunidade')}
        icone="pessoa"
        variante="terciario"
        larguraTotal
        aoPressionar={() => {
          aoFechar()
          router.push({ pathname: '/membro/[vinculoId]', params: { vinculoId: p.vinculoId } })
        }}
      />
    </View>
  )
}

/**
 * "Acrescentar pessoa" e "Nomear líder": o seletor do aparelho com as pessoas da igreja, sem quem
 * já está, e um botão que diz quem entra ("Acrescentar Ana", "Nomear Ana").
 */
function FolhaDeAcrescentar({
  aberta,
  comunidadeId,
  titulo,
  rotulo,
  verbo,
  legenda,
  jaEstao,
  aoFechar,
  aoEscolher,
}: {
  aberta: boolean
  comunidadeId: string
  titulo: string
  rotulo: string
  verbo: string
  legenda: string
  jaEstao: readonly string[]
  aoFechar: () => void
  aoEscolher: (vinculoId: string, nome: string) => void
}) {
  const { t } = useIdioma()
  const [escolhida, setEscolhida] = useState<{ vinculoId: string; nome: string } | null>(null)
  return (
    <FolhaNaTela
      aberta={aberta}
      titulo={titulo}
      aoFechar={() => {
        setEscolhida(null)
        aoFechar()
      }}
    >
      <SeletorDePessoaComNome
        comunidadeId={comunidadeId}
        rotulo={rotulo}
        jaEstao={jaEstao}
        valor={escolhida?.vinculoId ?? null}
        aoMudar={setEscolhida}
      />
      <Botao
        titulo={escolhida ? `${verbo} ${primeiroNome(escolhida.nome)}` : t('Escolha uma pessoa')}
        icone="adicionar"
        tamanho="grande"
        larguraTotal
        desabilitado={!escolhida}
        motivo={t('Escolha a pessoa no campo acima.')}
        aoPressionar={() => {
          if (!escolhida) return
          aoEscolher(escolhida.vinculoId, escolhida.nome)
          setEscolhida(null)
        }}
      />
      <Texto variante="legenda" cor="textoSuave">
        {legenda}
      </Texto>
    </FolhaNaTela>
  )
}

/** O seletor da comunidade devolvendo também o nome (para a frase do Desfazer). */
function SeletorDePessoaComNome({
  comunidadeId,
  rotulo,
  jaEstao,
  valor,
  aoMudar,
}: {
  comunidadeId: string
  rotulo: string
  jaEstao: readonly string[]
  valor: string | null
  aoMudar: (p: { vinculoId: string; nome: string } | null) => void
}) {
  const { pessoas } = usePessoasAtivas(comunidadeId)
  return (
    <SeletorDePessoa
      comunidadeId={comunidadeId}
      rotulo={rotulo}
      valor={valor}
      excluir={jaEstao}
      aoMudar={(id) => {
        const p = id ? pessoas.find((x) => x.vinculoId === id) : undefined
        aoMudar(p ? { vinculoId: p.vinculoId, nome: p.nome } : null)
      }}
    />
  )
}
