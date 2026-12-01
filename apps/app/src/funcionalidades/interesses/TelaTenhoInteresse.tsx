import {
  AREAS_DE_INTERESSE,
  areaDeInteresse,
  areasEmOrdem,
  GRUPOS_DE_INTERESSE,
  LIMITE_DO_RECADO_DE_INTERESSE,
  type GrupoDeInteresse,
  type Idioma,
} from '@uj/dominio'
import { ESPACO, RAIO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import { mensagemDoErro } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { BotaoDoCabecalho, MotivoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { CaixaDeMarcar } from '@/ui/CaixaDeMarcar'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { Icone, type NomeDoIcone } from '@/ui/Icone'
import { useConfirmarDescarte, useTravaDeEnvio, voltarOu } from '@/ui/navegacao'
import { Sol } from '@/ui/Sol'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { mostrarToast } from '@/ui/Toast'
import { parametro } from '@/utilidades/parametros'

import { useTravaDeGravacao } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { areasEmFraseNoIdioma } from './ConviteDoInteresse'
import {
  useLembrarLideres,
  useMeusInteresses,
  useSalvarInteresses,
  type MeusInteresses,
} from './consultas'

/** O ícone de cada grupo de áreas: forma ao lado do nome, nunca o único sinal. */
export const ICONE_DO_GRUPO: Record<GrupoDeInteresse, NomeDoIcone> = {
  criancas: 'criancas',
  jovens: 'jovens',
  culto: 'musica',
  ensino: 'ensino',
  cuidado: 'coracao',
  bastidores: 'bastidores',
}

/** "1 área marcada", "3 áreas marcadas". */
export function textoDasMarcadas(n: number, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  if (n === 0) return t('Nenhuma área marcada ainda')
  return t('{{n}} área marcada', { n, plural: '{{n}} áreas marcadas' })
}

/**
 * As áreas que chegam pela rota (`?areas=musica_cantar,musica_tocar`), vindas do "Quero participar"
 * da página do ministério: só as do catálogo, sem repetir, na ordem dele. O resto é ignorado.
 */
export function areasDoParametro(valor: string | string[] | undefined): string[] {
  const texto = parametro(valor)
  if (!texto) return []
  return areasEmOrdem(
    texto
      .split(',')
      .map((a) => a.trim())
      .filter((a) => areaDeInteresse(a) !== undefined),
  )
}

/**
 * Rota `/tenho-interesse` (D85): a pessoa marca as áreas da igreja em que gostaria de servir,
 * em grupos (Crianças, Jovens, Louvor e culto, Ensino, Cuidado, Bastidores), e pode deixar um
 * recado. A liderança vê em "Quem quer ajudar". Muda quando quiser; nada marcado tira a pessoa
 * da lista. Com `?areas=`, a tela já abre com essas áreas marcadas, mas nada é salvo sozinho: a
 * pessoa confere e toca em Salvar.
 */
export function TelaTenhoInteresse() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Tenho interesse')}>
        <SemComunidade oQue={t('o Tenho interesse')} />
      </Tela>
    )
  }
  return <Carregar comunidadeId={comunidadeAtiva.id} nomeDaComunidade={comunidadeAtiva.nome} />
}

function Carregar({
  comunidadeId,
  nomeDaComunidade,
}: {
  comunidadeId: string
  nomeDaComunidade: string
}) {
  const { t } = useIdioma()
  const meus = useMeusInteresses(comunidadeId)
  const sugeridas = areasDoParametro(useLocalSearchParams<{ areas?: string }>().areas)
  if (meus.isPending) {
    return (
      <Tela pilha titulo={t('Tenho interesse')}>
        <Esqueleto rotulo={t('Carregando as áreas')}>
          <View style={{ gap: ESPACO.e16 }}>
            <LinhaDeEsqueleto altura={88} />
            <LinhaDeEsqueleto altura={88} />
            <LinhaDeEsqueleto altura={88} />
          </View>
        </Esqueleto>
      </Tela>
    )
  }
  if (!meus.data) {
    return (
      <Tela pilha titulo={t('Tenho interesse')}>
        <AvisoDeFalha
          erro={meus.error}
          titulo={t('Não deu para abrir as áreas.')}
          mensagem={t('Confira a internet e tente de novo.')}
          aoTentarDeNovo={() => void meus.refetch()}
        />
      </Tela>
    )
  }
  return (
    <Formulario
      comunidadeId={comunidadeId}
      nomeDaComunidade={nomeDaComunidade}
      inicial={meus.data}
      sugeridas={sugeridas}
    />
  )
}

