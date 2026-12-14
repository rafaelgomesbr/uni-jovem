import type { ExpoConfig } from 'expo/config'

import { NOME_DO_APP } from '../../packages/dominio/src/produto.ts'

/**
 * Configuração do app (substitui o `app.json` do modelo).
 *
 * Um binário por ambiente, escolhido pelo perfil do EAS (`EAS_BUILD_PROFILE`)
 * ou por `UJ_VARIANTE` fora do EAS. Cada ambiente tem identificador próprio,
 * então homologação e produção convivem no mesmo aparelho e nunca trocam
 * dados, chaves de push ou sessão (P5, D21, D22).
 */

type Variante = 'desenvolvimento' | 'homologacao' | 'producao'

/**
 * google-services.json do Firebase (push do Android): fora do git, só na máquina de build.
 * O build liga com UJ_COM_FIREBASE=sim quando o arquivo está em credentials/android/.
 */
const COM_FIREBASE = process.env['UJ_COM_FIREBASE'] === 'sim'

function varianteAtual(): Variante {
  const bruta = process.env['UJ_VARIANTE'] ?? process.env['EAS_BUILD_PROFILE'] ?? 'desenvolvimento'
  if (bruta === 'producao' || bruta === 'homologacao') return bruta
  return 'desenvolvimento'
}

const VARIANTE = varianteAtual()

/**
 * O nome vem da constante única (D5), a mesma do app e da API. Importada pelo
 * caminho do arquivo: a configuração roda no Node na hora do build, fora do
 * Metro, e o `produto.ts` não importa nada.
 */
const NOME = NOME_DO_APP

const IDENTIFICADOR: Record<Variante, string> = {
  producao: 'com.solerte.unijovem',
  homologacao: 'com.solerte.unijovem.hml',
  desenvolvimento: 'com.solerte.unijovem.hml',
}

const NOME_NO_APARELHO: Record<Variante, string> = {
  producao: NOME,
  homologacao: `${NOME} HML`,
  desenvolvimento: `${NOME} Dev`,
}

/** Domínio dos links universais por ambiente (`.well-known` servido pela API). */
const DOMINIO: Record<Variante, string> = {
  producao: 'blesseven.com.br',
  homologacao: 'unijovem-hml.solerte.com.br',
  desenvolvimento: 'unijovem-hml.solerte.com.br',
}

/**
 * Endereço de antes do domínio próprio (D125). Continua abrindo o app: há convite, QR de parede e
 * e-mail já entregues com ele. Só sai daqui quando o servidor deixar de atendê-lo.
 */
const DOMINIOS_ANTIGOS: Record<Variante, readonly string[]> = {
  producao: ['unijovem.solerte.com.br'],
  homologacao: [],
  desenvolvimento: [],
}

const DOMINIOS = [DOMINIO[VARIANTE], ...DOMINIOS_ANTIGOS[VARIANTE]]

/**
 * Idiomas dos textos do sistema no aparelho (D102, F25-E02): os mesmos do app. O iOS mostra os
 * textos de permissão no idioma do CELULAR (não no escolhido dentro do app): é o sistema que abre
 * o aviso, a partir do `InfoPlist.strings` de cada idioma que o Expo gera de `locales`.
 */
const IDIOMAS_DO_SISTEMA = ['pt-BR', 'en', 'es'] as const

type IdiomaDoSistema = (typeof IDIOMAS_DO_SISTEMA)[number]

/**
 * Textos de permissão num lugar só, nos três idiomas. Dizem o que o app faz com a permissão,
 * sem promessa vaga (a Apple recusa "para melhorar sua experiência"). Galeria (D33): só a imagem
 * escolhida chega ao app; nada mais da galeria é lido.
 */
const TEXTOS_DO_SISTEMA: Record<
  IdiomaDoSistema,
  { camera: string; galeria: string; faceId: string }
