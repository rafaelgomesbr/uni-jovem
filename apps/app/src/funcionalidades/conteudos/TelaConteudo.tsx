import {
  detectarFormato,
  FUNCOES_DA_BANDA,
  linksAbriveisDaMusica,
  type LinkDaMusica,
} from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { podeAnexarPdf } from '@/servicos/contratoDasPontas'
import type { ResumoDoPdf } from '@/servicos/contratoDoPdf'
import type { Musica, TipoDeConteudo } from '@/servicos/contratoDosModulos'
import { mensagemDoErro, SemConexao } from '@/servicos/erros'
import { abrirLink } from '@/utilidades/compartilhar'
import { confirmar } from '@/utilidades/confirmar'
import { parametro } from '@/utilidades/parametros'
import { Aviso } from '@/ui/Aviso'
import { Botao, BotaoIcone } from '@/ui/Botao'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { CaixaDeMarcar } from '@/ui/CaixaDeMarcar'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { Esqueleto, LinhaDeEsqueleto, LinhasDeEsqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { ErroDaTela } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { voltarOu } from '@/ui/navegacao'

import { usePode, usePodeCadastrarMusica } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { CartaoDoPdf } from '../pdf/CartaoDoPdf'
import { LeitorDeCifra } from '../repertorio/LeitorDeCifra'
import { ModoPalco } from '../repertorio/ModoPalco'
import { useAjustesDaCifra, type AjustesDaCifra } from '../repertorio/useAjustesDaCifra'
import { CampoDePdf, MENSAGEM_DE_CONFIRMAR_O_PDF, textoDoPdfQueNaoFoi } from './CampoDePdf'
import {
  CamposDaMusicaNova,
  conferirDireitos,
  Erro,
  escolherEConferirPdf,
  Formulario,
  useFormularioDeMusica,
  type Valores,
} from './FormularioDeConteudo'
import { LinksDaMusica } from './LinksDaMusica'
import {
  useAnexarPdf,
  useConteudo,
  useConteudos,
  useCriarConteudo,
  useDefinirMusicos,
  useEditarConteudo,
  useExcluirConteudo,
  useRemoverPdf,
} from './consultas'
import {
  CAMPO_DA_CONFIRMACAO,
  ehTipoDeConteudo,
  estaArquivado,
  exigeConfirmarDireitos,
  montarCorpo,
  nomeDoItem,
  textoDeQuemE,
  textoDoCampo,
  textoParaMostrar,
  TIPOS_DE_CONTEUDO,
  valoresIniciais,
  type DefinicaoDeCampo,
  type DefinicaoDoTipo,
} from './tipos'

/** Rotas `/conteudos/[tipo]/[itemId]` e `/conteudos/[tipo]/novo`. */
export function TelaConteudo({ novo = false }: { novo?: boolean }) {
  const params = useLocalSearchParams<{ tipo: string; itemId?: string }>()
  const tipo = parametro(params.tipo)
  const itemId = novo ? null : parametro(params.itemId)
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Biblioteca')}>
        <SemComunidade oQue="a biblioteca" />
      </Tela>
    )
  }
  if (!ehTipoDeConteudo(tipo)) {
    return (
      <Tela pilha titulo={t('Biblioteca')}>
        <EstadoVazio
          icone="erro"
          titulo={t('Não encontramos isto')}
          descricao={t('Pode ter sido removido. Volte para a Biblioteca e escolha de novo.')}
          acao={{ titulo: t('Ver a Biblioteca'), aoPressionar: () => router.replace('/conteudos') }}
        />
      </Tela>
    )
  }
  const def = TIPOS_DE_CONTEUDO[tipo]
  if (novo) return <Novo comunidadeId={comunidadeAtiva.id} def={def} />
  if (!itemId)
    return (
      <Tela pilha titulo={t('Biblioteca')}>
        {null}
      </Tela>
    )
  return <Item comunidadeId={comunidadeAtiva.id} def={def} itemId={itemId} />
}

