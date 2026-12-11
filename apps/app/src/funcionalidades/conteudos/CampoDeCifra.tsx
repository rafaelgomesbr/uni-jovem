import { converterParaChordPro, detectarFormato, prepararCifra } from '@uj/dominio'
import { BORDA, ESPACO, RAIO } from '@uj/tokens'
import { useState } from 'react'
import { View } from 'react-native'

import { paraTraduzir, useIdioma } from '@/i18n'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { CaixaDeMarcar } from '@/ui/CaixaDeMarcar'
import { Campo } from '@/ui/Campo'
import { Chip } from '@/ui/Chip'
import { Texto } from '@/ui/Texto'
import { ProvedorDeSuperficie, useTema } from '@/ui/tema'

import { CifraNaTela } from '../repertorio/CifraNaTela'
import { AVISO_DE_DIREITOS, TEXTO_DA_CONFIRMACAO_DE_DIREITOS } from './tipos'

interface Props {
  rotulo: string
  valor: string
  aoMudar: (valor: string) => void
  erro: string | null
  /** A cifra é nova ou mudou: pede a confirmação do aviso de direitos. */
  pedeConfirmacao: boolean
  confirmada: boolean
  aoConfirmar: (confirmada: boolean) => void
  erroDaConfirmacao: string | null
}

const DICA_DE_CHORDPRO = paraTraduzir(
  'Escreva o acorde entre colchetes, colado na sílaba onde ele muda: [G]Sobre a rocha eu [D]firmo. Ou cole a cifra com os acordes sobre a letra e toque em Converter.',
)

/**
 * Campo da cifra da música (D61): a dica do formato ChordPro, o formato
 * reconhecido, "Converter cifra colada" (que troca o texto e deixa a
 * pré-visualização à vista antes de salvar), a pré-visualização e o aviso de
 * direitos autorais com a confirmação que a API exige ao salvar.
 */
export function CampoDeCifra({
  rotulo,
  valor,
  aoMudar,
  erro,
  pedeConfirmacao,
  confirmada,
  aoConfirmar,
  erroDaConfirmacao,
}: Props) {
  const { t } = useIdioma()
  const [previa, setPrevia] = useState(false)
  const [convertidos, setConvertidos] = useState<number | null>(null)
  const texto = valor.trim()
  const formato = detectarFormato(valor)

  function converter() {
    const r = converterParaChordPro(valor)
    aoMudar(r.texto)
    setConvertidos(r.convertido ? r.acordes : 0)
    // A prévia abre sozinha: a pessoa vê o resultado antes de salvar.
    setPrevia(true)
  }

  return (
    <View style={{ gap: ESPACO.e12 }}>
      <Campo
        rotulo={rotulo}
        opcional
        value={valor}
        onChangeText={(novo) => {
          setConvertidos(null)
          aoMudar(novo)
        }}
        erro={erro}
        ajuda={t(DICA_DE_CHORDPRO)}
        multiline
        maxLength={20000}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {texto ? (
        <>
          {formato === 'chordpro' ? (
            <View style={{ flexDirection: 'row' }}>
              <Chip
                texto={t('ChordPro: o tom e o capotraste funcionam')}
                tom="sucesso"
                icone="check"
              />
            </View>
          ) : formato === 'acordes_sobre_letra' ? (
            <Aviso
              tipo="info"
              titulo={t('Parece uma cifra com os acordes sobre a letra')}
              acao={{ titulo: t('Converter cifra colada'), aoPressionar: converter }}
            >
              {t(
                'Convertida para ChordPro, o tom e o capotraste passam a funcionar. Você confere o resultado antes de salvar.',
              )}
            </Aviso>
          ) : (
            <Aviso tipo="alerta" titulo={t('Sem acordes reconhecidos')}>
              {t(
                'Será guardado como texto: o tom e o capotraste não vão mudar os acordes. Para transpor, escreva os acordes entre colchetes.',
              )}
            </Aviso>
          )}
          {convertidos !== null ? (
            <Aviso tipo="sucesso" titulo={t('Convertida')}>
              {convertidos > 0
                ? t('{{n}} acordes foram colocados sobre a letra. Confira a pré-visualização.', {
                    n: convertidos,
                  })
                : t('Nada foi convertido: o texto ficou como estava.')}
            </Aviso>
          ) : null}
          <Botao
            titulo={previa ? t('Esconder a pré-visualização') : t('Ver como vai aparecer')}
            variante="terciario"
            alinhado
            expandido={previa}
            aoPressionar={() => setPrevia((p) => !p)}
          />
          {previa ? <PreVisualizacao texto={valor} /> : null}
          <Aviso tipo="info" titulo={t('Direitos autorais')}>
            {t(AVISO_DE_DIREITOS)}
          </Aviso>
          {pedeConfirmacao ? (
            <CaixaDeMarcar
              rotulo={t(TEXTO_DA_CONFIRMACAO_DE_DIREITOS)}
              marcada={confirmada}
              aoMudar={aoConfirmar}
              erro={erroDaConfirmacao}
            />
          ) : null}
        </>
      ) : null}
    </View>
  )
}

/**
 * A cifra como o leitor vai mostrar: a mesma leitura (`prepararCifra`), então a cifra colada já
 * aparece com os acordes na cor deles, antes mesmo de converter (D100; antes ela aparecia como
 * texto corrido, com os acordes na cor da letra). No tema do app, como o leitor.
 */
function PreVisualizacao({ texto }: { texto: string }) {
  const { t } = useIdioma()
  const { cores } = useTema()
  const pronta = prepararCifra(texto)
  return (
    <ProvedorDeSuperficie superficie="cartao">
      <View
        accessibilityLabel={t('Pré-visualização da cifra')}
        style={{
          backgroundColor: cores.superficie,
          borderRadius: RAIO.cartao,
          borderWidth: BORDA.fina,
          borderColor: cores.superficieBorda,
          padding: ESPACO.e16,
        }}
      >
        {pronta.transpoe ? (
          <CifraNaTela linhas={pronta.linhas} tamanho={18} />
        ) : (
          <Texto variante="leitura" selectable>
            {texto}
          </Texto>
        )}
      </View>
    </ProvedorDeSuperficie>
  )
}
