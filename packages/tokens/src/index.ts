export * from './acesso.ts'
export * from './avatar.ts'
export * from './ceu.ts'
export * from './contraste.ts'
export * from './cores.ts'
export * from './movimento.ts'
export * from './pares.ts'

/**
 * Escala de espaço (seção 2.5), de 2 a 40. As telas usam só os valores de
 * layout (4, 8, 12, 16, 20, 24, 32, 40); os valores finos do mockup (2, 6,
 * 10, 14, 18) ficam dentro dos componentes de `src/ui`. O lint confere.
 */
export const ESPACO = {
  /** Só `src/ui`: ícone e rótulo da aba. */
  e2: 2,
  e4: 4,
  /** Só `src/ui`: padding da pílula, acima do título do destaque, ajuda abaixo do campo. */
  e6: 6,
  e8: 8,
  /** Só `src/ui`: entre botões lado a lado, entre avatar e nome na pílula. */
  e10: 10,
  e12: 12,
  /** Só `src/ui`: abaixo do título do destaque, antes das ações no cartão. */
  e14: 14,
  e16: 16,
  /** Só `src/ui`: padding de cartão. */
  e18: 18,
  e20: 20,
  e24: 24,
  e32: 32,
  e40: 40,
} as const

/** Os valores de `ESPACO` que só os componentes de `src/ui` podem usar. */
export const ESPACOS_INTERNOS = ['e2', 'e6', 'e10', 'e14', 'e18'] as const

/** Grade e ritmo (seção 2.13): os espaços que se repetem em toda tela, com nome de uso. */
export const RITMO = {
  /** Margem lateral de toda tela (M). Na web, o conteúdo tem largura máxima de 720. */
  margemDaTela: ESPACO.e20,
  /** Topo: área segura mais 8. */
  topoDaTela: ESPACO.e8,
  /** Intervalo entre blocos (M). */
  entreSecoes: ESPACO.e16,
  /** Entre dois blocos de campo (rótulo, caixa e apoio): o olho sabe a quem o rótulo pertence (D64). */
  entreCampos: ESPACO.e20,
  /** Antes de um grupo novo (sobrancelha fora de cartão). */
  antesDoGrupo: ESPACO.e24,
  /** Antes de um título de seção (34, como no protótipo aprovado, D119). */
  antesDaSecao: 34,
  /** Entre a linha do alto (pílula ou "Voltar") e o título da tela (D119). */
  acimaDoTitulo: 26,
  /** Recuo interno de todo cartão, linha de lista e aviso: 20 (D119). */
  recuoDoCartao: ESPACO.e20,
  /** Recuo do cartão de vidro do destaque e o céu livre acima dele, onde o sol aparece (D119). */
  recuoDoDestaque: 22,
  acimaDoDestaque: 78,
  /** Entre a sobrancelha de um grupo e o cartão. */
  rotuloDaSecao: ESPACO.e8,
  /** Entre itens dentro de um bloco (campos, parágrafos). */
  entreItens: ESPACO.e12,
  /** Folga entre o último bloco e a barra de abas. */
  fimDasAbas: ESPACO.e24,
} as const

/**
 * Alvo de toque mínimo: 48 em toda parte (D75, passada do vovô). A Apple pede 44 e o Material 48;
 * quem tem 60 anos ou mais e mãos menos precisas erra com 44, então o app usa o maior dos dois.
 */
export const ALVO_MINIMO = { ios: 48, android: 48, web: 48 } as const

