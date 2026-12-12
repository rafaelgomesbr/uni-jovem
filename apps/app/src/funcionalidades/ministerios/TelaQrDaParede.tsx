import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { useLocalSearchParams } from 'expo-router'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import type { QrDaParede } from '@/servicos/contratoDosMinisterios'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { CodigoQR } from '@/ui/CodigoQR'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { abrirLink, compartilharTexto } from '@/utilidades/compartilhar'
import { confirmar } from '@/utilidades/confirmar'
import { parametro } from '@/utilidades/parametros'

import { useSoParaConsulta } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { chamadasDosMinisterios, useMinisterio, useQrDaParede } from './consultas'
import { quemConvidaNoMinisterio } from './convites'

/**
 * Rota `/ministerios/[ministerioId]/qr-da-parede` (D123): o QR para imprimir e colar na parede.
 * Quem lê pede para entrar no ministério (nunca entra direto) e a liderança responde na tela do
 * ministério. Um QR por ministério: imprimir de novo dá o mesmo cartaz; "Trocar o QR" faz o
 * cartaz antigo parar de valer.
 */
export function TelaQrDaParede() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const ministerioId = parametro(useLocalSearchParams<{ ministerioId: string }>().ministerioId)
  if (!comunidadeAtiva || !ministerioId) {
    return (
      <Tela pilha titulo={t('QR para colar na parede')}>
        <SemComunidade oQue={t('o QR do ministério')} />
      </Tela>
    )
  }
  return <Carregar comunidadeId={comunidadeAtiva.id} ministerioId={ministerioId} />
}

function Carregar({ comunidadeId, ministerioId }: { comunidadeId: string; ministerioId: string }) {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const soConsulta = useSoParaConsulta()
  const detalhe = useMinisterio(comunidadeId, ministerioId)
  const pode =
    detalhe.data !== undefined &&
    quemConvidaNoMinisterio({ papel: comunidadeAtiva?.papel, ministerio: detalhe.data, soConsulta })
      .pode
  const qr = useQrDaParede(comunidadeId, pode ? ministerioId : null)
  const titulo = t('QR para colar na parede')

  if (detalhe.isPending || (pode && qr.isPending)) {
    return (
      <Tela pilha titulo={titulo}>
        <Esqueleto rotulo={t('Carregando o QR')}>
          <LinhaDeEsqueleto altura={88} />
        </Esqueleto>
      </Tela>
    )
  }
  if (!detalhe.data || (pode && !qr.data)) {
    const erro = detalhe.error ?? qr.error
    return (
      <Tela pilha titulo={titulo}>
        <AvisoDeFalha
          erro={erro}
          titulo={t('Não deu para abrir o QR.')}
          mensagem={t('Confira a internet e tente de novo.')}
          aoTentarDeNovo={() => void (detalhe.data ? qr.refetch() : detalhe.refetch())}
        />
      </Tela>
    )
  }
  const m = detalhe.data
  if (!pode) {
    return (
      <Tela pilha titulo={titulo}>
        <EstadoVazio
          icone="seguranca"
          titulo={
            m.arquivado
              ? t('Este ministério está arquivado')
              : t('O QR do ministério é da liderança')
          }
          descricao={
            m.arquivado
              ? t('Ministério arquivado não recebe pessoas novas. Reative o ministério antes.')
              : t('Quem lidera o ministério ou organiza a igreja cria o QR. Fale com um deles.')
          }
        />
      </Tela>
    )
  }
  return (
    <Conteudo
      comunidadeId={comunidadeId}
      ministerio={{ id: m.id, nome: m.nome }}
      qr={qr.data?.qr ?? null}
    />
  )
}

