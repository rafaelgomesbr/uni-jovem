import { ESPACO } from '@uj/tokens'
import type { ComponentRef, Ref } from 'react'
import type { TextInput } from 'react-native'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import { BotaoIcone } from '@/ui/Botao'
import { BotaoDeAcesso } from '@/ui/BotaoDeAcesso'
import { CampoDeAcesso } from '@/ui/CampoDeAcesso'
import type { NoDeTexto } from '@/ui/foco'
import { Icone } from '@/ui/Icone'
import { LinkDeAcesso } from '@/ui/LinkDeAcesso'
import type { MedidasDoAcesso } from '@/ui/medidasDoAcesso'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { useAnunciar } from '@/ui/useAnunciar'

import { BotaoDeIdioma } from '../idioma/BotaoDeIdioma'
import type { ErroDaEntrada } from './erroDaEntrada'
import { MarcaDaEntrada, PalcoDaEntrada } from './PalcoDaEntrada'

export interface ErrosDoPainel {
  email?: string
  senha?: string
}

interface PropsDoPainelDeEmail {
  email: string
  senha: string
  aoMudarEmail: (texto: string) => void
  aoMudarSenha: (texto: string) => void
  /** Erro por campo (ao sair do campo ou ao enviar vazio): ícone mais texto abaixo do campo. */
  erros: ErrosDoPainel
  /** Sobe a cada envio com erro: os campos balançam 5 pt (nunca ao sair do campo). */
  disparoDeErro: number
  /** Erro do envio (credencial, rede, muitas tentativas): acima do botão, com a ação certa. */
  erroGeral: ErroDaEntrada | null
  /** Quantas vezes seguidas a senha falhou: na segunda, "Esqueci a senha" vira botão. */
  falhasDeSenha: number
  carregando: boolean
  /** Demorou mais de 10 s: "Ainda entrando...". */
  demorando: boolean
  sucesso: boolean
  medidas: MedidasDoAcesso
  aoMedirCartao: (topo: number) => void
  aoSairDoEmail: () => void
  aoIrParaSenha: () => void
  aoEnviar: () => void
  aoVoltar: () => void
  aoEsquecerSenha: () => void
  aoCriarConta: () => void
  aoTentarDeNovo: () => void
  refDoTitulo: Ref<NoDeTexto>
  refDoEmail: Ref<ComponentRef<typeof TextInput>>
  refDaSenha: Ref<ComponentRef<typeof TextInput>>
  /** Aviso fixo de "Sem internet" no alto. */
  semConexao: boolean
  /**
   * Sem Google e sem Apple o painel é a primeira coisa da entrada: no alto ficam a marca e o idioma
   * (D102), e não um voltar que não levaria a lugar nenhum.
   */
  ehAEntrada?: boolean
}

/**
 * `entrada.email` (D63, D119): e-mail e senha no mesmo vidro, para o chaveiro do sistema ligar o par
 * e sugerir o preenchimento; depois de preencher, o botão não envia sozinho. "Esqueci a senha" fica
 * logo abaixo, e vira botão na segunda senha errada.
 */
