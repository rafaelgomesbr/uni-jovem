import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import type { Inscricao } from '@/servicos/contratoDosEventos'
import { Aviso } from '@/ui/Aviso'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { BarraDeProgresso } from '@/ui/BarraDeProgresso'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { MenuDeAcoes } from '@/ui/FolhaNaTela'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { voltarOu } from '@/ui/navegacao'
import { Numeros } from '@/ui/Numeros'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { EntradaEmCascata } from '@/ui/primitivasDeMovimento'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'
import { parametro } from '@/utilidades/parametros'

import { usePode } from '../comunidade/permissoes'
import { useEvento } from '../eventos/consultas'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useCancelarInscricao, useInscricoes } from './consultas'
import { SoQuemPodeNoEncontro } from './SoQuemPodeNoEncontro'
import { LinkPublico } from './LinkPublico'
import { NOME_DO_ESTADO_DA_INSCRICAO } from './nomes'
import { VazioComSol } from './VazioComSol'

export type FiltroDeInscricao = 'todas' | 'confirmada' | 'espera' | 'cancelada' | 'presentes'

export function filtrarInscricoes(lista: readonly Inscricao[], filtro: FiltroDeInscricao) {
  if (filtro === 'todas') return [...lista]
  if (filtro === 'presentes') return lista.filter((i) => i.presente)
  return lista.filter((i) => i.estado === filtro)
}

/** Rota `/evento/[eventoId]/inscricoes`: vagas, espera, a lista interna e o link público. */
export function TelaInscricoes() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const eventoId = parametro(useLocalSearchParams<{ eventoId: string }>().eventoId)
  if (!comunidadeAtiva || !eventoId) {
    return (
      <Tela pilha titulo={t('Inscrições')}>
        <SemComunidade oQue="as inscrições" />
      </Tela>
    )
  }
  // O líder do ministério do encontro também vê a lista (ADR 0010).
  return (
    <SoQuemPodeNoEncontro
      comunidadeId={comunidadeAtiva.id}
      eventoId={eventoId}
      recurso="inscricao"
      acao="ler_lista"
      negado={
        <Tela pilha titulo={t('Inscrições')}>
          <Aviso tipo="info" titulo={t('Só quem organiza o encontro vê a lista')}>
            {t(
              'A lista de inscritos tem dados de contato e fica só com a organização e os líderes do ministério do encontro.',
            )}
          </Aviso>
        </Tela>
      }
      carregando={
        <Tela pilha titulo={t('Inscrições')}>
          <Esqueleto rotulo={t('Carregando as inscrições')}>
            <LinhaDeEsqueleto altura={88} />
            <LinhaDeEsqueleto altura={56} />
          </Esqueleto>
        </Tela>
      }
    >
      <Inscricoes comunidadeId={comunidadeAtiva.id} eventoId={eventoId} />
    </SoQuemPodeNoEncontro>
  )
}

/**
 * Inscrições no visual A (D71): o cartão de vagas com o número grande ("12 de 60 vagas"), a barra
 * e a lista de espera; os filtros; e a lista em linhas de 56 pt com a situação em chip (texto e
 * ícone, nunca só cor). Quem organiza abre as opções de uma inscrição com um toque.
 */
