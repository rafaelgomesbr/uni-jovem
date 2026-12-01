import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { View } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { useSessao } from '@/estado/sessao'
import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { CodigoDaComunidade, ComunidadeDoVinculo } from '@/servicos/contrato'
import { Aviso } from '@/ui/Aviso'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { CodigoQR } from '@/ui/CodigoQR'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { voltarOu } from '@/ui/navegacao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import {
  abrirLink,
  compartilharTexto,
  copiarTexto,
  linkDoWhatsApp,
} from '@/utilidades/compartilhar'
import { confirmar } from '@/utilidades/confirmar'
import { parametro } from '@/utilidades/parametros'

import { SemComunidade } from '../navegacao/SemComunidade'
import { formatarCodigoDaComunidade } from '../entrada/consultas'
import { AvisoDeComunidadeNova } from './ComunidadeNova'
import { useCodigoDaComunidade, useDetalheDaComunidade, useTrocarCodigo } from './consultas'
import { usePode } from './permissoes'

/** TC-20.v1 (docs/privacidade/textos-de-consentimento.md), conforme o modo de entrada. */
export function avisoDoCodigo(modo: string | undefined, t: Traduzir = traduzirAgora): string {
  return modo === 'codigo_direto'
    ? t(
        'Quem tiver este código pode entrar na comunidade como membro, conforme a forma de entrada escolhida em Configurações. Mostre só a quem você quer na comunidade. Se o código se espalhar, toque em "Trocar código": o antigo deixa de valer na hora.',
      )
    : t(
        'Quem tiver este código pode pedir para entrar, conforme a forma de entrada escolhida em Configurações. Mostre só a quem você quer na comunidade. Se o código se espalhar, toque em "Trocar código": o antigo deixa de valer na hora.',
      )
}

/**
 * Texto do compartilhamento (WhatsApp e outros apps), em português corrido:
 * a comunidade, o código legível e o link por último, sem ponto depois dele
 * (o ponto entraria no link e o quebraria).
 */
export function mensagemDoConvite(
  nomeDaComunidade: string,
  codigo: string,
  link: string,
  t: Traduzir = traduzirAgora,
): string {
  return t('Entre na comunidade {{nome}} no {{app}}. Código: {{codigo}}. Link: {{link}}', {
    nome: nomeDaComunidade,
    app: NOME_DO_APP,
    codigo: formatarCodigoDaComunidade(codigo),
    link,
  })
}

/**
 * Rota `/codigo-da-comunidade` (admin). Com `?novo=1`, é o "Convide sua
 * equipe" que aparece logo depois de criar a comunidade.
 */