> = {
  'pt-BR': {
    camera:
      'A câmera lê o QR Code de presença na entrada de um evento e, quando você escolhe, tira a ' +
      'sua foto de perfil ou o logotipo da sua comunidade. Só a foto que você confirmar é ' +
      'enviada, recortada e sem a localização.',
    galeria:
      'A galeria é usada quando você escolhe uma foto de perfil ou o logotipo da sua comunidade. ' +
      'Só a imagem escolhida é enviada, recortada e sem a localização.',
    faceId:
      `O Face ID protege a sua sessão no ${NOME}: com ele ligado, o app só abre a sua conta ` +
      'depois de confirmar que é você. Nenhuma imagem do seu rosto sai do aparelho.',
  },
  en: {
    camera:
      'The camera reads the attendance QR code at the entrance of an event and, when you ' +
      'choose, takes your profile photo or your community logo. Only the photo you confirm is ' +
      'sent, cropped and without the location.',
    galeria:
      'Your photos are used when you choose a profile photo or your community logo. Only the ' +
      'chosen image is sent, cropped and without the location.',
    faceId:
      `Face ID protects your ${NOME} session: when it is on, the app only opens your account ` +
      'after confirming it is you. No image of your face leaves the device.',
  },
  es: {
    camera:
      'La cámara lee el código QR de asistencia en la entrada de un evento y, cuando tú lo ' +
      'eliges, toma tu foto de perfil o el logotipo de tu comunidad. Solo se envía la foto que ' +
      'confirmes, recortada y sin la ubicación.',
    galeria:
      'La galería se usa cuando eliges una foto de perfil o el logotipo de tu comunidad. Solo se ' +
      'envía la imagen elegida, recortada y sin la ubicación.',
    faceId:
      `Face ID protege tu sesión en ${NOME}: cuando está activado, la app solo abre tu cuenta ` +
      'después de confirmar que eres tú. Ninguna imagen de tu rostro sale del dispositivo.',
  },
}

/** Os textos em português são também os do `Info.plist` (o idioma de desenvolvimento). */
const TEXTO_CAMERA = TEXTOS_DO_SISTEMA['pt-BR'].camera
const TEXTO_GALERIA = TEXTOS_DO_SISTEMA['pt-BR'].galeria
const TEXTO_FACE_ID = TEXTOS_DO_SISTEMA['pt-BR'].faceId

/**
 * `locales` do Expo: um `InfoPlist.strings` por idioma no iOS. O nome do app é o mesmo nos três
 * (D5) e fica no `Info.plist`. No Android, o aviso de permissão é do próprio sistema (sem texto
 * do app), então não há o que traduzir ali.
 */
const LOCALES: NonNullable<ExpoConfig['locales']> = Object.fromEntries(
  IDIOMAS_DO_SISTEMA.map((idioma) => [
    idioma,
    {
      ios: {
        NSCameraUsageDescription: TEXTOS_DO_SISTEMA[idioma].camera,
        NSPhotoLibraryUsageDescription: TEXTOS_DO_SISTEMA[idioma].galeria,
        NSFaceIDUsageDescription: TEXTOS_DO_SISTEMA[idioma].faceId,
      },
    },
  ]),
)

/**
 * Entrar com Google no celular devolve a pessoa ao app por um esquema de URL:
 * no iOS, o reverso do cliente iOS ("com.googleusercontent.apps.<id>"); no
 * Android, o pacote do app (padrão do expo-auth-session). Só entram quando o
 * ID de cliente existe no ambiente do build.
 */
const CLIENTE_GOOGLE_IOS = process.env['EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID']
const CLIENTE_GOOGLE_ANDROID = process.env['EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID']
const ESQUEMA = VARIANTE === 'producao' ? 'unijovem' : 'unijovem-hml'
const ESQUEMAS = [
  ESQUEMA,
  ...(CLIENTE_GOOGLE_IOS ? [CLIENTE_GOOGLE_IOS.split('.').reverse().join('.')] : []),
  ...(CLIENTE_GOOGLE_ANDROID ? [IDENTIFICADOR[VARIANTE]] : []),
]

