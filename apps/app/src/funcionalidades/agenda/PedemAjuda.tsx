import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { AvisoDeFalha } from '@/ui/Falha'
import { Texto } from '@/ui/Texto'
import {
  dataDoInstante,
  falarQuando,
  formatarDataPorExtenso,
  formatarHora,
} from '@/utilidades/datas'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { useTravaDeGravacao } from '../comunidade/permissoes'
import { useAssumirComDesfazer, useSubstituicoes } from '../escalas/consultas'
import { primeiraMaiuscula } from './semanas'

/**
 * "Pede ajuda" (a antiga seção "Pedidos de substituição" da aba Escalas, D69, D119): um cartão de
 * vidro por pedido, só quando alguém pediu e a pessoa pode assumir. "Eu posso ajudar" é um toque, com
 * Desfazer de 10 s: o botão fica verde na hora, e quem pediu só é avisado depois. Sem internet, o botão fica desabilitado com o motivo escrito.
 */
export function PedemAjuda({
  comunidadeId,
  semInternet,
}: {
  comunidadeId: string
  semInternet: boolean
}) {
  const { t, idioma } = useIdioma()
  const fuso = useFusoDaComunidade()
  const pedidos = useSubstituicoes(comunidadeId)
  const { assumidos, assumir } = useAssumirComDesfazer(comunidadeId)
  const trava = useTravaDeGravacao(semInternet, t('Precisa de internet para responder.'))

  if (pedidos.isPending) return null
  if (pedidos.error) {
    return (
      <AvisoDeFalha
        erro={pedidos.error}
        titulo={t('Não deu para ver quem pede ajuda')}
        aoTentarDeNovo={() => void pedidos.refetch()}
      />
    )
  }
  const visiveis = pedidos.data.filter((s) => s.possoAssumir)
  if (visiveis.length === 0) return null

  return (
    <View style={{ gap: ESPACO.e12 }}>
      {visiveis.map((s) => {
        const parte = s.etapa
          ? `${s.etapa} · ${primeiraMaiuscula(s.funcao)}`
          : primeiraMaiuscula(s.funcao)
        const quando = primeiraMaiuscula(
          formatarDataPorExtenso(dataDoInstante(s.evento.inicio, fuso), false, idioma),
        )
        const pegou = assumidos.has(s.id)
        return (
          <Cartao key={s.id} material="vidro" intervalo={ESPACO.e16}>
            <View style={{ gap: ESPACO.e4 }}>
              <Chip tom="alerta" icone="trocar" texto={t('Pede ajuda')} />
              <Texto variante="tituloItem" accessibilityRole="header">
                {`${parte}, ${s.evento.titulo}`}
              </Texto>
              <Texto variante="corpo" cor="textoSuave">
                {[`${quando}, ${formatarHora(s.evento.inicio, fuso)}.`, s.motivo]
                  .filter(Boolean)
                  .join(' ')}
              </Texto>
            </View>
            {pegou ? (
              <Botao
                titulo={t('Esta parte é sua')}
                variante="feito"
                larguraTotal
                desabilitado
                aoPressionar={() => undefined}
              />
            ) : (
              <Botao
                titulo={t('Eu posso ajudar')}
                larguraTotal
                desabilitado={trava.travado}
                {...(trava.motivo ? { motivo: trava.motivo } : {})}
                rotuloAcessivel={t('Eu posso ajudar: {{parte}}, {{quando}}', {
                  parte,
                  quando: falarQuando(s.evento.inicio, fuso, idioma),
                })}
                aoPressionar={() =>
                  assumir({
                    id: s.id,
                    funcao: s.funcao,
                    etapa: s.etapa,
                    inicio: s.evento.inicio,
                    fuso,
                  })
                }
              />
            )}
          </Cartao>
        )
      })}
    </View>
  )
}
