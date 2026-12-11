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
  TipoDeEnvio,
  UltimaCobranca,
} from '@/servicos/contratoDaAssinatura'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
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
  mudarCobrancaDaIgreja,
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

/** A igreja que o Criador ainda não pôs na cobrança (D120). */
const FORA = {
  nome: paraTraduzir('Fora da cobrança'),
  icone: 'pausar' as NomeDoIcone,
  tom: 'neutro' as TomDoChip,
}

/** Ainda no teste e sem a cobrança ligada pelo Criador: ninguém conta prazo nenhum. */
export function foraDaCobranca(a: AssinaturaDaComunidade): boolean {
  return a.controlePorIgreja && a.cobrancaLigadaEm === null && a.situacao === 'teste'
}

/** O chip da igreja: a situação ou "Fora da cobrança". */
function aparencia(a: AssinaturaDaComunidade) {
  return foraDaCobranca(a) ? FORA : SITUACAO[a.situacao]
}

const NOME_DO_ENVIO: Readonly<Record<TipoDeEnvio, string>> = {
  criada: paraTraduzir('E-mail da cobrança'),
  atraso_1: paraTraduzir('Lembrete de atraso do 1º dia'),
  atraso_7: paraTraduzir('Lembrete de atraso do 7º dia'),
  atraso_14: paraTraduzir('Lembrete de atraso do 14º dia'),
  so_leitura: paraTraduzir('Aviso de só consulta'),
}

const DIA_MS = 24 * 60 * 60_000
const dias = (iso: string, n: number) => new Date(Date.parse(iso) + n * DIA_MS).toISOString()

/**
 * A linha do tempo da cobrança de uma igreja ligada (D120), em frases curtas: quando e por quem foi
 * ligada, o que já foi enviado e o que vem a seguir. Vazia para quem está fora da cobrança.
 */
export function linhaDoTempoDaCobranca(
  a: AssinaturaDaComunidade,
  idioma: Idioma = idiomaAtivo(),
  agora: Date = new Date(),
): string[] {
  if (!a.controlePorIgreja || a.cobrancaLigadaEm === null) return []
  const t = tradutorPara(idioma)
  const data = (iso: string) => formatarData(iso, idioma)
  const linhas = [
    a.cobrancaLigadaPor
      ? t('Ligada em {{data}} por {{nome}}', {
          data: data(a.cobrancaLigadaEm),
          nome: a.cobrancaLigadaPor,
        })
      : t('Ligada em {{data}}', { data: data(a.cobrancaLigadaEm) }),
  ]
  const aberta =
    a.ultimaCobranca?.situacao === 'pendente' || a.ultimaCobranca?.situacao === 'vencida'
      ? a.ultimaCobranca
      : null
  const jaSaiu = a.envios.some((e) => e.tipo === 'criada')

  if (a.situacao === 'teste') {
    if (!a.testeAte) {
      linhas.push(t('O teste começa quando a cobrança geral for ligada.'))
    } else {
      if (!jaSaiu) {
        const saida = dias(a.testeAte, -7)
        linhas.push(
          Date.parse(saida) > agora.getTime()
            ? t('O e-mail da cobrança sai em {{data}}', { data: data(saida) })
            : t('O e-mail da cobrança sai em até um dia'),
        )
      }
      const vencimento = aberta?.vencimento ?? a.testeAte
      linhas.push(t('Vence em {{data}}', { data: data(vencimento) }))
      linhas.push(
        t('Sem pagamento, fica só para consulta em {{data}}', { data: data(dias(vencimento, 15)) }),
      )
    }
  } else if (a.situacao === 'ativa' && a.pagoAte && !aberta) {
    linhas.push(
      t('A próxima cobrança sai por e-mail em {{data}}', { data: data(dias(a.pagoAte, -7)) }),
    )
  } else if (a.situacao === 'em_atraso' && a.toleranciaAte) {
    linhas.push(
      t('Sem pagamento, fica só para consulta em {{data}}', { data: data(a.toleranciaAte) }),
    )
  }

  for (const e of a.envios) {
    const envio = t(NOME_DO_ENVIO[e.tipo])
    linhas.push(
      e.administradores === 1
        ? t('{{envio}} enviado em {{data}} para 1 administrador', {
            envio,
            data: data(e.enviadoEm),
          })
        : t('{{envio}} enviado em {{data}} para {{n}} administradores', {
            envio,
            data: data(e.enviadoEm),
            n: e.administradores,
          }),
    )
  }
  return linhas
}

const NOME_DO_PLANO: Readonly<Record<PlanoDaAssinatura, string>> = {
  congregacao: paraTraduzir('Congregação'),
  igreja: paraTraduzir('Igreja'),
}

