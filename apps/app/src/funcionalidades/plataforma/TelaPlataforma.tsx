import type { Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { CampoDeBusca } from '@/ui/Campo'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { formatarData } from '@/utilidades/formatos'

import {
  CHIP_DO_ESTADO_DA_COMUNIDADE,
  NOME_CURTO_DO_ESTADO_DA_COMUNIDADE,
} from '../comunidade/nomes'
import {
  useListaDaPlataforma,
  type ComunidadeNaPlataforma,
  type FiltroDaPlataforma,
} from './consultas'
import { VazioComSol } from '../entrada/VazioComSol'
import {
  ENTRADA_DO_PAINEL_DE_ASSINATURAS,
  ROTA_DO_PAINEL_DE_ASSINATURAS,
  TITULO_DO_PAINEL_DE_ASSINATURAS,
} from './assinaturas'
import { ROTA_DOS_PEDIDOS_DE_ACESSO, TITULO_DOS_PEDIDOS_DE_ACESSO } from './pedidosDeAcesso'
import { exigeProvaDeSegundoFator, ProvaDeSegundoFator } from './ProvaDeSegundoFator'

/** Espera de digitação antes de buscar na API. */
const ESPERA_DA_BUSCA_MS = 400

const FILTROS = [
  { valor: 'nova' as const, rotulo: paraTraduzir('Novas') },
  { valor: 'verificada' as const, rotulo: paraTraduzir('Verificadas') },
  { valor: 'todas' as const, rotulo: paraTraduzir('Todas') },
]

/** O texto que a pessoa digitou, só depois de uma pausa (sincroniza com um temporizador). */
function useValorComPausa(valor: string, ms: number): string {
  const [atrasado, setAtrasado] = useState(valor)
  useEffect(() => {
    const t = setTimeout(() => setAtrasado(valor), ms)
    return () => clearTimeout(t)
  }, [valor, ms])
  return atrasado
}

/**
 * Plataforma do Criador (3.6.3 e ADR 0007): as pílulas "Novas",
 * "Verificadas" e "Todas", a busca por nome ou cidade, a lista paginada e o
 * "+" no cabeçalho para criar. Cada linha: nome, cidade, quem criou, pessoas,
 * denúncias abertas e a data. Quando a API pede a prova do segundo fator, o
 * destaque é o pedido do código.
 */
export function TelaPlataforma() {
  const { conta } = useSessao()
  const { t, idioma } = useIdioma()
  const [filtro, setFiltro] = useState<FiltroDaPlataforma>('nova')
  const [busca, setBusca] = useState('')
  const termo = useValorComPausa(busca.trim(), ESPERA_DA_BUSCA_MS)
  const lista = useListaDaPlataforma(filtro, termo)

  if (!conta?.criador) {
    return (
      <Tela pilha titulo={t('Plataforma')}>
        <EstadoVazio
          icone="seguranca"
          titulo={t('Área do Criador')}
          descricao={t('Só quem criou a plataforma acessa esta área.')}
          acao={{ titulo: t('Voltar para o início'), aoPressionar: () => router.replace('/') }}
        />
      </Tela>
    )
  }

  const comunidades = lista.data?.pages.flatMap((p) => p.comunidades) ?? []
  return (
    <Tela
      pilha
      titulo={t('Plataforma')}
      descricao={t('Ações aqui ficam registradas na auditoria')}
      acoes={
        <BotaoIcone
          icone="adicionar"
          rotulo={t('Criar comunidade')}
          circular
          aoPressionar={() => router.push('/plataforma/nova')}
        />
      }
    >
      <PilulasDeFiltro
        rotulo={t('Mostrar comunidades')}
        pilulas={FILTROS.map((f) => ({ ...f, rotulo: t(f.rotulo) }))}
        selecionadas={[filtro]}
        aoMudar={([v]) => {
          if (v) setFiltro(v)
        }}
        sangrar
      />
      <CampoDeBusca rotulo={t('Buscar por nome ou cidade')} valor={busca} aoMudar={setBusca} />

      {exigeProvaDeSegundoFator(lista.error) ? (
        <ProvaDeSegundoFator
          motivo={t('Para ver as comunidades da plataforma')}
          aoConfirmar={() => void lista.refetch()}
        />
      ) : lista.isPending ? (
        <Esqueleto rotulo={t('Carregando as comunidades')}>
          <CartaoDeEsqueleto />
          <CartaoDeEsqueleto />
        </Esqueleto>
      ) : lista.error && comunidades.length === 0 ? (
        <ErroDaTela
          erro={lista.error}
          titulo={t('As comunidades não abriram')}
          aoTentarDeNovo={() => void lista.refetch()}
        />
      ) : comunidades.length === 0 ? (
        <Vazio filtro={filtro} buscando={termo.length > 0} aoLimpar={() => setBusca('')} />
      ) : (
        <Secao titulo={t('Comunidades')}>
          <CartaoDeVidro lista>
            <Lista>{comunidades.map((c) => linhaDaComunidade(c, t, idioma))}</Lista>
          </CartaoDeVidro>
          {lista.isFetchNextPageError ? (
            <AvisoDeFalha erro={lista.error} titulo={t('As próximas não carregaram')} />
          ) : null}
          {lista.hasNextPage ? (
            <View style={{ marginTop: ESPACO.e12 }}>
              <Botao
                titulo={t('Mostrar mais')}
                variante="secundario"
                larguraTotal
                carregando={lista.isFetchingNextPage}
                aoPressionar={() => void lista.fetchNextPage()}
              />
            </View>
          ) : null}
        </Secao>
      )}

      {/* ADR 0013: as igrejas que pediram o app, pelo site e pelo app. */}
      <Secao titulo={t(TITULO_DOS_PEDIDOS_DE_ACESSO)}>
        <CartaoDeVidro lista>
          <LinhaDeLista
            icone="pessoas"
            titulo={t('Ver os pedidos de acesso')}
            descricao={t('Igrejas que pediram o app, com o contato de quem pediu')}
            aoPressionar={() => router.push(ROTA_DOS_PEDIDOS_DE_ACESSO)}
          />
        </CartaoDeVidro>
      </Secao>

      {/* ADR 0011: a situação da assinatura de cada igreja (painel interno, sem valores). */}
      <Secao titulo={t(TITULO_DO_PAINEL_DE_ASSINATURAS)}>
        <CartaoDeVidro lista>
          <LinhaDeLista
            icone="documento"
            titulo={t(ENTRADA_DO_PAINEL_DE_ASSINATURAS)}
            descricao={t('Situação, isenção, piloto, plano e ciclo de cada igreja')}
            aoPressionar={() => router.push(ROTA_DO_PAINEL_DE_ASSINATURAS)}
          />
        </CartaoDeVidro>
      </Secao>

      <Secao titulo={t('Propriedade')}>
        <CartaoDeVidro lista>
          <LinhaDeLista
            icone="chave"
            titulo={t('Transferir a propriedade')}
            descricao={t('Passar o papel de Criador para outra conta, com espera de 72 horas')}
            aoPressionar={() => router.push('/plataforma/transferencia')}
          />
        </CartaoDeVidro>
      </Secao>
    </Tela>
  )
}

function Vazio({
  filtro,
  buscando,
  aoLimpar,
}: {
  filtro: FiltroDaPlataforma
  buscando: boolean
  aoLimpar: () => void
}) {
  const { t } = useIdioma()
  if (buscando) {
    return (
      <VazioComSol
        titulo={t('Nenhuma comunidade com esse nome')}
        descricao={t('Confira a grafia ou busque pela cidade.')}
        acao={{ titulo: t('Limpar a busca'), variante: 'secundario', aoPressionar: aoLimpar }}
      />
    )
  }
  if (filtro === 'nova') {
    return (
      <VazioComSol
        pose="pleno"
        titulo={t('Nenhuma comunidade esperando verificação')}
        descricao={t('Quando alguém criar uma comunidade, ela aparece aqui até você verificar.')}
        acao={{
          titulo: t('Criar comunidade'),
          variante: 'secundario',
          aoPressionar: () => router.push('/plataforma/nova'),
        }}
      />
    )
  }
  return (
    <VazioComSol
      titulo={
        filtro === 'verificada' ? t('Nenhuma comunidade verificada') : t('Nenhuma comunidade ainda')
      }
      descricao={t(
        'Crie uma comunidade e entre como administrador, ou mande o convite para quem vai cuidar dela.',
      )}
      acao={{ titulo: t('Criar comunidade'), aoPressionar: () => router.push('/plataforma/nova') }}
    />
  )
}

/**
 * Comunidade: avatar na cor dela, nome, "cidade · pessoas · criada em" e
 * quem criou; à direita, os chips (Verificada, denúncias, situação).
 */
function linhaDaComunidade(c: ComunidadeNaPlataforma, t: Traduzir, idioma: Idioma) {
  const estado = t(NOME_CURTO_DO_ESTADO_DA_COMUNIDADE[c.estado])
  const ativa = c.estado === 'ativa'
  const verificada = c.verificacao === 'verificada'
  const abertas = c.denunciasAbertas ?? 0
  const denuncias = t('{{n}} denúncia', { n: abertas, plural: '{{n}} denúncias' })
  const primeira = [
    c.cidade,
    t('{{n}} pessoa', { n: c.membrosAtivos, plural: '{{n}} pessoas' }),
    c.criadoEm ? t('criada em {{data}}', { data: formatarData(c.criadoEm, idioma) }) : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const quem = c.criador
    ? c.criador.email
      ? t('Por {{nome}} ({{email}})', { nome: c.criador.nome, email: c.criador.email })
      : t('Por {{nome}}', { nome: c.criador.nome })
    : null
  const descricao = quem ? `${primeira}\n${quem}` : primeira
  const falado = [
    `${c.nome}. ${descricao.replace('\n', '. ')}.`,
    verificada ? t('Verificada.') : c.verificacao === 'nova' ? t('Nova.') : null,
    abertas
      ? t('{{n}} denúncia aberta.', { n: abertas, plural: '{{n}} denúncias abertas.' })
      : null,
    ativa ? null : `${estado}.`,
    t('Abrir'),
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <LinhaDeLista
      key={c.id}
      avatar={{ nome: c.nome, cor: c.cor }}
      titulo={c.nome}
      descricao={descricao}
      linhasDaDescricao={3}
      extra={
        <View style={{ alignItems: 'flex-end', gap: ESPACO.e4 }}>
          {verificada ? <Chip texto={t('Verificada')} tom="sucesso" icone="confirmado" /> : null}
          {c.verificacao === 'nova' ? <Chip texto={t('Nova')} tom="neutro" /> : null}
          {abertas > 0 ? <Chip texto={denuncias} tom="alerta" icone="denuncia" /> : null}
          {c.adminsAtivos === 0 ? <Chip texto={t('Sem admin')} tom="alerta" /> : null}
          {ativa ? null : <Chip texto={estado} tom={CHIP_DO_ESTADO_DA_COMUNIDADE[c.estado].tom} />}
        </View>
      }
      rotuloAcessivel={falado}
      aoPressionar={() =>
        router.push({ pathname: '/plataforma/[comunidadeId]', params: { comunidadeId: c.id } })
      }
    />
  )
}
