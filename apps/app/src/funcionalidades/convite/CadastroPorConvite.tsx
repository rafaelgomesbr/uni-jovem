import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { View } from 'react-native'

import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { nomeDoAparelho, plataformaAtual } from '@/servicos/aparelho'
import { api } from '@/servicos/api'
import type { SessaoAberta } from '@/servicos/contrato'
import {
  ENTENDE_MINISTERIO,
  type ConvocacaoDoConvite,
  type MinisterioDoConvite,
  type RespostaDoAceite,
  type SessaoComConvite,
} from '@/servicos/contratoDosConvites'
import type { FaixaEtaria } from '@/servicos/contratoDosModulos'
import { ehErroDaApi } from '@/servicos/erros'
import { anunciar } from '@/ui/anunciar'
import { BarraDeAcao } from '@/ui/BarraDeAcao'
import { BotaoDeAcesso } from '@/ui/BotaoDeAcesso'
import { Botao } from '@/ui/Botao'
import { CampoDeAcesso } from '@/ui/CampoDeAcesso'
import { Cartao } from '@/ui/Cartao'
import { AvisoDeFalha } from '@/ui/Falha'
import { focar, type NoDeTexto } from '@/ui/foco'
import { LinkDeAcesso } from '@/ui/LinkDeAcesso'
import { Texto } from '@/ui/Texto'
import { useAnunciar } from '@/ui/useAnunciar'

import {
  emailParecido,
  TEXTO_DO_E_MAIL_INCOMPLETO,
  TEXTO_DO_E_MAIL_VAZIO,
} from '../autenticacao/erroDaEntrada'
import { erroDaSenhaNova, statusDaSenha } from '../autenticacao/politicaDeSenha'
import { googleConfigurado } from '../autenticacao/provedores/configuracao'
import { useEstadoDaApple } from '../autenticacao/provedores/BotaoApple'
import { EntradaComProvedores } from '../autenticacao/provedores/EntradaComProvedores'
import { QuadroDeAcesso } from '../autenticacao/QuadroDeAcesso'
import { guardarUltimoMetodo } from '../autenticacao/ultimoMetodo'
import { FaltaPouco } from '../cadastro/FaltaPouco'
import { CadastroTravado, ConsentimentoDeFe, motivoDoConsentimento } from './Consentimentos'
import { descartarConviteEmEspera, guardarConviteEmEspera } from './conviteEmEspera'
import {
  abrirOEncontro,
  abrirOMinisterio,
  ATUALIZE_O_APP,
  atualizarDepoisDoAceite,
  ficouDentro,
  PrecisaAtualizar,
} from './ResultadoDoMinisterio'
import { useCadastroTravado } from './travaDeIdade'

type Passo = 'inicio' | 'dados' | 'idade' | 'fe'

const ORDEM: readonly Passo[] = ['inicio', 'dados', 'idade', 'fe']

interface Erros {
  nome?: string
  email?: string
  senha?: string
}

/**
 * Conta nova pelo convite (D63), no mesmo desenho e vocabulário da entrada:
 * 1. `inicio`: o cartão do convite e os mesmos acessos (Apple, Google e
 *    "Criar conta com e-mail"); quem já tem conta entra e volta ao convite;
 * 2. `dados`: e-mail e senha, juntos;
 * 3. "Falta pouco": nome, idade (TC-01) e Termos (TC-02), a mesma tela de
 *    todo cadastro;
 * 4. "Participar": o consentimento sobre a fé (TC-03) e, para 16 e 17 anos, a
 *    ciência do responsável. A conta é criada e já entra na comunidade.
 * O WhatsApp opcional saiu da entrada (vira sugestão no Perfil) e não há
 * confirmação de e-mail (ADR 0008). Os textos de consentimento são os de sempre.
 */
