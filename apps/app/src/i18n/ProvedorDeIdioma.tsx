/**
 * Idioma do app (D102). Mapa de estado: a escolha da pessoa é ESTADO DO SERVIDOR
 * (`conta.idioma`, de `GET /api/v1/eu`, no React Query); a escolha deste aparelho (para as telas
 * de entrada, sem sessão) é preferência local; o idioma do celular vem do sistema. O que vale é
 * derivado na renderização, sem estado copiado: conta, senão a escolha do aparelho, senão o
 * celular, senão português. Os efeitos só leem o aparelho e avisam o código fora do React.
 */
import { ehIdioma, IDIOMA_PADRAO, idiomaDasPreferencias, type Idioma } from '@uj/dominio'
import { useLocales } from 'expo-localization'
import { createContext, use, useEffect, useState, type ReactNode } from 'react'
import { Platform } from 'react-native'

import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'

import { localDoIntl } from './formatos'
import { definirIdiomaAtivo } from './idiomaAtivo'
import { tradutorPara, type Traduzir } from './traduzir'

/** Um idioma do app, ou "seguir o celular". */
export type EscolhaDeIdioma = Idioma | 'aparelho'

/** Onde a escolha deste aparelho fica guardada (não é segredo nem dado pessoal). */
export const CHAVE_DO_IDIOMA = 'uj.idioma'

export interface ValorDoIdioma {
  /** O idioma que vale agora. */
  idioma: Idioma
  /** O que está escolhido: o da conta, senão o deste aparelho, senão seguir o celular. */
  escolha: EscolhaDeIdioma
  /** O idioma do celular, para "Seguir o celular (agora: Português)". */
  doAparelho: Idioma
  /** A escolha guardada neste aparelho (sem contar a da conta). */
  escolhaDoAparelho: EscolhaDeIdioma
  t: Traduzir
  /** Etiqueta do `Intl` (números e datas pelo sistema). */
  local: string
  /** `false` só enquanto a escolha deste aparelho é lida, na abertura. */
  pronto: boolean
  /** Troca a escolha deste aparelho (a da conta é gravada por `useTrocarIdioma`). */
  escolherNoAparelho(escolha: EscolhaDeIdioma): void
}

/** Fora do provedor (testes de componente solto): português, como sempre foi. */
const PADRAO: ValorDoIdioma = {
  idioma: IDIOMA_PADRAO,
  escolha: 'aparelho',
  doAparelho: IDIOMA_PADRAO,
  escolhaDoAparelho: 'aparelho',
  t: tradutorPara(IDIOMA_PADRAO),
  local: localDoIntl(IDIOMA_PADRAO),
  pronto: true,
  escolherNoAparelho: () => undefined,
}

const ContextoDoIdioma = createContext<ValorDoIdioma>(PADRAO)

interface PropsDoProvedor {
  /** `conta.idioma` da sessão; `null` (segue o celular) ou `undefined` (sem sessão). */
  idiomaDaConta: Idioma | null | undefined
  children: ReactNode
}

export function ProvedorDeIdioma({ idiomaDaConta, children }: PropsDoProvedor) {
  const locais = useLocales()
  // `null` enquanto a escolha deste aparelho é lida.
  const [salva, setSalva] = useState<EscolhaDeIdioma | null>(null)

  // A escolha guardada no aparelho é um sistema externo: lida uma vez, na abertura.
  useEffect(() => {
    let vivo = true
    void lerPreferenciaLocal<string>(CHAVE_DO_IDIOMA).then((valor) => {
      if (vivo) setSalva(ehIdioma(valor) ? valor : 'aparelho')
    })
    return () => {
      vivo = false
    }
  }, [])

  const doAparelho = idiomaDasPreferencias(locais.map((l) => l.languageTag))
  const escolhaDoAparelho = salva ?? 'aparelho'
  const idioma =
    idiomaDaConta ?? (escolhaDoAparelho === 'aparelho' ? doAparelho : escolhaDoAparelho)

  // O cliente da API, os erros e os avisos do sistema leem o idioma fora da árvore do React; na
  // web, o `lang` da página faz o leitor de tela pronunciar no idioma certo.
  useEffect(() => {
    definirIdiomaAtivo(idioma)
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.lang = idioma
    }
  }, [idioma])

  const valor: ValorDoIdioma = {
    idioma,
    escolha: idiomaDaConta ?? escolhaDoAparelho,
    doAparelho,
    escolhaDoAparelho,
    t: tradutorPara(idioma),
    local: localDoIntl(idioma),
    pronto: salva !== null,
    escolherNoAparelho(escolha) {
      setSalva(escolha)
      void gravarPreferenciaLocal(CHAVE_DO_IDIOMA, escolha)
    },
  }

  return <ContextoDoIdioma value={valor}>{children}</ContextoDoIdioma>
}

/**
 * O idioma da tela: `const { t, idioma } = useIdioma()`. Passe o `idioma` aos helpers de data
 * (`formatarQuando(iso, fuso, idioma)`): o React Compiler guarda o resultado pelos argumentos, e
 * sem o idioma neles a data ficaria no idioma antigo depois da troca.
 */
export function useIdioma(): ValorDoIdioma {
  return use(ContextoDoIdioma)
}
