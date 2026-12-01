import { ALTURA, ESPACO, RAIO, RITMO } from '@uj/tokens'
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import { useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, type ReactNode } from 'react'
import { Linking, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { NOME_DO_APP } from '@/constantes'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { ehErroDaApi, mensagemDoErro, SemConexao } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { voltar } from '@/ui/CabecalhoDeTela'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { Tela } from '@/ui/Tela'
import { TextoAnunciado } from '@/ui/TextoAnunciado'
import { mostrarToast, registrarRodape } from '@/ui/Toast'
import { ProvedorDeTemaForcado, useTema } from '@/ui/tema'
import { Vidro } from '@/ui/Vidro'
import { parametro } from '@/utilidades/parametros'
import { voltarOu } from '@/ui/navegacao'

import { SemComunidade } from '../navegacao/SemComunidade'
import { useOffline, usePacoteDoEvento } from '../offline/ProvedorOffline'
import { listaDeCheckinLocal } from '../offline/vistaLocal'
import { useDesfazerPresenca, useListaDeCheckin, useMarcarPresenca } from './consultas'
import { codigoDeEntradaValido, formatarCodigo } from './nomes'
import { SoQuemPodeNoEncontro } from './SoQuemPodeNoEncontro'
import { useMarcarPresencaNoAparelho } from './TelaCheckin'

/** O mesmo código lido de novo dentro deste intervalo é ignorado (a câmera lê várias vezes). */
const INTERVALO_ENTRE_LEITURAS_MS = 3_000

/** Visor de 240 por 240 com cantos em L de 32 (3.5.3); não há token de layout para o visor. */
const LADO_DO_VISOR = 240

/** Rota `/evento/[eventoId]/ler-qr`: atalho por câmera; a busca por nome segue a um toque. */
export function TelaLerQr() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const eventoId = parametro(useLocalSearchParams<{ eventoId: string }>().eventoId)
  if (!comunidadeAtiva || !eventoId) {
    return (
      <Tela pilha modal titulo={t('Ler QR')}>
        <SemComunidade oQue="o check-in" />
      </Tela>
    )
  }
  // O líder do ministério do encontro também lê os códigos (ADR 0010).
  return (
    <SoQuemPodeNoEncontro
      comunidadeId={comunidadeAtiva.id}
      eventoId={eventoId}
      recurso="presenca"
      acao="registrar"
      negado={
        <Tela pilha modal titulo={t('Ler QR')}>
          <Aviso tipo="info" titulo={t('Só quem organiza o encontro registra presença')}>
            {t('Mostre o seu código para quem está fazendo o check-in.')}
          </Aviso>
        </Tela>
      }
      carregando={
        <Tela pilha modal titulo={t('Ler QR')}>
          <Esqueleto rotulo={t('Carregando o encontro')}>
            <LinhaDeEsqueleto altura={88} />
          </Esqueleto>
        </Tela>
      }
    >
      {/* A câmera é sempre escura (3.5.3): o tema da tela não segue o sistema aqui. */}
      <ProvedorDeTemaForcado nome="escuro">
        <LerQr comunidadeId={comunidadeAtiva.id} eventoId={eventoId} />
      </ProvedorDeTemaForcado>
    </SoQuemPodeNoEncontro>
  )
}

/**
 * Ler QR (3.5.3): câmera de ponta a ponta, sempre escura; o visor de 240 no
 * centro com cantos em L na cor primária; a instrução numa pílula de vidro no
 * topo; o resultado em toast (anunciado); embaixo, "Buscar pelo nome", que
 * volta para a lista. Sem permissão, um estado vazio com a ação.
 */
