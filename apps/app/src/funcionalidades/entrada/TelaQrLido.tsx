import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect } from 'react'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import type { PreviaDoQr, ResultadoDoQr } from '@/servicos/contratoDosMinisterios'
import { Aviso } from '@/ui/Aviso'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha } from '@/ui/Falha'
import { useSemConexao } from '@/ui/IndicadorDeConexao'
import { useTravaDeEnvio } from '@/ui/navegacao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { parametro } from '@/utilidades/parametros'

import { esquecerDestino, guardarDestino } from '../autenticacao/destinoDepoisDeEntrar'
import { IdentidadeDaComunidade } from '../comunidade/Identidade'
import { CamposDoConsentimento, useConsentimentoDaEntrada } from './ConsentimentoDaEntrada'
import { tipoDoErroDaPrevia } from './consultas'
import { PedidoEnviado } from './PedidoEnviado'

/** O código do QR da parede: 16 bytes aleatórios em base64url (D123). */
const CODIGO_DO_QR = /^[A-Za-z0-9_-]{22}$/

/**
 * Rota `/entrar/m/<codigo>` (D123): o QR da parede de um ministério. Nunca põe ninguém direto:
 *
 * - sem sessão: mostra a igreja e o ministério, guarda este endereço e leva ao login (entrando ou
 *   criando a conta, o app volta aqui);
 * - quem ainda não é da igreja: o consentimento de sempre e "Pedir para entrar" (o pedido de
 *   entrada já leva o ministério);
 * - quem já é da igreja: "Pedir para entrar no ministério" (a liderança dele responde);
 * - quem já está no ministério, já pediu ou está pausado: só a situação, com uma saída.
 */
export function TelaQrLido() {
  const { t } = useIdioma()
  const { estado } = useSessao()
  const bruto = parametro(useLocalSearchParams<{ codigo?: string | string[] }>().codigo)
  const codigo = bruto && CODIGO_DO_QR.test(bruto) ? bruto : null

  if (!codigo) {
    return (
      <Tela pilha semVoltar titulo={t('QR não reconhecido')}>
        <EstadoVazio
          icone="erro"
          titulo={t('Este QR não é de um ministério')}
          descricao={t('Confira o cartaz com a liderança do ministério.')}
          acao={{ titulo: t('Voltar ao início'), aoPressionar: () => router.replace('/') }}
          telaInteira
        />
      </Tela>
    )
  }
  if (estado === 'carregando') {
    return (
      <Tela rolar={false}>
        <Esqueleto rotulo={t('Abrindo o QR')}>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      </Tela>
    )
  }
  return estado === 'anonimo' ? <SemConta codigo={codigo} /> : <ComConta codigo={codigo} />
}

function usePreviaDoQr(codigo: string, comConta: boolean) {
  return useQuery({
    queryKey: ['previa-do-qr', codigo, comConta],
    queryFn: () =>
      comConta
        ? api.post<PreviaDoQr>('/api/v1/qr/previa', { codigo })
        : api.post<PreviaDoQr>('/api/auth/qr/previa', { codigo }, { autenticado: false }),
    retry: false,
    refetchOnWindowFocus: false,
  })
}

/** A igreja e o ministério do QR, como a pessoa vai ver no cartaz. */
function CartaoDoQr({ previa }: { previa: PreviaDoQr }) {
  const { t } = useIdioma()
  return (
    <Cartao intervalo={ESPACO.e12}>
      <IdentidadeDaComunidade nome={previa.comunidade.nome} cor={previa.comunidade.cor} />
      <Texto variante="tituloCartao">
        {t('Ministério {{nome}}', { nome: previa.ministerio.nome })}
      </Texto>
    </Cartao>
  )
}

