import { ESPACO, TIPO } from '@uj/tokens'
import { useId, useState } from 'react'
import { Pressable, View } from 'react-native'

import { useIdioma } from '@/i18n'

import { AnelDoCampo, BlocoDoCampo, useEstiloDaCaixa, type EstadoDaCaixa } from './Campo'
import { comOpacidade } from './cor'
import { FolhaNaTela } from './FolhaNaTela'
import { Icone } from './Icone'
import { ListaDeOpcoes, type Opcao } from './ListaDeOpcoes'
import { Texto } from './Texto'
import { useTema } from './tema'

export interface PropsDoCampoDeEscolha<T extends string> {
  /** Rótulo do campo, acima da caixa ("Ministério", "Mês"). */
  rotulo: string
  opcoes: readonly Opcao<T>[]
  valor: T | null
  aoMudar: (valor: T) => void
  /** Título da folha que abre. Sem ele, o próprio rótulo. */
  tituloDaFolha?: string
  /** Rótulo da lista dentro da folha (o nome do grupo para o leitor de tela). */
  rotuloDaLista?: string
  ajuda?: string | undefined
  erro?: string | null | undefined
  /** Frase viva embaixo da caixa (um ajuste que o app fez sozinho, como o dia trocado). */
  apoio?: string | null | undefined
  desabilitado?: boolean
}

/**
 * Campo de escolha (seleção única): a caixa do Campo, tocável, com a escolha atual escrita e a
 * seta para baixo à direita; o toque abre uma folha com a lista de opções. Troca as pílulas que
 * quebravam em várias linhas e deixavam buraco à direita (pedido do dono, 01/12/2026): uma linha
 * só, sempre do mesmo tamanho, com a escolha à vista.
 *
 * Tocar ou clicar numa opção (ou Enter nela) já escolhe e fecha a folha, no celular e na web. Só as
 * setas do teclado, na web, deixam a folha aberta: elas andam pela lista mudando a escolha (padrão
 * ARIA do grupo de rádio), e fechar a cada seta tiraria o teclado do lugar; dali sai-se pelo
 * "Fechar" do topo ou com Enter na opção. Antes a web nunca fechava no clique, e quem usa o mouse
 * ficava com a lista aberta sem entender.
 */
export function CampoDeEscolha<T extends string>({
  rotulo,
  opcoes,
  valor,
  aoMudar,
  tituloDaFolha,
  rotuloDaLista,
  ajuda,
  erro,
  apoio,
  desabilitado = false,
}: PropsDoCampoDeEscolha<T>) {
  const { cores } = useTema()
  const { t } = useIdioma()
  const id = useId()
  const [aberta, setAberta] = useState(false)
  const escolhida = opcoes.find((o) => o.valor === valor)?.rotulo ?? null

  const estado: EstadoDaCaixa = desabilitado
    ? 'desabilitado'
    : erro
      ? 'erro'
      : aberta
        ? 'foco'
        : 'normal'
  const estiloDaCaixa = useEstiloDaCaixa(estado)
  const corDoValor = desabilitado
    ? comOpacidade(cores.textoSuave, 0.6)
    : escolhida
      ? cores.texto
      : cores.campoExemplo

  return (
    <BlocoDoCampo
      rotulo={rotulo}
      idDoRotulo={`rotulo-${id}`}
      ajuda={ajuda}
      erro={erro}
      apoio={apoio}
      idDaAjuda={`ajuda-${id}`}
      idDoErro={`erro-${id}`}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${rotulo}: ${escolhida ?? t('nada escolhido')}`}
        accessibilityHint={erro ? t('Erro: {{erro}}', { erro }) : t('Abre a lista para escolher.')}
        aria-disabled={desabilitado}
        aria-expanded={aberta}
        disabled={desabilitado}
        onPress={() => setAberta(true)}
        style={estiloDaCaixa}
      >
        <Texto
          variante="corpo"
          style={{
            flex: 1,
            paddingLeft: ESPACO.e16,
            paddingRight: ESPACO.e8,
            paddingVertical: ESPACO.e8,
            fontSize: TIPO.campo.tamanho,
            lineHeight: TIPO.campo.altura,
            color: corDoValor,
          }}
        >
          {escolhida ?? t('Escolher')}
        </Texto>
        <View style={{ paddingRight: ESPACO.e16 }}>
          <Icone
            nome="abrirLista"
            cor={desabilitado ? corDoValor : cores.textoSuave}
            tamanho={20}
          />
        </View>
        {desabilitado ? null : <AnelDoCampo ativo={aberta} comErro={!!erro} />}
      </Pressable>
      <FolhaNaTela
        aberta={aberta}
        titulo={tituloDaFolha ?? rotulo}
        aoFechar={() => setAberta(false)}
      >
        <ListaDeOpcoes
          rotulo={rotuloDaLista ?? t('Escolha uma opção')}
          opcoes={opcoes}
          valor={valor}
          aoMudar={(v, origem) => {
            aoMudar(v)
            if (origem === 'toque') setAberta(false)
          }}
        />
      </FolhaNaTela>
    </BlocoDoCampo>
  )
}