function Novo({ comunidadeId, def }: { comunidadeId: string; def: DefinicaoDoTipo }) {
  // Música tem PDF e links, e o formulário é o mesmo da folha do repertório; os outros tipos, não.
  return def.tipo === 'musicas' ? (
    <NovaMusica comunidadeId={comunidadeId} def={def} />
  ) : (
    <NovoConteudo comunidadeId={comunidadeId} def={def} />
  )
}

function SoAOrganizacaoCadastra({ titulo, musica = false }: { titulo: string; musica?: boolean }) {
  const { t } = useIdioma()
  return (
    <Tela pilha titulo={titulo}>
      {musica ? (
        <Aviso tipo="alerta" titulo={t('Peça à organização para cadastrar a música')}>
          {t(
            'Quem cadastra música nova é a organização ou quem lidera um ministério. Você pode consultar a biblioteca.',
          )}
        </Aviso>
      ) : (
        <Aviso tipo="alerta" titulo={t('Só a organização cadastra')}>
          {t('Organizadores e administradores cadastram conteúdos. Você pode consultar a lista.')}
        </Aviso>
      )}
    </Tela>
  )
}

function NovoConteudo({ comunidadeId, def }: { comunidadeId: string; def: DefinicaoDoTipo }) {
  const { t } = useIdioma()
  const pode = usePode()
  const [valores, setValores] = useState<Valores>({})
  const [erros, setErros] = useState<Record<string, string>>({})
  const criar = useCriarConteudo(comunidadeId, def.tipo)
  const titulo = t(def.frases.novo)
  if (!pode('conteudo', 'gerenciar')) return <SoAOrganizacaoCadastra titulo={titulo} />

  function salvar() {
    const r = montarCorpo(def, valores, t)
    if ('erros' in r) {
      setErros(r.erros)
      return
    }
    setErros({})
    // Na criação, vazio não vai: a API só recebe o que foi preenchido.
    const corpo = Object.fromEntries(
      Object.entries(r.corpo).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length)),
    )
    criar.mutate(corpo, {
      onSuccess: (criado) => {
        mostrarToast({ texto: t(def.frases.salvo) })
        router.replace({
          pathname: '/conteudos/[tipo]/[itemId]',
          params: { tipo: def.tipo, itemId: criado.id },
        })
      },
    })
  }

  return (
    <Tela
      pilha
      titulo={titulo}
      acao={
        <BotaoDoCabecalho titulo={t('Salvar')} carregando={criar.isPending} aoPressionar={salvar} />
      }
    >
      <RolarAoTopoQuando pedido={criar.isError ? criar.submittedAt : 0} />
      {criar.error ? <Erro titulo={t('Não deu para salvar')} erro={criar.error} /> : null}
      <CartaoDeVidro opaco intervalo={ESPACO.e16}>
        <Formulario def={def} valores={valores} aoMudar={setValores} erros={erros} />
      </CartaoDeVidro>
    </Tela>
  )
}

