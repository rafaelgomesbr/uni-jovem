/**
 * Cores do Blesseven, direção "Amanhecer" (D119, `docs/design/amanhecer`, aprovada pelo dono em
 * 11/12/2026). As telas usam só os nomes semânticos.
 *
 * A ideia: o céu fica atrás de tudo e o sol nasce atrás do vidro do próximo encontro, subindo
 * conforme o dia chega. **Vidro só onde há luz atrás** (cartão de destaque, barras, folhas,
 * segmentos); lista de leitura usa o `quieto`, translúcido e sem brilho. **Coral é ação e agora**;
 * lilás é ícone e escolha; texto é branco-lavanda à noite e índigo profundo de manhã.
 *
 * Todo par texto e fundo declarado em `paresObrigatorios` passa AA (teste `contraste.test.ts`); cor
 * nunca é o único sinal (ícone, forma ou texto junto).
 */

export interface Paleta {
  /** Base do céu e cor lisa da tela (a única com "Reduzir transparência"). */
  fundo: string
  /** Topo e meio do degradê do céu (`fundo` é a base). */
  ceuTopo: string
  ceuMeio: string
  /** Luz violeta da noite, à esquerda. */
  brilhoVioleta: string
  /** Aurora: coral no miolo e rosa na borda. */
  brilhoAurora: string
  brilhoRosa: string
  /** O disco do sol, de cima para baixo. */
  solTopo: string
  solMeio: string
  solBase: string
  /** O sol aceso dentro do ícone da aba aberta e os raios do botão Novo (D126). */
  solDoIcone: string
  /** Texto escrito sobre o disco do sol (o "Novo" da barra). */
  textoSobreOSol: string
  /** Vidro: degradê claro (165 graus) sobre a tinta, por cima do desfoque. */
  vidroTopo: string
  vidroBase: string
  vidroTinta: string
  /** Fio de luz na borda do vidro: forte no canto de cima, quase nada no resto. */
  vidroLuz: string
  vidroLuzFraca: string
  /** Cartão de leitura: translúcido, sem brilho e sem desfoque. */
  quieto: string
  /** `quieto` composto sobre o fundo: o cartão com "Reduzir transparência" ou "Aumentar contraste". */
  superficie: string
  /** Contorno decorativo de quem não é cartão (célula, quadro). */
  superficieBorda: string
  /** Folha, diálogo e menu, opacos. */
  superficieElevada: string
  /** Barra de abas, barra de ação e cabeçalho, opacos (Android e "Reduzir transparência"). */
  barraFundo: string
  /** A gota que marca o escolhido na barra, nos segmentos e na semana. */
  lente: string
  /** Quando é o encontro ("Amanhã, às 16:00"), dentro do vidro do destaque. */
  quando: string
  /** Caixa do campo: opaca, igual dentro e fora do cartão. Quem a desenha é a borda. */
  campoFundo: string
  /** Borda do campo (3:1 contra o cartão, a folha, o fundo e o próprio fundo do campo). */
  campoBorda: string
  /** Texto de exemplo do campo (placeholder): mais apagado que o valor, 4,5:1 sobre `campoFundo`. */
  campoExemplo: string
  /** Fundo do campo desabilitado (sem borda). */
  campoDesabilitado: string
  texto: string
  /** Meta, ajuda, rótulo de grupo, aba inativa. */
  textoSuave: string
  /** O coral em forma de texto ou ícone: link, botão terciário, "hoje", "ao vivo". */
  destaque: string
  /**
   * Acorde na cifra (D82): outra cor que a da letra, âmbar no escuro e marrom-âmbar no claro.
   * Sempre junto de peso forte e de linha própria acima da sílaba: a cor nunca é o único sinal.
   */
  acorde: string
  /** Acorde com "Aumentar contraste": mais claro no escuro, mais escuro no claro. */
  acordeContraste: string
  /** Botão primário (cor lisa), check, interruptor ligado, hoje. */
  primaria: string
  primariaPressionada: string
  /** Degradê do botão primário, de cima para baixo. */
  primariaTopo: string
  primariaBase: string
  sobrePrimaria: string
  /** O escolhido que precisa de cor cheia (filtro, dia do calendário): lilás, nunca coral. */
  selecao: string
  sobreSelecao: string
  /** Contorno de elementos de interface que ainda têm borda (3:1). */
  contorno: string
  /** Fundo do botão secundário e do botão de ícone: véu claro à noite, violeta de manhã. */
  botaoTonal: string
  /** Botão secundário pressionado ou com o ponteiro em cima. */
  botaoTonalPressionado: string
  /** `botaoTonal` quando o fundo precisa ser opaco (botão solto sobre a rolagem). */
  botaoTonalOpaco: string
  /** Trilho de progresso e quadro dentro do cartão. */
  tonal: string
  /** Tonal com "Reduzir transparência". */
  tonalOpaco: string
  /** Contorno de controle desabilitado e divisória entre grupos de filtro. */
  tonalBorda: string
  /** Camada de toque em linhas e cartões. */
  pressionado: string
  /** Linha entre itens de lista e na borda das barras (decorativa). */
  separador: string
  esqueleto: string
  /** Atrás de diálogos e folhas. */
  veu: string
  /** Escurece a tela em volta do alvo no passeio do primeiro acesso. */
  veuDoPasseio: string
  sucesso: string
  sucessoFundo: string
  alerta: string
  alertaFundo: string
  /** Carmim, longe do coral: erro e ação principal nunca se confundem. */
  erro: string
  erroFundo: string
  /** Botão destrutivo cheio. */
  erroCheio: string
  sobreErro: string
  /** Lilás: ícone das linhas, "Novo" e informação. */
  info: string
  infoFundo: string
  /** Fundo do que é "agora" (chip "Ao vivo", etapa em curso) e do terciário pressionado. */
  quenteFundo: string
  /** Chip neutro ("Rascunho", "Anônima"). */
  neutroFundo: string
  /** Anel de foco: coral em tudo. */
  foco: string
  /** Halo de 4 pt ao redor do anel de foco do campo e do botão. */
  focoHalo: string
  /** Fundos revelados ao deslizar uma convocação (sempre com a palavra e o ícone). */
  aceitarFundo: string
  recusarFundo: string
  /** Toast: índigo nos dois temas, com texto claro. */
  toastFundo: string
  /** Fundo do Modo palco: escuro nos dois temas. */
  palco: string
}

