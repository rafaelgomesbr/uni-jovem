import { useQueryClient } from '@tanstack/react-query'
import type { Idioma } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma, type Traduzir } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import type {
  AssinaturaDaComunidade,
  CicloDaAssinatura,
  MudancaDaAssinatura,
  PlanoDaAssinatura,
  SituacaoDaAssinatura,
  UltimaCobranca,
} from '@/servicos/contratoDaAssinatura'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip, type TomDoChip } from '@/ui/Chip'
import { CartaoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { AvisoDeFalha, ErroDaTela } from '@/ui/Falha'
import { depoisDeFechar, FolhaNaTela } from '@/ui/FolhaNaTela'
import type { NomeDoIcone } from '@/ui/Icone'
import { Interruptor } from '@/ui/Interruptor'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { voltarOu } from '@/ui/navegacao'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Secao } from '@/ui/Secao'
import { Segmentos } from '@/ui/Segmentos'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'
import { confirmar } from '@/utilidades/confirmar'
import { formatarData } from '@/utilidades/formatos'

import { useAcaoDePlataforma } from './acaoDePlataforma'
import {
  aplicarNaLista,
  assinaturasIndisponiveis,
  mudarAssinatura,
  simularPagamento,
  useAssinaturas,
} from './assinaturas'
import {
  exigeProvaDeSegundoFator,
  PedidoDeCodigo,
  ProvaDeSegundoFator,
} from './ProvaDeSegundoFator'

/** A situação em palavras comuns, sempre com ícone (a cor do chip só acompanha). */
export const SITUACAO: Readonly<
  Record<SituacaoDaAssinatura, { nome: string; icone: NomeDoIcone; tom: TomDoChip }>
> = {
  teste: { nome: paraTraduzir('Em teste'), icone: 'relogio', tom: 'info' },
  ativa: { nome: paraTraduzir('Em dia'), icone: 'confirmado', tom: 'sucesso' },
  em_atraso: { nome: paraTraduzir('Atrasada'), icone: 'avisoAlerta', tom: 'alerta' },
  so_leitura: { nome: paraTraduzir('Só consulta'), icone: 'cadeado', tom: 'erro' },
  isenta: { nome: paraTraduzir('Isenta'), icone: 'coracao', tom: 'neutro' },
}

const NOME_DO_PLANO: Readonly<Record<PlanoDaAssinatura, string>> = {
  congregacao: paraTraduzir('Congregação'),
  igreja: paraTraduzir('Igreja'),
}

const NOME_DO_CICLO: Readonly<Record<CicloDaAssinatura, string>> = {
  mensal: paraTraduzir('Mensal'),
  anual: paraTraduzir('Anual'),
}

type Filtro = 'todas' | SituacaoDaAssinatura

const FILTROS: readonly { valor: Filtro; rotulo: string }[] = [
  { valor: 'todas', rotulo: paraTraduzir('Todas') },
  { valor: 'teste', rotulo: SITUACAO.teste.nome },
  { valor: 'ativa', rotulo: SITUACAO.ativa.nome },
  { valor: 'em_atraso', rotulo: SITUACAO.em_atraso.nome },
  { valor: 'so_leitura', rotulo: SITUACAO.so_leitura.nome },
  { valor: 'isenta', rotulo: SITUACAO.isenta.nome },
]

/** "Até quando" depende da situação: o fim do teste, do período pago ou da tolerância. */
export function ateQuando(a: AssinaturaDaComunidade, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  const data = (iso: string) => formatarData(iso, idioma)
  switch (a.situacao) {
    case 'teste':
      return a.testeAte ? t('Teste até {{data}}', { data: data(a.testeAte) }) : t('Em teste')
    case 'ativa':
      return a.pagoAte ? t('Em dia até {{data}}', { data: data(a.pagoAte) }) : t('Em dia')
    case 'em_atraso':
      return a.toleranciaAte
        ? t('Tolerância até {{data}}', { data: data(a.toleranciaAte) })
        : t('Atrasada, sem data de tolerância')
    case 'so_leitura':
      return t('Só consulta até regularizar')
    case 'isenta':
      return t('Sem prazo')
  }
}

function textoDaCobranca(c: UltimaCobranca | null, t: Traduzir, idioma: Idioma): string | null {
  if (!c) return null
  const data = (iso: string) => formatarData(iso, idioma)
  switch (c.situacao) {
    case 'paga':
      return c.pagaEm
        ? t('Última cobrança paga em {{data}}', { data: data(c.pagaEm) })
        : t('Última cobrança paga')
    case 'pendente':
      return c.vencimento
        ? t('Última cobrança em aberto, vence em {{data}}', { data: data(c.vencimento) })
        : t('Última cobrança em aberto')
    case 'vencida':
      return c.vencimento
        ? t('Última cobrança vencida em {{data}}', { data: data(c.vencimento) })
        : t('Última cobrança vencida')
    case 'cancelada':
      return t('Última cobrança cancelada')
  }
}

