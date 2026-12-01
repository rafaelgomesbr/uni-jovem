import { ESPACO } from '@uj/tokens'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import {
  STATUS_DA_SUGESTAO,
  type StatusDaSugestao,
  type Sugestao,
} from '@/servicos/contratoDosModulos'
import { mensagemDoErro, SemConexao } from '@/servicos/erros'
import { confirmar } from '@/utilidades/confirmar'
import { formatarData } from '@/utilidades/formatos'
import { parametro } from '@/utilidades/parametros'
import { Aviso } from '@/ui/Aviso'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { voltar } from '@/ui/CabecalhoDeTela'
import { Campo } from '@/ui/Campo'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { LinhaDeLista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Segmentos } from '@/ui/Segmentos'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { voltarOu } from '@/ui/navegacao'

import { usePode } from '../comunidade/permissoes'
import { BotaoDenunciar } from '../denuncias/BotaoDenunciar'
import { SemComunidade } from '../navegacao/SemComunidade'
import {
  NOME_DO_STATUS,
  TOM_DO_STATUS,
  useExcluirSugestao,
  useModerarSugestao,
  useSugestao,
} from './consultas'

/** Rota `/sugestoes/[sugestaoId]`: ler; organizador para cima também modera. */
export function TelaSugestao() {
  const sugestaoId = parametro(useLocalSearchParams<{ sugestaoId: string }>().sugestaoId)
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  if (!comunidadeAtiva || !sugestaoId) {
    return (
      <Tela pilha titulo={t('Sugestão')}>
        {comunidadeAtiva ? null : <SemComunidade oQue={t('a sugestão')} />}
      </Tela>
    )
  }
  return <Detalhe comunidadeId={comunidadeAtiva.id} sugestaoId={sugestaoId} />
}

function Detalhe({ comunidadeId, sugestaoId }: { comunidadeId: string; sugestaoId: string }) {
  const { t } = useIdioma()
  const pode = usePode()
  const sugestao = useSugestao(comunidadeId, sugestaoId)
  if (sugestao.isPending) {
    return (
      <Tela pilha titulo={t('Sugestão')}>
        <Esqueleto rotulo={t('Carregando a sugestão')}>
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      </Tela>
    )
  }
  if (sugestao.error) {
    return (
      <Tela pilha titulo={t('Sugestão')}>
        <EstadoVazio
          icone={sugestao.error instanceof SemConexao ? 'semConexao' : 'erro'}
          titulo={t('Não deu para abrir a sugestão')}
          descricao={mensagemDoErro(sugestao.error)}
          acao={{ titulo: t('Tentar de novo'), aoPressionar: () => void sugestao.refetch() }}
        />
      </Tela>
    )
  }
  const s = sugestao.data
  return pode('sugestao', 'moderar') ? (
    <Moderacao key={s.versao} comunidadeId={comunidadeId} sugestao={s} />
  ) : (
    <Tela pilha titulo={s.titulo}>
      <Leitura sugestao={s} />
      {!s.minha ? (
        <BotaoDenunciar
          comunidadeId={comunidadeId}
          recursoTipo="sugestao"
          recursoId={s.id}
          descricao={t('a sugestão "{{titulo}}"', { titulo: s.titulo })}
          // Bloquear quem enviou uma sugestão anônima revelaria a autoria.
          podeBloquear={!s.anonima}
          // Depois de bloquear, o conteúdo some: a tela volta.
          aoBloquear={voltar}
        />
      ) : null}
    </Tela>
  )
}