export type NomeDoTema = 'escuro' | 'claro'

/** Noite. */
export const ESCURO: Paleta = {
  fundo: '#0F0C26',
  ceuTopo: '#1D1650',
  ceuMeio: '#130F31',
  brilhoVioleta: 'rgba(116,96,255,0.50)',
  brilhoAurora: 'rgba(255,112,92,0.62)',
  brilhoRosa: 'rgba(196,74,150,0.34)',
  solTopo: '#FFE7B8',
  solMeio: '#FFAE78',
  solBase: '#FF7B5E',
  solDoIcone: '#FFAE78',
  textoSobreOSol: '#3A1408',
  vidroTopo: 'rgba(255,255,255,0.13)',
  vidroBase: 'rgba(255,255,255,0.05)',
  vidroTinta: 'rgba(30,24,78,0.62)',
  vidroLuz: 'rgba(255,255,255,0.50)',
  vidroLuzFraca: 'rgba(255,255,255,0.05)',
  quieto: 'rgba(150,138,255,0.10)',
  superficie: '#1D193C',
  superficieBorda: 'rgba(255,255,255,0.12)',
  superficieElevada: '#221B52',
  barraFundo: '#221C4E',
  lente: 'rgba(255,255,255,0.15)',
  quando: '#FFD3C4',
  campoFundo: '#2E2956',
  campoBorda: '#A099CC',
  campoExemplo: '#ABA4D3',
  campoDesabilitado: 'rgba(255,255,255,0.04)',
  texto: '#F7F4FF',
  textoSuave: '#C8C2EA',
  destaque: '#FFB59E',
  acorde: '#FFD27A',
  acordeContraste: '#FFE08A',
  primaria: '#FF8B6A',
  primariaPressionada: '#F3724F',
  primariaTopo: '#FF9272',
  primariaBase: '#FF7F5F',
  sobrePrimaria: '#2A0E08',
  selecao: '#BDB2FF',
  sobreSelecao: '#1D1650',
  contorno: 'rgba(255,255,255,0.40)',
  botaoTonal: 'rgba(255,255,255,0.11)',
  botaoTonalPressionado: 'rgba(255,255,255,0.19)',
  botaoTonalOpaco: '#37325F',
  tonal: 'rgba(255,255,255,0.08)',
  tonalOpaco: '#2E2956',
  tonalBorda: 'rgba(255,255,255,0.18)',
  pressionado: 'rgba(255,255,255,0.08)',
  separador: 'rgba(255,255,255,0.09)',
  esqueleto: 'rgba(150,138,255,0.14)',
  veu: 'rgba(8,5,28,0.45)',
  veuDoPasseio: 'rgba(8,5,28,0.68)',
  sucesso: '#86E5B8',
  sucessoFundo: 'rgba(134,229,184,0.18)',
  alerta: '#FFD27A',
  alertaFundo: 'rgba(255,210,122,0.15)',
  erro: '#FF9DAE',
  erroFundo: 'rgba(255,157,174,0.16)',
  erroCheio: '#FF9DAE',
  sobreErro: '#2B0710',
  info: '#BDB2FF',
  infoFundo: 'rgba(189,178,255,0.16)',
  quenteFundo: 'rgba(255,146,114,0.17)',
  neutroFundo: 'rgba(255,255,255,0.11)',
  foco: '#FF9272',
  focoHalo: 'rgba(255,146,114,0.24)',
  aceitarFundo: '#17513B',
  recusarFundo: '#4A2B4B',
  toastFundo: '#2C2566',
  palco: '#07061A',
}

