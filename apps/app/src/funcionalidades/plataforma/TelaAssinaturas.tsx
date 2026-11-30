import { useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { CHAVES } from '@/estado/clienteDeConsulta'
import { useSessao } from '@/estado/sessao'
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
  teste: { nome: 'Em teste', icone: 'relogio', tom: 'info' },
  ativa: { nome: 'Em dia', icone: 'confirmado', tom: 'sucesso' },
  em_atraso: { nome: 'Atrasada', icone: 'avisoAlerta', tom: 'alerta' },
  so_leitura: { nome: 'Só consulta', icone: 'cadeado', tom: 'erro' },
  isenta: { nome: 'Isenta', icone: 'coracao', tom: 'neutro' },
}

const NOME_DO_PLANO: Readonly<Record<PlanoDaAssinatura, string>> = {
  congregacao: 'Congregação',
  igreja: 'Igreja',
}

const NOME_DO_CICLO: Readonly<Record<CicloDaAssinatura, string>> = {
  mensal: 'Mensal',
  anual: 'Anual',
}

type Filtro = 'todas' | SituacaoDaAssinatura

const FILTROS: readonly { valor: Filtro; rotulo: string }[] = [
  { valor: 'todas', rotulo: 'Todas' },
  { valor: 'teste', rotulo: SITUACAO.teste.nome },
  { valor: 'ativa', rotulo: SITUACAO.ativa.nome },
  { valor: 'em_atraso', rotulo: SITUACAO.em_atraso.nome },
  { valor: 'so_leitura', rotulo: SITUACAO.so_leitura.nome },
  { valor: 'isenta', rotulo: SITUACAO.isenta.nome },
]

/** "Até quando" depende da situação: o fim do teste, do período pago ou da tolerância. */
export function ateQuando(a: AssinaturaDaComunidade): string {
  switch (a.situacao) {
    case 'teste':
      return a.testeAte ? `Teste até ${formatarData(a.testeAte)}` : 'Em teste'
    case 'ativa':
      return a.pagoAte ? `Em dia até ${formatarData(a.pagoAte)}` : 'Em dia'
    case 'em_atraso':
      return a.toleranciaAte
        ? `Tolerância até ${formatarData(a.toleranciaAte)}`
        : 'Atrasada, sem data de tolerância'
    case 'so_leitura':
      return 'Só consulta até regularizar'
    case 'isenta':
      return 'Sem prazo'
  }
}

function textoDaCobranca(c: UltimaCobranca | null): string | null {
  if (!c) return null
  switch (c.situacao) {
    case 'paga':
      return c.pagaEm ? `Última cobrança paga em ${formatarData(c.pagaEm)}` : 'Última cobrança paga'
    case 'pendente':
      return c.vencimento
        ? `Última cobrança em aberto, vence em ${formatarData(c.vencimento)}`
        : 'Última cobrança em aberto'
    case 'vencida':
      return c.vencimento
        ? `Última cobrança vencida em ${formatarData(c.vencimento)}`
        : 'Última cobrança vencida'
    case 'cancelada':
      return 'Última cobrança cancelada'
  }
}