export function PainelDeEmail({
  email,
  senha,
  aoMudarEmail,
  aoMudarSenha,
  erros,
  disparoDeErro,
  erroGeral,
  falhasDeSenha,
  carregando,
  demorando,
  sucesso,
  medidas,
  aoMedirCartao,
  aoSairDoEmail,
  aoIrParaSenha,
  aoEnviar,
  aoVoltar,
  aoEsquecerSenha,
  aoCriarConta,
  aoTentarDeNovo,
  refDoTitulo,
  refDoEmail,
  refDaSenha,
  semConexao,
  ehAEntrada = false,
}: PropsDoPainelDeEmail) {
  const { t } = useIdioma()
  const { cores } = useTema()
  useAnunciar(erroGeral ? `${erroGeral.titulo} ${erroGeral.detalhe}`.trim() : null)

  const rotuloDoBotao = sucesso
    ? t('Entrar')
    : carregando
      ? demorando
        ? t('Ainda entrando...')
        : t('Entrando...')
      : t('Entrar')

  const esqueciViraBotao = erroGeral?.tipo === 'credencial' && falhasDeSenha >= 2

  return (
    <PalcoDaEntrada
      medidas={medidas}
      aoMedirCartao={aoMedirCartao}
      refDoTitulo={refDoTitulo}
      titulo={ehAEntrada ? undefined : t('Entrar com e-mail')}
      aEsquerda={
        ehAEntrada ? (
          <MarcaDaEntrada semNome />
        ) : (
          <BotaoIcone
            icone="voltar"
            texto={t('Voltar')}
            rotulo={t('Voltar')}
            aoPressionar={aoVoltar}
          />
        )
      }
      aDireita={ehAEntrada ? <BotaoDeIdioma /> : null}
      avisos={
        semConexao ? (
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: ESPACO.e8,
              marginTop: ESPACO.e8,
            }}
          >
            <Icone nome="semConexao" cor={cores.alerta} tamanho={18} />
            <Texto variante="meta" peso="forte" accessibilityRole="alert" style={{ flex: 1 }}>
              {t('Sem internet. Para entrar, o aparelho precisa estar conectado.')}
            </Texto>
          </View>
        ) : null
      }
      depois={
        <>
          <View style={{ alignItems: 'center' }}>
            {esqueciViraBotao ? (
              <View style={{ alignSelf: 'stretch', marginTop: ESPACO.e4 }}>
                <BotaoDeAcesso
                  marca="acao"
                  nivel="secundario"
                  titulo={t('Esqueci a senha')}
                  aoPressionar={aoEsquecerSenha}
                />
              </View>
            ) : (
              <LinkDeAcesso
                rotulo={t('Esqueci a senha')}
                aoPressionar={aoEsquecerSenha}
                tamanho="curto"
              >
                <Texto variante="botao" cor="destaque">
                  {t('Esqueci a senha')}
                </Texto>
              </LinkDeAcesso>
            )}
          </View>
          <LinkDeAcesso
            tamanho="rodape"
            rotulo={t('Não tem conta? Criar conta')}
            aoPressionar={aoCriarConta}
            desabilitado={carregando}
          >
            <Texto variante="meta" cor="textoSuave">
              {t('Não tem conta?')}
            </Texto>
            <Texto variante="botao" cor="destaque">
              {t('Criar conta')}
            </Texto>
          </LinkDeAcesso>
        </>
      }
    >
      <CampoDeAcesso
        ref={refDoEmail}
        rotulo={t('E-mail')}
        value={email}
        onChangeText={aoMudarEmail}
        onBlur={aoSairDoEmail}
        erro={erros.email ?? null}
        invalido={erroGeral?.tipo === 'credencial'}
        disparoDeErro={disparoDeErro}
        somenteLeitura={carregando}
        exemplo={t('nome@exemplo.com')}
        keyboardType="email-address"
        inputMode="email"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="username"
        textContentType="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={aoIrParaSenha}
      />
      <CampoDeAcesso
        ref={refDaSenha}
        rotulo={t('Senha')}
        senha
        value={senha}
        onChangeText={aoMudarSenha}
        erro={erros.senha ?? null}
        invalido={erroGeral?.tipo === 'credencial'}
        disparoDeErro={disparoDeErro}
        somenteLeitura={carregando}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={aoEnviar}
      />

      {erroGeral ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: ESPACO.e8,
            marginBottom: ESPACO.e12,
          }}
        >
          <View style={{ height: ESPACO.e20, justifyContent: 'center' }}>
            <Icone nome="erroDeCampo" cor={cores.erro} tamanho={18} />
          </View>
          {/* A ação fica na mesma coluna do texto: o olho lê a mensagem e já vê o que fazer. */}
          <View style={{ flex: 1, alignItems: 'flex-start' }}>
            <Texto variante="meta" accessibilityRole="alert">
              <Texto variante="meta" peso="forte">
                {erroGeral.titulo}
              </Texto>
              {erroGeral.detalhe ? ` ${erroGeral.detalhe}` : ''}
            </Texto>
            {erroGeral.tipo === 'rede' ? (
              <View style={{ marginLeft: -ESPACO.e8 }}>
                <LinkDeAcesso
                  rotulo={t('Tentar de novo')}
                  aoPressionar={aoTentarDeNovo}
                  tamanho="curto"
                >
                  <Texto variante="botao" cor="destaque">
                    {t('Tentar de novo')}
                  </Texto>
                </LinkDeAcesso>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      <BotaoDeAcesso
        marca="acao"
        nivel="primario"
        titulo={rotuloDoBotao}
        carregando={carregando}
        sucesso={sucesso}
        aoPressionar={aoEnviar}
      />
    </PalcoDaEntrada>
  )
}
