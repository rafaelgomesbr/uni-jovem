import { useIdioma } from '@/i18n'
import { formatarDuracao } from '@/utilidades/datas'

import { CampoDeEscolha } from './CampoDeEscolha'
import { opcoesDeDuracao } from './duracoes'

interface PropsDoCampoDeDuracao {
  /** Padrão: "Duração". */
  rotulo?: string
  /** As durações do menu, em minutos (`DURACOES_DA_ETAPA` ou `DURACOES_DO_ENCONTRO`). */
  duracoes: readonly number[]
  /** Em minutos, como texto (o formato dos rascunhos). Vazio: nada escolhido. */
  valor: string
  aoMudar: (valor: string) => void
  /** Com ele, a primeira linha do menu deixa a duração em branco ("A soma das etapas"). */
  textoEmBranco?: string
  ajuda?: string | undefined
  erro?: string | null | undefined
}

/**
 * Duração escolhida numa lista, sem digitar minutos (pedido do dono, 11/12/2026): o seletor do
 * próprio aparelho, com "15 min", "1 h", "1 h 30 min". Uma duração antiga que não está na lista
 * (18 min, por exemplo) entra nela, no lugar certo, para nada mudar sozinho.
 */
export function CampoDeDuracao({
  rotulo,
  duracoes,
  valor,
  aoMudar,
  textoEmBranco,
  ajuda,
  erro,
}: PropsDoCampoDeDuracao) {
  const { t } = useIdioma()
  const opcoes = opcoesDeDuracao(duracoes, valor).map((n) => ({
    valor: String(n),
    rotulo: formatarDuracao(n),
  }))
  const atual = valor.trim()
  return (
    <CampoDeEscolha
      rotulo={rotulo ?? t('Duração')}
      opcoes={textoEmBranco ? [{ valor: '', rotulo: textoEmBranco }, ...opcoes] : opcoes}
      valor={atual || textoEmBranco ? atual : null}
      aoMudar={aoMudar}
      ajuda={ajuda}
      erro={erro}
    />
  )
}