function NovaMusica({ comunidadeId, def }: { comunidadeId: string; def: DefinicaoDoTipo }) {
  const { t } = useIdioma()
  const podeCadastrar = usePodeCadastrarMusica()
  // Escolher quem toca é editar a música: só a organização (o líder cadastra e usa no repertório).
  const gerencia = usePode()('conteudo', 'gerenciar')
  const form = useFormularioDeMusica()
  const criar = useCriarConteudo(comunidadeId, def.tipo)
  const anexar = useAnexarPdf(comunidadeId)
  const titulo = t(def.frases.novo)
  if (!podeCadastrar) return <SoAOrganizacaoCadastra titulo={titulo} musica />

  function salvar() {
    const corpo = form.preparar()
    if (corpo) void criarEAnexar(corpo)
  }

  /** Cria e, se houve PDF escolhido, anexa a ele a música recém-criada (que só agora tem um id). */
  async function criarEAnexar(corpo: Record<string, unknown>) {
    let criado: { id: string }
    try {
      criado = await criar.mutateAsync(corpo)
    } catch {
      return // `criar.error` mostra o motivo na tela.
    }
    let texto = t(def.frases.salvo)
    if (form.pdf) {
      try {
        await anexar.mutateAsync({ musicaId: criado.id, pdf: form.pdf })
      } catch {
        // A música já existe: não se perde o trabalho. A tela da música abre a seguir, e o texto diz
        // onde anexar de novo: "Editar" para a organização, "Anexar PDF" para o líder (C1).
        texto = textoDoPdfQueNaoFoi({ gerencia, jaNaMusica: true }, t)
      }
    }
    mostrarToast({ texto })
    router.replace({
      pathname: '/conteudos/[tipo]/[itemId]',
      params: { tipo: def.tipo, itemId: criado.id },
    })
  }

  return (
    <Tela
      pilha
      titulo={titulo}
      descricao={
        gerencia
          ? t('Depois de salvar, você escolhe quem toca esta música.')
          : t('Ela entra na biblioteca da comunidade. Editar ou apagar depois é com a organização.')
      }
      acao={
        <BotaoDoCabecalho
          titulo={t('Salvar')}
          carregando={criar.isPending || anexar.isPending}
          aoPressionar={salvar}
        />
      }
    >
      <RolarAoTopoQuando pedido={criar.isError ? criar.submittedAt : 0} />
      {criar.error ? <Erro titulo={t('Não deu para salvar')} erro={criar.error} /> : null}
      <CamposDaMusicaNova form={form} enviandoPdf={anexar.isPending} />
    </Tela>
  )
}

function Item({
  comunidadeId,
  def,
  itemId,
}: {
  comunidadeId: string
  def: DefinicaoDoTipo
  itemId: string
}) {
  const { t } = useIdioma()
  const pode = usePode()
  const item = useConteudo(comunidadeId, def.tipo, itemId)
  const [editando, setEditando] = useState(false)
  // O leitor e o Modo palco da música dividem o tom e o capotraste desta leitura (como no repertório).
  const ajustes = useAjustesDaCifra()
  const [palco, setPalco] = useState(false)
  if (item.isPending) {
    return (
      <Tela pilha titulo={t(def.plural)}>
        <Esqueleto rotulo={t(def.frases.carregandoUm)}>
          <LinhaDeEsqueleto altura={88} />
          <LinhaDeEsqueleto altura={56} />
          <LinhaDeEsqueleto altura={56} />
        </Esqueleto>
      </Tela>
    )
  }
  if (item.error) {
    return (
      <Tela pilha titulo={t(def.plural)}>
        <ErroDaTela
          erro={item.error}
          titulo={t(def.frases.naoAbriu)}
          aoTentarDeNovo={() => void item.refetch()}
        />
      </Tela>
    )
  }
  const registro = item.data as unknown as Record<string, unknown>
  const gerencia = pode('conteudo', 'gerenciar')
  if (gerencia && editando) {
    return (
      <Edicao
        comunidadeId={comunidadeId}
        def={def}
        registro={registro}
        aoTerminar={() => setEditando(false)}
      />
    )
  }
  const musica = def.tipo === 'musicas' ? (item.data as unknown as Musica) : null
  // C1: o líder anexa ou troca o PDF da música que ele cadastrou (quem gerencia faz isso no Editar).
  const liderAnexaPdf = !gerencia && musica !== null && podeAnexarPdf(musica)
  const pdfDaMusica = musica?.pdf ?? null
  // O Modo palco abre também daqui (D100), com a cifra em texto ou o PDF da música.
  const temOQueTocar = musica !== null && (!!musica.cifra?.trim() || pdfDaMusica !== null)
  if (musica && palco) {
    return (
      <ModoPalco
        titulo={musica.titulo}
        cifra={musica.cifra ?? null}
        tomOriginal={musica.tom}
        tomDoDia={null}
        posicao={1}
        total={1}
        ajustes={ajustes}
        aoSair={() => setPalco(false)}
        aoAnterior={null}
        aoProxima={null}
        pdf={pdfDaMusica ? { comunidadeId, musicaId: musica.id, resumo: pdfDaMusica } : null}
        musicaId={musica.id}
        andamentoBpm={musica.andamentoBpm ?? null}
      />
    )
  }
  return (
    <Tela
      pilha
      titulo={nomeDoItem(def, registro)}
      {...(temOQueTocar
        ? {
            acoes: (
              <BotaoIcone
                icone="musica"
                texto={t('Palco')}
                rotulo={t('Abrir o Modo palco')}
                aoPressionar={() => setPalco(true)}
              />
            ),
          }
        : {})}
      {...(gerencia
        ? {
            acao: (
              <BotaoDoCabecalho
                titulo={t('Editar')}
                rotuloAcessivel={t(def.frases.editar)}
                aoPressionar={() => setEditando(true)}
              />
            ),
          }
        : {})}
    >
      {estaArquivado(def, registro) ? <Chip texto={t(def.arquivo.selo)} tom="neutro" /> : null}
      {/* Quem gerencia escolhe os músicos no cartão próprio; para os demais, é uma linha dos detalhes. */}
      <Leitura
        comunidadeId={comunidadeId}
        def={def}
        registro={registro}
        musica={gerencia ? null : musica}
        ajustes={ajustes}
      />
      {musica && gerencia ? <QuemToca comunidadeId={comunidadeId} musica={musica} /> : null}
      {musica && liderAnexaPdf ? <PdfDoLider comunidadeId={comunidadeId} musica={musica} /> : null}
    </Tela>
  )
}