const NOME_DO_CICLO: Readonly<Record<CicloDaAssinatura, string>> = {
  mensal: paraTraduzir('Mensal'),
  anual: paraTraduzir('Anual'),
}

type Filtro = 'todas' | 'fora' | SituacaoDaAssinatura

const FILTROS: readonly { valor: Filtro; rotulo: string }[] = [
  { valor: 'todas', rotulo: paraTraduzir('Todas') },
  { valor: 'fora', rotulo: FORA.nome },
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
  if (foraDaCobranca(a)) return t('O teste só começa quando você ligar a cobrança')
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

/** Com o controle por igreja (D120), as frases dizem que só vale para as igrejas ligadas. */
export const TEXTO_DA_COBRANCA_DESLIGADA_POR_IGREJA = paraTraduzir(
  'A cobrança geral está desligada: nenhuma igreja é cobrada, nem as que você ligou aqui. O teste delas começa quando a cobrança geral for ligada.',
)

export const TEXTO_DA_COBRANCA_LIGADA_POR_IGREJA = paraTraduzir(
  'A cobrança geral está ligada: só as igrejas que você ligou aqui recebem a cobrança por e-mail, depois do teste. Quem não paga fica só para consulta depois da tolerância.',
)

/**
 * O interruptor geral, no alto da tela: ícone, título e frase dizem o estado (a cor só acompanha).
 * Sem o campo na resposta (API anterior), não diz nada em vez de adivinhar.
 */
function SituacaoDaCobranca({ ativa, porIgreja }: { ativa: boolean | null; porIgreja: boolean }) {
  const { t } = useIdioma()
  if (ativa === null) return null
  return ativa ? (
    <Aviso tipo="alerta" titulo={t('Cobrança ligada')}>
      {t(porIgreja ? TEXTO_DA_COBRANCA_LIGADA_POR_IGREJA : TEXTO_DA_COBRANCA_LIGADA)}
    </Aviso>
  ) : (
    <Aviso tipo="info" titulo={t('Cobrança desligada')}>
      {t(porIgreja ? TEXTO_DA_COBRANCA_DESLIGADA_POR_IGREJA : TEXTO_DA_COBRANCA_DESLIGADA)}
    </Aviso>
  )
}

/** As igrejas do filtro: "Em teste" não inclui quem está fora da cobrança. */
function noFiltro(a: AssinaturaDaComunidade, filtro: Filtro): boolean {
  if (filtro === 'todas') return true
  if (filtro === 'fora') return foraDaCobranca(a)
  return a.situacao === filtro && !foraDaCobranca(a)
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
  const porIgreja = todas.some((a) => a.controlePorIgreja)
  const visiveis = todas.filter((a) => noFiltro(a, filtro))
  const escolhida = todas.find((a) => a.comunidadeId === aberta) ?? null
  const filtros = FILTROS.filter((f) => porIgreja || f.valor !== 'fora').map((f) => ({
    ...f,
    rotulo: t(f.rotulo),
  }))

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
          <SituacaoDaCobranca ativa={lista.data?.cobrancaAtiva ?? null} porIgreja={porIgreja} />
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
              <Cartao lista>
                <Lista>
                  {visiveis.map((a) => (
                    <LinhaDaAssinatura
                      key={a.comunidadeId}
                      assinatura={a}
                      aoAbrir={() => setAberta(a.comunidadeId)}
                    />
                  ))}
                </Lista>
              </Cartao>
            </Secao>
          )}
        </>
      )}

      <FolhaDaAssinatura
        assinatura={escolhida}
        cobrancaAtiva={lista.data?.cobrancaAtiva === true}
        aoFechar={() => setAberta(null)}
      />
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
  const s = aparencia(a)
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
  cobrancaAtiva,
  aoFechar,
}: {
  assinatura: AssinaturaDaComunidade | null
  cobrancaAtiva: boolean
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

  // Ligar ou tirar a cobrança da igreja (D120): vale na hora, com confirmação, fora do rascunho.
  const ligar = useAcaoDePlataforma<
    unknown,
    { comunidadeId: string; nome: string; ligada: boolean }
  >({
    mutationFn: ({ comunidadeId, ligada }) => mudarCobrancaDaIgreja(comunidadeId, ligada),
    onSuccess: async (_r, p) => {
      mostrarToast({
        texto: p.ligada
          ? t('Cobrança de {{nome}} ligada.', { nome: p.nome })
          : t('{{nome}} saiu da cobrança.', { nome: p.nome }),
      })
      await reler()
    },
  })

  const confirmarCobranca = (a: AssinaturaDaComunidade, ligada: boolean) => {
    aoFechar()
    depoisDeFechar(() => {
      void (async () => {
        const diasDeTeste = a.piloto ? 90 : 60
        const ok = await confirmar(
          ligada
            ? {
                titulo: t('Ligar a cobrança de {{nome}}?', { nome: a.nome }),
                mensagem: cobrancaAtiva
                  ? t(
                      'O teste de {{dias}} dias começa hoje. Sete dias antes do fim, os administradores recebem o e-mail com a cobrança. Enquanto estiver no teste, dá para tirar.',
                      { dias: diasDeTeste },
                    )
                  : t(
                      'A igreja entra na lista da cobrança, mas nada acontece enquanto a cobrança geral estiver desligada. O teste de {{dias}} dias começa quando ela for ligada.',
                      { dias: diasDeTeste },
                    ),
                confirmar: t('Ligar a cobrança'),
              }
            : {
                titulo: t('Tirar {{nome}} da cobrança?', { nome: a.nome }),
                mensagem: t(
                  'O prazo do teste some e, se o e-mail da cobrança já saiu, a cobrança é cancelada. Dá para ligar de novo depois, e o teste recomeça do zero.',
                ),
                confirmar: t('Tirar da cobrança'),
                destrutivo: true,
              },
        )
        if (ok) ligar.executar({ comunidadeId: a.comunidadeId, nome: a.nome, ligada })
      })()
    })
  }

  return (
    <>
      {mudar.erro ? <AvisoDeFalha erro={mudar.erro} titulo={t('A assinatura não mudou')} /> : null}
      {simular.erro ? (
        <AvisoDeFalha erro={simular.erro} titulo={t('A simulação não passou')} />
      ) : null}
      {ligar.erro ? (
        <AvisoDeFalha erro={ligar.erro} titulo={t('A cobrança da igreja não mudou')} />
      ) : null}
      <FolhaNaTela aberta={assinatura !== null} titulo={assinatura?.nome ?? ''} aoFechar={aoFechar}>
        {assinatura ? (
          <CobrancaDaIgreja
            assinatura={assinatura}
            executando={ligar.executando}
            aoLigar={() => confirmarCobranca(assinatura, true)}
            aoTirar={() => confirmarCobranca(assinatura, false)}
          />
        ) : null}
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
      <PedidoDeCodigo
        prova={mudar.prova ?? simular.prova ?? ligar.prova}
        motivo={t('Para mudar a assinatura')}
      />
    </>
  )
}