function Formulario({
  comunidadeId,
  nomeDaComunidade,
  inicial,
  sugeridas,
}: {
  comunidadeId: string
  nomeDaComunidade: string
  inicial: MeusInteresses
  /** As áreas que vieram pela rota: entram marcadas, sem salvar. */
  sugeridas: readonly string[]
}) {
  const { t, idioma } = useIdioma()
  // Só as que ela ainda não tinha: são essas que o aviso do alto cita.
  const [novasSugeridas] = useState(() => sugeridas.filter((a) => !inicial.areas.includes(a)))
  // Veio pelo "Quero participar" com tudo já marcado: Salvar não teria o que mudar, então a tela
  // oferece avisar os líderes de novo (C4), em vez de deixar a pessoa sem saída.
  const [jaMarcadas] = useState(() => sugeridas.length > 0 && novasSugeridas.length === 0)
  const [marcadas, setMarcadas] = useState<ReadonlySet<string>>(
    () => new Set([...inicial.areas, ...novasSugeridas]),
  )
  const [recado, setRecado] = useState(inicial.observacao ?? '')
  const salvar = useSalvarInteresses(comunidadeId)
  const { conta } = useSessao()
  const trava = useTravaDeEnvio()
  // ADR 0011: só para consulta, salvar o interesse trava com o motivo (dá para ver, não gravar).
  const consulta = useTravaDeGravacao()
  const areas = areasEmOrdem([...marcadas])
  const mudou =
    areas.join(',') !== areasEmOrdem(inicial.areas).join(',') ||
    recado.trim() !== (inicial.observacao ?? '')
  const liberar = useConfirmarDescarte(mudou)
  const { cores } = useTema()

  function alternar(id: string, marcada: boolean) {
    setMarcadas((atual) => {
      const nova = new Set(atual)
      if (marcada) nova.add(id)
      else nova.delete(id)
      return nova
    })
  }

  function enviar() {
    if (!trava.pegar()) return
    salvar.mutate(
      { areas, observacao: recado.trim() || null },
      {
        onSuccess: () => {
          mostrarToast({
            texto:
              areas.length > 0
                ? t('Pronto! A liderança já sabe onde você quer ajudar.')
                : t('Seus interesses foram apagados.'),
          })
          liberar()
          voltarOu('/comunidade')
        },
        onError: trava.soltar,
      },
    )
  }

  return (
    <Tela
      pilha
      titulo={t('Tenho interesse')}
      acao={
        <BotaoDoCabecalho
          titulo={t('Salvar')}
          carregando={salvar.isPending}
          desabilitado={consulta.travado || !mudou}
          motivo={consulta.motivo ?? t('Marque ou desmarque uma área para salvar.')}
          aoPressionar={enviar}
        />
      }
    >
      {consulta.motivo ? <MotivoDoCabecalho>{consulta.motivo}</MotivoDoCabecalho> : null}
      {/* O "Salvar" fica no topo: o erro aparece logo abaixo dele, e a tela sobe até lá. */}
      <RolarAoTopoQuando pedido={salvar.isError ? salvar.submittedAt : 0} />
      {salvar.error ? (
        <Aviso tipo="erro" titulo={t('Não deu para salvar')} anunciar>
          {mensagemDoErro(salvar.error)}
        </Aviso>
      ) : null}
      <CartaoDeVidro>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e16 }}>
          <Sol pose="pleno" lado={64} />
          <View style={{ flex: 1, minWidth: 0, gap: ESPACO.e4 }}>
            <Texto variante="tituloCartao" accessibilityRole="header">
              {t('Onde você quer servir?')}
            </Texto>
            <Texto variante="corpo" cor="textoSuave">
              {t(
                'Marque as áreas em que você gostaria de ajudar em {{comunidade}}. A liderança vê e pode chamar você. Dá para mudar quando quiser.',
                { comunidade: nomeDaComunidade },
              )}
            </Texto>
          </View>
        </View>
        <ContagemDeMarcadas n={areas.length} />
        {areas.length > 0 ? (
          <Texto variante="apoio" cor="textoSuave">
            {textoDeQuemVe(!!conta?.whatsapp, idioma)}
          </Texto>
        ) : null}
      </CartaoDeVidro>
      {jaMarcadas ? <AvisarDeNovo comunidadeId={comunidadeId} areas={sugeridas} /> : null}
      {novasSugeridas.length > 0 ? (
        <Aviso tipo="info" titulo={t('Já marcamos para você')} anunciar>
          {t(
            '{{areas}}. Confira e toque em Salvar para a liderança saber. Se não quiser, desmarque.',
            { areas: areasEmFraseNoIdioma(novasSugeridas, 99, idioma) },
          )}
        </Aviso>
      ) : null}
      <RetornoDaLideranca
        acompanhamento={inicial.acompanhamento ?? null}
        temAreas={inicial.areas.length > 0}
        semWhatsapp={!conta?.whatsapp}
      />

      {GRUPOS_DE_INTERESSE.map((grupo) => (
        <View key={grupo.id} style={{ gap: ESPACO.e8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
            <Icone nome={ICONE_DO_GRUPO[grupo.id]} cor={cores.destaque} tamanho={22} />
            <Texto variante="secao" accessibilityRole="header">
              {t(grupo.nome)}
            </Texto>
          </View>
          <Cartao>
            <View style={{ gap: ESPACO.e16 }}>
              {AREAS_DE_INTERESSE.filter((a) => a.grupo === grupo.id).map((a) => (
                <CaixaDeMarcar
                  key={a.id}
                  rotulo={t(a.nome)}
                  descricao={t(a.descricao)}
                  marcada={marcadas.has(a.id)}
                  aoMudar={(m) => alternar(a.id, m)}
                />
              ))}
            </View>
          </Cartao>
        </View>
      ))}

      <CartaoDeVidro sobrancelha={t('Mais alguma coisa?')} opaco>
        <Campo
          rotulo={t('Outra área ou um recado')}
          opcional
          value={recado}
          onChangeText={setRecado}
          multiline
          maxLength={LIMITE_DO_RECADO_DE_INTERESSE}
          mostrarContador
          ajuda={t('Por exemplo: toco flauta, posso ajudar aos domingos.')}
        />
      </CartaoDeVidro>
    </Tela>
  )
}

