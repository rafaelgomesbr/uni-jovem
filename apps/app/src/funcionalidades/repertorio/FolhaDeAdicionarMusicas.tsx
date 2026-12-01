import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'

import { paraTraduzir, traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { Musica } from '@/servicos/contratoDosModulos'
import { mensagemDoErro } from '@/servicos/erros'
import { anunciar } from '@/ui/anunciar'
import { Botao } from '@/ui/Botao'
import { CampoDeBusca } from '@/ui/Campo'
import { Chip } from '@/ui/Chip'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { usePode, usePodeCadastrarMusica } from '../comunidade/permissoes'
import { textoDoPdfQueNaoFoi } from '../conteudos/CampoDePdf'
import { CamposDaMusicaNova, Erro, useFormularioDeMusica } from '../conteudos/FormularioDeConteudo'
import { useAnexarPdf, useConteudos } from '../conteudos/consultas'
import { VazioComSol } from '../inscricoes/VazioComSol'
import { FolhaComRodape } from './FolhaComRodape'
import { useAdicionarMusicas, useCadastrarMusicaNoRepertorio } from './consultas'

/** Busca sem acento e sem caixa. */
function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR')
}

/** Até onde o título digitado na busca aparece no botão ("Cadastrar “Oceanos”"). */
const LIMITE_DO_TITULO_NO_BOTAO = 40

/**
 * Sem nada digitado, quantas músicas a folha mostra (as últimas cadastradas). A biblioteca cresce
 * e a lista inteira não cabe na folha (pedido do dono, 01/12/2026): o resto se acha pela busca.
 */
export const LIMITE_SEM_BUSCA = 8
/** Com a busca, quantas músicas a folha mostra no máximo; passou disso, pede mais letras. */
export const LIMITE_DA_BUSCA = 30
/** Espera o dedo parar antes de anunciar a contagem, para o leitor de tela não falar a cada letra. */
const PAUSA_DO_ANUNCIO_MS = 700

/** A mais nova primeiro. Comparação de texto: o ISO ordena igual à data. */
function maisNovaPrimeiro(a: Pick<Musica, 'criadoEm'>, b: Pick<Musica, 'criadoEm'>): number {
  return a.criadoEm < b.criadoEm ? 1 : a.criadoEm > b.criadoEm ? -1 : 0
}

/**
 * Anuncia a contagem da busca quando a pessoa para de digitar. O leitor de tela é um sistema
 * externo à tela, por isso o efeito; a espera evita um anúncio por letra.
 */
function useAnunciarDepoisDaPausa(texto: string | null) {
  useEffect(() => {
    if (!texto) return
    const espera = setTimeout(() => anunciar(texto), PAUSA_DO_ANUNCIO_MS)
    return () => clearTimeout(espera)
  }, [texto])
}

export const TEXTO_DO_BOTAO_DE_CADASTRAR = paraTraduzir('Cadastrar nova música')
export const TEXTO_DE_SALVAR_E_ADICIONAR = paraTraduzir(
  'Salvar na biblioteca e adicionar ao repertório',
)
/** Para quem não cadastra música (nem organiza, nem lidera ministério): o caminho, sem botão morto. */
export const TEXTO_PECA_A_ORGANIZACAO = paraTraduzir('Peça à organização para cadastrar a música.')
export const TEXTO_DA_BIBLIOTECA = paraTraduzir(
  'Toda música cadastrada fica na biblioteca da comunidade, para usar de novo nos próximos encontros. Para tirá-la só deste repertório, use "Tirar do repertório" na linha da música.',
)

/** `Cadastrar “Oceanos”`: o botão da busca que não achou, com o título cortado se for longo. */
export function rotuloDeCadastrarDaBusca(titulo: string, t: Traduzir = traduzirAgora): string {
  const limpo = titulo.trim()
  const curto =
    limpo.length > LIMITE_DO_TITULO_NO_BOTAO
      ? `${limpo.slice(0, LIMITE_DO_TITULO_NO_BOTAO)}…`
      : limpo
  return t('Cadastrar “{{titulo}}”', { titulo: curto })
}

