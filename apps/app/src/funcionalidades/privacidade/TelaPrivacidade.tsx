import { useMutation } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Platform } from 'react-native'

import { paraTraduzir, useIdioma } from '@/i18n'
import { api } from '@/servicos/api'
import { origemPublica } from '@/servicos/enderecos'
import { mensagemDoErro } from '@/servicos/erros'
import { abrirLink } from '@/utilidades/compartilhar'
import { salvarArquivo } from '@/utilidades/salvarArquivo'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { CartaoDeVidro } from '@/ui/CartaoDeVidro'
import { Chip } from '@/ui/Chip'
import { LinhaDeLista } from '@/ui/LinhaDeLista'
import { Secao } from '@/ui/Secao'
import { Tela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'

/** TC-14.v1, adaptado: a API gera o arquivo na hora e ele vem direto para você. */
export const TEXTO_DA_EXPORTACAO = paraTraduzir(
  'Vamos gerar um arquivo com os seus dados: conta, comunidades, escalas, inscrições, presenças, seus pedidos de oração e suas sugestões. Só você pode gerar o seu. Guarde-o com cuidado: ele contém seus pedidos de oração sem cifragem.',
)

export function abrirDocumento(caminho: string) {
  return abrirLink(`${origemPublica()}${caminho}`)
}

/**
 * Rota `/privacidade` (3.7.8): cartão "SEUS DADOS" com a exportação (chip
 * "Preparando" enquanto o arquivo é gerado), as pessoas bloqueadas, a Política
 * de Privacidade (abre no navegador) e a linha destrutiva "Excluir minha conta".
 */
export function TelaPrivacidade() {
  const { t } = useIdioma()
  const exportar = useMutation({
    mutationFn: async () =>
      salvarArquivo(
        'meus-dados-uni-jovem.json',
        await api.pedir<string>('/api/v1/eu/exportar', { formato: 'texto' }),
        'json',
      ),
    // O resultado tem pedidos de oração em claro: nada fica em cache.
    gcTime: 0,
  })

  return (
    <Tela pilha titulo={t('Privacidade e dados')}>
      <CartaoDeVidro
        sobrancelha={t('Seus dados')}
        {...(exportar.isPending ? { extra: <Chip texto={t('Preparando')} tom="info" /> } : {})}
        acoes={
          <Botao
            titulo={t('Gerar arquivo')}
            icone="baixar"
            variante="secundario"
            dica={t('Exportar meus dados num arquivo.')}
            carregando={exportar.isPending}
            aoPressionar={() => exportar.mutate()}
          />
        }
      >
        <Texto variante="corpo">{t(TEXTO_DA_EXPORTACAO)}</Texto>
        {exportar.isPending ? (
          <Aviso tipo="info">{t('Preparando o arquivo. Pode levar alguns segundos.')}</Aviso>
        ) : null}
        {exportar.error ? (
          <Aviso tipo="erro" titulo={t('Não deu para gerar o arquivo')} anunciar>
            {mensagemDoErro(exportar.error)}
          </Aviso>
        ) : null}
        {exportar.isSuccess ? (
          <Aviso tipo="sucesso" anunciar>
            {Platform.OS === 'web'
              ? t('Arquivo baixado: {{arquivo}}.', { arquivo: 'meus-dados-uni-jovem.json' })
              : t('Arquivo pronto. Escolha onde guardar na folha de compartilhamento.')}
          </Aviso>
        ) : null}
      </CartaoDeVidro>

      <Secao titulo={t('Convivência')}>
        <CartaoDeVidro lista>
          <LinhaDeLista
            icone="pessoas"
            titulo={t('Pessoas bloqueadas')}
            descricao={t('Veja quem você bloqueou e desbloqueie quando quiser.')}
            aoPressionar={() => router.push('/bloqueados')}
          />
        </CartaoDeVidro>
      </Secao>

      {/* Termos e Suporte moram só em Ajuda (pedido do dono, 30/11/2026, sem redundância). A
          Política fica também aqui de propósito: é onde se procura por ela, e a LGPD e as lojas
          pedem acesso fácil. */}
      <CartaoDeVidro lista>
        <LinhaDeLista
          icone="seguranca"
          titulo={t('Política de Privacidade')}
          descricao={t('Abre no navegador.')}
          externo
          aoPressionar={() => void abrirDocumento('/privacidade')}
        />
      </CartaoDeVidro>

      <CartaoDeVidro lista opaco>
        <LinhaDeLista
          icone="excluir"
          titulo={t('Excluir minha conta')}
          descricao={t('Apaga sua conta e sai de todas as comunidades. Pede sua senha.')}
          rotuloAcessivel={t('Excluir minha conta')}
          dica={t('Apaga sua conta e sai de todas as comunidades. Pede sua senha.')}
          destrutivo
          aoPressionar={() => router.push('/excluir-conta')}
        />
      </CartaoDeVidro>
    </Tela>
  )
}
