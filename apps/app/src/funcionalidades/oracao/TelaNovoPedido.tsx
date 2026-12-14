import {
  VISIBILIDADE_PADRAO_DE_ORACAO,
  type Idioma,
  type TipoDeOracao,
  type VisibilidadeDeOracao,
} from '@uj/dominio'
import { ESPACO } from '@uj/tokens'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { paraTraduzir, traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import { idiomaAtivo } from '@/i18n/idiomaAtivo'
import { tradutorPara } from '@/i18n/traduzir'
import { origemPublica } from '@/servicos/enderecos'
import { mensagemDoErro } from '@/servicos/erros'
import { AvisoDeFalha } from '@/ui/Falha'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { abrirLink } from '@/utilidades/compartilhar'
import { parametro } from '@/utilidades/parametros'
import { Aviso } from '@/ui/Aviso'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { Botao, ParDeBotoes } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { Interruptor } from '@/ui/Interruptor'
import { PilulasDeFiltro } from '@/ui/PilulasDeFiltro'
import { Secao } from '@/ui/Secao'
import { useConfirmarDescarte, useTravaDeEnvio, voltarOu } from '@/ui/navegacao'
import { RolarAoTopoQuando, Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { TextoAnunciado } from '@/ui/TextoAnunciado'
import { mostrarToast } from '@/ui/Toast'

import { useTravaDeGravacao } from '../comunidade/permissoes'
import { SemComunidade } from '../navegacao/SemComunidade'
import { useEstaOnline } from '../offline/ProvedorOffline'
import { useCriarPedido } from './consultas'
import { explicarVisibilidade, quemVaiVer, useContagemDeLeitores } from './visibilidade'

/**
 * Aviso fixo junto do campo de texto (TC-06.v2, D62). Em palavras comuns e sem
 * perder a verdade: o texto é guardado cifrado, mas quem administra o servidor
 * tem capacidade técnica de ler (não é criptografia de ponta a ponta). Texto
 * legal novo: a revisão jurídica está na PH-11. "Entenda como é guardado"
 * continua ao lado, com o detalhe completo.
 */
export const AVISO_DO_TEXTO = paraTraduzir(
  'Só quem você escolher vê o que você escreveu. O texto é guardado em código, mas quem cuida do servidor consegue lê-lo, se precisar. Evite nomes e doenças de outras pessoas sem a permissão delas.',
)

const SEM_INTERNET_PARA_PUBLICAR = paraTraduzir(
  'Precisa de internet para publicar. O texto não é guardado no aparelho.',
)

/**
 * O estado do interruptor em texto (o sinal além da cor): UMA frase só, a do
 * estado atual (D62). Antes eram duas ao mesmo tempo e pareciam se contradizer.
 * No anonimato, só a autora vê o nome dela; a comunidade e a liderança, não.
 */
export function estadoDoAnonimato(anonimo: boolean, idioma: Idioma = idiomaAtivo()): string {
  const t = tradutorPara(idioma)
  return anonimo
    ? t(
        'Ligado: sai como "Anônimo". Seu nome não aparece para ninguém da comunidade, nem para a liderança; só você sabe que foi você.',
      )
    : t('Desligado: seu nome aparece junto, para quem puder ler.')
}

/** "Entenda como é guardado": a seção de oração da política de privacidade. */
export function entenderComoEGuardado() {
  void abrirLink(`${origemPublica()}/privacidade#oracao`)
}

/** Rota `/oracao/novo` (`?tipo=agradecimento` já abre em Agradecimento). */
export function TelaNovoPedido() {
  const { comunidadeAtiva } = useSessao()
  const tipo = parametro(useLocalSearchParams<{ tipo?: string }>().tipo)
  const { t } = useIdioma()
  if (!comunidadeAtiva) {
    return (
      <Tela pilha titulo={t('O que você quer contar?')}>
        <SemComunidade oQue={t('o novo pedido')} />
      </Tela>
    )
  }
  return (
    <FormularioDoPedido
      comunidadeId={comunidadeAtiva.id}
      nomeDaComunidade={comunidadeAtiva.nome}
      tipoInicial={tipo === 'agradecimento' ? 'agradecimento' : 'pedido'}
    />
  )
}

/** "Quem vê" em pílulas (versão C), do mais aberto ao mais fechado. */
export const OPCOES_DE_QUEM_VE: readonly { valor: VisibilidadeDeOracao; rotulo: string }[] = [
  { valor: 'comunidade', rotulo: paraTraduzir('A comunidade toda') },
  { valor: 'equipe_oracao', rotulo: paraTraduzir('A equipe de oração') },
  { valor: 'somente_eu', rotulo: paraTraduzir('Só eu') },
]

/** O botão diz o que acontece: no Mural, para a equipe ou guardado só para a pessoa. */
export function rotuloDoEnvio(v: VisibilidadeDeOracao, t: Traduzir = traduzirAgora): string {
  if (v === 'comunidade') return t('Publicar no Mural')
  if (v === 'equipe_oracao') return t('Mandar para a equipe de oração')
  return t('Guardar só para mim')
}

/**
 * "O que você quer contar?" (versão C, D134; antes D70, fluxo h, e D121): pedir oração ou
 * agradecer, o texto "Com as suas palavras", "Quem vê" e "Sem mostrar o meu nome" (desligado, e só
 * quando mais alguém pode ler). O padrão continua "Só eu" (D55): ninguém expõe o que escreveu sem
 * escolher. Com "Só eu" guarda direto; com mais leitores, abre a folha de resumo ("Vai aparecer
 * como Anônimo para 15 pessoas."), o único passo de confirmação, por ser decisão de privacidade
 * (D55, D62). O texto nunca vai para o aparelho: vive só nesta tela.
 */
function FormularioDoPedido({
  comunidadeId,
  nomeDaComunidade,
  tipoInicial,
}: {
  comunidadeId: string
  nomeDaComunidade: string
  tipoInicial: TipoDeOracao
}) {
  const { t, idioma } = useIdioma()
  // Texto só no estado da tela: sair dela descarta, nada vai para o aparelho.
  const [texto, setTexto] = useState('')
  const [tipo, setTipo] = useState<TipoDeOracao>(tipoInicial)
  const agradecimento = tipo === 'agradecimento'
  const [visibilidade, setVisibilidade] = useState<VisibilidadeDeOracao>(
    VISIBILIDADE_PADRAO_DE_ORACAO,
  )
  const [anonimo, setAnonimo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [resumoAberto, setResumoAberto] = useState(false)
  const online = useEstaOnline()
  // ADR 0011: só para consulta vence a falta de internet (com a rede de volta, ainda não publicaria).
  const travaDoEnvio = useTravaDeGravacao(!online, t(SEM_INTERNET_PARA_PUBLICAR))
  const contagem = useContagemDeLeitores(comunidadeId)
  const criar = useCriarPedido(comunidadeId)
  const trava = useTravaDeEnvio()
  const liberar = useConfirmarDescarte(!!texto.trim())
  // Anônimo só faz sentido se alguém mais pode ler: com "Só eu", o interruptor nem aparece.
  const anonimoPossivel = visibilidade !== 'somente_eu'
  const anonimoDeFato = anonimoPossivel && anonimo

  function publicar() {
    if (!texto.trim()) {
      setErro(agradecimento ? t('Escreva o seu agradecimento.') : t('Escreva o seu pedido.'))
      return
    }
    setErro(null)
    // "Só eu": ninguém mais lê, não há o que resumir.
    if (visibilidade === 'somente_eu') enviar()
    else setResumoAberto(true)
  }

  function enviar() {
    if (!trava.pegar()) return
    criar.mutate(
      { tipo, texto: texto.trim(), visibilidade, anonimo: anonimoDeFato },
      {
        onSuccess: () => {
          setTexto('')
          liberar()
          mostrarToast({
            texto:
              visibilidade === 'comunidade'
                ? t('Publicado no Mural')
                : visibilidade === 'equipe_oracao'
                  ? t('A equipe de oração já pode ler')
                  : t('Guardado só para você'),
          })
          voltarOu('/oracao')
        },
        onError: trava.soltar,
      },
    )
  }

  return (
    <Tela
      pilha
      titulo={t('O que você quer contar?')}
      barraDeAcao={
        <BarraDeAcao>
          <Botao
            titulo={rotuloDoEnvio(visibilidade, t)}
            tamanho="grande"
            carregando={criar.isPending}
            desabilitado={travaDoEnvio.travado}
            {...(travaDoEnvio.motivo ? { motivo: travaDoEnvio.motivo } : {})}
            aoPressionar={publicar}
          />
        </BarraDeAcao>
      }
    >
      <RolarAoTopoQuando pedido={criar.isError ? criar.submittedAt : 0} />
      {criar.error ? (
        <AvisoDeFalha
          erro={criar.error}
          titulo={t('Não deu para publicar')}
          mensagem={`${mensagemDoErro(criar.error)} ${t('O texto está só nesta tela: não é guardado no aparelho, então tente de novo antes de sair.')}`}
        />
      ) : null}
      <PilulasDeFiltro
        rotulo={t('Tipo')}
        pilulas={[
          { valor: 'pedido' as const, rotulo: t('Pedir oração') },
          { valor: 'agradecimento' as const, rotulo: t('Agradecer') },
        ]}
        selecionadas={[tipo]}
        aoMudar={([v]) => v && setTipo(v)}
        quebrar
      />
      <Campo
        rotulo={t('Com as suas palavras')}
        exemplo={t('Conte em poucas palavras')}
        value={texto}
        onChangeText={setTexto}
        erro={erro}
        leitura
        maxLength={2000}
        mostrarContador
      />
      <Aviso
        tipo="info"
        acao={{ titulo: t('Entenda como é guardado'), aoPressionar: entenderComoEGuardado }}
      >
        <Texto variante="legenda">{t(AVISO_DO_TEXTO)}</Texto>
      </Aviso>
      <Secao titulo={t('Quem vê')}>
        <PilulasDeFiltro
          rotulo={t('Quem vê')}
          pilulas={OPCOES_DE_QUEM_VE.map((o) => ({ valor: o.valor, rotulo: t(o.rotulo) }))}
          selecionadas={[visibilidade]}
          aoMudar={([v]) => v && setVisibilidade(v)}
          quebrar
        />
        {/* Quem vê, por extenso, antes de publicar; anunciado quando a escolha muda. */}
        <TextoAnunciado soMudancas variante="legenda" cor="textoSuave">
          {`${explicarVisibilidade(visibilidade, nomeDaComunidade, contagem, idioma)} ${t('Você pode mudar isso depois, sempre com confirmação.')}`}
        </TextoAnunciado>
      </Secao>
      {anonimoPossivel ? (
        <Cartao>
          <Interruptor
            rotulo={t('Sem mostrar o meu nome')}
            ligado={anonimo}
            aoMudar={setAnonimo}
            descricao={estadoDoAnonimato(anonimo, idioma)}
          />
        </Cartao>
      ) : null}
      <Texto variante="legenda" cor="textoSuave">
        {t('O que você escreve nunca aparece no aviso do celular. Só dentro do app.')}
      </Texto>
      <ResumoDaPublicacao
        aberta={resumoAberto}
        aoFechar={() => setResumoAberto(false)}
        resumo={quemVaiVer(visibilidade, anonimoDeFato, contagem, idioma)}
        anonimo={anonimoDeFato}
        aoPublicar={() => {
          setResumoAberto(false)
          enviar()
        }}
      />
    </Tela>
  )
}

/**
 * Folha de resumo, uma vez, antes de publicar para mais gente: a frase de quem vai ver, o
 * aviso de privacidade em palavras comuns (conteúdo legal mantido, D62) e o botão com o
 * verbo ("Publicar como Anônimo"). "Voltar" fecha sem publicar; o texto continua na tela.
 */
function ResumoDaPublicacao({
  aberta,
  aoFechar,
  resumo,
  anonimo,
  aoPublicar,
}: {
  aberta: boolean
  aoFechar: () => void
  resumo: string
  anonimo: boolean
  aoPublicar: () => void
}) {
  const { t } = useIdioma()
  return (
    // "Voltar" embaixo é a saída; um "Fechar" no topo faria o mesmo (pedido do dono, 30/11/2026,
    // sem redundância).
    <FolhaNaTela
      aberta={aberta}
      titulo={t('Antes de publicar')}
      aoFechar={aoFechar}
      semFecharNoTopo
    >
      <View style={{ gap: ESPACO.e16 }}>
        <Texto variante="tituloItem">{resumo}</Texto>
        <Texto variante="corpo" cor="textoSuave">
          {t(AVISO_DO_TEXTO)}
        </Texto>
        <Botao
          titulo={t('Entenda como é guardado')}
          variante="terciario"
          alinhado
          aoPressionar={entenderComoEGuardado}
        />
        <ParDeBotoes>
          <Botao titulo={t('Voltar')} variante="secundario" aoPressionar={aoFechar} />
          <Botao
            titulo={anonimo ? t('Publicar como Anônimo') : t('Publicar com meu nome')}
            aoPressionar={aoPublicar}
          />
        </ParDeBotoes>
      </View>
    </FolhaNaTela>
  )
}
