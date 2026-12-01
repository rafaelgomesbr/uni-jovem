import { useMutation } from '@tanstack/react-query'
import { ESPACO } from '@uj/tokens'
import { View } from 'react-native'

import { paraTraduzir, useIdioma } from '@/i18n'
import { mensagemDoErro } from '@/servicos/erros'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { Chip } from '@/ui/Chip'
import { Texto } from '@/ui/Texto'
import { mostrarToast } from '@/ui/Toast'

import { quandoNoAparelho, diaEMesNoAparelho } from '../offline/formatos'
import { useOffline } from '../offline/ProvedorOffline'

export const TEXTO_PRONTO_SEM_INTERNET = paraTraduzir('Pronto para tocar sem internet')

/**
 * "Usar sem internet" do repertório (fatia 2 do modo músico, D71): baixa o repertório e as cifras
 * do encontro para o banco cifrado deste aparelho e diz, em texto e com ícone, se está pronto.
 * Só baixa de novo se a versão mudou (o servidor responde "inalterado"). A letra e a cifra nunca
 * vão a log. Na web nada fica guardado, e o cartão diz isso em vez de oferecer um botão que não
 * funciona.
 */
export function UsoSemInternet({ eventoId }: { eventoId: string }) {
  const { t, idioma } = useIdioma()
  const offline = useOffline()
  const guardado = offline.repertorios.find((r) => r.eventoId === eventoId) ?? null
  const baixar = useMutation({
    mutationFn: () => offline.baixarRepertorio(eventoId),
    // Baixar exige rede de verdade: sem ela o pedido falha e o cartão explica.
    networkMode: 'always',
    onSuccess: (resultado) =>
      mostrarToast({
        texto:
          resultado === 'faltam_pdfs'
            ? t('As cifras chegaram, mas falta baixar algum PDF. Toque em "Baixar o que falta".')
            : resultado === 'em_dia'
              ? t('Já está na versão mais nova. Abre sem internet.')
              : resultado === 'atualizado'
                ? t('Repertório atualizado neste aparelho.')
                : t('Pronto para tocar sem internet.'),
      }),
  })
  const remover = useMutation({
    mutationFn: () => offline.removerRepertorio(eventoId),
    networkMode: 'always',
    onSuccess: () => mostrarToast({ texto: t('O repertório saiu deste aparelho.') }),
  })

  if (!offline.disponivel) {
    return (
      <Cartao sobrancelha={t('Usar sem internet')}>
        <Texto variante="corpo" cor="textoSuave">
          {t('No navegador, nada fica guardado. Para tocar sem internet, use o app no celular.')}
        </Texto>
      </Cartao>
    )
  }

  const erro = baixar.error ?? remover.error
  // D76: com PDF no repertório, "pronto" só vale quando todos já estão neste aparelho.
  const faltam = guardado ? guardado.pdfs - guardado.pdfsBaixados : 0
  const pronto = guardado !== null && faltam <= 0
  return (
    <Cartao
      sobrancelha={t('Usar sem internet')}
      extra={
        pronto ? (
          <Chip situacao="aceitou" texto={t('Baixado')} />
        ) : guardado ? (
          <Chip tom="alerta" texto={t('Falta baixar')} icone="relogio" />
        ) : undefined
      }
    >
      {guardado ? (
        <View style={{ gap: ESPACO.e4 }}>
          <Texto variante="tituloItem">
            {pronto
              ? t(TEXTO_PRONTO_SEM_INTERNET)
              : t('Quase pronto: falta {{n}} PDF', {
                  n: faltam,
                  plural: 'Quase pronto: faltam {{n}} PDFs',
                })}
          </Texto>
          <Texto variante="apoio">
            {t('Baixado em {{quando}}. Vale até {{dia}}.', {
              quando: quandoNoAparelho(guardado.baixadoEm, idioma),
              dia: diaEMesNoAparelho(offline.validoAte ?? guardado.validoAte),
            })}
          </Texto>
          {pronto && guardado.pdfs > 0 ? (
            <Texto variante="apoio">
              {t('Inclui {{n}} PDF, que também abre sem internet.', {
                n: guardado.pdfs,
                plural: 'Inclui {{n}} PDFs, que também abrem sem internet.',
              })}
            </Texto>
          ) : null}
          {!pronto ? (
            <Texto variante="apoio">
              {t(
                'As cifras em texto já abrem sem internet, mas o PDF ainda não está neste aparelho. Conecte-se e toque em "Baixar o que falta".',
              )}
            </Texto>
          ) : null}
          <Texto variante="apoio">
            {t('Fica guardado cifrado neste aparelho e sai quando você sai da comunidade.')}
          </Texto>
        </View>
      ) : (
        <Texto variante="corpo" cor="textoSuave">
          {t(
            'Baixe as músicas e as cifras do encontro com Wi-Fi. Elas abrem aqui e no Modo palco mesmo sem internet, e ficam guardadas cifradas neste aparelho. Os PDFs das músicas vão junto.',
          )}
        </Texto>
      )}
      {erro ? (
        <Aviso tipo="erro" titulo={t('Não deu certo')} anunciar>
          {mensagemDoErro(erro)}
        </Aviso>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: ESPACO.e8 }}>
        <Botao
          titulo={
            !guardado
              ? t('Deixar pronto sem internet')
              : pronto
                ? t('Atualizar agora')
                : t('Baixar o que falta')
          }
          icone={guardado ? 'sincronizar' : 'baixar'}
          variante="secundario"
          tamanho="medio"
          carregando={baixar.isPending}
          desabilitado={!offline.online}
          motivo={t('Baixar exige conexão com a internet.')}
          aoPressionar={() => baixar.mutate()}
        />
        {guardado ? (
          <Botao
            titulo={t('Tirar do aparelho')}
            variante="secundario"
            tamanho="medio"
            carregando={remover.isPending}
            aoPressionar={() => remover.mutate()}
          />
        ) : null}
      </View>
    </Cartao>
  )
}
