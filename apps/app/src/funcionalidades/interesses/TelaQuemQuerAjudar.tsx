import {
  areaDeInteresse,
  NOME_DO_PAPEL,
  quemQuerAjudarPorArea,
  type EstadoDoAcompanhamento,
  type Idioma,
} from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useRef, useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import { Aviso } from '@/ui/Aviso'
import { Avatar } from '@/ui/Avatar'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { Icone } from '@/ui/Icone'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Segmentos } from '@/ui/Segmentos'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { useTema } from '@/ui/tema'
import { mostrarDesfazer } from '@/ui/ToastComDesfazer'
import { abrirLink } from '@/utilidades/compartilhar'
import { formatarData } from '@/utilidades/formatos'

import { useOrganizaAComunidade, usePodeEmAlgumMinisterio } from '../comunidade/permissoes'
import {
  chamadasDosMinisterios,
  useInvalidarMinisterios,
  useMinisterios,
} from '../ministerios/consultas'
import { nomesEmFrase } from '../ministerios/textos'
import { SemComunidade } from '../navegacao/SemComunidade'
import { caminhoDaFotoDoMembro } from '../perfil/imagens'
import {
  linkDoWhatsAppDaPessoa,
  primeiroNome,
  proximosPassos,
  resumoDaContagem,
  SELO_DO_ACOMPANHAMENTO,
  separarPorEstado,
  textoDaLimpeza,
  textoDaMudanca,
  textoDoAcompanhamento,
  tituloDaSecao,
} from './acompanhamento'
import {
  chamadasDoAcompanhamento,
  useInvalidarQuemQuerAjudar,
  useQuemQuerAjudar,
  type PessoaInteressada,
} from './consultas'
import { areasEmFraseNoIdioma } from './ConviteDoInteresse'
import { ICONE_DO_GRUPO } from './TelaTenhoInteresse'

/** "1 pessoa quer ajudar", "4 pessoas querem ajudar". */
export function textoDeQuantasPessoas(n: number, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  return t('{{n}} pessoa quer ajudar', { n, plural: '{{n}} pessoas querem ajudar' })
}

/**
 * Sem WhatsApp no perfil, o texto não promete contato que não existe: diz o caminho que há (o
 * próximo encontro e, para o líder do ministério, a organização, que vê o resto do contato).
 */
export function textoSemWhatsApp(
  nome: string,
  organiza: boolean,
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  return organiza
    ? t(
        '{{nome}} não pôs WhatsApp no perfil. Converse no próximo encontro ou veja na ficha se há e-mail.',
        { nome },
      )
    : t(
        '{{nome}} não pôs WhatsApp no perfil. Converse no próximo encontro ou peça ajuda à organização.',
        { nome },
      )
}

/** M5: "O ministério Música ainda não está ligado a nenhuma área de interesse." */
export function textoDoMinisterioSemArea(
  semAreas: readonly { nome: string }[],
  idioma: Idioma = idiomaAtivo(),
): string {
  const t = tradutorPara(idioma)
  const nomes = nomesEmFrase(semAreas.map((m) => m.nome))
  return semAreas.length === 1
    ? t(
        'O ministério {{nomes}} ainda não está ligado a nenhuma área de interesse. Peça à organização para ligar.',
        { nomes },
      )
    : t(
        'Os ministérios {{nomes}} ainda não estão ligados a nenhuma área de interesse. Peça à organização para ligar.',
        { nomes },
      )
}

const abrirMinisterio = (ministerioId: string) =>
  router.push({ pathname: '/ministerios/[ministerioId]', params: { ministerioId } })

type Vista = 'pessoas' | 'areas'

/**
 * Rota `/quem-quer-ajudar` (D85, D86; organizador e admin, e o líder de ministério, que vê só quem
 * marcou as áreas do ministério dele e pode "Trazer para o ministério", ADR 0010). "Novos primeiro": cada pessoa
 * com o que a liderança já fez ("Novo", "Olga vai falar com Ana", "Já conversamos"); tocar abre
 * quem ela é, as áreas, o recado, o WhatsApp (quando ela pôs no perfil) e os botões do
 * acompanhamento. "Por área": cada área com quem marcou interesse nela, a mais procurada primeiro.
 * Toda mudança tem Desfazer e só sai ao fim da contagem (D74).
 */
