import { ESPACO, RAIO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { CodigoQR } from '@/ui/CodigoQR'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { ErroDaTela } from '@/ui/Falha'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { formatarCodigoDaComunidade } from '../../entrada/consultas'
import { SemComunidade } from '../../navegacao/SemComunidade'
import { useCodigoDaComunidade, useDetalheDaComunidade } from '../consultas'
import { usePode } from '../permissoes'
import { htmlDoCartaz } from './cartaz'
import { imprimirCartaz } from './imprimirCartaz'

/** A tinta da folha: papel branco e letra preta nos dois temas, como sai da impressora. */
const PAPEL = { fundo: '#FFFFFF', texto: '#111111', suave: '#444444' } as const

/**
 * Rota `/folha-da-parede` (D136): a folha para imprimir e colar no salão, com o nome da
 * comunidade, o QR e o código. Quem aponta a câmera pede para entrar (ou entra, no modo direto).
 * A folha é montada aqui, com o que quem administra já vê: a página pública do código continua
 * sem dizer o nome da comunidade a quem só tem o código.
 */
export function TelaFolhaDaParede() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const pode = usePode()
  const admin = pode('comunidade', 'ver_codigo')
  const codigo = useCodigoDaComunidade(comunidadeAtiva?.id ?? null, admin)
  const detalhe = useDetalheDaComunidade(comunidadeAtiva?.id ?? null)
  const titulo = t('Folha para a parede')

  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={titulo}>
        <SemComunidade oQue={t('o código')} />
      </Tela>
    )
  }
  if (!admin) {
    return (
      <Tela pilha titulo={titulo}>
        <EstadoVazio
          icone="seguranca"
          titulo={t('Só a administração vê o código')}
          descricao={t('Peça o código ou um convite a uma pessoa administradora.')}
        />
      </Tela>
    )
  }
  if (codigo.isPending) {
    return (
      <Tela pilha titulo={titulo}>
        <Esqueleto rotulo={t('Carregando o código')}>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      </Tela>
    )
  }
  if (codigo.error) {
    return (
      <Tela pilha titulo={titulo}>
        <ErroDaTela
          erro={codigo.error}
          titulo={t('O código não abriu')}
          aoTentarDeNovo={() => void codigo.refetch()}
        />
      </Tela>
    )
  }
  const modo = codigo.data.modoEntrada ?? detalhe.data?.modoEntrada
  if (modo === 'convite') {
    return (
      <Tela pilha titulo={titulo}>
        <EstadoVazio
          icone="qr"
          titulo={t('Hoje a entrada é só por convite')}
          descricao={t(
            'Com o modo "Só por convite", o código não funciona. Escolha um modo com código para ele valer.',
          )}
          acao={{
            titulo: t('Mudar nos ajustes'),
            aoPressionar: () => router.push('/ajustes-da-comunidade'),
          }}
        />
      </Tela>
    )
  }
  const direto = modo === 'codigo_direto'
  const legivel = formatarCodigoDaComunidade(codigo.data.codigo)
  const convite = direto
    ? t('Aponte a câmera do celular para entrar na comunidade')
    : t('Aponte a câmera do celular para pedir para entrar')
  const comCodigo = t('ou use o código {{codigo}}', { codigo: legivel })
  const rodape = t('No app {{app}}', { app: NOME_DO_APP })
  const rotuloDoQr = t('QR para entrar na comunidade')

  async function imprimir() {
    const r = await imprimirCartaz(
      htmlDoCartaz({
        titulo,
        nome: comunidadeAtiva!.nome,
        convite,
        qr: codigo.data!.link,
        rotuloDoQr,
        codigo: comCodigo,
        rodape,
      }),
      titulo,
    )
    if (r === 'falhou') {
      mostrarToast({ texto: t('Não deu para abrir a impressão agora.'), tipo: 'erro' })
    }
  }

  return (
    <Tela
      pilha
      titulo={titulo}
      descricao={
        direto
          ? t('Quem apontar a câmera entra na comunidade.')
          : t('Quem apontar a câmera pede para entrar.')
      }
      barraDeAcao={
        <BarraDeAcao>
          <Botao
            titulo={t('Imprimir ou guardar')}
            tamanho="grande"
            dica={t('Abre a impressão do aparelho. Dali também dá para guardar como arquivo.')}
            aoPressionar={() => void imprimir()}
          />
        </BarraDeAcao>
      }
    >
      <View
        style={{
          backgroundColor: PAPEL.fundo,
          borderRadius: RAIO.cartao,
          paddingVertical: ESPACO.e24,
          paddingHorizontal: ESPACO.e20,
          alignItems: 'center',
          gap: ESPACO.e12,
        }}
      >
        <Texto
          variante="tituloCartao"
          accessibilityRole="header"
          centralizado
          style={{ color: PAPEL.texto }}
        >
          {comunidadeAtiva.nome}
        </Texto>
        <Texto variante="corpo" centralizado style={{ color: PAPEL.texto }}>
          {convite}
        </Texto>
        <CodigoQR valor={codigo.data.link} rotulo={rotuloDoQr} tamanho={176} />
        <Texto
          variante="corpo"
          centralizado
          style={{ color: PAPEL.texto }}
          accessibilityLabel={t('ou use o código {{codigo}}', {
            codigo: codigo.data.codigo.split('').join(' '),
          })}
        >
          {comCodigo}
        </Texto>
        <Texto variante="meta" centralizado style={{ color: PAPEL.suave }}>
          {rodape}
        </Texto>
      </View>
    </Tela>
  )
}
