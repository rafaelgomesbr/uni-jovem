import { resumoDaBanda, semAcento } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { useEffect, useEffectEvent, useState } from 'react'
import { View } from 'react-native'

import { useIdioma } from '@/i18n'
import { paraTraduzir } from '@/i18n/traduzir'
import type { Atribuicao, DetalheDoEvento, Etapa } from '@/servicos/contratoDosEventos'
import { Aviso } from '@/ui/Aviso'
import { BarraDeProgresso } from '@/ui/BarraDeProgresso'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { MenuDeAcoes } from '@/ui/FolhaNaTela'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Texto } from '@/ui/Texto'
import { juntarFrases } from '@/utilidades/frases'

import { usePode } from '../comunidade/permissoes'
import { useEstaOnline } from '../offline/ProvedorOffline'
import { AVISO_DE_RASCUNHO, FolhaDeConvocar, useTirarDaConvocacao } from './Convocacao'
import { useConvocadosEmEspera, useRemovidasEmEspera } from './convocadosOtimistas'
import {
  descricaoDosPapeis,
  montarListaUnica,
  montarQuemVai,
  primeiroNome,
  type PapelDaPessoa,
  type PessoaNaLista,
} from './listaDeQuemVai'
import { contarRespostas, juntarNomes, textoDoLembrete } from './respostas'
import type { LembreteDoEncontro } from './useLembrete'

/** Valor do parâmetro de etapa para a equipe do evento como um todo (sem etapa). */
export const EQUIPE_GERAL = 'geral'

const PALAVRA_DA_RESPOSTA: Readonly<Record<Atribuicao['estado'], string>> = {
  confirmada: paraTraduzir('Confirmou'),
  pendente: paraTraduzir('Aguardando'),
  recusada: paraTraduzir('Não pode ir'),
  substituicao_pedida: paraTraduzir('Pediu troca'),
}

/** O chip da resposta da pessoa: palavra, ícone e cor juntos (a cor nunca é o único sinal). */
export function ChipDaResposta({ estado }: { estado: Atribuicao['estado'] }) {
  const { t } = useIdioma()
  const texto = t(PALAVRA_DA_RESPOSTA[estado])
  if (estado === 'confirmada') return <Chip situacao="aceitou" texto={texto} />
  if (estado === 'pendente') return <Chip situacao="aguardando" texto={texto} />
  if (estado === 'recusada') return <Chip situacao="naoPode" texto={texto} />
  return <Chip texto={texto} tom="info" icone="trocar" />
}

/**
 * A linha da pessoa na "Escala" (D74, D119): o rosto, o nome, o que ela faz (todos os papéis, juntos)
 * e a resposta. Para quem convoca, a linha se toca e abre uma folha com "Tirar da escala" (e de qual
 * papel, se há mais de um): um botão em cada linha repetia a mesma palavra nove vezes na tela. Quem
 * ainda está na espera do Desfazer mostra "A enviar": o servidor não sabe dela e ninguém foi avisado.
 */
export function LinhaDaPessoaNaEquipe({
  pessoa,
  aoTirar,
}: {
  pessoa: PessoaNaLista
  aoTirar: ((papeis: PapelDaPessoa[]) => void) | undefined
}) {
  const { t, idioma } = useIdioma()
  const [aberta, setAberta] = useState(false)
  const variosPapeis = pessoa.papeis.length > 1
  const mexe = aoTirar && !pessoa.emEspera
  return (
    <>
      <LinhaDeLista
        avatar={{ nome: pessoa.nome }}
        titulo={pessoa.nome}
        descricao={descricaoDosPapeis(pessoa, idioma)}
        linhasDaDescricao={0}
        extra={
          pessoa.emEspera ? (
            <Chip texto={t('A enviar')} tom="neutro" icone="relogio" />
          ) : (
            <ChipDaResposta estado={pessoa.estado} />
          )
        }
        {...(mexe
          ? {
              rotuloAcessivel: juntarFrases([
                pessoa.nome,
                descricaoDosPapeis(pessoa, idioma),
                t(PALAVRA_DA_RESPOSTA[pessoa.estado]),
              ]),
              dica: t('Abre o que dá para fazer com esta pessoa na escala.'),
              aoPressionar: () => setAberta(true),
            }
          : {})}
      />
      {mexe ? (
        <MenuDeAcoes
          aberto={aberta}
          titulo={pessoa.nome}
          aoFechar={() => setAberta(false)}
          acoes={[
            ...(variosPapeis
              ? pessoa.papeis.map((papel) => ({
                  titulo: t('Tirar de {{papel}}', { papel: papel.rotulo }),
                  icone: 'excluir' as const,
                  destrutiva: true,
                  aoPressionar: () => aoTirar([papel]),
                }))
              : []),
            {
              titulo: variosPapeis
                ? t('Tirar de tudo ({{n}} papéis)', { n: pessoa.papeis.length })
                : t('Tirar da escala'),
              icone: 'excluir' as const,
              destrutiva: true,
              aoPressionar: () => aoTirar(pessoa.papeis),
            },
          ]}
        />
      ) : null}
    </>
  )
}

