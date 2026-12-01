import { useMutation } from '@tanstack/react-query'
import { BORDA, ESPACO } from '@uj/tokens'
import { Fragment, useState } from 'react'
import { Platform, View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import {
  TIPOS_DE_EXPORTACAO,
  type Exportacao,
  type TipoDeExportacao,
} from '@/servicos/contratoDosModulos'
import { mensagemDoErro, SemConexao } from '@/servicos/erros'
import { confirmar } from '@/utilidades/confirmar'
import { hojeNoFuso } from '@/utilidades/datas'
import { formatarData, formatarDataEHora } from '@/utilidades/formatos'
import { salvarArquivo } from '@/utilidades/salvarArquivo'
import { Aviso } from '@/ui/Aviso'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { CaixaDeMarcar } from '@/ui/CaixaDeMarcar'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { usePode } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import {
  baixarCsv,
  tokenDe,
  useExcluirExportacao,
  useExportacoes,
  useGerarExportacao,
  useTokensDeExportacao,
} from './consultas'
import { periodoDosUltimos, SeletorDePeriodo, type Periodo } from './SeletorDePeriodo'

export const NOME_DA_EXPORTACAO: Readonly<Record<TipoDeExportacao, string>> = {
  presenca: paraTraduzir('Presença'),
  inscricoes: paraTraduzir('Inscrições'),
  escalas: paraTraduzir('Convocações'),
  membros: paraTraduzir('Membros'),
}

const DESCRICAO: Readonly<Record<TipoDeExportacao, string>> = {
  presenca: paraTraduzir('Quem esteve em cada encontro do período.'),
  inscricoes: paraTraduzir('Inscrições por encontro, com situação e presença.'),
  escalas: paraTraduzir('Quem foi convocado, a situação e as substituições.'),
  membros: paraTraduzir('Pessoas da comunidade, papel e desde quando participam.'),
}

const TITULO = paraTraduzir('Exportar CSV')

/**
 * Rota `/relatorios/exportacoes` (3.7.5): o tipo de arquivo numa lista de
 * opções, o período, o aviso de que o arquivo expira em 24 h, "Gerar" no
 * cabeçalho e as exportações recentes num cartão.
 */
export function TelaExportacoes() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const pode = usePode()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <SemComunidade oQue={t('as exportações')} />
      </Tela>
    )
  }
  if (!pode('exportacao', 'sem_contatos')) {
    return (
      <Tela pilha titulo={t(TITULO)}>
        <Aviso tipo="alerta" titulo={t('Exportação é da organização')}>
          {t('Só organizadores e administradores exportam dados da comunidade.')}
        </Aviso>
      </Tela>
    )
  }
  return (
    <Exportacoes
      comunidadeId={comunidadeAtiva.id}
      comContatosPermitido={pode('exportacao', 'com_contatos')}
    />
  )
}

function Exportacoes({
  comunidadeId,
  comContatosPermitido,
}: {
  comunidadeId: string
  comContatosPermitido: boolean
}) {
  const { t, idioma } = useIdioma()
  const fuso = useFusoDaComunidade()
  const hoje = hojeNoFuso(fuso)
  const [tipo, setTipo] = useState<TipoDeExportacao>('presenca')
  const [periodo, setPeriodo] = useState<Periodo>(() => periodoDosUltimos(90, hoje))
  const [comContatos, setComContatos] = useState(false)
  const gerar = useGerarExportacao(comunidadeId)
  const lista = useExportacoes(comunidadeId)
  useTokensDeExportacao()

  return (
    <Tela
      pilha
      titulo={t(TITULO)}
      descricao={t('Cada exportação fica registrada.')}
      acao={
        <BotaoDoCabecalho
          titulo={t('Gerar')}
          rotuloAcessivel={t('Gerar arquivo')}
          carregando={gerar.isPending}
          aoPressionar={() =>
            gerar.mutate({
              tipo,
              comContatos: comContatosPermitido && comContatos,
              ...(tipo !== 'membros' ? { de: periodo.de, ate: periodo.ate } : {}),
            })
          }
        />
      }
    >
      <ListaDeOpcoes
        rotulo={t('O que exportar')}
        valor={tipo}
        aoMudar={setTipo}
        opcoes={TIPOS_DE_EXPORTACAO.map((tp) => ({
          valor: tp,
          rotulo: t(NOME_DA_EXPORTACAO[tp]),
          descricao: t(DESCRICAO[tp]),
        }))}
      />
      {tipo !== 'membros' ? (
        <Secao titulo={t('Período')}>
          <SeletorDePeriodo hoje={hoje} periodo={periodo} aoMudar={setPeriodo} />
        </Secao>
      ) : null}
      {comContatosPermitido ? (
        <CartaoDeVidro opaco>
          <CaixaDeMarcar
            rotulo={t('Incluir e-mail e telefone')}
            descricao={t(
              'Só para administradores. Use apenas para falar com as pessoas sobre a comunidade e apague o arquivo depois.',
            )}
            marcada={comContatos}
            aoMudar={setComContatos}
          />
        </CartaoDeVidro>
      ) : (
        <Texto variante="legenda" cor="textoSuave">
          {t('O arquivo sai sem e-mail e telefone. Exportar contatos é só para administradores.')}
        </Texto>
      )}
      <Aviso tipo="info" titulo={t('O arquivo expira em 24 h')}>
        {t('Fica disponível só para você. Depois disso, gere outro.')}
      </Aviso>
      {gerar.error ? (
        <Aviso tipo="erro" titulo={t('Não deu para gerar o arquivo')} anunciar>
          {mensagemDoErro(gerar.error)}
        </Aviso>
      ) : null}
      {gerar.isSuccess ? (
        <Aviso tipo="sucesso" anunciar>
          {t('Arquivo pronto: {{n}} linha. Baixe na lista abaixo até {{quando}}.', {
            n: gerar.data.linhas,
            quando: formatarDataEHora(gerar.data.expiraEm, idioma),
            plural: 'Arquivo pronto: {{n}} linhas. Baixe na lista abaixo até {{quando}}.',
          })}
        </Aviso>
      ) : null}

      <Secao titulo={t('Minhas exportações')}>
        {lista.isPending ? (
          <Esqueleto rotulo={t('Carregando as exportações')}>
            <CartaoDeEsqueleto />
          </Esqueleto>
        ) : lista.error ? (
          <EstadoVazio
            icone={lista.error instanceof SemConexao ? 'semConexao' : 'erro'}
            titulo={t('Não deu para carregar as exportações')}
            descricao={mensagemDoErro(lista.error)}
            acao={{ titulo: t('Tentar de novo'), aoPressionar: () => void lista.refetch() }}
          />
        ) : lista.data.length === 0 ? (
          <EstadoVazio
            icone="documento"
            titulo={t('Nenhuma exportação válida')}
            descricao={t('Os arquivos que você gerar nas últimas 24 horas aparecem aqui.')}
          />
        ) : (
          <ListaDeExportacoes comunidadeId={comunidadeId} exportacoes={lista.data} />
        )}
      </Secao>
    </Tela>
  )
}

