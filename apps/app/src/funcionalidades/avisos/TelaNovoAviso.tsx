import { ESPACO } from '@uj/tokens'
import { useState, type ReactNode } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import type { ResumoDoMinisterio } from '@/servicos/contratoDosMinisterios'
import { mensagemDoErro } from '@/servicos/erros'
import {
  dataDoInstante,
  dataValidaOuNula,
  hojeNoFuso,
  instanteDeDataEHora,
} from '@/utilidades/datas'
import { Acordeao } from '@/ui/Acordeao'
import { Aviso } from '@/ui/Aviso'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { CampoDeData } from '@/ui/CampoDeMomento'
import { Cartao } from '@/ui/Cartao'
import { Interruptor } from '@/ui/Interruptor'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Secao } from '@/ui/Secao'
import { useConfirmarDescarte, useTravaDeEnvio, voltarOu } from '@/ui/navegacao'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { frasePraDesfazer, mostrarDesfazer, useSegundosDoDesfazer } from '@/ui/ToastComDesfazer'

import { useEstaOnline } from '../offline/ProvedorOffline'
import { useFusoDaComunidade } from '../comunidade/consultas'
import { usePode } from '../comunidade/permissoes'
import { useMinisterios } from '../ministerios/consultas'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useCriarAviso, usePessoasAAvisar, type DadosDoAviso } from './consultas'

interface ValoresDoFormulario {
  titulo: string
  texto: string
  /** Último dia no ar (`AAAA-MM-DD`, escolhido no seletor) ou vazio. */
  ate: string
}

const SEM_INTERNET_PARA_AVISAR = paraTraduzir('Precisa de internet para avisar as pessoas.')

export function valoresIniciais(
  aviso: { titulo: string; texto: string; visivelAte: string | null } | null,
  fuso: string,
): ValoresDoFormulario {
  return {
    titulo: aviso?.titulo ?? '',
    texto: aviso?.texto ?? '',
    ate: aviso?.visivelAte ? dataDoInstante(aviso.visivelAte, fuso) : '',
  }
}

/** Valida e converte; devolve os erros por campo ou os dados prontos para a API. */
export function lerFormulario(
  v: ValoresDoFormulario,
  fuso: string,
  t: Traduzir = traduzirAgora,
):
  | { erros: Partial<Record<keyof ValoresDoFormulario, string>> }
  | { dados: Omit<DadosDoAviso, 'fixado'> } {
  const erros: Partial<Record<keyof ValoresDoFormulario, string>> = {}
  if (v.titulo.trim().length < 2) erros.titulo = t('Dê um título ao aviso.')
  if (!v.texto.trim()) erros.texto = t('Escreva o aviso.')
  const data = v.ate ? dataValidaOuNula(v.ate) : null
  if (v.ate && !data) erros.ate = t('Escolha o dia de novo no calendário.')
  if (Object.keys(erros).length) return { erros }
  return {
    dados: {
      titulo: v.titulo.trim(),
      texto: v.texto.trim(),
      // Vale até o fim do dia escolhido, no fuso da comunidade.
      visivelAte: data ? instanteDeDataEHora(data, '23:59', fuso) : null,
    },
  }
}

/**
 * Título e recado sempre à vista; "Mostrar até" fica em "Mais opções", fechado: dois campos e um
 * botão bastam para a maioria dos avisos (UX, fluxo g). O seletor de data é nativo.
 */
export function CamposDoAviso({
  valores,
  aoMudar,
  erros,
  fuso,
  antesDeMaisOpcoes,
}: {
  valores: ValoresDoFormulario
  aoMudar: (v: ValoresDoFormulario) => void
  erros: Partial<Record<keyof ValoresDoFormulario, string>>
  fuso: string
  /** Entre o recado e "Mais opções" (no aviso novo, "Fixar" e "Tocar", à vista). */
  antesDeMaisOpcoes?: ReactNode
}) {
  const { t } = useIdioma()
  return (
    <>
      <Campo
        rotulo={t('Título')}
        exemplo={t('Ex.: Ensaio às 15:00')}
        value={valores.titulo}
        onChangeText={(titulo) => aoMudar({ ...valores, titulo })}
        erro={erros.titulo ?? null}
        maxLength={120}
      />
      <Campo
        rotulo={t('Recado')}
        exemplo={t('Escreva em poucas palavras')}
        value={valores.texto}
        onChangeText={(texto) => aoMudar({ ...valores, texto })}
        erro={erros.texto ?? null}
        multiline
        maxLength={5000}
        mostrarContador
      />
      {antesDeMaisOpcoes}
      <Acordeao
        recuo={0}
        rotuloRecolhido={t('Mais opções. Recolhido, toque para ver.')}
        rotuloAberto={t('Mais opções. Aberto, toque para recolher.')}
        cabecalho={() => <Texto variante="tituloItem">{t('Mais opções')}</Texto>}
      >
        <View style={{ gap: ESPACO.e16, paddingTop: ESPACO.e8 }}>
          <CampoDeData
            rotulo={t('Mostrar até')}
            opcional
            ajuda={t(
              'Depois deste dia o aviso sai do ar sozinho. Sem data, fica até você tirar do ar.',
            )}
            valor={valores.ate || null}
            minimo={hojeNoFuso(fuso)}
            aoMudar={(ate) => aoMudar({ ...valores, ate })}
            erro={erros.ate ?? null}
          />
          {valores.ate ? (
            <Botao
              titulo={t('Sem data final')}
              variante="terciario"
              alinhado
              aoPressionar={() => aoMudar({ ...valores, ate: '' })}
            />
          ) : null}
        </View>
      </Acordeao>
      {/* O erro do dia escolhido não pode ficar escondido com "Mais opções" fechado. */}
      {erros.ate ? (
        <Aviso tipo="erro" titulo={t('Mostrar até')} anunciar>
          {erros.ate}
        </Aviso>
      ) : null}
    </>
  )
}