/** Plano, ciclo, piloto e fundador numa linha só ("Igreja · Mensal · Piloto · Fundador"). */
function resumoDoPlano(a: AssinaturaDaComunidade): string {
  return [
    a.plano ? `Plano ${NOME_DO_PLANO[a.plano]}` : 'Sem plano escolhido',
    a.ciclo ? NOME_DO_CICLO[a.ciclo] : null,
    a.piloto ? 'Piloto' : null,
    a.fundador ? 'Fundador' : null,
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
export const TEXTO_DA_COBRANCA_DESLIGADA =
  'A cobrança está desligada: nenhuma igreja é cobrada e ninguém fica só para consulta.'

export const TEXTO_DA_COBRANCA_LIGADA =
  'A cobrança está ligada: as igrejas fora do teste e sem isenção recebem a cobrança por e-mail, e quem não paga fica só para consulta depois da tolerância.'

/**
 * O interruptor geral, no alto da tela: ícone, título e frase dizem o estado (a cor só acompanha).
 * Sem o campo na resposta (API anterior), não diz nada em vez de adivinhar.
 */
function SituacaoDaCobranca({ ativa }: { ativa: boolean | null }) {
  if (ativa === null) return null
  return ativa ? (
    <Aviso tipo="alerta" titulo="Cobrança ligada">
      {TEXTO_DA_COBRANCA_LIGADA}
    </Aviso>
  ) : (
    <Aviso tipo="info" titulo="Cobrança desligada">
      {TEXTO_DA_COBRANCA_DESLIGADA}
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
  const lista = useAssinaturas()
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [aberta, setAberta] = useState<string | null>(null)

  if (!conta?.criador) {
    return (
      <Tela pilha titulo="Assinaturas">
        <EstadoVazio
          icone="seguranca"
          titulo="Área do Criador"
          descricao="Só quem criou a plataforma acessa esta área."
          acao={{ titulo: 'Voltar para o início', aoPressionar: () => router.replace('/') }}
        />
      </Tela>
    )
  }

  const todas = lista.data?.assinaturas ?? []
  const visiveis = filtro === 'todas' ? todas : todas.filter((a) => a.situacao === filtro)
  const escolhida = todas.find((a) => a.comunidadeId === aberta) ?? null

  return (
    <Tela
      pilha
      titulo="Assinaturas"
      descricao="A situação de cada igreja. Mudanças ficam na auditoria"
    >
      {exigeProvaDeSegundoFator(lista.error) ? (
        <ProvaDeSegundoFator
          motivo="Para ver as assinaturas"
          aoConfirmar={() => void lista.refetch()}
        />
      ) : lista.isPending ? (
        <Esqueleto rotulo="Carregando as assinaturas">
          <CartaoDeEsqueleto />
          <CartaoDeEsqueleto />
        </Esqueleto>
      ) : assinaturasIndisponiveis(lista.error) ? (
        <EstadoVazio
          icone="plataforma"
          titulo="Assinaturas ainda não chegaram a este servidor"
          descricao="Quando a versão nova da API estiver aqui, a situação de cada igreja aparece nesta tela."
          acao={{ titulo: 'Voltar para a Plataforma', aoPressionar: () => voltarOu('/plataforma') }}
        />
      ) : lista.error ? (
        <ErroDaTela
          erro={lista.error}
          titulo="As assinaturas não abriram"
          aoTentarDeNovo={() => void lista.refetch()}
        />
      ) : (
        <>
          <SituacaoDaCobranca ativa={lista.data?.cobrancaAtiva ?? null} />
          <PilulasDeFiltro
            rotulo="Mostrar assinaturas"
            pilulas={FILTROS}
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
                  ? 'Nenhuma igreja ainda'
                  : `Nenhuma igreja na situação "${FILTROS.find((f) => f.valor === filtro)?.rotulo ?? ''}"`
              }
              descricao={
                todas.length === 0
                  ? 'Quando uma comunidade for criada, a assinatura dela aparece aqui.'
                  : 'Escolha outra situação ou veja todas.'
              }
              acao={
                todas.length === 0
                  ? {
                      titulo: 'Voltar para a Plataforma',
                      aoPressionar: () => voltarOu('/plataforma'),
                    }
                  : { titulo: 'Ver todas', aoPressionar: () => setFiltro('todas') }
              }
            />
          ) : (
            <Secao titulo="Igrejas">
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
  const s = SITUACAO[a.situacao]
  const descricao = `${resumoDoPlano(a)}\n${ateQuando(a)}`
  return (
    <LinhaDeLista
      titulo={a.nome}
      descricao={descricao}
      linhasDaDescricao={3}
      extra={<Chip texto={s.nome} tom={s.tom} icone={s.icone} />}
      rotuloAcessivel={`${a.nome}. ${s.nome}. ${descricao.replace('\n', '. ')}. Abrir`}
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
  const consultas = useQueryClient()
  const reler = () => consultas.invalidateQueries({ queryKey: CHAVES.assinaturas, exact: true })

  const mudar = useAcaoDePlataforma<unknown, Pedido>({
    mutationFn: ({ comunidadeId, mudanca }) => mudarAssinatura(comunidadeId, mudanca),
    onSuccess: async (_r, p) => {
      aplicarNaLista(consultas, p.comunidadeId, p.mudanca)
      const anterior = p.anterior
      mostrarToast({
        texto: anterior
          ? `Assinatura de ${p.nome} atualizada.`
          : `Assinatura de ${p.nome} voltou ao que era.`,
        ...(anterior
          ? {
              acao: {
                titulo: 'Desfazer',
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
      mostrarToast({ texto: `Pagamento simulado para ${p.nome}.` })
      await reler()
    },
  })

  return (
    <>
      {mudar.erro ? <AvisoDeFalha erro={mudar.erro} titulo="A assinatura não mudou" /> : null}
      {simular.erro ? <AvisoDeFalha erro={simular.erro} titulo="A simulação não passou" /> : null}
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
                    titulo: `Mudar a assinatura de ${assinatura.nome}?`,
                    mensagem: descreverMudanca(mudanca),
                    confirmar: 'Salvar mudanças',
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
                    titulo: `Simular pagamento de ${assinatura.nome}?`,
                    mensagem:
                      'Só para teste, sem dinheiro de verdade: a igreja passa a "Em dia" como se tivesse pago.',
                    confirmar: 'Simular pagamento',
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
      <PedidoDeCodigo prova={mudar.prova ?? simular.prova} motivo="Para mudar a assinatura" />
    </>
  )
}

function descreverMudanca(m: MudancaDaAssinatura): string {
  return [
    m.isenta === true ? 'Fica isenta, sem cobrança.' : null,
    m.isenta === false ? 'Deixa de ser isenta e volta ao ciclo de cobrança.' : null,
    m.piloto === true ? 'Entra no piloto, com 90 dias de teste.' : null,
    m.piloto === false ? 'Sai do piloto.' : null,
    m.fundador === true ? 'Vira fundadora, com o preço travado por 24 meses.' : null,
    m.fundador === false ? 'Deixa de ser fundadora.' : null,
    m.plano ? `Plano ${NOME_DO_PLANO[m.plano]}.` : null,
    m.ciclo ? `Ciclo ${NOME_DO_CICLO[m.ciclo].toLowerCase()}.` : null,
    // Vale também para a isenção: ao desfazer, a API devolve a situação que a igreja tinha antes.
    'Dá para desfazer logo depois.',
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
  const [isenta, setIsenta] = useState(a.situacao === 'isenta')
  const [piloto, setPiloto] = useState(a.piloto)
  const [fundador, setFundador] = useState<boolean | null>(a.fundador)
  const [plano, setPlano] = useState<PlanoDaAssinatura | null>(a.plano)
  const [ciclo, setCiclo] = useState<CicloDaAssinatura | null>(a.ciclo)
  const { mudanca, anterior } = diferenca(a, { isenta, piloto, fundador, plano, ciclo })
  const mudou = Object.keys(mudanca).length > 0
  const s = SITUACAO[a.situacao]
  const cobranca = textoDaCobranca(a.ultimaCobranca)

  return (
    <View style={{ gap: ESPACO.e16 }}>
      <View
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: ESPACO.e8 }}
      >
        <Chip texto={s.nome} tom={s.tom} icone={s.icone} />
        <Texto variante="corpo" cor="textoSuave">
          {ateQuando(a)}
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
            rotulo="Igreja isenta (sem cobrança)"
            descricao={isenta ? 'Ligado: nunca recebe cobrança' : 'Desligado'}
            ligado={isenta}
            aoMudar={setIsenta}
          />
          <Interruptor
            rotulo="Piloto (90 dias)"
            descricao={piloto ? 'Ligado: o teste vai a 90 dias' : 'Desligado'}
            ligado={piloto}
            aoMudar={setPiloto}
          />
          {fundador !== null ? (
            <Interruptor
              rotulo="Fundador (preço travado por 24 meses)"
              descricao={fundador ? 'Ligado: o preço de fundador vale por 24 meses' : 'Desligado'}
              ligado={fundador}
              aoMudar={setFundador}
            />
          ) : null}
        </Lista>
      </CartaoDeVidro>

      <Segmentos
        rotulo="Plano"
        segmentos={[
          { valor: 'congregacao', rotulo: NOME_DO_PLANO.congregacao },
          { valor: 'igreja', rotulo: NOME_DO_PLANO.igreja },
        ]}
        valor={plano}
        aoMudar={setPlano}
      />
      <Segmentos
        rotulo="Ciclo"
        segmentos={[
          { valor: 'mensal', rotulo: NOME_DO_CICLO.mensal },
          { valor: 'anual', rotulo: NOME_DO_CICLO.anual },
        ]}
        valor={ciclo}
        aoMudar={setCiclo}
      />

      {isenta && a.situacao !== 'isenta' ? (
        <Aviso tipo="info">
          Isenta, a igreja não entra no ciclo de cobrança e nunca fica só para consulta.
        </Aviso>
      ) : null}

      <Botao
        titulo="Salvar mudanças"
        larguraTotal
        carregando={salvando}
        desabilitado={!mudou}
        {...(mudou ? {} : { motivo: 'Nada mudou ainda.' })}
        aoPressionar={() => aoSalvar(mudanca, anterior)}
      />
      {simulacaoDisponivel ? (
        <Botao
          titulo="Simular pagamento"
          variante="secundario"
          icone="confirmado"
          larguraTotal
          carregando={simulando}
          dica="Só para teste: marca a igreja como em dia."
          aoPressionar={aoSimular}
        />
      ) : null}
    </View>
  )
}
