import { NOME_DO_PAPEL } from '@uj/dominio'
import { ESPACO, RAIO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { ComunidadeDoVinculo, Membro } from '@/servicos/contrato'
import type { ResumoDoMinisterio } from '@/servicos/contratoDosMinisterios'
import type { MuralDaComunidade } from '@/servicos/contratoV3'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { CampoDeBusca } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { BlocoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { ErroDaTela } from '@/ui/Falha'
import { Icone } from '@/ui/Icone'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { EntradaEmCascata } from '@/ui/primitivasDeMovimento'
import { Secao } from '@/ui/Secao'
import { Segmentos } from '@/ui/Segmentos'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { parametro } from '@/utilidades/parametros'

import { juntarNomes } from '../eventos/respostas'
import { primeiroNome } from '../eventos/listaDeQuemVai'
import { useMinisterios } from '../ministerios/consultas'
import { iconeDoMinisterio, textoDosLideres } from '../ministerios/textos'
import { SemComunidade } from '../navegacao/SemComunidade'
import { TelaDoApp } from '../navegacao/TelaDoApp'
import { useEstaOnline } from '../offline/ProvedorOffline'
import { CartaoDoPedido } from '../oracao/CartaoDoPedido'
import { usePedidosDeOracao } from '../oracao/consultas'
import { fotoDoMembro } from '../perfil/imagens'
import { AvisoDeComunidadeNova } from './ComunidadeNova'
import { useDetalheDaComunidade, useMembros, useMural, usePedidosDeEntrada } from './consultas'
import { dataRelativa } from './datasRelativas'
import { useAtalhosDoMural } from './atalhosDoMural'
import { resumoDosMinisterios } from './ministeriosDaPessoa'
import { CHIP_DO_ESTADO_DA_COMUNIDADE, NOME_CURTO_DO_ESTADO_DA_COMUNIDADE } from './nomes'
import { usePode, usePodeEmAlgumMinisterio } from './permissoes'

/**
 * `/comunidade?segmento=pedidos` (toque na notificação de pedido) abre os pedidos de entrada;
 * `?segmento=convites`, o Convidar, onde os convites moram (D136).
 */
function segmentoDosPedidos(valor: string | null): 'pedidos' | 'convites' | null {
  return valor === 'pedidos' || valor === 'convites' ? valor : null
}

const pessoas = (n: number, t: Traduzir = traduzirAgora) =>
  t('{{n}} pessoa', { n, plural: '{{n}} pessoas' })

type Lado = 'mural' | 'pessoas'
/** O lado escolhido vale enquanto o app está aberto: voltar à aba não troca o que a pessoa via. */
let ladoLembrado: Lado = 'mural'
/** Para os testes começarem sempre pelo Mural. */
export function reiniciarLadoDaComunidade() {
  ladoLembrado = 'mural'
}

/** Quantas pessoas de cada grupo a aba mostra antes de "Ver as 13 pessoas". */
const PESSOAS_A_VISTA = 4
/** Quantos ministérios a aba mostra antes de "Ver os ministérios". */
const GRUPOS_A_VISTA = 4
/** Quantos pedidos e agradecimentos o Mural mostra (o resto está em "Ver todos"). */
const PEDIDOS_NO_MURAL = 2

function semAcento(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/**
 * Aba Comunidade da versão C (rota `/comunidade`, D126, D133): "15 pessoas servindo juntas", para
 * quem decide entradas o cartão "Pediram para entrar", e dois lados. No Mural, o aviso à vista,
 * "Vamos orar" e os avisos anteriores; em Pessoas, a busca pelo nome, "Convidar uma pessoa", os
 * ministérios, a organização, os membros e "Mais". Os ajustes da comunidade (lugares, modelos,
 * relatórios, configurações) moram em "Ajustes da comunidade", em Suas comunidades. Cada bloco só
 * aparece para quem pode usá-lo; quem decide de verdade é a API.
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
  return <Comunidade comunidade={comunidadeAtiva} />
}

function Comunidade({ comunidade }: { comunidade: ComunidadeDoVinculo }) {
  const { t } = useIdioma()
  const ativa = comunidade.estado === 'ativa'
  const online = useEstaOnline()
  const mural = useMural(comunidade.id)
  const detalhe = useDetalheDaComunidade(comunidade.id)
  const { podeConvidar, podePublicarOracao, mais, verPedidosEConvites, verPedidos } =
    useAtalhosDoMural(ativa)
  const equipeDeOracao = comunidade.designacoes.includes('equipe_oracao')
  const [lado, setLado] = useState<Lado>(ladoLembrado)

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
    // Os convites moram no Convidar desde a versão C (D136).
    if (segmento === 'convites') router.push('/codigo-da-comunidade')
    else router.push({ pathname: '/pedidos-de-entrada', params: { segmento } })
  }, [segmento, verPedidosEConvites])

  const dados = mural.data
  const total = dados?.pessoas.total
  const descricao =
    total === undefined
      ? undefined
      : t('{{n}} pessoa servindo', { n: total, plural: '{{n}} pessoas servindo juntas' })
  const pedidosDeEntrada = verPedidos ? (dados?.organizacao?.pedidosDeEntrada ?? 0) : 0

  function escolher(v: Lado) {
    ladoLembrado = v
    setLado(v)
  }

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

      {pedidosDeEntrada > 0 ? (
        <PediramParaEntrar comunidadeId={comunidade.id} quantos={pedidosDeEntrada} />
      ) : null}

      <Segmentos
        rotulo={t('O que ver na comunidade')}
        segmentos={[
          { valor: 'mural', rotulo: t('Mural') },
          { valor: 'pessoas', rotulo: t('Pessoas') },
        ]}
        valor={lado}
        aoMudar={escolher}
      />

      {lado === 'mural' ? (
        <>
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
              <AvisoAVista avisos={dados.avisos} />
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
          {dados && dados.avisos.total > 1 ? (
            <View style={{ alignItems: 'center' }}>
              <Botao
                titulo={t('Ver avisos anteriores')}
                variante="terciario"
                rotuloAcessivel={t('Ver avisos anteriores, {{total}} no todo', {
                  total: dados.avisos.total,
                })}
                aoPressionar={() => router.push('/avisos')}
              />
            </View>
          ) : null}
        </>
      ) : (
        <LadoDasPessoas comunidadeId={comunidade.id} podeConvidar={podeConvidar} mais={mais} />
      )}

      {verPedidos ? <AvisoDeComunidadeNova detalhe={detalhe.data} /> : null}
    </TelaDoApp>
  )
}

/** "Pediram para entrar": o número em destaque e o primeiro nome de quem pediu. */
function PediramParaEntrar({ comunidadeId, quantos }: { comunidadeId: string; quantos: number }) {
  const { t, idioma } = useIdioma()
  const { cores } = useTema()
  const pedidos = usePedidosDeEntrada(comunidadeId, true)
  const nomes = (pedidos.data ?? []).slice(0, 3).map((p) => primeiroNome(p.nome))
  const resto = quantos - nomes.length
  const quem = nomes.length
    ? resto > 0
      ? t('{{nomes}} e mais {{n}}', { nomes: nomes.join(', '), n: resto })
      : juntarNomes(nomes, idioma)
    : t('Toque para ver quem pediu')
  return (
    <Cartao material="vidro" lista>
      <Lista>
        <LinhaDeLista
          titulo={t('Pediram para entrar')}
          descricao={quem}
          rotuloAcessivel={t('{{n}} pessoa pediu para entrar: {{quem}}', {
            n: quantos,
            quem,
            plural: '{{n}} pessoas pediram para entrar: {{quem}}',
          })}
          extra={
            <View
              style={{
                minWidth: ESPACO.e32,
                height: ESPACO.e32,
                paddingHorizontal: ESPACO.e8,
                borderRadius: RAIO.pilula,
                backgroundColor: cores.primaria,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Texto variante="apoio" peso="forte" cor="sobrePrimaria" tabular>
                {String(quantos)}
              </Texto>
            </View>
          }
          aoPressionar={() => router.push('/pedidos-de-entrada')}
        />
      </Lista>
    </Cartao>
  )
}

/**
 * O aviso à vista (o fixado, ou o mais recente) no cartão de vidro, com o começo do texto. Quem
 * manda avisos o faz pelo botão Novo; aqui não se repete o caminho (D98).
 */
function AvisoAVista({ avisos }: { avisos: MuralDaComunidade['avisos'] }) {
  const { t, idioma } = useIdioma()
  const { cores } = useTema()
  const destaque = avisos.destaque
  if (!destaque) {
    return (
      <Cartao titulo={t('Nenhum aviso por enquanto.')}>
        <Texto variante="corpo" cor="textoSuave">
          {t('Os avisos da liderança aparecem aqui.')}
        </Texto>
      </Cartao>
    )
  }
  const quando = dataRelativa(destaque.publicadoEm, undefined, t, idioma)
  return (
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
  )
}

/**
 * "Vamos orar": os pedidos e agradecimentos mais recentes que a pessoa já pode ler, com "Estou
 * orando". Vêm de `GET /oracao` (a mesma regra de quem lê da tela própria) e nunca ficam guardados
 * no aparelho. Quem serve pede oração pelo botão Novo; a liderança, cujo Novo é outro, pede aqui.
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
  const pode = usePode()
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const pedidos = usePedidosDeOracao(comunidadeId, 'outros', 'ocultar')
  const recentes = (pedidos.data ?? []).slice(0, PEDIDOS_NO_MURAL)
  // O Novo da liderança não tem "Pedir oração" (D126): sem isto ela não teria por onde pedir.
  const pedeAqui = podePublicar && podeEmAlgum('evento', 'criar') && pode('pedido_oracao', 'criar')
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
      ) : recentes.length ? (
        <View style={{ gap: ESPACO.e12 }}>
          {recentes.map((p) => (
            <CartaoDoPedido key={p.id} pedido={p} comunidadeId={comunidadeId} />
          ))}
        </View>
      ) : (
        <Cartao>
          <Texto variante="corpo" cor="textoSuave">
            {pedidos.isError || !online
              ? t('Com internet, os pedidos aparecem aqui.')
              : t('Nenhum pedido por enquanto.')}
          </Texto>
        </Cartao>
      )}
      {pedeAqui ? (
        <View style={{ alignItems: 'center' }}>
          <Botao
            titulo={t('Pedir oração ou agradecer')}
            variante="terciario"
            desabilitado={!online}
            {...(online
              ? {}
              : {
                  motivo: t(
                    'Precisa de internet para publicar. O texto não é guardado no aparelho.',
                  ),
                })}
            aoPressionar={() => router.push('/oracao/novo')}
          />
        </View>
      ) : null}
    </Secao>
  )
}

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

/**
 * O lado Pessoas: procurar pelo nome, "Convidar uma pessoa", os ministérios (os da pessoa
 * primeiro), a organização (administração e organização), os membros e "Mais". Quem pode mudar
 * papel abre a pessoa; o resto lê a linha.
 */
function LadoDasPessoas({
  comunidadeId,
  podeConvidar,
  mais,
}: {
  comunidadeId: string
  podeConvidar: boolean
  mais: ReturnType<typeof useAtalhosDoMural>['mais']
}) {
  const { t } = useIdioma()
  const pode = usePode()
  const { conta } = useSessao()
  const membros = useMembros(comunidadeId)
  const ministerios = useMinisterios(comunidadeId, { ativo: pode('ministerio', 'ler') })
  const [busca, setBusca] = useState('')
  const cria = pode('ministerio', 'gerenciar')

  const ativos = (membros.data ?? []).filter((m) => m.estado === 'ativo')
  const organizacao = ativos.filter((m) => m.papel !== 'membro')
  const deMembro = ativos.filter((m) => m.papel === 'membro')
  const grupos = [...(ministerios.data?.ministerios ?? [])].sort(
    (a, b) =>
      Number(b.minhaFuncao !== null) - Number(a.minhaFuncao !== null) || b.pessoas - a.pessoas,
  )
  const termo = semAcento(busca.trim())
  const achados = termo ? ativos.filter((m) => semAcento(m.nome).includes(termo)) : []

  function linha(m: Membro) {
    const ehVoce = m.contaId === conta?.id
    // "Uma pessoa" abre para todos (D135): quem gerencia muda ali; os outros veem e podem bloquear.
    // A própria pessoa se vê no Perfil.
    const editavel = !ehVoce
    const papel = m.papel === 'membro' ? null : t(NOME_DO_PAPEL[m.papel])
    const grupo = resumoDosMinisterios(m.ministerios, 2, t)
    const descricao = [papel, grupo].filter(Boolean).join(', ') || t(NOME_DO_PAPEL[m.papel])
    return (
      <LinhaDeLista
        key={m.vinculoId}
        avatar={{
          nome: m.nome,
          dados: { ...(m.avatar ?? {}), foto: fotoDoMembro(comunidadeId, m) },
        }}
        titulo={ehVoce ? t('{{nome}} (você)', { nome: m.nome }) : m.nome}
        descricao={descricao}
        {...(editavel
          ? {
              aoPressionar: () =>
                router.push({
                  pathname: '/membro/[vinculoId]',
                  params: { vinculoId: m.vinculoId },
                }),
            }
          : { semSeta: true })}
      />
    )
  }

  return (
    <>
      <CampoDeBusca rotulo={t('Procurar pelo nome')} valor={busca} aoMudar={setBusca} />

      {membros.isPending ? (
        <Esqueleto rotulo={t('Carregando as pessoas')}>
          <BlocoDeEsqueleto largura="100%" altura={180} />
        </Esqueleto>
      ) : membros.error ? (
        <ErroDaTela
          erro={membros.error}
          titulo={t('As pessoas não carregaram')}
          aoTentarDeNovo={() => void membros.refetch()}
        />
      ) : termo ? (
        achados.length ? (
          <Cartao lista>
            <Lista>{achados.map(linha)}</Lista>
          </Cartao>
        ) : (
          <EstadoVazio
            icone="buscar"
            titulo={t('Ninguém com esse nome')}
            descricao={t('Confira a grafia ou busque por outra parte do nome.')}
            acao={{
              titulo: t('Limpar a busca'),
              variante: 'secundario',
              aoPressionar: () => setBusca(''),
            }}
          />
        )
      ) : (
        <>
          {podeConvidar ? (
            <Cartao lista>
              <Lista>
                <LinhaDeLista
                  icone="convidar"
                  titulo={t('Convidar uma pessoa')}
                  descricao={t('Por link ou pelo QR da parede')}
                  aoPressionar={() => router.push('/convidar')}
                />
              </Lista>
            </Cartao>
          ) : null}

          {grupos.length || cria ? (
            <Secao estilo="titulo" titulo={t('Ministérios')} contagem={grupos.length}>
              <Cartao lista>
                <Lista>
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
                  {grupos.length === 0 ? (
                    <LinhaDeLista
                      icone="adicionar"
                      titulo={t('Criar o primeiro ministério')}
                      descricao={t('Grupos como Música e Recepção, cada um com quem lidera.')}
                      aoPressionar={() => router.push('/ministerios/novo')}
                    />
                  ) : grupos.length > GRUPOS_A_VISTA || cria ? (
                    <LinhaDeLista
                      icone="comunidade"
                      titulo={t('Todos os ministérios')}
                      aoPressionar={() => router.push('/ministerios')}
                    />
                  ) : null}
                </Lista>
              </Cartao>
            </Secao>
          ) : null}

          {organizacao.length ? (
            <Secao estilo="titulo" titulo={t('Organização')} contagem={organizacao.length}>
              <Cartao lista>
                <Lista>{organizacao.map(linha)}</Lista>
              </Cartao>
            </Secao>
          ) : null}

          {deMembro.length ? (
            <Secao estilo="titulo" titulo={t('Membros')} contagem={deMembro.length}>
              <Cartao lista>
                <Lista>{deMembro.slice(0, PESSOAS_A_VISTA).map(linha)}</Lista>
              </Cartao>
            </Secao>
          ) : null}
          {ativos.length > organizacao.length + PESSOAS_A_VISTA ||
          membros.data.some((m) => m.estado !== 'ativo') ? (
            <View style={{ alignItems: 'center' }}>
              <Botao
                titulo={
                  ativos.length > 1
                    ? t('Ver as {{n}} pessoas', { n: ativos.length })
                    : t('Ver todas as pessoas')
                }
                variante="terciario"
                aoPressionar={() => router.push('/pessoas')}
              />
            </View>
          ) : null}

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
        </>
      )}
    </>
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
