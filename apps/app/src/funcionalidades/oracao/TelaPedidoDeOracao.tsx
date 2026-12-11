import type { VisibilidadeDeOracao } from '@uj/dominio'
import { ALTURA, ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import type { PedidoDeOracao } from '@/servicos/contratoDosModulos'
import { ehErroDaApi } from '@/servicos/erros'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { confirmar } from '@/utilidades/confirmar'
import { parametro } from '@/utilidades/parametros'
import { Aviso } from '@/ui/Aviso'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Interruptor } from '@/ui/Interruptor'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { useConfirmarDescarte, voltarOu } from '@/ui/navegacao'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { useTravaDeGravacao } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { CartaoDoPedido, MaisAcoesDoPedido, podeDenunciar } from './CartaoDoPedido'
import {
  useEditarPedido,
  useEstouOrando,
  useMudarAnonimato,
  useMudarVisibilidade,
  usePedidoDeOracao,
} from './consultas'
import { AVISO_DO_TEXTO, entenderComoEGuardado, estadoDoAnonimato } from './TelaNovoPedido'
import { ehAgradecimento, falaDoPedido, quantosOrando, textoDeAcompanhar } from './textosDoTipo'
import {
  ampliando,
  explicarVisibilidade,
  leitores,
  NOME_DA_VISIBILIDADE,
  opcoesDeVisibilidade,
  useContagemDeLeitores,
  type Contagem,
} from './visibilidade'

function voltarAosPedidos() {
  voltarOu('/oracao')
}

/**
 * Rota `/oracao/[pedidoId]`: o detalhe do pedido (3.7.1) ou, com
 * `?editar=1` (vindo de "Editar ou mudar quem vê"), a edição do texto e de
 * quem vê, cada um com o seu botão.
 */
export function TelaPedidoDeOracao() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const params = useLocalSearchParams<{ pedidoId: string; editar?: string }>()
  const pedidoId = parametro(params.pedidoId)
  const editar = parametro(params.editar) === '1'
  const titulo = editar ? t('Editar pedido') : t('Pedido de oração')
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={titulo}>
        <SemComunidade oQue={t('o pedido')} />
      </Tela>
    )
  }
  if (!pedidoId) {
    return (
      <Tela pilha titulo={titulo}>
        <EstadoVazio
          icone="oracao"
          titulo={t('Pedido não encontrado')}
          descricao={t(
            'O link pode estar incompleto. Os pedidos que você pode ler estão na lista.',
          )}
          acao={{ titulo: t('Ver os pedidos'), aoPressionar: () => router.replace('/oracao') }}
        />
      </Tela>
    )
  }
  const props = {
    comunidadeId: comunidadeAtiva.id,
    nomeDaComunidade: comunidadeAtiva.nome,
    pedidoId,
  }
  return editar ? <EditarPedido {...props} /> : <DetalheDoPedido {...props} />
}

interface PropsDoPedido {
  comunidadeId: string
  nomeDaComunidade: string
  pedidoId: string
}

/**
 * Detalhe (3.7.1): o cartão do pedido completo, quem está orando e a barra
 * de ação com "Estou orando" e "Mais ações".
 */