function LerQr({ comunidadeId, eventoId }: { comunidadeId: string; eventoId: string }) {
  const { t } = useIdioma()
  const [permissao, pedirPermissao] = useCameraPermissions()
  const lista = useListaDeCheckin(comunidadeId, eventoId)
  const marcar = useMarcarPresenca(comunidadeId, eventoId)
  const desfazer = useDesfazerPresenca(comunidadeId, eventoId)
  const offline = useOffline()
  const guardado = usePacoteDoEvento(eventoId).data ?? null
  const listaLocal = guardado ? listaDeCheckinLocal(guardado.pacote, offline.operacoes) : null
  const semRede =
    !offline.online ||
    (lista.isPending && lista.fetchStatus === 'paused') ||
    lista.error instanceof SemConexao
  // Sem conexão e com o evento preparado: a leitura entra na fila deste aparelho.
  const usarLocal = semRede && listaLocal !== null
  const marcarLocal = useMarcarPresencaNoAparelho(eventoId, guardado?.pacote.vinculoId ?? null)
  // A câmera chama o leitor muitas vezes por segundo: guarda a última leitura sem re-renderizar.
  const ultimaLeitura = useRef({ codigo: '', em: 0 })
  const registrando = marcar.isPending || marcarLocal.isPending

  function aoLer({ data }: BarcodeScanningResult) {
    const agora = Date.now()
    const codigo = codigoDeEntradaValido(data)
    const anterior = ultimaLeitura.current
    if (registrando) return
    if (data === anterior.codigo && agora - anterior.em < INTERVALO_ENTRE_LEITURAS_MS) return
    ultimaLeitura.current = { codigo: data, em: agora }
    if (!codigo) {
      mostrarToast({
        texto: t('Este QR não é um código de entrada do {{app}}.', { app: NOME_DO_APP }),
        tipo: 'erro',
      })
      return
    }
    const nome = (usarLocal ? listaLocal : lista.data)?.inscritos.find(
      (i) => i.codigo === codigo,
    )?.nome
    if (usarLocal) {
      marcarLocal.mutate(
        { alvo: { codigo }, origem: 'qr', nome: nome ?? formatarCodigo(codigo) },
        {
          onSuccess: (r) =>
            mostrarToast(
              r.situacao === 'repetida'
                ? {
                    texto: nome
                      ? t('{{nome}} já estava anotado neste aparelho.', { nome })
                      : t('Este código já estava anotado neste aparelho.'),
                    tipo: 'info',
                  }
                : nome
                  ? {
                      texto: t(
                        'Presença de {{nome}} anotada neste aparelho. Vai quando a internet voltar.',
                        { nome },
                      ),
                    }
                  : {
                      texto: t(
                        'Código fora da lista baixada. Ficou anotado e o servidor confere depois.',
                      ),
                      tipo: 'info',
                    },
            ),
          onError: (erro) => mostrarToast({ texto: mensagemDoErro(erro), tipo: 'erro' }),
        },
      )
      return
    }
    marcar.mutate(
      { alvo: { codigo }, origem: 'qr', nome: nome ?? formatarCodigo(codigo) },
      {
        onSuccess: (r) =>
          mostrarToast(
            r.jaRegistrada
              ? {
                  texto: nome
                    ? t('{{nome}} já estava com presença.', { nome })
                    : t('Esta pessoa já estava com presença.'),
                  tipo: 'info',
                }
              : {
                  texto: nome
                    ? t('Presença de {{nome}} registrada.', { nome })
                    : t('Presença de quem tem este código registrada.'),
                  // A câmera continua aberta: se leu a pessoa errada, o Desfazer está a um toque.
                  acao: {
                    titulo: t('Desfazer'),
                    aoPressionar: () =>
                      desfazer.mutate(
                        { presencaId: r.id, nome: nome ?? t('quem tem este código') },
                        {
                          onSuccess: () =>
                            mostrarToast({
                              texto: nome
                                ? t('Presença de {{nome}} desfeita.', { nome })
                                : t('Presença de quem tem este código desfeita.'),
                              tipo: 'info',
                            }),
                        },
                      ),
                  },
                },
          ),
        onError: (erro) =>
          mostrarToast({
            texto:
              ehErroDaApi(erro) && erro.status === 404
                ? t('Código não encontrado neste encontro. Confira se a inscrição é dele.')
                : t('Não deu para registrar agora. Tente de novo ou use a busca por nome.'),
            tipo: 'erro',
          }),
      },
    )
  }

  const instrucao = registrando
    ? t('Registrando a presença')
    : usarLocal
      ? t('Sem conexão: a leitura fica neste aparelho')
      : t('Aponte para o QR de entrada')

  if (permissao && !permissao.granted) {
    return (
      <Moldura instrucao={t('A câmera está desligada')}>
        <EstadoVazio
          icone="qr"
          titulo={t('Permita a câmera para ler o QR')}
          descricao={t(
            'O {{app}} usa a câmera só para ler o código de entrada. A imagem não é gravada nem enviada.',
            { app: NOME_DO_APP },
          )}
          acao={
            permissao.canAskAgain
              ? { titulo: t('Permitir a câmera'), aoPressionar: () => void pedirPermissao() }
              : {
                  titulo: t('Abrir os ajustes'),
                  aoPressionar: () => void Linking.openSettings().catch(() => undefined),
                }
          }
        />
      </Moldura>
    )
  }

  return (
    <Moldura
      instrucao={permissao ? instrucao : t('Conferindo a permissão da câmera')}
      camera={
        permissao ? (
          <View
            accessible
            accessibilityLabel={t('Visor da câmera. Aponte para o QR de entrada.')}
            style={StyleSheet.absoluteFill}
          >
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={aoLer}
            />
          </View>
        ) : null
      }
    >
      {lista.error && !usarLocal && !(lista.error instanceof SemConexao) ? (
        <Aviso tipo="alerta" titulo={t('A lista de entrada não abriu')}>
          {t('A leitura continua: o servidor confere cada código.')}
        </Aviso>
      ) : null}
      <View pointerEvents="none" style={{ alignItems: 'center' }}>
        <Visor />
      </View>
    </Moldura>
  )
}