function Inscricoes({ comunidadeId, eventoId }: { comunidadeId: string; eventoId: string }) {
  const { t } = useIdioma()
  const pode = usePode()
  const evento = useEvento(comunidadeId, eventoId)
  const lista = useInscricoes(comunidadeId, eventoId)
  const cancelar = useCancelarInscricao(comunidadeId, eventoId)
  const [filtro, setFiltro] = useState<FiltroDeInscricao>('todas')
  const [escolhida, setEscolhida] = useState<Inscricao | null>(null)
  const gerencia = pode('inscricao', 'gerenciar')

  async function pedirCancelamento(i: Inscricao) {
    const ok = await confirmar({
      titulo: t('Cancelar a inscrição de {{nome}}?', { nome: i.nome }),
      mensagem: t('A vaga fica livre; se houver lista de espera, a primeira pessoa da fila sobe.'),
      confirmar: t('Cancelar inscrição'),
      destrutivo: true,
    })
    if (ok)
      cancelar.mutate(i.id, {
        onSuccess: () =>
          mostrarToast({ texto: t('Inscrição de {{nome}} cancelada.', { nome: i.nome }) }),
      })
  }

  const e = evento.data
  return (
    <Tela
      pilha
      titulo={t('Inscrições')}
      {...(e ? { descricao: e.titulo } : {})}
      {...(pode('presenca', 'registrar')
        ? {
            barraDeAcao: (
              <BarraDeAcao>
                <Botao
                  titulo={t('Marcar quem chegou')}
                  tamanho="grande"
                  icone="qr"
                  aoPressionar={() =>
                    router.push({ pathname: '/evento/[eventoId]/checkin', params: { eventoId } })
                  }
                />
              </BarraDeAcao>
            ),
          }
        : {})}
    >
      {lista.isPending ? (
        <Esqueleto rotulo={t('Carregando as inscrições')}>
          <LinhaDeEsqueleto altura={88} />
          <LinhaDeEsqueleto altura={56} />
          <LinhaDeEsqueleto altura={56} />
          <LinhaDeEsqueleto altura={56} />
        </Esqueleto>
      ) : lista.error ? (
        <ErroDaTela
          erro={lista.error}
          titulo={t('Não deu para carregar as inscrições.')}
          aoTentarDeNovo={() => void lista.refetch()}
        />
      ) : (
        <>
          <EntradaEmCascata ordem={1}>
            <Vagas
              confirmadas={lista.data.contagem.confirmadas}
              espera={lista.data.contagem.espera}
              presentes={lista.data.contagem.presentes}
              capacidade={e?.capacidade ?? null}
              listaDeEspera={e?.listaDeEspera ?? false}
            />
          </EntradaEmCascata>
          {/* D112: quem foi convocado não está aqui, e não falta ninguém por isso. */}
          <Texto variante="legenda" cor="textoSuave">
            {t(
              'Inscrito é quem avisou que vem participar. Quem foi convocado para uma função fica em "Quem serve" e não precisa se inscrever.',
            )}
          </Texto>
          <PilulasDeFiltro
            rotulo={t('Mostrar')}
            selecionadas={[filtro]}
            aoMudar={(v) => {
              if (v[0]) setFiltro(v[0])
            }}
            pilulas={[
              { valor: 'todas', rotulo: t('Todas') },
              { valor: 'confirmada', rotulo: t('Confirmadas') },
              { valor: 'espera', rotulo: t('Espera') },
              { valor: 'cancelada', rotulo: t('Canceladas') },
              { valor: 'presentes', rotulo: t('Presentes') },
            ]}
          />
          {cancelar.error ? (
            <AvisoDeFalha erro={cancelar.error} titulo={t('A inscrição não foi cancelada')} />
          ) : null}
          <ListaFiltrada
            inscricoes={filtrarInscricoes(lista.data.inscricoes, filtro)}
            vazioTotal={lista.data.inscricoes.length === 0}
            aoMostrarTodas={() => setFiltro('todas')}
            aoEscolher={gerencia ? setEscolhida : null}
            publica={e?.visibilidade === 'publica'}
            idPublico={e?.idPublico ?? null}
          />
        </>
      )}
      {e && e.visibilidade === 'publica' && e.status === 'publicado' ? (
        <LinkPublico idPublico={e.idPublico} titulo={e.titulo} />
      ) : null}
      <MenuDeAcoes
        aberto={escolhida !== null}
        titulo={escolhida?.nome ?? t('Inscrição')}
        aoFechar={() => setEscolhida(null)}
        acoes={
          escolhida && escolhida.estado !== 'cancelada'
            ? [
                {
                  titulo: t('Cancelar inscrição'),
                  icone: 'cancelar',
                  descricao: t('A vaga fica livre para a fila'),
                  destrutiva: true,
                  aoPressionar: () => void pedirCancelamento(escolhida),
                },
              ]
            : []
        }
      />
    </Tela>
  )
}

/**
 * O cartão das vagas: "12 de 60 vagas" em número grande e a barra. Sem limite de vagas, só a
 * contagem. A lista de espera e os presentes ficam em números ao lado, lidos de uma vez.
 */
