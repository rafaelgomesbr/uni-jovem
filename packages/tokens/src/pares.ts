import { CAMADA_DE_TOQUE_DO_ACESSO, MARCA_DO_GOOGLE_ESCURO } from './acesso.ts'
import { comAlfa, comporCamadas, MINIMO } from './contraste.ts'
import {
  CORES_DA_COMUNIDADE,
  INICIAIS_SOBRE_COR,
  MARCA_DA_APPLE,
  MARCA_DO_GOOGLE,
  TEMAS,
  TOAST,
  VIDRO,
  type NomeDoTema,
} from './cores.ts'

/**
 * Um par da tabela de contraste. As camadas vão de baixo para cima, a primeira opaca; cada camada é
 * um token da paleta base (`texto`), da inversa (`inverso.fundo`) ou uma cor pronta (`#...`,
 * `rgba(...)`). A frente também pode ser translúcida (contorno): é composta sobre o resultado.
 */
export interface DefinicaoDePar {
  nome: string
  frente: string
  sobre: readonly string[]
  tipo: keyof typeof MINIMO
}

export interface ParMedido {
  nome: string
  frente: string
  fundo: string
  minimo: number
}

const texto = (nome: string, frente: string, ...sobre: string[]): DefinicaoDePar => ({
  nome,
  frente,
  sobre,
  tipo: 'texto',
})
const desenho = (nome: string, frente: string, ...sobre: string[]): DefinicaoDePar => ({
  nome,
  frente,
  sobre,
  tipo: 'interface',
})

/** Todas as superfícies lisas em que um texto pode estar. */
const SUPERFICIES = ['fundo', 'superficie', 'superficieElevada', 'barraFundo'] as const
/** Cores de texto que precisam ler em qualquer superfície. */
const TEXTOS = ['texto', 'textoSuave', 'destaque', 'sucesso', 'alerta', 'erro', 'info'] as const

function paresDeTexto(): DefinicaoDePar[] {
  return [
    ...SUPERFICIES.flatMap((s) => TEXTOS.map((f) => texto(`${f} sobre ${s}`, f, s))),
    // Acorde da cifra (D82), normal e com "Aumentar contraste".
    ...['fundo', 'superficie'].flatMap((s) =>
      ['acorde', 'acordeContraste'].map((f) => texto(`${f} sobre ${s}`, f, s)),
    ),
    texto('texto sobre campoFundo', 'texto', 'campoFundo'),
    texto('campoExemplo (exemplo) sobre campoFundo', 'campoExemplo', 'campoFundo'),
    texto('destaque ("Mostrar") sobre campoFundo', 'destaque', 'campoFundo'),
    // Toque: o texto continua legível sobre a camada de pressionado.
    texto('texto sobre pressionado na superficie', 'texto', 'superficie', 'pressionado'),
    texto('textoSuave sobre pressionado na superficie', 'textoSuave', 'superficie', 'pressionado'),
  ]
}

/** Etiquetas e avisos: a palavra sobre o fundo do tom, no cartão e direto na tela. */
function paresDeEstado(): DefinicaoDePar[] {
  const tons = [
    ['sucesso', 'sucesso', 'sucessoFundo'],
    ['alerta', 'alerta', 'alertaFundo'],
    ['erro', 'erro', 'erroFundo'],
    ['info', 'info', 'infoFundo'],
    ['quente', 'destaque', 'quenteFundo'],
    ['neutro', 'textoSuave', 'neutroFundo'],
  ] as const
  return tons.flatMap(([nome, frente, fundo]) => [
    texto(`chip ${nome}`, frente, 'superficie', fundo),
    texto(`chip ${nome} sobre o fundo`, frente, 'fundo', fundo),
    texto(`aviso ${nome}`, 'texto', 'superficie', fundo),
    texto(`aviso ${nome} sobre o fundo`, 'texto', 'fundo', fundo),
  ])
}