export function TelaQuemQuerAjudar() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('Quem quer ajudar')}>
        <SemComunidade oQue={t('quem quer ajudar')} />
      </Tela>
    )
  }
  if (!podeEmAlgum('interesse', 'ler')) {
    return (
      <Tela pilha titulo={t('Quem quer ajudar')}>
        <EstadoVazio
          icone="cadeado"
          titulo={t('Só a liderança vê esta lista.')}
          descricao={t('Você pode marcar as suas áreas em Tenho interesse.')}
          acao={{
            titulo: t('Abrir Tenho interesse'),
            aoPressionar: () => router.replace('/tenho-interesse'),
          }}
        />
      </Tela>
    )
  }
  return <ListaDeQuemQuerAjudar comunidadeId={comunidadeAtiva.id} />
}

/** A mudança que a tela já mostra e ainda espera a contagem do Desfazer. */
interface MudancaEmEspera {
  estado: EstadoDoAcompanhamento
  vez: number
}

function ListaDeQuemQuerAjudar({ comunidadeId }: { comunidadeId: string }) {
  const { t, idioma } = useIdioma()
  const consulta = useQuemQuerAjudar(comunidadeId)
  const podeEmAlgum = usePodeEmAlgumMinisterio()
  const organiza = useOrganizaAComunidade()
  // O líder que não organiza vê só as áreas dos ministérios dele: sem área ligada, a lista é vazia
  // por isso, e a tela diz (M5).
  const ministerios = useMinisterios(comunidadeId, { ativo: !organiza })
  const semAreas = organiza
    ? []
    : (ministerios.data?.ministerios ?? []).filter(
        (m) => m.minhaFuncao === 'lider' && m.areas.length === 0,
      )
  // A API só manda ao líder quem ele pode acompanhar (as áreas dos ministérios dele).
  const podeAcompanhar = podeEmAlgum('interesse', 'acompanhar_pessoas')
  const invalidar = useInvalidarQuemQuerAjudar(comunidadeId)
  const invalidarMinisterios = useInvalidarMinisterios(comunidadeId)
  // "Trazer para o ministério" ainda na contagem do Desfazer: `vinculoId:ministerioId`.
  const [trazidas, setTrazidas] = useState<ReadonlySet<string>>(new Set())
  const [vista, setVista] = useState<Vista>('pessoas')
  const [mudancas, setMudancas] = useState<Readonly<Record<string, MudancaEmEspera>>>({})
  const [tiradas, setTiradas] = useState<ReadonlySet<string>>(new Set())
  const [aberta, setAberta] = useState<string | null>(null)
  const vez = useRef(0)

  if (consulta.isPending) {
    return (
      <Tela pilha titulo={t('Quem quer ajudar')}>
        <Esqueleto rotulo={t('Carregando quem quer ajudar')}>
          <View style={{ gap: ESPACO.e16 }}>
            <LinhaDeEsqueleto altura={88} />
            <LinhaDeEsqueleto altura={88} />
          </View>
        </Esqueleto>
      </Tela>
    )
  }
  if (!consulta.data) {
    return (
      <Tela pilha titulo={t('Quem quer ajudar')}>
        <AvisoDeFalha
          erro={consulta.error}
          titulo={t('Não deu para carregar a lista.')}
          mensagem={t('Confira a internet e tente de novo.')}
          aoTentarDeNovo={() => void consulta.refetch()}
        />
      </Tela>
    )
  }

  // O que a tela mostra: o servidor, com as mudanças e a limpeza que ainda esperam o Desfazer.
  const pessoas: PessoaInteressada[] = consulta.data.pessoas
    .filter((p) => !tiradas.has(p.vinculoId))
    .map((p) => ({
      ...p,
      ministerios: p.ministerios.map((x) =>
        trazidas.has(`${p.vinculoId}:${x.id}`) ? { ...x, jaParticipa: true } : x,
      ),
    }))
    .map((p) => {
      const m = mudancas[p.vinculoId]
      if (!m || m.estado === p.acompanhamento.estado) return p
      return {
        ...p,
        areasNovas: m.estado === 'novo' ? p.areasNovas : [],
        acompanhamento: {
          estado: m.estado,
          porNome: null,
          porMim: m.estado !== 'novo',
          em: m.estado === 'novo' ? null : new Date().toISOString(),
        },
      }
    })
  const foraDaLista = consulta.data.foraDaLista + tiradas.size

  function esquecerMudanca(vinculoId: string, daVez: number) {
    setMudancas((atual) => {
      if (atual[vinculoId]?.vez !== daVez) return atual
      const resto = { ...atual }
      delete resto[vinculoId]
      return resto
    })
  }

  function mudar(p: PessoaInteressada, estado: EstadoDoAcompanhamento) {
    const daVez = ++vez.current
    setMudancas((atual) => ({ ...atual, [p.vinculoId]: { estado, vez: daVez } }))
    mostrarDesfazer({
      texto: textoDaMudanca(p.nome, estado, idioma),
      textoDaFalha: t(
        'Não deu para guardar o que você marcou sobre {{pessoa}}. Toque em Tentar de novo.',
        { pessoa: primeiroNome(p.nome) },
      ),
      aoDesfazer: () => esquecerMudanca(p.vinculoId, daVez),
      aoFalhar: () => esquecerMudanca(p.vinculoId, daVez),
      aoConfirmar: async () => {
        await chamadasDoAcompanhamento.mudar(comunidadeId, p.vinculoId, estado)
        await invalidar()
        esquecerMudanca(p.vinculoId, daVez)
      },
    })
  }

  function esquecerTrazida(chave: string) {
    setTrazidas((atual) => new Set([...atual].filter((c) => c !== chave)))
  }

  /** "Trazer para o ministério" (ADR 0010): a mesma rota de acrescentar, com Desfazer (D74). */
  function trazer(p: PessoaInteressada, ministerio: { id: string; nome: string }) {
    const chave = `${p.vinculoId}:${ministerio.id}`
    setTrazidas((atual) => new Set([...atual, chave]))
    const ela = primeiroNome(p.nome)
    mostrarDesfazer({
      texto: t(
        'Trazendo {{pessoa}} para o ministério {{ministerio}}. {{pessoa}} recebe um aviso.',
        {
          pessoa: ela,
          ministerio: ministerio.nome,
        },
      ),
      textoDaFalha: t(
        'Não deu para trazer {{pessoa}} para o ministério. Toque em Tentar de novo.',
        { pessoa: ela },
      ),
      aoDesfazer: () => esquecerTrazida(chave),
      aoFalhar: () => esquecerTrazida(chave),
      aoConfirmar: async () => {
        await chamadasDosMinisterios.acrescentar(comunidadeId, ministerio.id, p.vinculoId)
        await invalidarMinisterios()
        esquecerTrazida(chave)
      },
    })
  }

  function devolver(ids: readonly string[]) {
    setTiradas((atual) => new Set([...atual].filter((id) => !ids.includes(id))))
  }

  function limpar() {
    const ids = pessoas
      .filter((p) => p.acompanhamento.estado === 'conversamos')
      .map((p) => p.vinculoId)
    if (ids.length === 0) return
    setAberta(null)
    setTiradas((atual) => new Set([...atual, ...ids]))
    mostrarDesfazer({
      texto: textoDaLimpeza(ids.length, idioma),
      textoDaFalha: t('Não deu para limpar a lista. Toque em Tentar de novo.'),
      aoDesfazer: () => devolver(ids),
      aoFalhar: () => devolver(ids),
      aoConfirmar: async () => {
        await chamadasDoAcompanhamento.limpar(comunidadeId, ids)
        await invalidar()
        devolver(ids)
      },
    })
  }

  // Chamar no WhatsApp já é ir falar com a pessoa: o "Novo" vira "Vou falar" (com Desfazer).
  function chamarNoWhatsApp(p: PessoaInteressada) {
    if (!p.whatsapp) return
    void abrirLink(linkDoWhatsAppDaPessoa(p.whatsapp))
    if (podeAcompanhar && p.acompanhamento.estado === 'novo') mudar(p, 'vou_falar')
  }

  if (pessoas.length === 0) {
    return (
      <Tela pilha titulo={t('Quem quer ajudar')}>
        {!organiza && foraDaLista === 0 ? (
          <VazioDoLider semAreas={semAreas} />
        ) : foraDaLista > 0 ? (
          <EstadoVazio
            icone="check"
            titulo={t('Todo mundo já foi atendido.')}
            descricao={t('Quem marcar uma área nova volta para a lista como Novo.')}
          />
        ) : (
          <EstadoVazio
            icone="tenhoInteresse"
            titulo={t('Ninguém marcou interesse ainda.')}
            descricao={t(
              'Quando alguém disser em que área quer servir, aparece aqui. Que tal começar marcando as suas?',
            )}
            acao={{
              titulo: t('Marcar os meus'),
              aoPressionar: () => router.push('/tenho-interesse'),
            }}
          />
        )}
      </Tela>
    )
  }

  const selecionada = pessoas.find((p) => p.vinculoId === aberta) ?? null
  const resumo = resumoDaContagem(pessoas, idioma)

  return (
    <Tela pilha titulo={t('Quem quer ajudar')}>
      {semAreas.length > 0 ? <AvisoDeMinisterioSemArea semAreas={semAreas} /> : null}
      <CartaoDeVidro>
        <Texto variante="tituloCartao">{textoDeQuantasPessoas(pessoas.length, idioma)}</Texto>
        {resumo ? (
          <Texto variante="corpo" peso="medio">
            {resumo}
          </Texto>
        ) : null}
        <Texto variante="corpo" cor="textoSuave">
          {t('Toque na pessoa para ver quem é, chamar no WhatsApp e marcar que vai falar com ela.')}
        </Texto>
      </CartaoDeVidro>

      <Segmentos
        rotulo={t('Como ver a lista')}
        valor={vista}
        aoMudar={setVista}
        segmentos={[
          { valor: 'pessoas', rotulo: t('Novos primeiro'), icone: 'pessoas' },
          { valor: 'areas', rotulo: t('Por área'), icone: 'tenhoInteresse' },
        ]}
      />

      {vista === 'pessoas' ? (
        <PorPessoa
          pessoas={pessoas}
          podeAcompanhar={podeAcompanhar}
          aoAbrir={setAberta}
          aoLimpar={limpar}
        />
      ) : (
        <PorArea pessoas={pessoas} aoAbrir={setAberta} />
      )}

      {foraDaLista > 0 ? (
        <Texto variante="apoio" cor="textoSuave">
          {t(
            '{{n}} pessoa já atendida saiu da lista. Se ela marcar uma área nova, volta como Novo.',
            {
              n: foraDaLista,
              plural:
                '{{n}} pessoas já atendidas saíram da lista. Se alguém marcar uma área nova, volta como Novo.',
            },
          )}
        </Texto>
      ) : null}

      <FolhaNaTela
        aberta={selecionada !== null}
        titulo={selecionada?.nome ?? t('Pessoa')}
        aoFechar={() => setAberta(null)}
      >
        {selecionada ? (
          <FichaDaPessoa
            pessoa={selecionada}
            comunidadeId={comunidadeId}
            podeAcompanhar={podeAcompanhar}
            organiza={organiza}
            aoMudar={(estado) => {
              setAberta(null)
              mudar(selecionada, estado)
            }}
            aoChamar={() => chamarNoWhatsApp(selecionada)}
            aoTrazer={(m) => trazer(selecionada, m)}
            aoFechar={() => setAberta(null)}
          />
        ) : null}
      </FolhaNaTela>
    </Tela>
  )
}