/**
 * Antes de salvar, quem vai ver o quê (D92: o líder vê o WhatsApp de quem marcou área do
 * ministério dele). Sem WhatsApp no perfil, só o nome.
 */
export function textoDeQuemVe(temWhatsapp: boolean, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  return temWhatsapp
    ? t(
        'Os líderes dos ministérios destas áreas vão ver seu nome e seu WhatsApp para falar com você.',
      )
    : t('Os líderes dos ministérios destas áreas vão ver seu nome para falar com você.')
}

/**
 * "Você já marcou estas áreas." com "Avisar os líderes de novo" (C4): o pedido volta a "Novo" e os
 * líderes recebem o aviso, no máximo um por área a cada 24 h. A resposta diz qual dos dois.
 */
function AvisarDeNovo({ comunidadeId, areas }: { comunidadeId: string; areas: readonly string[] }) {
  const { t, idioma } = useIdioma()
  const lembrar = useLembrarLideres(comunidadeId)
  const trava = useTravaDeEnvio()
  const consulta = useTravaDeGravacao()
  const resultado = lembrar.data
  return (
    <View style={{ gap: ESPACO.e8 }}>
      <Aviso tipo="info" titulo={t('Você já marcou estas áreas.')} anunciar>
        {t('{{areas}}. Se ninguém falou com você ainda, dá para avisar os líderes de novo.', {
          areas: areasEmFraseNoIdioma([...areas], 99, idioma),
        })}
      </Aviso>
      {resultado === true ? (
        <Aviso tipo="sucesso" titulo={t('Pronto! Avisamos os líderes de novo.')} anunciar>
          {t('Eles vão ver que você quer participar.')}
        </Aviso>
      ) : resultado === false ? (
        <Aviso tipo="info" titulo={t('Já avisamos os líderes hoje.')} anunciar>
          {t('Eles já receberam o aviso nas últimas 24 horas. Amanhã dá para avisar de novo.')}
        </Aviso>
      ) : (
        <>
          {lembrar.error ? (
            <Aviso tipo="erro" titulo={t('Não deu para avisar os líderes')}>
              {mensagemDoErro(lembrar.error)}
            </Aviso>
          ) : null}
          <Botao
            titulo={t('Avisar os líderes de novo')}
            icone="sino"
            variante="secundario"
            larguraTotal
            carregando={lembrar.isPending}
            tituloCarregando={t('Avisando...')}
            desabilitado={consulta.travado}
            {...(consulta.motivo ? { motivo: consulta.motivo } : {})}
            aoPressionar={() => {
              if (!trava.pegar()) return
              lembrar.mutate(areas, { onSettled: trava.soltar })
            }}
          />
        </>
      )}
    </View>
  )
}

