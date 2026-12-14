import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import { ENCONTROS_PARA_SUMIR, type ResumoDoMes } from '@/servicos/contratoDaFrequencia'
import { linkParaBaixarOApp } from '@/servicos/enderecos'
import { compartilharTexto } from '@/utilidades/compartilhar'
import { hojeNoFuso } from '@/utilidades/datas'
import { parametro } from '@/utilidades/parametros'
import { ehErroDaApi } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { Cartao } from '@/ui/Cartao'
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
import { ehIndisponivel, ehMesForaDoAlcance, useResumoDoMes } from './consultas'
import { usePermissoesDaFrequencia } from './permissoes'
import {
  comMaiuscula,
  mesDaData,
  mesValido,
  ministeriosDoResumo,
  nomeDoMes,
  semEncontros,
  somarMes,
  textoParaCompartilhar,
} from './resumo'

const TITULO = paraTraduzir('Resumo do mês')

/**
 * Rota `/resumo-do-mes?mes=AAAA-MM` (F23, só a organização; versão C, D137): o mês no título, os
 * números, "Para olhar com carinho" e a lista por ministério, com "Ver outubro" no fim (e o mês
 * seguinte, fora do mês atual) e "Compartilhar" no cabeçalho, que manda só números (nenhum nome de pessoa) pelo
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

  const nomeDaComunidade = comunidadeAtiva.nome
  const anterior = somarMes(mes, -1)
  const proximo = somarMes(mes, 1)

  return (
    <Tela
      pilha
      titulo={comMaiuscula(nomeDoMes(mes, idioma))}
      descricao={
        noMesAtual ? t('{{nome}}, até hoje', { nome: nomeDaComunidade }) : nomeDaComunidade
      }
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
      {consulta.isPending ? (
        <Esqueleto rotulo={t('Calculando o resumo')}>
          <BlocoDeEsqueleto altura={96} />
          <BlocoDeEsqueleto altura={96} />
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

      {ehMesForaDoAlcance(consulta.error) ? null : (
        <View style={{ alignItems: 'center', gap: ESPACO.e4 }}>
          {noPrimeiroMes ? (
            <Texto variante="apoio" cor="textoSuave" centralizado>
              {t('A comunidade começou a usar o app em {{mes}}. Não há números antes disso.', {
                mes: nomeDoMes(primeiroMes ?? mes, idioma),
              })}
            </Texto>
          ) : (
            <Botao
              titulo={t('Ver {{mes}}', { mes: nomeDoMes(anterior, idioma) })}
              rotuloAcessivel={t('Ver o resumo de {{mes}}', { mes: nomeDoMes(anterior, idioma) })}
              variante="terciario"
              aoPressionar={() => irPara(anterior)}
            />
          )}
          {noMesAtual ? null : (
            <Botao
              titulo={t('Ver {{mes}}', { mes: nomeDoMes(proximo, idioma) })}
              rotuloAcessivel={t('Ver o resumo de {{mes}}', { mes: nomeDoMes(proximo, idioma) })}
              variante="terciario"
              aoPressionar={() => irPara(proximo)}
            />
          )}
        </View>
      )}
    </Tela>
  )
}

/** "9 em 10" com 10 ou mais convites; abaixo disso, "3 de 4", que não arredonda ninguém. */
export function proporcaoDosAceitos(confirmadas: number, total: number, t: Traduzir): string {
  if (total >= 10) return t('{{n}} em 10', { n: Math.round((confirmadas / total) * 10) })
  return t('{{feitos}} de {{total}}', { feitos: confirmadas, total })
}