/** "Lembrar Davi" e o que vem depois: "Lembrando Davi" (dá para desfazer) e "Davi foi lembrado". */
export function BotaoDeLembrar({
  lembrete,
  online,
}: {
  lembrete: LembreteDoEncontro
  online: boolean
}) {
  const { t, idioma } = useIdioma()
  // Quem falta muda quando a lista se refaz depois do envio: os nomes são os do toque.
  const [chamados, setChamados] = useState<readonly string[]>([])
  const { fase } = lembrete.estado
  if (fase !== 'ocioso') {
    const saiu = fase === 'enviado'
    return (
      <View style={{ gap: ESPACO.e8 }}>
        <Botao
          titulo={textoDoLembrete(
            chamados.length === 1 ? primeiroNome(chamados[0]!) : null,
            saiu,
            t,
          )}
          variante="feito"
          larguraTotal
          desabilitado
          {...(saiu ? {} : { icone: 'sino' as const, balancar: true })}
          aoPressionar={() => undefined}
        />
        {lembrete.estado.fase === 'enviado' ? (
          <Texto variante="apoio">{lembrete.estado.texto}</Texto>
        ) : null}
      </View>
    )
  }
  const { nomes } = lembrete
  return (
    <Botao
      titulo={
        nomes.length === 1
          ? t('Lembrar {{nome}}', { nome: primeiroNome(nomes[0]!) })
          : t('Lembrar {{n}} pessoa', { n: nomes.length, plural: 'Lembrar {{n}} pessoas' })
      }
      icone="sino"
      larguraTotal
      desabilitado={!online}
      {...(!online ? { motivo: t('Precisa de internet para avisar as pessoas.') } : {})}
      rotuloAcessivel={t('Lembrar {{nomes}} de responder', { nomes: juntarNomes(nomes, idioma) })}
      aoPressionar={() => {
        setChamados(nomes)
        lembrete.pedir()
      }}
    />
  )
}

/** O que a rota pede para abrir já na folha de convocar. */
export interface PedidoDeConvocacao {
  /** Vazio: a folha abre sem papel escolhido (quem convoca diz qual). */
  funcao: string | null
  /** O bloco do roteiro: o id da etapa ou o nome dela ("louvor"). */
  bloco: string | null
  /** A pessoa que já vem marcada ("Chamar para servir", D135). */
  pessoa?: string | null
}

/** A etapa que o `bloco` da rota nomeia (por id ou pelo nome, sem acento nem caixa). */
export function etapaDoBloco(
  evento: Pick<DetalheDoEvento, 'etapas'>,
  bloco: string | null,
): Etapa | null {
  if (!bloco) return null
  const alvo = semAcento(bloco)
  return evento.etapas.find((e) => e.id === bloco || semAcento(e.titulo) === alvo) ?? null
}

/**
 * Escala (D74, D118, D119): UMA lista do encontro, só de quem foi chamado para uma função. Quem se
 * inscreveu para participar fica em Inscrições. No alto, "8 de 9 confirmaram", quem falta e "Lembrar
 * Davi" (com Desfazer). Depois, a equipe em grupos com a contagem (versão C, D126): a função da banda
 * sem ninguém, "Falta responder", "Pediram troca", "Não podem ir" e "Confirmaram"; cada pessoa uma vez,
 * com todos os papéis. Embaixo, "Chamar mais alguém". No rascunho, um aviso lembra que ninguém recebe
 * nada antes de publicar.
 */