/** A contagem em pílula, com o check quando há alguma: forma e texto, não só cor. */
function ContagemDeMarcadas({ n }: { n: number }) {
  const { cores } = useTema()
  const { idioma } = useIdioma()
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: ESPACO.e8,
        paddingHorizontal: ESPACO.e12,
        paddingVertical: ESPACO.e8,
        borderRadius: RAIO.pilula,
        backgroundColor: n > 0 ? cores.botaoTonal : cores.superficieElevada,
      }}
    >
      {n > 0 ? <Icone nome="check" cor={cores.destaque} tamanho={16} peso="forte" /> : null}
      <Texto variante="apoio" peso="medio">
        {textoDasMarcadas(n, idioma)}
      </Texto>
    </View>
  )
}

/**
 * O que a liderança fez com o interesse (D86) e, sem WhatsApp no perfil, o convite para pôr:
 * é por ali que a liderança costuma falar (a ficha da pessoa abre o WhatsApp).
 */
export function RetornoDaLideranca({
  acompanhamento,
  temAreas,
  semWhatsapp,
}: {
  acompanhamento: MeusInteresses['acompanhamento'] | null
  temAreas: boolean
  semWhatsapp: boolean
}) {
  const { t } = useIdioma()
  if (!temAreas) return null
  const estado = acompanhamento?.estado ?? 'novo'
  return (
    <>
      {estado === 'vou_falar' ? (
        <Aviso tipo="sucesso" titulo={t('A liderança viu o seu interesse')}>
          {acompanhamento?.quemVaiFalar
            ? t('{{quem}} vai falar com você.', { quem: acompanhamento.quemVaiFalar })
            : t('Alguém da liderança vai falar com você.')}
        </Aviso>
      ) : estado === 'conversamos' ? (
        <Aviso tipo="sucesso" titulo={t('Vocês já conversaram')}>
          {t('Se quiser ajudar em outra área, é só marcar e salvar.')}
        </Aviso>
      ) : null}
      {semWhatsapp ? (
        <Aviso
          titulo={t('Quer que falem com você pelo WhatsApp?')}
          acao={{
            titulo: t('Colocar meu WhatsApp'),
            aoPressionar: () => router.push('/editar-perfil'),
          }}
        >
          {t('Coloque o seu número no perfil. Só a liderança da comunidade vê.')}
        </Aviso>
      ) : null}
    </>
  )
}
