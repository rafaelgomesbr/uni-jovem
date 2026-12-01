import { ESPACO } from '@uj/tokens'
import { useState } from 'react'

import type { Idioma } from '@uj/dominio'

import { idiomaAtivo, paraTraduzir, traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { AniversarioDaConta } from '@/servicos/contratoDaFrequencia'
import { nomesDosMeses } from '@/utilidades/datas'
import { Botao } from '@/ui/Botao'
import { CampoDeEscolha } from '@/ui/CampoDeEscolha'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Interruptor } from '@/ui/Interruptor'
import { Texto } from '@/ui/Texto'
import { useAnunciar } from '@/ui/useAnunciar'

import { diasNoMes, textoDoAniversario } from './aniversario'

/** O que a pessoa está escolhendo, antes de salvar: mês e dia podem estar pela metade. */
export interface RascunhoDoAniversario {
  dia: number | null
  mes: number | null
  mostrar: boolean
}

/**
 * Sem aniversário salvo, o "Mostrar para as minhas comunidades" nasce DESLIGADO: mostrar o dia e o
 * mês às comunidades é uma escolha da pessoa, que ela liga (consentimento explícito).
 */
export function rascunhoDe(salvo: AniversarioDaConta | null | undefined): RascunhoDoAniversario {
  return salvo
    ? { dia: salvo.dia, mes: salvo.mes, mostrar: salvo.mostrar }
    : { dia: null, mes: null, mostrar: false }
}

/** O que o interruptor diz, ao lado dele (o estado em texto, não só na cor). */
export const EXPLICACAO_DO_MOSTRAR = paraTraduzir(
  'Ligado, as pessoas das suas comunidades veem o dia e o mês.',
)

/** O rascunho completo, pronto para o PATCH; `null` se falta o dia ou o mês. */
export function aniversarioCompleto(r: RascunhoDoAniversario): AniversarioDaConta | null {
  return r.dia !== null && r.mes !== null ? { dia: r.dia, mes: r.mes, mostrar: r.mostrar } : null
}

/** O rascunho é diferente do que está salvo (mês escolhido sem dia também conta: falta terminar). */
export function aniversarioMudou(
  r: RascunhoDoAniversario,
  salvo: AniversarioDaConta | null,
): boolean {
  if (r.mes === null && r.dia === null) return false
  if (!salvo) return true
  return r.dia !== salvo.dia || r.mes !== salvo.mes || r.mostrar !== salvo.mostrar
}

const comMaiuscula = (nome: string) => nome.charAt(0).toUpperCase() + nome.slice(1)

/** Os doze meses para a escolha, no idioma (o valor é o número do mês). */
function mesesNoIdioma(idioma: Idioma) {
  return nomesDosMeses(idioma).map((nome, i) => ({
    valor: String(i + 1),
    rotulo: comMaiuscula(nome),
  }))
}

/**
 * O mês novo não tem o dia escolhido (31 de março para abril): o dia vai para o último do mês e a
 * frase diz isso. `null` quando o dia cabe.
 */
export function ajusteDoDia(
  dia: number | null,
  mes: number,
  t: Traduzir = traduzirAgora,
  idioma: Idioma = idiomaAtivo(),
): { dia: number | null; aviso: string | null } {
  const ultimo = diasNoMes(mes)
  if (dia === null || dia <= ultimo) return { dia, aviso: null }
  const nome = comMaiuscula(nomesDosMeses(idioma)[mes - 1] ?? '')
  return {
    dia: ultimo,
    aviso: t('{{mes}} não tem dia {{dia}}. O dia mudou para {{ultimo}}.', {
      mes: nome,
      dia,
      ultimo,
    }),
  }
}