interface Props {
  aberta: boolean
  aoFechar: () => void
  comunidadeId: string
  eventoId: string
  /** Músicas que já estão no repertório (não aparecem para marcar de novo). */
  jaNoRepertorio: ReadonlySet<string>
}

/**
 * "Adicionar músicas" ao repertório do encontro (D80). Duas telas na MESMA folha, sem voltas:
 *
 * 1. ESCOLHER: no alto, "Cadastrar nova música" (ou `Cadastrar “texto”` quando a busca não achou
 *    nada com esse título), para quem pode cadastrar (a organização e quem lidera algum ministério);
 *    os demais leem "Peça à organização para cadastrar a música". Depois a busca e a lista da
 *    biblioteca para marcar várias: sem nada digitado, só as últimas cadastradas (até
 *    LIMITE_SEM_BUSCA) e a frase que leva à busca, com quantas faltam; com a busca, até
 *    LIMITE_DA_BUSCA. As marcadas que saíram da vista ficam em "Escolhidas", no topo. O
 *    botão que conclui ("Adicionar 3 músicas") fica FIXO embaixo, fora da rolagem. Com a biblioteca
 *    toda usada, a folha diz "Todas as músicas já estão aqui. Quer cadastrar uma nova?" com o botão.
 * 2. CADASTRAR: o formulário curto da Biblioteca (título, artista, tom, links do Drive e do YouTube,
 *    cifra e PDF, com o aceite de direitos só quando há cifra ou PDF), e "Salvar na biblioteca e
 *    adicionar ao repertório" cria a música E a põe neste repertório numa ação só. Toda música fica
 *    na biblioteca (o repertório guarda uma referência a ela), e a folha explica isso.
 */