/** Alturas (seção 2.5). */
export const ALTURA = {
  /** Legado (D64): os botões usam `botao` e o campo usa `campo`. Fica para quadrados de 48 (ícone, célula). */
  controle: 48,
  /** Botão médio, dentro de cartão: 48 (D75). */
  controleCompacto: ALVO_MINIMO,
  /** Controles do Ao vivo (3.5.1): a tela é usada sob pressão, os alvos crescem. */
  controleAlto: 56,
  /** Botão só ícone. */
  iconeSo: 48,
  /** Item da barra de abas (M). */
  aba: 60,
  /** Linha de lista. */
  linha: 68,
  /** Linha de duas informações e do check-in (D65). */
  linhaAlta: 72,
  /** Pílula da comunidade (M). */
  pilula: 48,
  /** Pílula de filtro (tonal, D64): 48 visíveis (D75), sem depender de folga de toque. */
  filtro: 48,
  /** Chip de estado (D83): 14/18 de texto mais 4 de padding em cima e embaixo. Cresce com a fonte. */
  chip: 28,
  /**
   * Botão (D119): cápsula de 54 em formulário, barra de ação, entrada e cartão; `compacto` (48) só
   * em linha de lista. D75: 48 visíveis, sem depender de folga de toque.
   */
  botao: { grande: 54, medio: 54, compacto: 48 },
  /** Caixa de campo de uma linha (D64). */
  campo: 56,
  /**
   * Área de texto (D64): cresce com o conteúdo, de 3 a 8 linhas (16 + linhas x 22 + 16 + 2 de
   * borda); em `leitura` (17/26), de 5 a 10 linhas. Passando do máximo, rola por dentro.
   */
  areaDeTexto: {
    padrao: { linhaMinima: 3, linhaMaxima: 8, linha: 22, min: 100, max: 210 },
    leitura: { linhaMinima: 5, linhaMaxima: 10, linha: 26, min: 164, max: 294 },
  },
  /** Trilho de segmentos (vidro) e a gota do escolhido: 48 mais 5 de folga em cima e embaixo (D119). */
  trilho: 58,
  polegar: 48,
  /** Interruptor com trilho próprio: 52 x 32. */
  interruptorLargura: 52,
  interruptorAltura: 32,
  /** Ladrilho de ícone à esquerda da linha. */
  ladrilho: 32,
  /** Barra de progresso (3.3.4 e 3.5.1). */
  progresso: 6,
} as const

/**
 * Raios (D119, "Amanhecer"): tudo macio, e cada forma tem um uso só. Regra concêntrica: raio
 * interno = externo menos o afastamento. Nenhum outro raio é permitido.
 */
export const RAIO = {
  /** Linha do esqueleto. */
  marca: 6,
  /** Caixa de marcar de 24. */
  caixa: 8,
  /** Etiqueta de estado com fundo ("Rascunho"): não se toca (D79). */
  etiqueta: 10,
  /** Célula do calendário, quadro pequeno. */
  celula: 16,
  /** Aviso, linha solta, quadro dentro do cartão. */
  controle: 18,
  /** Caixa de campo. */
  campo: 20,
  /** A gota dos segmentos e da semana. */
  lente: 24,
  /** Cartão de leitura, grupo de linhas e diálogo. */
  cartao: 26,
  /** Botão em qualquer tamanho: cápsula. */
  botao: 27,
  /** Toast e linha que desliza. */
  medio: 27,
  /** Cartão de vidro (o destaque da tela). */
  vidro: 28,
  /** Trilho de segmentos e faixa da semana. */
  trilho: 29,
  /** A gota da barra de abas. */
  aba: 30,
  /** Barra de abas. */
  barra: 36,
  /** Folha, dos quatro lados (ela flutua a 8 da borda). */
  folha: 40,
  /** Filtro, avatar, ponto, interruptor e barra de progresso. */
  pilula: 999,
} as const

/** Espessuras de borda: 1 em tudo (M); 2 com "Aumentar contraste" e no foco do campo. */
export const BORDA = { fina: 1, contraste: 2, anel: 2 } as const

/** Halo de foco do campo e do botão: 4 pt além do anel de 2 (D64). */
export const HALO_DE_FOCO = 4

/** Lado do avatar em cada uso (seção 2.12.13). */
export const TAMANHO_DO_AVATAR = {
  aba: 24,
  pilula: 36,
  linha: 42,
  /** Linha do check-in (72 pt, D65). */
  checkin: 44,
  comunidade: 56,
  perfil: 92,
} as const

/** Tamanho das iniciais de cada avatar: 40% do lado (peso 700). */
export const INICIAIS_DO_AVATAR: Readonly<Record<keyof typeof TAMANHO_DO_AVATAR, number>> = {
  aba: 10,
  pilula: 13,
  linha: 15,
  checkin: 18,
  comunidade: 22,
  perfil: 33,
}