/**
 * Widgets da tela de início (D144, protótipo `amanhecer-c`, "Fora do app"). O desenho de cada um
 * mora em `src/funcionalidades/widgets/<Nome>.ios.tsx` e `.android.tsx`; o `name` tem de ser igual
 * ao do `createWidget`. O nome e a descrição aparecem na galeria de widgets do celular. No iPhone, o
 * "Próximo encontro" também vai para a tela bloqueada (uma linha, ou três).
 */
const PASTA_DOS_WIDGETS = 'src/funcionalidades/widgets'
const WIDGETS = [
  {
    name: 'ProximoEncontro',
    displayName: 'Próximo encontro',
    description: 'A sua parte no próximo encontro e, para quem lidera, quem já confirmou.',
    ios: {
      supportedFamilies: ['systemSmall', 'systemMedium', 'accessoryRectangular', 'accessoryInline'],
      initialLayout: `${PASTA_DOS_WIDGETS}/ProximoEncontro.ios.tsx`,
    },
    android: {
      minWidth: 250,
      minHeight: 110,
      targetCellWidth: 4,
      targetCellHeight: 2,
      resizeMode: 'both',
      initialLayout: `${PASTA_DOS_WIDGETS}/ProximoEncontro.android.tsx`,
    },
  },
  {
    name: 'ParaResponder',
    displayName: 'Para responder',
    description: 'A convocação que espera a sua resposta.',
    ios: {
      supportedFamilies: ['systemSmall'],
      initialLayout: `${PASTA_DOS_WIDGETS}/ParaResponder.ios.tsx`,
    },
    android: {
      minWidth: 110,
      minHeight: 110,
      targetCellWidth: 2,
      targetCellHeight: 2,
      resizeMode: 'both',
      initialLayout: `${PASTA_DOS_WIDGETS}/ParaResponder.android.tsx`,
    },
  },
]

/** Versão vista pelas pessoas; o número de build fica com o EAS (`appVersionSource: remote`). */
const VERSAO = '1.0.3'

/** Projeto no EAS (conta `rafaelgmsz`), criado pelo `eas init` em 14/11/2026. Não é segredo. */
const ID_DO_PROJETO_EAS = '70fc7050-14d4-468a-b55a-6e01da3ddbac'

