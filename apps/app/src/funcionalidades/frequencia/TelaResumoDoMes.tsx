import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import type { ResumoDoMes } from '@/servicos/contratoDaFrequencia'
import { linkParaBaixarOApp } from '@/servicos/enderecos'
import { compartilharTexto } from '@/utilidades/compartilhar'
import { hojeNoFuso } from '@/utilidades/datas'
import { parametro } from '@/utilidades/parametros'
import { ehErroDaApi } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { ParDeBotoes } from '@/ui/Botao'
import { BotaoComInfo } from '@/ui/BotaoDeInfo'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { BlocoDeEsqueleto, CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { ErroDaTela } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { SemComunidade } from '../navegacao/SemComunidade'
import { GradeDeNumeros, Numero } from '../relatorios/GraficoDeBarras'
import { ehIndisponivel, ehMesForaDoAlcance, useResumoDoMes } from './consultas'
import { usePermissoesDaFrequencia } from './permissoes'
import {
  comMaiuscula,
  linhasDasConvocacoes,
  mesDaData,
  mesValido,
  ministeriosDoResumo,
  nomeDoMes,
  numerosDoResumo,
  semEncontros,
  somarMes,
  textoParaCompartilhar,
} from './resumo'

const TITULO = paraTraduzir('Resumo do mês')

/**
 * Cada botão de mês na fonte padrão (rótulo, ícone e 12 de cada lado) mais os cerca de 130 do
 * "Por quê?" que aparece ao lado do desligado. Na metade de um celular não cabe, e o par fica em
 * coluna sempre, ligado ou desligado: o botão não muda de lugar debaixo do dedo ao chegar no mês
 * atual.
 */
const LARGURA_DO_BOTAO_DE_MES = 280

/**
 * Rota `/resumo-do-mes?mes=AAAA-MM` (F23, só a organização): os números do mês em palavras, as
 * convocações e a lista por ministério, com "Mês anterior" e "Próximo mês" (o próximo para no mês
 * atual) e "Compartilhar" no cabeçalho, que manda só números (nenhum nome de pessoa) pelo
 * compartilhamento do sistema. Sem mês na rota, a API escolhe (o anterior, ou o atual para a
 * comunidade criada neste mês) e a tela mostra o `mes` da resposta.
 */
export function TelaResumoDoMes({ agora }: { agora?: Date } = {}) {
  const { t, idioma } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const { verResumo } = usePermissoesDaFrequencia()
  const fuso = useFusoDaComunidade()
  const mesAtual = mesDaData(hojeNoFuso(fuso, agora ?? new Date()))
  const doParametro = parametro(useLocalSearchParams<{ mes?: string }>().mes)
  // `null`: o mês que a API escolhe. Navegar fixa um mês.
  const [escolhido, setEscolhido] = useState<string | null>(() =>
    mesValido(doParametro) && doParametro <= mesAtual ? doParametro : null,
  )
  const consulta = useResumoDoMes(
    comunidadeAtiva?.id ?? '',
    escolhido,
    !!comunidadeAtiva && verResumo,
  )
  const doServidor = consulta.data && mesValido(consulta.data.mes) ? consulta.data.mes : null
  // Enquanto o padrão carrega, o título adianta o mês anterior (o caso comum).
  const mes = escolhido ?? doServidor ?? somarMes(mesAtual, -1)
  // O primeiro mês com dados (a API manda em cada resposta): guardado ao navegar, para o "Mês
  // anterior" continuar travado enquanto o mês novo carrega.
  const [primeiroConhecido, setPrimeiroConhecido] = useState<string | null>(null)

  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <SemComunidade oQue="o resumo do mês" />
      </Tela>
    )
  }
  const recusado = !verResumo || (ehErroDaApi(consulta.error) && consulta.error.status === 403)
  if (recusado) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <Aviso tipo="alerta" titulo={t('O resumo do mês é da organização')}>
          {t(
            'Os números do mês ficam com organizadores e administradores. Se precisar de um número, peça a quem organiza.',
          )}
        </Aviso>
      </Tela>
    )
  }
  // A rota do resumo ainda não existe nesta API: não é falta de permissão.
  if (ehIndisponivel(consulta.error)) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <Aviso tipo="alerta" titulo={t('O resumo ainda não está disponível')}>
          {t('Tente mais tarde.')}
        </Aviso>
      </Tela>
    )
  }

  const dados = consulta.data ?? null
  const podeCompartilhar = !!dados && !semEncontros(dados)
  const noMesAtual = mes >= mesAtual
  const primeiroMes = dados?.primeiroMes ?? primeiroConhecido
  const noPrimeiroMes = !!primeiroMes && mes <= primeiroMes

  function irPara(novo: string | null) {
    if (dados?.primeiroMes) setPrimeiroConhecido(dados.primeiroMes)
    setEscolhido(novo)
  }

  async function compartilhar(r: ResumoDoMes) {
    // O link vai no fim: quem recebe o resumo na comissão e ainda não tem o app chega às lojas.
    const texto = textoParaCompartilhar(r, comunidadeAtiva!.nome, r.mes >= mesAtual, t, idioma)
    const baixe = t('Baixe o app: {{link}}', { link: linkParaBaixarOApp() })
    const resultado = await compartilharTexto(`${texto}\n\n${baixe}`)
    if (resultado === 'copiado') {
      mostrarToast({ texto: t('Texto copiado. É só colar na conversa.') })
    }
    if (resultado === 'falhou') {
      mostrarToast({ texto: t('Não deu para compartilhar. Tente de novo.'), tipo: 'erro' })
    }
  }

  return (
    <Tela
      pilha
      titulo={t(TITULO)}
      descricao={t('Números do mês, sem nomes. Para mandar à comissão.')}
      acao={
        <BotaoDoCabecalho
          titulo={t('Compartilhar')}
          rotuloAcessivel={t('Compartilhar o resumo de {{mes}}', { mes: nomeDoMes(mes, idioma) })}
          desabilitado={!podeCompartilhar}
          motivo={
            dados
              ? t('Não há números para compartilhar neste mês.')
              : t('Espere o resumo carregar.')
          }
          aoPressionar={() => {
            if (dados) void compartilhar(dados)
          }}
        />
      }
    >
      <View style={{ gap: ESPACO.e4 }}>
        <Texto variante="tituloCartao" accessibilityRole="header" nivel={2}>
          {comMaiuscula(nomeDoMes(mes, idioma))}
        </Texto>
        {noMesAtual ? (
          <Texto variante="apoio" cor="textoSuave">
            {t('Até hoje')}
          </Texto>
        ) : null}
      </View>
      {/* O porquê do botão desligado fica no "Por quê?" ao lado (pedido do dono, 01/12/2026). */}
      <ParDeBotoes larguraMinima={LARGURA_DO_BOTAO_DE_MES}>
        <BotaoComInfo
          titulo={t('Mês anterior')}
          icone="voltar"
          variante="secundario"
          tamanho="medio"
          rotuloAcessivel={
            noPrimeiroMes
              ? t('Mês anterior')
              : t('Mês anterior: {{mes}}', { mes: nomeDoMes(somarMes(mes, -1), idioma) })
          }
          desabilitado={noPrimeiroMes}
          motivo={t('A comunidade começou a usar o app em {{mes}}. Não há números antes disso.', {
            mes: nomeDoMes(primeiroMes ?? mes, idioma),
          })}
          aoPressionar={() => irPara(somarMes(mes, -1))}
        />
        <BotaoComInfo
          titulo={t('Próximo mês')}
          icone="avancar"
          variante="secundario"
          tamanho="medio"
          rotuloAcessivel={
            noMesAtual
              ? t('Próximo mês')
              : t('Próximo mês: {{mes}}', { mes: nomeDoMes(somarMes(mes, 1), idioma) })
          }
          desabilitado={noMesAtual}
          motivo={t('Este é o mês atual. O próximo ainda não começou.')}
          aoPressionar={() => irPara(somarMes(mes, 1))}
        />
      </ParDeBotoes>

      {consulta.isPending ? (
        <Esqueleto rotulo={t('Calculando o resumo')}>
          <View style={{ flexDirection: 'row', gap: ESPACO.e12 }}>
            <View style={{ flex: 1 }}>
              <BlocoDeEsqueleto altura={96} />
            </View>
            <View style={{ flex: 1 }}>
              <BlocoDeEsqueleto altura={96} />
            </View>
          </View>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      ) : ehMesForaDoAlcance(consulta.error) ? (
        <EstadoVazio
          icone="agenda"
          titulo={t('Não há resumo deste mês')}
          descricao={t(
            'O mês ainda não chegou, ou é de antes de a comunidade começar a usar o app.',
          )}
          acao={{
            titulo: t('Ver o mês mais recente'),
            icone: 'agenda',
            variante: 'secundario',
            aoPressionar: () => irPara(null),
          }}
        />
      ) : !dados ? (
        <ErroDaTela
          erro={consulta.error}
          titulo={t('Não deu para montar o resumo')}
          aoTentarDeNovo={() => void consulta.refetch()}
        />
      ) : semEncontros(dados) ? (
        <EstadoVazio
          icone="agenda"
          titulo={t('Nenhum encontro neste mês')}
          descricao={t('Quando houver encontros com a presença marcada, os números aparecem aqui.')}
          acao={{
            titulo: t('Abrir a Agenda'),
            icone: 'agenda',
            variante: 'secundario',
            aoPressionar: () => router.push('/agenda'),
          }}
        />
      ) : (
        <ConteudoDoResumo resumo={dados} noMesAtual={noMesAtual} />
      )}
    </Tela>
  )
}

