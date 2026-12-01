import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { router } from 'expo-router'
import { useState } from 'react'
import { Platform, View } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { useSessao, type CredencialDoProvedor } from '@/estado/sessao'
import { paraTraduzir, traduzirAgora, useIdioma, type Traduzir } from '@/i18n'
import { api } from '@/servicos/api'
import type {
  ContaConectada,
  PedidoDeConectarProvedor,
  Provedor,
  RespostaProvedores,
} from '@/servicos/contrato'
import { ehErroDaApi, mensagemDoErro, SemConexao } from '@/servicos/erros'
import { confirmar } from '@/utilidades/confirmar'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { Cartao } from '@/ui/Cartao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { Esqueleto, LinhasDeEsqueleto } from '@/ui/Esqueleto'
import { Interruptor } from '@/ui/Interruptor'
import { LinhaDeLista, Lista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

import {
  BotaoApple,
  pedirCredencialDaApple,
  useAppleDisponivel,
} from '../autenticacao/provedores/BotaoApple'
import { BotaoGoogle } from '../autenticacao/provedores/BotaoGoogle'
import { googleConfigurado } from '../autenticacao/provedores/configuracao'
import { mensagemDaBiometria } from './mensagens'

const NOME: Record<Provedor, string> = { google: 'Google', apple: 'Apple' }

/**
 * O aviso de quando a conta do provedor tem outro e-mail: diz o que aconteceu e QUAL senha digitar
 * (a do app, não a do Google nem a da Apple), sem "senha atual" (revisão de 01/12/2026). Uma frase
 * por provedor ("do Google", "da Apple"): o artigo muda e a frase fica inteira para traduzir.
 */
export function avisoDeOutroEmail(provedor: Provedor, t: Traduzir = traduzirAgora): string {
  return provedor === 'google'
    ? t(
        'Essa conta do Google tem outro e-mail. Para conectar, digite a senha que você usa no {{app}}.',
        { app: NOME_DO_APP },
      )
    : t(
        'Essa conta da Apple tem outro e-mail. Para conectar, digite a senha que você usa no {{app}}.',
        { app: NOME_DO_APP },
      )
}

/** Com `{{app}}`: mostre com `t(ROTULO_DA_SENHA_DO_APP, { app: NOME_DO_APP })`. */
export const ROTULO_DA_SENHA_DO_APP = paraTraduzir('Sua senha do {{app}}')
const CHAVE_PROVEDORES = ['eu', 'provedores'] as const

/**
 * Perfil, Segurança (3.6.5): Face ID deste aparelho (interruptor), contas do
 * Google e da Apple conectadas, o código extra ao entrar (cartão do momento
 * "RECOMENDADO" quando desligado) e aparelhos conectados. "Código extra ao
 * entrar", não "duas etapas": etapa já é parte da programação no app (U-08).
 * O nome técnico aparece uma vez, entre parênteses, para quem o conhece.
 */
export function TelaSeguranca() {
  const { conta } = useSessao()
  const { t } = useIdioma()
  if (!conta) return null
  return (
    <Tela
      pilha
      titulo={t('Segurança')}
      descricao={t('Como você entra no {{app}} e onde a sua conta está aberta.', {
        app: NOME_DO_APP,
      })}
    >
      {conta.doisFatores ? null : (
        <Cartao
          variante="momento"
          semSol
          etiqueta={t('Recomendado')}
          titulo={t('Ligue o código extra ao entrar')}
          acoes={
            <Botao
              titulo={t('Ligar')}
              icone="seguranca"
              rotuloAcessivel={t('Ligar o código extra ao entrar')}
              aoPressionar={() => router.push('/ativar-2fa')}
            />
          }
        >
          <Texto variante="corpo" cor="textoSuave">
            {t(
              'Além da senha, um código do app autenticador passa a ser pedido ao entrar (verificação em duas etapas). Recomendado para quem administra uma comunidade.',
            )}
          </Texto>
        </Cartao>
      )}
      <SecaoBiometria />
      <SecaoContasConectadas />
      {conta.doisFatores ? (
        <Secao titulo={t('Código extra ao entrar')}>
          <CartaoDeVidro lista>
            <LinhaDeLista
              icone="chave"
              titulo={t('App autenticador')}
              // O chip "Ligado" já diz o estado; o texto só explica (pedido do dono, 30/11/2026,
              // sem redundância).
              descricao={
                conta.criador
                  ? t('Como Criador, o código é pedido nas ações da plataforma, não ao entrar.')
                  : t('O código do app autenticador é pedido ao entrar.')
              }
              extra={<Chip texto={t('Ligado')} tom="sucesso" />}
            />
          </CartaoDeVidro>
        </Secao>
      ) : null}
      <Secao titulo={t('Aparelhos')}>
        <CartaoDeVidro lista>
          <LinhaDeLista
            icone="aparelho"
            titulo={t('Aparelhos conectados')}
            descricao={t('Veja onde sua conta está aberta e desconecte o que não reconhecer.')}
            aoPressionar={() => router.push('/aparelhos')}
          />
        </CartaoDeVidro>
      </Secao>
    </Tela>
  )
}

/**
 * Face ID ou digital (3.6.5): linha de interruptor com o estado escrito
 * ("Ligado", "Desligado"); a explicação vem abaixo do cartão.
 */
function SecaoBiometria() {
  const sessao = useSessao()
  const { t } = useIdioma()
  const { biometria } = sessao
  const mudar = useMutation({
    mutationFn: (ligar: boolean) => (ligar ? sessao.ligarBiometria() : sessao.desligarBiometria()),
  })

  if (Platform.OS === 'web') return null
  // `biometria.nome` é chave ("biometria", "Face ID", "Touch ID"); no título, com maiúscula.
  const nomeNaFrase = t(biometria.nome)
  const nome = biometria.nome === 'biometria' ? t('Biometria') : nomeNaFrase

  return (
    <Secao
      titulo={nome}
      {...(biometria.disponivel
        ? {
            rodape: biometria.ligada
              ? t('A sessão guardada neste aparelho só abre com o seu rosto ou a sua digital.')
              : t('O app abre sem pedir o rosto ou a digital.'),
          }
        : {})}
    >
      {biometria.disponivel ? (
        <CartaoDeVidro opaco>
          <Interruptor
            rotulo={t('Entrar com {{biometria}}', { biometria: nomeNaFrase })}
            ligado={biometria.ligada}
            desabilitado={mudar.isPending}
            aoMudar={(valor) => mudar.mutate(valor)}
          />
          {mudar.error ? (
            <Aviso tipo="erro" titulo={t('Não deu certo')} anunciar>
              {mensagemDaBiometria(mudar.error, nomeNaFrase, t)}
            </Aviso>
          ) : null}
        </CartaoDeVidro>
      ) : (
        <Aviso tipo="info" titulo={t('Sem {{biometria}} neste aparelho', { biometria: nome })}>
          {t(
            'Este aparelho não tem rosto ou digital cadastrados. Cadastre nos Ajustes do aparelho para usar a biometria no {{app}}.',
            { app: NOME_DO_APP },
          )}
        </Aviso>
      )}
    </Secao>
  )
}

function SecaoContasConectadas() {
  const { t } = useIdioma()
  const consultas = useQueryClient()
  const appleDisponivel = useAppleDisponivel()
  // O provedor para o qual a API pediu a senha (`senha_necessaria`): só então o campo aparece.
  const [senhaPara, setSenhaPara] = useState<Provedor | null>(null)
  const [senhaAtual, setSenhaAtual] = useState('')
  const [erroDaSenha, setErroDaSenha] = useState<string | null>(null)
  const [falhaDoProvedor, setFalhaDoProvedor] = useState<{
    provedor: Provedor
    mensagem: string
  } | null>(null)

  const provedores = useQuery({
    queryKey: CHAVE_PROVEDORES,
    queryFn: () => api.get<RespostaProvedores>('/api/v1/eu/provedores'),
  })
  const atualizar = () => consultas.invalidateQueries({ queryKey: CHAVE_PROVEDORES })

  const conectar = useMutation({
    mutationFn: async (pedido: {
      provedor: Provedor
      credencial: CredencialDoProvedor | null
      senhaAtual: string | null
    }) => {
      let credencial = pedido.credencial
      if (pedido.provedor === 'apple') credencial = await pedirCredencialDaApple()
      if (!credencial) return null
      const corpo: PedidoDeConectarProvedor = {
        ...credencial,
        ...(pedido.senhaAtual ? { senhaAtual: pedido.senhaAtual } : {}),
      }
      return api.post<ContaConectada>(`/api/v1/eu/provedores/${pedido.provedor}`, corpo)
    },
    onSuccess: (r) => {
      if (!r) return
      setSenhaPara(null)
      setSenhaAtual('')
      void atualizar()
    },
    onError: (erro, pedido) => {
      // Outro e-mail: a senha passa a ser pedida, no lugar de um erro genérico.
      if (ehErroDaApi(erro, 'senha_necessaria')) setSenhaPara(pedido.provedor)
      if (ehErroDaApi(erro, 'senha_incorreta')) {
        setErroDaSenha(
          t('Senha incorreta. Digite a senha que você usa no {{app}}.', { app: NOME_DO_APP }),
        )
      }
    },
  })
  const desconectar = useMutation({
    mutationFn: (provedor: Provedor) => api.delete(`/api/v1/eu/provedores/${provedor}`),
    onSuccess: () => void atualizar(),
  })

  function iniciar(provedor: Provedor, credencial: CredencialDoProvedor | null) {
    const comSenha = senhaPara === provedor
    if (comSenha && !senhaAtual) {
      setErroDaSenha(t('Informe a sua senha atual.'))
      return
    }
    setErroDaSenha(null)
    setFalhaDoProvedor(null)
    conectar.mutate({ provedor, credencial, senhaAtual: comSenha ? senhaAtual : null })
  }

  async function pedirDesconexao(provedor: Provedor) {
    const ok = await confirmar({
      titulo: t('Desconectar a conta {{provedor}}?', { provedor: NOME[provedor] }),
      mensagem: t(
        'Você não vai mais poder entrar com {{provedor}}. E-mail e senha continuam valendo.',
        { provedor: NOME[provedor] },
      ),
      confirmar: t('Desconectar'),
      destrutivo: true,
    })
    if (ok) desconectar.mutate(provedor)
  }

  if (provedores.isPending) {
    return (
      <Secao titulo={t('Contas conectadas')}>
        <Esqueleto rotulo={t('Carregando as contas conectadas')}>
          <LinhasDeEsqueleto linhas={2} />
        </Esqueleto>
      </Secao>
    )
  }
  if (provedores.error) {
    return (
      <Secao titulo={t('Contas conectadas')}>
        <Aviso
          tipo={provedores.error instanceof SemConexao ? 'alerta' : 'erro'}
          titulo={t('Não deu para carregar as contas conectadas')}
          anunciar
          acao={{ titulo: t('Tentar de novo'), aoPressionar: () => void provedores.refetch() }}
        >
          {mensagemDoErro(provedores.error)}
        </Aviso>
      </Secao>
    )
  }

  const conectadas = new Map(provedores.data.provedores.map((p) => [p.provedor, p]))
  const daPlataforma: Record<Provedor, boolean> = {
    google: googleConfigurado(),
    apple: appleDisponivel,
  }
  // Conectar só onde a API e este aparelho sabem; desconectar, em qualquer aparelho.
  const visiveis = (['apple', 'google'] as const).filter(
    (p) => conectadas.has(p) || (provedores.data.disponiveis.includes(p) && daPlataforma[p]),
  )
  const ligadas = visiveis.filter((p) => conectadas.has(p))
  const aConectar = visiveis.filter((p) => !conectadas.has(p))
  // O erro da última tentativa fica embaixo do botão do provedor que falhou. A senha pedida não é
  // erro (vira o campo), e a senha errada aparece no próprio campo.
  const erroDe = (p: Provedor) =>
    conectar.error &&
    conectar.variables?.provedor === p &&
    !ehErroDaApi(conectar.error, 'senha_necessaria') &&
    !ehErroDaApi(conectar.error, 'senha_incorreta')
      ? conectar.error
      : null

  return (
    <Secao
      titulo={t('Contas conectadas')}
      rodape={t('Entre com a conta do Google ou da Apple em vez de digitar a senha.')}
    >
      <CartaoDeVidro opaco>
        {visiveis.length === 0 ? (
          <Texto variante="corpo" cor="textoSuave">
            {t('Nenhuma entrada com Google ou Apple está disponível neste aparelho.')}
          </Texto>
        ) : null}
        {desconectar.error ? <ErroDaAcao erro={desconectar.error} /> : null}
        {ligadas.length > 0 ? (
          <Lista>
            {ligadas.map((provedor) => {
              const conectada = conectadas.get(provedor)
              return (
                <LinhaDeLista
                  key={provedor}
                  icone="link"
                  titulo={NOME[provedor]}
                  descricao={
                    conectada?.email
                      ? t('Conectada: {{email}}', { email: conectada.email })
                      : t('Conectada')
                  }
                  extra={
                    <Botao
                      titulo={t('Desconectar')}
                      variante="destrutivo"
                      rotuloAcessivel={t('Desconectar a conta {{provedor}}', {
                        provedor: NOME[provedor],
                      })}
                      carregando={desconectar.isPending && desconectar.variables === provedor}
                      aoPressionar={() => void pedirDesconexao(provedor)}
                    />
                  }
                />
              )
            })}
          </Lista>
        ) : null}
        {/* Um botão por provedor, já habilitado: a senha só é pedida quando a API pede (o e-mail
            do provedor é outro). Sem "Cancelar": não há nada aberto para fechar (D98). */}
        {aConectar.map((provedor) => {
          const pedeSenha = senhaPara === provedor
          const erro = erroDe(provedor)
          return (
            <View key={provedor} style={{ gap: ESPACO.e12 }}>
              {pedeSenha ? (
                <>
                  <Aviso tipo="info" titulo={avisoDeOutroEmail(provedor, t)} anunciar />
                  <Campo
                    rotulo={t(ROTULO_DA_SENHA_DO_APP, { app: NOME_DO_APP })}
                    senha
                    value={senhaAtual}
                    onChangeText={(texto) => {
                      setSenhaAtual(texto)
                      setErroDaSenha(null)
                    }}
                    erro={erroDaSenha}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="current-password"
                    textContentType="password"
                  />
                </>
              ) : null}
              {provedor === 'apple' ? (
                <BotaoApple
                  tipo="continuar"
                  carregando={conectar.isPending && conectar.variables?.provedor === 'apple'}
                  aoPressionar={() => iniciar('apple', null)}
                />
              ) : (
                <BotaoGoogle
                  titulo={t('Conectar com o Google')}
                  carregando={conectar.isPending && conectar.variables?.provedor === 'google'}
                  // Sem a senha, abrir o Google de novo só gastaria a escolha da conta.
                  desabilitado={pedeSenha && !senhaAtual}
                  motivo={t('Digite primeiro a sua senha do {{app}}.', { app: NOME_DO_APP })}
                  aoObterToken={(idToken) => iniciar('google', { idToken })}
                  aoFalhar={(mensagem) => setFalhaDoProvedor({ provedor: 'google', mensagem })}
                />
              )}
              {erro ? <ErroDaAcao erro={erro} /> : null}
              {falhaDoProvedor?.provedor === provedor ? (
                <Aviso tipo="erro" titulo={t('Não deu para conectar')} anunciar>
                  {falhaDoProvedor.mensagem}
                </Aviso>
              ) : null}
            </View>
          )
        })}
      </CartaoDeVidro>
    </Secao>
  )
}

function ErroDaAcao({ erro }: { erro: unknown }) {
  const { t } = useIdioma()
  return (
    <Aviso tipo="erro" titulo={t('Não deu certo')} anunciar>
      {mensagemDoErro(erro)}
    </Aviso>
  )
}