/** Manhã. */
export const CLARO: Paleta = {
  fundo: '#F7F4FF',
  ceuTopo: '#DCD4FF',
  ceuMeio: '#F1ECFF',
  brilhoVioleta: 'rgba(140,120,255,0.50)',
  brilhoAurora: 'rgba(255,146,112,0.62)',
  brilhoRosa: 'rgba(255,160,190,0.34)',
  solTopo: '#FFE2A6',
  solMeio: '#FFB27C',
  solBase: '#FF8A66',
  solDoIcone: '#D4521F',
  textoSobreOSol: '#3A1408',
  vidroTopo: 'rgba(255,255,255,0.78)',
  vidroBase: 'rgba(255,255,255,0.50)',
  vidroTinta: 'rgba(255,255,255,0.30)',
  vidroLuz: 'rgba(255,255,255,1)',
  vidroLuzFraca: 'rgba(255,255,255,0.35)',
  quieto: 'rgba(255,255,255,0.78)',
  superficie: '#FFFFFF',
  superficieBorda: 'rgba(60,46,130,0.12)',
  superficieElevada: '#FAF8FF',
  barraFundo: '#FCFBFF',
  lente: 'rgba(255,255,255,0.95)',
  quando: '#A93312',
  campoFundo: '#F0EEFA',
  campoBorda: '#7F7A9D',
  campoExemplo: '#655F8A',
  campoDesabilitado: 'rgba(60,46,130,0.05)',
  texto: '#1C1740',
  textoSuave: '#544D7C',
  destaque: '#A93312',
  acorde: '#7A4300',
  acordeContraste: '#5A3000',
  primaria: '#C3401C',
  primariaPressionada: '#A33213',
  primariaTopo: '#C9431F',
  primariaBase: '#BC3B18',
  sobrePrimaria: '#FFFFFF',
  selecao: '#4B3DC0',
  sobreSelecao: '#FFFFFF',
  contorno: '#7F7A9D',
  botaoTonal: 'rgba(92,74,190,0.09)',
  botaoTonalPressionado: 'rgba(92,74,190,0.17)',
  botaoTonalOpaco: '#ECE9F8',
  tonal: 'rgba(92,74,190,0.08)',
  tonalOpaco: '#ECE9F8',
  tonalBorda: 'rgba(60,46,130,0.16)',
  pressionado: 'rgba(92,74,190,0.08)',
  separador: 'rgba(60,46,130,0.10)',
  esqueleto: '#E7E2F9',
  veu: 'rgba(50,36,110,0.26)',
  veuDoPasseio: 'rgba(34,24,80,0.56)',
  sucesso: '#116B42',
  sucessoFundo: '#DFF3E8',
  alerta: '#7A4C00',
  alertaFundo: '#FFF0D2',
  erro: '#B01238',
  erroFundo: '#FCE4EA',
  erroCheio: '#B01238',
  sobreErro: '#FFFFFF',
  info: '#4B3DC0',
  infoFundo: '#ECE8FD',
  quenteFundo: '#FFE6DD',
  neutroFundo: '#EEEBFA',
  foco: '#C9431F',
  focoHalo: 'rgba(201,67,31,0.18)',
  aceitarFundo: '#DFF3E8',
  recusarFundo: '#FCE4EA',
  toastFundo: '#2A2266',
  palco: '#07061A',
}

