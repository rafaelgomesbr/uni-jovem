import {
  agruparBanda,
  ehConvocacaoDeLouvor,
  resumoDaBanda,
  type EstadoDaConvocacao,
} from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { paraTraduzir, traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { Icone } from '@/ui/Icone'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

/** "Carla (aceitou)": a situação de cada pessoa na linha do instrumento, frase inteira por idioma. */
const PESSOA_NO_ESTADO: Readonly<Record<EstadoDaConvocacao, string>> = {
  confirmada: paraTraduzir('{{nome}} (aceitou)'),
  pendente: paraTraduzir('{{nome}} (aguardando)'),
  recusada: paraTraduzir('{{nome}} (não pode)'),
  substituicao_pedida: paraTraduzir('{{nome}} (pediu troca)'),
}

/** "Carla" de "Carla Menezes": a linha da banda é curta, o nome inteiro está no encontro. */
const primeiroNome = (nome: string | null | undefined, t: Traduzir = traduzirAgora) =>
  (nome ?? t('Alguém')).split(' ')[0]!

/**
 * "5 de 7 aceitaram. Falta: bateria", no idioma: os números vêm de `resumoDaBanda` e os nomes das
 * funções (de `FUNCOES_DA_BANDA`, em `chavesFixas.ts`) se traduzem aqui.
 */
function textoDoResumo(resumo: ReturnType<typeof resumoDaBanda>, t: Traduzir): string {
  const aceitaram = t('{{n}} de {{total}} aceitou', {
    n: resumo.aceitaram,
    total: resumo.convocados,
    plural: '{{n}} de {{total}} aceitaram',
  })
  if (resumo.faltam.length === 0) return aceitaram
  const faltam = resumo.faltam.map((f) => t(f).toLocaleLowerCase('pt-BR')).join(', ')
  return t('{{aceitaram}}. Falta: {{faltam}}', { aceitaram, faltam })
}

/**
 * "Quem toca: Ana (violão, vocal), Bruno (bateria).": a banda para quem só quer saber quem vai
 * estar lá (D73). Cada pessoa uma vez, com as funções dela; quem recusou não aparece e nada diz o
 * que falta (isso é da organização). `null` quando ninguém está na banda.
 */
export function textoDeQuemToca(
  pessoas: readonly { vinculoId: string; nome: string; funcao: string; estado: string }[],
  t: Traduzir = traduzirAgora,
): string | null {
  const porPessoa = new Map<string, { nome: string; funcoes: string[] }>()
  for (const p of pessoas) {
    if (p.estado === 'recusada') continue
    const atual = porPessoa.get(p.vinculoId) ?? { nome: primeiroNome(p.nome, t), funcoes: [] }
    atual.funcoes.push(p.funcao.toLocaleLowerCase('pt-BR'))
    porPessoa.set(p.vinculoId, atual)
  }
  if (porPessoa.size === 0) return null
  const itens = [...porPessoa.values()].map((p) => `${p.nome} (${p.funcoes.join(', ')})`)
  return t('Quem toca: {{pessoas}}.', { pessoas: itens.join(', ') })
}

/**
 * A banda do encontro (D71): quem foi convocado ao louvor, agrupado por instrumento, com o que
 * ainda falta ("5 de 7 aceitaram. Falta: bateria"). Para quem monta o repertório saber, sem
 * perguntar, se o sábado do louvor está fechado. Só lê as convocações que o encontro já traz: a
 * convocação em si continua na seção Convocados do encontro. Cada função é escrita em texto, e o
 * que falta leva ícone e palavra, nunca só cor. Quem não organiza (D73) vê só "Quem toca: Ana
 * (violão), Bruno (bateria).", sem o que falta nem a situação de cada resposta.
 */
export function BandaDoEncontro({
  evento,
  podeConvocar,
}: {
  evento: DetalheDoEvento
  /** Quem organiza vê o que falta e o atalho para convocar; os demais só leem quem toca. */
  podeConvocar: boolean
}) {
  const { t } = useIdioma()
  const { cores } = useTema()
  const titulos = new Map(evento.etapas.map((e) => [e.id, e.titulo]))
  const pessoas = evento.atribuicoes
    .filter((a) =>
      ehConvocacaoDeLouvor({
        funcao: a.funcao,
        etapaTitulo: a.etapaId ? (titulos.get(a.etapaId) ?? null) : null,
      }),
    )
    .map((a) => ({
      vinculoId: a.vinculoId,
      funcao: a.funcao,
      estado: a.estado as EstadoDaConvocacao,
      nome: a.nome,
    }))
  const irParaOEncontro = () =>
    router.push({ pathname: '/evento/[eventoId]', params: { eventoId: evento.id } })

  // Quem não organiza (D73) só lê: quem toca, sem "falta", sem situação de cada resposta.
  if (!podeConvocar) {
    const quemToca = textoDeQuemToca(pessoas, t)
    if (!quemToca) return null
    return (
      <Cartao sobrancelha={t('Banda')}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e8 }}>
          <View style={{ paddingTop: ESPACO.e4 }}>
            <Icone nome="musica" cor={cores.textoSuave} tamanho={18} />
          </View>
          <Texto variante="corpo" style={{ flex: 1 }} accessibilityRole="text">
            {quemToca}
          </Texto>
        </View>
      </Cartao>
    )
  }

  if (pessoas.length === 0) {
    return (
      <Cartao sobrancelha={t('Banda')}>
        <Texto variante="corpo" cor="textoSuave">
          {t(
            'Ninguém foi convocado ao louvor ainda. Convoque a banda no encontro para ver quem toca o quê.',
          )}
        </Texto>
        <View style={{ flexDirection: 'row' }}>
          <Botao
            titulo={t('Convocar a banda')}
            variante="secundario"
            tamanho="medio"
            aoPressionar={irParaOEncontro}
          />
        </View>
      </Cartao>
    )
  }

  const resumo = resumoDaBanda(pessoas)
  const textoDaBanda = textoDoResumo(resumo, t)
  const grupos = agruparBanda(pessoas).filter((g) => g.pessoas.length > 0)
  const completa = resumo.faltam.length === 0 && pessoas.every((p) => p.estado === 'confirmada')

  return (
    <Cartao
      sobrancelha={t('Banda')}
      extra={completa ? <Chip situacao="aceitou" texto={t('Banda completa')} /> : undefined}
    >
      <View
        accessible
        accessibilityLabel={textoDaBanda}
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: ESPACO.e8 }}
      >
        {resumo.faltam.length > 0 ? (
          <View style={{ paddingTop: ESPACO.e4 }}>
            <Icone nome="avisoAlerta" cor={cores.alerta} tamanho={18} />
          </View>
        ) : null}
        <Texto variante="tituloItem" style={{ flex: 1 }} accessibilityRole="text">
          {textoDaBanda}
        </Texto>
      </View>
      <Lista>
        {grupos.map((g) => (
          <LinhaDeLista
            key={g.funcao}
            icone="musica"
            titulo={t(g.funcao)}
            descricao={g.pessoas
              .map((p) => t(PESSOA_NO_ESTADO[p.estado], { nome: primeiroNome(p.nome, t) }))
              .join(', ')}
            extra={
              g.aceitaram > 0 ? (
                <Chip
                  situacao="aceitou"
                  texto={t('{{posicao}} de {{total}}', {
                    posicao: g.aceitaram,
                    total: g.pessoas.length,
                  })}
                />
              ) : (
                <Chip situacao="aguardando" texto={t('Falta')} icone="avisoAlerta" />
              )
            }
          />
        ))}
      </Lista>
      <View style={{ flexDirection: 'row' }}>
        <Botao
          titulo={t('Ver os convocados')}
          variante="terciario"
          alinhado
          aoPressionar={irParaOEncontro}
        />
      </View>
    </Cartao>
  )
}
