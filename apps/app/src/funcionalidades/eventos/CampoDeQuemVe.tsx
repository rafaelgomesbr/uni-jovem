import { useIdioma } from '@/i18n'
import { CampoDeEscolha } from '@/ui/CampoDeEscolha'

import { quemVePossivel, type QuemVe } from './formulario'

/**
 * "Quem pode ver?" (ADR 0014, pedido do dono de 11/12/2026): logo abaixo de "De qual ministério?",
 * ao criar e ao editar, para ninguém precisar excluir o encontro e fazer outro. "Só o ministério"
 * só existe quando o encontro é de um ministério.
 */
export function CampoDeQuemVe({
  valor,
  aoMudar,
  ministerio,
}: {
  valor: QuemVe
  aoMudar: (v: QuemVe) => void
  /** O nome do ministério do encontro; `null` é o Geral. */
  ministerio: string | null
}) {
  const { t } = useIdioma()
  return (
    <CampoDeEscolha<QuemVe>
      rotulo={t('Quem pode ver?')}
      valor={quemVePossivel(valor, ministerio !== null)}
      aoMudar={aoMudar}
      opcoes={[
        {
          valor: 'igreja',
          rotulo: t('Toda a igreja'),
          descricao: t('Todos da comunidade veem este encontro.'),
        },
        ...(ministerio !== null
          ? [
              {
                valor: 'ministerio' as const,
                rotulo: t('Só o ministério {{nome}}', { nome: ministerio }),
                descricao: t(
                  'Veem só as pessoas do ministério, quem for convocado e quem organiza a igreja.',
                ),
              },
            ]
          : []),
        {
          valor: 'publico',
          rotulo: t('Aberto ao público'),
          descricao: t(
            'Ganha uma página aberta, para compartilhar no WhatsApp. Se precisar de inscrição, ligue em "Mais opções".',
          ),
        },
      ]}
    />
  )
}
