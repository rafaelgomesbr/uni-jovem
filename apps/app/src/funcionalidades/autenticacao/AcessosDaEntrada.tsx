import { CASCATA_DE_ABERTURA, ESPACO, RITMO_DE_ACESSO } from '@uj/tokens'
import type { Ref } from 'react'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import { BotaoDeAcesso } from '@/ui/BotaoDeAcesso'
import type { NoDeView } from '@/ui/foco'
import { LinkDeAcesso } from '@/ui/LinkDeAcesso'
import { Revelar } from '@/ui/Revelar'
import { Texto } from '@/ui/Texto'

import { ROTULO_DE_USAR_O_CONVITE } from './FolhaDeConvite'
import type { ItemDoAcesso } from './ordemDosAcessos'
import { BotaoApple } from './provedores/BotaoApple'
import { BotaoGoogle } from './provedores/BotaoGoogle'

export type AcessoEmAndamento = 'apple' | 'google' | 'senha' | 'biometria'

/** Atraso e duração de cada botão na cascata (50 ms de passo). */
const CASCATA_DOS_BOTOES = [
  CASCATA_DE_ABERTURA.botao1,
  CASCATA_DE_ABERTURA.botao2,
  CASCATA_DE_ABERTURA.botao3,
  CASCATA_DE_ABERTURA.botao3,
] as const

interface PropsDosAcessos {
  itens: ItemDoAcesso[]
  /** Qual acesso está trabalhando agora; os outros ficam inativos (nunca dois pedidos de uma vez). */
  emAndamento: AcessoEmAndamento | null
  /** Depois de entrar: o indicador do botão tocado vira um check. */
  sucesso: boolean
  /** Cada vez que sobe, o botão do provedor balança (falha). */
  balancoDaApple: number
  balancoDoGoogle: number
  nomeDaBiometria: string
  aoPedirApple: () => void
  aoObterTokenDoGoogle: (idToken: string) => void
  aoFalharGoogle: (mensagem: string) => void
  aoCancelarProvedor: () => void
  aoEscolherEmail: () => void
  aoUsarBiometria: () => void
  refDoEmail?: Ref<NoDeView>
}

/** Os acessos de `entrada.inicio`, um embaixo do outro, dentro do vidro. */
export function AcessosDaEntrada({
  itens,
  emAndamento,
  sucesso,
  balancoDaApple,
  balancoDoGoogle,
  nomeDaBiometria,
  aoPedirApple,
  aoObterTokenDoGoogle,
  aoFalharGoogle,
  aoCancelarProvedor,
  aoEscolherEmail,
  aoUsarBiometria,
  refDoEmail,
}: PropsDosAcessos) {
  const { t } = useIdioma()
  const ocupado = emAndamento !== null
  const outroTrabalhando = (meu: AcessoEmAndamento) => ocupado && emAndamento !== meu

  return (
    <View style={{ gap: RITMO_DE_ACESSO.entreAcessos }}>
      {itens.map((item, i) => {
        const passo = CASCATA_DOS_BOTOES[Math.min(i, CASCATA_DOS_BOTOES.length - 1)]!
        const selo = item.selo ? t('Usado da última vez') : undefined
        return (
          <Revelar key={item.marca} atraso={passo.atraso} duracao={passo.duracao} dy={ESPACO.e16}>
            {item.marca === 'apple' ? (
              <BotaoApple
                nivel={item.nivel}
                {...(selo ? { selo } : {})}
                carregando={emAndamento === 'apple' && !sucesso}
                sucesso={sucesso && emAndamento === 'apple'}
                desabilitado={outroTrabalhando('apple')}
                disparoDeErro={balancoDaApple}
                aoPressionar={aoPedirApple}
              />
            ) : item.marca === 'google' ? (
              <BotaoGoogle
                nivel={item.nivel}
                {...(selo ? { selo } : {})}
                carregando={emAndamento === 'google' && !sucesso}
                sucesso={sucesso && emAndamento === 'google'}
                desabilitado={outroTrabalhando('google')}
                disparoDeErro={balancoDoGoogle}
                aoObterToken={aoObterTokenDoGoogle}
                aoFalhar={aoFalharGoogle}
                aoCancelar={aoCancelarProvedor}
              />
            ) : item.marca === 'biometria' ? (
              <BotaoDeAcesso
                marca="biometria"
                nivel="primario"
                titulo={t('Entrar com {{biometria}}', { biometria: nomeDaBiometria })}
                carregando={emAndamento === 'biometria'}
                inativo={outroTrabalhando('biometria')}
                aoPressionar={aoUsarBiometria}
              />
            ) : (
              <BotaoDeAcesso
                ref={refDoEmail}
                marca="email"
                nivel={item.nivel}
                titulo={t('Entrar com e-mail')}
                {...(selo ? { selo } : {})}
                inativo={ocupado}
                aoPressionar={aoEscolherEmail}
              />
            )}
          </Revelar>
        )
      })}
    </View>
  )
}

/** Abaixo do vidro: quem ainda não tem conta e quem chegou com um convite. */
export function LinksDaEntrada({
  ocupado,
  temConvite,
  aoCriarConta,
  aoAbrirConvite,
}: {
  ocupado: boolean
  /** Já há um convite guardado: o link "Usar o convite" some (o recado no vidro o substitui). */
  temConvite: boolean
  aoCriarConta: () => void
  aoAbrirConvite: () => void
}) {
  const c = CASCATA_DE_ABERTURA
  const { t } = useIdioma()
  return (
    <>
      {/* ADR 0012: a página do convite manda tocar em "Usar o convite" depois de instalar. Quem
            chega por ela é quem mais precisa achar o caminho: vem primeiro, com o mesmo peso do
            "Criar conta" (revisão de 01/12/2026), e some quando já há convite guardado. */}
      {temConvite ? null : (
        <Revelar atraso={c.rodape1.atraso} duracao={c.rodape1.duracao} dy={ESPACO.e8}>
          <LinkDeAcesso
            tamanho="rodape"
            rotulo={t(ROTULO_DE_USAR_O_CONVITE)}
            dica={t('Usa o link de convite ou o código que você copiou.')}
            aoPressionar={aoAbrirConvite}
            desabilitado={ocupado}
          >
            <Texto variante="meta" cor="textoSuave">
              {t('Recebeu um convite?')}
            </Texto>
            <Texto variante="botao" cor="destaque">
              {t('Usar o convite')}
            </Texto>
          </LinkDeAcesso>
        </Revelar>
      )}
      <Revelar
        atraso={(temConvite ? c.rodape1 : c.rodape2).atraso}
        duracao={(temConvite ? c.rodape1 : c.rodape2).duracao}
        dy={ESPACO.e8}
      >
        <LinkDeAcesso
          tamanho="rodape"
          rotulo={t('Primeira vez aqui? Criar conta')}
          aoPressionar={aoCriarConta}
          desabilitado={ocupado}
        >
          <Texto variante="meta" cor="textoSuave">
            {t('Primeira vez aqui?')}
          </Texto>
          <Texto variante="botao" cor="destaque">
            {t('Criar conta')}
          </Texto>
        </LinkDeAcesso>
      </Revelar>
    </>
  )
}