function PorPessoa({
  pessoas,
  podeAcompanhar,
  aoAbrir,
  aoLimpar,
}: {
  pessoas: readonly PessoaInteressada[]
  podeAcompanhar: boolean
  aoAbrir: (vinculoId: string) => void
  aoLimpar: () => void
}) {
  const { t, idioma } = useIdioma()
  return (
    <>
      {separarPorEstado(pessoas).map(({ estado, pessoas: daSecao }) => (
        <View key={estado} style={{ gap: ESPACO.e8 }}>
          <Texto variante="secao" accessibilityRole="header">
            {tituloDaSecao(estado, daSecao.length, idioma)}
          </Texto>
          <Cartao lista>
            <Lista>
              {daSecao.map((p) => (
                <LinhaDaPessoa key={p.vinculoId} pessoa={p} aoAbrir={aoAbrir} />
              ))}
            </Lista>
          </Cartao>
          {estado === 'conversamos' && podeAcompanhar ? (
            <View style={{ gap: ESPACO.e4 }}>
              <Botao
                titulo={t('Limpar a lista')}
                icone="limpar"
                variante="secundario"
                dica={t('Tira da lista quem já foi atendido. Dá para desfazer.')}
                aoPressionar={aoLimpar}
              />
              <Texto variante="apoio" cor="textoSuave">
                {t(
                  'Tira daqui quem já conversou com vocês. A pessoa continua com as áreas marcadas.',
                )}
              </Texto>
            </View>
          ) : null}
        </View>
      ))}
    </>
  )
}