/**
 * "Anexar PDF" e "Trocar o PDF" para o líder que cadastrou a música (C1): o mesmo campo da edição,
 * com o mesmo aceite de direitos, sem "Remover" (apagar continua com a organização).
 */
function PdfDoLider({ comunidadeId, musica }: { comunidadeId: string; musica: Musica }) {
  const { t } = useIdioma()
  const anexar = useAnexarPdf(comunidadeId)
  const [erro, setErro] = useState<string | null>(null)
  const [confirmada, setConfirmada] = useState(false)
  const [erroDaConfirmacao, setErroDaConfirmacao] = useState<string | null>(null)
  const atual = musica.pdf ?? null

  async function escolher() {
    setErro(null)
    const r = await escolherEConferirPdf()
    if (!r) return
    if ('erro' in r) {
      setErro(r.erro)
      return
    }
    anexar.mutate(
      { musicaId: musica.id, pdf: r.pdf },
      {
        onSuccess: () => mostrarToast({ texto: atual ? t('PDF trocado') : t('PDF anexado') }),
        onError: (e) => setErro(mensagemDoErro(e)),
      },
    )
  }

  return (
    <CampoDePdf
      atual={atual}
      escolhido={null}
      ocupado={anexar.isPending ? 'enviando' : null}
      erro={erro}
      confirmada={confirmada}
      aoConfirmar={(sim) => {
        setConfirmada(sim)
        if (sim) setErroDaConfirmacao(null)
      }}
      erroDaConfirmacao={erroDaConfirmacao}
      aoSemAceite={() => setErroDaConfirmacao(t(MENSAGEM_DE_CONFIRMAR_O_PDF))}
      aoEscolher={() => void escolher()}
    />
  )
}

/** Campo curto o bastante para ir como valor à direita da linha ("G", "45 min"). */
const ehCurto = (c: DefinicaoDeCampo) =>
  c.formato === 'numero' || c.formato === 'duracao' || c.max <= 12

/**
 * Leitura (3.7.3): cartão lista "Detalhes" (campos curtos, o link com
 * `arrow.up.right` e quem toca) e um cartão por texto longo, em `leitura`.
 */
