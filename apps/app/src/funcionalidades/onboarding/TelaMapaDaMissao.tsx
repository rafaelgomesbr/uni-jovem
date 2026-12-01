import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { parametro } from '@/utilidades/parametros'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useAnunciar } from '@/ui/useAnunciar'
import { voltarOu } from '@/ui/navegacao'

import { DemonstracaoDaEtapa } from './Demonstracoes'
import { ETAPAS_POR_PAPEL, useProgressoDaMissao, type ProgressoDaMissao } from './missao'
import { MissoesDeConfiguracao } from './MissoesDeConfiguracao'

/** Rota `/missao` (`?rever=1` recomeça do início, a partir do Perfil). */
export function TelaMapaDaMissao() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const rever = parametro(useLocalSearchParams<{ rever?: string }>().rever) === '1'
  const { progresso, salvar } = useProgressoDaMissao()
  const papel = comunidadeAtiva?.papel ?? 'membro'
  const etapas = ETAPAS_POR_PAPEL[papel]

  if (!progresso) {
    return (
      <Tela pilha aurora={1} titulo={t('Primeiros passos')}>
        <Esqueleto rotulo={t('Abrindo os primeiros passos')}>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      </Tela>
    )
  }
  return (
    <Mapa
      // Revisitar começa do zero; continuar retoma onde parou.
      inicial={
        rever || progresso.estado === 'concluido' || progresso.estado === 'pulado'
          ? 0
          : Math.min(progresso.etapa, etapas.length - 1)
      }
      progresso={progresso}
      salvar={salvar}
    />
  )
}

/**
 * Primeiros passos (3.7.7, direção A): Aurora total, "PASSO 2 DE 5" com a barra de
 * passos, o objetivo do passo em `tituloTela` e a explicação em `corpo`, a
 * demonstração num cartão com o chip "Exemplo" e só "Próxima etapa" na barra de
 * ação. "Pular" fica no cabeçalho. É para quem organiza (UX v3, D62), mas
 * continua abrindo para todo papel por Perfil, Ajuda.
 */
function Mapa({
  inicial,
  progresso,
  salvar,
}: {
  inicial: number
  progresso: ProgressoDaMissao
  salvar: (p: ProgressoDaMissao) => void
}) {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const etapas = ETAPAS_POR_PAPEL[comunidadeAtiva?.papel ?? 'membro']
  const [atual, setAtual] = useState(inicial)
  const [concluido, setConcluido] = useState(false)
  const etapa = etapas[atual]!
  const ultima = atual + 1 >= etapas.length

  function irPara(i: number) {
    setAtual(i)
    salvar({ ...progresso, estado: 'em_andamento', etapa: i })
  }

  function proxima() {
    if (!ultima) {
      irPara(atual + 1)
      return
    }
    setConcluido(true)
    salvar({ ...progresso, estado: 'concluido', etapa: 0 })
  }

  if (concluido) {
    return (
      <Tela
        pilha
        aurora={1}
        titulo={t('Primeiros passos')}
        barraDeAcao={
          <BarraDeAcao>
            <Botao
              titulo={t('Ir para o Início')}
              tamanho="grande"
              aoPressionar={() => router.replace('/')}
            />
          </BarraDeAcao>
        }
      >
        <Celebracao />
        <Secao titulo={t('Para deixar tudo pronto')}>
          <CartaoDeVidro>
            <MissoesDeConfiguracao />
          </CartaoDeVidro>
        </Secao>
        <Botao
          titulo={t('Rever os primeiros passos')}
          variante="terciario"
          alinhado
          aoPressionar={() => {
            setConcluido(false)
            setAtual(0)
          }}
        />
      </Tela>
    )
  }

  return (
    <Tela
      pilha
      aurora={1}
      passos={{ atual: atual + 1, total: etapas.length }}
      titulo={t(etapa.titulo)}
      descricao={t(etapa.texto)}
      acoes={
        <Botao
          titulo={t('Pular')}
          variante="terciario"
          rotuloAcessivel={t('Pular os primeiros passos')}
          dica={t('Dá para rever quando quiser, em Perfil, Ajuda.')}
          aoPressionar={() => {
            salvar({ ...progresso, estado: 'pulado', etapa: 0 })
            voltarOu('/')
          }}
        />
      }
      // Sem "Pausar" (pedido do dono, 30/11/2026, sem redundância): cada etapa já fica guardada ao
      // avançar, e o "Voltar" do topo sai do mesmo jeito; o Início mostra "Continuar" nos dois casos.
      barraDeAcao={
        <BarraDeAcao>
          <Botao
            titulo={ultima ? t('Concluir') : t('Próxima etapa')}
            tamanho="grande"
            aoPressionar={proxima}
          />
        </BarraDeAcao>
      }
    >
      {etapa.demo ? (
        <CartaoDeVidro
          opaco
          sobrancelha={t('Não muda nada de verdade')}
          extra={<Chip texto={t('Exemplo')} tom="neutro" />}
        >
          <DemonstracaoDaEtapa key={etapa.id} demo={etapa.demo} />
        </CartaoDeVidro>
      ) : null}
      {atual > 0 ? (
        <Botao
          titulo={t('Etapa anterior')}
          variante="terciario"
          alinhado
          aoPressionar={() => irPara(atual - 1)}
        />
      ) : null}
      <Secao titulo={t('O caminho')}>
        <CartaoDeVidro lista>
          <Lista>
            {etapas.map((e, i) => (
              <LinhaDeLista
                key={e.id}
                icone={i < atual ? 'confirmado' : i === atual ? 'avancar' : 'pendente'}
                titulo={`${i + 1}. ${t(e.titulo)}`}
                descricao={
                  i < atual ? t('Visto') : i === atual ? t('Você está aqui') : t('A seguir')
                }
                {...(i !== atual ? { aoPressionar: () => irPara(i) } : {})}
              />
            ))}
          </Lista>
        </CartaoDeVidro>
      </Secao>
    </Tela>
  )
}

/**
 * Celebração discreta (direção A): o cartão do momento com o sol radiante, "Tudo pronto" e uma
 * frase, sem confete nem pontos. O sol faz o papel dos brilhos de antes; com "Reduzir movimento"
 * ele já aparece no lugar (a regra está dentro do `Sol`). O leitor de tela ouve a frase.
 */
export function Celebracao() {
  const { t } = useIdioma()
  useAnunciar(t('Primeiros passos concluídos. Você já conhece o caminho.'))
  return (
    <Cartao
      variante="momento"
      pose="radiante"
      etiqueta={t('Primeiros passos concluídos')}
      titulo={t('Tudo pronto')}
    >
      <Texto variante="corpo" cor="textoSuave">
        {t('Você já conhece o caminho. Quando quiser rever, está em Perfil, Ajuda.')}
      </Texto>
    </Cartao>
  )
}