/** Fundo escuro, a câmera atrás, a pílula no topo e "Buscar pelo nome" embaixo. */
function Moldura({
  instrucao,
  camera,
  children,
}: {
  instrucao: string
  camera?: ReactNode
  children: ReactNode
}) {
  const { cores } = useTema()
  const { t } = useIdioma()
  const margens = useSafeAreaInsets()
  const rodape = margens.bottom + ESPACO.e24 + ALTURA.controle
  // O toast aparece acima do botão de baixo: a tela diz onde ele termina.
  useEffect(() => registrarRodape(rodape), [rodape])
  return (
    <View style={{ flex: 1, backgroundColor: cores.fundo }}>
      {camera}
      <View
        style={{
          flex: 1,
          paddingTop: margens.top + RITMO.topoDaTela,
          paddingBottom: rodape,
          paddingHorizontal: RITMO.margemDaTela,
          gap: RITMO.entreSecoes,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
          <BotaoIcone
            icone="fechar"
            texto={t('Fechar')}
            rotulo={t('Fechar')}
            circular
            aoPressionar={voltar}
          />
          <Vidro
            style={{
              flexShrink: 1,
              minHeight: ALTURA.pilula,
              justifyContent: 'center',
              paddingHorizontal: ESPACO.e16,
              borderRadius: RAIO.pilula,
            }}
          >
            <TextoAnunciado variante="botao" accessibilityRole="text">
              {instrucao}
            </TextoAnunciado>
          </Vidro>
        </View>
        <View style={{ flex: 1, justifyContent: 'center', gap: RITMO.entreSecoes }}>
          {children}
        </View>
      </View>
      <View
        style={{
          position: 'absolute',
          left: RITMO.margemDaTela,
          right: RITMO.margemDaTela,
          bottom: margens.bottom + ESPACO.e24,
        }}
      >
        <Botao
          titulo={t('Buscar pelo nome')}
          rotuloAcessivel={t('Buscar pelo nome, sem câmera')}
          variante="secundario"
          tamanho="grande"
          larguraTotal
          aoPressionar={() => voltarOu('/agenda')}
        />
      </View>
    </View>
  )
}

/** Visor de 240 com cantos em L de 4 de espessura e 32 de comprimento, raio 22. */
function Visor() {
  const { cores } = useTema()
  const canto = {
    position: 'absolute' as const,
    width: ESPACO.e32,
    height: ESPACO.e32,
    borderColor: cores.primaria,
  }
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ width: LADO_DO_VISOR, height: LADO_DO_VISOR }}
    >
      <View
        style={[
          canto,
          { top: 0, left: 0, borderTopWidth: ESPACO.e4, borderLeftWidth: ESPACO.e4 },
          { borderTopLeftRadius: RAIO.cartao },
        ]}
      />
      <View
        style={[
          canto,
          { top: 0, right: 0, borderTopWidth: ESPACO.e4, borderRightWidth: ESPACO.e4 },
          { borderTopRightRadius: RAIO.cartao },
        ]}
      />
      <View
        style={[
          canto,
          { bottom: 0, left: 0, borderBottomWidth: ESPACO.e4, borderLeftWidth: ESPACO.e4 },
          { borderBottomLeftRadius: RAIO.cartao },
        ]}
      />
      <View
        style={[
          canto,
          { bottom: 0, right: 0, borderBottomWidth: ESPACO.e4, borderRightWidth: ESPACO.e4 },
          { borderBottomRightRadius: RAIO.cartao },
        ]}
      />
    </View>
  )
}
