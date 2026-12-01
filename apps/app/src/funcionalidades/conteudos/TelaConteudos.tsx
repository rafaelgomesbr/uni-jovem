import { FUNCOES_DA_BANDA, tipoDoLinkDeMusica, type LinkDaMusica } from '@uj/dominio'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { useSessao } from '@/estado/sessao'
import { useIdioma, type Traduzir } from '@/i18n'
import type { TipoDeConteudo } from '@/servicos/contratoDosModulos'
import { parametro } from '@/utilidades/parametros'
import { BotaoIcone } from '@/ui/Botao'
import { CampoDeBusca } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { ErroDaTela } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { EntradaEmCascata } from '@/ui/primitivasDeMovimento'
import { Segmentos } from '@/ui/Segmentos'
import { Tela } from '@/ui/Tela'

import { usePode, usePodeCadastrarMusica } from '../comunidade/permissoes'
import { VazioComSol } from '../inscricoes/VazioComSol'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useConteudos } from './consultas'
import {
  ehTipoDeConteudo,
  estaArquivado,
  nomeDoItem,
  TIPOS_DE_CONTEUDO,
  type DefinicaoDoTipo,
} from './tipos'

/**
 * Rota `/conteudos?tipo=`, a Biblioteca (D71): título com "Adicionar" escrito (para quem gerencia),
 * segmentos do tipo (fica na URL para voltar ao mesmo lugar), busca e o cartão lista. Músicas,
 * músicos e palestrantes da comunidade; a letra e a cifra ficam só dentro dela. As dinâmicas
 * saíram do app (D100): um link antigo com `?tipo=dinamicas` abre em Músicas.
 */
export function TelaConteudos() {
  const doParametro = parametro(useLocalSearchParams<{ tipo?: string }>().tipo)
  const tipo: TipoDeConteudo = ehTipoDeConteudo(doParametro) ? doParametro : 'musicas'
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const pode = usePode()
  const gerencia = pode('conteudo', 'gerenciar')
  // Música nova também é de quem lidera um ministério; músicos e palestrantes, não.
  const cadastraMusica = usePodeCadastrarMusica()
  const adiciona = gerencia || (tipo === 'musicas' && cadastraMusica)
  const def = TIPOS_DE_CONTEUDO[tipo]
  const novo = () => router.push({ pathname: '/conteudos/[tipo]/novo', params: { tipo } })
  // A mesma consulta da lista (o cache é um só). Com a lista vazia, "Adicionar" mora só no estado
  // vazio, no meio da tela: dois botões que fazem a mesma coisa confundem (D98). Enquanto carrega,
  // o do topo espera, para não aparecer e sumir em seguida.
  const itens = useConteudos(comunidadeAtiva?.id ?? '', tipo, !!comunidadeAtiva)
  const adicionarNoTopo =
    !!comunidadeAtiva && adiciona && !itens.isPending && itens.data?.length !== 0
  return (
    <Tela
      pilha
      titulo={t('Biblioteca')}
      descricao={
        gerencia
          ? t('Músicas e cifras, músicos e palestrantes da comunidade.')
          : t('Músicas, músicos e palestrantes da comunidade.')
      }
      {...(adicionarNoTopo
        ? {
            acoes: (
              // "Adicionar" serve aos três tipos ("Nova" errava o gênero em Músicos), e o nome
              // acessível começa pelo texto visível (WCAG 2.5.3).
              <BotaoIcone
                icone="adicionar"
                texto={t('Adicionar')}
                rotulo={t(def.frases.adicionar)}
                circular
                aoPressionar={novo}
              />
            ),
          }
        : {})}
    >
      {comunidadeAtiva ? (
        <>
          <Segmentos
            rotulo={t('Tipo de conteúdo')}
            valor={tipo}
            aoMudar={(novo) => router.setParams({ tipo: novo })}
            segmentos={(Object.keys(TIPOS_DE_CONTEUDO) as TipoDeConteudo[]).map((cada) => ({
              valor: cada,
              rotulo: t(TIPOS_DE_CONTEUDO[cada].plural),
            }))}
          />
          <ListaDoTipo
            key={tipo}
            comunidadeId={comunidadeAtiva.id}
            def={def}
            gerencia={adiciona}
            aoAdicionar={novo}
          />
        </>
      ) : (
        <SemComunidade oQue="a biblioteca" />
      )}
    </Tela>
  )
}

/** "Links: YouTube e Drive", no idioma (os nomes dos sites não se traduzem). */
function textoDosLinks(links: readonly LinkDaMusica[] | undefined, t: Traduzir): string | null {
  const tipos = new Set((links ?? []).map((l) => tipoDoLinkDeMusica(l.url)))
  if (tipos.has('youtube') && tipos.has('drive')) return t('Links: YouTube e Drive')
  if (tipos.has('youtube')) return t('Links: YouTube')
  if (tipos.has('drive')) return t('Links: Drive')
  return null
}

