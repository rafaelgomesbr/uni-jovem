import { useMutation } from '@tanstack/react-query'
import type { FuncaoNoMinisterio, Papel } from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import { VALIDADE_MAXIMA_DIAS, VALIDADE_PADRAO_DIAS } from '@/servicos/contratoDosConvites'
import type { DetalheDoMinisterio } from '@/servicos/contratoDosMinisterios'
import { Acordeao } from '@/ui/Acordeao'
import { Botao } from '@/ui/Botao'
import { BotaoDoCabecalho } from '@/ui/BotaoDoCabecalho'
import { Cartao } from '@/ui/Cartao'
import { EstadoVazio } from '@/ui/EstadoVazio'
import { Esqueleto, LinhaDeEsqueleto } from '@/ui/Esqueleto'
import { AvisoDeFalha } from '@/ui/Falha'
import { useFocoAoMudar, type NoDeTexto } from '@/ui/foco'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { ListaDeOpcoes } from '@/ui/ListaDeOpcoes'
import { useTravaDeEnvio, voltarOu } from '@/ui/navegacao'
import { Secao } from '@/ui/Secao'
import { Segmentos } from '@/ui/Segmentos'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { parametro } from '@/utilidades/parametros'

import { LinkCompartilhavel } from '../comunidade/LinkCompartilhavel'
import { useSoParaConsulta } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useMinisterio } from './consultas'
import {
  chamadasDosConvites,
  mensagemDoConviteDoMinisterio,
  quemConvidaNoMinisterio,
  quemEntraDireto,
  resumoDoConviteDoMinisterio,
  useInvalidarConvites,
  USOS_DE,
  type Quantas,
} from './convites'
import { SecaoConvitesDoMinisterio } from './SecaoConvitesDoMinisterio'

type Validade = '1' | '2' | '3' | '7'

const VALIDADES = ['1', '2', '3', '7'] as const

/** A validade que a tela sugere para a função (líder 2 dias, membro 7). */
const validadePadrao = (funcao: FuncaoNoMinisterio) =>
  String(VALIDADE_PADRAO_DIAS[funcao]) as Validade

export const FRASE_DO_LIDER_PARA_UMA_PESSOA = paraTraduzir(
  'O convite de líder vale para uma pessoa.',
)

/** O nome da função no cartão do convite criado (em português; a tela traduz). */
const FUNCAO_NO_CARTAO: Readonly<Record<FuncaoNoMinisterio, string>> = {
  membro: paraTraduzir('Membro do ministério'),
  lider: paraTraduzir('Líder do ministério'),
}

/** Rota `/ministerios/[ministerioId]/convidar`: o link para entrar num ministério. */
export function TelaConvidarParaOMinisterio() {
  const { t } = useIdioma()
  const { comunidadeAtiva } = useSessao()
  const ministerioId = parametro(useLocalSearchParams<{ ministerioId: string }>().ministerioId)
  if (!comunidadeAtiva || !ministerioId) {
    return (
      <Tela pilha titulo={t('Convidar para o ministério')}>
        <SemComunidade oQue={t('os convites do ministério')} />
      </Tela>
    )
  }
  return (
    <Carregar
      comunidadeId={comunidadeAtiva.id}
      igreja={comunidadeAtiva.nome}
      papel={comunidadeAtiva.papel}
      ministerioId={ministerioId}
    />
  )
}

