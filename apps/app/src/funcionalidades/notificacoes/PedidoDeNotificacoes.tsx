import { usePathname } from 'expo-router'
import { useEffect, useState } from 'react'
import { AppState, Platform } from 'react-native'

import { NOME_DO_APP } from '@/constantes'
import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'
import { useSessao } from '@/estado/sessao'
import { paraTraduzir, useIdioma } from '@/i18n'
import { abrirAjustes } from '@/servicos/notificacoesDoSistema'
import { Botao } from '@/ui/Botao'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { usePasseioVisto } from '../passeio/regras'
import { pedirPermissaoEmContexto, usePermissaoDoSistema } from './permissao'

export const CHAVE_DO_ADIAMENTO = 'uj.pedidoDeNotificacoes.adiadoAte'
export const CHAVE_DO_ADIAMENTO_DESLIGADOS = 'uj.pedidoDeNotificacoes.desligadosAdiadoAte'
const UM_DIA_MS = 24 * 60 * 60 * 1000
/**
 * "Agora não" para quem nunca respondeu vale por um dia: a pergunta volta na
 * próxima vez que a pessoa abrir o app num outro dia (pedido do dono, 30/11/2026).
 */
export const ADIAR_POR_MS = UM_DIA_MS
/** Quem negou no sistema só muda nos Ajustes; lembrar todo dia seria insistente. */
export const ADIAR_DESLIGADOS_POR_MS = 7 * UM_DIA_MS

export const TITULO_DO_PEDIDO = paraTraduzir('Quer ser avisado no celular?')
export const TEXTO_DO_PEDIDO = paraTraduzir(
  'Quando chamarem você para servir, marcarem um encontro ou publicarem um aviso, a gente avisa na hora. Sem isso, você só fica sabendo quando abrir o app.',
)
export const TITULO_DESLIGADOS = paraTraduzir('Os avisos estão desligados')
/** Com `{{app}}`: mostre com `t(TEXTO_DESLIGADOS, { app: NOME_DO_APP })`. */
export const TEXTO_DESLIGADOS = paraTraduzir(
  'Neste celular, os avisos do {{app}} estão desligados. Por isso você não fica sabendo quando chamam você para servir. Para ligar, toque em "Abrir os Ajustes" e permita as notificações.',
)

type Adiamento = { nuncaRespondeu: boolean; desligados: boolean }

async function lerAdiamentos(): Promise<Adiamento> {
  const [a, b] = await Promise.all([
    lerPreferenciaLocal<number>(CHAVE_DO_ADIAMENTO),
    lerPreferenciaLocal<number>(CHAVE_DO_ADIAMENTO_DESLIGADOS),
  ])
  const agora = Date.now()
  return { nuncaRespondeu: a !== null && a > agora, desligados: b !== null && b > agora }
}

/**
 * Ao abrir o app (e ao voltar a ele), confere os avisos do celular:
 * - quem nunca respondeu ao pedido do sistema vê esta folha, que explica antes
 *   de o sistema perguntar (TC-09); "Agora não" adia por um dia;
 * - quem negou vê como ligar nos Ajustes (o sistema não pergunta de novo);
 *   "Agora não" adia por 7 dias.
 * Quem já tem os avisos ligados não vê nada. Na web não existe push. Ao sair das boas-vindas,
 * relê o que elas gravaram, para não repetir a pergunta que a pessoa acabou de responder.
 */
