import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import type { EncontroDaSemana, PessoaDaEscalaDaSemana } from '@/servicos/contratoDosEventos'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { FaixaDeDias } from '@/ui/FaixaDeDias'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { EntradaEmCascata } from '@/ui/primitivasDeMovimento'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'
import { dataDoInstante, formatarHora, hojeNoFuso, type DataLocal } from '@/utilidades/datas'

import { diasDaFaixa, rotuloDoDia } from '../agenda/faixaDaSemana'
import { nomeDaParte } from '../agenda/semanas'
import { CHIP_DO_ESTADO_DA_ATRIBUICAO, NOME_DO_STATUS } from '../eventos/nomes'

export { rotuloDoDia }

/**
 * "Sua semana" no Início (D85, D113, D119): a faixa de vidro com os 7 dias a partir de hoje, um ponto
 * coral nos que têm encontro, e a gota no dia escolhido. Embaixo, uma lista só: o que há naquele dia,
 * com a hora, o nome, o lugar e a parte da pessoa. Começa em hoje. A escala inteira mora no encontro,
 * a um toque. Marcar um encontro é o "Novo" da barra (D126): aqui não há outro botão para isso.
 */
export function SuaSemana({
  encontros,
  fuso,
  agora = new Date(),
}: {
  encontros: readonly EncontroDaSemana[]
  fuso: string
  agora?: Date
}) {
  const { t, idioma } = useIdioma()
  const [escolhido, setEscolhido] = useState<DataLocal | null>(null)
  const hoje = hojeNoFuso(fuso, agora)
  const porDia = new Map<DataLocal, EncontroDaSemana[]>()
  for (const e of encontros) {
    if (e.status === 'cancelado') continue
    const d = dataDoInstante(e.inicio, fuso)
    porDia.set(d, [...(porDia.get(d) ?? []), e])
  }
  const dias = diasDaFaixa(hoje, (d) => porDia.get(d)?.length ?? 0, idioma)
  // Virou o dia com o app aberto: o escolhido pode ter saído da faixa.
  const tocado = escolhido && dias.some((d) => d.valor === escolhido) ? escolhido : null
  const dia = tocado ?? hoje
  const doDia = porDia.get(dia) ?? []
  return (
    <Secao titulo={t('Sua semana')} estilo="titulo">
      <View style={{ gap: ESPACO.e12 }}>
        <FaixaDeDias dias={dias} escolhido={dia} aoEscolher={setEscolhido} />
        <Cartao lista>
          {/* Trocar de dia troca o conteúdo: a lista nova entra no lugar da antiga. */}
          <EntradaEmCascata key={dia} ordem={0} curta>
            {doDia.length > 0 ? (
              <Lista>
                {doDia.map((e) => (
                  <LinhaDaSemana key={e.id} encontro={e} fuso={fuso} />
                ))}
              </Lista>
            ) : (
              <Texto
                variante="corpo"
                cor="textoSuave"
                style={{ paddingHorizontal: ESPACO.e20, paddingVertical: ESPACO.e20 }}
              >
                {dia === hoje ? t('Nada marcado para hoje.') : t('Nada marcado para este dia.')}
              </Texto>
            )}
          </EntradaEmCascata>
        </Cartao>
      </View>
    </Secao>
  )
}

/** A hora, o nome, o lugar e, havendo, a parte da pessoa com a situação em palavra. */
function LinhaDaSemana({ encontro: e, fuso }: { encontro: EncontroDaSemana; fuso: string }) {
  const { t, idioma } = useIdioma()
  const estado = (p: PessoaDaEscalaDaSemana) => t(CHIP_DO_ESTADO_DA_ATRIBUICAO[p.estado].texto)
  const minhas = e.escala
    .filter((p) => p.eu)
    .map((p) => `${nomeDaParte(p, idioma)}, ${estado(p).toLocaleLowerCase('pt-BR')}`)
    .join('; ')
  const voce = minhas ? t('Você: {{partes}}', { partes: minhas }) : null
  const descricao = [e.localNome, voce].filter(Boolean).join('\n')
  const situacao =
    e.status === 'rascunho' || e.status === 'adiado' ? t(NOME_DO_STATUS[e.status]) : null
  const hora = formatarHora(e.inicio, fuso)
  return (
    <LinhaDeLista
      hora={hora}
      titulo={e.titulo}
      {...(descricao ? { descricao } : {})}
      linhasDaDescricao={0}
      {...(situacao ? { extra: <Chip texto={situacao} tom="info" /> } : {})}
      rotuloAcessivel={[`${hora}, ${e.titulo}`, e.localNome, situacao, voce]
        .filter(Boolean)
        .join('. ')}
      dica={t('Abre o encontro.')}
      aoPressionar={() =>
        router.push({ pathname: '/evento/[eventoId]', params: { eventoId: e.id } })
      }
    />
  )
}
