import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { falarQuando, formatarDuracao, formatarHora, formatarQuando } from '@/utilidades/datas'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'

import { NoEncontro, usePode } from '../comunidade/permissoes'
import { funcaoNoIdioma } from '../eventos/funcaoNoIdioma'
import { NOME_DO_STATUS, TOM_DO_STATUS } from '../eventos/nomes'
import { podeIrAoVivo } from '../eventos/regras'
import { SecaoChecklist } from '../eventos/SecaoChecklist'
import { SecaoMateriais, SecaoTarefas } from '../eventos/SecaoTarefas'
import { pedeInscricao } from '../eventos/regras'
import { MinhaInscricao } from '../inscricoes/MinhaInscricao'
import { CartaoOfflineDoEvento } from './CartaoOfflineDoEvento'
import { horaNoAparelho } from './formatos'
import { MENSAGEM_EXIGE_CONEXAO } from './mensagens'
import { useOffline } from './ProvedorOffline'
import type { PacoteGuardado } from './tipos'
import { permissaoDoPacote, vistaDoPacote, type ModoLocal } from './vistaLocal'

/**
 * O evento sem conexão, a partir da cópia preparada neste aparelho. Mostra o
 * que dá para fazer sem internet e deixa desabilitado, com explicação, o que
 * exige conexão (editar, escalar, mudar o status). Tudo dentro do encontro
 * (`NoEncontro`): o líder do ministério dele conduz o ao vivo e marca o item
 * de outra pessoa, como quem organiza (ADR 0010).
 */
export function DetalheLocalDoEvento({
  comunidadeId,
  guardado,
}: {
  comunidadeId: string
  guardado: PacoteGuardado
}) {
  return (
    <NoEncontro evento={permissaoDoPacote(guardado.pacote)}>
      <ConteudoLocal comunidadeId={comunidadeId} guardado={guardado} />
    </NoEncontro>
  )
}

function ConteudoLocal({
  comunidadeId,
  guardado,
}: {
  comunidadeId: string
  guardado: PacoteGuardado
}) {
  const { t } = useIdioma()
  const offline = useOffline()
  const pode = usePode()
  const { evento, pendentes } = vistaDoPacote(guardado.pacote, offline.operacoes)
  const local: ModoLocal = { eu: guardado.pacote.vinculoId, pendentes }
  const params = { eventoId: evento.id }
  const conduz = pode('ao_vivo', 'conduzir')

  return (
    <>
      <CabecalhoLocal evento={evento} />
      <Aviso tipo="alerta" titulo={t('Sem conexão: cópia deste aparelho')}>
        {t(
          'Esta é a cópia baixada do encontro (atualizada às {{hora}}). Marcar tarefas, checklists e presença funciona e vai para o servidor quando a internet voltar. Editar, escalar e mudar o status exigem conexão.',
          { hora: horaNoAparelho(guardado.baixadoEm) },
        )}
      </Aviso>
      <CartaoDeVidro sobrancelha={t('No dia')}>
        <View style={{ gap: ESPACO.e8 }}>
          <Botao
            titulo={
              conduz ? t('Conduzir ao vivo (só neste aparelho)') : t('Ver o andamento guardado')
            }
            icone="aoVivo"
            variante="secundario"
            larguraTotal
            desabilitado={!podeIrAoVivo(evento.status)}
            motivo={t('O ao vivo fica disponível quando o encontro for publicado.')}
            aoPressionar={() => router.push({ pathname: '/evento/[eventoId]/ao-vivo', params })}
          />
          {pode('presenca', 'registrar') && guardado.pacote.checkin ? (
            <Botao
              titulo={t('Check-in de presença')}
              icone="qr"
              variante="secundario"
              larguraTotal
              aoPressionar={() => router.push({ pathname: '/evento/[eventoId]/checkin', params })}
            />
          ) : null}
          {pode('evento', 'editar') ? (
            <Botao
              titulo={t('Editar o encontro')}
              icone="editar"
              variante="secundario"
              larguraTotal
              desabilitado
              motivo={t(MENSAGEM_EXIGE_CONEXAO)}
              aoPressionar={() => undefined}
            />
          ) : null}
        </View>
        {pedeInscricao(evento) ? (
          <MinhaInscricao evento={evento} comunidadeId={comunidadeId} />
        ) : null}
      </CartaoDeVidro>
      <ProgramacaoLocal evento={evento} />
      <SecaoTarefas evento={evento} comunidadeId={comunidadeId} local={local} />
      <SecaoMateriais evento={evento} comunidadeId={comunidadeId} local={local} />
      <SecaoChecklist evento={evento} comunidadeId={comunidadeId} local={local} />
      <CartaoOfflineDoEvento eventoId={evento.id} titulo={evento.titulo} />
    </>
  )
}