function ListaDeExportacoes({
  comunidadeId,
  exportacoes,
}: {
  comunidadeId: string
  exportacoes: readonly Exportacao[]
}) {
  const { cores } = useTema()
  return (
    <CartaoDeVidro intervalo={ESPACO.e12}>
      {exportacoes.map((e, i) => (
        <Fragment key={e.id}>
          {i > 0 ? <View style={{ height: BORDA.fina, backgroundColor: cores.separador }} /> : null}
          <LinhaDaExportacao comunidadeId={comunidadeId} exportacao={e} />
        </Fragment>
      ))}
    </CartaoDeVidro>
  )
}

function LinhaDaExportacao({
  comunidadeId,
  exportacao: e,
}: {
  comunidadeId: string
  exportacao: Exportacao
}) {
  const { t, idioma } = useIdioma()
  const excluir = useExcluirExportacao(comunidadeId)
  const baixar = useMutation({
    mutationFn: async () =>
      salvarArquivo(e.nomeArquivo, await baixarCsv(comunidadeId, e.id), 'csv'),
    // O resultado é o CSV: não fica em cache.
    gcTime: 0,
  })
  const temToken = tokenDe(e.id) !== undefined

  async function pedirExclusao() {
    const ok = await confirmar({
      titulo: t('Apagar esta exportação?'),
      mensagem: t(
        'O arquivo deixa de existir no servidor. Cópias que você já baixou continuam com você.',
      ),
      confirmar: t('Apagar'),
      destrutivo: true,
    })
    if (ok) excluir.mutate(e.id)
  }

  const erro = baixar.error ?? excluir.error
  return (
    <View style={{ gap: ESPACO.e8 }}>
      <View style={{ gap: ESPACO.e4 }}>
        <Texto variante="tituloItem">{e.nomeArquivo}</Texto>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
          {temToken ? <Chip texto={t('Pronta')} tom="sucesso" icone="check" /> : null}
          <Chip texto={t(NOME_DA_EXPORTACAO[e.tipo])} tom="neutro" />
          {e.comContatos ? <Chip texto={t('Com contatos')} tom="alerta" /> : null}
        </View>
        <Texto variante="meta" cor="textoSuave">
          {[
            t('{{n}} linha', { n: e.linhas, plural: '{{n}} linhas' }),
            e.filtros.de && e.filtros.ate
              ? t('de {{de}} a {{ate}}', {
                  de: formatarData(`${e.filtros.de}T12:00:00Z`, idioma),
                  ate: formatarData(`${e.filtros.ate}T12:00:00Z`, idioma),
                })
              : null,
            t('disponível até {{quando}}', { quando: formatarDataEHora(e.expiraEm, idioma) }),
            e.downloads
              ? t('baixado {{n}} vez', { n: e.downloads, plural: 'baixado {{n}} vezes' })
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Texto>
        {temToken ? null : (
          <Texto variante="legenda" cor="textoSuave">
            {t(
              'O código para baixar fica só na memória do app, da geração até você fechar o app ou sair da conta; ele nunca é gravado no aparelho. Para baixar de novo, gere outra exportação.',
            )}
          </Texto>
        )}
      </View>
      {erro ? (
        <Aviso tipo="erro" titulo={t('Não deu certo')} anunciar>
          {mensagemDoErro(erro)}
        </Aviso>
      ) : null}
      <ParDeBotoes>
        {temToken ? (
          <Botao
            titulo={Platform.OS === 'web' ? t('Baixar') : t('Baixar e compartilhar')}
            variante="secundario"
            rotuloAcessivel={t('Baixar {{arquivo}}', { arquivo: e.nomeArquivo })}
            carregando={baixar.isPending}
            aoPressionar={() => baixar.mutate()}
          />
        ) : null}
        <Botao
          titulo={t('Apagar')}
          variante="destrutivo"
          rotuloAcessivel={t('Apagar {{arquivo}}', { arquivo: e.nomeArquivo })}
          carregando={excluir.isPending}
          aoPressionar={() => void pedirExclusao()}
        />
      </ParDeBotoes>
    </View>
  )
}