/** Falha da prévia: o QR trocado ou desligado tem a mesma resposta de um que nunca existiu. */
function FalhaDaPrevia({ erro, aoTentarDeNovo }: { erro: unknown; aoTentarDeNovo: () => void }) {
  const { t } = useIdioma()
  const tipo = tipoDoErroDaPrevia(erro)
  if (tipo === 'nao_encontrado') {
    return (
      <EstadoVazio
        icone="erro"
        titulo={t('Este QR não vale mais')}
        descricao={t(
          'A liderança pode ter trocado ou desligado o QR. Confira o cartaz com a liderança do ministério.',
        )}
        acao={{ titulo: t('Voltar ao início'), aoPressionar: () => router.replace('/') }}
      />
    )
  }
  return (
    <AvisoDeFalha
      erro={erro}
      titulo={t('Não deu para abrir o QR')}
      mensagem={
        tipo === 'limite'
          ? t('Muitas consultas seguidas. Espere alguns minutos e tente de novo.')
          : t('Confira a internet e tente de novo.')
      }
      aoTentarDeNovo={aoTentarDeNovo}
    />
  )
}

function SemConta({ codigo }: { codigo: string }) {
  const { t } = useIdioma()
  const previa = usePreviaDoQr(codigo, false)
  const recusado = previa.error ? tipoDoErroDaPrevia(previa.error) === 'nao_encontrado' : false

  // O destino guardado é o sistema externo aqui (memória do módulo de navegação).
  useEffect(() => {
    if (recusado) esquecerDestino()
    else guardarDestino(`/entrar/m/${codigo}`)
  }, [recusado, codigo])

  return (
    <Tela pilha semVoltar titulo={t('Pedir para entrar num ministério')}>
      {previa.data ? <CartaoDoQr previa={previa.data} /> : null}
      {previa.isPending ? (
        <Esqueleto rotulo={t('Abrindo o QR')}>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      ) : null}
      {previa.error ? (
        <FalhaDaPrevia erro={previa.error} aoTentarDeNovo={() => void previa.refetch()} />
      ) : null}
      {recusado ? null : (
        <>
          <Texto variante="corpo" cor="textoSuave">
            {t('Entre ou crie a sua conta para pedir. O QR fica guardado até você voltar.')}
          </Texto>
          <Botao
            titulo={t('Entrar ou criar conta')}
            tamanho="grande"
            larguraTotal
            aoPressionar={() => router.push('/entrar')}
          />
        </>
      )}
    </Tela>
  )
}