export function PedidoDeNotificacoes() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  const permissao = usePermissaoDoSistema()
  const caminho = usePathname()
  const naBoasVindas = caminho.startsWith('/boas-vindas')
  // Quais "Agora não" ainda valem, e se foram lidos nas boas-vindas ou fora delas.
  const [leitura, setLeitura] = useState<{ adiado: Adiamento; naBoasVindas: boolean } | null>(null)
  const [pedindo, setPedindo] = useState(false)
  const [fechada, setFechada] = useState(false)
  // As boas-vindas gravam a resposta da mesma pergunta: o que foi lido antes de a pessoa sair delas
  // está velho e mostraria a pergunta duas vezes seguidas (pedido do dono, 30/11/2026, sem
  // redundância). Até reler, conta como "lendo o aparelho" (`undefined`).
  const adiado = leitura && leitura.naBoasVindas === naBoasVindas ? leitura.adiado : undefined

  useEffect(() => {
    let vivo = true
    const reler = () =>
      void lerAdiamentos().then((v) => {
        if (!vivo) return
        setLeitura({ adiado: v, naBoasVindas })
        // Voltou ao app depois do prazo: a folha pode aparecer de novo.
        setFechada(false)
      })
    reler()
    const assinatura = AppState.addEventListener('change', (s) => {
      if (s === 'active') reler()
    })
    return () => {
      vivo = false
      assinatura.remove()
    }
  }, [naBoasVindas])

  // O passeio do primeiro acesso vem antes: duas coisas pedindo atenção juntas, nenhuma é lida.
  const { visto } = usePasseioVisto()
  const passeioPendente = comunidadeAtiva !== null && visto !== true
  const termoDoAdminPendente =
    comunidadeAtiva?.papel === 'admin' && comunidadeAtiva.precisaAceitarTermoDoAdmin === true
  const podeMostrar =
    Platform.OS !== 'web' &&
    !fechada &&
    adiado !== undefined &&
    // As boas-vindas já fazem esta pergunta; o Termo do Administrador vem antes.
    !naBoasVindas &&
    !passeioPendente &&
    !termoDoAdminPendente
  const modo =
    !podeMostrar || adiado === undefined
      ? null
      : permissao === 'nao_perguntada' && !adiado.nuncaRespondeu
        ? 'perguntar'
        : permissao === 'negada' && !adiado.desligados
          ? 'desligados'
          : null

  if (modo === null) return null

  function adiar() {
    setFechada(true)
    if (modo === 'desligados') {
      void gravarPreferenciaLocal(
        CHAVE_DO_ADIAMENTO_DESLIGADOS,
        Date.now() + ADIAR_DESLIGADOS_POR_MS,
      )
    } else {
      void gravarPreferenciaLocal(CHAVE_DO_ADIAMENTO, Date.now() + ADIAR_POR_MS)
    }
  }

  async function ligar() {
    setPedindo(true)
    try {
      // Gravado antes do pedido: o diálogo do sistema tira o app do primeiro plano e,
      // ao voltar com um "Não permitir", a folha de "desligados" não deve emendar.
      await gravarPreferenciaLocal(
        CHAVE_DO_ADIAMENTO_DESLIGADOS,
        Date.now() + ADIAR_DESLIGADOS_POR_MS,
      )
      const resultado = await pedirPermissaoEmContexto()
      mostrarToast(
        resultado === 'concedida'
          ? { texto: t('Avisos ligados.') }
          : {
              texto: t(
                'Os avisos ficaram desligados. Dá para ligar em Perfil, Ajustes de notificação.',
              ),
            },
      )
    } finally {
      setPedindo(false)
      setFechada(true)
    }
  }

  function irAosAjustes() {
    // Ao voltar, a permissão é relida: com os avisos ligados, a folha não volta.
    // Se a pessoa não ligar, lembramos de novo amanhã, e não a cada abertura.
    setFechada(true)
    void gravarPreferenciaLocal(CHAVE_DO_ADIAMENTO_DESLIGADOS, Date.now() + UM_DIA_MS)
    void abrirAjustes()
  }

  if (modo === 'desligados') {
    return (
      // Sem o "Fechar" do topo: "Agora não" faz o mesmo e diz o que acontece (pedido do dono,
      // 30/11/2026, sem redundância).
      <FolhaNaTela aberta titulo={t(TITULO_DESLIGADOS)} aoFechar={adiar} semFecharNoTopo>
        <Texto variante="corpo">{t(TEXTO_DESLIGADOS, { app: NOME_DO_APP })}</Texto>
        <Botao
          titulo={t('Abrir os Ajustes')}
          tamanho="grande"
          larguraTotal
          aoPressionar={irAosAjustes}
        />
        <Botao titulo={t('Agora não')} variante="terciario" alinhado aoPressionar={adiar} />
      </FolhaNaTela>
    )
  }

  return (
    <FolhaNaTela aberta titulo={t(TITULO_DO_PEDIDO)} aoFechar={adiar} semFecharNoTopo>
      <Texto variante="corpo">{t(TEXTO_DO_PEDIDO)}</Texto>
      <Botao
        titulo={t('Ligar os avisos')}
        tamanho="grande"
        larguraTotal
        carregando={pedindo}
        aoPressionar={() => void ligar()}
      />
      <Botao titulo={t('Agora não')} variante="terciario" alinhado aoPressionar={adiar} />
    </FolhaNaTela>
  )
}