export function FolhaDeAdicionarMusicas({
  aberta,
  aoFechar,
  comunidadeId,
  eventoId,
  jaNoRepertorio,
}: Props) {
  const { t } = useIdioma()
  const musicas = useConteudos(comunidadeId, 'musicas', aberta)
  const adicionar = useAdicionarMusicas(comunidadeId, eventoId)
  const cadastrar = useCadastrarMusicaNoRepertorio(comunidadeId, eventoId)
  const anexar = useAnexarPdf(comunidadeId)
  const form = useFormularioDeMusica()
  const podeCadastrar = usePodeCadastrarMusica()
  // Editar música na biblioteca é da organização, nunca da liderança: a pergunta vai sem o
  // ministério do encontro (o texto do PDF que falhou aponta o caminho de cada um).
  const gerencia = usePode({ ministerio: null })('conteudo', 'gerenciar')
  const [cadastrando, setCadastrando] = useState(false)
  const [busca, setBusca] = useState('')
  const [marcadas, setMarcadas] = useState<readonly string[]>([])
  const termo = normalizar(busca.trim())

  const todas = musicas.data ?? []
  const naoUsadas = todas.filter((m) => !m.arquivada && !jaNoRepertorio.has(m.id))
  const achadas = termo
    ? naoUsadas.filter((m) => normalizar(`${m.titulo} ${m.artista ?? ''}`).includes(termo))
    : naoUsadas
  // Sem busca e com mais músicas do que cabem: as últimas cadastradas (a lista não traz quantas
  // vezes cada uma foi tocada). Com busca: as achadas, até LIMITE_DA_BUSCA.
  const cortaSemBusca = !termo && naoUsadas.length > LIMITE_SEM_BUSCA
  const naLista = termo
    ? achadas.slice(0, LIMITE_DA_BUSCA)
    : cortaSemBusca
      ? [...naoUsadas].sort(maisNovaPrimeiro).slice(0, LIMITE_SEM_BUSCA)
      : naoUsadas
  const idsNaLista = new Set(naLista.map((m) => m.id))
  // A que já foi marcada e não está à vista (achada numa busca já apagada) fica no topo, para dar
  // para desmarcar. A que está à vista não pula de lugar ao ser marcada.
  const escolhidas = marcadas.flatMap((id) => {
    const m = idsNaLista.has(id) ? undefined : naoUsadas.find((x) => x.id === id)
    return m ? [m] : []
  })
  const foraDaTela = naoUsadas.filter(
    (m) => !idsNaLista.has(m.id) && !marcadas.includes(m.id),
  ).length
  useAnunciarDepoisDaPausa(
    termo && !musicas.isPending
      ? achadas.length === 0
        ? t('Nenhuma música com essa busca. As que já estão no repertório não aparecem.')
        : t('{{n}} música encontrada', { n: achadas.length, plural: '{{n}} músicas encontradas' })
      : null,
  )
  // Busca sem uma música com este título (nem as que já estão no repertório): vira "Cadastrar “texto”".
  const tituloDaBusca =
    termo && !todas.some((m) => normalizar(m.titulo) === termo) ? busca.trim().slice(0, 120) : ''
  const bibliotecaVazia = !musicas.isPending && !musicas.error && todas.length === 0
  const tudoUsado =
    !musicas.isPending && !musicas.error && todas.length > 0 && !termo && naoUsadas.length === 0

  function alternar(id: string) {
    setMarcadas((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]))
  }

  function fechar() {
    setBusca('')
    setMarcadas([])
    setCadastrando(false)
    form.reiniciar()
    aoFechar()
  }

  function abrirCadastro(titulo: string) {
    form.reiniciar(titulo)
    setCadastrando(true)
  }

  function confirmar() {
    adicionar.mutate(marcadas, {
      onSuccess: (n) => {
        mostrarToast({
          texto:
            n === 1
              ? t('Música adicionada ao repertório.')
              : t('{{n}} músicas adicionadas ao repertório.', { n }),
        })
        fechar()
      },
    })
  }

  /** Cria a música e a põe no repertório numa chamada; o PDF, que vai como arquivo, vai em seguida. */
  async function salvarENesteRepertorio() {
    const corpo = form.preparar()
    if (!corpo) return
    let criada: { musicaId: string }
    try {
      criada = await cadastrar.mutateAsync(corpo)
    } catch {
      return // `cadastrar.error` mostra o motivo na tela.
    }
    const titulo = String(corpo['titulo'] ?? '')
    if (form.pdf) {
      try {
        await anexar.mutateAsync({ musicaId: criada.musicaId, pdf: form.pdf })
      } catch {
        // A música já está salva e no repertório: não se perde o trabalho. O PDF se anexa depois,
        // pelo caminho que existe para quem a cadastrou (C1), e o toast já abre a música.
        mostrarToast({
          texto: textoDoPdfQueNaoFoi({ gerencia, titulo }, t),
          tipo: 'info',
          acao: {
            titulo: t('Abrir a música'),
            aoPressionar: () =>
              router.push({
                pathname: '/conteudos/[tipo]/[itemId]',
                params: { tipo: 'musicas', itemId: criada.musicaId },
              }),
          },
        })
        fechar()
        return
      }
    }
    mostrarToast({ texto: t('“{{titulo}}” entrou na biblioteca e neste repertório.', { titulo }) })
    fechar()
  }

  function linhaDaMusica(m: Musica) {
    const marcada = marcadas.includes(m.id)
    const descricao = [
      m.tom ? t('Tom {{tom}}', { tom: m.tom }) : null,
      m.artista ? t('de {{artista}}', { artista: m.artista }) : null,
      m.temCifra === false && !m.temPdf ? t('Sem cifra') : null,
    ]
      .filter(Boolean)
      .join(' · ')
    return (
      <LinhaDeLista
        key={m.id}
        icone="musica"
        titulo={m.titulo}
        {...(descricao ? { descricao } : {})}
        marcada={marcada}
        semSeta
        extra={marcada ? <Chip situacao="aceitou" texto={t('Marcada')} /> : undefined}
        rotuloAcessivel={`${m.titulo}${descricao ? `. ${descricao}` : ''}. ${
          marcada ? t('Marcada. Toque para desmarcar.') : t('Não marcada. Toque para marcar.')
        }`}
        aoPressionar={() => alternar(m.id)}
      />
    )
  }

  const entraram = (adicionar.error as { entraram?: number } | null)?.entraram ?? 0
  const ocupadoCadastrando = cadastrar.isPending || anexar.isPending

  const rodape =
    cadastrando && podeCadastrar ? (
      <Botao
        titulo={t(TEXTO_DE_SALVAR_E_ADICIONAR)}
        tamanho="grande"
        larguraTotal
        carregando={ocupadoCadastrando}
        aoPressionar={() => void salvarENesteRepertorio()}
      />
    ) : naoUsadas.length > 0 ? (
      <Botao
        titulo={
          marcadas.length === 0
            ? t('Marque as músicas')
            : t('Adicionar {{n}} música', { n: marcadas.length, plural: 'Adicionar {{n}} músicas' })
        }
        tamanho="grande"
        larguraTotal
        desabilitado={marcadas.length === 0}
        carregando={adicionar.isPending}
        aoPressionar={confirmar}
      />
    ) : undefined

  return (
    <FolhaComRodape
      aberta={aberta}
      titulo={cadastrando ? t('Nova música') : t('Adicionar músicas')}
      aoFechar={fechar}
      {...(rodape ? { rodape } : {})}
    >
      {cadastrando && podeCadastrar ? (
        <View style={{ gap: ESPACO.e16 }}>
          <Botao
            titulo={t('Voltar à lista')}
            icone="voltar"
            variante="terciario"
            alinhado
            desabilitado={ocupadoCadastrando}
            aoPressionar={() => setCadastrando(false)}
          />
          <Texto variante="corpo" cor="textoSuave">
            {t('Ela entra na biblioteca da comunidade e no fim deste repertório, de uma vez só.')}
          </Texto>
          <CamposDaMusicaNova form={form} enviandoPdf={anexar.isPending} resumido />
          {cadastrar.error ? (
            <Erro titulo={t('A música não foi salva')} erro={cadastrar.error} />
          ) : null}
          <Texto variante="legenda" cor="textoSuave">
            {t(TEXTO_DA_BIBLIOTECA)}
          </Texto>
        </View>
      ) : (
        <>
          <View style={{ gap: ESPACO.e8 }}>
            {!podeCadastrar ? (
              tudoUsado || bibliotecaVazia || tituloDaBusca ? (
                <Texto variante="corpo">
                  {tudoUsado
                    ? t(
                        'Todas as músicas da biblioteca já estão aqui. Peça à organização para cadastrar a música.',
                      )
                    : bibliotecaVazia
                      ? t(
                          'A biblioteca ainda não tem músicas. Peça à organização para cadastrar a música.',
                        )
                      : t('Não achou “{{titulo}}”? Peça à organização para cadastrar a música.', {
                          titulo: tituloDaBusca,
                        })}
                </Texto>
              ) : (
                <Texto variante="legenda" cor="textoSuave">
                  {t('Não achou a música? Peça à organização para cadastrar a música.')}
                </Texto>
              )
            ) : (
              <>
                {tudoUsado ? (
                  <Texto variante="corpo">
                    {t('Todas as músicas já estão aqui. Quer cadastrar uma nova?')}
                  </Texto>
                ) : bibliotecaVazia ? (
                  <Texto variante="corpo">
                    {t(
                      'A biblioteca ainda não tem músicas. Cadastre a primeira: ela entra na biblioteca e neste repertório.',
                    )}
                  </Texto>
                ) : null}
                <Botao
                  titulo={
                    tituloDaBusca
                      ? rotuloDeCadastrarDaBusca(tituloDaBusca, t)
                      : t(TEXTO_DO_BOTAO_DE_CADASTRAR)
                  }
                  rotuloAcessivel={
                    tituloDaBusca
                      ? t('Cadastrar a música {{titulo}}', { titulo: tituloDaBusca })
                      : t(TEXTO_DO_BOTAO_DE_CADASTRAR)
                  }
                  icone="adicionar"
                  tamanho="grande"
                  larguraTotal
                  variante={
                    tudoUsado || bibliotecaVazia || achadas.length === 0 ? 'primario' : 'secundario'
                  }
                  aoPressionar={() => abrirCadastro(tituloDaBusca)}
                />
                {!tudoUsado && !bibliotecaVazia && !tituloDaBusca ? (
                  <Texto variante="legenda" cor="textoSuave">
                    {t(
                      'Não achou a música? Cadastre aqui: ela entra na biblioteca e neste repertório.',
                    )}
                  </Texto>
                ) : null}
              </>
            )}
          </View>

          {musicas.isPending ? (
            <Esqueleto rotulo={t('Carregando as músicas')}>
              <LinhaDeEsqueleto altura={56} />
              <LinhaDeEsqueleto altura={56} />
            </Esqueleto>
          ) : musicas.error ? (
            <VazioComSol
              titulo={t('Não deu para carregar as músicas')}
              descricao={mensagemDoErro(musicas.error)}
              acao={{ titulo: t('Tentar de novo'), aoPressionar: () => void musicas.refetch() }}
            />
          ) : todas.length > 0 ? (
            <>
              <CampoDeBusca rotulo={t('Buscar na biblioteca')} valor={busca} aoMudar={setBusca} />
              {adicionar.error ? (
                <AvisoDeFalha
                  erro={adicionar.error}
                  titulo={
                    entraram > 0
                      ? t('Só {{n}} música entrou', {
                          n: entraram,
                          plural: 'Só {{n}} músicas entraram',
                        })
                      : t('A música não entrou')
                  }
                />
              ) : null}
              {escolhidas.length > 0 ? (
                <View style={{ gap: ESPACO.e8 }}>
                  <Texto variante="tituloItem" nivel={3} accessibilityRole="header">
                    {t('Escolhidas')}
                  </Texto>
                  <Lista>{escolhidas.map(linhaDaMusica)}</Lista>
                </View>
              ) : null}
              {achadas.length === 0 ? (
                termo ? (
                  <Texto variante="corpo" cor="textoSuave">
                    {t(
                      'Nenhuma música com essa busca. As que já estão no repertório não aparecem.',
                    )}
                  </Texto>
                ) : null
              ) : cortaSemBusca ? (
                <View style={{ gap: ESPACO.e8 }}>
                  <Texto variante="tituloItem" nivel={3} accessibilityRole="header">
                    {t('Últimas cadastradas')}
                  </Texto>
                  <Lista>{naLista.map(linhaDaMusica)}</Lista>
                </View>
              ) : (
                <Lista>{naLista.map(linhaDaMusica)}</Lista>
              )}
              {termo ? (
                achadas.length > naLista.length ? (
                  <Texto variante="corpo" cor="textoSuave">
                    {t(
                      'Mostrando {{n}} de {{total}} músicas. Digite mais letras para ver as outras.',
                      { n: naLista.length, total: achadas.length },
                    )}
                  </Texto>
                ) : null
              ) : foraDaTela > 0 ? (
                // No lugar da biblioteca inteira: o caminho para achar a que não está à vista.
                <Texto variante="corpo" cor="textoSuave" testID="dica-da-busca">
                  {t(
                    'Para achar outra música, digite o nome acima. Há mais {{n}} música na biblioteca.',
                    {
                      n: foraDaTela,
                      plural:
                        'Para achar outra música, digite o nome acima. Há mais {{n}} músicas na biblioteca.',
                    },
                  )}
                </Texto>
              ) : null}
            </>
          ) : null}
        </>
      )}
    </FolhaComRodape>
  )
}