function PorArea({
  pessoas,
  aoAbrir,
}: {
  pessoas: readonly PessoaInteressada[]
  aoAbrir: (vinculoId: string) => void
}) {
  const { cores } = useTema()
  const { t } = useIdioma()
  const porArea = quemQuerAjudarPorArea(pessoas)
  const comRecado = pessoas.filter((p) => p.observacao)
  return (
    <>
      {porArea.map(({ area, pessoas: daArea }) => (
        <View key={area.id} style={{ gap: ESPACO.e8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e8 }}>
            <Icone nome={ICONE_DO_GRUPO[area.grupo]} cor={cores.destaque} tamanho={22} />
            <Texto variante="secao" accessibilityRole="header" style={{ flex: 1 }}>
              {t(area.nome)}
            </Texto>
            <Texto variante="apoio" cor="textoSuave">
              {t('{{n}} pessoa', { n: daArea.length, plural: '{{n}} pessoas' })}
            </Texto>
          </View>
          <Cartao lista>
            <Lista>
              {daArea.map((p) => (
                <LinhaDaPessoa key={p.vinculoId} pessoa={p} aoAbrir={aoAbrir} soEstado />
              ))}
            </Lista>
          </Cartao>
        </View>
      ))}

      {comRecado.length > 0 ? (
        <View style={{ gap: ESPACO.e8 }}>
          <Texto variante="secao" accessibilityRole="header">
            {t('Recados')}
          </Texto>
          <Cartao lista>
            <Lista>
              {comRecado.map((p) => (
                <LinhaDeLista
                  key={p.vinculoId}
                  titulo={p.nome}
                  avatar={{ nome: p.nome, dados: p.avatar }}
                  descricao={p.observacao ?? ''}
                  linhasDaDescricao={4}
                  dica={t('Abre quem é a pessoa')}
                  aoPressionar={() => aoAbrir(p.vinculoId)}
                />
              ))}
            </Lista>
          </Cartao>
        </View>
      ) : null}
    </>
  )
}

