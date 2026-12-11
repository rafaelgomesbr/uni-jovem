import { QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { useEffect, useState } from 'react'

import { carregarAparencia, useAparenciaPronta } from '@/estado/aparencia'
import { criarClienteDeConsulta, ligarGerentesDoReactQuery } from '@/estado/clienteDeConsulta'
import { ProvedorDeSessao, useSessao } from '@/estado/sessao'
import { useIdioma } from '@/i18n'
import { DialogoDeConfirmacao } from '@/ui/DialogoDeConfirmacao'
import { ErroDeRota } from '@/ui/ErroDeRota'
import { EstilosDaWeb } from '@/ui/EstilosDaWeb'
import { useDestinoDepoisDeEntrar } from '@/funcionalidades/autenticacao/destinoDepoisDeEntrar'
import { AberturaPorConvite } from '@/funcionalidades/convite/AberturaPorConvite'
import { IdiomaDaSessao } from '@/funcionalidades/idioma/IdiomaDaSessao'
import { useOpcoesDaPilha } from '@/funcionalidades/navegacao/opcoesDaPilha'
import { ProvedorOffline } from '@/funcionalidades/offline/ProvedorOffline'
import { AvisoDeFalha } from '@/ui/Falha'
import { ARQUIVOS_DE_FONTE } from '@/ui/fontes'
import { Tela } from '@/ui/Tela'
import { AppQueRecua } from '@/ui/MolduraDaFolha'
import { HospedeiroDeToast } from '@/ui/Toast'
import { useTema } from '@/ui/tema'

// A abertura fica na tela até as fontes carregarem e a sessão salva ser conferida.
void SplashScreen.preventAutoHideAsync()
void carregarAparencia()

/**
 * Limite de erro em toda tela do app (as dos layouts de dentro herdam): um
 * erro de renderização mostra o `ErroDaTela` com "Tentar de novo" no lugar
 * daquela tela, em vez de fechar o app. O `ErrorBoundary` cobre os layouts.
 */
export const unstable_settings = { screenErrorBoundary: ErroDeRota }
export { ErroDeRota as ErrorBoundary }

export default function LayoutRaiz() {
  const [clienteDeConsulta] = useState(criarClienteDeConsulta)
  const [fontesCarregadas, erroDeFonte] = useFonts(ARQUIVOS_DE_FONTE)

  // Liga o React Query à rede e ao primeiro plano do aparelho.
  useEffect(() => ligarGerentesDoReactQuery(), [])

  return (
    <QueryClientProvider client={clienteDeConsulta}>
      <ProvedorDeSessao>
        {/* D102: o idioma da conta, senão o escolhido neste aparelho, senão o do celular. */}
        <IdiomaDaSessao>
          {/* Camada offline (F13): fica acima da navegação para sobreviver à troca de conta. */}
          <ProvedorOffline>
            {/* Sem a fonte, o app segue com a do sistema: melhor que travar na abertura. */}
            <Navegacao fontesProntas={fontesCarregadas || erroDeFonte !== null} />
          </ProvedorOffline>
        </IdiomaDaSessao>
      </ProvedorDeSessao>
    </QueryClientProvider>
  )
}

function Navegacao({ fontesProntas }: { fontesProntas: boolean }) {
  const sessao = useSessao()
  const { cores, escuro } = useTema()
  const { t, pronto: idiomaPronto } = useIdioma()
  const opcoesDaPilha = useOpcoesDaPilha()
  const aparenciaPronta = useAparenciaPronta()
  // A abertura espera o idioma e a aparência escolhidos neste aparelho: a primeira tela já nasce neles.
  const pronto =
    fontesProntas &&
    idiomaPronto &&
    aparenciaPronta &&
    (sessao.pronto || sessao.falhaAoIniciar !== null)
  // A4: o endereço pedido sem sessão (web e link no celular) é o destino depois de entrar.
  useDestinoDepoisDeEntrar(sessao.estado)

  useEffect(() => {
    if (pronto) SplashScreen.hide()
  }, [pronto])

  if (!pronto) return null

  const base = escuro ? DarkTheme : DefaultTheme
  const tema: Theme = {
    ...base,
    colors: {
      primary: cores.primaria,
      background: cores.fundo,
      card: cores.superficie,
      text: cores.texto,
      border: cores.separador,
      notification: cores.primaria,
    },
  }

  if (!sessao.pronto && sessao.falhaAoIniciar) {
    return (
      <ThemeProvider value={tema}>
        <EstilosDaWeb />
        <Tela titulo={t('Não foi possível abrir')}>
          <AvisoDeFalha erro={sessao.falhaAoIniciar} aoTentarDeNovo={sessao.tentarDeNovo} />
        </Tela>
      </ThemeProvider>
    )
  }

  return (
    <ThemeProvider value={tema}>
      <StatusBar style={escuro ? 'light' : 'dark'} />
      <EstilosDaWeb />
      {/* Com uma folha aberta, o app recua atrás dela (D119). */}
      <AppQueRecua>
        <Stack screenOptions={{ ...opcoesDaPilha, headerShown: false }}>
          <Stack.Screen name="(autenticado)" />
          <Stack.Screen name="(publico)" />
          <Stack.Screen name="convite" options={{ title: t('Convite') }} />
          <Stack.Screen name="redefinir-senha" options={{ title: t('Senha nova') }} />
          <Stack.Screen name="primeiro-acesso" options={{ title: t('Primeiro acesso') }} />
          <Stack.Screen name="+not-found" options={{ title: t('Não encontrado') }} />
          <Stack.Screen name="_catalogo" options={{ title: t('Catálogo') }} />
        </Stack>
      </AppQueRecua>
      {/* ADR 0012: o convite guardado no aparelho e o da instalação pelo Google Play. */}
      <AberturaPorConvite estado={sessao.estado} />
      {/* Confirmações da web (no celular, o diálogo é o do sistema). */}
      <DialogoDeConfirmacao />
      {/* Confirmações transitórias (um toast por vez, acima da barra de abas ou de ação). */}
      <HospedeiroDeToast />
    </ThemeProvider>
  )
}