const config: ExpoConfig = {
  name: NOME_NO_APARELHO[VARIANTE],
  slug: 'uni-jovem',
  owner: 'rafaelgmsz',
  version: VERSAO,
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: ESQUEMAS.length > 1 ? ESQUEMAS : ESQUEMA,
  userInterfaceStyle: 'automatic',
  locales: LOCALES,
  ios: {
    bundleIdentifier: IDENTIFICADOR[VARIANTE],
    supportsTablet: false,
    associatedDomains: DOMINIOS.map((dominio) => `applinks:${dominio}`),
    // Entrar com a Apple (diretriz 4.8 da App Store, já que há login social).
    // O App ID precisa da capacidade "Sign in with Apple" no portal da Apple.
    usesAppleSignIn: true,
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSCameraUsageDescription: TEXTO_CAMERA,
      NSPhotoLibraryUsageDescription: TEXTO_GALERIA,
      // Textos do sistema (botões nativos, folhas, permissões, Face ID) nos idiomas do app, pelo
      // idioma do celular (D102); fora deles, português (a região de desenvolvimento).
      CFBundleDevelopmentRegion: 'pt-BR',
      CFBundleLocalizations: [...IDIOMAS_DO_SISTEMA],
    },
  },
  android: {
    package: IDENTIFICADOR[VARIANTE],
    adaptiveIcon: {
      backgroundColor: '#12102A',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    // Push no Android (FCM): o arquivo do Firebase fica fora do git (credentials/ é ignorado).
    // Sem ele o build sai igual, só que sem token de push. Só a produção usa o projeto.
    ...(VARIANTE === 'producao' && COM_FIREBASE
      ? { googleServicesFile: './credentials/android/google-services.json' }
      : {}),
    permissions: ['android.permission.CAMERA'],
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.SYSTEM_ALERT_WINDOW',
      // Sem anúncios nem alarmes exatos: as lojas cobram justificativa para estes.
      'com.google.android.gms.permission.AD_ID',
      'android.permission.USE_EXACT_ALARM',
      'android.permission.SCHEDULE_EXACT_ALARM',
    ],
    // Dados locais (sessão, banco cifrado) não vão para o backup do Google.
    allowBackup: false,
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: DOMINIOS.flatMap((host) => [
          { scheme: 'https', host, pathPrefix: '/convite' },
          // Link do código da comunidade (`/entrar/<codigo>`, D58), o mesmo do iOS (AASA).
          { scheme: 'https', host, pathPrefix: '/entrar/' },
          { scheme: 'https', host, pathPrefix: '/app' },
        ]),
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
  },
  web: {
    // O leitor de tela da web lê em português (atributo lang do documento); com outro idioma
    // escolhido (D102), o app troca o `lang` da página.
    lang: 'pt-BR',
    output: 'single',
    favicon: './assets/images/favicon.png',
  },
  plugins: [
    ...(CLIENTE_GOOGLE_IOS
      ? [
          [
            '@react-native-google-signin/google-signin',
            { iosUrlScheme: CLIENTE_GOOGLE_IOS.split('.').reverse().join('.') },
          ] as [string, { iosUrlScheme: string }],
        ]
      : []),
    'expo-router',
    // Idioma do aparelho (D102): no iOS, os três idiomas do app (o mesmo CFBundleLocalizations
    // acima). No Android não: a lista ali criaria uma segunda escolha de idioma nos Ajustes do
    // celular (D98, uma escolha só, em Perfil > Idioma) e cortaria recursos de outros idiomas.
    ['expo-localization', { supportedLocales: { ios: [...IDIOMAS_DO_SISTEMA] } }],
    [
      'expo-splash-screen',
      {
        // O fundo da noite do Amanhecer (D119): a abertura emenda na primeira tela sem piscar.
        backgroundColor: '#0F0C26',
        image: './assets/images/splash-icon.png',
        imageWidth: 200,
      },
    ],
    [
      'expo-camera',
      { cameraPermission: TEXTO_CAMERA, microphonePermission: false, recordAudioAndroid: false },
    ],
    // Foto de perfil e logotipo (D33): câmera ou galeria, com o recorte 1:1 do sistema.
    [
      'expo-image-picker',
      {
        photosPermission: TEXTO_GALERIA,
        cameraPermission: TEXTO_CAMERA,
        microphonePermission: false,
      },
    ],
    // Face ID: o cofre da sessão (SecureStore com requireAuthentication) e a
    // confirmação ao ligar (LocalAuthentication) usam o mesmo texto.
    ['expo-secure-store', { faceIDPermission: TEXTO_FACE_ID }],
    ['expo-local-authentication', { faceIDPermission: TEXTO_FACE_ID }],
    'expo-apple-authentication',
    ['expo-sqlite', { useSQLCipher: true }],
    // Versículo local e push nativo (F14). Sem alarme exato (bloqueado acima):
    // o versículo pode chegar com alguns minutos de diferença, sem justificativa à loja.
    [
      'expo-notifications',
      {
        icon: './assets/images/notification-icon.png',
        color: '#B83E1A',
        // Canal dos avisos do servidor (push FCM): sem isso caem em "Diversos".
        defaultChannel: 'avisos',
      },
    ],
    [
      'expo-widgets',
      {
        enableAndroid: true,
        // Um App Group por ambiente: homologação e produção nunca leem o widget uma da outra.
        bundleIdentifier: `${IDENTIFICADOR[VARIANTE]}.widgets`,
        groupIdentifier: `group.${IDENTIFICADOR[VARIANTE]}`,
        widgets: WIDGETS,
      },
    ],
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
    baseUrl: '/app',
  },
  extra: {
    variante: VARIANTE,
    eas: { projectId: ID_DO_PROJETO_EAS },
  },
}

export default config