export function TelaCodigoDaComunidade() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const pode = usePode()
  const parametros = useLocalSearchParams<{ novo?: string; logo?: string }>()
  const novo = parametro(parametros.novo) === '1'
  const logoFalhou = parametro(parametros.logo) === 'falhou'
  const admin = pode('comunidade', 'ver_codigo')
  const codigo = useCodigoDaComunidade(comunidadeAtiva?.id ?? null, admin)
  const titulo = novo ? t('Convide sua equipe') : t('Código da comunidade')

  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={titulo}>
        <SemComunidade oQue={t('o código')} />
      </Tela>
    )
  }
  if (!admin) {
    return (
      <Tela pilha titulo={titulo} descricao={comunidadeAtiva.nome}>
        <EstadoVazio
          icone="seguranca"
          titulo={t('Só a administração vê o código')}
          descricao={t('Peça o código ou um convite a uma pessoa administradora.')}
          acao={{
            titulo: t('Voltar para a Comunidade'),
            aoPressionar: () => voltarOu('/comunidade'),
          }}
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
  return (
    <Codigo
      comunidade={comunidadeAtiva}
      atual={codigo.data}
      novo={novo}
      logoFalhou={logoFalhou}
      titulo={titulo}
    />
  )
}

/**
 * O código grande (8 caracteres em dois blocos), o QR com o link, "Compartilhar
 * no WhatsApp", copiar e os outros apps, como funciona o modo de entrada de
 * hoje e "Trocar código" com confirmação (o antigo deixa de valer na hora).
 */
function Codigo({
  comunidade,
  atual,
  novo,
  logoFalhou,
  titulo,
}: {
  comunidade: ComunidadeDoVinculo
  atual: CodigoDaComunidade
  novo: boolean
  logoFalhou: boolean
  titulo: string
}) {
  const { t } = useIdioma()
  const detalhe = useDetalheDaComunidade(comunidade.id)
  const trocar = useTrocarCodigo(comunidade.id)
  const legivel = formatarCodigoDaComunidade(atual.codigo)
  const modo = atual.modoEntrada ?? detalhe.data?.modoEntrada
  const mensagem = mensagemDoConvite(comunidade.nome, atual.codigo, atual.link, t)

  async function noWhatsApp() {
    const ok = await abrirLink(linkDoWhatsApp(mensagem))
    if (!ok) {
      const copiou = await copiarTexto(mensagem)
      mostrarToast(
        copiou
          ? { texto: t('O WhatsApp não abriu aqui; a mensagem foi copiada. Cole no WhatsApp.') }
          : { texto: t('Não deu para abrir o WhatsApp agora.'), tipo: 'erro' },
      )
    }
  }

  async function copiar() {
    const ok = await copiarTexto(atual.codigo)
    mostrarToast(
      ok ? { texto: t('Código copiado.') } : { texto: t('Não foi possível copiar.'), tipo: 'erro' },
    )
  }

  async function outrosApps() {
    const r = await compartilharTexto(mensagem)
    if (r === 'copiado') mostrarToast({ texto: t('A mensagem foi copiada. Cole onde quiser.') })
    if (r === 'falhou')
      mostrarToast({ texto: t('Não foi possível compartilhar agora.'), tipo: 'erro' })
  }

  async function pedirTroca() {
    // TC-20.v1, ao trocar.
    const ok = await confirmar({
      titulo: t('Trocar o código?'),
      mensagem: t(
        'Quem tem o código antigo não vai mais conseguir usá-lo. Quem já entrou continua na comunidade.',
      ),
      confirmar: t('Trocar'),
      destrutivo: true,
    })
    if (ok)
      trocar.mutate(undefined, { onSuccess: () => mostrarToast({ texto: t('Código trocado.') }) })
  }

  return (
    <Tela
      pilha
      titulo={titulo}
      descricao={
        novo
          ? t('{{nome}} está pronta. Mande o código para quem vai servir com você.', {
              nome: comunidade.nome,
            })
          : comunidade.nome
      }
    >
      {logoFalhou ? (
        <Aviso tipo="alerta" titulo={t('O logotipo não foi enviado')}>
          {t('A comunidade foi criada. Envie o logotipo de novo em Configurações da comunidade.')}
        </Aviso>
      ) : null}
      <Cartao
        sobrancelha={t('Código da comunidade')}
        acoes={
          <View style={{ gap: ESPACO.e12 }}>
            <Botao
              titulo={t('Compartilhar no WhatsApp')}
              larguraTotal
              aoPressionar={() => void noWhatsApp()}
            />
            <ParDeBotoes>
              <Botao
                titulo={t('Copiar código')}
                variante="secundario"
                aoPressionar={() => void copiar()}
              />
              <Botao
                titulo={t('Outros apps')}
                variante="secundario"
                dica={t('Abre o compartilhamento do aparelho.')}
                aoPressionar={() => void outrosApps()}
              />
            </ParDeBotoes>
          </View>
        }
      >
        <View style={{ alignItems: 'center', gap: ESPACO.e12 }}>
          <Texto
            variante="numero"
            centralizado
            selectable
            accessibilityLabel={t('Código: {{codigo}}', {
              codigo: atual.codigo.split('').join(' '),
            })}
            style={{ letterSpacing: ESPACO.e4 }}
          >
            {legivel}
          </Texto>
          <CodigoQR valor={atual.link} rotulo={t('QR para entrar na comunidade')} />
          <Texto variante="meta" cor="textoSuave" centralizado>
            {t(
              'Quem estiver ao seu lado aponta a câmera para o QR. Quem estiver longe usa o código ou o link.',
            )}
          </Texto>
        </View>
      </Cartao>

      <Texto variante="corpo">{avisoDoCodigo(modo, t)}</Texto>

      {trocar.error ? (
        <AvisoDeFalha erro={trocar.error} titulo={t('O código não foi trocado')} />
      ) : null}

      {modo === 'convite' ? (
        <Aviso
          tipo="alerta"
          titulo={t('Hoje a entrada é só por convite')}
          acao={{
            titulo: t('Mudar em Configurações'),
            aoPressionar: () => router.push('/configurar-comunidade'),
          }}
        >
          {t(
            'Com o modo "Só por convite", o código não funciona. Escolha um modo com código para ele valer.',
          )}
        </Aviso>
      ) : null}

      <AvisoDeComunidadeNova detalhe={detalhe.data} />

      <CartaoDeVidro lista>
        <Lista>
          <LinhaDeLista
            icone="link"
            titulo={t('Convite com função')}
            descricao={t('Para chamar alguém já como organizador ou administrador')}
            aoPressionar={() => router.push('/convidar')}
          />
          <LinhaDeLista
            icone="ajustes"
            titulo={t('Configurações da comunidade')}
            descricao={t('Modo de entrada, busca, nome, cor e logotipo')}
            aoPressionar={() => router.push('/configurar-comunidade')}
          />
        </Lista>
      </CartaoDeVidro>

      <View style={{ alignItems: 'flex-start', gap: ESPACO.e4 }}>
        <Botao
          titulo={t('Trocar código')}
          icone="repetir"
          variante="destrutivo"
          carregando={trocar.isPending}
          aoPressionar={() => void pedirTroca()}
        />
        <Texto variante="meta" cor="textoSuave">
          {t('O antigo deixa de valer na hora.')}
        </Texto>
      </View>

      {novo ? (
        <Botao
          titulo={t('Ir para o início')}
          variante="secundario"
          tamanho="grande"
          larguraTotal
          aoPressionar={() => router.replace('/')}
        />
      ) : null}
    </Tela>
  )
}
