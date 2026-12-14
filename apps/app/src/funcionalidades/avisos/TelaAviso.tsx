import { ESPACO } from '@uj/tokens'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import type { Aviso } from '@/servicos/contratoDosModulos'
import { mensagemDoErro } from '@/servicos/erros'
import { MenuDeAcoes } from '@/ui/FolhaNaTela'
import { confirmar } from '@/utilidades/confirmar'
import { formatarData } from '@/utilidades/formatos'
import { parametro } from '@/utilidades/parametros'
import { Aviso as CaixaDeAviso } from '@/ui/Aviso'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { BlocoDeEsqueleto, CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { ErroDaTela } from '@/ui/Falha'
import { useConfirmarDescarte, voltarOu } from '@/ui/navegacao'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { frasePraDesfazer, mostrarDesfazer, useSegundosDoDesfazer } from '@/ui/ToastComDesfazer'

import { useFusoDaComunidade } from '../comunidade/consultas'
import { usePode } from '../comunidade/permissoes'
import { BotaoDenunciar } from '../denuncias/BotaoDenunciar'
import { SemComunidade } from '../navegacao/SemComunidade'
import {
  rotuloDePublicar,
  useAviso,
  useEditarAviso,
  useExcluirAviso,
  usePessoasAAvisar,
  usePublicacaoDoAviso,
} from './consultas'
import { useMinisterios } from '../ministerios/consultas'
import { paraQuem } from './TelaAvisos'
import {
  CamposDoAviso,
  lerFormulario,
  pessoasDoAviso,
  TODA_A_COMUNIDADE,
  valoresIniciais,
} from './TelaNovoAviso'

/** Rota `/avisos/[avisoId]`. */
export function TelaAviso() {
  const avisoId = parametro(useLocalSearchParams<{ avisoId: string }>().avisoId)
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  if (!comunidadeAtiva || !avisoId) {
    return (
      <Tela pilha titulo={t('Aviso')}>
        {comunidadeAtiva ? null : <SemComunidade oQue={t('o aviso')} />}
      </Tela>
    )
  }
  return <Detalhe comunidadeId={comunidadeAtiva.id} avisoId={avisoId} />
}

function Detalhe({ comunidadeId, avisoId }: { comunidadeId: string; avisoId: string }) {
  const { t } = useIdioma()
  const pode = usePode()
  const aviso = useAviso(comunidadeId, avisoId)
  if (aviso.isPending) {
    return (
      <Tela pilha titulo={t('Aviso')}>
        <Esqueleto rotulo={t('Carregando o aviso')}>
          <BlocoDeEsqueleto largura="40%" altura={14} />
          <CartaoDeEsqueleto titulo />
        </Esqueleto>
      </Tela>
    )
  }
  if (aviso.error) {
    return (
      <Tela pilha titulo={t('Aviso')}>
        <ErroDaTela
          erro={aviso.error}
          titulo={t('Não deu para abrir o aviso')}
          aoTentarDeNovo={() => void aviso.refetch()}
        />
      </Tela>
    )
  }
  const a = aviso.data
  if (pode('aviso', 'publicar')) {
    return <Gestao key={a.versao} comunidadeId={comunidadeId} aviso={a} />
  }
  return (
    <Tela pilha titulo={a.titulo}>
      <Leitura aviso={a} publica={false} />
      <BotaoDenunciar
        comunidadeId={comunidadeId}
        recursoTipo="aviso"
        recursoId={a.id}
        descricao={t('o aviso "{{titulo}}"', { titulo: a.titulo })}
      />
    </Tela>
  )
}

/** Chips, quem publicou e quando (`legenda`) e o texto em `leitura`. */
function Leitura({ aviso: a, publica }: { aviso: Aviso; publica: boolean }) {
  const { t, idioma } = useIdioma()
  const chipDoEstado = publica && a.estado !== 'publicado'
  return (
    <>
      <View style={{ gap: ESPACO.e8 }}>
        {a.fixado || chipDoEstado ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
            {a.fixado ? <Chip texto={t('Fixado')} tom="neutro" icone="fixar" /> : null}
            {chipDoEstado ? (
              <Chip
                texto={a.estado === 'rascunho' ? t('Rascunho') : t('Fora do ar')}
                tom={a.estado === 'rascunho' ? 'neutro' : 'alerta'}
              />
            ) : null}
          </View>
        ) : null}
        <Texto variante="meta" cor="textoSuave">
          {[
            paraQuem(a, t),
            a.autorNome ? t('Por {{nome}}', { nome: a.autorNome }) : null,
            a.publicadoEm
              ? t('publicado em {{data}}', { data: formatarData(a.publicadoEm, idioma) })
              : t('ainda não publicado'),
            a.visivelAte
              ? t('fica no ar até {{data}}', { data: formatarData(a.visivelAte, idioma) })
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Texto>
      </View>
      <Cartao>
        <Texto variante="leitura" selectable>
          {a.texto}
        </Texto>
      </Cartao>
    </>
  )
}

/**
 * Organização (3.7.4): barra de ação com o primário do momento ("Publicar"
 * no rascunho; "Fixar no topo" ou "Desafixar do topo" no publicado) e "Mais
 * ações" (Editar, Despublicar, Excluir aviso). Editar troca a leitura pelo
 * formulário, com "Cancelar" e "Salvar alterações" na barra.
 */
function Gestao({ comunidadeId, aviso }: { comunidadeId: string; aviso: Aviso }) {
  const { t } = useIdioma()
  const fuso = useFusoDaComunidade()
  const [editando, setEditando] = useState(false)
  const [maisAcoes, setMaisAcoes] = useState(false)
  const [valores, setValores] = useState(() => valoresIniciais(aviso, fuso))
  const [erros, setErros] = useState<Partial<Record<'titulo' | 'texto' | 'ate', string>>>({})
  const editar = useEditarAviso(comunidadeId)
  const publicacao = usePublicacaoDoAviso(comunidadeId)
  const excluir = useExcluirAviso(comunidadeId)
  const publicado = aviso.estado === 'publicado'
  // O rascunho de um ministério avisa só quem participa dele (D134).
  const ministerios = useMinisterios(aviso.ministerioId ? comunidadeId : null)
  const aAvisar = pessoasDoAviso(
    aviso.ministerioId ?? TODA_A_COMUNIDADE,
    usePessoasAAvisar(comunidadeId),
    ministerios.data?.ministerios,
  )
  const segundosDoDesfazer = useSegundosDoDesfazer()
  // O rascunho já aparece "publicando" na tela e espera a contagem do Desfazer (o envio só sai ao fim).
  const [esperando, setEsperando] = useState(false)
  const erro = editar.error ?? publicacao.error ?? excluir.error
  // Editando com algo mudado, sair pergunta antes (A5). Salvo, o aviso novo é a base: nada a perder.
  const iniciais = valoresIniciais(aviso, fuso)
  useConfirmarDescarte(
    editando &&
      (valores.titulo !== iniciais.titulo ||
        valores.texto !== iniciais.texto ||
        valores.ate !== iniciais.ate),
  )

  function salvar() {
    const r = lerFormulario(valores, fuso, t)
    if ('erros' in r) {
      setErros(r.erros)
      return
    }
    setErros({})
    editar.mutate(
      { id: aviso.id, versao: aviso.versao, ...r.dados },
      { onSuccess: () => mostrarToast({ texto: t('Alterações salvas') }) },
    )
  }

  function publicar() {
    setEsperando(true)
    mostrarDesfazer({
      texto: aAvisar
        ? t('Publicando e avisando {{n}} pessoa.', {
            n: aAvisar,
            plural: 'Publicando e avisando {{n}} pessoas.',
          })
        : t('Publicando o aviso.'),
      // Só aqui a chamada sai: se o app for encerrado antes, nada foi publicado nem avisado.
      aoConfirmar: () =>
        publicacao.mutate(
          { id: aviso.id, acao: 'publicar' },
          {
            onSuccess: () => mostrarToast({ texto: t('Aviso publicado') }),
            onSettled: () => setEsperando(false),
          },
        ),
      aoDesfazer: () => setEsperando(false),
    })
  }

  async function despublicar() {
    const ok = await confirmar({
      titulo: t('Tirar este aviso do ar?'),
      mensagem: t('Os membros deixam de ver o aviso. Você pode publicar de novo depois.'),
      confirmar: t('Despublicar'),
    })
    if (ok) {
      publicacao.mutate(
        { id: aviso.id, acao: 'despublicar' },
        { onSuccess: () => mostrarToast({ texto: t('Aviso fora do ar') }) },
      )
    }
  }

  async function pedirExclusao() {
    const ok = await confirmar({
      titulo: t('Excluir este aviso?'),
      mensagem: t('O aviso some para todos. Não dá para desfazer.'),
      confirmar: t('Excluir aviso'),
      destrutivo: true,
    })
    if (ok) excluir.mutate(aviso.id, { onSuccess: () => voltarOu('/avisos') })
  }

  if (editando) {
    return (
      <Tela
        pilha
        titulo={t('Editar aviso')}
        acao={
          <BotaoDoCabecalho
            titulo={t('Salvar')}
            rotuloAcessivel={t('Salvar alterações')}
            carregando={editar.isPending}
            aoPressionar={salvar}
          />
        }
      >
        <RolarAoTopoQuando pedido={editar.isError ? editar.submittedAt : 0} />
        {editar.error ? <ErroDaAcao erro={editar.error} /> : null}
        <Cartao style={{ gap: ESPACO.e16 }}>
          <CamposDoAviso valores={valores} aoMudar={setValores} erros={erros} fuso={fuso} />
        </Cartao>
        {/* Sair da edição sem salvar e continuar no aviso (o "Voltar" sai do aviso). */}
        <Botao
          titulo={t('Cancelar')}
          variante="secundario"
          tamanho="grande"
          larguraTotal
          desabilitado={editar.isPending}
          aoPressionar={() => {
            setValores(valoresIniciais(aviso, fuso))
            setErros({})
            setEditando(false)
          }}
        />
      </Tela>
    )
  }

  const situacao = publicado
    ? t('Publicado: os membros veem no Início e na lista de avisos.')
    : aviso.estado === 'rascunho'
      ? t('Rascunho: só a organização vê. Ninguém foi avisado ainda.')
      : t('Fora do ar: os membros não veem mais.')

  return (
    <Tela
      pilha
      titulo={aviso.titulo}
      barraDeAcao={
        <BarraDeAcao>
          {/* "Editar" mora aqui: com "Mais" escrito, quem não lê o "…" acha (U-05). */}
          <BotaoIcone
            icone="maisAcoes"
            texto={t('Mais')}
            rotulo={t('Mais ações')}
            lado={48}
            dica={t('Editar, tirar do ar ou excluir o aviso.')}
            aoPressionar={() => setMaisAcoes(true)}
          />
          {publicado ? (
            <Botao
              titulo={aviso.fixado ? t('Desafixar do topo') : t('Fixar no topo')}
              icone="fixar"
              tamanho="grande"
              carregando={editar.isPending}
              aoPressionar={() =>
                editar.mutate(
                  { id: aviso.id, versao: aviso.versao, fixado: !aviso.fixado },
                  {
                    onSuccess: () =>
                      mostrarToast({
                        texto: aviso.fixado ? t('Aviso desafixado') : t('Aviso fixado'),
                      }),
                  },
                )
              }
            />
          ) : (
            <Botao
              titulo={
                esperando && !publicacao.isPending ? t('Publicando…') : rotuloDePublicar(aAvisar, t)
              }
              icone="publicar"
              tamanho="grande"
              carregando={publicacao.isPending}
              desabilitado={esperando}
              dica={`${t('Membros veem o aviso e recebem notificação, se tiverem ligado.')} ${frasePraDesfazer(segundosDoDesfazer, t)}`}
              aoPressionar={publicar}
            />
          )}
        </BarraDeAcao>
      }
    >
      <Leitura aviso={aviso} publica />
      <Texto variante="corpo" cor="textoSuave">
        {situacao}
      </Texto>
      {erro ? <ErroDaAcao erro={erro} /> : null}
      <MenuDeAcoes
        titulo={t('Mais ações')}
        aberto={maisAcoes}
        esperarAcao
        aoFechar={() => setMaisAcoes(false)}
        acoes={[
          { titulo: t('Editar'), icone: 'editar', aoPressionar: () => setEditando(true) },
          ...(publicado
            ? [
                {
                  titulo: t('Despublicar'),
                  icone: 'ocultar' as const,
                  aoPressionar: despublicar,
                },
              ]
            : []),
          {
            titulo: t('Excluir aviso'),
            icone: 'excluir',
            destrutiva: true,
            aoPressionar: pedirExclusao,
          },
        ]}
      />
    </Tela>
  )
}

function ErroDaAcao({ erro }: { erro: unknown }) {
  const { t } = useIdioma()
  return (
    <CaixaDeAviso tipo="erro" titulo={t('Não deu certo')} anunciar>
      {mensagemDoErro(erro)}
    </CaixaDeAviso>
  )
}