/** Plano, ciclo, piloto e fundador numa linha só ("Igreja · Mensal · Piloto · Fundador"). */
function resumoDoPlano(a: AssinaturaDaComunidade, t: Traduzir): string {
  return [
    a.plano ? t('Plano {{plano}}', { plano: t(NOME_DO_PLANO[a.plano]) }) : t('Sem plano escolhido'),
    a.ciclo ? t(NOME_DO_CICLO[a.ciclo]) : null,
    a.piloto ? t('Piloto') : null,
    a.fundador ? t('Fundador') : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

interface Pedido {
  comunidadeId: string
  nome: string
  mudanca: MudancaDaAssinatura
  /** O que volta com "Desfazer"; `null` quando o próprio pedido já é o desfazer. */
  anterior: MudancaDaAssinatura | null
}

/** A frase do interruptor geral desligado (o Criador lê isto antes de mexer em qualquer igreja). */
export const TEXTO_DA_COBRANCA_DESLIGADA = paraTraduzir(
  'A cobrança está desligada: nenhuma igreja é cobrada e ninguém fica só para consulta.',
)

export const TEXTO_DA_COBRANCA_LIGADA = paraTraduzir(
  'A cobrança está ligada: as igrejas fora do teste e sem isenção recebem a cobrança por e-mail, e quem não paga fica só para consulta depois da tolerância.',
)

/**
 * O interruptor geral, no alto da tela: ícone, título e frase dizem o estado (a cor só acompanha).
 * Sem o campo na resposta (API anterior), não diz nada em vez de adivinhar.
 */
function SituacaoDaCobranca({ ativa }: { ativa: boolean | null }) {
  const { t } = useIdioma()
  if (ativa === null) return null
  return ativa ? (
    <Aviso tipo="alerta" titulo={t('Cobrança ligada')}>
      {t(TEXTO_DA_COBRANCA_LIGADA)}
    </Aviso>
  ) : (
    <Aviso tipo="info" titulo={t('Cobrança desligada')}>
      {t(TEXTO_DA_COBRANCA_DESLIGADA)}
    </Aviso>
  )
}

/**
 * Assinaturas (ADR 0011), só para o Criador: se a cobrança está ligada, a situação de cada igreja
 * em palavras comuns, filtro por situação e, numa folha por igreja, isenta, piloto, fundador, plano
 * e ciclo e (só quando a API diz que vale para ela) "Simular pagamento". Nunca mostra nem guarda
 * valores: a cobrança acontece fora do app.
 */
export function TelaAssinaturas() {
  const { conta } = useSessao()
  const { t } = useIdioma()
  const lista = useAssinaturas()
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [aberta, setAberta] = useState<string | null>(null)

  if (!conta?.criador) {
    return (
      <Tela pilha titulo={t('Assinaturas')}>
        <EstadoVazio
          icone="seguranca"
          titulo={t('Área do Criador')}
          descricao={t('Só quem criou a plataforma acessa esta área.')}
          acao={{ titulo: t('Voltar para o início'), aoPressionar: () => router.replace('/') }}
        />
      </Tela>
    )
  }

  const todas = lista.data?.assinaturas ?? []
  const visiveis = filtro === 'todas' ? todas : todas.filter((a) => a.situacao === filtro)
  const escolhida = todas.find((a) => a.comunidadeId === aberta) ?? null
  const filtros = FILTROS.map((f) => ({ ...f, rotulo: t(f.rotulo) }))

  return (
    <Tela
      pilha
      titulo={t('Assinaturas')}
      descricao={t('A situação de cada igreja. Mudanças ficam na auditoria')}
    >
      {exigeProvaDeSegundoFator(lista.error) ? (
        <ProvaDeSegundoFator
          motivo={t('Para ver as assinaturas')}
          aoConfirmar={() => void lista.refetch()}
        />
      ) : lista.isPending ? (
        <Esqueleto rotulo={t('Carregando as assinaturas')}>
          <CartaoDeEsqueleto />
          <CartaoDeEsqueleto />
        </Esqueleto>
      ) : assinaturasIndisponiveis(lista.error) ? (
        <EstadoVazio
          icone="plataforma"
          titulo={t('Assinaturas ainda não chegaram a este servidor')}
          descricao={t(
            'Quando a versão nova da API estiver aqui, a situação de cada igreja aparece nesta tela.',
          )}
          acao={{
            titulo: t('Voltar para a Plataforma'),
            aoPressionar: () => voltarOu('/plataforma'),
          }}
        />
      ) : lista.error ? (
        <ErroDaTela
          erro={lista.error}
          titulo={t('As assinaturas não abriram')}
          aoTentarDeNovo={() => void lista.refetch()}
        />
      ) : (
        <>
          <SituacaoDaCobranca ativa={lista.data?.cobrancaAtiva ?? null} />
          <PilulasDeFiltro
            rotulo={t('Mostrar assinaturas')}
            pilulas={filtros}
            selecionadas={[filtro]}
            aoMudar={([v]) => {
              if (v) setFiltro(v)
            }}
            sangrar
          />
          {visiveis.length === 0 ? (
            <EstadoVazio
              icone="plataforma"
              titulo={
                todas.length === 0
                  ? t('Nenhuma igreja ainda')
                  : t('Nenhuma igreja na situação "{{situacao}}"', {
                      situacao: filtros.find((f) => f.valor === filtro)?.rotulo ?? '',
                    })
              }
              descricao={
                todas.length === 0
                  ? t('Quando uma comunidade for criada, a assinatura dela aparece aqui.')
                  : t('Escolha outra situação ou veja todas.')
              }
              acao={
                todas.length === 0
                  ? {
                      titulo: t('Voltar para a Plataforma'),
                      aoPressionar: () => voltarOu('/plataforma'),
                    }
                  : { titulo: t('Ver todas'), aoPressionar: () => setFiltro('todas') }
              }
            />
          ) : (
            <Secao titulo={t('Igrejas')}>
              <CartaoDeVidro lista>
                <Lista>
                  {visiveis.map((a) => (
                    <LinhaDaAssinatura
                      key={a.comunidadeId}
                      assinatura={a}
                      aoAbrir={() => setAberta(a.comunidadeId)}
                    />
                  ))}
                </Lista>
              </CartaoDeVidro>
            </Secao>
          )}
        </>
      )}

      <FolhaDaAssinatura assinatura={escolhida} aoFechar={() => setAberta(null)} />
    </Tela>
  )
}

function LinhaDaAssinatura({
  assinatura: a,
  aoAbrir,
}: {
  assinatura: AssinaturaDaComunidade
  aoAbrir: () => void
}) {
  const { t, idioma } = useIdioma()
  const s = SITUACAO[a.situacao]
  const nome = t(s.nome)
  const descricao = `${resumoDoPlano(a, t)}\n${ateQuando(a, idioma)}`
  return (
    <LinhaDeLista
      titulo={a.nome}
      descricao={descricao}
      linhasDaDescricao={3}
      extra={<Chip texto={nome} tom={s.tom} icone={s.icone} />}
      rotuloAcessivel={`${a.nome}. ${nome}. ${descricao.replace('\n', '. ')}. ${t('Abrir')}`}
      aoPressionar={aoAbrir}
    />
  )
}

/**
 * A folha de uma igreja. As escolhas ficam num rascunho e só valem em "Salvar mudanças": a folha
 * sai, a confirmação abre por cima da tela e, depois de salvar, o toast oferece "Desfazer".
 */
function FolhaDaAssinatura({
  assinatura,
  aoFechar,
}: {
  assinatura: AssinaturaDaComunidade | null
  aoFechar: () => void
}) {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const reler = () => consultas.invalidateQueries({ queryKey: CHAVES.assinaturas, exact: true })

  const mudar = useAcaoDePlataforma<unknown, Pedido>({
    mutationFn: ({ comunidadeId, mudanca }) => mudarAssinatura(comunidadeId, mudanca),
    onSuccess: async (_r, p) => {
      aplicarNaLista(consultas, p.comunidadeId, p.mudanca)
      const anterior = p.anterior
      mostrarToast({
        texto: anterior
          ? t('Assinatura de {{nome}} atualizada.', { nome: p.nome })
          : t('Assinatura de {{nome}} voltou ao que era.', { nome: p.nome }),
        ...(anterior
          ? {
              acao: {
                titulo: t('Desfazer'),
                aoPressionar: () => mudar.executar({ ...p, mudanca: anterior, anterior: null }),
              },
            }
          : {}),
      })
      await reler()
    },
  })

  // Só aparece para a igreja que a API marca com `podeSimular` (gateway simulado, fora da produção).
  const simular = useAcaoDePlataforma<unknown, { comunidadeId: string; nome: string }>({
    mutationFn: ({ comunidadeId }) => simularPagamento(comunidadeId),
    onSuccess: async (_r, p) => {
      mostrarToast({ texto: t('Pagamento simulado para {{nome}}.', { nome: p.nome }) })
      await reler()
    },
  })

  return (
    <>
      {mudar.erro ? <AvisoDeFalha erro={mudar.erro} titulo={t('A assinatura não mudou')} /> : null}
      {simular.erro ? (
        <AvisoDeFalha erro={simular.erro} titulo={t('A simulação não passou')} />
      ) : null}
      <FolhaNaTela aberta={assinatura !== null} titulo={assinatura?.nome ?? ''} aoFechar={aoFechar}>
        {assinatura ? (
          <Rascunho
            key={assinatura.comunidadeId}
            assinatura={assinatura}
            salvando={mudar.executando}
            simulando={simular.executando}
            simulacaoDisponivel={assinatura.podeSimular}
            aoSalvar={(mudanca, anterior) => {
              aoFechar()
              depoisDeFechar(() => {
                void (async () => {
                  const ok = await confirmar({
                    titulo: t('Mudar a assinatura de {{nome}}?', { nome: assinatura.nome }),
                    mensagem: descreverMudanca(mudanca, t),
                    confirmar: t('Salvar mudanças'),
                  })
                  if (ok) {
                    mudar.executar({
                      comunidadeId: assinatura.comunidadeId,
                      nome: assinatura.nome,
                      mudanca,
                      anterior,
                    })
                  }
                })()
              })
            }}
            aoSimular={() => {
              aoFechar()
              depoisDeFechar(() => {
                void (async () => {
                  const ok = await confirmar({
                    titulo: t('Simular pagamento de {{nome}}?', { nome: assinatura.nome }),
                    mensagem: t(
                      'Só para teste, sem dinheiro de verdade: a igreja passa a "Em dia" como se tivesse pago.',
                    ),
                    confirmar: t('Simular pagamento'),
                  })
                  if (ok) {
                    simular.executar({
                      comunidadeId: assinatura.comunidadeId,
                      nome: assinatura.nome,
                    })
                  }
                })()
              })
            }}
          />
        ) : null}
      </FolhaNaTela>
      <PedidoDeCodigo prova={mudar.prova ?? simular.prova} motivo={t('Para mudar a assinatura')} />
    </>
  )
}

function descreverMudanca(m: MudancaDaAssinatura, t: Traduzir): string {
  return [
    m.isenta === true ? t('Fica isenta, sem cobrança.') : null,
    m.isenta === false ? t('Deixa de ser isenta e volta ao ciclo de cobrança.') : null,
    m.piloto === true ? t('Entra no piloto, com 90 dias de teste.') : null,
    m.piloto === false ? t('Sai do piloto.') : null,
    m.fundador === true ? t('Vira fundadora, com o preço travado por 24 meses.') : null,
    m.fundador === false ? t('Deixa de ser fundadora.') : null,
    m.plano ? t('Plano {{plano}}.', { plano: t(NOME_DO_PLANO[m.plano]) }) : null,
    m.ciclo
      ? t('Ciclo {{ciclo}}.', { ciclo: t(NOME_DO_CICLO[m.ciclo]).toLocaleLowerCase('pt-BR') })
      : null,
    // Vale também para a isenção: ao desfazer, a API devolve a situação que a igreja tinha antes.
    t('Dá para desfazer logo depois.'),
  ]
    .filter(Boolean)
    .join(' ')
}

/** O que mudou em relação à assinatura e o que volta com "Desfazer". */
export function diferenca(
  a: AssinaturaDaComunidade,
  r: {
    isenta: boolean
    piloto: boolean
    /** `null` quando a API não traz o campo: nada muda nele. */
    fundador?: boolean | null
    plano: PlanoDaAssinatura | null
    ciclo: CicloDaAssinatura | null
  },
): { mudanca: MudancaDaAssinatura; anterior: MudancaDaAssinatura } {
  const mudanca: MudancaDaAssinatura = {}
  const anterior: MudancaDaAssinatura = {}
  const eraIsenta = a.situacao === 'isenta'
  if (r.isenta !== eraIsenta) {
    mudanca.isenta = r.isenta
    anterior.isenta = eraIsenta
  }
  if (r.piloto !== a.piloto) {
    mudanca.piloto = r.piloto
    anterior.piloto = a.piloto
  }
  if (typeof r.fundador === 'boolean' && a.fundador !== null && r.fundador !== a.fundador) {
    mudanca.fundador = r.fundador
    anterior.fundador = a.fundador
  }
  if (r.plano && r.plano !== a.plano) {
    mudanca.plano = r.plano
    if (a.plano) anterior.plano = a.plano
  }
  if (r.ciclo && r.ciclo !== a.ciclo) {
    mudanca.ciclo = r.ciclo
    if (a.ciclo) anterior.ciclo = a.ciclo
  }
  return { mudanca, anterior }
}

function Rascunho({
  assinatura: a,
  salvando,
  simulando,
  simulacaoDisponivel,
  aoSalvar,
  aoSimular,
}: {
  assinatura: AssinaturaDaComunidade
  salvando: boolean
  simulando: boolean
  simulacaoDisponivel: boolean
  aoSalvar: (mudanca: MudancaDaAssinatura, anterior: MudancaDaAssinatura) => void
  aoSimular: () => void
}) {
  const { t, idioma } = useIdioma()
  const [isenta, setIsenta] = useState(a.situacao === 'isenta')
  const [piloto, setPiloto] = useState(a.piloto)
  const [fundador, setFundador] = useState<boolean | null>(a.fundador)
  const [plano, setPlano] = useState<PlanoDaAssinatura | null>(a.plano)
  const [ciclo, setCiclo] = useState<CicloDaAssinatura | null>(a.ciclo)
  const { mudanca, anterior } = diferenca(a, { isenta, piloto, fundador, plano, ciclo })
  const mudou = Object.keys(mudanca).length > 0
  const s = SITUACAO[a.situacao]
  const cobranca = textoDaCobranca(a.ultimaCobranca, t, idioma)

  return (
    <View style={{ gap: ESPACO.e16 }}>
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACO.e8 }}
      >
        <Chip texto={t(s.nome)} tom={s.tom} icone={s.icone} />
        <Texto variante="corpo" cor="textoSuave">
          {ateQuando(a, idioma)}
        </Texto>
      </View>
      {cobranca ? (
        <Texto variante="legenda" cor="textoSuave">
          {cobranca}
        </Texto>
      ) : null}

      <CartaoDeVidro intervalo={0}>
        <Lista>
          <Interruptor
            rotulo={t('Igreja isenta (sem cobrança)')}
            descricao={isenta ? t('Ligado: nunca recebe cobrança') : t('Desligado')}
            ligado={isenta}
            aoMudar={setIsenta}
          />
          <Interruptor
            rotulo={t('Piloto (90 dias)')}
            descricao={piloto ? t('Ligado: o teste vai a 90 dias') : t('Desligado')}
            ligado={piloto}
            aoMudar={setPiloto}
          />
          {fundador !== null ? (
            <Interruptor
              rotulo={t('Fundador (preço travado por 24 meses)')}
              descricao={
                fundador ? t('Ligado: o preço de fundador vale por 24 meses') : t('Desligado')
              }
              ligado={fundador}
              aoMudar={setFundador}
            />
          ) : null}
        </Lista>
      </CartaoDeVidro>

      <Segmentos
        rotulo={t('Plano')}
        segmentos={[
          { valor: 'congregacao', rotulo: t(NOME_DO_PLANO.congregacao) },
          { valor: 'igreja', rotulo: t(NOME_DO_PLANO.igreja) },
        ]}
        valor={plano}
        aoMudar={setPlano}
      />
      <Segmentos
        rotulo={t('Ciclo')}
        segmentos={[
          { valor: 'mensal', rotulo: t(NOME_DO_CICLO.mensal) },
          { valor: 'anual', rotulo: t(NOME_DO_CICLO.anual) },
        ]}
        valor={ciclo}
        aoMudar={setCiclo}
      />

      {isenta && a.situacao !== 'isenta' ? (
        <Aviso tipo="info">
          {t('Isenta, a igreja não entra no ciclo de cobrança e nunca fica só para consulta.')}
        </Aviso>
      ) : null}

      <Botao
        titulo={t('Salvar mudanças')}
        larguraTotal
        carregando={salvando}
        desabilitado={!mudou}
        {...(mudou ? {} : { motivo: t('Nada mudou ainda.') })}
        aoPressionar={() => aoSalvar(mudanca, anterior)}
      />
      {simulacaoDisponivel ? (
        <Botao
          titulo={t('Simular pagamento')}
          variante="secundario"
          icone="confirmado"
          larguraTotal
          carregando={simulando}
          dica={t('Só para teste: marca a igreja como em dia.')}
          aoPressionar={aoSimular}
        />
      ) : null}
    </View>
  )
}
