import { useQuery } from '@tanstack/react-query'
import { NOME_DO_PAPEL, type Papel } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { api } from '@/servicos/api'
import {
  ENTENDE_MINISTERIO,
  type MinisterioDoConvite,
  type PreviaDoConvite,
  type SituacaoDaPrevia,
} from '@/servicos/contratoDosConvites'
import { ehErroDaApi } from '@/servicos/erros'
import { AvisoDeFalha } from '@/ui/Falha'
import { useTokenDoFragmento } from '@/utilidades/fragmento'
import { Avatar } from '@/ui/Avatar'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import { AceitarComConta, JaParticipa } from './AceitarComConta'
import { CadastroPorConvite } from './CadastroPorConvite'
import { descartarConviteEmEspera, lerConviteEmEspera } from './conviteEmEspera'
import { ATUALIZE_O_APP, PedidoDoMinisterio, PrecisaAtualizar } from './ResultadoDoMinisterio'

const SITUACAO: Readonly<Record<Exclude<SituacaoDaPrevia, 'valido'>, [string, string]>> = {
  expirado: ['Este convite venceu', 'Peça um convite novo a quem administra a comunidade.'],
  revogado: ['Este convite foi cancelado', 'Peça um convite novo a quem administra a comunidade.'],
  usado: ['Este convite já foi usado', 'Cada convite vale para uma pessoa. Peça um convite novo.'],
  // "Indisponível" junta motivos que a API não detalha (igreja pausada, ministério arquivado, quem
  // criou perdeu a liderança): a frase vale para todos e diz o único passo que resolve.
  indisponivel: ['Este convite não vale mais', 'Peça um novo a quem mandou o link.'],
  inexistente: [
    'Convite não encontrado',
    'Confira se o link chegou inteiro. Se continuar, peça um convite novo.',
  ],
}

/** No convite de ministério, quem manda um novo é quem convidou (pode ser o líder, não o admin). */
const SITUACAO_DO_MINISTERIO: Partial<Record<Exclude<SituacaoDaPrevia, 'valido'>, string>> = {
  expirado: 'Peça um convite novo a quem mandou o link.',
  revogado: 'Quem convidou cancelou este link. Peça um convite novo a essa pessoa.',
  usado: 'O link já recebeu todas as pessoas que podia. Peça um convite novo a quem mandou.',
}

/** Título e descrição do convite que não serve, em linguagem humana. */
export function textosDaSituacao(
  situacao: Exclude<SituacaoDaPrevia, 'valido'>,
  deMinisterio: boolean,
): [string, string] {
  const [titulo, descricao] = SITUACAO[situacao]
  return [titulo, (deMinisterio ? SITUACAO_DO_MINISTERIO[situacao] : undefined) ?? descricao]
}

/** A frase do ministério na prévia, e a da liderança quando o convite é de líder. */
export function frasesDoMinisterioNoConvite(ministerio: MinisterioDoConvite, igreja: string) {
  return {
    convite: `Convite para o ministério ${ministerio.nome} da ${igreja}`,
    lider:
      ministerio.funcao === 'lider' ? `Você vai ser líder do ministério ${ministerio.nome}.` : null,
  }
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
  const doMinisterio = ministerio ? frasesDoMinisterioNoConvite(ministerio, comunidade.nome) : null
  const nomeDoPapel = ministerio
    ? ministerio.funcao === 'lider'
      ? 'Líder do ministério'
      : 'Membro do ministério'
    : NOME_DO_PAPEL[papel]
  const rotulo = doMinisterio
    ? `Você foi convidado. ${doMinisterio.convite}.${doMinisterio.lider ? ` ${doMinisterio.lider}` : ''}`
    : `Você foi convidado para ${comunidade.nome}, como ${nomeDoPapel}.${emailDestinoMascarado ? ` Convite para ${emailDestinoMascarado}.` : ''}`
  const linhasDoMinisterio = doMinisterio ? (
    <>
      <Texto variante="corpo" peso="medio">
        {`Convite para o ministério ${ministerio!.nome} da ${comunidade.nome}`}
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
                Você foi convidado para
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
              Convite para {emailDestinoMascarado}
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
      etiqueta="Você foi convidado para"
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
            Convite para {emailDestinoMascarado}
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
  const [tokenGuardado] = useState(lerConviteEmEspera)
  const token = tokenDoLink ?? tokenGuardado
  const sessao = useSessao()
  const conectado = sessao.estado === 'autenticado'
  // Conta nova por convite de ministério que virou pedido: a tela do pedido fica, mesmo com a
  // sessão já aberta (que trocaria o cadastro pelo aceite).
  const [pedido, setPedido] = useState<{ igreja: string; ministerio: string } | null>(null)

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
    titulo: conectado ? 'Ir para o Início' : 'Ir para entrar',
    aoPressionar: () => {
      // Sair do convite que não serve esquece o token em espera: com ele guardado, toda entrada
      // seguinte nesta sessão do app voltaria para este mesmo convite (o grupo público redireciona).
      descartarConviteEmEspera()
      router.replace(conectado ? '/' : '/entrar')
    },
  }

  if (pedido) return <PedidoDoMinisterio igreja={pedido.igreja} ministerio={pedido.ministerio} />

  if (!token) {
    return (
      <Tela pilha semVoltar={!conectado} aurora={1}>
        <EstadoVazio
          icone="link"
          titulo="Link de convite incompleto"
          descricao="Abra de novo o link que você recebeu. Ele precisa chegar inteiro, do começo ao fim."
          telaInteira
          acao={sair}
        />
      </Tela>
    )
  }

  if (consulta.isPending) {
    return (
      <Tela pilha semVoltar={!conectado} aurora={1}>
        <Esqueleto rotulo="Abrindo o convite">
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
  const deMinisterio = (convite.ministerio ?? null) !== null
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
    (deMinisterio && !ministerio)
  ) {
    const [titulo, descricao] = textosDaSituacao(
      convite.situacao === 'valido' ? 'inexistente' : convite.situacao,
      deMinisterio,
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
  // Convite de ministério de quem já é da igreja: não é "já faz parte"; entra direto no ministério.
  if (daSessao.length === 1 && !ministerio) {
    return <JaParticipa comunidade={nome} comunidadeId={daSessao[0]!.id} />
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
      papel={NOME_DO_PAPEL[papel]}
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
