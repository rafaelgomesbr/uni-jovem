import { RITMO } from '@uj/tokens'
import type { Ref } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { primeiroNome } from '@/utilidades/formatos'
import type { EncontroDaSemana } from '@/servicos/contratoDosEventos'
import type { MomentoDoInicio } from '@/servicos/contratoV3'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { CabecalhoDeTela } from '@/ui/CabecalhoDeTela'
import { CartaoDoMomento } from '@/ui/CartaoDoMomento'
import { Chip } from '@/ui/Chip'
import { DeslizarParaResponder } from '@/ui/DeslizarParaResponder'
import type { NoDeView } from '@/ui/foco'
import { Secao } from '@/ui/Secao'

import { textoDoLembrete } from '../eventos/respostas'
import { QuemConfirmou } from '../inicio/CartaoDoLider'
import { etiquetaDoMomento, lugarEDia } from '../inicio/momento'
import { textosDaLinhaParaResponder } from '../inicio/ParaResponder'
import { saudacao } from '../inicio/saudacao'
import { SuaSemana } from '../inicio/SuaSemana'
import { CabecalhoDaComunidade } from '../navegacao/CabecalhoDaComunidade'
import type { PapelNoPasseio } from './regras'

const DIA = 86_400_000
const FUSO = 'America/Sao_Paulo'
const CONFIRMARAM = ['Júlia Ramos', 'Pedro Alves', 'Thiago Azevedo', 'Beatriz Moraes']
const nada = () => undefined

/** Amanhã às 16:00, para o exemplo estar sempre perto. `dias` a mais leva a outro dia. */
function quando(agora: Date, dias: number, hora: string): Date {
  const dia = new Date(agora.getTime() + dias * DIA).toLocaleDateString('en-CA', { timeZone: FUSO })
  return new Date(`${dia}T${hora}:00-03:00`)
}

/** Os dados do exemplo: pessoas e encontros inventados, sempre com a data em relação a hoje. */
export function dadosDoExemplo(agora: Date, t: (chave: string) => string) {
  const inicio = quando(agora, 1, '16:00')
  const titulo = t('Encontro dos jovens')
  const momento: MomentoDoInicio = {
    agora: agora.toISOString(),
    evento: {
      id: 'exemplo',
      titulo,
      categoria: 'outro',
      inicio: inicio.toISOString(),
      fim: new Date(inicio.getTime() + 2 * 3_600_000).toISOString(),
      duracaoMin: 120,
      fuso: FUSO,
      status: 'publicado',
      visibilidade: 'interna',
      local: { nome: t('Salão dos jovens') } as NonNullable<MomentoDoInicio['evento']>['local'],
    },
    estado: 'vespera',
    minutosParaInicio: Math.round((inicio.getTime() - agora.getTime()) / 60_000),
    suaParte: [],
    inscricao: null,
    lider: null,
    recemTerminado: null,
    proximoAMarcar: null,
  }
  const encontro = (id: string, nome: string, em: Date, local: string): EncontroDaSemana => ({
    id,
    titulo: nome,
    inicio: em.toISOString(),
    duracaoMin: 60,
    status: 'publicado',
    localNome: local,
    escala: [],
  })
  const semana = [
    encontro('ensaio', t('Ensaio do louvor'), quando(agora, 0, '19:30'), t('Igreja')),
    encontro('exemplo', titulo, inicio, t('Salão dos jovens')),
    encontro('estudo', t('Estudo em grupo'), quando(agora, 4, '20:00'), t('Casa da Larissa')),
  ]
  return {
    momento,
    semana,
    convocacao: {
      eventoTitulo: t('Noite de louvor'),
      eventoInicio: quando(agora, 6, '19:00').toISOString(),
      funcao: t('Vocal'),
      etapaTitulo: t('Louvor'),
    },
  }
}

/**
 * O Início do passeio: as peças do Início de verdade (o cartão, "Para responder", "Sua semana") com
 * dados inventados. Com a conta recém-criada, o Início real estaria vazio e não haveria o que
 * mostrar; e um toque de experimentar ali avisaria gente de verdade.
 */
export function InicioDeExemplo({
  papel,
  agora,
  experimentou,
  refDoDestaque,
  refDeExperimentar,
  refDaSemana,
}: {
  papel: PapelNoPasseio
  agora: Date
  /** A pessoa já tocou no botão aceso: o botão mostra que deu certo. */
  experimentou: boolean
  /** Onde a luz do passeio para. */
  refDoDestaque: Ref<NoDeView>
  refDeExperimentar: Ref<NoDeView>
  refDaSemana: Ref<NoDeView>
}) {
  const { t, idioma } = useIdioma()
  const { conta } = useSessao()
  const nome = primeiroNome(conta?.nome)
  const ola = saudacao(t, agora)
  const { momento, semana, convocacao } = dadosDoExemplo(agora, t)
  return (
    <View style={{ gap: RITMO.entreSecoes }}>
      <CabecalhoDeTela
        tipo="raiz"
        linhaDoTopo={<CabecalhoDaComunidade />}
        titulo={nome ? `${ola},\n${nome}` : ola}
      />
      <View ref={refDoDestaque} collapsable={false}>
        <CartaoDoMomento
          etiqueta={etiquetaDoMomento(momento, idioma)}
          titulo={momento.evento?.titulo ?? ''}
          meta={lugarEDia(momento, idioma)}
          acoes={
            <ParDeBotoes empilhar>
              {papel === 'lider' ? (
                <View ref={refDeExperimentar} collapsable={false}>
                  {experimentou ? (
                    <Botao
                      titulo={textoDoLembrete('Davi', true, t)}
                      variante="feito"
                      aoPressionar={nada}
                    />
                  ) : (
                    <Botao
                      titulo={t('Lembrar {{nome}}', { nome: 'Davi' })}
                      icone="sino"
                      aoPressionar={nada}
                    />
                  )}
                </View>
              ) : null}
              <Botao
                titulo={papel === 'lider' ? t('Ver a escala') : t('Ver o encontro')}
                variante={papel === 'lider' ? 'secundario' : 'primario'}
                aoPressionar={nada}
              />
            </ParDeBotoes>
          }
        >
          {papel === 'lider' ? (
            <QuemConfirmou nomes={CONFIRMARAM} confirmados={8} total={9} />
          ) : (
            <Chip situacao="aceitou" texto={t('Você canta no louvor')} />
          )}
        </CartaoDoMomento>
      </View>
      {papel === 'membro' ? (
        <Secao titulo={t('Para responder')} estilo="titulo">
          <DeslizarParaResponder
            {...textosDaLinhaParaResponder(convocacao, FUSO, idioma)}
            resposta={experimentou ? 'aceita' : null}
            refDasRespostas={refDeExperimentar}
            aoAceitar={nada}
            aoRecusar={nada}
          />
        </Secao>
      ) : null}
      <View ref={refDaSemana} collapsable={false}>
        <SuaSemana encontros={semana} fuso={FUSO} agora={agora} />
      </View>
    </View>
  )
}