function DetalheDoPedido({ comunidadeId, pedidoId }: PropsDoPedido) {
  const { t } = useIdioma()
  const pedido = usePedidoDeOracao(comunidadeId, pedidoId)
  const orar = useEstouOrando(comunidadeId)
  // ADR 0011: só para consulta, "Estou orando" trava com o motivo escrito sob a barra.
  const consulta = useTravaDeGravacao()
  const [folhaAberta, setFolhaAberta] = useState(false)
  const p = pedido.data
  const fala = p ? falaDoPedido(p, t) : null

  return (
    <Tela
      pilha
      titulo={p && ehAgradecimento(p) ? t('Agradecimento') : t('Pedido de oração')}
      {...(p
        ? {
            barraDeAcao: (
              <BarraDeAcao>
                <Botao
                  titulo={textoDeAcompanhar(p, t)}
                  icone={
                    p.orando.euEstouOrando ? 'check' : ehAgradecimento(p) ? 'oracao' : 'coracao'
                  }
                  variante={p.orando.euEstouOrando ? 'secundario' : 'primario'}
                  tamanho="grande"
                  // O nome não muda ao marcar: quem ouve o botão ouve o estado ("pressionado").
                  marcado={p.orando.euEstouOrando}
                  rotuloAcessivel={fala?.orando ?? ''}
                  carregando={orar.isPending}
                  desabilitado={consulta.travado}
                  {...(consulta.motivo ? { motivo: consulta.motivo } : {})}
                  aoPressionar={() => orar.mutate({ id: p.id, orando: !p.orando.euEstouOrando })}
                />
                {p.minha || podeDenunciar(p) ? (
                  <BotaoIcone
                    icone="maisAcoes"
                    rotulo={fala?.maisAcoes ?? ''}
                    lado={ALTURA.controle}
                    aoPressionar={() => setFolhaAberta(true)}
                  />
                ) : null}
              </BarraDeAcao>
            ),
          }
        : {})}
    >
      {pedido.isPending ? (
        <Esqueleto rotulo={t('Carregando o pedido')}>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      ) : pedido.error ? (
        <ErroDaTela
          erro={pedido.error}
          oQue={t('o pedido')}
          aoTentarDeNovo={() => void pedido.refetch()}
        />
      ) : (
        <>
          <CartaoDoPedido pedido={pedido.data} comunidadeId={comunidadeId} completo />
          <QuemEstaOrando pedido={pedido.data} />
          {orar.error ? <AvisoDeFalha erro={orar.error} /> : null}
          <MaisAcoesDoPedido
            pedido={pedido.data}
            comunidadeId={comunidadeId}
            aberta={folhaAberta}
            aoFechar={() => setFolhaAberta(false)}
            aoExcluir={voltarAosPedidos}
            aoBloquear={voltarAosPedidos}
          />
        </>
      )}
    </Tela>
  )
}

/** Quem está orando: os nomes que a API manda; sem nomes (pedido privado), só a contagem. */
function QuemEstaOrando({ pedido }: { pedido: PedidoDeOracao }) {
  const { t, idioma } = useIdioma()
  const { pessoas, total } = pedido.orando
  const agradecimento = ehAgradecimento(pedido)
  return (
    <Secao titulo={agradecimento ? t('Quem está agradecendo junto') : t('Quem está orando')}>
      {pessoas.length === 0 ? (
        <Texto variante="corpo" cor="textoSuave">
          {total === 0
            ? agradecimento
              ? t('Ninguém agradeceu junto ainda.')
              : t('Ninguém marcou que está orando ainda.')
            : `${quantosOrando(pedido, idioma)}.`}
        </Texto>
      ) : (
        <Cartao lista>
          <Lista>
            {pessoas.map((nome, i) => (
              <LinhaDeLista key={`${nome}-${i}`} avatar={{ nome }} titulo={nome} />
            ))}
          </Lista>
        </Cartao>
      )}
    </Secao>
  )
}

/** Edição: só de quem escreveu. Texto e quem vê se salvam separados. */
function EditarPedido(props: PropsDoPedido) {
  const { t } = useIdioma()
  const pedido = usePedidoDeOracao(props.comunidadeId, props.pedidoId)
  const contagem = useContagemDeLeitores(props.comunidadeId)
  return (
    <Tela
      pilha
      titulo={
        pedido.data && ehAgradecimento(pedido.data) ? t('Editar agradecimento') : t('Editar pedido')
      }
    >
      {pedido.isPending ? (
        <Esqueleto rotulo={t('Carregando o pedido')}>
          <CartaoDeEsqueleto titulo />
          <CartaoDeEsqueleto />
        </Esqueleto>
      ) : pedido.error ? (
        <ErroDaTela
          erro={pedido.error}
          oQue={t('o pedido')}
          aoTentarDeNovo={() => void pedido.refetch()}
        />
      ) : !pedido.data.minha ? (
        <Aviso tipo="alerta" titulo={t('Só quem escreveu altera')}>
          {t('Isto não foi escrito por você. Dá para acompanhar na lista.')}
        </Aviso>
      ) : (
        <>
          {/* A chave recria o formulário quando o servidor manda uma versão nova. */}
          <EditarTexto key={`t${pedido.data.versao}`} {...props} pedido={pedido.data} />
          <MudarVisibilidade
            key={`v${pedido.data.visibilidade}`}
            {...props}
            pedido={pedido.data}
            contagem={contagem}
            recarregar={() => void pedido.refetch()}
          />
          <MudarAnonimato
            comunidadeId={props.comunidadeId}
            pedido={pedido.data}
            recarregar={() => void pedido.refetch()}
          />
        </>
      )}
    </Tela>
  )
}