/**
 * A cobrança desta igreja (D120), no alto da folha: fora dela, o que acontece ao ligar e o botão;
 * ligada, a linha do tempo (quando e por quem, o que já saiu, o que vem) e, só no teste, "Tirar".
 * Isenta e fora da cobrança: nada a mostrar (o chip já diz "Isenta").
 */
function CobrancaDaIgreja({
  assinatura: a,
  executando,
  aoLigar,
  aoTirar,
}: {
  assinatura: AssinaturaDaComunidade
  executando: boolean
  aoLigar: () => void
  aoTirar: () => void
}) {
  const { t, idioma } = useIdioma()
  if (!a.controlePorIgreja) return null
  if (a.cobrancaLigadaEm === null) {
    if (a.situacao === 'isenta') return null
    return (
      <View style={{ gap: ESPACO.e8, marginBottom: ESPACO.e16 }}>
        <Texto variante="corpo">
          {t(
            'Esta igreja ainda não é cobrada. Ao ligar, o teste de {{dias}} dias começa e, sete dias antes do fim, os administradores recebem o e-mail com a cobrança.',
            { dias: a.piloto ? 90 : 60 },
          )}
        </Texto>
        <Botao
          titulo={t('Ligar a cobrança desta igreja')}
          variante="secundario"
          icone="iniciar"
          larguraTotal
          carregando={executando}
          aoPressionar={aoLigar}
        />
      </View>
    )
  }
  const linhas = linhaDoTempoDaCobranca(a, idioma)
  return (
    <View style={{ gap: ESPACO.e8, marginBottom: ESPACO.e16 }}>
      <Texto variante="tituloItem">{t('Cobrança desta igreja')}</Texto>
      {linhas.map((linha) => (
        <Texto key={linha} variante="corpo" cor="textoSuave">
          {linha}
        </Texto>
      ))}
      {a.situacao === 'teste' ? (
        <Botao
          titulo={t('Tirar da cobrança')}
          variante="terciario"
          icone="pausar"
          larguraTotal
          carregando={executando}
          dica={t('Só enquanto estiver no teste. Depois disso, marque como isenta.')}
          aoPressionar={aoTirar}
        />
      ) : null}
    </View>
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
  const s = aparencia(a)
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

      <Cartao intervalo={0}>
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
      </Cartao>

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
