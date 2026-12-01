import { useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { MENSAGEM_ASSINATURA_PRECISA_DE_ATENCAO } from '@/servicos/contratoDaAssinatura'
import { Aviso } from '@/ui/Aviso'

import { useDetalheEmCache } from '../comunidade/permissoes'

/**
 * ADR 0011: só o admin, só quando a API diz que a assinatura precisa de atenção. Sem preço, sem
 * link e sem botão de ação externa (regra das lojas): o caminho é o e-mail ao administrador.
 */
export function AvisoDaAssinatura() {
  const { comunidadeAtiva } = useSessao()
  const { t } = useIdioma()
  // A API manda o campo no detalhe da comunidade (e pode mandar no `GET /eu`): vale qualquer um.
  const detalhe = useDetalheEmCache(comunidadeAtiva?.id ?? null)
  const atencao =
    comunidadeAtiva?.assinaturaPrecisaDeAtencao === true ||
    detalhe?.assinaturaPrecisaDeAtencao === true
  if (comunidadeAtiva?.papel !== 'admin' || !atencao) return null
  return <Aviso tipo="alerta">{t(MENSAGEM_ASSINATURA_PRECISA_DE_ATENCAO)}</Aviso>
}
