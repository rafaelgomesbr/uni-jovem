import { IDIOMAS, NOME_DO_IDIOMA } from '@uj/dominio'

import { useIdioma, type EscolhaDeIdioma } from '@/i18n'
import { FolhaNaTela } from '@/ui/FolhaNaTela'
import { ListaDeOpcoes, type Opcao } from '@/ui/ListaDeOpcoes'

/**
 * O nome da escolha para mostrar: o idioma no próprio idioma ("English", "Español"), que quem
 * não lê o idioma atual ainda reconhece; "Seguir o celular" diz qual é o do celular agora.
 */
export function useNomeDaEscolha(escolha: EscolhaDeIdioma): string {
  const { t, doAparelho } = useIdioma()
  return escolha === 'aparelho'
    ? t('Seguir o celular ({{idioma}})', { idioma: NOME_DO_IDIOMA[doAparelho] })
    : NOME_DO_IDIOMA[escolha]
}

interface PropsDaFolha {
  aberta: boolean
  aoFechar: () => void
  /** A escolha marcada. */
  escolha: EscolhaDeIdioma
  aoEscolher: (escolha: EscolhaDeIdioma) => void
}

/**
 * A escolha do idioma (D102): "Seguir o celular" e os três idiomas, cada um escrito nele mesmo.
 * Tocar já troca o app inteiro e fecha a folha, sem reiniciar nada.
 */
export function FolhaDeIdioma({ aberta, aoFechar, escolha, aoEscolher }: PropsDaFolha) {
  const { t, doAparelho } = useIdioma()
  const opcoes: Opcao<EscolhaDeIdioma>[] = [
    {
      valor: 'aparelho',
      rotulo: t('Seguir o celular'),
      descricao: t('Agora: {{idioma}}', { idioma: NOME_DO_IDIOMA[doAparelho] }),
    },
    ...IDIOMAS.map((idioma) => ({ valor: idioma, rotulo: NOME_DO_IDIOMA[idioma] })),
  ]
  return (
    <FolhaNaTela aberta={aberta} titulo={t('Idioma')} aoFechar={aoFechar}>
      <ListaDeOpcoes
        rotulo={t('Idioma do app')}
        opcoes={opcoes}
        valor={escolha}
        aoMudar={(valor, origem) => {
          aoEscolher(valor)
          if (origem === 'toque') aoFechar()
        }}
      />
    </FolhaNaTela>
  )
}