function Carregar({
  comunidadeId,
  igreja,
  papel,
  ministerioId,
}: {
  comunidadeId: string
  igreja: string
  papel: Papel
  ministerioId: string
}) {
  const { t } = useIdioma()
  const detalhe = useMinisterio(comunidadeId, ministerioId)
  const soConsulta = useSoParaConsulta()
  if (detalhe.isPending) {
    return (
      <Tela pilha titulo={t('Convidar para o ministério')}>
        <Esqueleto rotulo={t('Carregando o ministério')}>
          <View style={{ gap: ESPACO.e16 }}>
            <LinhaDeEsqueleto altura={72} />
            <LinhaDeEsqueleto altura={72} />
          </View>
        </Esqueleto>
      </Tela>
    )
  }
  if (!detalhe.data) {
    return (
      <Tela pilha titulo={t('Convidar para o ministério')}>
        <AvisoDeFalha
          erro={detalhe.error}
          titulo={t('Não deu para abrir o ministério.')}
          mensagem={t('Confira a internet e tente de novo.')}
          aoTentarDeNovo={() => void detalhe.refetch()}
        />
      </Tela>
    )
  }
  const m = detalhe.data
  const quem = quemConvidaNoMinisterio({ papel, ministerio: m, soConsulta })
  if (!quem.pode) {
    return (
      <Tela pilha titulo={t('Convidar para o ministério')}>
        <EstadoVazio
          icone="seguranca"
          titulo={
            m.arquivado
              ? t('Este ministério está arquivado')
              : t('Convites do ministério são da liderança')
          }
          descricao={
            m.arquivado
              ? t(
                  'Ministério arquivado não recebe pessoas novas. Reative o ministério para convidar.',
                )
              : t(
                  'Quem lidera o ministério ou organiza a igreja cria os convites. Fale com um deles.',
                )
          }
          acao={{
            titulo: t('Voltar para o ministério'),
            aoPressionar: () =>
              voltarOu({ pathname: '/ministerios/[ministerioId]', params: { ministerioId: m.id } }),
          }}
        />
      </Tela>
    )
  }
  return (
    <Formulario
      comunidadeId={comunidadeId}
      igreja={igreja}
      papel={papel}
      ministerio={m}
      funcoes={quem.funcoes}
    />
  )
}

/**
 * Convidar para o ministério: "Entra como" (Líder só para a organização), "Para quantas pessoas"
 * (uma, ou várias para mandar num grupo; o de líder é sempre uma) e a validade em "Mais opções"
 * (padrão 7 dias para membro e 2 para líder). Criar fica no cabeçalho; a frase de resumo diz o que
 * está valendo. Depois, o link com Copiar, Compartilhar (WhatsApp) e o QR, e quem entra direto ou
 * vira pedido.
 */