/**
 * "Seu aniversário" em Editar perfil (F23): primeiro o mês, depois o dia, cada um num campo que
 * abre a lista numa folha (sem digitar data e sem ano). As pílulas de 12 meses e de até 31 dias
 * ocupavam meia tela (pedido do dono, 01/12/2026). O interruptor "Mostrar para as minhas
 * comunidades" vem desligado para quem ainda não salvou: a pessoa liga. O Salvar é o do cabeçalho
 * da tela; "Tirar meu aniversário" apaga com Desfazer.
 */
export function SecaoDoAniversario({
  rascunho,
  aoMudar,
  salvo,
  erro,
  aoTirar,
}: {
  rascunho: RascunhoDoAniversario
  aoMudar: (r: RascunhoDoAniversario) => void
  salvo: AniversarioDaConta | null
  erro: string | null
  aoTirar: () => void
}) {
  const { t, idioma } = useIdioma()
  const completo = aniversarioCompleto(rascunho)
  // O dia que o app trocou sozinho, escrito embaixo do campo até a pessoa mexer de novo.
  const [aviso, setAviso] = useState<string | null>(null)
  useAnunciar(aviso, { naWeb: false })
  const dias =
    rascunho.mes === null
      ? []
      : Array.from({ length: diasNoMes(rascunho.mes) }, (_, i) => ({
          valor: String(i + 1),
          rotulo: String(i + 1),
        }))

  function escolherMes(mes: number) {
    const ajuste = ajusteDoDia(rascunho.dia, mes, t, idioma)
    setAviso(ajuste.aviso)
    aoMudar({ ...rascunho, mes, dia: ajuste.dia })
  }

  return (
    <CartaoDeVidro sobrancelha={t('Seu aniversário')} opaco intervalo={ESPACO.e16}>
      <Texto variante="apoio" cor="textoSuave">
        {t('Só o dia e o mês. Ninguém vê sua idade.')}
      </Texto>
      <CampoDeEscolha
        rotulo={t('Mês')}
        tituloDaFolha={t('Mês do aniversário')}
        rotuloDaLista={t('Escolha o mês')}
        opcoes={mesesNoIdioma(idioma)}
        valor={rascunho.mes === null ? null : String(rascunho.mes)}
        aoMudar={(v) => escolherMes(Number(v))}
      />
      {rascunho.mes !== null ? (
        <CampoDeEscolha
          rotulo={t('Dia')}
          tituloDaFolha={t('Dia do aniversário')}
          rotuloDaLista={t('Escolha o dia')}
          opcoes={dias}
          valor={rascunho.dia === null ? null : String(rascunho.dia)}
          apoio={aviso}
          aoMudar={(v) => {
            setAviso(null)
            aoMudar({ ...rascunho, dia: Number(v) })
          }}
        />
      ) : null}
      {erro ? (
        <Texto variante="apoio" cor="erro" accessibilityRole="alert">
          {erro}
        </Texto>
      ) : null}
      {completo ? (
        <>
          <Texto variante="corpo" peso="medio" accessibilityLiveRegion="polite">
            {t('Seu aniversário: {{data}}.', { data: textoDoAniversario(completo, idioma) })}
          </Texto>
          <Interruptor
            rotulo={t('Mostrar para as minhas comunidades')}
            descricao={
              rascunho.mostrar
                ? t(
                    'Ligado, as pessoas das suas comunidades veem o dia e o mês. Aparece em Aniversariantes da semana, no Início.',
                  )
                : t(
                    'Desligado, só você vê. Ligado, as pessoas das suas comunidades veem o dia e o mês.',
                  )
            }
            ligado={rascunho.mostrar}
            aoMudar={(mostrar) => aoMudar({ ...rascunho, mostrar })}
          />
        </>
      ) : null}
      {salvo ? (
        <Botao
          titulo={t('Tirar meu aniversário')}
          icone="excluir"
          variante="terciario"
          dica={t('Apaga o dia e o mês. Ninguém mais vê. Dá para desfazer logo depois.')}
          aoPressionar={aoTirar}
        />
      ) : null}
    </CartaoDeVidro>
  )
}
