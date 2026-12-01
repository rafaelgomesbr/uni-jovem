import { useQuery } from '@tanstack/react-query'
import { NOME_DO_PAPEL, type Papel } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { Platform, View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import {
  ENTENDE_MINISTERIO,
  type ConvocacaoDoConvite,
  type MinisterioDoConvite,
  type PreviaDoConvite,
  type SituacaoDaPrevia,
} from '@/servicos/contratoDosConvites'
import { ehErroDaApi } from '@/servicos/erros'
import { AvisoDeFalha } from '@/ui/Falha'
import { useTokenDoFragmento } from '@/utilidades/fragmento'
import { Avatar } from '@/ui/Avatar'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import { AceitarComConta, JaParticipa } from './AceitarComConta'
import { CadastroPorConvite } from './CadastroPorConvite'
import { descartarConviteEmEspera, lerConviteEmEspera } from './conviteEmEspera'
import { comoNaFuncao, diaDaConvocacao, fraseDaConvocacao, horaDaConvocacao } from './convocacao'
import {
  ATUALIZE_O_APP,
  NaoPossoIr,
  PedidoDoMinisterio,
  PrecisaAtualizar,
} from './ResultadoDoMinisterio'

const SITUACAO: Readonly<Record<Exclude<SituacaoDaPrevia, 'valido'>, [string, string]>> = {
  expirado: [
    paraTraduzir('Este convite venceu'),
    paraTraduzir('Peça um convite novo a quem administra a comunidade.'),
  ],
  revogado: [
    paraTraduzir('Este convite foi cancelado'),
    paraTraduzir('Peça um convite novo a quem administra a comunidade.'),
  ],
  usado: [
    paraTraduzir('Este convite já foi usado'),
    paraTraduzir('Cada convite vale para uma pessoa. Peça um convite novo.'),
  ],
  // "Indisponível" junta motivos que a API não detalha (igreja pausada, ministério arquivado, quem
  // criou perdeu a liderança): a frase vale para todos e diz o único passo que resolve.
  indisponivel: [
    paraTraduzir('Este convite não vale mais'),
    paraTraduzir('Peça um novo a quem mandou o link.'),
  ],
  inexistente: [
    paraTraduzir('Convite não encontrado'),
    paraTraduzir('Confira se o link chegou inteiro. Se continuar, peça um convite novo.'),
  ],
}

/** O token como a API gera (base64url), com a mesma folga de `lerTokenDoConvite`. */
const FORMATO_DO_TOKEN = /^[A-Za-z0-9_-]{20,200}$/

/**
 * O token que chegou na CONSULTA (`unijovem://convite?t=...`): é assim que o "Já tenho o app:
 * abrir" da página do convite chega no Android, por `intent://` com o pacote do app (só ele
 * recebe; o fragmento ali é da sintaxe do intent). Só fora da web: no navegador, a consulta vai ao
 * servidor e ao log, e o token só vale no fragmento.
 */
export function tokenDaConsulta(valor: string | string[] | undefined, plataforma: string) {
  if (plataforma === 'web' || typeof valor !== 'string') return null
  const limpo = valor.trim()
  return FORMATO_DO_TOKEN.test(limpo) ? limpo : null
}

/** No convite de ministério, quem manda um novo é quem convidou (pode ser o líder, não o admin). */
const SITUACAO_DO_MINISTERIO: Partial<Record<Exclude<SituacaoDaPrevia, 'valido'>, string>> = {
  expirado: paraTraduzir('Peça um convite novo a quem mandou o link.'),
  revogado: paraTraduzir('Quem convidou cancelou este link. Peça um convite novo a essa pessoa.'),
  usado: paraTraduzir(
    'O link já recebeu todas as pessoas que podia. Peça um convite novo a quem mandou.',
  ),
}

/** Título e descrição do convite que não serve, em linguagem humana. */
export function textosDaSituacao(
  situacao: Exclude<SituacaoDaPrevia, 'valido'>,
  deMinisterio: boolean,
  t: Traduzir = traduzirAgora,
): [string, string] {
  const [titulo, descricao] = SITUACAO[situacao]
  return [t(titulo), t((deMinisterio ? SITUACAO_DO_MINISTERIO[situacao] : undefined) ?? descricao)]
}

/** A frase do ministério na prévia, e a da liderança quando o convite é de líder. */
export function frasesDoMinisterioNoConvite(
  ministerio: MinisterioDoConvite,
  igreja: string,
  t: Traduzir = traduzirAgora,
) {
  return {
    convite: t('Convite para o ministério {{ministerio}} da {{igreja}}', {
      ministerio: ministerio.nome,
      igreja,
    }),
    lider:
      ministerio.funcao === 'lider'
        ? t('Você vai ser líder do ministério {{ministerio}}.', { ministerio: ministerio.nome })
        : null,
  }
}

/**
 * ADR 0012: o convite de convocação em destaque. O encontro no título, o dia, a hora e a função
 * logo abaixo (no relógio do encontro), e a igreja com a cor dela. A função aparece uma vez só,
 * na frase ("para conduzir", "como Violão"): o chip repetia a mesma coisa com outras palavras
 * (revisão de 01/12/2026). O leitor de tela ouve a frase inteira: "Você foi convocado para Sábado Jovem, sábado, 5/12, às 19h, como Violão, na Igreja
 * Central."
 */
export function CartaoDaConvocacao({
  comunidade,
  convocacao,
  compacto = false,
}: {
  comunidade: { nome: string; cor: string }
  convocacao: ConvocacaoDoConvite
  compacto?: boolean
}) {
  const { t, idioma } = useIdioma()
  const rotulo = t('{{frase}}, na {{nome}}.', {
    frase: fraseDaConvocacao(convocacao, t, idioma),
    nome: comunidade.nome,
  })
  const quando = t('{{dia}}, às {{hora}}, {{como}}', {
    dia: diaDaConvocacao(convocacao.inicio, convocacao.fuso, idioma),
    hora: horaDaConvocacao(convocacao.inicio, convocacao.fuso, idioma),
    como: comoNaFuncao(convocacao.funcao, t),
  })
  const corpo = (
    <>
      <Texto variante="corpo" peso="medio">
        {quando}
      </Texto>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
        <Avatar nome={comunidade.nome} cor={comunidade.cor} lado={44} decorativo />
        <Texto variante="corpo" style={{ flex: 1 }}>
          {comunidade.nome}
        </Texto>
      </View>
    </>
  )
  if (compacto) {
    return (
      <Cartao>
        <View accessible accessibilityLabel={rotulo} style={{ gap: ESPACO.e8 }}>
          <Texto variante="legenda" cor="textoSuave">
            {t('Você foi convocado para')}
          </Texto>
          <Texto variante="tituloItem">{convocacao.titulo}</Texto>
          {corpo}
        </View>
      </Cartao>
    )
  }
  return (
    <Cartao
      variante="momento"
      pose="nascendo"
      etiqueta={t('Você foi convocado para')}
      titulo={convocacao.titulo}
      rotuloAcessivel={rotulo}
    >
      {/* O título já foi lido no cabeçalho do cartão: aqui, o resto da frase de uma vez. */}
      <View
        accessible
        accessibilityLabel={t('{{quando}}, na {{nome}}.', { quando, nome: comunidade.nome })}
        style={{ gap: ESPACO.e12 }}
      >
        {corpo}
      </View>
    </Cartao>
  )
}

/**
 * ADR 0012, sem sessão: a pessoa decide primeiro (uma pergunta por tela). "Aceitar" segue para
 * criar a conta (ou entrar) e responder; "Não posso ir" não cria nada.
 */
function DecisaoDaConvocacao({
  cartao,
  aoAceitar,
  aoNaoPoder,
}: {
  cartao: ReactNode
  aoAceitar: () => void
  aoNaoPoder: () => void
}) {
  const { t } = useIdioma()
  return (
    <Tela
      pilha
      semVoltar
      aurora={1}
      titulo={t('Você foi convocado')}
      descricao={t(
        'Toque em Aceitar para confirmar que vai. Se ainda não tiver conta, você cria uma agora.',
      )}
      barraDeAcao={
        <BarraDeAcao>
          <Botao
            titulo={t('Não posso ir')}
            variante="secundario"
            tamanho="grande"
            aoPressionar={aoNaoPoder}
          />
          <Botao titulo={t('Aceitar')} tamanho="grande" aoPressionar={aoAceitar} />
        </BarraDeAcao>
      }
    >
      {cartao}
    </Tela>
  )
}

interface PropsDoCartaoDoConvite {
  comunidade: { nome: string; cor: string }
  papel: Papel
  emailDestinoMascarado?: string | null
  /** Convite de ministério: o ministério e a função (líder ou membro). */
  ministerio?: MinisterioDoConvite | null
  /**
   * Versão baixa, de tinta, para a entrada por convite sem conta: nela o cartão do momento
   * (cerca de 230 pt) empurraria os botões para fora do iPhone SE. O texto é o mesmo.
   */
  compacto?: boolean
}

/**
 * O convite em destaque (3.1.2, direção A): o cartão do momento com o sol nascendo, "Você foi
 * convidado para" na etiqueta, o nome da comunidade no título, o avatar com a cor dela e o chip
 * do papel; e, se houver, o e-mail a que o convite se destina.
 */
export function CartaoDoConvite({
  comunidade,
  papel,
  emailDestinoMascarado,
  ministerio = null,
  compacto = false,
}: PropsDoCartaoDoConvite) {
  const { t } = useIdioma()
  const doMinisterio = ministerio
    ? frasesDoMinisterioNoConvite(ministerio, comunidade.nome, t)
    : null
  const nomeDoPapel = ministerio
    ? ministerio.funcao === 'lider'
      ? t('Líder do ministério')
      : t('Membro do ministério')
    : t(NOME_DO_PAPEL[papel])
  const rotulo = doMinisterio
    ? t('Você foi convidado. {{convite}}.', { convite: doMinisterio.convite }) +
      (doMinisterio.lider ? ` ${doMinisterio.lider}` : '')
    : t('Você foi convidado para {{nome}}, como {{papel}}.', {
        nome: comunidade.nome,
        papel: nomeDoPapel,
      }) +
      (emailDestinoMascarado
        ? ` ${t('Convite para {{email}}.', { email: emailDestinoMascarado })}`
        : '')
  const linhasDoMinisterio = doMinisterio ? (
    <>
      <Texto variante="corpo" peso="medio">
        {doMinisterio.convite}
      </Texto>
      {doMinisterio.lider ? <Texto variante="corpo">{doMinisterio.lider}</Texto> : null}
    </>
  ) : null
  const tomDoChip = papel === 'admin' || ministerio?.funcao === 'lider' ? 'quente' : 'neutro'
  if (compacto) {
    return (
      <Cartao>
        <View accessible accessibilityLabel={rotulo} style={{ gap: ESPACO.e8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
            <Avatar nome={comunidade.nome} cor={comunidade.cor} lado={44} decorativo />
            <View style={{ flex: 1 }}>
              <Texto variante="legenda" cor="textoSuave">
                {t('Você foi convidado para')}
              </Texto>
              <Texto variante="tituloItem" accessibilityRole="text">
                {comunidade.nome}
              </Texto>
            </View>
            <Chip texto={nomeDoPapel} tom={tomDoChip} />
          </View>
          {linhasDoMinisterio}
          {emailDestinoMascarado ? (
            <Texto variante="legenda" cor="textoSuave">
              {t('Convite para {{email}}', { email: emailDestinoMascarado })}
            </Texto>
          ) : null}
        </View>
      </Cartao>
    )
  }
  return (
    <Cartao
      variante="momento"
      pose="nascendo"
      etiqueta={t('Você foi convidado para')}
      titulo={comunidade.nome}
      rotuloAcessivel={rotulo}
    >
      <View style={{ gap: ESPACO.e12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
          <Avatar nome={comunidade.nome} cor={comunidade.cor} lado={44} decorativo />
          <Chip texto={nomeDoPapel} tom={tomDoChip} />
        </View>
        {linhasDoMinisterio}
        {emailDestinoMascarado ? (
          <Texto variante="legenda" cor="textoSuave">
            {t('Convite para {{email}}', { email: emailDestinoMascarado })}
          </Texto>
        ) : null}
      </View>
    </Cartao>
  )
}

/**
 * Convite (3.1.2): Aurora total e cabeçalho de pilha sem voltar (o link é a
 * entrada; com sessão aberta, o voltar aparece). Convite inválido vira estado
 * vazio em tela inteira com o primário "Ir para entrar".
 */
export function TelaConvite() {
  const tokenDoLink = useTokenDoFragmento()
  const { t } = useIdioma()
  const { t: tokenDaUrl } = useLocalSearchParams<{ t?: string }>()
  const [tokenGuardado] = useState(lerConviteEmEspera)
  const token = tokenDoLink ?? tokenDaConsulta(tokenDaUrl, Platform.OS) ?? tokenGuardado
  const sessao = useSessao()
  const conectado = sessao.estado === 'autenticado'
  // Conta nova por convite de ministério que virou pedido: a tela do pedido fica, mesmo com a
  // sessão já aberta (que trocaria o cadastro pelo aceite).
  const [pedido, setPedido] = useState<{ igreja: string; ministerio: string } | null>(null)
  // Convocação (ADR 0012): "Não posso ir" encerra sem criar nada (e guarda o encontro, para a
  // mensagem a quem convidou); "Aceitar" (sem sessão) segue para a conta nova.
  const [naoPode, setNaoPode] = useState<ConvocacaoDoConvite | null>(null)
  const [aceitou, setAceitou] = useState(false)

  const consulta = useQuery({
    queryKey: ['convite', token],
    queryFn: () =>
      api.post<PreviaDoConvite>(
        '/api/auth/convite/consultar',
        { token, ...ENTENDE_MINISTERIO },
        { autenticado: false },
      ),
    enabled: token !== null,
    staleTime: Infinity,
  })

  const sair = {
    titulo: conectado ? t('Ir para o Início') : t('Ir para entrar'),
    aoPressionar: () => {
      // Sair do convite que não serve esquece o token em espera: com ele guardado, toda entrada
      // seguinte nesta sessão do app voltaria para este mesmo convite (o grupo público redireciona).
      descartarConviteEmEspera()
      router.replace(conectado ? '/' : '/entrar')
    },
  }

  if (pedido) return <PedidoDoMinisterio igreja={pedido.igreja} ministerio={pedido.ministerio} />
  if (naoPode) return <NaoPossoIr conectado={conectado} convocacao={naoPode} />

  if (!token) {
    return (
      <Tela pilha semVoltar={!conectado} aurora={1}>
        <EstadoVazio
          icone="link"
          titulo={t('Link de convite incompleto')}
          descricao={t(
            'Abra de novo o link que você recebeu. Ele precisa chegar inteiro, do começo ao fim.',
          )}
          telaInteira
          acao={sair}
        />
      </Tela>
    )
  }

  if (consulta.isPending) {
    return (
      <Tela pilha semVoltar={!conectado} aurora={1}>
        <Esqueleto rotulo={t('Abrindo o convite')}>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      </Tela>
    )
  }

  if (ehErroDaApi(consulta.error, ATUALIZE_O_APP)) return <PrecisaAtualizar conectado={conectado} />

  if (consulta.error) {
    return (
      <Tela pilha semVoltar={!conectado} aurora={1}>
        <AvisoDeFalha erro={consulta.error} aoTentarDeNovo={() => void consulta.refetch()} />
      </Tela>
    )
  }

  const convite = consulta.data
  const deConvocacao = (convite.convocacao ?? null) !== null
  const convocacao: ConvocacaoDoConvite | null = convite.convocacao?.titulo
    ? { ...convite.convocacao, titulo: convite.convocacao.titulo }
    : null
  // Na convocação, como no ministério, quem manda um convite novo é quem mandou o link.
  const deMinisterio = (convite.ministerio ?? null) !== null || deConvocacao
  // Os nomes podem vir nulos no convite que não vale: sem nome, a prévia não tem o que mostrar.
  const ministerio: MinisterioDoConvite | null = convite.ministerio?.nome
    ? { nome: convite.ministerio.nome, funcao: convite.ministerio.funcao }
    : null
  const comunidadeDoConvite = convite.comunidade?.nome
    ? { nome: convite.comunidade.nome, cor: convite.comunidade.cor }
    : null
  // O convite de ministério pode vir sem papel: quem entra na igreja por ele entra como membro.
  const papel = convite.papel ?? (deMinisterio ? 'membro' : null)
  if (
    convite.situacao !== 'valido' ||
    !comunidadeDoConvite ||
    !papel ||
    (deMinisterio && !deConvocacao && !ministerio) ||
    (deConvocacao && !convocacao)
  ) {
    const [titulo, descricao] = textosDaSituacao(
      convite.situacao === 'valido' ? 'inexistente' : convite.situacao,
      deMinisterio,
      t,
    )
    return (
      <Tela pilha semVoltar={!conectado} aurora={1}>
        <EstadoVazio icone="link" titulo={titulo} descricao={descricao} telaInteira acao={sair} />
      </Tela>
    )
  }

  // Já participa desta comunidade? Decide antes do formulário, pela lista da sessão
  // (a consulta do convite traz nome e cor, sem o id). Nome e cor repetidos não decidem:
  // nesse caso o aceite segue, e a API responde `ja_participa` se for o caso.
  const { nome, cor } = comunidadeDoConvite
  const daSessao = conectado
    ? sessao.comunidades.filter((c) => c.nome === nome && c.cor === cor)
    : []
  // Convite de ministério ou de convocação de quem já é da igreja: não é "já faz parte"; entra
  // direto no ministério ou no encontro.
  if (daSessao.length === 1 && !ministerio && !convocacao) {
    return <JaParticipa comunidade={nome} comunidadeId={daSessao[0]!.id} />
  }

  if (convocacao) {
    const jaDaIgreja = daSessao.length === 1
    if (conectado) {
      return (
        <AceitarComConta
          token={token}
          comunidade={nome}
          papel={t(NOME_DO_PAPEL[papel])}
          cartaoDoConvite={
            <CartaoDaConvocacao comunidade={comunidadeDoConvite} convocacao={convocacao} />
          }
          convocacao={convocacao}
          jaDaIgreja={jaDaIgreja}
          aoNaoPoder={() => setNaoPode(convocacao)}
        />
      )
    }
    if (!aceitou) {
      return (
        <DecisaoDaConvocacao
          cartao={<CartaoDaConvocacao comunidade={comunidadeDoConvite} convocacao={convocacao} />}
          aoAceitar={() => setAceitou(true)}
          aoNaoPoder={() => setNaoPode(convocacao)}
        />
      )
    }
    return (
      <CadastroPorConvite
        token={token}
        comunidade={nome}
        convocacao={convocacao}
        aoVoltar={() => setAceitou(false)}
        cartaoDoConvite={
          <CartaoDaConvocacao comunidade={comunidadeDoConvite} convocacao={convocacao} compacto />
        }
      />
    )
  }

  const cartao = (
    <CartaoDoConvite
      comunidade={comunidadeDoConvite}
      papel={papel}
      emailDestinoMascarado={convite.emailDestinoMascarado ?? null}
      ministerio={ministerio}
    />
  )
  return conectado ? (
    <AceitarComConta
      token={token}
      comunidade={nome}
      papel={t(NOME_DO_PAPEL[papel])}
      cartaoDoConvite={cartao}
      ministerio={ministerio}
      jaDaIgreja={ministerio !== null && daSessao.length === 1}
    />
  ) : (
    <CadastroPorConvite
      token={token}
      comunidade={nome}
      ministerio={ministerio}
      aoPedidoEnviado={() => ministerio && setPedido({ igreja: nome, ministerio: ministerio.nome })}
      cartaoDoConvite={
        <CartaoDoConvite
          comunidade={comunidadeDoConvite}
          papel={papel}
          emailDestinoMascarado={convite.emailDestinoMascarado ?? null}
          ministerio={ministerio}
          compacto
        />
      }
    />
  )
}
