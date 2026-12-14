import type { Idioma } from '@uj/dominio'
import { BORDA, ESPACO, type Paleta } from '@uj/tokens'
import { router } from 'expo-router'
import { Pressable, View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { Aviso } from '@/servicos/contratoDosModulos'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { ErroDaTela } from '@/ui/Falha'
import { Icone, type NomeDoIcone } from '@/ui/Icone'
import { RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import {
  dataDoInstante,
  hojeNoFuso,
  nomeDoMesEAno,
  nomesDosMeses,
  somarDias,
  type DataLocal,
} from '@/utilidades/datas'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { usePode } from '../comunidade/permissoes'
import { VazioComSol } from '../comunidade/VazioComSol'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useAvisos, usePessoasAAvisar } from './consultas'

const novoAviso = () => router.push('/avisos/novo')

/**
 * Rota `/avisos` (versão C, D134): os avisos por mês ("Dezembro", "Novembro"), o mais novo em
 * cima. Cada um diz a quem foi ("Para todos", "Só para a Música") ou que está fixado, o dia
 * ("Ontem", "2 dez"), o título e o começo do recado com quem escreveu. Quem publica vê também
 * os rascunhos e os tirados do ar, com o estado escrito (nunca só cor).
 */
export function TelaAvisos() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const pode = usePode()
  const publica = pode('aviso', 'publicar')
  return (
    <Tela pilha titulo={t('Avisos')}>
      {comunidadeAtiva ? (
        <ListaDeAvisos comunidadeId={comunidadeAtiva.id} publica={publica} />
      ) : (
        <SemComunidade oQue={t('os avisos')} />
      )}
    </Tela>
  )
}

/** Quando o aviso conta para a lista: publicado, pela publicação; rascunho, pela criação. */
const momentoDoAviso = (a: Aviso) => a.publicadoEm ?? a.criadoEm

export interface GrupoDoMes {
  chave: string
  titulo: string
  avisos: Aviso[]
}

/**
 * Agrupa por mês, no fuso da comunidade, do mais novo ao mais antigo. O mês do ano corrente é só
 * o nome ("Dezembro"); de outro ano, com o ano ("Dezembro de 2025").
 */
export function avisosPorMes(
  avisos: readonly Aviso[],
  fuso: string,
  agora = new Date(),
  idioma?: Idioma,
): GrupoDoMes[] {
  const ano = hojeNoFuso(fuso, agora).slice(0, 4)
  const ordenados = [...avisos].sort((a, b) => momentoDoAviso(b).localeCompare(momentoDoAviso(a)))
  const grupos: GrupoDoMes[] = []
  for (const a of ordenados) {
    const dia = dataDoInstante(momentoDoAviso(a), fuso)
    const chave = dia.slice(0, 7)
    let grupo = grupos.find((g) => g.chave === chave)
    if (!grupo) {
      const nome = nomeDoMesEAno(dia, idioma)
      grupo = {
        chave,
        titulo: dia.startsWith(ano) ? (nome.split(' ')[0] ?? nome) : nome,
        avisos: [],
      }
      grupos.push(grupo)
    }
    grupo.avisos.push(a)
  }
  return grupos
}

/** "Hoje", "Ontem" ou o dia e o mês curtos ("2 dez"), no fuso da comunidade. */
export function diaDoAviso(
  iso: string,
  fuso: string,
  agora = new Date(),
  t: Traduzir = traduzirAgora,
  idioma?: Idioma,
): string {
  const dia: DataLocal = dataDoInstante(iso, fuso)
  const hoje = hojeNoFuso(fuso, agora)
  if (dia === hoje) return t('Hoje')
  if (dia === somarDias(hoje, -1)) return t('Ontem')
  const mes = nomesDosMeses(idioma)[Number(dia.slice(5, 7)) - 1] ?? ''
  return `${Number(dia.slice(8, 10))} ${mes.slice(0, 3)}`
}

interface Etiqueta {
  texto: string
  icone: NomeDoIcone
  cor: keyof Paleta
}

/**
 * A etiqueta de cima: o estado, quando não está no ar (só quem publica vê esses); senão, fixado;
 * senão, para quem é. Sempre texto e ícone, a cor só reforça.
 */
export function etiquetaDoAviso(aviso: Aviso, t: Traduzir = traduzirAgora): Etiqueta {
  if (aviso.estado === 'rascunho') return { texto: t('Rascunho'), icone: 'editar', cor: 'alerta' }
  if (aviso.estado === 'despublicado') {
    return { texto: t('Fora do ar'), icone: 'ocultar', cor: 'textoSuave' }
  }
  if (aviso.fixado) return { texto: t('Fixado'), icone: 'fixar', cor: 'destaque' }
  return { texto: paraQuem(aviso, t), icone: 'aviso', cor: 'info' }
}

/** "Para todos" ou "Só para a Música". */
export function paraQuem(aviso: Pick<Aviso, 'ministerioNome'>, t: Traduzir = traduzirAgora) {
  return aviso.ministerioNome
    ? t('Só para {{ministerio}}', { ministerio: aviso.ministerioNome })
    : t('Para todos')
}

