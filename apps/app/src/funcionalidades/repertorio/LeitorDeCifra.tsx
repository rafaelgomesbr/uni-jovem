import { CAPOTRASTE_MAXIMO, metadadosDaCifra, prepararCifra } from '@uj/dominio'
import { BORDA, ESPACO, RAIO, RITMO } from '@uj/tokens'
import { useEffect } from 'react'
import { View } from 'react-native'

import { paraTraduzir, useIdioma } from '@/i18n'
import { Aviso } from '@/ui/Aviso'
import { Botao } from '@/ui/Botao'
import { Cartao } from '@/ui/Cartao'
import { usePreferenciasDeAcessibilidade } from '@/ui/acessibilidade'
import { useRolagemDaTela } from '@/ui/Tela'
import { Texto } from '@/ui/Texto'
import { TextoAnunciado } from '@/ui/TextoAnunciado'
import { ProvedorDeSuperficie, useTema } from '@/ui/tema'

import { BotoesDaCasa, BotoesDaLetra, BotoesDoTom } from './ControlesDaCifra'
import { CifraNaTela } from './CifraNaTela'
import {
  FRASE_DO_PASSO_DO_TOM,
  fraseDeComoTocar,
  fraseDoAjustePessoal,
  fraseDoCapotraste,
  tituloDeVoltarAoTom,
  tituloDoTom,
  tomDivergente,
} from './rotulosDaCifra'
import { BarraDaRolagem, CartaoRolarSozinho } from './RolarSozinho'
import { useAjustesDaCifra, type AjustesDaCifra } from './useAjustesDaCifra'
import { useRolagemAutomatica } from './useRolagemAutomatica'

interface Props {
  cifra: string | null
  /** Tom da música na biblioteca. */
  tomOriginal: string | null
  /** Tom do dia, quando a cifra vem de um repertório. */
  tomDoDia?: string | null
  /** Tamanho inicial da letra (sem ele, vale o último que a pessoa escolheu). */
  tamanhoInicial?: number
  /**
   * Ajustes vindos de fora, para o leitor e o Modo palco compartilharem o tom e o capotraste da
   * mesma leitura. Sem eles, o leitor guarda os próprios.
   */
  ajustes?: AjustesDaCifra
  /** A música, para lembrar neste aparelho o ritmo da rolagem dela (D100). */
  musicaId?: string | null
  /** Andamento cadastrado (batidas por minuto): a velocidade de partida da rolagem. */
  andamentoBpm?: number | null
}

const AVISO_DE_TEXTO_LIVRE = paraTraduzir(
  'Esta cifra está em texto livre, então o tom e o capotraste não mudam os acordes. Quem organiza pode converter a cifra na edição da música.',
)

/**
 * Leitor de cifra (D61, visual A em D71, controles e cor dos acordes em D82, tema e rolagem em
 * D100). De cima para baixo: o tom que soa em letra grande (e o capotraste, em palavras), "Descer
 * tom" e "Subir tom", "Voltar ao tom do dia" quando a pessoa mexeu, o capotraste, o tamanho da
 * letra, "Rolar sozinho" e a cifra num cartão do tema do app, com os acordes em outra cor e em
 * negrito sobre a sílaba. Tudo o que se muda aparece na hora, no tom escrito e nos acordes. Os
 * ajustes valem só neste aparelho e nesta leitura: nunca mudam o tom do dia nem a música (o ritmo
 * da rolagem, sim, fica lembrado por música).
 */
