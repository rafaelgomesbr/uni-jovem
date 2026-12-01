import { ESPACO } from '@uj/tokens'
import type { Ref } from 'react'
import { View } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { paraTraduzir, traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { FaixaEtaria } from '@/servicos/contratoDosModulos'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { CaixaDeMarcar } from '@/ui/CaixaDeMarcar'
import { EstadoVazio } from '@/ui/EstadoVazio'
import type { NoDeView } from '@/ui/foco'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { Texto } from '@/ui/Texto'

import { abrirDocumento } from '../privacidade/TelaPrivacidade'
import { marcarMenorDe16, MENSAGEM_DA_TRAVA } from './travaDeIdade'

/**
 * Textos de consentimento do convite (docs/privacidade/textos-de-consentimento.md,
 * TC-01 a TC-03, versão 1). Nenhuma caixa vem marcada; o botão de continuar
 * fica desabilitado com o motivo escrito até a pessoa marcar.
 *
 * D102: os textos ficam em português, marcados, com `{{app}}` no lugar do nome do app; quem mostra
 * traduz com `t(texto, { app: NOME_DO_APP })`.
 */

export const OPCOES_DE_IDADE: { valor: FaixaEtaria; rotulo: string }[] = [
  { valor: '18_mais', rotulo: paraTraduzir('Tenho 18 anos ou mais.') },
  {
    valor: '16_17',
    rotulo: paraTraduzir(
      'Tenho 16 ou 17 anos, e meu pai, minha mãe ou meu responsável legal sabe que vou usar o {{app}} e concorda.',
    ),
  },
  { valor: 'menos_16', rotulo: paraTraduzir('Tenho menos de 16 anos.') },
]

/** TC-01.v2: menos de 16 anos (todos os caminhos de cadastro). */
export const MENSAGEM_MENOR_DE_16 = paraTraduzir(
  'Que bom que você quer participar! Para ter uma conta no {{app}} é preciso ter 16 anos ou mais. Se o seu grupo tiver um evento com inscrição aberta, seu pai, sua mãe ou seu responsável pode inscrever você pela página do evento.',
)

/**
 * TC-01.v2: escolha única (lista de opções), nenhuma opção pré-selecionada.
 * Escolher "menos de 16" trava o cadastro neste aparelho por 24 horas.
 */
export function PerguntaDeIdade({
  valor,
  aoMudar,
}: {
  valor: FaixaEtaria | null
  aoMudar: (v: FaixaEtaria) => void
}) {
  const { t } = useIdioma()
  return (
    <View style={{ gap: ESPACO.e8 }}>
      <ListaDeOpcoes
        rotulo={t('Quantos anos você tem?')}
        opcoes={OPCOES_DE_IDADE.map((o) => ({ ...o, rotulo: t(o.rotulo, { app: NOME_DO_APP }) }))}
        valor={valor}
        aoMudar={(v) => {
          if (v === 'menos_16') void marcarMenorDe16()
          aoMudar(v)
        }}
      />
      <Texto variante="meta" cor="textoSuave">
        {t(
          'Não pedimos sua data de nascimento nem documento. Guardamos só a sua resposta. Responda a verdade: conta de quem tem menos de 16 anos é encerrada.',
        )}
      </Texto>
    </View>
  )
}

/** Fim do fluxo para menores de 16: nada é gravado e o convite não é consumido. */
export function MenorDe16() {
  const { t } = useIdioma()
  return (
    <Aviso tipo="info" titulo={t('Ainda não dá para criar a conta')} anunciar>
      {t(MENSAGEM_MENOR_DE_16, { app: NOME_DO_APP })}
    </Aviso>
  )
}

/**
 * Trava de 24 horas (TC-01.v2): no lugar do cadastro, a mensagem e a volta
 * para Entrar. Nenhum dado é pedido nem gravado.
 */
export function CadastroTravado({ aoVoltar }: { aoVoltar: () => void }) {
  const { t } = useIdioma()
  return (
    <EstadoVazio
      icone="perfil"
      titulo={t('Ainda não dá para criar a conta')}
      descricao={t(MENSAGEM_DA_TRAVA, { app: NOME_DO_APP })}
      acao={{ titulo: t('Voltar'), variante: 'secundario', aoPressionar: aoVoltar }}
    />
  )
}

/** TC-02: Termos e Política. */
export function AceiteDosTermos({
  marcada,
  aoMudar,
}: {
  marcada: boolean
  aoMudar: (v: boolean) => void
}) {
  const { t } = useIdioma()
  return (
    <View style={{ gap: ESPACO.e4 }}>
      <CaixaDeMarcar
        rotulo={t('Li e concordo com os Termos de Uso e a Política de Privacidade.')}
        marcada={marcada}
        aoMudar={aoMudar}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: ESPACO.e16 }}>
        <Botao
          titulo={t('Ler os Termos de Uso')}
          variante="terciario"
          alinhado
          aoPressionar={() => void abrirDocumento('/termos')}
        />
        <Botao
          titulo={t('Ler a Política de Privacidade')}
          variante="terciario"
          alinhado
          aoPressionar={() => void abrirDocumento('/privacidade')}
        />
      </View>
    </View>
  )
}