function ListaDeAvisos({ comunidadeId, publica }: { comunidadeId: string; publica: boolean }) {
  const { t, idioma } = useIdioma()
  const fuso = useFusoDaComunidade()
  const avisos = useAvisos(comunidadeId)
  const aAvisar = usePessoasAAvisar(comunidadeId)
  if (avisos.isPending) {
    return (
      <Esqueleto rotulo={t('Carregando os avisos')}>
        <LinhaDeEsqueleto altura={88} />
        <LinhaDeEsqueleto altura={88} />
        <LinhaDeEsqueleto altura={88} />
      </Esqueleto>
    )
  }
  if (avisos.error) {
    return (
      <ErroDaTela
        erro={avisos.error}
        oQue={t('os avisos')}
        aoTentarDeNovo={() => void avisos.refetch()}
      />
    )
  }
  if (avisos.data.length === 0) {
    return (
      <VazioComSol
        titulo={t('Nenhum aviso por enquanto.')}
        descricao={
          publica ? t('Escreva o primeiro aviso.') : t('Os avisos da liderança aparecem aqui.')
        }
        {...(publica
          ? {
              acao: {
                titulo: t('Novo aviso'),
                icone: 'adicionar' as const,
                aoPressionar: novoAviso,
              },
            }
          : {})}
      />
    )
  }
  return (
    <>
      {avisosPorMes(avisos.data, fuso, new Date(), idioma).map((g) => (
        <Secao key={g.chave} titulo={g.titulo}>
          <Cartao lista>
            {g.avisos.map((a, i) => (
              <RecadoDoAviso
                key={a.id}
                aviso={a}
                primeiro={i === 0}
                fuso={fuso}
                aAvisar={publica ? aAvisar : null}
              />
            ))}
          </Cartao>
        </Secao>
      ))}
      {publica ? (
        <Botao
          titulo={t('Novo aviso')}
          variante="terciario"
          icone="adicionar"
          alinhado
          aoPressionar={novoAviso}
        />
      ) : null}
    </>
  )
}

/** Primeira linha do recado, para a lista: o texto inteiro fica na tela do aviso. */
function inicioDoRecado(texto: string) {
  return (
    texto
      .split('\n')
      .find((l) => l.trim())
      ?.trim() ?? ''
  )
}

function RecadoDoAviso({
  aviso,
  primeiro,
  fuso,
  aAvisar,
}: {
  aviso: Aviso
  primeiro: boolean
  fuso: string
  /** Quantas pessoas publicar avisaria; só para quem publica. */
  aAvisar: number | null
}) {
  const { t, idioma } = useIdioma()
  const { cores } = useTema()
  const etiqueta = etiquetaDoAviso(aviso, t)
  const quando = diaDoAviso(momentoDoAviso(aviso), fuso, new Date(), t, idioma)
  const recado = inicioDoRecado(aviso.texto)
  const autor = aviso.autorNome ? t('De {{autor}}.', { autor: aviso.autorNome }) : ''
  // O rascunho diz o que publicar vai fazer; os outros, a quem foi (se a etiqueta é outra).
  const extra =
    aviso.estado === 'rascunho' && aAvisar
      ? t('Vai avisar {{n}} pessoa ao publicar.', {
          n: aAvisar,
          plural: 'Vai avisar {{n}} pessoas ao publicar.',
        })
      : etiqueta.icone !== 'aviso'
        ? `${paraQuem(aviso, t)}.`
        : ''
  const apoio = [recado, autor].filter(Boolean).join(' ')
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[etiqueta.texto, quando, aviso.titulo, apoio, extra]
        .filter(Boolean)
        .join('. ')}
      accessibilityHint={t('Abre o aviso inteiro.')}
      onPress={() => router.push({ pathname: '/avisos/[avisoId]', params: { avisoId: aviso.id } })}
      style={({ pressed }) => ({
        paddingVertical: ESPACO.e16,
        paddingHorizontal: RECUO_DA_LISTA.texto,
        gap: ESPACO.e4,
        borderTopWidth: primeiro ? 0 : BORDA.fina,
        borderTopColor: cores.separador,
        backgroundColor: pressed ? cores.pressionado : 'transparent',
      })}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: ESPACO.e4 }}>
          <Icone nome={etiqueta.icone} cor={cores[etiqueta.cor]} tamanho={14} />
          <Texto variante="legenda" peso="forte" cor={etiqueta.cor} numberOfLines={1}>
            {etiqueta.texto}
          </Texto>
        </View>
        <Texto variante="legenda" cor="textoSuave" tabular>
          {quando}
        </Texto>
      </View>
      <Texto variante="corpo" peso="forte">
        {aviso.titulo}
      </Texto>
      {apoio ? (
        <Texto variante="apoio" cor="textoSuave" numberOfLines={3}>
          {apoio}
        </Texto>
      ) : null}
      {extra ? (
        <Texto variante="apoio" cor="textoSuave">
          {extra}
        </Texto>
      ) : null}
    </Pressable>
  )
}