/**
 * Barra de abas (D119): cápsula de vidro que flutua a 16 das bordas; a gota marca a aba aberta e
 * escorre até a outra. Quatro itens de largura igual.
 */
export const BARRA_DE_ABAS = {
  /** Altura da cápsula: 60 do item mais 6 em cima e embaixo. */
  altura: 72,
  margemLateral: 16,
  preenchimento: 6,
  /** Distância do fim: o maior entre (área segura de baixo menos 10) e 16. */
  descontoDaAreaSegura: 10,
  distanciaMinima: 16,
  larguraMinimaDoItem: 58,
  /**
   * Em tela larga a cápsula não estica. 540 (era 480 antes do Novo, D126): com os 68 do Novo, cada
   * aba ainda tem lugar para o rótulo crescer a 130% com a fonte do sistema (D75).
   */
  larguraMaxima: 540,
  tamanhoDoIcone: 24,
  /** O botão Novo, no meio (D126): 68 de largura, com o sol de 60 que sobe 18 acima da cápsula. */
  larguraDoNovo: 68,
} as const

/** A folha flutua a 8 das bordas da tela. */
export const MARGEM_DA_FOLHA = 8

/**
 * Tipografia: uma família só, Figtree: redonda, aberta e clara em tamanho pequeno, com números
 * fáceis de distinguir. Títulos em 600 com as letras mais juntas, que é o que dá o ar macio do
 * protótipo. Tamanhos em pontos; respeitam o tamanho de fonte do sistema.
 */
export const FONTE = 'Figtree'

export interface PapelTipografico {
  peso: '400' | '500' | '600' | '700'
  tamanho: number
  altura: number
  /** Espaçamento entre letras, em pt. */
  espacamento: number
  /** Teto de escala (`maxFontSizeMultiplier`); `null` = sem teto. */
  teto: number | null
  /** Algarismos de largura fixa. */
  tabular: boolean
  /** Nível de cabeçalho (`aria-level`) quando o papel é título. */
  nivel: 1 | 2 | 3 | null
}

function papel(
  peso: PapelTipografico['peso'],
  tamanho: number,
  altura: number,
  extra: Partial<Omit<PapelTipografico, 'peso' | 'tamanho' | 'altura'>> = {},
): PapelTipografico {
  return {
    peso,
    tamanho,
    altura,
    espacamento: 0,
    teto: null,
    tabular: false,
    nivel: null,
    ...extra,
  }
}

/**
 * Teto de escala dos títulos grandes (D83). Um título de 33 pt a 200% passaria de 60 pt e
 * quebraria em três linhas; a 1,5 ele chega a 50 pt, ainda maior que o corpo no teto dele.
 * O texto que se lê (corpo, apoio, item, botão, chip) segue crescendo até 2 ou sem teto.
 */
const TETO_DOS_TITULOS = 1.5

/**
 * Papéis tipográficos. Nenhum tamanho fora desta tabela.
 *
 * Hierarquia (D83): cinco níveis que a vista separa de relance, por tamanho E peso E cor.
 * - **título** (`display` nas raízes de aba, `tituloTela` na pilha): 600, 33;
 * - **seção** (`secao`): 600, 20: o nome de um bloco ("Hoje: 3 encontros", "Avisos");
 * - **corpo** (`tituloItem` 17 em 600 é a linha primária; `corpo` e `lista` 16 em 400);
 * - **apoio** (`apoio`): 400, 15, `textoSuave`: a linha secundária e o metadado;
 * - **rótulo** (`sobrancelha`): 600, 15, `textoSuave`, em frase normal.
 * Os demais (`tituloCartao`, `tituloMomento`, `numero`, `contador`...) são variações de contexto.
 */