function paresDosControles(): DefinicaoDePar[] {
  return [
    // Botões cheios.
    texto('sobrePrimaria sobre primaria', 'sobrePrimaria', 'primaria'),
    texto('sobrePrimaria sobre primariaPressionada', 'sobrePrimaria', 'primariaPressionada'),
    texto('sobreErro sobre erroCheio', 'sobreErro', 'erroCheio'),
    // Secundário e botão de ícone, no cartão, na tela e soltos sobre a rolagem.
    texto('texto sobre botaoTonal no cartão', 'texto', 'superficie', 'botaoTonal'),
    texto('texto sobre botaoTonal na tela', 'texto', 'fundo', 'botaoTonal'),
    texto('texto sobre botaoTonalPressionado', 'texto', 'superficie', 'botaoTonalPressionado'),
    texto('texto sobre botaoTonalOpaco', 'texto', 'botaoTonalOpaco'),
    // O escolhido: filtro, segmento e dia.
    texto('sobreSelecao sobre selecao', 'sobreSelecao', 'selecao'),
    texto('segmento inativo: textoSuave sobre o trilho', 'textoSuave', 'superficie', 'tonal'),
    texto('segmento inativo na tela: textoSuave sobre o trilho', 'textoSuave', 'fundo', 'tonal'),
    texto('segmento inativo: textoSuave sobre o trilho opaco', 'textoSuave', 'tonalOpaco'),
    texto('filtro inativo: texto sobre o tonal na tela', 'texto', 'fundo', 'botaoTonal'),
    ...SUPERFICIES.flatMap((s) => [
      desenho(`selecao contra ${s}`, 'selecao', s),
      desenho(`primaria contra ${s}`, 'primaria', s),
      desenho(`foco contra ${s}`, 'foco', s),
      desenho(`campoBorda contra ${s}`, 'campoBorda', s),
    ]),
    // Campo.
    desenho('campoBorda contra campoFundo', 'campoBorda', 'campoFundo'),
    desenho('foco contra campoFundo', 'foco', 'campoFundo'),
    desenho('erro (borda do campo) contra campoFundo', 'erro', 'campoFundo'),
    desenho('sucesso (borda do campo) contra campoFundo', 'sucesso', 'campoFundo'),
    desenho('contorno contra superficie', 'contorno', 'superficie'),
    desenho('contorno contra fundo', 'contorno', 'fundo'),
    // Interruptor, rádio, caixa e progresso.
    desenho('polegar ligado (sobrePrimaria sobre primaria)', 'sobrePrimaria', 'primaria'),
    desenho('rádio marcado na linha marcada', 'primaria', 'superficie', 'pressionado'),
    desenho('progresso: primaria contra o trilho', 'primaria', 'superficie', 'tonal'),
    desenho('progresso: primaria contra o trilho opaco', 'primaria', 'tonalOpaco'),
    // Ladrilho de ícone e aba aberta: tinta sobre cinza.
    desenho('ladrilho: texto sobre botaoTonal', 'texto', 'superficie', 'botaoTonal'),
    texto('aba aberta: texto sobre a pastilha', 'texto', 'barraFundo', 'botaoTonal'),
  ]
}

/** Deslizar, toast, cartão inverso e palco. */
function paresDasPecas(): DefinicaoDePar[] {
  return [
    texto('texto do toast', TOAST.texto, 'toastFundo'),
    texto('contagem do toast', TOAST.textoSuave, 'toastFundo'),
    texto('Desfazer no toast', TOAST.acao, 'toastFundo'),
    texto('texto sobre aceitarFundo', 'texto', 'aceitarFundo'),
    desenho('ícone de aceitar sobre aceitarFundo', 'sucesso', 'aceitarFundo'),
    texto('texto sobre recusarFundo', 'texto', 'recusarFundo'),
    texto('erro sobre recusarFundo', 'erro', 'recusarFundo'),
    texto('inverso: texto', 'inverso.texto', 'inverso.fundo'),
    texto('inverso: textoSuave', 'inverso.textoSuave', 'inverso.fundo'),
    texto('inverso: destaque', 'inverso.destaque', 'inverso.fundo'),
    texto('inverso: chip quente', 'inverso.destaque', 'inverso.fundo', 'inverso.quenteFundo'),
    texto('inverso: botão primário', 'inverso.sobrePrimaria', 'inverso.primaria'),
    desenho('foco contra o inverso', 'inverso.foco', 'inverso.fundo'),
    desenho('ícone de sucesso no inverso (toast)', 'inverso.sucesso', 'inverso.fundo'),
    desenho('ícone de erro no inverso (toast)', 'inverso.erro', 'inverso.fundo'),
    // Modo palco: escuro nos dois temas, com o acorde do tema escuro.
    texto('texto branco sobre o palco', '#FFFFFF', 'palco'),
    texto('acorde sobre o palco', TEMAS.escuro.base.acorde, 'palco'),
    texto('acordeContraste sobre o palco', TEMAS.escuro.base.acordeContraste, 'palco'),
  ]
}