/** Uma pessoa na lista: as áreas (ou só o acompanhamento, na vista por área) e o selo. */
function LinhaDaPessoa({
  pessoa,
  aoAbrir,
  soEstado = false,
}: {
  pessoa: PessoaInteressada
  aoAbrir: (vinculoId: string) => void
  soEstado?: boolean
}) {
  const { t, idioma } = useIdioma()
  const selo = SELO_DO_ACOMPANHAMENTO[pessoa.acompanhamento.estado]
  const textoDoSelo = t(selo.texto)
  const acompanhamento = textoDoAcompanhamento(pessoa, idioma)
  const descricao = soEstado
    ? acompanhamento
    : `${areasEmFraseNoIdioma(pessoa.areas, 3, idioma)}. ${
        pessoa.acompanhamento.estado === 'novo' ? t('Ninguém falou ainda') : acompanhamento
      }`
  return (
    <LinhaDeLista
      titulo={pessoa.nome}
      avatar={{ nome: pessoa.nome, dados: pessoa.avatar }}
      descricao={descricao}
      linhasDaDescricao={3}
      extra={<Chip texto={textoDoSelo} tom={selo.tom} icone={selo.icone} />}
      rotuloAcessivel={`${pessoa.nome}. ${textoDoSelo}. ${descricao}`}
      dica={t('Abre quem é a pessoa e o que fazer')}
      aoPressionar={() => aoAbrir(pessoa.vinculoId)}
    />
  )
}