export const TIPO = {
  /** Saudação do Início; título das 5 raízes de aba. 33 (D119). */
  display: papel('600', 33, 37, {
    espacamento: -1,
    teto: TETO_DOS_TITULOS,
    nivel: 1,
  }),
  /** Boas-vindas e fim do passeio: 40, a maior letra do app (D119). */
  palco: papel('600', 40, 42, { espacamento: -1.4, teto: 1.6, nivel: 1 }),
  /** Título das telas de pilha: o mesmo 33 das raízes (D119). */
  tituloTela: papel('600', 33, 37, {
    espacamento: -1,
    teto: TETO_DOS_TITULOS,
    nivel: 1,
  }),
  /** Título do cartão de destaque, mês da agenda, nome no Perfil, título de diálogo (23). */
  tituloCartao: papel('600', 23, 28, {
    espacamento: -0.6,
    teto: TETO_DOS_TITULOS,
    nivel: 2,
  }),
  /** Título do próximo encontro, no vidro: 29 (D119). */
  tituloMomento: papel('600', 29, 33, {
    espacamento: -0.9,
    teto: TETO_DOS_TITULOS,
    nivel: 2,
  }),
  /** Título de seção (D83): o nome de um bloco da tela ("Avisos", "Banda e equipe"). */
  secao: papel('600', 20, 24, { espacamento: -0.4, teto: 1.6, nivel: 2 }),
  /** Números de relatório. */
  numero: papel('600', 29, 34, { espacamento: -0.6, teto: 2, tabular: true }),
  /** Contador grande do check-in ("9 de 12", D65). */
  contador: papel('600', 40, 48, { espacamento: -1.2, teto: 2, tabular: true }),
  /** Código de entrada, dia do bloco de data e campo de código: algarismos largos (tabulares). */
  codigo: papel('600', 20, 24, { teto: 2, tabular: true }),
  /** Ao vivo. */
  cronometro: papel('600', 64, 72, { espacamento: -2, teto: 1.4, tabular: true }),
  /** Versículo, pedido de oração, descrição de evento, corpo de aviso. */
  leitura: papel('400', 17, 26),
  /**
   * Linha primária (D83): título de linha, nome de pessoa, título de estado vazio e de aviso. 17 em
   * 600 (era 16): um degrau acima do corpo e do apoio, para a linha de cima de toda lista se
   * destacar da de baixo sem precisar de cor.
   */
  tituloItem: papel('600', 17, 22),
  /** Texto de interface, parágrafo, descrição de estado vazio (16/24 na direção A, D65). */
  corpo: papel('400', 16, 24),
  /** Botões, nome da comunidade, links, segmento ativo (o inativo é 500). Nunca em maiúsculas. */
  botao: papel('600', 16, 20, { teto: 2 }),
  /** Texto digitado no campo (D64). 16 evita o zoom automático do Safari ao focar. */
  campo: papel('400', 16, 22, { teto: 2 }),
  /**
   * Linhas compactas ("16:05 Louvor") e pílulas de filtro (500). 16, não 14 (D75, passada do vovô):
   * texto que informa nunca fica abaixo de 16 pt.
   */
  lista: papel('400', 16, 22),
  /**
   * Rótulo de campo, meta forte ("Sábado · 16:00 · 60 min"). 16 (D75): quem tem 60 anos ou mais
   * lia mal em 13 e em 15 (auditoria U-09 e o teste do dono de 22/11/2026).
   */
  rotulo: papel('600', 16, 22),
  /**
   * Texto curto que a pessoa precisa LER e que não é o corpo: erro de campo, motivo de botão
   * parado, rótulo da pílula de filtro, toast. 16 (D75), como o corpo; a diferença para o `corpo` é
   * só a altura de linha mais justa. Para o metadado secundário de uma linha ou cartão use `apoio`.
   */
  meta: papel('400', 16, 22),
  /**
   * Apoio (D83): a linha secundária de uma lista ou cartão (data, local, "15 min · Com Ana"), em
   * `textoSuave`. 15 em 400, abaixo do piso de 16 da D75, porque é metadado que acompanha uma linha
   * primária de 17 em 600 e NUNCA é a única fonte de uma informação essencial: o que a pessoa
   * precisa ler para agir (erro, motivo, aviso, botão) fica em 16 ou mais. O contraste de
   * `textoSuave` é medido em todos os fundos nos dois temas (`pares.ts`, mínimo 4,5:1), e a escala
   * do sistema cresce o apoio até 2 (30 pt).
   */
  apoio: papel('400', 15, 20, { teto: 2 }),
  /**
   * Ajuda, contador, referência, status de sincronização. 16 (D75): a referência do versículo, a
   * ajuda de campo e o motivo de um botão desabilitado informam, e não há "texto miúdo" aceitável.
   */
  legenda: papel('400', 16, 22),
  /**
   * Rótulo de grupo (D119): "Para você", "Repertório". Pequeno, em frase normal e em cinza: quem
   * organiza a tela é o espaço, não a etiqueta. Era coral e em caixa-alta em todo cartão, o que
   * gritava o tempo inteiro e tirava da cor o sentido de "toque aqui". Teto de 2.
   */
  sobrancelha: papel('600', 15, 20, { teto: 2, nivel: 3 }),
  /**
   * Chip de estado: 15 em 600 (D119). A palavra vem dentro de uma etiqueta com fundo, ícone
   * e borda no "Aumentar contraste", então 15 lê bem; cresce com a fonte do sistema até 2 e quebra
   * de linha em vez de cortar; a altura mínima do chip é `ALTURA.chip`.
   */
  chip: papel('600', 15, 20, { teto: 2 }),
  /**
   * Rótulos da barra de abas: 600 na ativa, 500 nas outras. Único papel abaixo de 16, por exceção
   * declarada (D75): quatro palavras como "Comunidade" têm de caber lado a lado em 360 pt, e o
   * rótulo é ajuda ao ícone, não o conteúdo. Teto de 2: o item da barra mede a palavra e cresce
   * só até onde ela cabe, nunca some (ver `escalaDoRotuloDaBarra`).
   */
  aba: papel('500', 13, 16, { teto: 2 }),
  /** Faixa dos 7 dias (D119): o nome do dia, curto, sobre o número. Sete colunas em 320 de largura. */
  diaDaFaixa: papel('400', 14, 18, { teto: 1.4 }),
  numeroDoDia: papel('600', 18, 22, { teto: 1.4, tabular: true }),
} as const satisfies Record<string, PapelTipografico>