/**
 * Pares da tela de acesso (Entrar, Criar conta e convite). Os botões de marca
 * têm cores fixas: a Apple troca com o tema, o Google escuro só é o secundário
 * do tema escuro, e o Google claro é o secundário do claro e o primário do
 * Android. O texto vai a 4,5:1; o botão e o contorno contra o fundo, a 3:1.
 */
function paresDoAcesso(tema: NomeDoTema): DefinicaoDePar[] {
  const apple = MARCA_DA_APPLE[tema]
  const toqueDaApple =
    tema === 'escuro' ? CAMADA_DE_TOQUE_DO_ACESSO.appleEscuro : CAMADA_DE_TOQUE_DO_ACESSO.appleClaro
  const claro = MARCA_DO_GOOGLE
  const pares = [
    texto('acesso: Apple, texto sobre o botão', apple.texto, apple.fundo),
    texto('acesso: Apple pressionado', apple.texto, apple.fundo, toqueDaApple),
    desenho('acesso: Apple, botão contra o fundo da tela', apple.fundo, 'fundo'),
    texto('acesso: Google claro, texto sobre o botão', claro.texto, claro.fundo),
    texto(
      'acesso: Google claro pressionado',
      claro.texto,
      claro.fundo,
      CAMADA_DE_TOQUE_DO_ACESSO.googleClaro,
    ),
    desenho('acesso: Google claro, contorno contra o fundo da tela', claro.borda, 'fundo'),
  ]
  if (tema === 'claro') return pares
  const escuro = MARCA_DO_GOOGLE_ESCURO
  return [
    ...pares,
    // No Android o Google claro é o primário: no escuro, o fundo branco já separa o botão.
    desenho('acesso: Google claro, botão contra o fundo da tela', claro.fundo, 'fundo'),
    texto('acesso: Google escuro, texto sobre o botão', escuro.texto, escuro.fundo),
    texto(
      'acesso: Google escuro pressionado',
      escuro.texto,
      escuro.fundo,
      CAMADA_DE_TOQUE_DO_ACESSO.googleEscuro,
    ),
    desenho('acesso: Google escuro, contorno contra o fundo da tela', escuro.borda, 'fundo'),
  ]
}

/**
 * O que passa por baixo do vidro e do cartão de leitura (D119). O pior caso de cada lugar é medido
 * sem contar com o desfoque, que só suaviza: o topo e o meio do céu, a aurora no miolo e o disco do
 * sol, que só fica atrás do cartão de destaque.
 */
