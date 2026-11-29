import { usePathname } from 'expo-router'
import { useEffect, useState } from 'react'
import { Platform } from 'react-native'

import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'
import { useSessao } from '@/estado/sessao'
import { Botao } from '@/ui/Botao'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { pedirPermissaoEmContexto, usePermissaoDoSistema } from './permissao'

const CHAVE_DO_ADIAMENTO = 'uj.pedidoDeNotificacoes.adiadoAte'
/** "Agora não" vale por uma semana: depois a pergunta volta, uma vez. */
export const ADIAR_POR_MS = 7 * 24 * 60 * 60 * 1000

export const TITULO_DO_PEDIDO = 'Quer ser avisado no celular?'
export const TEXTO_DO_PEDIDO =
  'Quando chamarem você para servir, marcarem um encontro ou publicarem um aviso, a gente avisa na hora. Sem isso, você só fica sabendo quando abrir o app.'

/**
 * Pergunta logo depois de entrar (pedido do dono, 29/11/2026): quem nunca
 * respondeu ao pedido do sistema vê esta folha, que explica antes de o sistema
 * perguntar (TC-09). Quem já respondeu (sim ou não) não vê; "Agora não" adia
 * por 7 dias. Na web não existe push.
 */
export function PedidoDeNotificacoes() {
  const { comunidadeAtiva } = useSessao()
  const permissao = usePermissaoDoSistema()
  const caminho = usePathname()
  // `undefined` enquanto lê o aparelho; depois, se o "Agora não" ainda vale.
  const [adiado, setAdiado] = useState<boolean | undefined>(undefined)
  const [pedindo, setPedindo] = useState(false)
  const [fechada, setFechada] = useState(false)

  useEffect(() => {
    let vivo = true
    void lerPreferenciaLocal<number>(CHAVE_DO_ADIAMENTO).then((v) => {
      if (vivo) setAdiado(v !== null && v > Date.now())
    })
    return () => {
      vivo = false
    }
  }, [])

  const termoDoAdminPendente =
    comunidadeAtiva?.papel === 'admin' && comunidadeAtiva.precisaAceitarTermoDoAdmin === true
  const aberta =
    Platform.OS !== 'web' &&
    !fechada &&
    permissao === 'nao_perguntada' &&
    adiado === false &&
    // As boas-vindas já fazem esta pergunta; o Termo do Administrador vem antes.
    !caminho.startsWith('/boas-vindas') &&
    !termoDoAdminPendente

  if (!aberta) return null

  function adiar() {
    setFechada(true)
    void gravarPreferenciaLocal(CHAVE_DO_ADIAMENTO, Date.now() + ADIAR_POR_MS)
  }

  async function ligar() {
    setPedindo(true)
    try {
      const resultado = await pedirPermissaoEmContexto()
      mostrarToast(
        resultado === 'concedida'
          ? { texto: 'Avisos ligados.' }
          : {
              texto:
                'Os avisos ficaram desligados. Dá para ligar em Perfil, Ajustes de notificação.',
            },
      )
    } finally {
      setPedindo(false)
      setFechada(true)
    }
  }

  return (
    <FolhaNaTela aberta titulo={TITULO_DO_PEDIDO} aoFechar={adiar}>
      <Texto variante="corpo">{TEXTO_DO_PEDIDO}</Texto>
      <Botao
        titulo="Ligar os avisos"
        tamanho="grande"
        larguraTotal
        carregando={pedindo}
        aoPressionar={() => void ligar()}
      />
      <Botao titulo="Agora não" variante="terciario" alinhado aoPressionar={adiar} />
    </FolhaNaTela>
  )
}