/** Os grupos da escala, na ordem do que pede cuidado primeiro (como `montarListaUnica` ordena). */
const GRUPOS_DA_ESCALA: readonly (readonly [Atribuicao['estado'], string])[] = [
  ['pendente', paraTraduzir('Falta responder')],
  ['substituicao_pedida', paraTraduzir('Pediram troca')],
  ['recusada', paraTraduzir('Não podem ir')],
  ['confirmada', paraTraduzir('Confirmaram')],
]

/** O número ao lado do título do grupo: lido junto com ele, sem depender da cor. */
function Contagem({ n }: { n: number }) {
  return (
    <Texto variante="apoio" cor="textoSuave" tabular>
      {String(n)}
    </Texto>
  )
}

export function QuemVai({
  evento,
  comunidadeId,
  lembrete,
  convocarInicial = null,
  aoUsarPedido,
}: {
  evento: DetalheDoEvento
  comunidadeId: string
  /** O lembrete a quem não respondeu (o mesmo botão que a barra do encontro usa). */
  lembrete: LembreteDoEncontro
  /**
   * "Convocar bateria" do Início (D78): a rota traz `?funcao=Bateria&bloco=louvor` e a folha abre
   * JÁ no papel, no bloco certo. Só vale na abertura da tela.
   */
  convocarInicial?: PedidoDeConvocacao | null
  /** A folha já abriu pelo pedido: quem guarda o pedido o esquece. */
  aoUsarPedido?: () => void
}) {
  const { t, idioma } = useIdioma()
  const pode = usePode()
  const online = useEstaOnline()
  const atribuir = pode('escala', 'atribuir')
  const emEspera = useConvocadosEmEspera(evento.id)
  const removidas = useRemovidasEmEspera()
  const tirar = useTirarDaConvocacao(evento, comunidadeId)
  const [folha, setFolha] = useState<{
    funcao: string | null
    /** Abre sem papel escolhido ("Convocar para a banda": a pessoa escolhe qual). */
    semPapel: boolean
    pessoa: string | null
    /** O bloco do roteiro de onde veio o pedido (só o link do Início traz). */
    etapa: Etapa | null
    aberta: boolean
    chave: number
  }>(() => ({
    funcao: convocarInicial?.funcao ?? null,
    semPapel: false,
    pessoa: convocarInicial?.pessoa ?? null,
    etapa: etapaDoBloco(evento, convocarInicial?.bloco ?? null),
    aberta: convocarInicial !== null,
    chave: 0,
  }))

  // Quem tirou e ainda espera o Desfazer já não aparece; quem foi convocado e ainda espera, sim.
  const doServidor = evento.atribuicoes.filter((a) => !removidas.has(a.id))
  const todas = [
    ...doServidor.map((a) => ({ ...a, emEspera: false })),
    ...emEspera.map((c) => ({
      id: c.chave,
      etapaId: c.etapaId,
      vinculoId: c.vinculoId,
      funcao: c.funcao,
      estado: 'pendente' as const,
      nome: c.nome,
      emEspera: true,
    })),
  ]
  // As contas de quem respondeu só contam quem o servidor já conhece (quem espera ainda não foi avisado).
  const respostas = contarRespostas(doServidor)
  const { banda } = montarQuemVai(todas, evento.etapas, idioma)
  const pessoas = montarListaUnica(todas, evento.etapas, idioma)
  const faltaNaBanda = resumoDaBanda(
    banda.flatMap((p) => p.papeis.map((x) => ({ funcao: x.funcao, estado: x.estado }))),
  ).faltam
  const semConvocados = todas.length === 0
  const confirmaram = t('{{n}} de {{total}} confirmou', {
    n: respostas.confirmados,
    total: respostas.convocados,
    plural: '{{n}} de {{total}} confirmaram',
  })

  const abrirFolha = (funcao: string | null = null, semPapel = false) =>
    setFolha((f) => ({
      funcao,
      semPapel,
      pessoa: null,
      etapa: null,
      aberta: true,
      chave: f.chave + 1,
    }))
  // O pedido já foi atendido ao montar (estado inicial da folha): avisa quem o guarda.
  const usarPedido = useEffectEvent(() => {
    if (convocarInicial) aoUsarPedido?.()
  })
  useEffect(() => {
    usarPedido()
  }, [])
  return (
    <>
      {atribuir && evento.status === 'rascunho' ? (
        <Aviso tipo="info">{t(AVISO_DE_RASCUNHO)}</Aviso>
      ) : null}

      {semConvocados ? (
        atribuir ? (
          <EstadoVazio
            icone="escalas"
            titulo={t('Ninguém na escala ainda.')}
            descricao={t('Convoque quem vai ter uma função neste encontro.')}
            acao={{
              titulo: t('Convocar pessoas'),
              icone: 'adicionar',
              aoPressionar: () => abrirFolha(),
            }}
          />
        ) : (
          <Texto variante="corpo" cor="textoSuave">
            {t('Ninguém na escala ainda.')}
          </Texto>
        )
      ) : (
        <>
          <Cartao>
            <View style={{ gap: ESPACO.e12 }}>
              <Texto variante="secao" accessibilityRole="header">
                {confirmaram}
              </Texto>
              <BarraDeProgresso
                fracao={respostas.convocados ? respostas.confirmados / respostas.convocados : 0}
                rotulo={confirmaram}
                trilho="tonal"
              />
              {respostas.pendentes > 0 ? (
                <Texto variante="corpo" cor="textoSuave">
                  {respostas.pendentes === 1
                    ? t('Falta {{nome}} responder.', {
                        nome: primeiroNome(respostas.nomesPendentes[0]!),
                      })
                    : t('Faltam responder: {{nomes}}.', {
                        nomes: juntarNomes(respostas.nomesPendentes.map(primeiroNome), idioma),
                      })}
                </Texto>
              ) : null}
            </View>
            {atribuir && (lembrete.disponivel || lembrete.estado.fase !== 'ocioso') ? (
              <View style={{ marginTop: ESPACO.e4 }}>
                <BotaoDeLembrar lembrete={lembrete} online={online} />
              </View>
            ) : null}
          </Cartao>
          {atribuir && faltaNaBanda.length > 0 ? (
            <Secao titulo={t('Falta na banda')} acao={<Contagem n={faltaNaBanda.length} />}>
              <Cartao lista>
                <Lista>
                  {faltaNaBanda.map((f) => (
                    <LinhaDeLista
                      key={`falta-${f}`}
                      icone="avisoAlerta"
                      titulo={t(f)}
                      descricao={t('Ninguém ainda')}
                      extra={
                        <Botao
                          titulo={t('Convocar')}
                          tamanho="compacto"
                          variante="secundario"
                          rotuloAcessivel={t('Convocar para {{funcao}}', { funcao: t(f) })}
                          aoPressionar={() => abrirFolha(f)}
                        />
                      }
                    />
                  ))}
                </Lista>
              </Cartao>
            </Secao>
          ) : null}
          {GRUPOS_DA_ESCALA.map(([estado, titulo]) => {
            const doGrupo = pessoas.filter((p) => p.estado === estado)
            if (doGrupo.length === 0) return null
            return (
              <Secao key={estado} titulo={t(titulo)} acao={<Contagem n={doGrupo.length} />}>
                <Cartao lista>
                  <Lista>
                    {doGrupo.map((p) => (
                      <LinhaDaPessoaNaEquipe
                        key={p.vinculoId}
                        pessoa={p}
                        aoTirar={atribuir ? (papeis) => tirar(p, papeis) : undefined}
                      />
                    ))}
                  </Lista>
                </Cartao>
              </Secao>
            )
          })}
        </>
      )}

      {atribuir && !semConvocados ? (
        <View style={{ alignItems: 'center' }}>
          <Botao
            titulo={t('Chamar mais alguém')}
            variante="terciario"
            desabilitado={!online}
            {...(!online ? { motivo: t('Precisa de internet para avisar as pessoas.') } : {})}
            aoPressionar={() => abrirFolha()}
          />
        </View>
      ) : null}

      {atribuir ? (
        <>
          <FolhaDeConvocar
            key={folha.chave}
            evento={evento}
            etapa={folha.etapa}
            comunidadeId={comunidadeId}
            aberta={folha.aberta}
            funcaoInicial={folha.funcao}
            semPapelInicial={folha.semPapel}
            pessoaInicial={folha.pessoa}
            aoFechar={() => setFolha((f) => ({ ...f, aberta: false }))}
          />
        </>
      ) : null}
    </>
  )
}