function Formulario({
  comunidadeId,
  igreja,
  papel,
  ministerio: m,
  funcoes,
}: {
  comunidadeId: string
  igreja: string
  papel: Papel
  ministerio: DetalheDoMinisterio
  funcoes: readonly FuncaoNoMinisterio[]
}) {
  const { t } = useIdioma()
  const { conta } = useSessao()
  const [funcao, setFuncaoEscolhida] = useState<FuncaoNoMinisterio>('membro')
  const [quantasEscolhidas, setQuantas] = useState<Quantas>('uma')
  const [validade, setValidade] = useState<Validade>(validadePadrao('membro'))
  // Liderança é para uma pessoa só: o link de grupo não existe para líder (a API também recusa).
  const lider = funcao === 'lider'
  const quantas: Quantas = lider ? 'uma' : quantasEscolhidas
  function setFuncao(nova: FuncaoNoMinisterio) {
    setFuncaoEscolhida(nova)
    setValidade(validadePadrao(nova))
    if (nova === 'lider') setQuantas('uma')
  }
  const invalidar = useInvalidarConvites(comunidadeId, m.id)
  const trava = useTravaDeEnvio()
  const criar = useMutation({
    mutationFn: () =>
      chamadasDosConvites.criar(comunidadeId, m.id, {
        funcao,
        validadeDias: Number(validade),
        usosMaximos: USOS_DE[quantas],
      }),
    onSuccess: () => invalidar(),
    onSettled: trava.soltar,
  })
  const { alvo: tituloRef, pedirFoco } = useFocoAoMudar<NoDeTexto>(
    criar.data ? 'criado' : 'formulario',
  )

  function enviar() {
    // Um convite por envio: o segundo toque, antes da resposta, não cria outro link.
    if (!trava.pegar()) return
    pedirFoco()
    criar.mutate()
  }

  const voltarAoMinisterio = () =>
    voltarOu({ pathname: '/ministerios/[ministerioId]', params: { ministerioId: m.id } })

  if (criar.data) {
    const usos = criar.data.usosMaximos
    return (
      <Tela
        pilha
        titulo={t('Convite criado')}
        descricao={t('Mande o link agora: por segurança, ele só aparece uma vez.')}
        refDoTitulo={tituloRef}
      >
        <LinkCompartilhavel
          titulo={t('Convite para o ministério {{nome}}', { nome: m.nome })}
          papel={t(FUNCAO_NO_CARTAO[funcao])}
          destino={t('Ministério {{nome}}', { nome: m.nome })}
          link={criar.data.link}
          expiraEm={criar.data.expiraEm}
          mostrarQr
          mensagem={mensagemDoConviteDoMinisterio(funcao, m.nome, igreja, conta?.nome, t)}
          quemPodeUsar={
            usos > 1
              ? t(
                  'Até {{usos}} pessoas podem entrar por este link. Mande só para quem você quer convidar, como o grupo do ministério.',
                  { usos },
                )
              : t('O link vale para uma pessoa. Mande só para quem você quer convidar.')
          }
        />
        <Texto variante="corpo" cor="textoSuave">
          {quemEntraDireto(papel, igreja, t)}
        </Texto>
        <Botao
          titulo={t('Criar outro convite')}
          variante="secundario"
          icone="convidar"
          aoPressionar={() => {
            pedirFoco()
            criar.reset()
          }}
        />
        <Botao
          titulo={t('Voltar para o ministério')}
          variante="terciario"
          aoPressionar={voltarAoMinisterio}
        />
      </Tela>
    )
  }

  return (
    <Tela
      pilha
      titulo={t('Convidar para {{nome}}', { nome: m.nome })}
      descricao={t('Um link para entrar no ministério {{nome}}.', { nome: m.nome })}
      refDoTitulo={tituloRef}
      acao={
        <BotaoDoCabecalho
          titulo={t('Criar')}
          rotuloAcessivel={t('Criar o convite para o ministério {{nome}}', { nome: m.nome })}
          carregando={criar.isPending}
          aoPressionar={enviar}
        />
      }
    >
      <RolarAoTopoQuando pedido={criar.isError ? criar.submittedAt : 0} />
      {criar.error ? (
        <AvisoDeFalha erro={criar.error} titulo={t('O convite não foi criado')} />
      ) : null}
      {funcoes.length > 1 ? (
        <ListaDeOpcoes
          rotulo={t('Entra como')}
          valor={funcao}
          aoMudar={setFuncao}
          opcoes={[
            {
              valor: 'membro',
              rotulo: t('Membro'),
              descricao: t('Participa do ministério e é chamado para servir.'),
            },
            {
              valor: 'lider',
              rotulo: t('Líder do ministério'),
              descricao: t('Quem entrar por este link vira líder do ministério.'),
            },
          ]}
        />
      ) : null}
      <ListaDeOpcoes
        rotulo={t('Para quantas pessoas')}
        valor={quantas}
        aoMudar={setQuantas}
        opcoes={
          lider
            ? [
                {
                  valor: 'uma',
                  rotulo: t('Uma pessoa'),
                  descricao: t(FRASE_DO_LIDER_PARA_UMA_PESSOA),
                },
              ]
            : [
                {
                  valor: 'uma',
                  rotulo: t('Uma pessoa'),
                  descricao: t('O link vale para uma pessoa só.'),
                },
                {
                  valor: 'varias',
                  rotulo: t('Várias pessoas (para mandar num grupo)'),
                  descricao: t('Até {{varias}} pessoas entram pelo mesmo link.', {
                    varias: USOS_DE.varias,
                  }),
                },
              ]
        }
      />
      <Texto variante="corpo" cor="textoSuave">
        {resumoDoConviteDoMinisterio(funcao, quantas, Number(validade), t)}
      </Texto>
      <Acordeao
        chave="convidar-ministerio-mais-opcoes"
        rotuloRecolhido={t('Mais opções: validade do link. Recolhido, toque para ver.')}
        rotuloAberto={t('Mais opções: validade do link. Aberto, toque para recolher.')}
        cabecalho={() => <Texto variante="tituloItem">{t('Mais opções')}</Texto>}
      >
        <Secao
          titulo={t('Validade')}
          rodape={t('O máximo são {{n}} dias.', { n: VALIDADE_MAXIMA_DIAS })}
        >
          <Segmentos
            rotulo={t('Validade do link')}
            segmentos={VALIDADES.map((v) => ({
              valor: v,
              rotulo: t('1 dia', { n: Number(v), plural: '{{n}} dias' }),
            }))}
            valor={validade}
            aoMudar={setValidade}
          />
        </Secao>
      </Acordeao>
      <Cartao lista>
        <Lista>
          <LinhaDeLista
            icone="qr"
            titulo={t('Folha para a parede')}
            descricao={t('Para imprimir e colar no salão')}
            dica={t('Quem ler o QR pede para entrar. Você aceita ou recusa no ministério.')}
            aoPressionar={() =>
              router.push({
                pathname: '/ministerios/[ministerioId]/qr-da-parede',
                params: { ministerioId: m.id },
              })
            }
          />
        </Lista>
      </Cartao>
      <SecaoConvitesDoMinisterio
        comunidadeId={comunidadeId}
        ministerio={{ id: m.id, nome: m.nome }}
      />
    </Tela>
  )
}
