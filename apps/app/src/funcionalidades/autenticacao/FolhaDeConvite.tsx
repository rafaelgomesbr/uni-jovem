import * as Clipboard from 'expo-clipboard'
import { router } from 'expo-router'
import { useState } from 'react'

import { useIdioma } from '@/i18n'
import { paraTraduzir } from '@/i18n/traduzir'
import { origemPublica } from '@/servicos/enderecos'
import { Botao } from '@/ui/Botao'
import { Campo } from '@/ui/Campo'
import { Folha } from '@/ui/Folha'
import { voltarOu } from '@/ui/navegacao'

import { guardarConvitePendente, reconhecerConvite, type ConvitePendente } from './convitePendente'

/** O link da entrada: a mesma frase que a página do convite manda procurar (ADR 0012). */
/** Em português (a chave, D102): quem mostra traduz com `t(ROTULO_DE_USAR_O_CONVITE)`. */
export const ROTULO_DE_USAR_O_CONVITE = paraTraduzir('Recebeu um convite? Usar o convite')

/** O token como a API gera (`gerarToken`: 32 bytes em base64url, 43 caracteres). */
const TOKEN_DA_API = /^[A-Za-z0-9_-]{43}$/

const escapar = (texto: string) => texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * O que a área de transferência pode trazer sem a pessoa ver (ADR 0012, revisão de 01/12/2026):
 * só o link do convite (`/convite#t=`) ou do código (`/entrar/`) do NOSSO domínio, ou o token
 * puro no formato exato da API. Qualquer outra coisa (uma senha ou chave copiada, um texto
 * qualquer) nunca vai à API: a leitura acontece sem a pessoa conferir o que estava copiado. Colar
 * no campo continua aceitando o resto, porque aí a pessoa vê o que mandou.
 */
export function conviteDaAreaDeTransferencia(
  texto: string,
  origem: string = origemPublica(),
): ConvitePendente | null {
  const limpo = texto.trim()
  if (TOKEN_DA_API.test(limpo)) return { tipo: 'convite', token: limpo }
  // Sem o domínio configurado não há como conferir o link: só o token puro passa.
  if (!origem) return null
  const doNossoDominio = new RegExp(
    `^${escapar(origem.replace(/\/+$/, ''))}/(convite#t=|entrar/)`,
    'i',
  )
  if (!doNossoDominio.test(limpo)) return null
  const achado = reconhecerConvite(limpo)
  if (achado?.tipo === 'convite' && !TOKEN_DA_API.test(achado.token)) return null
  return achado
}

/**
 * "Recebeu um convite? Usar o convite" (ADR 0012): quem instalou pela página do convite tem o
 * link copiado. A área de transferência só é lida AQUI, no toque (nunca ao abrir a tela). Link
 * de convite reconhecido: guarda e abre o convite (com a conta nova pelo convite); código da
 * comunidade: guarda, e a entrada mostra "Seu convite está guardado". Nada reconhecido, vazio
 * ou leitura negada: abre a folha para colar ou digitar. Um toque só, sem caminho repetido.
 */
export async function usarConviteCopiado(): Promise<void> {
  let copiado = ''
  try {
    copiado = (await Clipboard.getStringAsync()).trim()
  } catch {
    // Sem permissão para ler: a folha deixa colar ou digitar.
  }
  const convite = copiado ? conviteDaAreaDeTransferencia(copiado) : null
  if (!convite) {
    router.push('/colar-convite')
    return
  }
  guardarConvitePendente(convite)
  if (convite.tipo === 'convite') router.push('/convite')
}

export const TEXTO_DE_CONVITE_NAO_RECONHECIDO = paraTraduzir(
  'Não reconheci esse link ou código. Cole o link inteiro, do começo ao fim, ou digite o código sem espaços.',
)

/**
 * `convite.folha` (D63): "Tenho um convite ou código". Um campo "Link ou
 * código" com o botão Colar ao lado (a pessoa quase sempre copiou antes) e
 * Continuar. O convite fica guardado (no celular, no cofre do aparelho), a tela volta para a
 * entrada mostrando "Convite guardado", e depois de entrar ou criar a conta a
 * pessoa cai no convite (D58). Convite inválido não prende ninguém: o erro
 * pede o link inteiro e a entrada continua utilizável.
 */
export function FolhaDeConvite() {
  const { t } = useIdioma()
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  async function colar() {
    try {
      const copiado = (await Clipboard.getStringAsync()).trim()
      if (copiado) {
        setTexto(copiado)
        setErro(null)
      }
    } catch {
      // Sem acesso à área de transferência (o navegador pediu permissão e a pessoa negou): digita.
    }
  }

  function continuar() {
    const convite = reconhecerConvite(texto)
    if (!convite) {
      setErro(t(TEXTO_DE_CONVITE_NAO_RECONHECIDO))
      return
    }
    setErro(null)
    guardarConvitePendente(convite)
    voltarOu('/entrar')
  }

  return (
    <Folha titulo={t('Tenho um convite ou código')}>
      <Campo
        rotulo={t('Link ou código')}
        ajuda={t('Cole o link que a liderança mandou ou digite o código da comunidade.')}
        value={texto}
        onChangeText={(novo) => {
          setTexto(novo)
          if (erro) setErro(null)
        }}
        erro={erro}
        botao={
          <Botao
            titulo={t('Colar')}
            variante="secundario"
            icone="copiar"
            aoPressionar={() => void colar()}
          />
        }
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        returnKeyType="go"
        onSubmitEditing={continuar}
      />
      <Botao titulo={t('Continuar')} tamanho="grande" larguraTotal aoPressionar={continuar} />
    </Folha>
  )
}
