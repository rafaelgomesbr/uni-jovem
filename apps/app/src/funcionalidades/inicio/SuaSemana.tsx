import type { Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import type { EncontroDaSemana, PessoaDaEscalaDaSemana } from '@/servicos/contratoDosEventos'
import { BotaoIcone } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { FaixaDeDias } from '@/ui/FaixaDeDias'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { EntradaEmCascata } from '@/ui/primitivasDeMovimento'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'
import {
  dataDoInstante,
  diaDaSemana,
  diasCurtos,
  formatarDataPorExtenso,
  formatarHora,
  hojeNoFuso,
  somarDias,
  type DataLocal,
} from '@/utilidades/datas'

import { nomeDaParte, primeiraMaiuscula } from '../agenda/semanas'
import { FolhaNovaProgramacao } from '../eventos/FolhaNovaProgramacao'
import { CHIP_DO_ESTADO_DA_ATRIBUICAO, NOME_DO_STATUS } from '../eventos/nomes'

/** "Hoje", "Amanhã" ou "Quinta, 3 de dezembro". */
export function rotuloDoDia(
  dia: DataLocal,
  hoje: DataLocal,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  if (dia === hoje) return t('Hoje')
  if (dia === somarDias(hoje, 1)) return t('Amanhã')
  return primeiraMaiuscula(formatarDataPorExtenso(dia, false, idioma))
}

/**
 * "Sua semana" no Início (D85, D113, D119): a faixa de vidro com os 7 dias a partir de hoje, um ponto
 * coral nos que têm encontro, e a gota no dia escolhido. Embaixo, uma lista só: o que há naquele dia,
 * com a hora, o nome, o lugar e a parte da pessoa. Começa em hoje. A escala inteira mora no encontro,
 * a um toque. Quem marca encontros tem o "Novo" ao lado do título, já no dia escolhido.
 */
export function SuaSemana({
  encontros,
  fuso,
  agora = new Date(),
  podeCriar = false,
  criarSoNoDia = false,
}: {
  encontros: readonly EncontroDaSemana[]
  fuso: string
  agora?: Date
  /** Mostra "Novo" (quem organiza ou lidera um ministério). */
  podeCriar?: boolean
  /** O cartão do alto já diz "Marcar o próximo encontro": aqui o botão só entra com outro dia tocado. */
  criarSoNoDia?: boolean
}) {
  const { t, idioma } = useIdioma()
  const [escolhido, setEscolhido] = useState<DataLocal | null>(null)
  const [folhaAberta, setFolhaAberta] = useState(false)
  const hoje = hojeNoFuso(fuso, agora)
  const dias = Array.from({ length: 7 }, (_, i) => somarDias(hoje, i))
  // Virou o dia com o app aberto: o escolhido pode ter saído da faixa.
  const tocado = escolhido && dias.includes(escolhido) ? escolhido : null
  const dia = tocado ?? hoje
  const porDia = new Map<DataLocal, EncontroDaSemana[]>()
  for (const e of encontros) {
    if (e.status === 'cancelado') continue
    const d = dataDoInstante(e.inicio, fuso)
    porDia.set(d, [...(porDia.get(d) ?? []), e])
  }
  const doDia = porDia.get(dia) ?? []
  return (
    <Secao
      titulo={t('Sua semana')}
      estilo="titulo"
      acao={
        podeCriar && (tocado !== null || !criarSoNoDia) ? (
          <BotaoIcone
            texto={t('Novo')}
            icone="adicionar"
            rotulo={t('Novo encontro: {{dia}}', { dia: rotuloDoDia(dia, hoje, idioma) })}
            aoPressionar={() => setFolhaAberta(true)}
          />
        ) : undefined
      }
    >
      <View style={{ gap: ESPACO.e12 }}>
        <FaixaDeDias
          dias={dias.map((d) => {
            const n = porDia.get(d)?.length ?? 0
            const nome = rotuloDoDia(d, hoje, idioma)
            return {
              valor: d,
              nome: primeiraMaiuscula(diasCurtos(idioma)[diaDaSemana(d)] ?? ''),
              numero: String(Number(d.slice(8, 10))),
              comPonto: n > 0,
              rotuloAcessivel:
                n > 0
                  ? t('{{dia}}, {{n}} encontro', {
                      dia: nome,
                      n,
                      plural: '{{dia}}, {{n}} encontros',
                    })
                  : t('{{dia}}, nenhum encontro', { dia: nome }),
            }
          })}
          escolhido={dia}
          aoEscolher={setEscolhido}
        />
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
        {podeCriar ? (
          <FolhaNovaProgramacao
            aberta={folhaAberta}
            aoFechar={() => setFolhaAberta(false)}
            {...(tocado ? { data: tocado } : {})}
          />
        ) : null}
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