/** A folha da pessoa: quem é, o que marcou, o recado, o WhatsApp e o acompanhamento. */
function FichaDaPessoa({
  pessoa,
  comunidadeId,
  podeAcompanhar,
  organiza,
  aoMudar,
  aoChamar,
  aoTrazer,
  aoFechar,
}: {
  pessoa: PessoaInteressada
  comunidadeId: string
  podeAcompanhar: boolean
  /** A organização vê a ficha com o contato; o líder do ministério, não (só o WhatsApp daqui). */
  organiza: boolean
  aoMudar: (estado: EstadoDoAcompanhamento) => void
  aoChamar: () => void
  aoTrazer: (ministerio: { id: string; nome: string }) => void
  aoFechar: () => void
}) {
  const { t, idioma } = useIdioma()
  const selo = SELO_DO_ACOMPANHAMENTO[pessoa.acompanhamento.estado]
  const novas = new Set(pessoa.areasNovas)
  const foto =
    pessoa.temFoto && pessoa.fotoVersao
      ? {
          caminho: caminhoDaFotoDoMembro(comunidadeId, pessoa.vinculoId),
          versao: pessoa.fotoVersao,
        }
      : null
  const nome = primeiroNome(pessoa.nome)
  return (
    <View style={{ gap: ESPACO.e16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: ESPACO.e12 }}>
        <Avatar
          nome={pessoa.nome}
          avatar={pessoa.avatar}
          foto={foto}
          tamanho="comunidade"
          decorativo
        />
        <View style={{ flex: 1, minWidth: 0, gap: ESPACO.e4 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
            {pessoa.papel ? <Chip texto={t(NOME_DO_PAPEL[pessoa.papel])} tom="neutro" /> : null}
            <Chip texto={t(selo.texto)} tom={selo.tom} icone={selo.icone} />
          </View>
          {pessoa.desde ? (
            <Texto variante="apoio" cor="textoSuave">
              {t('Na comunidade desde {{data}}', { data: formatarData(pessoa.desde, idioma) })}
            </Texto>
          ) : null}
        </View>
      </View>

      <Texto variante="corpo" peso="medio">
        {pessoa.acompanhamento.em && pessoa.acompanhamento.estado !== 'novo'
          ? t('{{acompanhamento}} (desde {{data}}).', {
              acompanhamento: textoDoAcompanhamento(pessoa, idioma),
              data: formatarData(pessoa.acompanhamento.em, idioma),
            })
          : `${textoDoAcompanhamento(pessoa, idioma)}.`}
      </Texto>

      <View style={{ gap: ESPACO.e4 }}>
        <Texto variante="tituloItem" accessibilityRole="header">
          {t('{{pessoa}} quer ajudar em', { pessoa: nome })}
        </Texto>
        {pessoa.areas.map((id) => {
          const area = t(areaDeInteresse(id)?.nome ?? id)
          return (
            <Texto key={id} variante="corpo">
              {novas.has(id) ? t('• {{area}} (marcou agora)', { area }) : `• ${area}`}
            </Texto>
          )
        })}
      </View>

      {pessoa.observacao ? (
        <View style={{ gap: ESPACO.e4 }}>
          <Texto variante="tituloItem" accessibilityRole="header">
            {t('Recado')}
          </Texto>
          <Texto variante="corpo">{pessoa.observacao}</Texto>
        </View>
      ) : null}

      {pessoa.whatsapp ? (
        <Botao
          titulo={t('Chamar no WhatsApp')}
          icone="externo"
          larguraTotal
          dica={
            podeAcompanhar && pessoa.acompanhamento.estado === 'novo'
              ? t('Abre o WhatsApp e marca que você vai falar com {{pessoa}}.', { pessoa: nome })
              : t('Abre o WhatsApp.')
          }
          aoPressionar={aoChamar}
        />
      ) : (
        <Texto variante="apoio" cor="textoSuave">
          {textoSemWhatsApp(nome, organiza, idioma)}
        </Texto>
      )}

      {pessoa.ministerios.length > 0 ? (
        <View style={{ gap: ESPACO.e8 }}>
          <Texto variante="tituloItem" accessibilityRole="header">
            {t('Ministérios dessas áreas')}
          </Texto>
          {pessoa.ministerios.map((m) =>
            m.jaParticipa ? (
              <View
                key={m.id}
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: ESPACO.e8,
                }}
              >
                <Texto variante="corpo">{m.nome}</Texto>
                <Chip
                  texto={t('{{pessoa}} já participa', { pessoa: nome })}
                  tom="sucesso"
                  icone="check"
                />
              </View>
            ) : (
              <Botao
                key={m.id}
                titulo={t('Trazer para o ministério {{ministerio}}', { ministerio: m.nome })}
                icone="adicionar"
                variante="secundario"
                larguraTotal
                dica={t('{{pessoa}} entra no ministério e recebe um aviso. Dá para desfazer.', {
                  pessoa: nome,
                })}
                aoPressionar={() => aoTrazer(m)}
              />
            ),
          )}
        </View>
      ) : null}

      {podeAcompanhar ? (
        <View style={{ gap: ESPACO.e8 }}>
          {proximosPassos(pessoa.acompanhamento.estado, idioma).map((p, i) => (
            <Botao
              key={p.estado}
              titulo={p.titulo}
              icone={p.icone}
              larguraTotal
              variante={
                p.estado === 'novo'
                  ? 'terciario'
                  : i === 0 && !pessoa.whatsapp
                    ? 'primario'
                    : 'secundario'
              }
              aoPressionar={() => aoMudar(p.estado)}
            />
          ))}
        </View>
      ) : null}

      <Botao
        titulo={t('Ver a ficha na comunidade')}
        icone="pessoa"
        variante="terciario"
        larguraTotal
        aoPressionar={() => {
          aoFechar()
          router.push({ pathname: '/membro/[vinculoId]', params: { vinculoId: pessoa.vinculoId } })
        }}
      />
    </View>
  )
}