/**
 * Rota `/avisos/novo` (versão C, D134): "Para quem" (a comunidade toda ou um ministério), Título,
 * Recado, "Fixar no alto do Mural" e "Tocar no celular" à vista, e o botão diz quantas pessoas
 * recebem ("Mandar para 15 pessoas"). Mandar avisa gente, então o envio **espera 10 s** com
 * "Desfazer": a tela fica como está, e só ao fim a chamada sai. "Guardar rascunho" (ninguém é
 * avisado) fica embaixo, como saída menos comum. Sem internet, o botão fica desabilitado com o
 * motivo e o texto fica só na tela.
 */
export function TelaNovoAviso() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const pode = usePode()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Novo aviso')}>
        <SemComunidade oQue={t('o novo aviso')} />
      </Tela>
    )
  }
  if (!pode('aviso', 'publicar')) {
    return (
      <Tela pilha titulo={t('Novo aviso')}>
        <Aviso tipo="info" titulo={t('Só a organização publica avisos')}>
          {t(
            'Organizadores e administradores escrevem os avisos. Você recebe cada um no Início e na aba Comunidade.',
          )}
        </Aviso>
      </Tela>
    )
  }
  return <Formulario comunidadeId={comunidadeAtiva.id} />
}

/** O valor da pílula "Toda a comunidade" (os outros são ids de ministério). */
export const TODA_A_COMUNIDADE = 'todos'

/** "Mandar para 15 pessoas"; sem ninguém para avisar (ou sem a conta feita), só "Mandar". */
export function rotuloDeMandar(pessoas: number | null, t: Traduzir = traduzirAgora): string {
  if (!pessoas) return t('Mandar')
  return t('Mandar para {{n}} pessoa', { n: pessoas, plural: 'Mandar para {{n}} pessoas' })
}

/**
 * Quantas pessoas o aviso alcança: a comunidade sem quem manda ou, num ministério, quem participa
 * dele sem quem manda. `null` enquanto a contagem não chegou.
 */
export function pessoasDoAviso(
  para: string,
  daComunidade: number | null,
  ministerios: readonly Pick<ResumoDoMinisterio, 'id' | 'pessoas' | 'minhaFuncao'>[] | undefined,
): number | null {
  if (para === TODA_A_COMUNIDADE) return daComunidade
  const m = ministerios?.find((x) => x.id === para)
  if (!m) return null
  return Math.max(0, m.pessoas - (m.minhaFuncao ? 1 : 0))
}

