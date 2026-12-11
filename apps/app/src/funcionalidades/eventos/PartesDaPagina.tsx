import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import type { DetalheDoEvento } from '@/servicos/contratoDosEventos'
import { Aviso } from '@/ui/Aviso'
import { Cartao } from '@/ui/Cartao'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'

import { usePodePeloPapel } from '../comunidade/permissoes'
import { MinhaInscricao } from '../inscricoes/MinhaInscricao'
import { pedeInscricao } from './regras'
import { SecaoAnexos, SecaoChecklist, SecaoNotas } from './SecaoChecklist'
import { SecaoMateriais, SecaoTarefas } from './SecaoTarefas'

/** O aviso de encontro cancelado ou adiado, com o motivo (vale para todos). */
export function AvisoDeStatus({ evento }: { evento: DetalheDoEvento }) {
  const { t } = useIdioma()
  if (evento.status !== 'cancelado' && evento.status !== 'adiado') return null
  return (
    <Aviso
      tipo="alerta"
      titulo={evento.status === 'cancelado' ? t('Encontro cancelado') : t('Encontro adiado')}
    >
      {evento.motivoStatus
        ? t('Motivo: {{motivo}}', { motivo: evento.motivoStatus })
        : t('Sem motivo informado.')}
    </Aviso>
  )
}

/** A inscrição da própria pessoa: o cartão com o QR ou o "Inscrever-me", mais as vagas. */
export function InscricaoDoMembro({
  evento,
  comunidadeId,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
}) {
  const { t } = useIdioma()
  // Só o papel: com a comunidade só para consulta, a inscrição (e o QR) continua à vista (ADR 0011).
  const pode = usePodePeloPapel()
  if (!pode('inscricao', 'inscrever_se', { proprio: true })) return null
  if (evento.status !== 'publicado' || !pedeInscricao(evento)) return null
  const vagas = [
    evento.capacidade
      ? t('{{n}} vaga', { n: evento.capacidade, plural: '{{n}} vagas' })
      : t('Sem limite de vagas'),
    evento.capacidade && evento.listaDeEspera ? t('lista de espera') : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <Secao titulo={t('Inscrição')}>
      <Cartao>
        <Texto variante="meta" cor="textoSuave">
          {t('Inscrição: {{vagas}}', { vagas })}
        </Texto>
        <MinhaInscricao evento={evento} comunidadeId={comunidadeId} secundario />
      </Cartao>
    </Secao>
  )
}

/** "Sobre o encontro": a descrição e as informações úteis. */
export function SobreOEncontro({ evento }: { evento: DetalheDoEvento }) {
  const { t } = useIdioma()
  if (!evento.descricao && !evento.informacoesUteis) return null
  return (
    <Secao titulo={t('Sobre o encontro')}>
      <Cartao>
        {evento.descricao ? <Texto variante="leitura">{evento.descricao}</Texto> : null}
        {evento.informacoesUteis ? (
          <>
            {evento.descricao ? (
              <Texto variante="sobrancelha" style={{ marginTop: ESPACO.e4 }}>
                {t('Informações úteis')}
              </Texto>
            ) : null}
            <Texto variante="leitura">{evento.informacoesUteis}</Texto>
          </>
        ) : null}
      </Cartao>
    </Secao>
  )
}

/** Há tarefas, materiais, checklist ou anexos a mostrar? */
export function temPreparacao(evento: DetalheDoEvento): boolean {
  return (
    evento.tarefas.length +
      evento.materiais.length +
      evento.checklist.length +
      evento.anexos.length >
    0
  )
}

/** "Preparação" (só se tiver algo, ou para quem organiza): tarefas, materiais, checklist, notas e anexos. */
export function Preparacao({
  evento,
  comunidadeId,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
}) {
  return (
    <View style={{ gap: ESPACO.e16 }}>
      <SecaoTarefas evento={evento} comunidadeId={comunidadeId} />
      <SecaoMateriais evento={evento} comunidadeId={comunidadeId} />
      <SecaoChecklist evento={evento} comunidadeId={comunidadeId} />
      <SecaoNotas evento={evento} comunidadeId={comunidadeId} />
      <SecaoAnexos evento={evento} comunidadeId={comunidadeId} />
    </View>
  )
}