/** TC-03: consentimento sobre a fé, em bloco destacado, um por comunidade. */
export function ConsentimentoDeFe({
  comunidade,
  marcada,
  aoMudar,
  pedirResponsavel,
  responsavel,
  aoMudarResponsavel,
  erro,
  erroDoResponsavel,
  refDaConcordancia,
  refDoResponsavel,
}: {
  comunidade: string
  marcada: boolean
  aoMudar: (v: boolean) => void
  pedirResponsavel: boolean
  responsavel: boolean
  aoMudarResponsavel: (v: boolean) => void
  /** Tocou em entrar sem marcar: o aviso aparece junto da caixa. */
  erro?: string | null
  erroDoResponsavel?: string | null
  refDaConcordancia?: Ref<NoDeView>
  refDoResponsavel?: Ref<NoDeView>
}) {
  // Sem caixa com borda dentro do cartão (2.12.9): o bloco se separa pelo título e pelo espaço.
  const { t } = useIdioma()
  return (
    <View accessibilityRole="summary" style={{ gap: ESPACO.e8 }}>
      <Texto variante="tituloItem">{t('Sobre a sua fé')}</Texto>
      <Texto variante="corpo">
        {t(
          'Participar da {{comunidade}} no {{app}} mostra que você faz parte de uma comunidade de igreja. A lei considera isso um dado sensível.',
          { comunidade, app: NOME_DO_APP },
        )}
      </Texto>
      <CaixaDeMarcar
        rotulo={t(
          'Concordo que a {{comunidade}} e o {{app}} tratem meus dados para organizar a minha participação nesta comunidade: encontros, escalas, presença, avisos, sugestões e pedidos de oração. Sei que nome e papel ficam visíveis para os membros desta comunidade, e meu e-mail e WhatsApp só para organizadores e administradores.',
          { comunidade, app: NOME_DO_APP },
        )}
        marcada={marcada}
        aoMudar={aoMudar}
        erro={erro ?? null}
        {...(refDaConcordancia ? { ref: refDaConcordancia } : {})}
      />
      {pedirResponsavel ? (
        <CaixaDeMarcar
          rotulo={t(
            'Meu pai, minha mãe ou meu responsável legal sabe deste consentimento e concorda.',
          )}
          marcada={responsavel}
          aoMudar={aoMudarResponsavel}
          erro={erroDoResponsavel ?? null}
          {...(refDoResponsavel ? { ref: refDoResponsavel } : {})}
        />
      ) : null}
      <Texto variante="legenda" cor="textoSuave">
        {t(
          'Você pode desfazer isso quando quiser: na aba Comunidade, em Sair de {{comunidade}}, ou excluindo sua conta.',
          { comunidade },
        )}
      </Texto>
      <Botao
        titulo={t('Saiba mais sobre a fé e seus dados')}
        variante="terciario"
        alinhado
        aoPressionar={() => void abrirDocumento('/privacidade#fe')}
      />
    </View>
  )
}

/** Motivo escrito do botão desabilitado (nunca só pela cor). */
export function motivoDoConsentimento(
  consentimento: boolean,
  pedirResponsavel: boolean,
  responsavel: boolean,
  t: Traduzir = traduzirAgora,
): string | null {
  if (!consentimento) return t('Para entrar na comunidade, marque a concordância sobre a sua fé.')
  if (pedirResponsavel && !responsavel) {
    return t('Para quem tem 16 ou 17 anos, confirme que seu responsável sabe e concorda.')
  }
  return null
}
