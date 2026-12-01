import { useMutation } from '@tanstack/react-query'
import {
  AREAS_DE_INTERESSE,
  areasEmOrdem,
  GRUPOS_DE_INTERESSE,
  LIMITE_DA_DESCRICAO_DO_MINISTERIO,
  LIMITE_DO_NOME_DO_MINISTERIO,
  nomeDoMinisterioValido,
  normalizarNomeDoMinisterio,
  sugestoesDeMinisterio,
} from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { DetalheDoMinisterio } from '@/servicos/contratoDosMinisterios'
import { ehErroDaApi, mensagemDoErro } from '@/servicos/erros'
import { Acordeao } from '@/ui/Acordeao'
import { Aviso } from '@/ui/Aviso'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { CaixaDeMarcar } from '@/ui/CaixaDeMarcar'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { RECUO_DA_LISTA } from '@/ui/LinhaDeLista'
import { useConfirmarDescarte, useTravaDeEnvio, voltarOu } from '@/ui/navegacao'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { parametro } from '@/utilidades/parametros'

import { CabecalhoDeAcordeao } from '../comunidade/CabecalhoDeAcordeao'
import { usePode } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { chamadasDosMinisterios, useInvalidarMinisterios, useMinisterio } from './consultas'

/** As sugestões do catálogo do "Tenho interesse", cada uma já ligada à própria área. */
const SUGESTOES = sugestoesDeMinisterio()

/** "Nenhuma área ligada", "1 área ligada", "3 áreas ligadas". */
export function textoDasAreasLigadas(n: number, t: Traduzir = traduzirAgora): string {
  if (n === 0) return t('Nenhuma área ligada')
  return t('1 área ligada', { n, plural: '{{n}} áreas ligadas' })
}

/** Rota `/ministerios/novo`: criar um ministério (só a organização). */
export function TelaNovoMinisterio() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const pode = usePode()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Novo ministério')}>
        <SemComunidade oQue={t('os ministérios')} />
      </Tela>
    )
  }
  if (!pode('ministerio', 'gerenciar')) {
    return (
      <Tela pilha titulo={t('Novo ministério')}>
        <Aviso tipo="info" titulo={t('Só a organização cria ministérios')}>
          {t('Fale com quem organiza a sua igreja para criar um ministério.')}
        </Aviso>
      </Tela>
    )
  }
  return <Formulario comunidadeId={comunidadeAtiva.id} inicial={null} />
}

/** Rota `/ministerios/[ministerioId]/editar`: nome, descrição e áreas ligadas. */
export function TelaEditarMinisterio() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const pode = usePode()
  const params = useLocalSearchParams<{ ministerioId: string; reativar?: string }>()
  const ministerioId = parametro(params.ministerioId)
  // "Mudar o nome e reativar" (o nome dele já é de outro ministério ativo): salvar também reativa.
  const reativar = parametro(params.reativar) === '1'
  const detalhe = useMinisterio(comunidadeAtiva?.id ?? null, ministerioId)
  if (!comunidadeAtiva || !ministerioId) {
    return (
      <Tela pilha titulo={t('Editar ministério')}>
        <SemComunidade oQue={t('os ministérios')} />
      </Tela>
    )
  }
  if (!pode('ministerio', 'gerenciar')) {
    return (
      <Tela pilha titulo={t('Editar ministério')}>
        <Aviso tipo="info" titulo={t('Só a organização muda os ministérios')}>
          {t('Você pode ver o ministério, mas não alterar.')}
        </Aviso>
      </Tela>
    )
  }
  if (detalhe.isPending) {
    return (
      <Tela pilha titulo={t('Editar ministério')}>
        <Esqueleto rotulo={t('Carregando o ministério')}>
          <LinhaDeEsqueleto altura={88} />
          <LinhaDeEsqueleto altura={88} />
        </Esqueleto>
      </Tela>
    )
  }
  if (!detalhe.data) {
    return (
      <Tela pilha titulo={t('Editar ministério')}>
        <AvisoDeFalha
          erro={detalhe.error}
          titulo={t('Não deu para abrir o ministério.')}
          mensagem={t('Confira a internet e tente de novo.')}
          aoTentarDeNovo={() => void detalhe.refetch()}
        />
      </Tela>
    )
  }
  return (
    <Formulario
      comunidadeId={comunidadeAtiva.id}
      inicial={detalhe.data}
      reativar={reativar && detalhe.data.arquivado}
    />
  )
}