/** Título da programação (a moldura sem rede não tem cabeçalho próprio), chips e quando e onde. */
function CabecalhoLocal({ evento }: { evento: DetalheDoEvento }) {
  const { t, idioma } = useIdioma()
  const tom = TOM_DO_STATUS[evento.status]
  return (
    <>
      <View style={{ gap: ESPACO.e8 }}>
        <Texto variante="tituloTela">{evento.titulo}</Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
          {tom ? <Chip texto={t(NOME_DO_STATUS[evento.status])} tom={tom} /> : null}
          <Chip texto={t('Neste aparelho')} tom="neutro" icone="guardadoNoAparelho" />
        </View>
        {evento.motivoStatus ? (
          <Texto variante="corpo" cor="textoSuave">
            {t('Motivo: {{motivo}}', { motivo: evento.motivoStatus })}
          </Texto>
        ) : null}
      </View>
      <CartaoDeVidro lista>
        <Lista>
          <LinhaDeLista
            icone="relogio"
            titulo={formatarQuando(evento.inicio, evento.fuso, idioma)}
            descricao={t('Duração prevista: {{duracao}} · {{categoria}}', {
              duracao: formatarDuracao(evento.duracaoMin),
              categoria: evento.categoria,
            })}
            rotuloAcessivel={t(
              '{{quando}}. Duração prevista: {{duracao}}. Categoria: {{categoria}}',
              {
                quando: falarQuando(evento.inicio, evento.fuso, idioma),
                duracao: formatarDuracao(evento.duracaoMin),
                categoria: evento.categoria,
              },
            )}
          />
          <LinhaDeLista
            icone="local"
            titulo={evento.local?.nome ?? t('Local a definir')}
            {...(evento.local
              ? {
                  descricao:
                    [
                      evento.local.tipo === 'interno' ? t('Local interno') : evento.local.endereco,
                      evento.local.referencia,
                    ]
                      .filter(Boolean)
                      .join(' · ') || undefined,
                }
              : {})}
          />
        </Lista>
      </CartaoDeVidro>
      {evento.descricao ? (
        <CartaoDeVidro>
          <Texto variante="leitura">{evento.descricao}</Texto>
        </CartaoDeVidro>
      ) : null}
      {evento.informacoesUteis ? (
        <CartaoDeVidro sobrancelha={t('Informações úteis')}>
          <Texto variante="leitura">{evento.informacoesUteis}</Texto>
        </CartaoDeVidro>
      ) : null}
    </>
  )
}

function ProgramacaoLocal({ evento }: { evento: DetalheDoEvento }) {
  const { t, idioma } = useIdioma()
  const geral = evento.atribuicoes.filter((a) => a.etapaId === null)
  return (
    <>
      <Secao titulo={t('Roteiro')}>
        {evento.etapas.length === 0 ? (
          <Texto variante="corpo" cor="textoSuave">
            {t('Nenhuma etapa cadastrada.')}
          </Texto>
        ) : (
          <CartaoDeVidro lista>
            <Lista>
              {evento.etapas.map((e) => {
                const equipe = evento.atribuicoes
                  .filter((a) => a.etapaId === e.id)
                  .map((a) => `${a.nome} (${funcaoNoIdioma(a.funcao, idioma)})`)
                return (
                  <LinhaDeLista
                    key={e.id}
                    titulo={e.titulo}
                    valor={formatarHora(e.inicioPrevisto, evento.fuso)}
                    descricao={[
                      formatarDuracao(e.duracaoMin),
                      equipe.length
                        ? t('Escala: {{pessoas}}', { pessoas: equipe.join(', ') })
                        : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  />
                )
              })}
            </Lista>
          </CartaoDeVidro>
        )}
      </Secao>
      {geral.length ? (
        <Secao titulo={t('Escala do encontro todo')}>
          <CartaoDeVidro lista>
            <Lista>
              {geral.map((a) => (
                <LinhaDeLista
                  key={a.id}
                  avatar={{ nome: a.nome }}
                  titulo={a.nome}
                  descricao={funcaoNoIdioma(a.funcao, idioma)}
                />
              ))}
            </Lista>
          </CartaoDeVidro>
        </Secao>
      ) : null}
    </>
  )
}