function ComConta({ codigo }: { codigo: string }) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const previa = usePreviaDoQr(codigo, true)
  const semConexao = useSemConexao()
  const consentimento = useConsentimentoDaEntrada()
  const trava = useTravaDeEnvio()
  const pedir = useMutation({
    mutationFn: (corpo: object) =>
      api.post<ResultadoDoQr>('/api/v1/qr/pedir', { codigo, ...corpo }),
    onSuccess: async (r) => {
      await consultas.invalidateQueries({ queryKey: CHAVES.meusPedidos })
      if (r.comunidade.id && r.ministerio.id) {
        await consultas.invalidateQueries({
          queryKey: CHAVES.ministerio(r.comunidade.id, r.ministerio.id),
        })
      }
    },
    gcTime: 0,
  })

  // Já do outro lado do login: o destino guardado foi usado.
  useEffect(() => esquecerDestino(), [])

  if (pedir.data?.resultado === 'pedido_de_entrada') {
    return <PedidoEnviado comunidade={pedir.data.comunidade.nome} />
  }

  const titulo = t('Pedir para entrar num ministério')
  if (previa.isPending) {
    return (
      <Tela pilha titulo={titulo}>
        <Esqueleto rotulo={t('Abrindo o QR')}>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      </Tela>
    )
  }
  if (!previa.data) {
    return (
      <Tela pilha titulo={titulo}>
        <FalhaDaPrevia erro={previa.error} aoTentarDeNovo={() => void previa.refetch()} />
      </Tela>
    )
  }
  const p = previa.data
  const ministerio = p.ministerio.nome
  const relacao =
    pedir.data?.resultado === 'pedido_ao_ministerio'
      ? 'pediu'
      : pedir.data?.resultado === 'ja_participa'
        ? 'participa'
        : p.relacao
  const fora = relacao === 'fora'
  const podePedir = fora || relacao === 'membro'

  function enviar() {
    if (fora && (consentimento.motivo || consentimento.menor)) return
    if (!trava.pegar()) return
    pedir.mutate(fora ? consentimento.corpo() : {}, {
      onError: fora ? consentimento.aoFalhar : undefined,
      onSettled: () => trava.soltar(),
    })
  }

  const voltar = (
    <Botao
      titulo={t('Voltar para o início')}
      variante="secundario"
      larguraTotal
      aoPressionar={() => router.replace('/')}
    />
  )

  return (
    <Tela
      pilha
      titulo={titulo}
      {...(podePedir
        ? {
            barraDeAcao: (
              <BarraDeAcao>
                <Botao
                  titulo={fora ? t('Pedir para entrar') : t('Pedir para entrar no ministério')}
                  tamanho="grande"
                  rotuloAcessivel={t('Pedir para entrar no ministério {{nome}}', {
                    nome: ministerio,
                  })}
                  carregando={pedir.isPending}
                  desabilitado={
                    semConexao || (fora && (consentimento.motivo !== null || consentimento.menor))
                  }
                  {...(semConexao
                    ? { motivo: t('Precisa de internet para pedir.') }
                    : fora && consentimento.motivo
                      ? { motivo: consentimento.motivo }
                      : {})}
                  aoPressionar={enviar}
                />
              </BarraDeAcao>
            ),
          }
        : {})}
    >
      <CartaoDoQr previa={p} />

      {pedir.error && !consentimento.erroVirouCampo(pedir.error) ? (
        <AvisoDeFalha erro={pedir.error} titulo={t('O pedido não foi enviado')} />
      ) : null}

      {relacao === 'participa' ? (
        <View style={{ gap: ESPACO.e12 }}>
          <Aviso tipo="sucesso" titulo={t('Você já está neste ministério')}>
            {t('Você já faz parte do ministério {{nome}}. Não precisa pedir.', {
              nome: ministerio,
            })}
          </Aviso>
          {voltar}
        </View>
      ) : relacao === 'pediu' ? (
        <View style={{ gap: ESPACO.e12 }}>
          <Aviso tipo="sucesso" titulo={t('Pedido enviado')}>
            {t(
              'A liderança do ministério {{nome}} recebeu o seu pedido. Quando aceitar, o sino do app avisa.',
              { nome: ministerio },
            )}
          </Aviso>
          {voltar}
        </View>
      ) : relacao === 'pedido_de_entrada' ? (
        <View style={{ gap: ESPACO.e12 }}>
          <Aviso tipo="info" titulo={t('Você já pediu para entrar nesta igreja')}>
            {t('A liderança ainda vai responder. Você vê a situação em "Meus pedidos", no Início.')}
          </Aviso>
          {voltar}
        </View>
      ) : relacao === 'desativado' ? (
        <View style={{ gap: ESPACO.e12 }}>
          <Aviso tipo="info" titulo={t('Sua participação está pausada')}>
            {t('A liderança desta igreja pausou a sua participação. Fale com ela para voltar.')}
          </Aviso>
          {voltar}
        </View>
      ) : fora ? (
        <>
          <Texto variante="corpo">
            {t(
              'Você ainda não está nesta igreja. O pedido vai para a liderança, e quem aceitar já coloca você no ministério {{nome}}.',
              { nome: ministerio },
            )}
          </Texto>
          <CamposDoConsentimento consentimento={consentimento} comunidade={p.comunidade.nome} />
        </>
      ) : (
        <Texto variante="corpo">
          {t(
            'A liderança do ministério {{nome}} recebe o seu pedido e responde. Quando aceitar, o sino do app avisa.',
            { nome: ministerio },
          )}
        </Texto>
      )}
    </Tela>
  )
}
