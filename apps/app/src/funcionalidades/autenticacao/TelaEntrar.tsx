import { useMutation } from '@tanstack/react-query'
import { LARGURA_DA_COLUNA_DE_ACESSO, RITMO } from '@uj/tokens'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef, useState, type ComponentRef } from 'react'
import type { TextInput } from 'react-native'
import { Dimensions, Platform, useWindowDimensions, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import { useSessao, type ResultadoDeEntrar } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { SemConexao } from '@/servicos/erros'
import { anunciar } from '@/ui/anunciar'
import { Aviso } from '@/ui/Aviso'
import { Ceu } from '@/ui/Ceu'
import { focar, type NoDeTexto, type NoDeView } from '@/ui/foco'
import { useSemConexao } from '@/ui/IndicadorDeConexao'
import { calcularMedidasDoAcesso } from '@/ui/medidasDoAcesso'
import { ProvedorDeRevelacao, type ModoDeRevelacao } from '@/ui/Revelar'
import { useTecladoAberto } from '@/ui/teclado'
import { useTema } from '@/ui/tema'
import { FaseDoPainel, TrocaDePainel, type PainelDaEntrada } from '@/ui/TrocaDePainel'
import { parametro } from '@/utilidades/parametros'

import { BotaoDeIdioma } from '../idioma/BotaoDeIdioma'
import { AlteracoesDescartadas } from '../offline/AlteracoesDescartadas'
import { consumirAberturaCompleta } from './aberturaDaEntrada'
import { AcessosDaEntrada, LinksDaEntrada, type AcessoEmAndamento } from './AcessosDaEntrada'
import { removerConvitePendente, useConvitePendente } from './convitePendente'
import { usarConviteCopiado } from './FolhaDeConvite'
import {
  DICA_DE_CANCELAMENTO,
  emailParecido,
  erroDaEntrada,
  TEXTO_DA_SENHA_VAZIA,
  TEXTO_DO_E_MAIL_INCOMPLETO,
  TEXTO_DO_E_MAIL_VAZIO,
  textoDoErroDoProvedor,
} from './erroDaEntrada'
import { ordemDosAcessos } from './ordemDosAcessos'
import { PainelDeEmail, type ErrosDoPainel } from './PainelDeEmail'
import { MarcaDaEntrada, PalcoDaEntrada } from './PalcoDaEntrada'
import { pedirCredencialDaApple, useEstadoDaApple } from './provedores/BotaoApple'
import { googleConfigurado } from './provedores/configuracao'
import { RecadoDaEntrada } from './RecadoDaEntrada'
import { segurarRedirecionamento, soltarRedirecionamento } from './sucessoDaEntrada'
import { guardarUltimoMetodo, useUltimoMetodo } from './ultimoMetodo'
import { mostrarToast } from '@/ui/Toast'

type Pedido =
  | { tipo: 'senha' }
  | { tipo: 'google'; idToken: string }
  | { tipo: 'apple' }
  | { tipo: 'biometria' }

/** Passou de 10 s esperando a entrada: "Ainda entrando...". */
function useDemorou(ativo: boolean): boolean {
  const [demorou, setDemorou] = useState(false)
  // O relógio é um sistema externo: conta enquanto a entrada trabalha e zera ao terminar.
  useEffect(() => {
    if (!ativo) return
    const espera = setTimeout(() => setDemorou(true), 10_000)
    return () => {
      clearTimeout(espera)
      setDemorou(false)
    }
  }, [ativo])
  return demorou
}

/**
 * Entrar (D63, no desenho do "Amanhecer", D119): a saudação, o sol nascendo atrás de um cartão de
 * vidro e, dentro dele, primeiro os acessos de um toque; o e-mail e a senha aparecem no mesmo lugar
 * quando pedidos. O estado vive na rota (`/entrar?modo=email`), então o voltar do sistema fecha o
 * painel em vez de sair da tela. Um só preenchimento forte por estado, o método usado da última vez
 * sobe e ganha selo, e o Face ID vem primeiro quando há sessão guardada. Conta aberta (ADR 0007):
 * Google ou Apple com e-mail novo levam a "Falta pouco"; a conta nasce sem confirmação de e-mail
 * (ADR 0008).
 */
export function TelaEntrar() {
  const sessao = useSessao()
  const { cores } = useTema()
  const { t } = useIdioma()
  const semConexao = useSemConexao()
  const margens = useSafeAreaInsets()
  const tecladoAberto = useTecladoAberto()
  const [topoDoCartao, setTopoDoCartao] = useState<number | null>(null)
  const { height: alturaDaJanela, fontScale } = useWindowDimensions()
  const parametros = useLocalSearchParams<{ modo?: string | string[]; email?: string | string[] }>()

  const estadoDaApple = useEstadoDaApple()
  const apple = estadoDaApple === 'sim'
  const google = googleConfigurado()
  const semProvedor = estadoDaApple === 'nao' && !google
  const ultimoMetodo = useUltimoMetodo()
  const convite = useConvitePendente()
  const { biometria } = sessao

  // O estado do painel vive na rota; sem nenhum provedor, o e-mail já nasce aberto.
  const painel: PainelDaEntrada =
    semProvedor || parametro(parametros.modo) === 'email' ? 'email' : 'inicio'

  const [email, setEmail] = useState(() => parametro(parametros.email) ?? '')
  const [senha, setSenha] = useState('')
  const [erros, setErros] = useState<ErrosDoPainel>({})
  const [disparoDosCampos, setDisparoDosCampos] = useState(0)
  const [balancoDaApple, setBalancoDaApple] = useState(0)
  const [balancoDoGoogle, setBalancoDoGoogle] = useState(0)
  const [falhasDeSenha, setFalhasDeSenha] = useState(0)
  const [cancelamentos, setCancelamentos] = useState(0)
  const [sucesso, setSucesso] = useState(false)
  const [pulso, setPulso] = useState(0)
  // Falha do lado do provedor (antes de chegar à API), com texto pronto.
  const [falhaDoProvedor, setFalhaDoProvedor] = useState<string | null>(null)

  const titulo = useRef<NoDeTexto>(null)
  const tituloDoPainel = useRef<NoDeTexto>(null)
  const botaoDeEmail = useRef<NoDeView>(null)
  const campoDoEmail = useRef<ComponentRef<typeof TextInput>>(null)
  const campoDaSenha = useRef<ComponentRef<typeof TextInput>>(null)

  // Como entra: a cascata completa só na primeira vez da abertura do app; o resto é curto.
  const [modo] = useState<ModoDeRevelacao>(() => {
    const primeira = consumirAberturaCompleta()
    if (painel === 'email') return 'imediata'
    return primeira && !convite ? 'completa' : 'curta'
  })

  // Com leitor de tela, a tela abre lendo o nome do app, não o último foco da tela anterior.
  useEffect(() => {
    if (Platform.OS !== 'web') focar(titulo)
  }, [])

  const entrar = useMutation({
    mutationFn: async (pedido: Pedido): Promise<ResultadoDeEntrar | null> => {
      setFalhaDoProvedor(null)
      // A entrada vai dar o check de 200 ms antes da troca de tela: o guarda espera.
      if (pedido.tipo !== 'biometria') segurarRedirecionamento()
      switch (pedido.tipo) {
        case 'senha':
          return sessao.entrar({ email, senha })
        case 'google':
          return sessao.entrarComProvedor('google', { idToken: pedido.idToken })
        case 'apple': {
          const credencial = await pedirCredencialDaApple({ comNome: true })
          // Cancelou na folha da Apple: nada a mostrar.
          return credencial ? sessao.entrarComProvedor('apple', credencial) : null
        }
        case 'biometria':
          await sessao.desbloquearComBiometria()
          return null
      }
    },
    onSuccess: (resultado, pedido) => {
      if (pedido.tipo === 'apple' && resultado === null) {
        soltarRedirecionamento(0)
        setCancelamentos((n) => n + 1)
        return
      }
      setCancelamentos(0)
      if (resultado === 'pronto') {
        // 'pronto': o guarda do grupo público leva para o Início depois de 200 ms.
        if (pedido.tipo !== 'biometria') {
          guardarUltimoMetodo(pedido.tipo === 'senha' ? 'email' : pedido.tipo)
        }
        setSucesso(true)
        setPulso((n) => n + 1)
        anunciar(t('Você entrou.'))
        soltarRedirecionamento()
        return
      }
      soltarRedirecionamento(0)
      if (resultado === 'segundo_fator') {
        if (pedido.tipo !== 'biometria') {
          guardarUltimoMetodo(pedido.tipo === 'senha' ? 'email' : pedido.tipo)
        }
        router.push('/segundo-fator')
      }
      if (resultado === 'cadastro_pendente') router.push('/completar-cadastro')
    },
    onError: (erro, pedido) => {
      soltarRedirecionamento(0)
      setCancelamentos(0)
      if (pedido.tipo === 'apple') setBalancoDaApple((n) => n + 1)
      if (pedido.tipo === 'google') setBalancoDoGoogle((n) => n + 1)
      if (pedido.tipo === 'senha') {
        setDisparoDosCampos((n) => n + 1)
        if (erroDaEntrada(erro, t).tipo === 'credencial') setFalhasDeSenha((n) => n + 1)
      }
    },
  })
  const emAndamento: AcessoEmAndamento | null = entrar.isPending ? entrar.variables.tipo : null
  const demorando = useDemorou(emAndamento === 'senha')

  const itens = ordemDosAcessos({
    plataforma: Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web',
    apple,
    google,
    biometria: biometria.travada,
    ultimoMetodo,
  })

  const altura = Platform.OS === 'android' ? Dimensions.get('screen').height : alturaDaJanela
  const medidas = calcularMedidasDoAcesso({
    altura,
    topo: margens.top,
    fonte: fontScale,
    tecladoAberto,
  })
  const aoMedirCartao = (topo: number) => setTopoDoCartao(Math.round(topo))

  // O erro aparece perto de quem o causou: do provedor, no lugar do apoio; da senha, acima do botão.
  const erroDoPedido = entrar.error ? entrar.variables?.tipo : null
  const provedorComErro =
    erroDoPedido === 'google' || erroDoPedido === 'apple' ? erroDoPedido : null
  const erroDoProvedor = provedorComErro
    ? textoDoErroDoProvedor(entrar.error, provedorComErro, t)
    : falhaDoProvedor
  const erroGeral =
    entrar.error && entrar.variables?.tipo === 'senha' ? erroDaEntrada(entrar.error, t) : null
  const tentarDeNovo =
    entrar.error instanceof SemConexao && entrar.variables
      ? () => entrar.mutate(entrar.variables)
      : undefined

  function enviar() {
    if (emAndamento) return
    const novos: ErrosDoPainel = {}
    if (!email.trim()) novos.email = t(TEXTO_DO_E_MAIL_VAZIO)
    else if (!emailParecido(email)) novos.email = t(TEXTO_DO_E_MAIL_INCOMPLETO)
    if (!senha) novos.senha = t(TEXTO_DA_SENHA_VAZIA)
    setErros(novos)
    if (novos.email || novos.senha) {
      setDisparoDosCampos((n) => n + 1)
      // O foco vai ao primeiro campo com erro.
      if (novos.email) campoDoEmail.current?.focus()
      else campoDaSenha.current?.focus()
      return
    }
    entrar.mutate({ tipo: 'senha' })
  }

  function mudarEmail(texto: string) {
    setEmail(texto)
    if (entrar.isError) entrar.reset()
    // O erro some assim que o valor fica certo (e não a cada tecla errada).
    if (erros.email && emailParecido(texto)) setErros((e) => ({ ...e, email: undefined }))
  }

  function mudarSenha(texto: string) {
    setSenha(texto)
    if (entrar.isError) entrar.reset()
    if (erros.senha && texto) setErros((e) => ({ ...e, senha: undefined }))
  }

  // Erro por campo ao sair do campo, sem gritar a cada tecla e sem balanço.
  function aoSairDoEmail() {
    if (email.trim() && !emailParecido(email)) {
      setErros((e) => ({ ...e, email: t(TEXTO_DO_E_MAIL_INCOMPLETO) }))
    }
  }

  function abrirEmail() {
    router.push({ pathname: '/entrar', params: { modo: 'email' } })
  }

  function fecharEmail() {
    if (router.canGoBack()) router.back()
    else router.setParams({ modo: undefined })
  }

  function aoAssentar(qual: PainelDaEntrada) {
    // No celular o teclado só abre quando a pessoa toca no campo: aberto sozinho, ele cobriria
    // metade da tela que acabou de aparecer. Na web não há teclado a cobrir nada.
    if (qual === 'email') {
      if (Platform.OS === 'web') campoDoEmail.current?.focus()
      else focar(tituloDoPainel)
    } else focar(botaoDeEmail)
  }

  function esquecerSenha() {
    router.push({
      pathname: '/recuperar-senha',
      params: email.trim() ? { email: email.trim() } : {},
    })
  }

  function removerConvite() {
    const desfazer = removerConvitePendente()
    mostrarToast({
      texto: t('Convite removido.'),
      acao: { titulo: t('Desfazer'), aoPressionar: desfazer },
    })
  }

  const camadaDosAcessos = (
    <FaseDoPainel tipo="sai" ate={0.5} style={{ flex: 1 }}>
      <PalcoDaEntrada
        medidas={medidas}
        aoMedirCartao={aoMedirCartao}
        refDoTitulo={titulo}
        aEsquerda={<MarcaDaEntrada semNome />}
        aDireita={<BotaoDeIdioma />}
        avisos={
          <>
            <AlteracoesDescartadas />
            {semConexao ? (
              <View style={{ paddingTop: RITMO.topoDaTela }}>
                <Aviso tipo="alerta" titulo={t('Sem internet')}>
                  {t('Para entrar, o aparelho precisa estar conectado.')}
                </Aviso>
              </View>
            ) : null}
          </>
        }
        depois={
          <LinksDaEntrada
            ocupado={emAndamento !== null}
            temConvite={convite !== null}
            aoAbrirConvite={() => void usarConviteCopiado()}
            aoCriarConta={() => router.push('/criar-conta')}
          />
        }
      >
        <RecadoDaEntrada
          erro={erroDoProvedor}
          dica={cancelamentos >= 2 ? t(DICA_DE_CANCELAMENTO) : null}
          aoTentarDeNovo={provedorComErro ? tentarDeNovo : undefined}
          convite={convite}
          aoRemoverConvite={removerConvite}
        />
        <AcessosDaEntrada
          itens={itens}
          emAndamento={emAndamento}
          sucesso={sucesso}
          balancoDaApple={balancoDaApple}
          balancoDoGoogle={balancoDoGoogle}
          nomeDaBiometria={t(biometria.nome)}
          aoPedirApple={() => entrar.mutate({ tipo: 'apple' })}
          aoObterTokenDoGoogle={(idToken) => entrar.mutate({ tipo: 'google', idToken })}
          aoFalharGoogle={(mensagem) => {
            entrar.reset()
            setFalhaDoProvedor(mensagem)
            setBalancoDoGoogle((n) => n + 1)
          }}
          aoCancelarProvedor={() => setCancelamentos((n) => n + 1)}
          aoEscolherEmail={abrirEmail}
          aoUsarBiometria={() => entrar.mutate({ tipo: 'biometria' })}
          refDoEmail={botaoDeEmail}
        />
      </PalcoDaEntrada>
    </FaseDoPainel>
  )

  return (
    <ProvedorDeRevelacao value={modo}>
      <View style={{ flex: 1, backgroundColor: cores.fundo }}>
        <Ceu
          sol={1}
          ancora={topoDoCartao}
          pulso={pulso}
          coluna={LARGURA_DA_COLUNA_DE_ACESSO + RITMO.margemDaTela * 2}
        />
        <TrocaDePainel
          painel={painel}
          aoAssentar={aoAssentar}
          inicio={camadaDosAcessos}
          email={
            <PainelDeEmail
              email={email}
              senha={senha}
              aoMudarEmail={mudarEmail}
              aoMudarSenha={mudarSenha}
              erros={erros}
              disparoDeErro={disparoDosCampos}
              erroGeral={erroGeral}
              falhasDeSenha={falhasDeSenha}
              carregando={emAndamento === 'senha'}
              demorando={demorando}
              sucesso={sucesso}
              medidas={medidas}
              aoMedirCartao={aoMedirCartao}
              aoSairDoEmail={aoSairDoEmail}
              aoIrParaSenha={() => campoDaSenha.current?.focus()}
              aoEnviar={enviar}
              aoVoltar={fecharEmail}
              aoEsquecerSenha={esquecerSenha}
              aoCriarConta={() => router.push('/criar-conta')}
              aoTentarDeNovo={() => tentarDeNovo?.()}
              refDoTitulo={tituloDoPainel}
              refDoEmail={campoDoEmail}
              refDaSenha={campoDaSenha}
              semConexao={semConexao}
              ehAEntrada={semProvedor}
            />
          }
        />
      </View>
    </ProvedorDeRevelacao>
  )
}