export function LeitorDeCifra({
  cifra,
  tomOriginal,
  tomDoDia,
  tamanhoInicial,
  ajustes,
  musicaId = null,
  andamentoBpm = null,
}: Props) {
  const interno = useAjustesDaCifra(tamanhoInicial === undefined ? {} : { tamanhoInicial })
  const a = ajustes ?? interno
  const { t } = useIdioma()
  const { cores } = useTema()
  const { aumentarContraste } = usePreferenciasDeAcessibilidade()
  const telaRola = useRolagemDaTela()
  const rolagem = useRolagemAutomatica({
    musicaId,
    andamentoBpm,
    tamanho: a.leitura.tamanho,
    rolador: telaRola,
  })
  const { rolando, ritmo, parar } = rolagem

  // Enquanto rola, "Parar" e a velocidade ficam no rodapé da tela (o cartão sobe e sai da vista),
  // e tocar em qualquer ponto da tela para a rolagem. A tela é um sistema externo a este leitor.
  useEffect(() => {
    if (!telaRola || !rolando) return
    telaRola.mostrarBarra(<BarraDaRolagem rolagem={rolagem} />)
    const pararDeOuvir = telaRola.aoTocar(parar)
    return () => {
      pararDeOuvir()
      telaRola.mostrarBarra(null)
    }
    // A barra é refeita quando o que ela mostra muda (o ritmo); o resto do objeto é estável.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [telaRola, rolando, ritmo])

  const pedido = { tomOriginal, tomDoDia: tomDoDia ?? null, capotraste: a.capotraste }
  const pronta = prepararCifra(cifra, { ...pedido, ajuste: a.ajuste })
  // O tom para onde "Voltar" leva: o mesmo cálculo, sem o ajuste pessoal.
  const semAjuste = prepararCifra(cifra, { ...pedido, ajuste: 0 })

  if (!cifra || !cifra.trim()) {
    return (
      <Aviso tipo="info" titulo={t('Esta música ainda não tem cifra')}>
        {t('Quem organiza pode cadastrar a cifra na música, na Biblioteca.')}
      </Aviso>
    )
  }

  const titulo = tituloDoTom(pronta, t)
  const comoTocar = fraseDeComoTocar(pronta, a.capotraste, t)
  const divergencia = tomDivergente(tomOriginal, metadadosDaCifra(cifra).tom)
  const temTomDoDia = !!tomDoDia
  const resumoDoCapotraste = [fraseDoCapotraste(a.capotraste, t), comoTocar]
    .filter(Boolean)
    .join('. ')

  return (
    <View style={{ gap: ESPACO.e16 }}>
      {pronta.transpoe ? null : (
        <Aviso tipo="info" titulo={t('Sem transposição')}>
          {t(AVISO_DE_TEXTO_LIVRE)}
        </Aviso>
      )}

      {divergencia ? (
        <Aviso
          tipo="info"
          titulo={t('A cifra está escrita em {{tom}}', { tom: divergencia.daCifra })}
        >
          {t(
            'O cadastro da música diz {{tom}}. A tela segue o tom da cifra. Quem organiza pode acertar o tom na Biblioteca.',
            { tom: divergencia.cadastrado },
          )}
        </Aviso>
      ) : null}

      <Cartao sobrancelha={t('Tom')} opaco intervalo={ESPACO.e12}>
        <TextoAnunciado soMudancas variante="tituloCartao">
          {titulo}
        </TextoAnunciado>

        <BotoesDoTom
          desabilitado={!pronta.transpoe}
          aoDescer={a.descerMeioTom}
          aoSubir={a.subirMeioTom}
        />
        <Texto variante="legenda" cor="textoSuave">
          {t(FRASE_DO_PASSO_DO_TOM)}
        </Texto>

        {a.ajuste !== 0 ? (
          <>
            <Texto variante="legenda" cor="textoSuave">
              {fraseDoAjustePessoal(temTomDoDia, semAjuste.tomQueSoa, t)}
            </Texto>
            <Botao
              titulo={tituloDeVoltarAoTom(temTomDoDia, semAjuste.tomQueSoa, t)}
              variante="terciario"
              alinhado
              aoPressionar={a.voltarAoTomDoDia}
            />
          </>
        ) : null}
      </Cartao>

      <Cartao sobrancelha={t('Capotraste')} opaco intervalo={ESPACO.e12}>
        <View accessible accessibilityLabel={resumoDoCapotraste} style={{ gap: ESPACO.e4 }}>
          <Texto variante="tituloItem">{fraseDoCapotraste(a.capotraste, t)}</Texto>
          {comoTocar ? (
            <Texto variante="meta" cor="textoSuave">
              {comoTocar}
            </Texto>
          ) : null}
        </View>

        <BotoesDaCasa
          desabilitado={!pronta.transpoe}
          noMinimo={a.capotraste === 0}
          noMaximo={a.capotraste >= CAPOTRASTE_MAXIMO}
          aoDescer={a.capoAbaixo}
          aoSubir={a.capoAcima}
        />
      </Cartao>

      <Cartao sobrancelha={t('Tamanho da letra')} opaco>
        <BotoesDaLetra
          noMinimo={a.leitura.noMinimo}
          noMaximo={a.leitura.noMaximo}
          aoMenor={a.leitura.menor}
          aoMaior={a.leitura.maior}
        />
      </Cartao>

      <CartaoRolarSozinho rolagem={rolagem} />

      {/* O cartão da cifra segue o tema do app (D100; antes era sempre escuro, D82): fundo do
          cartão opaco, letra e acorde do tema em vigor, AA medido nos dois (acorde #7A4300 sobre
          #FFFFFF: 7,98; #FFD166 sobre #1F1B44: 11,22). O Modo palco continua escuro. */}
      <ProvedorDeSuperficie superficie="opaca">
        <View
          accessibilityLabel={t('Cifra para tocar')}
          style={{
            backgroundColor: cores.superficie,
            borderRadius: RAIO.cartao,
            borderWidth: aumentarContraste ? BORDA.contraste : BORDA.fina,
            borderColor: aumentarContraste ? cores.texto : cores.superficieBorda,
            padding: RITMO.recuoDoCartao,
          }}
        >
          {pronta.transpoe ? (
            <CifraNaTela linhas={pronta.linhas} tamanho={a.leitura.tamanho} />
          ) : (
            <Texto
              variante="leitura"
              selectable
              style={{ fontSize: a.leitura.tamanho, lineHeight: a.leitura.tamanho * 1.45 }}
            >
              {pronta.texto}
            </Texto>
          )}
        </View>
      </ProvedorDeSuperficie>
    </View>
  )
}
