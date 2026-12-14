import { BORDA, ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { Fragment } from 'react'
import { Platform, View } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { paraTraduzir, useIdioma } from '@/i18n'
import { Acordeao } from '@/ui/Acordeao'
import { Cartao } from '@/ui/Cartao'
import { LinhaDeLista, Lista, RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { useTema } from '@/ui/tema'
import { Texto } from '@/ui/Texto'

import { usePodeEmAlgumMinisterio } from '../comunidade/permissoes'
import { abrirDocumento } from '../privacidade/TelaPrivacidade'
import { PASSOS_DO_WIDGET } from '../widgets/passos'
import { versaoDoApp } from './TelaPerfil'

/**
 * "Como fazer": as tarefas que mais geram dúvida, cada uma em passos curtos, com os nomes que a
 * pessoa vê na tela. Abre ali mesmo (sem outra tela para voltar).
 */
const COMO_FAZER: readonly {
  titulo: string
  resumo?: string
  passos: readonly string[]
  /** Só aparece para quem tem o botão: ninguém lê o passo a passo de algo que não vê. */
  exige?: 'marcar' | 'chamar'
  /** O widget (D144) não existe na web. */
  soNoCelular?: boolean
}[] = [
  {
    titulo: paraTraduzir('Marcar um encontro'),
    resumo: paraTraduzir('Três perguntas, pelo botão Novo'),
    exige: 'marcar',
    passos: [
      paraTraduzir('Toque em Novo, no meio da barra de baixo, e em Marcar um encontro.'),
      paraTraduzir('Responda o que é, quando e onde.'),
      paraTraduzir('Confira e publique: a comunidade fica sabendo.'),
    ],
  },
  {
    titulo: paraTraduzir('Chamar alguém para servir'),
    exige: 'chamar',
    passos: [
      paraTraduzir('Toque em Novo e em Chamar alguém para servir.'),
      paraTraduzir('Escolha o encontro, a parte e as pessoas.'),
      paraTraduzir('Quem você chamou recebe o aviso e responde no celular.'),
    ],
  },
  {
    titulo: paraTraduzir('Dizer os dias em que não posso'),
    passos: [
      paraTraduzir('No Perfil, toque em Minha escala e dias em que não posso.'),
      paraTraduzir('Toque nos dias do mês. Toque de novo para desmarcar.'),
      paraTraduzir('A liderança vê esses dias antes de chamar você.'),
    ],
  },
  {
    titulo: paraTraduzir('Pôr o encontro na tela do celular'),
    passos: PASSOS_DO_WIDGET,
    soNoCelular: true,
  },
  {
    titulo: paraTraduzir('Entrar em outra comunidade'),
    passos: [
      paraTraduzir('No Perfil, toque no nome da sua comunidade.'),
      paraTraduzir('Toque em Entrar em outra.'),
      paraTraduzir('Use o código do convite, o QR da parede ou procure pelo nome.'),
    ],
  },
]

/**
 * "Dúvidas e contato" (versão C, D140): "Como fazer", com os passos de cada tarefa; "Falar com a
 * gente", com o suporte, os termos e a tradução da Bíblia; e a versão do app no fim. A Política de
 * Privacidade mora em "Privacidade e dados" (D98); o passeio, no Perfil.
 */
export function TelaAjuda() {
  const { t } = useIdioma()
  const versao = versaoDoApp()
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const pode = {
    marcar: podeEmAlgum('evento', 'criar'),
    chamar: podeEmAlgum('escala', 'atribuir'),
  }
  const comoFazer = COMO_FAZER.filter(
    (c) => (!c.exige || pode[c.exige]) && !(c.soNoCelular && Platform.OS === 'web'),
  )
  return (
    <Tela pilha titulo={t('Dúvidas e contato')} rolar>
      <Secao titulo={t('Como fazer')}>
        <Cartao lista>
          {comoFazer.map((c, i) => (
            <Fragment key={c.titulo}>
              {i > 0 ? <Separador /> : null}
              <Acordeao
                recuo={RECUO_DA_LISTA.texto}
                rotuloRecolhido={t('{{titulo}}. Recolhido, toque para ver os passos.', {
                  titulo: t(c.titulo),
                })}
                rotuloAberto={t('{{titulo}}. Aberto, toque para recolher.', {
                  titulo: t(c.titulo),
                })}
                cabecalho={() => (
                  <View style={{ flex: 1, paddingVertical: ESPACO.e8, gap: ESPACO.e4 }}>
                    <Texto variante="tituloItem">{t(c.titulo)}</Texto>
                    {c.resumo ? (
                      <Texto variante="apoio" cor="textoSuave">
                        {t(c.resumo)}
                      </Texto>
                    ) : null}
                  </View>
                )}
              >
                <View
                  style={{
                    gap: ESPACO.e8,
                    paddingHorizontal: RECUO_DA_LISTA.texto,
                    paddingBottom: ESPACO.e16,
                  }}
                >
                  {c.passos.map((p, n) => (
                    <Texto key={p} variante="corpo">
                      {`${n + 1}. ${t(p, { app: NOME_DO_APP })}`}
                    </Texto>
                  ))}
                </View>
              </Acordeao>
            </Fragment>
          ))}
        </Cartao>
      </Secao>
      <Secao titulo={t('Falar com a gente')}>
        <Cartao lista>
          <Lista>
            <LinhaDeLista
              titulo={t('Escrever para o suporte')}
              descricao={t('Dúvidas e problemas')}
              externo
              aoPressionar={() => void abrirDocumento('/suporte')}
            />
            <LinhaDeLista
              titulo={t('Termos de uso')}
              externo
              aoPressionar={() => void abrirDocumento('/termos')}
            />
            <LinhaDeLista
              titulo={t('Sobre a tradução da Bíblia')}
              descricao={t('De onde vêm os versículos e a licença de uso.')}
              aoPressionar={() => router.push('/versiculo/traducao')}
            />
          </Lista>
        </Cartao>
      </Secao>
      <Texto
        variante="apoio"
        cor="textoSuave"
        tabular
        selectable
        style={{ textAlign: 'center' }}
        accessibilityLabel={t('Versão do {{app}}: {{versao}}', { app: NOME_DO_APP, versao })}
      >
        {t('Versão {{versao}}', { versao })}
      </Texto>
    </Tela>
  )
}

/** Separador entre os acordeões, recuado até o texto, como o da `Lista`. */
function Separador() {
  const { cores } = useTema()
  return (
    <View
      style={{
        height: BORDA.fina,
        marginLeft: RECUO_DA_LISTA.texto,
        backgroundColor: cores.separador,
      }}
    />
  )
}