/** Situação, quem enviou e quando, o texto em `leitura` e a resposta da organização. */
function Leitura({ sugestao: s }: { sugestao: Sugestao }) {
  const { t, idioma } = useIdioma()
  const data = formatarData(s.criadoEm, idioma)
  return (
    <>
      <View style={{ gap: ESPACO.e8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
          <Chip texto={t(NOME_DO_STATUS[s.status])} tom={TOM_DO_STATUS[s.status]} />
          {s.anonima ? <Chip texto={t('Anônima')} tom="neutro" /> : null}
        </View>
        <Texto variante="meta" cor="textoSuave">
          {s.minha
            ? t('Sua sugestão em {{data}}', { data })
            : s.anonima
              ? t('Enviada sem nome em {{data}}', { data })
              : t('De {{nome}} em {{data}}', { nome: s.autorNome ?? t('uma pessoa'), data })}
        </Texto>
      </View>
      <CartaoDeVidro>
        <Texto variante="leitura" selectable>
          {s.texto}
        </Texto>
      </CartaoDeVidro>
      <CartaoDeVidro sobrancelha={t('Resposta da organização')}>
        {s.resposta ? (
          <>
            <Texto variante="leitura" selectable>
              {s.resposta}
            </Texto>
            <Texto variante="meta" cor="textoSuave">
              {[s.respondidaPorNome, s.respondidaEm ? formatarData(s.respondidaEm, idioma) : null]
                .filter(Boolean)
                .join(' · ')}
            </Texto>
          </>
        ) : (
          <Texto variante="corpo" cor="textoSuave">
            {t('Ainda sem resposta. Quando a organização responder, aparece aqui.')}
          </Texto>
        )}
      </CartaoDeVidro>
    </>
  )
}

/**
 * Moderação (3.7.2): segmentos de situação, o campo de resposta e "Salvar"
 * no cabeçalho (fica também no cabeçalho compacto, ao rolar); excluir fica isolado numa linha
 * destrutiva, com confirmação nativa.
 */
function Moderacao({ comunidadeId, sugestao }: { comunidadeId: string; sugestao: Sugestao }) {
  const { t } = useIdioma()
  const [status, setStatus] = useState<StatusDaSugestao>(sugestao.status)
  const [resposta, setResposta] = useState(sugestao.resposta ?? '')
  const moderar = useModerarSugestao(comunidadeId)
  const excluir = useExcluirSugestao(comunidadeId)
  const mudou = status !== sugestao.status || resposta.trim() !== (sugestao.resposta ?? '')

  async function pedirExclusao() {
    const ok = await confirmar({
      titulo: t('Excluir esta sugestão?'),
      mensagem: t('Ela some para quem enviou e para a organização. Não dá para desfazer.'),
      confirmar: t('Excluir sugestão'),
      destrutivo: true,
    })
    if (ok) excluir.mutate(sugestao.id, { onSuccess: () => voltarOu('/sugestoes') })
  }

  return (
    <Tela
      pilha
      titulo={sugestao.titulo}
      acao={
        <BotaoDoCabecalho
          titulo={t('Salvar')}
          rotuloAcessivel={t('Salvar situação e resposta')}
          desabilitado={!mudou}
          motivo={t('Mude o status ou a resposta para salvar.')}
          carregando={moderar.isPending}
          aoPressionar={() =>
            moderar.mutate(
              {
                id: sugestao.id,
                status,
                resposta: resposta.trim() || null,
                versao: sugestao.versao,
              },
              { onSuccess: () => mostrarToast({ texto: t('Resposta salva') }) },
            )
          }
        />
      }
    >
      <Leitura sugestao={sugestao} />
      <Secao titulo={t('Responder à ideia')}>
        <Segmentos
          rotulo={t('Situação')}
          valor={status}
          aoMudar={setStatus}
          segmentos={STATUS_DA_SUGESTAO.map((v) => ({ valor: v, rotulo: t(NOME_DO_STATUS[v]) }))}
        />
        <CartaoDeVidro opaco>
          <Campo
            rotulo={t('Resposta (quem sugeriu lê)')}
            value={resposta}
            onChangeText={setResposta}
            multiline
            maxLength={2000}
            mostrarContador
            ajuda={t('Deixe em branco para não responder agora.')}
          />
        </CartaoDeVidro>
        {moderar.error ? (
          <Aviso tipo="erro" titulo={t('Não deu para salvar a moderação')} anunciar>
            {mensagemDoErro(moderar.error)}
          </Aviso>
        ) : null}
      </Secao>
      {excluir.error ? (
        <Aviso tipo="erro" titulo={t('Não deu para excluir')} anunciar>
          {mensagemDoErro(excluir.error)}
        </Aviso>
      ) : null}
      <CartaoDeVidro lista opaco>
        <LinhaDeLista
          icone="excluir"
          titulo={t('Excluir sugestão')}
          descricao={t('Some para quem enviou e para a organização.')}
          rotuloAcessivel={t('Excluir sugestão')}
          dica={t('Some para quem enviou e para a organização. Pede confirmação.')}
          destrutivo
          aoPressionar={excluir.isPending ? undefined : () => void pedirExclusao()}
        />
      </CartaoDeVidro>
      {!sugestao.minha ? (
        <BotaoDenunciar
          comunidadeId={comunidadeId}
          recursoTipo="sugestao"
          recursoId={sugestao.id}
          descricao={t('a sugestão "{{titulo}}"', { titulo: sugestao.titulo })}
          podeBloquear={!sugestao.anonima}
          aoBloquear={voltar}
        />
      ) : null}
    </Tela>
  )
}