function Leitura({
  comunidadeId,
  def,
  registro,
  musica,
  ajustes,
}: {
  comunidadeId: string
  def: DefinicaoDoTipo
  registro: Record<string, unknown>
  /** Música lida por quem não gerencia: "Quem toca" entra como linha dos detalhes. */
  musica: Musica | null
  /** Tom e capotraste desta leitura, os mesmos do Modo palco. */
  ajustes: AjustesDaCifra
}) {
  const { t } = useIdioma()
  // Os links têm a seção própria, com os botões "Abrir no YouTube" e "Abrir no Drive" (D80).
  const preenchidos = def.campos.filter(
    (c) =>
      c.campo !== def.principal && c.formato !== 'links' && textoParaMostrar(c, registro[c.campo]),
  )
  const detalhes = preenchidos.filter((c) => !c.multilinha)
  const textos = preenchidos.filter((c) => c.multilinha)
  const quemToca = musica
  // Músico e palestrante: "Alguém da comunidade" ou "Pessoa de fora" (D100).
  const quemE = textoDeQuemE(def, registro, t)
  // PDF anexado (D76): primeiro na tela, porque é o que o músico abre. A cifra em texto, se houver,
  // vem logo abaixo: as duas opções ficam à mão.
  const pdf =
    def.tipo === 'musicas' ? ((registro['pdf'] as ResumoDoPdf | null | undefined) ?? null) : null
  const cartaoDoPdf = pdf ? (
    <CartaoDoPdf
      comunidadeId={comunidadeId}
      musicaId={String(registro['id'])}
      titulo={String(registro[def.principal] ?? '')}
      pdf={pdf}
    />
  ) : null

  const links =
    def.tipo === 'musicas' ? (registro['links'] as LinkDaMusica[] | undefined) : undefined
  const cartaoDosLinks =
    linksAbriveisDaMusica(links).length > 0 ? (
      <CartaoDeVidro sobrancelha={t('Links')}>
        <LinksDaMusica links={links} musica={String(registro[def.principal] ?? '')} />
      </CartaoDeVidro>
    ) : null
  // O link único de antes (qualquer endereço https): só leitura, até a organização apagá-lo na edição.
  const linkAntigo =
    def.tipo === 'musicas' && typeof registro['link'] === 'string' ? registro['link'] : ''

  if (!preenchidos.length && !quemToca && !linkAntigo && !quemE) {
    if (cartaoDoPdf || cartaoDosLinks) {
      return (
        <>
          {cartaoDoPdf}
          {cartaoDosLinks}
        </>
      )
    }
    return (
      <Texto variante="corpo" cor="textoSuave">
        {t('Sem mais detalhes cadastrados.')}
      </Texto>
    )
  }

  return (
    <>
      {cartaoDoPdf}
      {cartaoDosLinks}
      {detalhes.length || quemToca || linkAntigo || quemE ? (
        <Secao titulo={t('Detalhes')}>
          <CartaoDeVidro lista>
            <Lista>
              {quemE ? <LinhaDeLista key="quem-e" titulo={t('Quem é')} valor={quemE} /> : null}
              {detalhes.map((c) => {
                const texto = textoParaMostrar(c, registro[c.campo])
                const comUnidade = c.formato === 'numero' ? `${texto} ${c.unidade ?? 'min'}` : texto
                return ehCurto(c) ? (
                  <LinhaDeLista key={c.campo} titulo={t(c.rotulo)} valor={comUnidade} />
                ) : (
                  <LinhaDeLista key={c.campo} titulo={t(c.rotulo)} descricao={comUnidade} />
                )
              })}
              {linkAntigo ? (
                <LinhaDeLista
                  key="link-antigo"
                  icone="link"
                  titulo={t('Abrir o link antigo')}
                  descricao={linkAntigo}
                  externo
                  rotuloAcessivel={t('Abrir o link antigo: {{link}}', { link: linkAntigo })}
                  aoPressionar={() => void abrirLink(linkAntigo)}
                />
              ) : null}
              {quemToca ? (
                <LinhaDeLista
                  key="quem-toca"
                  icone="pessoa"
                  titulo={t('Quem toca')}
                  descricao={
                    quemToca.musicos.length
                      ? quemToca.musicos.map((m) => m.nome).join(', ')
                      : t('Ninguém marcado para tocar esta música ainda.')
                  }
                />
              ) : null}
            </Lista>
          </CartaoDeVidro>
        </Secao>
      ) : null}
      {textos.map((c) =>
        // Cifra com acordes (ChordPro ou colada com os acordes sobre a letra, D82): leitor com tom,
        // capotraste e letra grande. Só o texto sem acorde nenhum fica como texto simples.
        c.formato === 'cifra' && detectarFormato(textoDoCampo(registro[c.campo])) !== 'texto' ? (
          <LeitorDeCifra
            key={c.campo}
            cifra={textoDoCampo(registro[c.campo])}
            tomOriginal={textoDoCampo(registro['tom']) || null}
            ajustes={ajustes}
            musicaId={String(registro['id'])}
            andamentoBpm={
              typeof registro['andamentoBpm'] === 'number' ? registro['andamentoBpm'] : null
            }
          />
        ) : (
          <CartaoDeVidro key={c.campo} sobrancelha={t(c.rotulo)}>
            <Texto variante="leitura" selectable>
              {textoDoCampo(registro[c.campo])}
            </Texto>
          </CartaoDeVidro>
        ),
      )}
    </>
  )
}