export type NomeDoPapel = keyof typeof TIPO

/**
 * Elevação por tema, como `boxShadow`. A do vidro é longa e macia, na cor da noite ou do lilás da
 * manhã, nunca preta. De manhã o cartão de leitura também tem, porque branco sobre lilás claro
 * precisa dela para se soltar do fundo; à noite, não.
 */
export const ELEVACAO = {
  escuro: {
    vidro: '0px 18px 40px -18px rgba(4,2,20,0.75)',
    quieto: 'none',
    lente: '0px 4px 14px -6px rgba(10,4,40,0.35)',
    flutuante: '0px 14px 32px -10px rgba(4,2,20,0.70)',
    folha: '0px 18px 40px -10px rgba(4,2,20,0.75)',
    /** Fio de luz no topo do botão principal. */
    realceDoBotao: 'inset 0px 1px 0px rgba(255,255,255,0.35)',
  },
  claro: {
    vidro: '0px 20px 38px -22px rgba(70,50,150,0.42)',
    quieto: '0px 20px 38px -22px rgba(70,50,150,0.42)',
    lente: '0px 4px 14px -6px rgba(70,50,150,0.35)',
    flutuante: '0px 14px 32px -12px rgba(70,50,150,0.45)',
    folha: '0px 18px 40px -14px rgba(70,50,150,0.45)',
    realceDoBotao: 'inset 0px 1px 0px rgba(255,255,255,0.35)',
  },
} as const

export type NivelDeElevacao = keyof typeof ELEVACAO.claro

/**
 * Movimento (seção 2.9). Não há animação decorativa contínua. Com "Reduzir
 * movimento": toque sem escala, `aparecer` só dissolve em 120, esqueleto estático.
 */
export const DURACAO = {
  /** Cor de pressionado e escala 0,98. */
  toque: 120,
  /** Cabeçalho compacto e toast (sobe 8 e aparece). */
  aparecer: 200,
  /** `aparecer` com "Reduzir movimento": só dissolve. */
  aparecerReduzido: 120,
  /** Pulso do esqueleto, ida e volta. */
  pulso: 1200,
  /** O esqueleto só aparece depois disto, para não piscar em carga rápida. */
  atrasoDoEsqueleto: 300,
} as const
