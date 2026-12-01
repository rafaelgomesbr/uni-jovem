import { useMutation } from '@tanstack/react-query'
import { ESPACO, RAIO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { useWindowDimensions, View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import { mensagemDoErro } from '@/servicos/erros'
import { copiarTexto } from '@/utilidades/compartilhar'
import { confirmar } from '@/utilidades/confirmar'
import { Aviso } from '@/ui/Aviso'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { CartaoDeDestaque } from '@/ui/CartaoDeDestaque'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { anunciar } from '@/ui/anunciar'
import { Chip } from '@/ui/Chip'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { useFocoAoMudar, type NoDeTexto } from '@/ui/foco'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { SemComunidade } from '../navegacao/SemComunidade'
import { AlteracoesDescartadas } from './AlteracoesDescartadas'
import { suaVersao, versaoDoServidor } from './comparacao'
import { textoParaCopiar } from './fila'
import {
  diaEMesNoAparelho,
  horaNoAparelho,
  quandoNoAparelho,
  seloDaOperacao,
  textoDoPreparo,
} from './formatos'
import { MENSAGEM_DA_WEB } from './mensagens'
import { useOffline, type Offline } from './ProvedorOffline'
import type { OperacaoNaFila } from './tipos'

const MOTIVO_PADRAO_DA_RECUSA = paraTraduzir('O servidor não aceitou esta alteração.')

/**
 * Rota `/pendencias` (3.7.6): o estado da sincronização num cartão de
 * destaque com "Sincronizar agora"; depois conflitos, recusadas, o que
 * aguarda envio e o que está guardado neste aparelho.
 */
export function TelaPendencias() {
  const { t } = useIdioma()
  const offline = useOffline()
  const { comunidadeAtiva } = useSessao()
  // Resolver, descartar ou remover tira o item da tela: o foco volta para o título.
  const { alvo: tituloRef, pedirFoco } = useFocoAoMudar<NoDeTexto>(
    `${offline.operacoes.map((o) => `${o.chave}:${o.estado}`).join()}|${offline.pacotes.length}`,
  )
  return (
    <Tela
      pilha
      refDoTitulo={tituloRef}
      titulo={t('Uso sem internet')}
      descricao={t('O que foi feito sem internet e ainda não chegou ao servidor.')}
    >
      <AlteracoesDescartadas />
      {!offline.disponivel ? (
        <Aviso tipo="info" titulo={t('Uso sem internet não funciona aqui')}>
          {t(offline.motivoIndisponivel ?? MENSAGEM_DA_WEB)}
        </Aviso>
      ) : comunidadeAtiva ? (
        <Pendencias
          offline={offline}
          nomeDaComunidade={comunidadeAtiva.nome}
          pedirFoco={pedirFoco}
        />
      ) : (
        <SemComunidade oQue="as pendências" />
      )}
    </Tela>
  )
}

interface AcaoLocal {
  chave: string
  executar: () => Promise<void>
  /** Frase anunciada ao leitor de tela quando der certo (o item some da tela). */
  feito?: string
}

/**
 * Ações locais rodam sem rede: `networkMode: 'always'` (o padrão pausaria offline).
 * Quem tem `pedirFoco` devolve o foco ao título, já que o item tocado some.
 */
function useAcaoLocal(pedirFoco?: () => void) {
  return useMutation({
    mutationFn: async (acao: AcaoLocal) => {
      pedirFoco?.()
      await acao.executar()
    },
    onSuccess: (_r, acao) => {
      if (acao.feito) anunciar(acao.feito)
    },
    networkMode: 'always',
  })
}

type PedirFoco = () => void

function Pendencias({
  offline,
  nomeDaComunidade,
  pedirFoco,
}: {
  offline: Offline
  nomeDaComunidade: string
  pedirFoco: PedirFoco
}) {
  const { t, idioma } = useIdioma()
  const conflitos = offline.operacoes.filter((o) => o.estado === 'conflito')
  const recusadas = offline.operacoes.filter((o) => o.estado === 'rejeitada')
  const aguardando = offline.operacoes.filter((o) => o.estado === 'pendente')
  const nada = !offline.operacoes.length && !offline.pacotes.length

  return (
    <>
      <Sincronizacao
        offline={offline}
        nomeDaComunidade={nomeDaComunidade}
        pendentes={aguardando.length}
      />
      {conflitos.length ? (
        <Secao
          titulo={t('Conflitos a resolver ({{n}})', { n: conflitos.length })}
          rodape={t(
            'Isto mudou no servidor enquanto você estava sem conexão. Compare e escolha qual versão vale; nada é decidido sem você.',
          )}
        >
          {conflitos.map((op) => (
            <Conflito key={op.chave} op={op} offline={offline} pedirFoco={pedirFoco} />
          ))}
        </Secao>
      ) : null}
      {recusadas.length ? (
        <Secao titulo={t('Recusadas pelo servidor ({{n}})', { n: recusadas.length })}>
          {recusadas.map((op) => (
            <Recusada key={op.chave} op={op} offline={offline} pedirFoco={pedirFoco} />
          ))}
        </Secao>
      ) : null}
      {aguardando.length ? (
        <Secao
          titulo={t('Aguardando envio ({{n}})', { n: aguardando.length })}
          rodape={
            offline.online
              ? t('Vão para o servidor na próxima sincronização.')
              : t('Ficam guardadas neste aparelho e vão sozinhas quando a internet voltar.')
          }
        >
          <CartaoDeVidro lista>
            <Lista>
              {aguardando.map((op) => (
                <LinhaDeLista
                  key={op.chave}
                  icone="relogio"
                  titulo={op.descricao}
                  descricao={
                    op.tentativas
                      ? t('Feita em {{quando}} · já tentamos enviar', {
                          quando: quandoNoAparelho(op.criadaEm, idioma),
                        })
                      : t('Feita em {{quando}}', { quando: quandoNoAparelho(op.criadaEm, idioma) })
                  }
                  extra={<Chip texto={seloDaOperacao(op, t)} tom="alerta" />}
                  rotuloAcessivel={`${op.descricao}. ${seloDaOperacao(op, t)}. ${t('Feita em {{quando}}', { quando: quandoNoAparelho(op.criadaEm, idioma) })}`}
                />
              ))}
            </Lista>
          </CartaoDeVidro>
        </Secao>
      ) : null}
      <Preparados offline={offline} pedirFoco={pedirFoco} />
      {nada ? (
        <EstadoVazio
          icone="confirmado"
          titulo={t('Nada pendente')}
          descricao={t(
            'Tudo o que você fez já está no servidor. Para usar um encontro sem internet, abra o encontro, role até Outras coisas e toque em Baixar para usar sem internet.',
          )}
          acao={{
            titulo: t('Ver a agenda'),
            icone: 'programacoes',
            aoPressionar: () => router.push({ pathname: '/agenda', params: { vista: 'lista' } }),
          }}
        />
      ) : null}
    </>
  )
}

/**
 * Cartão de destaque (3.7.6): "SINCRONIZAÇÃO", o estado em `tituloCartao`
 * ("Tudo sincronizado", "3 alterações pendentes", "Sem conexão"), a última
 * vez e o prazo de uso sem internet, e "Sincronizar agora" (primário inverso).
 */
function Sincronizacao({
  offline,
  nomeDaComunidade,
  pendentes,
}: {
  offline: Offline
  nomeDaComunidade: string
  pendentes: number
}) {
  const { t } = useIdioma()
  const [pediu, setPediu] = useState(false)
  const { online, fase, erro, ultimaSincronizacao, validoAte } = offline
  const titulo = !online
    ? t('Sem conexão')
    : pendentes
      ? t('{{n}} alteração pendente', { n: pendentes, plural: '{{n}} alterações pendentes' })
      : t('Tudo sincronizado')
  const detalhes = [
    ultimaSincronizacao
      ? t('Última às {{hora}} de {{dia}}.', {
          hora: horaNoAparelho(ultimaSincronizacao),
          dia: diaEMesNoAparelho(ultimaSincronizacao),
        })
      : t('Ainda não houve sincronização neste aparelho para {{comunidade}}.', {
          comunidade: nomeDaComunidade,
        }),
    online
      ? t('As alterações vão sozinhas: ao abrir o app, ao voltar para ele e quando a rede volta.')
      : t('O que você fizer fica guardado neste aparelho e vai quando a internet voltar.'),
    validoAte
      ? t('Uso sem internet válido até {{dia}} às {{hora}}; cada sincronização renova o prazo.', {
          dia: diaEMesNoAparelho(validoAte),
          hora: horaNoAparelho(validoAte),
        })
      : null,
  ]
  return (
    <>
      <CartaoDeDestaque
        sobrancelha={t('Sincronização')}
        titulo={titulo}
        acoes={
          <Botao
            titulo={t('Sincronizar agora')}
            icone="sincronizar"
            carregando={fase === 'sincronizando'}
            desabilitado={!online}
            motivo={t('Sem conexão. A sincronização acontece sozinha quando a internet voltar.')}
            aoPressionar={() => {
              setPediu(true)
              void offline.sincronizarAgora()
            }}
          />
        }
      >
        <View style={{ gap: ESPACO.e4 }}>
          {detalhes.filter(Boolean).map((linha) => (
            <Texto key={linha} variante="legenda" cor="textoSuave">
              {linha}
            </Texto>
          ))}
        </View>
      </CartaoDeDestaque>
      {fase === 'falha' && erro ? (
        <Aviso
          tipo="erro"
          titulo={t('Falha ao sincronizar')}
          anunciar
          acao={{
            titulo: t('Tentar de novo'),
            aoPressionar: () => void offline.sincronizarAgora(),
          }}
        >
          {erro}
        </Aviso>
      ) : null}
      {pediu && fase === 'concluido' ? (
        <Aviso tipo="sucesso" anunciar>
          {t('Sincronização concluída.')}
        </Aviso>
      ) : null}
    </>
  )
}

/**
 * Uma das versões do conflito, lado a lado com a outra: bloco tonal sem
 * borda (nada de caixa com borda dentro do cartão), lido como um item só.
 */
function Versao({ titulo, linhas }: { titulo: string; linhas: string[] }) {
  const { cores, solido } = useTema()
  return (
    <View
      accessible
      accessibilityLabel={`${titulo}: ${linhas.join('. ')}`}
      style={{
        flex: 1,
        gap: ESPACO.e4,
        padding: ESPACO.e12,
        borderRadius: RAIO.controle,
        backgroundColor: solido(cores.tonal),
      }}
    >
      <Texto variante="rotulo" cor="textoSuave">
        {titulo}
      </Texto>
      {linhas.map((l) => (
        <Texto key={l} variante="corpo">
          {l}
        </Texto>
      ))}
    </View>
  )
}

function Conflito({
  op,
  offline,
  pedirFoco,
}: {
  op: OperacaoNaFila
  offline: Offline
  pedirFoco: PedirFoco
}) {
  const { t } = useIdioma()
  const { fontScale } = useWindowDimensions()
  const acao = useAcaoLocal(pedirFoco)
  const ocupado = acao.isPending && acao.variables?.chave === op.chave
  return (
    <CartaoDeVidro
      titulo={op.descricao}
      acoes={
        <ParDeBotoes>
          <Botao
            titulo={t('Ficar com a do servidor')}
            variante="secundario"
            rotuloAcessivel={t('Ficar com a do servidor: {{alteracao}}', {
              alteracao: op.descricao,
            })}
            desabilitado={ocupado}
            aoPressionar={() =>
              acao.mutate({
                chave: op.chave,
                executar: () => offline.descartar(op.chave),
                feito: t('Conflito resolvido: ficou a versão do servidor.'),
              })
            }
          />
          <Botao
            titulo={t('Aplicar a minha')}
            variante="secundario"
            rotuloAcessivel={t('Aplicar a minha: {{alteracao}}', { alteracao: op.descricao })}
            carregando={ocupado}
            aoPressionar={() =>
              acao.mutate({
                chave: op.chave,
                executar: () => offline.refazer(op.chave),
                feito: t('Conflito resolvido: sua versão vai para o servidor.'),
              })
            }
          />
        </ParDeBotoes>
      }
    >
      {op.mensagem ? <Texto variante="corpo">{t(op.mensagem)}</Texto> : null}
      <View style={{ flexDirection: fontScale >= 1.35 ? 'column' : 'row', gap: ESPACO.e12 }}>
        <Versao titulo={t('Sua versão (neste aparelho)')} linhas={suaVersao(op, t)} />
        <Versao titulo={t('Versão atual do servidor')} linhas={versaoDoServidor(op, t)} />
      </View>
      {acao.error && acao.variables?.chave === op.chave ? (
        <Aviso tipo="erro" titulo={t('Não deu certo')} anunciar>
          {mensagemDoErro(acao.error)}
        </Aviso>
      ) : null}
    </CartaoDeVidro>
  )
}

function Recusada({
  op,
  offline,
  pedirFoco,
}: {
  op: OperacaoNaFila
  offline: Offline
  pedirFoco: PedirFoco
}) {
  const { t, idioma } = useIdioma()
  const acao = useAcaoLocal(pedirFoco)
  const [copiado, setCopiado] = useState(false)
  const ocupado = acao.isPending && acao.variables?.chave === op.chave

  async function descartar() {
    const ok = await confirmar({
      titulo: t('Descartar esta alteração?'),
      mensagem: t('"{{alteracao}}" sai deste aparelho e não é enviada.', {
        alteracao: op.descricao,
      }),
      confirmar: t('Descartar'),
      destrutivo: true,
    })
    if (ok) {
      acao.mutate({
        chave: op.chave,
        executar: () => offline.descartar(op.chave),
        feito: t('Alteração descartada.'),
      })
    }
  }

  return (
    <CartaoDeVidro
      titulo={op.descricao}
      extra={<Chip texto={t('Recusada')} tom="erro" />}
      acoes={
        <View style={{ gap: ESPACO.e12 }}>
          <ParDeBotoes>
            <Botao
              titulo={t('Refazer')}
              variante="secundario"
              rotuloAcessivel={t('Refazer: {{alteracao}}', { alteracao: op.descricao })}
              carregando={ocupado}
              aoPressionar={() =>
                acao.mutate({
                  chave: op.chave,
                  executar: () => offline.refazer(op.chave),
                  feito: t('Alteração enviada de novo para a fila.'),
                })
              }
            />
            <Botao
              titulo={t('Copiar')}
              variante="secundario"
              rotuloAcessivel={t('Copiar: {{alteracao}}', { alteracao: op.descricao })}
              aoPressionar={() => void copiarTexto(textoParaCopiar(op, t)).then(setCopiado)}
            />
          </ParDeBotoes>
          <Botao
            titulo={t('Descartar')}
            variante="destrutivo"
            rotuloAcessivel={t('Descartar: {{alteracao}}', { alteracao: op.descricao })}
            desabilitado={ocupado}
            aoPressionar={() => void descartar()}
          />
        </View>
      }
    >
      <Texto variante="corpo">
        {t('Motivo: {{motivo}}', { motivo: t(op.mensagem ?? MOTIVO_PADRAO_DA_RECUSA) })}
      </Texto>
      <Texto variante="meta" cor="textoSuave">
        {t('Feita em {{quando}}', { quando: quandoNoAparelho(op.criadaEm, idioma) })}
      </Texto>
      {copiado ? (
        <Aviso tipo="sucesso" anunciar>
          {t('Copiado.')}
        </Aviso>
      ) : null}
      {acao.error && acao.variables?.chave === op.chave ? (
        <Aviso tipo="erro" titulo={t('Não deu certo')} anunciar>
          {mensagemDoErro(acao.error)}
        </Aviso>
      ) : null}
    </CartaoDeVidro>
  )
}

/** "Guardado neste aparelho" (3.7.6): cada programação abre o detalhe e pode sair do aparelho. */
function Preparados({ offline, pedirFoco }: { offline: Offline; pedirFoco: PedirFoco }) {
  const { t } = useIdioma()
  const acao = useAcaoLocal(pedirFoco)
  if (!offline.pacotes.length) return null
  return (
    <Secao
      titulo={t('Guardado neste aparelho')}
      rodape={t('{{n}} encontro guardado, cifrado, para usar sem internet.', {
        n: offline.pacotes.length,
        plural: '{{n}} encontros guardados, cifrados, para usar sem internet.',
      })}
    >
      <CartaoDeVidro lista opaco>
        <Lista>
          {offline.pacotes.flatMap((p) => [
            <LinhaDeLista
              key={p.eventoId}
              icone="guardadoNoAparelho"
              titulo={p.titulo}
              descricao={textoDoPreparo(p.baixadoEm, offline.validoAte ?? p.validoAte, t)}
              aoPressionar={() =>
                router.push({ pathname: '/evento/[eventoId]', params: { eventoId: p.eventoId } })
              }
            />,
            <LinhaDeLista
              key={`${p.eventoId}-remover`}
              icone="excluir"
              titulo={t('Remover deste aparelho')}
              destrutivo
              rotuloAcessivel={t('Remover deste aparelho: {{encontro}}', { encontro: p.titulo })}
              aoPressionar={
                acao.isPending && acao.variables?.chave === p.eventoId
                  ? undefined
                  : () =>
                      acao.mutate({
                        chave: p.eventoId,
                        executar: () => offline.removerPacote(p.eventoId),
                        feito: t('{{encontro}} saiu deste aparelho.', { encontro: p.titulo }),
                      })
              }
            />,
          ])}
        </Lista>
      </CartaoDeVidro>
    </Secao>
  )
}