/**
 * Edição: o formulário num cartão opaco, "Cancelar" e "Salvar alterações" na
 * barra de ação, e arquivar e excluir isolados num cartão lista.
 */
function Edicao({
  comunidadeId,
  def,
  registro,
  aoTerminar,
}: {
  comunidadeId: string
  def: DefinicaoDoTipo
  registro: Record<string, unknown>
  aoTerminar: () => void
}) {
  const { t } = useIdioma()
  const [valores, setValores] = useState<Valores>(() => valoresIniciais(def, registro))
  const cifraSalva = def.tipo === 'musicas' ? textoDoCampo(registro['cifra']) : null
  const [erros, setErros] = useState<Record<string, string>>({})
  const editar = useEditarConteudo(comunidadeId, def.tipo)
  const excluir = useExcluirConteudo(comunidadeId, def.tipo)
  const anexar = useAnexarPdf(comunidadeId)
  const removerPdf = useRemoverPdf(comunidadeId)
  const [erroDoPdf, setErroDoPdf] = useState<string | null>(null)
  const pdfAtual =
    def.tipo === 'musicas' ? ((registro['pdf'] as ResumoDoPdf | null | undefined) ?? null) : null
  const id = String(registro['id'])
  const versao = Number(registro['versao'])
  const linkAntigo =
    def.tipo === 'musicas' && typeof registro['link'] === 'string' ? registro['link'] : ''
  const arquivado = estaArquivado(def, registro)
  const nome = nomeDoItem(def, registro)
  // Arquivar e salvar usam a mesma mutação: o corpo diz qual das duas está em curso.
  const alternando =
    editar.isPending && !!editar.variables && def.arquivo.campo in editar.variables.corpo

  function salvar() {
    const r = montarCorpo(def, valores, t)
    const direitos = conferirDireitos(def, valores, cifraSalva, t)
    if ('erros' in r || 'erros' in direitos) {
      setErros({ ...('erros' in r ? r.erros : {}), ...('erros' in direitos ? direitos.erros : {}) })
      return
    }
    setErros({})
    editar.mutate(
      { id, versao, corpo: { ...r.corpo, ...direitos.corpo } },
      {
        onSuccess: () => {
          mostrarToast({ texto: t('Alterações salvas') })
          aoTerminar()
        },
      },
    )
  }

  /** Anexar e trocar o PDF são ações à parte do "Salvar alterações": valem na hora, com o aceite. */
  async function escolherPdf() {
    setErroDoPdf(null)
    const r = await escolherEConferirPdf()
    if (!r) return
    if ('erro' in r) {
      setErroDoPdf(r.erro)
      return
    }
    anexar.mutate(
      { musicaId: id, pdf: r.pdf },
      {
        onSuccess: () => mostrarToast({ texto: pdfAtual ? t('PDF trocado') : t('PDF anexado') }),
        onError: (e) => setErroDoPdf(mensagemDoErro(e)),
      },
    )
  }

  async function pedirRemocaoDoPdf() {
    setErroDoPdf(null)
    const ok = await confirmar({
      titulo: t('Remover o PDF?'),
      mensagem: t(
        'O PDF sai desta música para toda a comunidade. A cifra em texto continua, se houver. Para voltar a ter o PDF, será preciso anexá-lo de novo.',
      ),
      confirmar: t('Remover o PDF'),
      destrutivo: true,
    })
    if (!ok) return
    removerPdf.mutate(id, {
      onSuccess: () => mostrarToast({ texto: t('PDF removido') }),
      onError: (e) => setErroDoPdf(mensagemDoErro(e)),
    })
  }

  /** O link único de antes (qualquer https) só sai por aqui: os links novos moram em "Links". */
  function removerLinkAntigo() {
    editar.mutate(
      { id, versao, corpo: { link: null } },
      { onSuccess: () => mostrarToast({ texto: t('Link antigo removido') }) },
    )
  }

  function alternarArquivo() {
    const corpo =
      def.arquivo.campo === 'arquivada' ? { arquivada: !arquivado } : { ativo: arquivado }
    editar.mutate(
      { id, versao, corpo },
      {
        onSuccess: () =>
          mostrarToast({
            texto: arquivado ? t('De volta à lista') : t(def.frases.arquivado),
          }),
      },
    )
  }

  async function pedirExclusao() {
    const ok = await confirmar({
      titulo: t('Excluir {{nome}}?', { nome }),
      mensagem: t(def.frases.excluir),
      confirmar: t('Excluir'),
      destrutivo: true,
    })
    if (ok) excluir.mutate(id, { onSuccess: () => voltarOu('/conteudos') })
  }

  return (
    <Tela
      pilha
      titulo={nome}
      descricao={t(def.frases.editando)}
      acao={
        <BotaoDoCabecalho
          titulo={t('Salvar')}
          rotuloAcessivel={t('Salvar alterações')}
          carregando={editar.isPending && !alternando}
          aoPressionar={salvar}
        />
      }
    >
      <RolarAoTopoQuando pedido={editar.isError ? editar.submittedAt : 0} />
      {editar.error ? <Erro titulo={t('Não deu para salvar')} erro={editar.error} /> : null}
      <CartaoDeVidro opaco intervalo={ESPACO.e16}>
        <Formulario
          def={def}
          valores={valores}
          aoMudar={setValores}
          erros={erros}
          cifraSalva={cifraSalva}
        />
      </CartaoDeVidro>
      {linkAntigo ? (
        <CartaoDeVidro opaco sobrancelha={t('Link antigo')} intervalo={ESPACO.e12}>
          <Texto variante="corpo">{linkAntigo}</Texto>
          <Texto variante="meta" cor="textoSuave">
            {t(
              'Esta música tem um link de antes dos links do Drive e do YouTube. Ele continua aqui só para ler. Remova quando quiser.',
            )}
          </Texto>
          <Botao
            titulo={t('Remover o link antigo')}
            icone="excluir"
            variante="secundario"
            tamanho="medio"
            desabilitado={editar.isPending}
            aoPressionar={removerLinkAntigo}
          />
        </CartaoDeVidro>
      ) : null}
      {def.tipo === 'musicas' ? (
        <CampoDePdf
          atual={pdfAtual}
          escolhido={null}
          ocupado={anexar.isPending ? 'enviando' : removerPdf.isPending ? 'removendo' : null}
          erro={erroDoPdf}
          confirmada={valores[CAMPO_DA_CONFIRMACAO] === 'sim'}
          aoConfirmar={(sim) =>
            setValores({ ...valores, [CAMPO_DA_CONFIRMACAO]: sim ? 'sim' : 'nao' })
          }
          erroDaConfirmacao={erros[CAMPO_DA_CONFIRMACAO] ?? null}
          aoSemAceite={() =>
            setErros({ ...erros, [CAMPO_DA_CONFIRMACAO]: t(MENSAGEM_DE_CONFIRMAR_O_PDF) })
          }
          avisoJaNaTela={(valores['cifra'] ?? '').trim() !== ''}
          caixaJaNaTela={exigeConfirmarDireitos(def, valores, cifraSalva)}
          aoEscolher={() => void escolherPdf()}
          aoRemover={() => void pedirRemocaoDoPdf()}
        />
      ) : null}
      {/* Sair da edição sem salvar e continuar na leitura (o "Voltar" sai da tela). */}
      <Botao
        titulo={t('Cancelar')}
        variante="secundario"
        tamanho="grande"
        larguraTotal
        desabilitado={editar.isPending}
        aoPressionar={aoTerminar}
      />
      {excluir.error ? <Erro titulo={t('Não deu para excluir')} erro={excluir.error} /> : null}
      <CartaoDeVidro lista opaco>
        <Lista>
          <LinhaDeLista
            icone={arquivado ? 'confirmado' : 'material'}
            titulo={t(arquivado ? def.arquivo.reativarRotulo : def.arquivo.arquivarRotulo)}
            semSeta
            aoPressionar={editar.isPending ? undefined : alternarArquivo}
          />
          <LinhaDeLista
            icone="excluir"
            titulo={t('Excluir')}
            destrutivo
            rotuloAcessivel={t('Excluir {{nome}}', { nome })}
            aoPressionar={excluir.isPending ? undefined : () => void pedirExclusao()}
          />
        </Lista>
      </CartaoDeVidro>
    </Tela>
  )
}