function Formulario({ comunidadeId }: { comunidadeId: string }) {
  const { t } = useIdioma()
  const fuso = useFusoDaComunidade()
  const online = useEstaOnline()
  const daComunidade = usePessoasAAvisar(comunidadeId)
  const ministerios = useMinisterios(comunidadeId)
  const segundosDoDesfazer = useSegundosDoDesfazer()
  const [valores, setValores] = useState(() => valoresIniciais(null, fuso))
  const [para, setPara] = useState(TODA_A_COMUNIDADE)
  const [fixado, setFixado] = useState(false)
  const [tocar, setTocar] = useState(false)
  const [erros, setErros] = useState<Partial<Record<keyof ValoresDoFormulario, string>>>({})
  // O aviso já foi "mandado" na tela e espera a contagem do Desfazer.
  const [esperando, setEsperando] = useState(false)
  const criar = useCriarAviso(comunidadeId)
  const trava = useTravaDeEnvio()
  const temConteudo = !!valores.titulo.trim() || !!valores.texto.trim() || !!valores.ate || fixado
  // Quem saiu da tela durante a espera quis mandar: não pergunta se quer descartar.
  const liberar = useConfirmarDescarte(temConteudo && !esperando)
  const lista = ministerios.data?.ministerios
  const aAvisar = pessoasDoAviso(para, daComunidade, lista)
  const pilulas = [
    { valor: TODA_A_COMUNIDADE, rotulo: t('Toda a comunidade') },
    ...(lista ?? []).map((m) => ({ valor: m.id, rotulo: m.nome })),
  ]

  function enviar(publicar: boolean, dados: Omit<DadosDoAviso, 'fixado'>) {
    // Um aviso por envio: o segundo toque, antes da resposta, não cria outro (com push de novo).
    if (!trava.pegar()) return
    criar.mutate(
      {
        ...dados,
        fixado: publicar && fixado,
        publicar,
        tocar,
        ministerioId: para === TODA_A_COMUNIDADE ? null : para,
      },
      {
        onSuccess: () => {
          mostrarToast({
            texto: publicar
              ? aAvisar
                ? t('Aviso mandado para {{n}} pessoa.', {
                    n: aAvisar,
                    plural: 'Aviso mandado para {{n}} pessoas.',
                  })
                : t('Aviso mandado.')
              : t('Rascunho guardado'),
          })
          liberar()
          voltarOu('/avisos')
        },
        onError: () => {
          trava.soltar()
          setEsperando(false)
        },
      },
    )
  }

  function salvar(publicar: boolean) {
    const r = lerFormulario(valores, fuso, t)
    if ('erros' in r) {
      setErros(r.erros)
      return
    }
    setErros({})
    if (!publicar) {
      enviar(false, r.dados)
      return
    }
    setEsperando(true)
    mostrarDesfazer({
      texto: aAvisar
        ? t('Mandando para {{n}} pessoa.', { n: aAvisar, plural: 'Mandando para {{n}} pessoas.' })
        : t('Mandando o aviso.'),
      // Só aqui a chamada sai: se o app for encerrado antes, nada foi mandado nem avisado.
      aoConfirmar: () => enviar(true, r.dados),
      aoDesfazer: () => setEsperando(false),
    })
  }

  const ocupado = criar.isPending || esperando
  const semInternet = t(SEM_INTERNET_PARA_AVISAR)
  return (
    <Tela
      pilha
      titulo={t('Novo aviso')}
      barraDeAcao={
        <BarraDeAcao>
          <Botao
            titulo={rotuloDeMandar(aAvisar, t)}
            tamanho="grande"
            // Na espera do Desfazer, já está "mandando": a chamada sai quando o tempo acaba.
            carregando={esperando || (criar.isPending && criar.variables?.publicar === true)}
            desabilitado={ocupado || !online}
            {...(online ? {} : { motivo: semInternet })}
            dica={`${t('Quem recebe vê o aviso no Mural e, se tiver ligado, no celular.')} ${frasePraDesfazer(segundosDoDesfazer, t)}`}
            aoPressionar={() => salvar(true)}
          />
        </BarraDeAcao>
      }
    >
      <RolarAoTopoQuando pedido={criar.isError ? criar.submittedAt : 0} />
      {criar.error ? (
        <Aviso tipo="erro" titulo={t('Não deu para mandar')} anunciar>
          {`${mensagemDoErro(criar.error)} ${t('Seu texto continua aqui. Tente de novo.')}`}
        </Aviso>
      ) : null}
      <Secao titulo={t('Para quem')}>
        <PilulasDeFiltro
          rotulo={t('Para quem')}
          pilulas={pilulas}
          selecionadas={[para]}
          aoMudar={([v]) => v && setPara(v)}
          quebrar
        />
      </Secao>
      <CamposDoAviso
        valores={valores}
        aoMudar={setValores}
        erros={erros}
        fuso={fuso}
        antesDeMaisOpcoes={
          <Cartao>
            <Interruptor
              rotulo={t('Fixar no alto do Mural')}
              descricao={t('Fica lá até você tirar')}
              ligado={fixado}
              aoMudar={setFixado}
            />
            <Interruptor
              rotulo={t('Tocar no celular')}
              descricao={
                tocar
                  ? t('Ligado, o celular toca quando o aviso chega')
                  : t('Desligado, o aviso chega em silêncio')
              }
              ligado={tocar}
              aoMudar={setTocar}
            />
          </Cartao>
        }
      />
      <Botao
        titulo={t('Guardar rascunho')}
        variante="terciario"
        alinhado
        carregando={criar.isPending && criar.variables?.publicar === false}
        desabilitado={ocupado}
        dica={t('Ninguém é avisado. O rascunho fica na lista de avisos.')}
        aoPressionar={() => salvar(false)}
      />
    </Tela>
  )
}