function paresDoCeu(tema: NomeDoTema): DefinicaoDePar[] {
  const { base } = TEMAS[tema]
  const ceus = [
    ['topo do céu', ['ceuTopo']],
    ['meio do céu', ['ceuMeio']],
    ['luz violeta', ['ceuMeio', comAlfa(base.brilhoVioleta, 0.8)]],
    // Fora do Início a aurora fica no alto, a 75%, e as listas começam abaixo do miolo dela.
    ['borda da aurora', ['ceuTopo', comAlfa(base.brilhoAurora, 0.3)]],
  ] as const
  const aurora = ['ceuTopo', base.brilhoAurora] as const
  const sol = [base.solMeio] as const
  const vidro = ['vidroTinta', 'vidroTopo'] as const
  const barra = VIDRO.barra[tema]
  const folha = VIDRO.folha[tema]
  return [
    ...ceus.flatMap(([nome, camadas]) => [
      texto(`D119: texto no ${nome}`, 'texto', ...camadas),
      texto(`D119: textoSuave no ${nome}`, 'textoSuave', ...camadas),
      ...TEXTOS.map((f) =>
        texto(`D119: ${f} no cartão quieto sobre ${nome}`, f, ...camadas, 'quieto'),
      ),
      ...TEXTOS.map((f) => texto(`D119: ${f} no vidro sobre ${nome}`, f, ...camadas, ...vidro)),
      texto(
        `D119: botão secundário no vidro sobre ${nome}`,
        'texto',
        ...camadas,
        ...vidro,
        'botaoTonal',
      ),
      texto(`D119: o escolhido na gota sobre ${nome}`, 'texto', ...camadas, ...vidro, 'lente'),
    ]),
    texto('D119: saudação sobre a aurora', 'texto', ...aurora),
    texto('D119: título no vidro sobre a aurora', 'texto', ...aurora, ...vidro),
    texto('D119: quando no vidro sobre a aurora', 'quando', ...aurora, ...vidro),
    texto('D119: texto no vidro sobre o sol', 'texto', ...sol, ...vidro),
    texto('D119: texto na barra sobre o cartão', 'texto', 'superficie', barra),
    texto('D119: textoSuave na barra sobre o cartão', 'textoSuave', 'superficie', barra),
    texto('D119: textoSuave na barra sobre o botão coral', 'textoSuave', 'primaria', barra),
    texto('D119: textoSuave na folha', 'textoSuave', 'fundo', folha),
    texto('D119: texto na folha sobre o cartão', 'texto', 'superficie', folha),
    // O botão Novo (D126): o "Novo" escrito no disco do sol, nas três cores do degradê.
    texto('D126: Novo no topo do sol', 'textoSobreOSol', 'solTopo'),
    texto('D126: Novo no meio do sol', 'textoSobreOSol', 'solMeio'),
    texto('D126: Novo na base do sol', 'textoSobreOSol', 'solBase'),
    desenho('D126: sol aceso da aba aberta na barra', 'solDoIcone', 'superficie', barra),
    // Botão principal em degradê: as duas pontas.
    texto('D119: sobrePrimaria no topo do botão', 'sobrePrimaria', 'primariaTopo'),
    texto('D119: sobrePrimaria na base do botão', 'sobrePrimaria', 'primariaBase'),
    desenho('D119: ponto do dia na faixa', 'primaria', 'ceuMeio', ...vidro),
  ]
}

function definicoesDoTema(tema: NomeDoTema): readonly DefinicaoDePar[] {
  return [
    ...paresDoCeu(tema),
    ...paresDeTexto(),
    ...paresDeEstado(),
    ...paresDosControles(),
    ...paresDasPecas(),
    ...paresDoAcesso(tema),
    ...CORES_DA_COMUNIDADE.map((c) =>
      texto(`iniciais sobre ${c.rotulo}`, INICIAIS_SOBRE_COR, c.valor),
    ),
  ]
}

/** Resolve um nome de camada para a cor do tema. */
function resolver(tema: NomeDoTema, camada: string): string {
  if (camada.startsWith('#') || camada.startsWith('rgba')) return camada
  const { base, inverso } = TEMAS[tema]
  const [paleta, chave] = camada.startsWith('inverso.')
    ? [inverso, camada.slice('inverso.'.length)]
    : [base, camada]
  const cor = (paleta as unknown as Record<string, string | undefined>)[chave]
  if (!cor) throw new Error(`token inexistente: ${camada}`)
  return cor
}

/** Os pares obrigatórios de um tema, já compostos (frente e fundo opacos). */
export function paresObrigatorios(tema: NomeDoTema): ParMedido[] {
  return definicoesDoTema(tema).map((par) => {
    const fundo = comporCamadas(par.sobre.map((c) => resolver(tema, c)))
    const frente = comporCamadas([fundo, resolver(tema, par.frente)])
    return { nome: par.nome, frente, fundo, minimo: MINIMO[par.tipo] }
  })
}
