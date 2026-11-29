import { ESPACO, TIPO } from '@uj/tokens'
import { View } from 'react-native'

import { Botao } from './Botao'
import { Icone } from './Icone'
import { Texto } from './Texto'
import { useTema } from './tema'

export interface PropsDoBotaoDoCabecalho {
  /** O verbo curto e igual em todo o app: "Salvar", "Publicar", "Enviar", "Criar". */
  titulo: string
  aoPressionar: () => void
  carregando?: boolean
  /** Enquanto carrega. Sem ele, o gerúndio do verbo: "Salvar" vira "Salvando...". */
  tituloCarregando?: string
  desabilitado?: boolean
  /**
   * Por que está desabilitado ("Marque ou desmarque uma área para salvar."). Vai para o leitor de
   * tela como dica do botão; na tela, o cadeado ao lado do verbo diz que está travado.
   */
  motivo?: string
  /** O que acontece ao tocar, quando o verbo sozinho não basta. */
  dica?: string
  /** Nome acessível mais completo ("Salvar configurações de Jovens Centro"). */
  rotuloAcessivel?: string
}

/** "Salvar" vira "Salvando...", "Publicar" vira "Publicando...". Fora dos verbos em -ar, "Gerar...". */
export function gerundioDoBotao(verbo: string): string {
  return verbo.endsWith('ar') ? `${verbo.slice(0, -2)}ando...` : `${verbo}...`
}

/**
 * A ação que conclui a tela de pilha (salvar, publicar, enviar, criar), na linha do "Voltar", à
 * direita (pedido do dono, 29/11/2026): libera a barra de ação de baixo, que ocupava uma faixa
 * grande da tela por causa de um botão só. Vai na prop `acao` da `Tela`, que a repete no cabeçalho
 * compacto (quem rolou um formulário longo não precisa voltar ao topo para salvar).
 *
 * Cápsula primária de 48 (a altura do "Voltar"), largura do verbo. Desabilitado, além do coral
 * apagado, mostra o cadeado (a cor nunca é o único sinal) e o leitor de tela ouve o motivo.
 * Carregando, o verbo vira gerúndio com o indicador, sem travar a largura.
 */
export function BotaoDoCabecalho({
  titulo,
  aoPressionar,
  carregando = false,
  tituloCarregando,
  desabilitado = false,
  motivo,
  dica,
  rotuloAcessivel,
}: PropsDoBotaoDoCabecalho) {
  const travado = desabilitado && !carregando
  const dicaFinal = travado && motivo ? motivo : dica
  return (
    <Botao
      titulo={titulo}
      tituloCarregando={tituloCarregando ?? gerundioDoBotao(titulo)}
      tamanho="compacto"
      travarLargura={false}
      carregando={carregando}
      desabilitado={desabilitado}
      aoPressionar={aoPressionar}
      {...(travado ? { icone: 'cadeado' as const } : {})}
      {...(dicaFinal ? { dica: dicaFinal } : {})}
      {...(rotuloAcessivel ? { rotuloAcessivel } : {})}
    />
  )
}

/**
 * Linha discreta no topo do formulário com o motivo de o botão do cabeçalho estar travado, quando
 * ele importa para quem enxerga ("Precisa de internet para publicar."): o cadeado e a legenda, como
 * a linha de motivo da antiga barra de ação. Motivo óbvio ("Nada foi alterado ainda.") fica só na
 * dica do botão, sem ocupar a tela.
 */
export function MotivoDoCabecalho({ children }: { children: string }) {
  const { cores } = useTema()
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e6 }}>
      <View style={{ height: TIPO.legenda.altura, justifyContent: 'center' }}>
        <Icone nome="cadeado" cor={cores.textoSuave} tamanho={14} />
      </View>
      <Texto variante="legenda" cor="textoSuave" style={{ flex: 1 }}>
        {children}
      </Texto>
    </View>
  )
}