function Vagas({
  confirmadas,
  espera,
  presentes,
  capacidade,
  listaDeEspera,
}: {
  confirmadas: number
  espera: number
  presentes: number
  capacidade: number | null
  listaDeEspera: boolean
}) {
  const { t } = useIdioma()
  const cheio = capacidade !== null && confirmadas >= capacidade
  const falado =
    capacidade !== null
      ? t('{{confirmadas}} de {{n}} vaga preenchida', {
          confirmadas,
          n: capacidade,
          plural: '{{confirmadas}} de {{n}} vagas preenchidas',
        })
      : t('{{n}} inscrição confirmada', { n: confirmadas, plural: '{{n}} inscrições confirmadas' })
  return (
    <Cartao
      sobrancelha={t('Vagas')}
      extra={cheio ? <Chip situacao="aguardando" texto={t('Esgotadas')} /> : undefined}
    >
      <View accessible accessibilityLabel={falado} style={{ gap: ESPACO.e8 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            columnGap: ESPACO.e8,
          }}
        >
          <Texto variante="contador" accessibilityRole="text">
            {String(confirmadas)}
          </Texto>
          <Texto variante="tituloItem" accessibilityRole="text">
            {capacidade !== null
              ? t('de {{n}} vaga', { n: capacidade, plural: 'de {{n}} vagas' })
              : confirmadas === 1
                ? t('confirmada')
                : t('confirmadas')}
          </Texto>
        </View>
        {capacidade !== null ? (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <BarraDeProgresso
              fracao={capacidade ? confirmadas / capacidade : 0}
              rotulo={t('Vagas preenchidas: {{confirmadas}} de {{capacidade}}', {
                confirmadas,
                capacidade,
              })}
              cor="primaria"
              trilho="tonal"
            />
          </View>
        ) : null}
      </View>
      <Numeros
        itens={[
          { numero: espera, rotulo: t('na lista de espera') },
          { numero: presentes, rotulo: t('presentes') },
        ]}
      />
      {cheio && !listaDeEspera ? (
        <Texto variante="legenda" cor="textoSuave">
          {t('As vagas acabaram e o encontro não tem lista de espera.')}
        </Texto>
      ) : null}
    </Cartao>
  )
}

function ListaFiltrada({
  inscricoes,
  vazioTotal,
  aoEscolher,
  publica,
  idPublico,
  aoMostrarTodas,
}: {
  inscricoes: Inscricao[]
  vazioTotal: boolean
  aoMostrarTodas: () => void
  aoEscolher: ((i: Inscricao) => void) | null
  publica: boolean
  idPublico: string | null
}) {
  const { t } = useIdioma()
  if (inscricoes.length === 0) {
    return vazioTotal ? (
      <VazioComSol
        titulo={t('Ninguém se inscreveu ainda.')}
        descricao={
          publica && idPublico
            ? t('Compartilhe o link da página pública, logo abaixo, para receber inscrições.')
            : t('Membros se inscrevem pelo app, na página do encontro.')
        }
        acao={{ titulo: t('Voltar para o encontro'), aoPressionar: () => voltarOu('/agenda') }}
      />
    ) : (
      <Cartao>
        <Texto variante="tituloItem">{t('Ninguém nesta situação.')}</Texto>
        <Texto variante="corpo" cor="textoSuave">
          {t('Escolha outra opção em Mostrar.')}
        </Texto>
        <View style={{ flexDirection: 'row' }}>
          <Botao
            titulo={t('Mostrar todas')}
            variante="secundario"
            tamanho="medio"
            aoPressionar={aoMostrarTodas}
          />
        </View>
      </Cartao>
    )
  }
  return (
    <Cartao lista>
      <Lista>
        {inscricoes.map((i) => {
          const contato = [i.telefone, i.email].filter(Boolean).join(' · ')
          const origem = i.origem === 'membro' ? t('Membro') : t('Página pública')
          const descricao = [origem, contato].filter(Boolean).join(' · ')
          const podeCancelar = !!aoEscolher && i.estado !== 'cancelada'
          return (
            <LinhaDeLista
              key={i.id}
              avatar={{ nome: i.nome }}
              titulo={i.nome}
              descricao={descricao}
              extra={
                <View style={{ alignItems: 'flex-end', gap: ESPACO.e4 }}>
                  <Chip
                    {...(i.estado === 'confirmada'
                      ? { situacao: 'aceitou' as const }
                      : i.estado === 'espera'
                        ? { situacao: 'aguardando' as const }
                        : { tom: 'neutro' as const })}
                    texto={t(NOME_DO_ESTADO_DA_INSCRICAO[i.estado])}
                  />
                  {i.presente ? <Chip situacao="aceitou" texto={t('Presente')} /> : null}
                </View>
              }
              {...(podeCancelar
                ? {
                    semSeta: true,
                    rotuloAcessivel: i.presente
                      ? t('{{nome}}. {{estado}}, presente. {{descricao}}. Abrir opções', {
                          nome: i.nome,
                          estado: t(NOME_DO_ESTADO_DA_INSCRICAO[i.estado]),
                          descricao,
                        })
                      : t('{{nome}}. {{estado}}. {{descricao}}. Abrir opções', {
                          nome: i.nome,
                          estado: t(NOME_DO_ESTADO_DA_INSCRICAO[i.estado]),
                          descricao,
                        }),
                    aoPressionar: () => aoEscolher(i),
                  }
                : {})}
            />
          )
        })}
      </Lista>
    </Cartao>
  )
}