/**
 * Anônimo depois de publicado (D55): só a autora muda. Mostrar o nome pede
 * confirmação, porque quem lê passa a saber de quem é o pedido; esconder
 * avisa que quem já leu pode ter visto o nome.
 */
function MudarAnonimato({
  comunidadeId,
  pedido,
  recarregar,
}: {
  comunidadeId: string
  pedido: PedidoDeOracao
  recarregar: () => void
}) {
  const { t, idioma } = useIdioma()
  const mudar = useMudarAnonimato(comunidadeId)

  async function alternar(anonimo: boolean) {
    const ok = await confirmar(
      anonimo
        ? {
            titulo: t('Esconder o seu nome?'),
            mensagem: t(
              'O seu nome deixa de aparecer para todos, e no lugar fica "Anônimo". Quem já leu pode ter visto o seu nome antes desta mudança.',
            ),
            confirmar: t('Esconder meu nome'),
          }
        : {
            titulo: t('Mostrar o seu nome?'),
            mensagem: t('Quem pode ler vai saber que foi você quem escreveu.'),
            confirmar: t('Mostrar meu nome'),
          },
    )
    if (!ok) return
    mudar.mutate(
      { id: pedido.id, anonimo, versao: pedido.versao },
      {
        onSuccess: () =>
          mostrarToast({
            texto: anonimo ? t('Agora aparece como Anônimo.') : t('Agora o seu nome aparece.'),
          }),
      },
    )
  }

  return (
    <Cartao sobrancelha={t('Quem vê que foi você')} comecaComTitulo>
      <Interruptor
        rotulo={t('Publicar como anônimo')}
        ligado={pedido.anonimo}
        aoMudar={(ligado) => void alternar(ligado)}
        descricao={estadoDoAnonimato(pedido.anonimo, idioma)}
        desabilitado={mudar.isPending}
      />
      {ehErroDaApi(mudar.error, 'conflito') ? (
        <AvisoDeFalha erro={mudar.error} titulo={t('O texto mudou')} aoTentarDeNovo={recarregar} />
      ) : mudar.error ? (
        <AvisoDeFalha erro={mudar.error} />
      ) : null}
    </Cartao>
  )
}

function EditarTexto({ comunidadeId, pedido }: { comunidadeId: string; pedido: PedidoDeOracao }) {
  const { t } = useIdioma()
  const [texto, setTexto] = useState(pedido.texto ?? '')
  const editar = useEditarPedido(comunidadeId)
  // ADR 0011: editar o texto grava; excluir e mudar quem vê continuam (direitos da pessoa).
  const consulta = useTravaDeGravacao()
  const mudou = texto.trim() !== (pedido.texto ?? '').trim()
  // Texto mudado e não salvo: sair pergunta antes (A5). Nada vai para o aparelho.
  useConfirmarDescarte(mudou)
  return (
    <Cartao
      sobrancelha={t('Texto')}
      intervalo={ESPACO.e16}
      acoes={
        <Botao
          titulo={t('Salvar texto')}
          variante="secundario"
          desabilitado={consulta.travado || !mudou || !texto.trim()}
          motivo={
            consulta.motivo ??
            (texto.trim() ? t('Altere o texto para salvar.') : t('O texto não pode ficar vazio.'))
          }
          carregando={editar.isPending}
          aoPressionar={() =>
            editar.mutate(
              { id: pedido.id, texto: texto.trim(), versao: pedido.versao },
              { onSuccess: () => mostrarToast({ texto: t('Texto salvo.') }) },
            )
          }
        />
      }
    >
      <Campo
        rotulo={ehAgradecimento(pedido) ? t('Seu agradecimento') : t('Seu pedido')}
        value={texto}
        onChangeText={setTexto}
        multiline
        maxLength={2000}
        mostrarContador
      />
      <Aviso
        tipo="info"
        acao={{ titulo: t('Entenda como é guardado'), aoPressionar: entenderComoEGuardado }}
      >
        <Texto variante="legenda">{t(AVISO_DO_TEXTO)}</Texto>
      </Aviso>
      {editar.error ? <AvisoDeFalha erro={editar.error} /> : null}
    </Cartao>
  )
}