/**
 * O vazio do líder que não organiza (M5): sem área ligada ao ministério, ninguém vai aparecer, e a
 * tela diz isso com o caminho (a organização liga as áreas na página do ministério). Com áreas
 * ligadas, diz que ninguém marcou ainda, com o atalho para o ministério.
 */
function VazioDoLider({ semAreas }: { semAreas: readonly { id: string; nome: string }[] }) {
  const { t, idioma } = useIdioma()
  const primeiro = semAreas[0]
  if (primeiro) {
    return (
      <EstadoVazio
        icone="tenhoInteresse"
        titulo={t('Ninguém vai aparecer aqui ainda.')}
        descricao={textoDoMinisterioSemArea(semAreas, idioma)}
        acao={{
          titulo: t('Abrir o ministério {{ministerio}}', { ministerio: primeiro.nome }),
          aoPressionar: () => abrirMinisterio(primeiro.id),
        }}
      />
    )
  }
  return (
    <EstadoVazio
      icone="tenhoInteresse"
      titulo={t('Ninguém marcou as áreas do seu ministério ainda.')}
      descricao={t(
        'Quando alguém marcar uma área ligada ao ministério que você lidera, aparece aqui e você recebe um aviso.',
      )}
      acao={{ titulo: t('Ver os ministérios'), aoPressionar: () => router.push('/ministerios') }}
    />
  )
}

/** Com gente na lista, o ministério sem área ainda aparece no alto (o líder entende o que falta). */
function AvisoDeMinisterioSemArea({
  semAreas,
}: {
  semAreas: readonly { id: string; nome: string }[]
}) {
  const { t, idioma } = useIdioma()
  const primeiro = semAreas[0]!
  return (
    <Aviso
      titulo={t('Falta ligar áreas')}
      acao={{
        titulo: t('Abrir o ministério {{ministerio}}', { ministerio: primeiro.nome }),
        aoPressionar: () => abrirMinisterio(primeiro.id),
      }}
    >
      {textoDoMinisterioSemArea(semAreas, idioma)}
    </Aviso>
  )
}