/** Quem toca a música: a organização marca os músicos cadastrados e salva. */
function QuemToca({ comunidadeId, musica }: { comunidadeId: string; musica: Musica }) {
  const { t } = useIdioma()
  const musicos = useConteudos(comunidadeId, 'musicos' satisfies TipoDeConteudo)
  const [marcados, setMarcados] = useState<string[]>(() => musica.musicos.map((m) => m.id))
  const definir = useDefinirMusicos(comunidadeId)
  const mudou =
    marcados.length !== musica.musicos.length ||
    marcados.some((id) => !musica.musicos.some((m) => m.id === id))

  if (musicos.isPending) {
    return (
      <Esqueleto rotulo={t('Carregando os músicos')}>
        <LinhasDeEsqueleto />
      </Esqueleto>
    )
  }
  if (musicos.error) {
    return (
      <Aviso
        tipo={musicos.error instanceof SemConexao ? 'alerta' : 'erro'}
        titulo={t('Não deu para carregar os músicos')}
        anunciar
        acao={{ titulo: t('Tentar de novo'), aoPressionar: () => void musicos.refetch() }}
      >
        {mensagemDoErro(musicos.error)}
      </Aviso>
    )
  }
  if (musicos.data.length === 0) {
    return (
      <EstadoVazio
        icone="pessoa"
        titulo={t('Quem toca')}
        descricao={t('Cadastre os músicos da comunidade para marcar quem toca esta música.')}
        acao={{
          titulo: t('Adicionar músico'),
          icone: 'adicionar',
          variante: 'secundario',
          aoPressionar: () =>
            router.push({ pathname: '/conteudos/[tipo]/novo', params: { tipo: 'musicos' } }),
        }}
      />
    )
  }
  return (
    <CartaoDeVidro
      sobrancelha={t('Quem toca')}
      opaco
      intervalo={0}
      acoes={
        <Botao
          titulo={t('Salvar quem toca')}
          variante="secundario"
          desabilitado={!mudou}
          motivo={t('Marque ou desmarque alguém para salvar.')}
          carregando={definir.isPending}
          aoPressionar={() =>
            definir.mutate(
              { musicaId: musica.id, musicoIds: marcados },
              { onSuccess: () => mostrarToast({ texto: t('Quem toca foi salvo') }) },
            )
          }
        />
      }
    >
      {musicos.data.map((m) => (
        <CaixaDeMarcar
          key={m.id}
          rotulo={m.nomeDoMembro ?? m.nome}
          {...(m.instrumentos?.length
            ? {
                descricao: m.instrumentos
                  .map((i) => ((FUNCOES_DA_BANDA as readonly string[]).includes(i) ? t(i) : i))
                  .join(', '),
              }
            : {})}
          marcada={marcados.includes(m.id)}
          aoMudar={(sim) =>
            setMarcados((atual) => (sim ? [...atual, m.id] : atual.filter((x) => x !== m.id)))
          }
        />
      ))}
      {definir.error ? (
        <Erro titulo={t('Não deu para salvar quem toca')} erro={definir.error} />
      ) : null}
    </CartaoDeVidro>
  )
}