function Conteudo({
  comunidadeId,
  ministerio,
  qr,
}: {
  comunidadeId: string
  ministerio: { id: string; nome: string }
  qr: QrDaParede | null
}) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const chave = [...CHAVES.ministerio(comunidadeId, ministerio.id), 'qr-da-parede']
  const gerar = useMutation({
    mutationFn: () => chamadasDosMinisterios.gerarQr(comunidadeId, ministerio.id),
    onSuccess: async (novo) => {
      consultas.setQueryData(chave, { qr: novo })
      mostrarToast({ texto: qr ? t('QR trocado. Imprima o cartaz novo.') : t('QR pronto.') })
    },
  })
  const desligar = useMutation({
    mutationFn: () => chamadasDosMinisterios.desligarQr(comunidadeId, ministerio.id),
    onSuccess: async () => {
      consultas.setQueryData(chave, { qr: null })
      mostrarToast({ texto: t('QR desligado. O cartaz não funciona mais.') })
    },
  })

  async function trocar() {
    const ok = await confirmar({
      titulo: t('Trocar o QR?'),
      mensagem: t(
        'O cartaz que já está na parede para de funcionar. Depois, imprima o cartaz novo e troque na parede.',
      ),
      confirmar: t('Trocar o QR'),
      destrutivo: true,
    })
    if (ok) gerar.mutate()
  }

  async function pedirParaDesligar() {
    const ok = await confirmar({
      titulo: t('Desligar o QR?'),
      mensagem: t(
        'Quem ler o cartaz não consegue mais pedir para entrar. Os pedidos que já chegaram continuam na tela do ministério.',
      ),
      confirmar: t('Desligar o QR'),
      destrutivo: true,
    })
    if (ok) desligar.mutate()
  }

  async function compartilhar(link: string) {
    const r = await compartilharTexto(
      t('Para pedir para entrar no ministério {{nome}}, abra: {{link}}', {
        nome: ministerio.nome,
        link,
      }),
    )
    if (r === 'copiado') mostrarToast({ texto: t('O link foi copiado.'), tipo: 'info' })
    else if (r === 'falhou') {
      mostrarToast({ texto: t('Não deu para compartilhar. Tente de novo.'), tipo: 'erro' })
    }
  }

  const falha = gerar.error ?? desligar.error

  if (!qr) {
    return (
      <Tela pilha titulo={t('QR para colar na parede')}>
        {falha ? <AvisoDeFalha erro={falha} titulo={t('Não deu para criar o QR')} /> : null}
        <EstadoVazio
          icone="qr"
          titulo={t('Um QR para a parede do ministério {{nome}}', { nome: ministerio.nome })}
          descricao={t(
            'Imprima e cole na parede. Quem ler com a câmera do celular pede para entrar no ministério. Ninguém entra sem a liderança aceitar.',
          )}
        />
        <Botao
          titulo={t('Criar o QR')}
          icone="qr"
          tamanho="grande"
          larguraTotal
          carregando={gerar.isPending}
          aoPressionar={() => gerar.mutate()}
        />
      </Tela>
    )
  }

  return (
    <Tela pilha titulo={t('QR para colar na parede')}>
      {falha ? <AvisoDeFalha erro={falha} titulo={t('Não deu para mudar o QR')} /> : null}
      <Cartao intervalo={ESPACO.e12}>
        <Texto variante="tituloCartao" centralizado>
          {t('Ministério {{nome}}', { nome: ministerio.nome })}
        </Texto>
        <CodigoQR
          valor={qr.link}
          tamanho={240}
          rotulo={t('QR para pedir para entrar no ministério {{nome}}', { nome: ministerio.nome })}
        />
        <Texto variante="corpo" centralizado>
          {t(
            'Quem ler com a câmera do celular pede para entrar. Você aceita ou recusa na tela do ministério.',
          )}
        </Texto>
      </Cartao>
      <View style={{ gap: ESPACO.e12 }}>
        <Botao
          titulo={t('Abrir o cartaz para imprimir')}
          icone="documento"
          larguraTotal
          dica={t('Abre uma página com o QR grande, do tamanho de uma folha.')}
          aoPressionar={() => void abrirLink(qr.cartaz)}
        />
        <Botao
          titulo={t('Mandar o link')}
          icone="compartilhar"
          variante="secundario"
          larguraTotal
          dica={t('Para quem vai imprimir, ou para quem não está perto da parede.')}
          aoPressionar={() => void compartilhar(qr.link)}
        />
        <Botao
          titulo={t('Trocar o QR')}
          icone="trocar"
          variante="secundario"
          larguraTotal
          carregando={gerar.isPending}
          dica={t('O cartaz antigo para de funcionar. Pergunta antes.')}
          aoPressionar={() => void trocar()}
        />
        <Botao
          titulo={t('Desligar o QR')}
          icone="fechar"
          variante="destrutivo"
          larguraTotal
          carregando={desligar.isPending}
          dica={t('Pergunta antes.')}
          aoPressionar={() => void pedirParaDesligar()}
        />
      </View>
    </Tela>
  )
}