export function CadastroPorConvite({
  token,
  comunidade,
  cartaoDoConvite,
  ministerio = null,
  convocacao = null,
  aoPedidoEnviado,
  aoVoltar,
}: {
  token: string
  comunidade: string
  /** O convite em destaque, no topo do primeiro passo. */
  cartaoDoConvite?: ReactNode
  /** Convite de ministério: conta criada, a pessoa vai ao ministério (ou espera o pedido). */
  ministerio?: MinisterioDoConvite | null
  /** ADR 0012: convite de convocação. Conta criada, a pessoa já fica confirmada no encontro. */
  convocacao?: ConvocacaoDoConvite | null
  /** A conta foi criada, mas a entrada virou pedido (convite de organizador ou de líder). */
  aoPedidoEnviado?: () => void
  /**
   * Volta do primeiro passo para a tela anterior do convite. Na convocação, é a decisão (Aceitar
   * ou Não posso ir): quem tocou em "Aceitar" sem querer volta atrás (revisão de 01/12/2026).
   * Sem ele, o primeiro passo não tem voltar (o link é a entrada).
   */
  aoVoltar?: () => void
}) {
  const { t } = useIdioma()
  const sessao = useSessao()
  const consultas = useQueryClient()
  const [passo, setPassoAtual] = useState<Passo>('inicio')
  const [direcao, setDirecao] = useState<1 | -1>(1)
  // Ao trocar de passo, o que tinha o foco some: o título do passo novo recebe o foco.
  const [trocouDePasso, setTrocouDePasso] = useState(false)
  const titulo = useRef<NoDeTexto>(null)
  useEffect(() => {
    if (trocouDePasso) focar(titulo)
  }, [passo, trocouDePasso])
  const irPara = (novo: Passo) => {
    setDirecao(ORDEM.indexOf(novo) > ORDEM.indexOf(passo) ? 1 : -1)
    setTrocouDePasso(true)
    setPassoAtual(novo)
  }

  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erros, setErros] = useState<Erros>({})
  const [disparoDeErro, setDisparoDeErro] = useState(0)
  const [faixa, setFaixa] = useState<FaixaEtaria | null>(null)
  const [termos, setTermos] = useState(false)
  const [fe, setFe] = useState(false)
  const [responsavel, setResponsavel] = useState(false)
  const adolescente = faixa === '16_17'
  const travado = useCadastroTravado()
  const apple = useEstadoDaApple() === 'sim'
  const google = googleConfigurado()
  const provedores = (apple ? 1 : 0) + (google ? 1 : 0)

  const concluir = useMutation({
    mutationFn: async () => {
      const resposta = await api.post<SessaoAberta & SessaoComConvite>(
        '/api/auth/convite/criar',
        {
          token,
          ...ENTENDE_MINISTERIO,
          email: email.trim(),
          aceites: { termos, responsavelCiente: adolescente && responsavel },
          nome: nome.trim(),
          senha,
          plataforma: plataformaAtual(),
          aparelho: nomeDoAparelho(),
          faixaEtaria: faixa,
          aceiteTermos: termos,
          consentimentoFe: fe,
          responsavelCiente: adolescente && responsavel,
        },
        { autenticado: false },
      )
      guardarUltimoMetodo('email')
      // O pedido vem antes de abrir a sessão: a tela do pedido não pisca no aceite.
      // A sessão traz o resultado do convite em `convite` (o mesmo formato do aceite).
      const convite: RespostaDoAceite = resposta.convite ?? {}
      // O convite foi usado (entrou ou virou pedido): o token sai do aparelho.
      descartarConviteEmEspera()
      if (ministerio && convite.resultado === 'pedido_enviado') aoPedidoEnviado?.()
      await sessao.abrirSessao(resposta)
      // Só quem ficou dentro troca de igreja: no pedido enviado, a pessoa ainda não está nela.
      if ((ministerio || convocacao) && convite.comunidadeId && ficouDentro(convite)) {
        await sessao.trocarComunidade(convite.comunidadeId)
      }
      await atualizarDepoisDoAceite(consultas, convite.comunidadeId)
      anunciar(t('Conta criada.'))
      return convite
    },
    onSuccess: (resposta) => {
      if (ministerio && resposta.resultado === 'pedido_enviado') return
      // Conta nova que entrou pelo convite de ministério: as boas-vindas ("Ligar os avisos") vêm
      // antes, como em toda entrada, e de lá a pessoa vai à página do ministério.
      if (ministerio && resposta.resultado === 'entrou' && resposta.ministerioId) {
        router.replace({
          pathname: '/boas-vindas',
          params: { comunidade, ministerioId: resposta.ministerioId, ministerio: ministerio.nome },
        })
        return
      }
      if (ministerio && abrirOMinisterio(resposta, ministerio.nome)) return
      // Convocação: direto ao encontro, já confirmado (os avisos são pedidos logo depois de entrar).
      if (convocacao && abrirOEncontro(resposta, convocacao.titulo)) return
      // Conta criada e já dentro da comunidade: o degrau de boas-vindas vem antes do Início.
      router.replace({ pathname: '/boas-vindas', params: { comunidade } })
    },
    onError: (erro) => {
      // O 409 de atualizar o app não é "e-mail já tem conta": tem tela própria.
      if (ehErroDaApi(erro, ATUALIZE_O_APP)) return
      // Os erros que nascem na tela de e-mail e senha voltam para ela.
      if (ehErroDaApi(erro, 'senha_fraca')) {
        setErros({ senha: erro.mensagem })
        irPara('dados')
      }
      if (ehErroDaApi(erro, 'conta_existente') || (ehErroDaApi(erro) && erro.status === 409)) {
        irPara('dados')
      }
    },
  })
  const precisaAtualizar = ehErroDaApi(concluir.error, ATUALIZE_O_APP)
  const jaTemConta =
    ehErroDaApi(concluir.error, 'conta_existente') ||
    (ehErroDaApi(concluir.error) && concluir.error.status === 409 && !precisaAtualizar)
  // O papel `alert` não fala no iOS: o aviso novo é anunciado nas três plataformas.
  useAnunciar(jaTemConta ? t('Este e-mail já tem conta.') : null)

  function entrarNaContaQueJaTenho() {
    guardarConviteEmEspera(token)
    router.push({
      pathname: '/entrar',
      params: { modo: 'email', ...(email.trim() ? { email: email.trim() } : {}) },
    })
  }

  if (precisaAtualizar) return <PrecisaAtualizar conectado={false} />

  if (travado) {
    return (
      <QuadroDeAcesso titulo={t('Criar conta')} semVoltar chaveDoPasso="travado">
        <CadastroTravado
          aoVoltar={() => {
            guardarConviteEmEspera(token)
            router.replace('/entrar')
          }}
        />
      </QuadroDeAcesso>
    )
  }

  if (passo === 'inicio') {
    return (
      <QuadroDeAcesso
        titulo={t('Crie sua conta')}
        apoio={
          convocacao
            ? t('Crie sua conta para responder à convocação da {{comunidade}}.', { comunidade })
            : t('Crie sua conta para participar da {{comunidade}}.', { comunidade })
        }
        {...(aoVoltar ? { aoVoltar } : { semVoltar: true })}
        chaveDoPasso="inicio"
        direcao={direcao}
        refDoTitulo={titulo}
      >
        {cartaoDoConvite}
        <EntradaComProvedores aoComecar={() => guardarConviteEmEspera(token)} />
        <BotaoDeAcesso
          marca="email"
          nivel={provedores === 0 ? 'primario' : provedores === 1 ? 'secundario' : 'terciario'}
          titulo={t('Criar conta com e-mail')}
          aoPressionar={() => irPara('dados')}
        />
        <LinkDeAcesso
          tamanho="rodape"
          rotulo={t('Já tem conta? Entrar')}
          dica={t('Depois de entrar, você volta para este convite.')}
          aoPressionar={entrarNaContaQueJaTenho}
        >
          <Texto variante="meta" cor="textoSuave">
            {t('Já tem conta?')}
          </Texto>
          <Texto variante="botao" cor="destaque">
            {t('Entrar')}
          </Texto>
        </LinkDeAcesso>
      </QuadroDeAcesso>
    )
  }

  if (passo === 'dados') {
    const continuar = () => {
      const novos: Erros = {}
      if (!email.trim()) novos.email = t(TEXTO_DO_E_MAIL_VAZIO)
      else if (!emailParecido(email)) novos.email = t(TEXTO_DO_E_MAIL_INCOMPLETO)
      const problema = erroDaSenhaNova(senha, { email }, t)
      if (problema) novos.senha = problema
      setErros(novos)
      if (Object.keys(novos).length > 0) {
        setDisparoDeErro((n) => n + 1)
        return
      }
      concluir.reset()
      irPara('idade')
    }
    return (
      <QuadroDeAcesso
        titulo={t('Seu e-mail e sua senha')}
        apoio={t('Use o e-mail que você mais olha: é com ele que você entra.')}
        aoVoltar={() => irPara('inicio')}
        chaveDoPasso="dados"
        direcao={direcao}
        refDoTitulo={titulo}
        barraDeAcao={
          <BarraDeAcao>
            <Botao titulo={t('Continuar')} tamanho="alto" aoPressionar={continuar} />
          </BarraDeAcao>
        }
      >
        <Cartao>
          <CampoDeAcesso
            rotulo={t('E-mail')}
            value={email}
            onChangeText={(texto) => {
              setEmail(texto)
              if (erros.email && emailParecido(texto)) setErros((e) => ({ ...e, email: undefined }))
            }}
            onBlur={() => {
              if (email.trim() && !emailParecido(email)) {
                setErros((e) => ({ ...e, email: t(TEXTO_DO_E_MAIL_INCOMPLETO) }))
              }
            }}
            erro={erros.email ?? null}
            disparoDeErro={disparoDeErro}
            exemplo={t('nome@exemplo.com')}
            keyboardType="email-address"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            submitBehavior="submit"
          />
          <CampoDeAcesso
            rotulo={t('Crie uma senha')}
            senha
            value={senha}
            onChangeText={(texto) => {
              setSenha(texto)
              if (erros.senha) setErros((e) => ({ ...e, senha: undefined }))
            }}
            erro={erros.senha ?? null}
            apoio={statusDaSenha(senha, t).texto}
            disparoDeErro={disparoDeErro}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={continuar}
          />
        </Cartao>
        {jaTemConta ? (
          <View style={{ gap: ESPACO.e8 }}>
            <Texto variante="meta" peso="forte" accessibilityRole="alert">
              {t('Este e-mail já tem conta.')}
            </Texto>
            <LinkDeAcesso rotulo={t('Entrar')} aoPressionar={entrarNaContaQueJaTenho}>
              <Texto variante="botao" cor="destaque">
                {t('Entrar')}
              </Texto>
            </LinkDeAcesso>
          </View>
        ) : null}
      </QuadroDeAcesso>
    )
  }

  if (passo === 'idade') {
    const continuar = () => {
      if (nome.trim().length < 2) {
        setErros({ nome: t('Digite seu nome.') })
        setDisparoDeErro((n) => n + 1)
        return
      }
      setErros({})
      if (!faixa || faixa === 'menos_16' || !termos) return
      irPara('fe')
    }
    return (
      <FaltaPouco
        apoio={t('Só mais duas coisas.')}
        nome={{
          valor: nome,
          aoMudar: (texto) => {
            setNome(texto)
            if (erros.nome) setErros({})
          },
          erro: erros.nome ?? null,
          disparoDeErro,
        }}
        faixa={faixa}
        aoMudarFaixa={setFaixa}
        termos={termos}
        aoMudarTermos={setTermos}
        carregando={false}
        aoVoltar={() => irPara('dados')}
        aoConfirmar={continuar}
        rotuloDoBotao={t('Continuar')}
        refDoTitulo={titulo}
        chaveDoPasso="idade"
      />
    )
  }

  const motivoDaFe = motivoDoConsentimento(fe, adolescente, responsavel, t)
  const senhaFraca = ehErroDaApi(concluir.error, 'senha_fraca') ? concluir.error.mensagem : null
  const outroErro = concluir.error && !senhaFraca && !jaTemConta
  return (
    <QuadroDeAcesso
      titulo={t('Participar da {{comunidade}}', { comunidade })}
      aoVoltar={() => irPara('idade')}
      chaveDoPasso="fe"
      direcao={direcao}
      refDoTitulo={titulo}
      barraDeAcao={
        <BarraDeAcao>
          <Botao
            titulo={t('Criar conta e participar')}
            rotuloAcessivel={t('Criar conta e participar da {{comunidade}}', { comunidade })}
            tamanho="alto"
            aoPressionar={() => {
              if (!motivoDaFe) concluir.mutate()
            }}
            carregando={concluir.isPending}
            desabilitado={motivoDaFe !== null}
            {...(motivoDaFe ? { motivo: motivoDaFe } : {})}
          />
        </BarraDeAcao>
      }
    >
      <ConsentimentoDeFe
        comunidade={comunidade}
        marcada={fe}
        aoMudar={setFe}
        pedirResponsavel={adolescente}
        responsavel={responsavel}
        aoMudarResponsavel={setResponsavel}
      />
      {outroErro ? <AvisoDeFalha erro={concluir.error} /> : null}
    </QuadroDeAcesso>
  )
}