function descricaoDoItem(def: DefinicaoDoTipo, item: Record<string, unknown>, t: Traduzir): string {
  const partes: (string | null)[] = []
  switch (def.tipo) {
    case 'musicas': {
      const musicos = (item['musicos'] as { nome: string }[] | undefined) ?? []
      partes.push(
        item['tom'] ? t('Tom {{tom}}', { tom: String(item['tom']) }) : null,
        item['artista'] ? String(item['artista']) : null,
        textoDosLinks(item['links'] as LinkDaMusica[] | undefined, t),
        musicos.length ? musicos.map((m) => m.nome).join(', ') : t('Ninguém escalado para tocar'),
      )
      break
    }
    case 'musicos':
      partes.push(
        Array.isArray(item['instrumentos']) && item['instrumentos'].length
          ? // Os da lista da banda se traduzem; o que a pessoa escreveu em "Outro" fica como está.
            (item['instrumentos'] as string[])
              .map((i) => ((FUNCOES_DA_BANDA as readonly string[]).includes(i) ? t(i) : i))
              .join(', ')
          : t('Instrumentos não informados'),
      )
      break
    case 'palestrantes':
      partes.push(
        item['temas'] ? String(item['temas']) : null,
        item['origem'] ? String(item['origem']) : null,
      )
      break
  }
  return partes.filter(Boolean).join(' · ')
}

/** Busca sem acento e sem caixa: "musica" acha "Música". */
function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
}

function ListaDoTipo({
  comunidadeId,
  def,
  gerencia,
  aoAdicionar,
}: {
  comunidadeId: string
  def: DefinicaoDoTipo
  gerencia: boolean
  aoAdicionar: () => void
}) {
  const { t } = useIdioma()
  const itens = useConteudos(comunidadeId, def.tipo)
  const [busca, setBusca] = useState('')
  const termo = normalizar(busca.trim())

  if (itens.isPending) {
    return (
      <Esqueleto rotulo={t(def.frases.carregandoLista)}>
        <LinhaDeEsqueleto altura={56} />
        <LinhaDeEsqueleto altura={56} />
        <LinhaDeEsqueleto altura={56} />
        <LinhaDeEsqueleto altura={56} />
      </Esqueleto>
    )
  }
  if (itens.error) {
    return (
      <ErroDaTela
        erro={itens.error}
        titulo={t(def.frases.listaNaoCarregou)}
        aoTentarDeNovo={() => void itens.refetch()}
      />
    )
  }
  if (itens.data.length === 0) {
    return (
      <VazioComSol
        titulo={t(def.frases.nenhum)}
        descricao={
          gerencia
            ? t(def.frases.cadastreOPrimeiro)
            : t('Quando a organização cadastrar, aparece aqui.')
        }
        acao={
          gerencia
            ? { titulo: t(def.frases.adicionar), icone: 'adicionar', aoPressionar: aoAdicionar }
            : undefined
        }
      />
    )
  }

  const registros = itens.data.map((item) => item as unknown as Record<string, unknown>)
  const visiveis = termo
    ? registros.filter((r) =>
        normalizar(`${nomeDoItem(def, r)} ${descricaoDoItem(def, r, t)}`).includes(termo),
      )
    : registros

  return (
    <>
      <CampoDeBusca rotulo={t(def.frases.buscar)} valor={busca} aoMudar={setBusca} />
      {visiveis.length === 0 ? (
        <VazioComSol
          titulo={t('Nada encontrado')}
          descricao={t(def.frases.nadaNaBusca, { busca: busca.trim() })}
          acao={{ titulo: t('Limpar a busca'), aoPressionar: () => setBusca('') }}
        />
      ) : (
        <EntradaEmCascata ordem={1}>
          <Cartao lista>
            <Lista>
              {visiveis.map((registro) => {
                // Ligado a alguém da comunidade, o nome atual do perfil (D100).
                const nome = nomeDoItem(def, registro)
                const arquivado = estaArquivado(def, registro)
                const temPdf = def.tipo === 'musicas' && registro['temPdf'] === true
                // Com PDF anexado a música não está "sem cifra": o selo é o texto "PDF" (D76).
                const semCifra = def.tipo === 'musicas' && registro['temCifra'] === false && !temPdf
                // O selo na frente do texto, não num chip à direita: o chip tomava 90 pt da linha
                // e cortava "Ninguém escalado para tocar" (capturas de 22/11/2026).
                const selo = temPdf ? t('PDF') : semCifra ? t('Sem cifra') : null
                const descricao =
                  selo && !arquivado
                    ? `${selo} · ${descricaoDoItem(def, registro, t)}`
                    : descricaoDoItem(def, registro, t)
                return (
                  <LinhaDeLista
                    key={String(registro['id'])}
                    {...(def.pessoa ? { avatar: { nome } } : { icone: def.icone })}
                    titulo={nome}
                    descricao={descricao}
                    linhasDaDescricao={3}
                    rotuloAcessivel={[
                      nome,
                      descricao,
                      arquivado ? t(def.arquivo.selo) : null,
                      selo && arquivado ? (temPdf ? t('Tem PDF anexado') : selo) : null,
                    ]
                      .filter(Boolean)
                      .join('. ')}
                    {...(arquivado
                      ? { extra: <Chip texto={t(def.arquivo.selo)} tom="neutro" /> }
                      : {})}
                    aoPressionar={() =>
                      router.push({
                        pathname: '/conteudos/[tipo]/[itemId]',
                        params: { tipo: def.tipo, itemId: String(registro['id']) },
                      })
                    }
                  />
                )
              })}
            </Lista>
          </Cartao>
        </EntradaEmCascata>
      )}
    </>
  )
}