function MudarVisibilidade({
  comunidadeId,
  nomeDaComunidade,
  pedido,
  contagem,
  recarregar,
}: {
  comunidadeId: string
  nomeDaComunidade: string
  pedido: PedidoDeOracao
  contagem: Contagem
  recarregar: () => void
}) {
  const { t, idioma } = useIdioma()
  const [escolhida, setEscolhida] = useState<VisibilidadeDeOracao>(pedido.visibilidade)
  const mudar = useMudarVisibilidade(comunidadeId)
  const mudou = escolhida !== pedido.visibilidade

  /** TC-07.v1: antes e depois, e o que muda para quem já leu. */
  async function aplicar() {
    const de = pedido.visibilidade
    const ok = await confirmar({
      titulo: t('Mudar a visibilidade para {{publico}}?', {
        publico: t(NOME_DA_VISIBILIDADE[escolhida]),
      }),
      mensagem: [
        t('Antes: {{explicacao}}', {
          explicacao: explicarVisibilidade(de, nomeDaComunidade, contagem, idioma),
        }),
        t('Depois: {{explicacao}}', {
          explicacao: explicarVisibilidade(escolhida, nomeDaComunidade, contagem, idioma),
        }),
        ampliando(de, escolhida)
          ? `${t('Mais pessoas vão poder ler.')} ${leitores(escolhida, contagem, idioma)}`
          : t('Quem já leu pode ter lido antes desta mudança.'),
      ].join('\n\n'),
      confirmar: t('Mudar'),
    })
    if (!ok) return
    mudar.mutate(
      { id: pedido.id, de, para: escolhida },
      {
        onSuccess: () =>
          mostrarToast({
            texto: t('Agora quem vê: {{publico}}.', {
              publico: t(NOME_DA_VISIBILIDADE[escolhida]),
            }),
          }),
      },
    )
  }

  return (
    <Cartao
      sobrancelha={t('Quem vê')}
      intervalo={ESPACO.e16}
      acoes={
        <Botao
          titulo={t('Mudar quem vê')}
          variante="secundario"
          desabilitado={!mudou}
          motivo={t('Escolha um público diferente do atual.')}
          carregando={mudar.isPending}
          aoPressionar={() => void aplicar()}
        />
      }
    >
      <Texto variante="corpo">
        {t('Agora: {{publico}}.', { publico: t(NOME_DA_VISIBILIDADE[pedido.visibilidade]) })}{' '}
        {pedido.quemVe}
      </Texto>
      <ListaDeOpcoes
        rotulo={t('Escolha o novo público')}
        opcoes={opcoesDeVisibilidade(contagem, idioma)}
        valor={escolhida}
        aoMudar={setEscolhida}
      />
      {mudou ? (
        <Texto variante="legenda" cor="textoSuave">
          {explicarVisibilidade(escolhida, nomeDaComunidade, contagem, idioma)}
        </Texto>
      ) : null}
      {ehErroDaApi(mudar.error, 'visibilidade_mudou') ? (
        <AvisoDeFalha
          erro={mudar.error}
          titulo={t('Quem vê já tinha mudado')}
          aoTentarDeNovo={recarregar}
        />
      ) : mudar.error ? (
        <AvisoDeFalha erro={mudar.error} />
      ) : null}
    </Cartao>
  )
}