/** Um número grande e o que ele conta embaixo, lidos juntos ("12 encontros aconteceram"). */
function NumeroGrande({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${valor} ${rotulo}`}
      style={{ paddingVertical: ESPACO.e16, gap: ESPACO.e4 }}
    >
      <Texto variante="contador" tabular>
        {valor}
      </Texto>
      <Texto variante="apoio" cor="textoSuave">
        {rotulo}
      </Texto>
    </View>
  )
}

/**
 * O mês da versão C (D137): três números grandes (encontros, quem serviu e quantos convites foram
 * aceitos), "Para olhar com carinho" com o que pede uma conversa, os outros números numa lista e o
 * mês por ministério. Nenhum nome de pessoa: os nomes ficam em "Quem está sumido".
 */
function ConteudoDoResumo({ resumo: r, noMesAtual }: { resumo: ResumoDoMes; noMesAtual: boolean }) {
  const { t } = useIdioma()
  const { verSumidos } = usePermissoesDaFrequencia()
  const c = r.convocacoes
  const ministerios = ministeriosDoResumo(r)
  const conta = (n: number, um: string, varios: string) => t(um, { n, plural: varios })
  const sumidas = noMesAtual && typeof r.sumidas === 'number' ? r.sumidas : 0
  const troca = c.pediramTroca ?? 0
  const cuidado = [
    sumidas > 0 ? (
      <LinhaDeLista
        key="sumidas"
        icone="espera"
        titulo={conta(sumidas, '{{n}} pessoa sumida hoje', '{{n}} pessoas sumidas hoje')}
        descricao={t('Faltaram aos últimos {{n}} encontros', { n: ENCONTROS_PARA_SUMIR })}
        {...(verSumidos ? { aoPressionar: () => router.push('/quem-esta-sumido') } : {})}
      />
    ) : null,
    c.semResposta > 0 ? (
      <LinhaDeLista
        key="semResposta"
        icone="relogio"
        titulo={conta(c.semResposta, '{{n}} convite sem resposta', '{{n}} convites sem resposta')}
        descricao={t('Vale lembrar antes do encontro')}
      />
    ) : null,
    c.recusadas > 0 ? (
      <LinhaDeLista
        key="recusadas"
        icone="fechar"
        titulo={conta(c.recusadas, '{{n}} convite recusado', '{{n}} convites recusados')}
        descricao={t('Quem não pôde servir naquele dia')}
      />
    ) : null,
    troca > 0 ? (
      <LinhaDeLista
        key="troca"
        icone="trocar"
        titulo={conta(troca, '{{n}} pedido de troca', '{{n}} pedidos de troca')}
        descricao={t('Pediram para outra pessoa servir no lugar')}
      />
    ) : null,
    r.encontrosCancelados > 0 ? (
      <LinhaDeLista
        key="cancelados"
        icone="cancelar"
        titulo={conta(
          r.encontrosCancelados,
          '{{n}} encontro cancelado',
          '{{n}} encontros cancelados',
        )}
        descricao={t('Não aconteceram')}
      />
    ) : null,
  ].filter(Boolean)

  return (
    <>
      <Lista>
        {[
          <NumeroGrande
            key="encontros"
            valor={String(r.encontrosRealizados)}
            rotulo={conta(r.encontrosRealizados, 'encontro aconteceu', 'encontros aconteceram')}
          />,
          <NumeroGrande
            key="serviram"
            valor={String(r.pessoasQueServiram)}
            rotulo={conta(r.pessoasQueServiram, 'pessoa serviu', 'pessoas serviram')}
          />,
          ...(c.total > 0
            ? [
                <NumeroGrande
                  key="aceitos"
                  valor={proporcaoDosAceitos(c.confirmadas, c.total, t)}
                  rotulo={conta(c.total, 'convite foi aceito', 'convites foram aceitos')}
                />,
              ]
            : []),
        ]}
      </Lista>

      <Secao titulo={t('Para olhar com carinho')}>
        {cuidado.length > 0 ? (
          <Cartao lista>
            <Lista>{cuidado}</Lista>
          </Cartao>
        ) : (
          <Texto variante="apoio" cor="textoSuave">
            {t('Nada pedindo atenção neste mês.')}
          </Texto>
        )}
      </Secao>

      <Secao titulo={t('Outros números')}>
        <Cartao lista>
          <Lista>
            <LinhaDeLista
              icone="pessoas"
              titulo={t('Pessoas que vieram')}
              valor={String(r.pessoasPresentes)}
            />
            <LinhaDeLista
              icone="check"
              titulo={t('Presenças marcadas')}
              valor={String(r.presencasRegistradas)}
            />
            <LinhaDeLista
              icone="pessoa"
              titulo={t('Pessoas novas')}
              valor={String(r.pessoasNovas)}
            />
            <LinhaDeLista
              icone="celebrar"
              titulo={t('Aniversariantes')}
              valor={String(r.aniversariantesDoMes)}
            />
          </Lista>
        </Cartao>
      </Secao>

      {ministerios.length > 0 ? (
        <Secao titulo={t('Por ministério')}>
          <Cartao lista>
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
          </Cartao>
        </Secao>
      ) : null}
      <Texto variante="legenda" cor="textoSuave">
        {t('Os números mostram participação, não desempenho.')}
      </Texto>
    </>
  )
}
