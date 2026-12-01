import { ALTURA, RAIO } from '@uj/tokens'
import { useState } from 'react'

import { NOME_DO_APP } from '@/constantes'
import { paraTraduzir, useIdioma } from '@/i18n'
import { abrirAjustes, NOTIFICACOES_DISPONIVEIS } from '@/servicos/notificacoesDoSistema'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { BlocoDeEsqueleto, Esqueleto } from '@/ui/Esqueleto'
import { LinhaDeLista } from '@/ui/LinhaDeLista'
import { Texto } from '@/ui/Texto'

import { pedirPermissaoEmContexto, usePermissaoDoSistema } from './permissao'

/** TC-09.v1: explicação antes do diálogo do sistema. */
export const EXPLICACAO_DAS_NOTIFICACOES = [
  paraTraduzir(
    'Avisamos quando você for convocado, quando um encontro mudar ou for cancelado, quando pedirem ajuda e quando sair um aviso da sua comunidade. Com o versículo do dia ligado, ele chega no horário que você escolher.',
  ),
  paraTraduzir(
    'Na tela bloqueada, assuntos pessoais aparecem com texto genérico. Pedidos de oração nunca viram notificação.',
  ),
  paraTraduzir('Você escolhe os tipos e as comunidades em Perfil, Ajustes de notificação.'),
]

/**
 * Permissão do SISTEMA, separada da preferência no app ("NESTE APARELHO",
 * 3.6.6). Cada estado é um bloco próprio, para ficar logo abaixo da
 * sobrancelha:
 * - permitida: linha com o chip "Permitidas";
 * - bloqueada: aviso de alerta com o terciário "Abrir os ajustes";
 * - ainda não perguntada: a explicação primeiro e o diálogo do sistema só
 *   depois de "Ativar" (TC-09). Sem "Agora não": quem abriu esta tela veio
 *   de propósito, e sair dela já é dizer não (pedido do dono, 30/11/2026, sem redundância).
 * `ligadoNoApp` mostra a diferença "ligado no app, bloqueado no sistema".
 */
export function PermissaoDoSistema({ ligadoNoApp }: { ligadoNoApp: boolean }) {
  const { t } = useIdioma()
  const estado = usePermissaoDoSistema()
  const [pedindo, setPedindo] = useState(false)

  if (!NOTIFICACOES_DISPONIVEIS || estado === 'indisponivel') {
    return (
      <Aviso tipo="info" titulo={t('Sem notificações aqui')}>
        {t(
          'Na web não há notificações. Avisos, convocações e o versículo do dia aparecem no Início; no celular, o app avisa você.',
        )}
      </Aviso>
    )
  }
  if (estado === null) {
    return (
      <Esqueleto rotulo={t('Conferindo as notificações do aparelho')}>
        <BlocoDeEsqueleto altura={ALTURA.linha} raio={RAIO.cartao} />
      </Esqueleto>
    )
  }

  if (estado === 'concedida') {
    return (
      <CartaoDeVidro lista>
        <LinhaDeLista
          icone="sino"
          titulo={t('Permitidas no sistema')}
          descricao={
            ligadoNoApp
              ? t('Ligado no app e permitido no aparelho: as notificações chegam.')
              : t('O aparelho permite, mas você desligou no app.')
          }
          extra={<Chip texto={t('Permitidas')} tom="sucesso" icone="check" />}
        />
      </CartaoDeVidro>
    )
  }

  if (estado === 'negada') {
    return (
      <Aviso
        tipo="alerta"
        titulo={
          ligadoNoApp
            ? t('Ligado no app, bloqueado no sistema')
            : t('As notificações estão bloqueadas nos ajustes do aparelho')
        }
        acao={{
          titulo: t('Abrir os ajustes'),
          rotuloAcessivel: t('Abrir os Ajustes do aparelho'),
          aoPressionar: () => void abrirAjustes(),
        }}
      >
        <Texto variante="legenda">
          {t(
            'O aparelho não deixa o {{app}} notificar. Para receber, permita nos ajustes do aparelho. Enquanto isso, tudo aparece no Início.',
            { app: NOME_DO_APP },
          )}
        </Texto>
      </Aviso>
    )
  }

  // Ainda não perguntado: explicação primeiro, diálogo do sistema só depois de "Ativar".
  return (
    <CartaoDeVidro
      acoes={
        <Botao
          titulo={t('Ativar')}
          carregando={pedindo}
          dica={t('Abre o pedido de permissão do aparelho.')}
          aoPressionar={() => {
            setPedindo(true)
            void pedirPermissaoEmContexto().finally(() => setPedindo(false))
          }}
        />
      }
    >
      <Texto variante="tituloItem">{t('Quer ser avisado?')}</Texto>
      {EXPLICACAO_DAS_NOTIFICACOES.map((frase) => (
        <Texto key={frase} variante="corpo" cor="textoSuave">
          {t(frase)}
        </Texto>
      ))}
    </CartaoDeVidro>
  )
}
