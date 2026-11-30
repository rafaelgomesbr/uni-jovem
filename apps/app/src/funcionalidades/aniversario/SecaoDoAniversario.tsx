import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import type { AniversarioDaConta } from '@/servicos/contratoDaFrequencia'
import { NOMES_DOS_MESES } from '@/utilidades/datas'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Interruptor } from '@/ui/Interruptor'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Texto } from '@/ui/Texto'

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
export const EXPLICACAO_DO_MOSTRAR = 'Ligado, as pessoas das suas comunidades veem o dia e o mês.'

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

const MESES = NOMES_DOS_MESES.map((nome, i) => ({
  valor: String(i + 1),
  rotulo: nome.slice(0, 3),
  rotuloAcessivel: nome,
}))

/**
 * "Seu aniversário" em Editar perfil (F23): primeiro o mês, depois o dia, tocando (sem digitar
 * data e sem ano). O interruptor "Mostrar para as minhas comunidades" vem desligado para quem ainda
 * não salvou: a pessoa liga. O Salvar é o do cabeçalho da tela; "Tirar meu aniversário" apaga com
 * Desfazer.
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
  const completo = aniversarioCompleto(rascunho)
  const dias =
    rascunho.mes === null
      ? []
      : Array.from({ length: diasNoMes(rascunho.mes) }, (_, i) => ({
          valor: String(i + 1),
          rotulo: String(i + 1),
          rotuloAcessivel: `Dia ${i + 1}`,
        }))

  function escolherMes(mes: number) {
    // Trocar de mês mantém o dia se ele existe no mês novo (31 de março para abril não existe).
    const dia = rascunho.dia !== null && rascunho.dia <= diasNoMes(mes) ? rascunho.dia : null
    aoMudar({ ...rascunho, mes, dia })
  }

  return (
    <CartaoDeVidro sobrancelha="Seu aniversário" opaco intervalo={ESPACO.e16}>
      <Texto variante="apoio" cor="textoSuave">
        Só o dia e o mês. Ninguém vê sua idade.
      </Texto>
      <View style={{ gap: ESPACO.e8 }}>
        <Texto variante="tituloItem" accessibilityRole="header">
          Mês
        </Texto>
        <PilulasDeFiltro
          rotulo="Mês do aniversário"
          pilulas={MESES}
          selecionadas={rascunho.mes === null ? [] : [String(rascunho.mes)]}
          aoMudar={(v) => {
            if (v[0]) escolherMes(Number(v[0]))
          }}
          sangrar={false}
          quebrar
        />
      </View>
      {rascunho.mes !== null ? (
        <View style={{ gap: ESPACO.e8 }}>
          <Texto variante="tituloItem" accessibilityRole="header">
            Dia
          </Texto>
          <PilulasDeFiltro
            rotulo="Dia do aniversário"
            pilulas={dias}
            selecionadas={rascunho.dia === null ? [] : [String(rascunho.dia)]}
            aoMudar={(v) => {
              if (v[0]) aoMudar({ ...rascunho, dia: Number(v[0]) })
            }}
            sangrar={false}
            quebrar
          />
        </View>
      ) : null}
      {erro ? (
        <Texto variante="apoio" cor="erro" accessibilityRole="alert">
          {erro}
        </Texto>
      ) : null}
      {completo ? (
        <>
          <Texto variante="corpo" peso="medio" accessibilityLiveRegion="polite">
            {`Seu aniversário: ${textoDoAniversario(completo)}.`}
          </Texto>
          <Interruptor
            rotulo="Mostrar para as minhas comunidades"
            descricao={
              rascunho.mostrar
                ? `${EXPLICACAO_DO_MOSTRAR} Aparece em Aniversariantes da semana, no Início.`
                : `Desligado, só você vê. ${EXPLICACAO_DO_MOSTRAR}`
            }
            ligado={rascunho.mostrar}
            aoMudar={(mostrar) => aoMudar({ ...rascunho, mostrar })}
          />
        </>
      ) : null}
      {salvo ? (
        <Botao
          titulo="Tirar meu aniversário"
          icone="excluir"
          variante="terciario"
          dica="Apaga o dia e o mês. Ninguém mais vê. Dá para desfazer logo depois."
          aoPressionar={aoTirar}
        />
      ) : null}
    </CartaoDeVidro>
  )
}