const ICONE_DA_CONVOCACAO = {
  confirmadas: 'check',
  recusadas: 'fechar',
  pediramTroca: 'trocar',
  semResposta: 'relogio',
} as const

function ConteudoDoResumo({ resumo: r, noMesAtual }: { resumo: ResumoDoMes; noMesAtual: boolean }) {
  const { t } = useIdioma()
  const c = r.convocacoes
  const ministerios = ministeriosDoResumo(r)
  return (
    <>
      <GradeDeNumeros>
        {numerosDoResumo(r, noMesAtual, t).map((n) => (
          <Numero key={n.rotulo} rotulo={n.rotulo} valor={n.valor} />
        ))}
      </GradeDeNumeros>
      <Secao titulo={t('Convocações')}>
        <CartaoDeVidro lista>
          <Lista>
            <LinhaDeLista icone="escalas" titulo={t('No total')} valor={String(c.total)} />
            {linhasDasConvocacoes(c, t).map((l) => (
              <LinhaDeLista
                key={l.chave}
                icone={ICONE_DA_CONVOCACAO[l.chave]}
                titulo={l.rotulo}
                valor={String(l.valor)}
              />
            ))}
          </Lista>
        </CartaoDeVidro>
      </Secao>
      {ministerios.length > 0 ? (
        <Secao titulo={t('Por ministério')}>
          <CartaoDeVidro lista>
            <Lista>
              {ministerios.map((m) => (
                <LinhaDeLista
                  key={m.ministerioId ?? 'geral'}
                  icone="comunidade"
                  titulo={m.ministerioId === null ? t('Geral') : m.nome}
                  descricao={`${t('{{n}} encontro', { n: m.encontros, plural: '{{n}} encontros' })}, ${t('{{n}} presença', { n: m.presencas, plural: '{{n}} presenças' })}`}
                />
              ))}
            </Lista>
          </CartaoDeVidro>
        </Secao>
      ) : null}
      <Texto variante="legenda" cor="textoSuave">
        {t('Os números mostram participação, não desempenho.')}
      </Texto>
    </>
  )
}
