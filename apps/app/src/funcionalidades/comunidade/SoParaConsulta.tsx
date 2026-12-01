import { ESPACO, RAIO } from '@uj/tokens'
import { useEffect } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { MENSAGEM_SO_PARA_CONSULTA, mensagemDaConsulta } from '@/servicos/contratoDaAssinatura'
import { usePreferenciasDeAcessibilidade } from '@/ui/acessibilidade'
import { Icone } from '@/ui/Icone'
import { definirFaixaDaTela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { useAnunciar } from '@/ui/useAnunciar'

import { useDetalheDaComunidade } from './consultas'
import { useSoParaConsulta } from './permissoes'

/**
 * A faixa de "só consulta" (ADR 0011): discreta, sem botão e sem nada de dinheiro. Cadeado e texto
 * dizem o estado (a cor só acompanha); fundo neutro sólido, texto no tom principal (AA nos dois
 * temas) e borda de 2 com "Aumentar contraste". A frase muda para o admin (`mensagemDaConsulta`).
 */
export function FaixaSoParaConsulta({ mensagem: recebida }: { mensagem?: string }) {
  const { t } = useIdioma()
  // `mensagem` chega já traduzida; sem ela, a frase padrão no idioma da tela.
  const mensagem = recebida ?? t(MENSAGEM_SO_PARA_CONSULTA)
  const { cores, solido } = useTema()
  const { aumentarContraste } = usePreferenciasDeAcessibilidade()
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={mensagem}
      testID="faixa-so-para-consulta"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: ESPACO.e8,
        paddingVertical: ESPACO.e8,
        paddingHorizontal: ESPACO.e12,
        borderRadius: RAIO.controle,
        backgroundColor: solido(cores.neutroFundo),
        borderWidth: aumentarContraste ? 2 : 0,
        borderColor: aumentarContraste ? cores.campoBorda : 'transparent',
        alignSelf: 'stretch',
      }}
    >
      <Icone nome="cadeado" cor={cores.texto} tamanho={16} />
      <Texto variante="legenda" style={{ flex: 1 }}>
        {mensagem}
      </Texto>
    </View>
  )
}

/**
 * Põe a faixa em toda tela da área logada enquanto a comunidade ativa estiver só para consulta, e
 * avisa o leitor de tela uma vez, quando ela aparece. Sem `soLeitura`, não acrescenta nada. Fica
 * montada uma vez no layout da área logada, ao lado da pilha (sem interface própria).
 */
export function FaixaNasTelas() {
  // O detalhe da comunidade ativa (onde a API diz `soLeitura`) é buscado aqui, uma vez para a área
  // logada; a matriz e o aviso do Início só o leem do cache.
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  useDetalheDaComunidade(comunidadeAtiva?.id ?? null)
  const soConsulta = useSoParaConsulta()
  // O admin não lê "Fale com o administrador": a frase dele aponta para o e-mail que recebeu.
  const mensagem = t(mensagemDaConsulta(comunidadeAtiva?.papel))
  useAnunciar(soConsulta ? mensagem : null, { soMudancas: true })
  useEffect(() => {
    definirFaixaDaTela(soConsulta ? <FaixaSoParaConsulta mensagem={mensagem} /> : null)
    return () => definirFaixaDaTela(null)
  }, [soConsulta, mensagem])
  return null
}