/**
 * O formulário curto do ministério (ADR 0010): sugestões em um toque (o nome e a área do "Tenho
 * interesse" de uma vez), o nome, a descrição opcional e as áreas ligadas, dobradas. "Criar" ou
 * "Salvar" no cabeçalho (D87).
 */
function Formulario({
  comunidadeId,
  inicial,
  reativar = false,
}: {
  comunidadeId: string
  inicial: DetalheDoMinisterio | null
  /** Arquivado com nome repetido: o nome novo e a reativação vão juntos. */
  reativar?: boolean
}) {
  const { t } = useIdioma()
  const [nome, setNome] = useState(inicial?.nome ?? '')
  const [descricao, setDescricao] = useState(inicial?.descricao ?? '')
  const [areas, setAreas] = useState<ReadonlySet<string>>(() => new Set(inicial?.areas ?? []))
  const [erroDoNome, setErroDoNome] = useState<string | null>(null)
  const trava = useTravaDeEnvio()
  const invalidar = useInvalidarMinisterios(comunidadeId)
  const emOrdem = areasEmOrdem([...areas])
  const mudou =
    nome.trim() !== (inicial?.nome ?? '') ||
    descricao.trim() !== (inicial?.descricao ?? '') ||
    emOrdem.join(',') !== areasEmOrdem(inicial?.areas ?? []).join(',')
  const liberar = useConfirmarDescarte(mudou)

  const salvar = useMutation({
    mutationFn: async () => {
      const dados = {
        nome: normalizarNomeDoMinisterio(nome),
        descricao: descricao.trim() || null,
        areas: emOrdem,
      }
      if (!inicial) return chamadasDosMinisterios.criar(comunidadeId, dados)
      return chamadasDosMinisterios.editar(comunidadeId, inicial.id, {
        versao: inicial.versao,
        ...dados,
        ...(reativar ? { arquivado: false } : {}),
      })
    },
    onSuccess: async (r) => {
      await invalidar()
      liberar()
      if (inicial) {
        mostrarToast({
          texto: reativar
            ? t('Ministério {{nome}} reativado.', { nome: normalizarNomeDoMinisterio(nome) })
            : t('Alterações salvas.'),
        })
        voltarOu({ pathname: '/ministerios/[ministerioId]', params: { ministerioId: inicial.id } })
      } else {
        mostrarToast({
          texto: t('Ministério {{nome}} criado.', { nome: normalizarNomeDoMinisterio(nome) }),
        })
        router.replace({ pathname: '/ministerios/[ministerioId]', params: { ministerioId: r.id } })
      }
    },
    onError: trava.soltar,
  })

  function enviar() {
    if (!nomeDoMinisterioValido(nome)) {
      setErroDoNome(
        normalizarNomeDoMinisterio(nome).length < 2
          ? t('Escreva o nome do ministério.')
          : t('O nome cabe em até {{n}} letras.', {
              n: LIMITE_DO_NOME_DO_MINISTERIO,
            }),
      )
      return
    }
    setErroDoNome(null)
    if (!trava.pegar()) return
    salvar.mutate()
  }

  function usarSugestao(nomeSugerido: string) {
    const s = SUGESTOES.find((x) => x.nome === nomeSugerido)
    if (!s) return
    setNome(s.nome)
    setAreas(new Set(s.areas))
    setErroDoNome(null)
  }

  function alternar(id: string, marcada: boolean) {
    setAreas((atual) => {
      const nova = new Set(atual)
      if (marcada) nova.add(id)
      else nova.delete(id)
      return nova
    })
  }

  const verbo = reativar ? t('Reativar') : inicial ? t('Salvar') : t('Criar')
  // Nome repetido é a recusa mais comum: a mensagem da API vai para junto do campo.
  const erroDaApi = salvar.error
  const repetido = ehErroDaApi(erroDaApi, 'nome_repetido')
  const conflito = ehErroDaApi(erroDaApi, 'conflito')

  return (
    <Tela
      pilha
      titulo={inicial ? t('Editar ministério') : t('Novo ministério')}
      acao={
        <BotaoDoCabecalho
          titulo={verbo}
          carregando={salvar.isPending}
          desabilitado={inicial !== null && !mudou}
          motivo={
            reativar
              ? t('Mude o nome para reativar.')
              : t('Mude o nome, a descrição ou as áreas para salvar.')
          }
          aoPressionar={enviar}
        />
      }
    >
      <RolarAoTopoQuando pedido={salvar.isError ? salvar.submittedAt : 0} />
      {reativar ? (
        <Aviso tipo="info" titulo={t('Mude o nome para reativar')}>
          {inicial
            ? t(
                'Outro ministério ativo já se chama {{nome}}. Escolha um nome diferente e toque em Reativar: o ministério volta para a lista com o nome novo.',
                { nome: inicial.nome },
              )
            : t(
                'Outro ministério ativo já se chama assim. Escolha um nome diferente e toque em Reativar: o ministério volta para a lista com o nome novo.',
              )}
        </Aviso>
      ) : null}
      {erroDaApi && !repetido ? (
        <Aviso
          tipo="erro"
          titulo={inicial ? t('Não deu para salvar') : t('Não deu para criar')}
          anunciar
        >
          {conflito
            ? t(
                'Outra pessoa mudou este ministério enquanto você editava. Volte e abra de novo para ver como ficou.',
              )
            : mensagemDoErro(erroDaApi)}
        </Aviso>
      ) : null}

      {!inicial ? (
        <View style={{ gap: ESPACO.e8 }}>
          <Texto variante="secao" accessibilityRole="header">
            {t('Comece por uma sugestão')}
          </Texto>
          <Texto variante="apoio" cor="textoSuave">
            {t('Um toque preenche o nome e liga a área do Tenho interesse. Dá para mudar depois.')}
          </Texto>
          <PilulasDeFiltro
            rotulo={t('Sugestões de ministério')}
            sangrar={false}
            quebrar
            pilulas={SUGESTOES.map((s) => ({ valor: s.nome, rotulo: s.nome }))}
            selecionadas={SUGESTOES.some((s) => s.nome === nome.trim()) ? [nome.trim()] : []}
            aoMudar={(v) => {
              if (v[0]) usarSugestao(v[0])
            }}
          />
        </View>
      ) : null}

      <CartaoDeVidro opaco intervalo={ESPACO.e16}>
        <Campo
          rotulo={t('Nome do ministério')}
          value={nome}
          onChangeText={(v) => {
            setNome(v)
            if (erroDoNome) setErroDoNome(null)
          }}
          maxLength={LIMITE_DO_NOME_DO_MINISTERIO}
          mostrarContador
          exemplo={t('Música, Recepção, Desbravadores')}
          autoCapitalize="sentences"
          erro={erroDoNome ?? (repetido ? mensagemDoErro(erroDaApi) : null)}
        />
        <Campo
          rotulo={t('Descrição')}
          opcional
          value={descricao}
          onChangeText={setDescricao}
          multiline
          maxLength={LIMITE_DA_DESCRICAO_DO_MINISTERIO}
          mostrarContador
          ajuda={t('Uma frase para todos entenderem. Por exemplo: louvor dos sábados.')}
        />
      </CartaoDeVidro>

      <Cartao lista>
        <Acordeao
          recuo={RECUO_DA_LISTA.texto}
          rotuloRecolhido={t(
            'Áreas do Tenho interesse: {{areas}}. Recolhido, toque para escolher.',
            {
              areas: textoDasAreasLigadas(emOrdem.length, t),
            },
          )}
          rotuloAberto={t('Áreas do Tenho interesse. Aberto, toque para recolher.')}
          cabecalho={() => (
            <CabecalhoDeAcordeao
              icone="tenhoInteresse"
              titulo={t('Áreas do Tenho interesse: {{areas}}', {
                areas: textoDasAreasLigadas(emOrdem.length, t),
              })}
            />
          )}
        >
          <View
            style={{
              gap: ESPACO.e16,
              paddingHorizontal: RECUO_DA_LISTA.texto,
              paddingBottom: ESPACO.e16,
            }}
          >
            <Texto variante="apoio" cor="textoSuave">
              {t(
                'Quem marcar estas áreas em Tenho interesse aparece para os líderes deste ministério, que podem trazer a pessoa para cá.',
              )}
            </Texto>
            {GRUPOS_DE_INTERESSE.map((grupo) => (
              <View key={grupo.id} style={{ gap: ESPACO.e8 }}>
                <Texto variante="tituloItem" accessibilityRole="header">
                  {grupo.nome}
                </Texto>
                {AREAS_DE_INTERESSE.filter((a) => a.grupo === grupo.id).map((a) => (
                  <CaixaDeMarcar
                    key={a.id}
                    rotulo={a.nome}
                    marcada={areas.has(a.id)}
                    aoMudar={(m) => alternar(a.id, m)}
                  />
                ))}
              </View>
            ))}
          </View>
        </Acordeao>
      </Cartao>
    </Tela>
  )
}