/** Inverso do escuro: a manhã dentro da tela de noite. */
export const INVERSO_DO_ESCURO: Paleta = {
  ...CLARO,
  fundo: '#F7F4FF',
  superficie: '#F7F4FF',
}

/** Inverso do claro: a noite dentro da tela de manhã (toast). */
export const INVERSO_DO_CLARO: Paleta = {
  ...ESCURO,
  fundo: '#2A2266',
  superficie: '#2A2266',
}

/** Paleta base e inversa de cada tema. O inverso se aplica por `ProvedorDeTemaInverso`. */
export const TEMAS: Readonly<Record<NomeDoTema, { base: Paleta; inverso: Paleta }>> = {
  escuro: { base: ESCURO, inverso: INVERSO_DO_ESCURO },
  claro: { base: CLARO, inverso: INVERSO_DO_CLARO },
}

/** Cores que a comunidade pode ter (iniciais e ícone por cima em branco). A primeira é a padrão. */
export const CORES_DA_COMUNIDADE = [
  { valor: '#5B4BDB', rotulo: 'Índigo' },
  { valor: '#C2410C', rotulo: 'Coral' },
  { valor: '#15803D', rotulo: 'Verde' },
  { valor: '#1D4ED8', rotulo: 'Azul' },
  { valor: '#7E22CE', rotulo: 'Roxo' },
  { valor: '#B45309', rotulo: 'Âmbar' },
] as const

/**
 * Botão "Continuar com o Google": cores fixas da marca (não seguem o tema),
 * como pede a diretriz do Google para o botão sobre fundo escuro.
 */
export const MARCA_DO_GOOGLE = {
  fundo: '#FFFFFF',
  texto: '#1F1F1F',
  borda: '#747775',
  pressionado: '#F2F2F2',
  textoInativo: '#767676',
} as const

/**
 * Botão "Continuar com a Apple": preto com texto e logotipo brancos no tema
 * claro, branco com preto no escuro (as duas versões oficiais da marca). Cores
 * fixas, fora da paleta do tema.
 */
export const MARCA_DA_APPLE = {
  claro: { fundo: '#000000', texto: '#FFFFFF', pressionado: '#2A2A2A', textoInativo: '#A0A0A0' },
  escuro: { fundo: '#FFFFFF', texto: '#000000', pressionado: '#E6E6E6', textoInativo: '#6B6B6B' },
} as const

/** Iniciais sobre as cores de comunidade e de pessoa: sempre branco (todas passam 4,5:1). */
export const INICIAIS_SOBRE_COR = '#FFFFFF'

/** Toast: índigo com texto claro nos dois temas. O fundo vem de `Paleta.toastFundo`. */
export const TOAST = {
  texto: '#F7F4FF',
  textoSuave: '#C8C2EA',
  acao: '#FFB59E',
} as const

/**
 * Tinta do vidro das peças que flutuam, por cima do desfoque. `opaco` é o que se vê sem desfoque
 * (Android, navegador antigo) e com "Reduzir transparência" ou "Aumentar contraste".
 */
export const VIDRO = {
  /** Cartão de destaque, segmentos, semana e botões de navegação: só o céu passa por baixo. */
  cartao: { desfoque: 26, saturacao: 1.5 },
  /** Barra de abas, barra de ação e cabeçalho depois de rolar: o conteúdo passa por baixo. */
  barra: {
    desfoque: 22,
    saturacao: 1.8,
    escuro: 'rgba(38,31,88,0.66)',
    claro: 'rgba(255,255,255,0.72)',
  },
  folha: {
    desfoque: 26,
    saturacao: 1.5,
    escuro: 'rgba(34,27,82,0.80)',
    claro: 'rgba(250,248,255,0.90)',
  },
} as const
