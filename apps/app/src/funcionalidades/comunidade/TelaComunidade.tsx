import { BORDA, ESPACO, RAIO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { ComunidadeDoVinculo, Membro } from '@/servicos/contrato'
import type { ResumoDoMinisterio } from '@/servicos/contratoDosMinisterios'
import type { MuralDaComunidade } from '@/servicos/contratoV3'
import { Acordeao } from '@/ui/Acordeao'
import { Avatar } from '@/ui/Avatar'
import { Aviso } from '@/ui/Aviso'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { BlocoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { ErroDaTela } from '@/ui/Falha'
import { Icone } from '@/ui/Icone'
import { LinhaDeLista, Lista, RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { EntradaEmCascata } from '@/ui/primitivasDeMovimento'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { parametro } from '@/utilidades/parametros'

import { useMinisterios } from '../ministerios/consultas'
import { iconeDoMinisterio, textoDosLideres } from '../ministerios/textos'
import { SemComunidade } from '../navegacao/SemComunidade'
import { fotoDoMembro } from '../perfil/imagens'
import { TelaDoApp } from '../navegacao/TelaDoApp'
import { useEstaOnline } from '../offline/ProvedorOffline'
import { CartaoDoPedido } from '../oracao/CartaoDoPedido'
import { usePedidosDeOracao } from '../oracao/consultas'
import { CabecalhoDeAcordeao } from './CabecalhoDeAcordeao'
import { AvisoDeComunidadeNova } from './ComunidadeNova'
import { useDetalheDaComunidade, useMembros, useMural } from './consultas'
import { dataRelativa } from './datasRelativas'
import { useAtalhosDoMural, type AtalhoDoMural } from './atalhosDoMural'
import { CHIP_DO_ESTADO_DA_COMUNIDADE, NOME_CURTO_DO_ESTADO_DA_COMUNIDADE } from './nomes'
import { usePode } from './permissoes'

/** `/comunidade?segmento=pedidos` (toque na notificação de pedido) abre os pedidos de entrada. */
function segmentoDosPedidos(valor: string | null): 'pedidos' | 'convites' | null {
  return valor === 'pedidos' || valor === 'convites' ? valor : null
}

const pessoas = (n: number, t: Traduzir = traduzirAgora) =>
  t('{{n}} pessoa', { n, plural: '{{n}} pessoas' })

/**
 * Aba Comunidade (rota `/comunidade`, D70, redesenhada na D119): o que está acontecendo, do alto
 * para baixo. O aviso à vista no vidro, "Vamos orar" (um pedido que a pessoa já pode ler, com
 * "Estou orando"), "Pessoas e grupos" (os ministérios e quem lidera cada um), "Mais" e, para quem
 * organiza, a "Organização" dobrada. Cada bloco só aparece para quem pode usá-lo; quem decide de
 * verdade é a API.
 */
export function TelaComunidade() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  if (!comunidadeAtiva) {
    return (
      <TelaDoApp titulo={t('Comunidade')}>
        <SemComunidade />
      </TelaDoApp>
    )
  }
  return <Mural comunidade={comunidadeAtiva} />
}

function Mural({ comunidade }: { comunidade: ComunidadeDoVinculo }) {
  const { t } = useIdioma()
  const ativa = comunidade.estado === 'ativa'
  const online = useEstaOnline()
  const mural = useMural(comunidade.id)
  const detalhe = useDetalheDaComunidade(comunidade.id)
  const {
    podeAvisar,
    podeConvidar,
    podePublicarOracao,
    mais,
    organizacao,
    verPedidosEConvites,
    verPedidos,
  } = useAtalhosDoMural(ativa)
  const equipeDeOracao = comunidade.designacoes.includes('equipe_oracao')

  // Notificação de pedido de entrada: abre a tela dos pedidos uma vez por toque. Limpar o
  // parâmetro antes de empurrar deixa o toque seguinte (mesmo valor) valer de novo.
  const segmento = segmentoDosPedidos(
    parametro(useLocalSearchParams<{ segmento?: string }>().segmento),
  )
  const tratado = useRef<string | null>(null)
  useEffect(() => {
    if (!segmento) {
      tratado.current = null
      return
    }
    if (tratado.current === segmento) return
    tratado.current = segmento
    if (!verPedidosEConvites) return
    router.setParams({ segmento: undefined })
    router.push({ pathname: '/pedidos-de-entrada', params: { segmento } })
  }, [segmento, verPedidosEConvites])

  const dados = mural.data
  const total = dados?.pessoas.total
  const descricao =
    total === undefined
      ? undefined
      : t('{{n}} pessoa servindo', { n: total, plural: '{{n}} pessoas servindo juntas' })

  return (
    <TelaDoApp titulo={t('Comunidade')} {...(descricao ? { descricao } : {})}>
      {!ativa || equipeDeOracao ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
          {!ativa ? (
            <Chip
              texto={t(NOME_CURTO_DO_ESTADO_DA_COMUNIDADE[comunidade.estado])}
              tom={CHIP_DO_ESTADO_DA_COMUNIDADE[comunidade.estado].tom}
            />
          ) : null}
          {equipeDeOracao ? <Chip texto={t('Equipe de oração')} tom="neutro" /> : null}
        </View>
      ) : null}

      {!ativa ? (
        <Aviso tipo="alerta" titulo={t('Comunidade sem alterações por enquanto')}>
          {comunidade.estado === 'suspensa'
            ? t(
                'Esta comunidade está suspensa: dá para consultar, mas não convidar nem mudar papéis.',
              )
            : t(
                'Esta comunidade não está ativa. Fale com o Criador da plataforma se precisar reativá-la.',
              )}
        </Aviso>
      ) : null}

      {dados && !online ? (
        <Aviso tipo="alerta" titulo={t('Sem internet')}>
          {t('Você vê a última versão. As ações que avisam pessoas esperam a conexão.')}
        </Aviso>
      ) : null}

      {mural.isPending ? (
        <EsqueletoDoMural />
      ) : mural.isError && !dados ? (
        <ErroDaTela
          erro={mural.error}
          oQue={t('a comunidade')}
          aoTentarDeNovo={() => void mural.refetch()}
        />
      ) : dados ? (
        <EntradaEmCascata ordem={0}>
          <BlocoDeAvisos avisos={dados.avisos} podePublicar={podeAvisar} online={online} />
        </EntradaEmCascata>
      ) : null}

      <EntradaEmCascata ordem={1}>
        <VamosOrar
          comunidadeId={comunidade.id}
          novos={dados?.oracao.novos ?? 0}
          podePublicar={podePublicarOracao}
          online={online}
        />
      </EntradaEmCascata>

      <EntradaEmCascata ordem={2}>
        <PessoasEGrupos comunidadeId={comunidade.id} total={total} podeConvidar={podeConvidar} />
      </EntradaEmCascata>

      <EntradaEmCascata ordem={3}>
        <Secao estilo="titulo" titulo={t('Mais')}>
          <Cartao lista>
            <Lista>
              {mais.map((a) => (
                <LinhaDeLista
                  key={a.rotulo}
                  icone={a.icone}
                  titulo={a.rotulo}
                  descricao={a.descricao}
                  rotuloAcessivel={`${a.rotulo}. ${a.descricao}`}
                  aoPressionar={() => router.push(a.href)}
                />
              ))}
            </Lista>
          </Cartao>
        </Secao>
      </EntradaEmCascata>

      {organizacao.length > 0 || verPedidosEConvites ? (
        <EntradaEmCascata ordem={4}>
          <Organizacao
            itens={organizacao}
            mostrarPedidos={verPedidosEConvites}
            pedidosDeEntrada={verPedidos ? (dados?.organizacao?.pedidosDeEntrada ?? 0) : 0}
          />
        </EntradaEmCascata>
      ) : null}

      {verPedidos ? <AvisoDeComunidadeNova detalhe={detalhe.data} /> : null}
    </TelaDoApp>
  )
}

/**
 * O aviso à vista (o fixado, ou o mais recente) no cartão de vidro do alto, com o começo do texto.
 * Embaixo, o caminho para todos e, para quem organiza, o "Novo aviso".
 */
function BlocoDeAvisos({
  avisos,
  podePublicar,
  online,
}: {
  avisos: MuralDaComunidade['avisos']
  podePublicar: boolean
  online: boolean
}) {
  const { t, idioma } = useIdioma()
  const { cores } = useTema()
  const destaque = avisos.destaque
  const novo = podePublicar ? (
    <Botao
      key="novo"
      titulo={t('Novo aviso')}
      variante="secundario"
      desabilitado={!online}
      {...(online ? {} : { motivo: t('Precisa de internet para avisar as pessoas.') })}
      aoPressionar={() => router.push('/avisos/novo')}
    />
  ) : null
  if (!destaque) {
    return (
      <Cartao titulo={t('Nenhum aviso por enquanto.')} {...(novo ? { acoes: novo } : {})}>
        <Texto variante="corpo" cor="textoSuave">
          {podePublicar
            ? t('Escreva o primeiro aviso.')
            : t('Os avisos da liderança aparecem aqui.')}
        </Texto>
      </Cartao>
    )
  }
  const quando = dataRelativa(destaque.publicadoEm, undefined, t, idioma)
  return (
    <View style={{ gap: ESPACO.e12 }}>
      <Cartao
        material="vidro"
        intervalo={ESPACO.e8}
        rotuloAcessivel={[
          destaque.fixado
            ? t('Aviso fixado: {{titulo}}, {{quando}}', { titulo: destaque.titulo, quando })
            : t('Último aviso: {{titulo}}, {{quando}}', { titulo: destaque.titulo, quando }),
          destaque.resumo,
        ].join('. ')}
        dica={t('Abre o aviso inteiro.')}
        aoPressionar={() =>
          router.push({ pathname: '/avisos/[avisoId]', params: { avisoId: destaque.id } })
        }
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
          <Icone nome={destaque.fixado ? 'fixar' : 'aviso'} cor={cores.destaque} tamanho={18} />
          <Texto variante="corpo" peso="forte" cor="destaque">
            {destaque.fixado ? t('Aviso fixado') : t('Último aviso')}
          </Texto>
        </View>
        <Texto variante="tituloCartao" nivel={2}>
          {destaque.titulo}
        </Texto>
        {destaque.resumo ? (
          <Texto variante="corpo" cor="textoSuave">
            {destaque.resumo}
          </Texto>
        ) : null}
      </Cartao>
      {/* Um aviso só já está inteiro no cartão: o caminho para "todos" levaria a ele mesmo. */}
      {avisos.total > 1 || novo ? (
        <ParDeBotoes larguraMinima={140}>
          {avisos.total > 1 ? (
            <Botao
              key="todos"
              titulo={t('Ver todos')}
              variante="secundario"
              rotuloAcessivel={t('Ver todos os avisos, {{total}}', { total: avisos.total })}
              aoPressionar={() => router.push('/avisos')}
            />
          ) : null}
          {novo}
        </ParDeBotoes>
      ) : null}
    </View>
  )
}

/**
 * "Vamos orar": o pedido ou agradecimento mais recente que a pessoa já pode ler, com o botão de
 * acompanhar e os três pontinhos, e o convite para escrever. Vem de `GET /oracao` (a mesma regra
 * de quem lê da tela própria) e, como lá, nunca fica guardado no aparelho.
 */
function VamosOrar({
  comunidadeId,
  novos,
  podePublicar,
  online,
}: {
  comunidadeId: string
  novos: number
  podePublicar: boolean
  online: boolean
}) {
  const { t } = useIdioma()
  const pedidos = usePedidosDeOracao(comunidadeId, 'outros', 'ocultar')
  const primeiro = pedidos.data?.[0]
  const motivo = online
    ? {}
    : { motivo: t('Precisa de internet para publicar. O texto não é guardado no aparelho.') }
  return (
    <Secao
      estilo="titulo"
      titulo={t('Vamos orar')}
      acao={
        <Botao
          titulo={t('Ver todos')}
          variante="terciario"
          alinhado
          rotuloAcessivel={
            novos > 0
              ? t('Ver pedidos e agradecimentos. {{n}} novo', {
                  n: novos,
                  plural: 'Ver pedidos e agradecimentos. {{n}} novos',
                })
              : t('Ver pedidos e agradecimentos')
          }
          aoPressionar={() => router.push('/oracao')}
        />
      }
    >
      {pedidos.isPending && online ? (
        <Esqueleto rotulo={t('Carregando os pedidos')}>
          <BlocoDeEsqueleto largura="100%" altura={120} />
        </Esqueleto>
      ) : primeiro ? (
        <CartaoDoPedido key={primeiro.id} pedido={primeiro} comunidadeId={comunidadeId} />
      ) : (
        <Cartao>
          <Texto variante="corpo" cor="textoSuave">
            {pedidos.isError || !online
              ? t('Com internet, os pedidos aparecem aqui.')
              : t('Nenhum pedido por enquanto. Quer escrever o primeiro?')}
          </Texto>
        </Cartao>
      )}
      {podePublicar ? (
        <ParDeBotoes larguraMinima={140}>
          <Botao
            titulo={t('Pedir oração')}
            variante="secundario"
            desabilitado={!online}
            {...motivo}
            aoPressionar={() => router.push('/oracao/novo')}
          />
          <Botao
            titulo={t('Agradecer')}
            variante="secundario"
            desabilitado={!online}
            aoPressionar={() =>
              router.push({ pathname: '/oracao/novo', params: { tipo: 'agradecimento' } })
            }
          />
        </ParDeBotoes>
      ) : null}
    </Secao>
  )
}

/** Quantos grupos a aba mostra antes do "Ver todos os ministérios". */
const GRUPOS_A_VISTA = 4

/** "Júlia Ramos lidera 4 pessoas"; sem líder, só quantas são. */
function quemLidera(m: ResumoDoMinisterio, t: Traduzir): string {
  const [primeiro, ...outros] = m.lideres
  if (!primeiro) return pessoas(m.pessoas, t)
  // A conta da API junta quem lidera e quem participa: ninguém lidera a si mesmo.
  const n = m.pessoas - m.lideres.length
  if (n <= 0) return textoDosLideres(m.lideres, t)
  if (outros.length === 0) {
    return t('{{nome}} lidera {{n}} pessoa', {
      nome: primeiro.nome,
      n,
      plural: '{{nome}} lidera {{n}} pessoas',
    })
  }
  return t('{{nome}} e mais {{outros}} lideram {{n}} pessoas', {
    nome: primeiro.nome,
    outros: outros.length,
    n,
  })
}

/** Pessoas (três rostos) e os ministérios, com quem lidera cada um. Os da pessoa vêm primeiro. */
function PessoasEGrupos({
  comunidadeId,
  total,
  podeConvidar,
}: {
  comunidadeId: string
  total: number | undefined
  podeConvidar: boolean
}) {
  const { t } = useIdioma()
  const pode = usePode()
  const membros = useMembros(comunidadeId)
  const ministerios = useMinisterios(comunidadeId, { ativo: pode('ministerio', 'ler') })
  const cria = pode('ministerio', 'gerenciar')
  const rostos = (membros.data ?? []).filter((m) => m.estado === 'ativo').slice(0, 3)
  const grupos = [...(ministerios.data?.ministerios ?? [])].sort(
    (a, b) =>
      Number(b.minhaFuncao !== null) - Number(a.minhaFuncao !== null) || b.pessoas - a.pessoas,
  )
  const semGrupos = ministerios.data !== undefined && grupos.length === 0
  return (
    <Secao
      estilo="titulo"
      titulo={t('Pessoas e grupos')}
      {...(podeConvidar
        ? {
            acao: (
              <Botao
                titulo={t('Convidar')}
                variante="terciario"
                alinhado
                aoPressionar={() => router.push('/convidar')}
              />
            ),
          }
        : {})}
    >
      <Cartao lista>
        <Lista>
          <LinhaDeLista
            icone="pessoas"
            titulo={t('Pessoas')}
            {...(total === undefined
              ? {}
              : {
                  rotuloAcessivel: t('Pessoas. {{pessoas}}', { pessoas: pessoas(total, t) }),
                })}
            extra={<Rostos comunidadeId={comunidadeId} membros={rostos} />}
            aoPressionar={() => router.push('/pessoas')}
          />
          {grupos.slice(0, GRUPOS_A_VISTA).map((m) => (
            <LinhaDeLista
              key={m.id}
              icone={iconeDoMinisterio(m.areas)}
              titulo={m.nome}
              descricao={quemLidera(m, t)}
              dica={t('Abre o ministério')}
              aoPressionar={() =>
                router.push({
                  pathname: '/ministerios/[ministerioId]',
                  params: { ministerioId: m.id },
                })
              }
            />
          ))}
          {semGrupos && cria ? (
            <LinhaDeLista
              icone="adicionar"
              titulo={t('Criar o primeiro ministério')}
              descricao={t('Grupos como Música e Recepção, cada um com quem lidera.')}
              aoPressionar={() => router.push('/ministerios/novo')}
            />
          ) : grupos.length > GRUPOS_A_VISTA || (cria && grupos.length > 0) ? (
            <LinhaDeLista
              icone="comunidade"
              titulo={t('Todos os ministérios')}
              aoPressionar={() => router.push('/ministerios')}
            />
          ) : null}
        </Lista>
      </Cartao>
    </Secao>
  )
}

/** Três rostos de 30, um por cima do outro. Decorativos: o rótulo da linha diz quantas pessoas são. */
function Rostos({ comunidadeId, membros }: { comunidadeId: string; membros: readonly Membro[] }) {
  const { cores } = useTema()
  return (
    <View style={{ flexDirection: 'row' }}>
      {membros.map((m, i) => (
        <View
          key={m.vinculoId}
          style={{
            marginLeft: i === 0 ? 0 : -ESPACO.e8,
            borderRadius: RAIO.pilula,
            borderWidth: BORDA.anel,
            borderColor: cores.superficieElevada,
          }}
        >
          <Avatar
            nome={m.nome}
            avatar={m.avatar ?? null}
            foto={fotoDoMembro(comunidadeId, m)}
            lado={30}
            decorativo
          />
        </View>
      ))}
    </View>
  )
}

/**
 * Organização, dobrada (só para quem organiza): pedidos de entrada e convites, relatórios,
 * locais, modelos, denúncias, configurações e código. O número de pedidos esperando fica
 * visível mesmo com o bloco fechado, em texto.
 */
function Organizacao({
  itens,
  mostrarPedidos,
  pedidosDeEntrada,
}: {
  itens: readonly AtalhoDoMural[]
  mostrarPedidos: boolean
  pedidosDeEntrada: number
}) {
  const { t } = useIdioma()
  const textoDosPedidos = t('{{n}} pedido', { n: pedidosDeEntrada, plural: '{{n}} pedidos' })
  return (
    <Cartao lista>
      <Acordeao
        chave="organizacao-da-comunidade"
        recuo={RECUO_DA_LISTA.texto}
        rotuloRecolhido={
          pedidosDeEntrada
            ? t('Organização, {{n}} pedido de entrada. Recolhido, toque para ver.', {
                n: pedidosDeEntrada,
                plural: 'Organização, {{n}} pedidos de entrada. Recolhido, toque para ver.',
              })
            : t('Organização. Recolhido, toque para ver.')
        }
        rotuloAberto={t('Organização. Aberto, toque para recolher.')}
        cabecalho={() => (
          <CabecalhoDeAcordeao
            icone="ajustes"
            titulo={t('Organização')}
            {...(pedidosDeEntrada > 0
              ? { extra: <Chip situacao="novo" texto={textoDosPedidos} /> }
              : {})}
          />
        )}
      >
        <Lista>
          {[
            ...(mostrarPedidos
              ? [
                  <LinhaDeLista
                    key="pedidos"
                    icone="convidar"
                    titulo={t('Pedidos de entrada e convites')}
                    descricao={t('Quem pediu para entrar e os convites criados.')}
                    rotuloAcessivel={
                      pedidosDeEntrada
                        ? t('Pedidos de entrada e convites. {{n}} pedido esperando', {
                            n: pedidosDeEntrada,
                            plural: 'Pedidos de entrada e convites. {{n}} pedidos esperando',
                          })
                        : t('Pedidos de entrada e convites')
                    }
                    {...(pedidosDeEntrada > 0
                      ? { extra: <Chip situacao="novo" texto={textoDosPedidos} /> }
                      : {})}
                    aoPressionar={() => router.push('/pedidos-de-entrada')}
                  />,
                ]
              : []),
            ...itens.map((i) => (
              <LinhaDeLista
                key={i.rotulo}
                icone={i.icone}
                titulo={i.rotulo}
                descricao={i.descricao}
                rotuloAcessivel={`${i.rotulo}. ${i.descricao}`}
                aoPressionar={() => router.push(i.href)}
              />
            )),
          ]}
        </Lista>
      </Acordeao>
    </Cartao>
  )
}

/** A altura do cartão do aviso, para o resto da tela não pular quando ele chega. */
function EsqueletoDoMural() {
  const { t } = useIdioma()
  return (
    <Esqueleto rotulo={t('Carregando a comunidade')}>
      <BlocoDeEsqueleto largura="100%" altura={150} />
    </Esqueleto>
  )
}
