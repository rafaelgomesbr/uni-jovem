import { SymbolView } from 'expo-symbols'
import { PixelRatio, Platform, type ColorValue } from 'react-native'
import { IconeDeTraco, TRACOS, type NomeDoTraco } from './IconeDeTraco'

/**
 * Catálogo de ícones: SF Symbols no iOS, Material Symbols no Android e na web
 * (a fonte vem com o expo-symbols, sem dependência nova). Ícone é sempre
 * decorativo: o sentido vai no texto ou no rótulo acessível ao lado.
 */
export const ICONES = {
  inicio: { ios: 'house', android: 'home', web: 'home' },
  // Direção A (D65): o sol nascendo é o ícone do Início; o coração é o de oração nas linhas.
  sol: { ios: 'sunrise', android: 'wb_twilight', web: 'wb_twilight' },
  coracao: { ios: 'heart', android: 'favorite', web: 'favorite' },
  confirmadoCirculo: { ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' },
  agenda: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  programacoes: { ios: 'list.bullet.rectangle', android: 'event_note', web: 'event_note' },
  comunidade: { ios: 'person.3', android: 'groups', web: 'groups' },
  perfil: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
  erro: { ios: 'exclamationmark.triangle', android: 'error', web: 'error' },
  semConexao: { ios: 'wifi.slash', android: 'wifi_off', web: 'wifi_off' },
  copiar: { ios: 'doc.on.doc', android: 'content_copy', web: 'content_copy' },
  compartilhar: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  trocar: { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' },
  adicionar: { ios: 'plus', android: 'add', web: 'add' },
  sair: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  seguranca: { ios: 'lock.shield', android: 'shield_lock', web: 'shield_lock' },
  aparelho: { ios: 'iphone', android: 'smartphone', web: 'smartphone' },
  computador: { ios: 'laptopcomputer', android: 'laptop', web: 'laptop' },
  confirmado: { ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' },
  info: { ios: 'info.circle', android: 'info', web: 'info' },
  mostrar: { ios: 'eye', android: 'visibility', web: 'visibility' },
  ocultar: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
  avancar: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  abrirLista: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  voltar: { ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' },
  email: { ios: 'envelope', android: 'mail', web: 'mail' },
  tarefas: { ios: 'checklist', android: 'checklist', web: 'checklist' },
  escalas: { ios: 'person.badge.clock', android: 'assignment_ind', web: 'assignment_ind' },
  eventos: { ios: 'calendar.badge.clock', android: 'event', web: 'event' },
  plataforma: { ios: 'building.2', android: 'domain', web: 'domain' },
  excluir: { ios: 'trash', android: 'delete', web: 'delete' },
  convidar: { ios: 'person.badge.plus', android: 'person_add', web: 'person_add' },
  link: { ios: 'link', android: 'link', web: 'link' },
  fechar: { ios: 'xmark', android: 'close', web: 'close' },
  chave: { ios: 'key', android: 'key', web: 'key' },
  oracao: { ios: 'hands.sparkles', android: 'volunteer_activism', web: 'volunteer_activism' },
  editar: { ios: 'pencil', android: 'edit', web: 'edit' },
  subir: { ios: 'arrow.up', android: 'arrow_upward', web: 'arrow_upward' },
  descer: { ios: 'arrow.down', android: 'arrow_downward', web: 'arrow_downward' },
  reordenar: { ios: 'arrow.up.arrow.down', android: 'swap_vert', web: 'swap_vert' },
  iniciar: { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' },
  pausar: { ios: 'pause.fill', android: 'pause', web: 'pause' },
  encerrar: { ios: 'stop.fill', android: 'stop', web: 'stop' },
  proximaEtapa: { ios: 'forward.end.fill', android: 'skip_next', web: 'skip_next' },
  etapaAnterior: { ios: 'backward.end.fill', android: 'skip_previous', web: 'skip_previous' },
  aoVivo: {
    ios: 'dot.radiowaves.left.and.right',
    android: 'sensors',
    web: 'sensors',
  },
  qr: { ios: 'qrcode.viewfinder', android: 'qr_code_scanner', web: 'qr_code_scanner' },
  buscar: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  local: { ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' },
  relogio: { ios: 'clock', android: 'schedule', web: 'schedule' },
  duplicar: { ios: 'plus.square.on.square', android: 'library_add', web: 'library_add' },
  repetir: { ios: 'repeat', android: 'repeat', web: 'repeat' },
  cancelar: { ios: 'xmark.circle', android: 'cancel', web: 'cancel' },
  inscricoes: { ios: 'person.crop.rectangle.stack', android: 'how_to_reg', web: 'how_to_reg' },
  material: { ios: 'shippingbox', android: 'inventory_2', web: 'inventory_2' },
  nota: { ios: 'note.text', android: 'sticky_note_2', web: 'sticky_note_2' },
  etapas: { ios: 'list.number', android: 'format_list_numbered', web: 'format_list_numbered' },
  pendente: { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' },
  mapa: { ios: 'map', android: 'map', web: 'map' },
  publicar: { ios: 'paperplane', android: 'send', web: 'send' },
  modelo: { ios: 'doc.on.clipboard', android: 'content_paste', web: 'content_paste' },
  mais: { ios: 'ellipsis.circle', android: 'more_horiz', web: 'more_horiz' },
  sugestao: { ios: 'lightbulb', android: 'lightbulb', web: 'lightbulb' },
  aviso: { ios: 'megaphone', android: 'campaign', web: 'campaign' },
  conteudo: { ios: 'music.note.list', android: 'library_music', web: 'library_music' },
  musica: { ios: 'music.note', android: 'music_note', web: 'music_note' },
  pessoa: { ios: 'person', android: 'person', web: 'person' },
  relatorio: { ios: 'chart.bar', android: 'bar_chart', web: 'bar_chart' },
  versiculo: { ios: 'book', android: 'menu_book', web: 'menu_book' },
  missao: { ios: 'flag', android: 'flag', web: 'flag' },
  fixar: { ios: 'pin', android: 'push_pin', web: 'push_pin' },
  baixar: { ios: 'arrow.down.circle', android: 'download', web: 'download' },
  sino: { ios: 'bell', android: 'notifications', web: 'notifications' },
  sinoDesligado: { ios: 'bell.slash', android: 'notifications_off', web: 'notifications_off' },
  ajustes: { ios: 'gearshape', android: 'settings', web: 'settings' },
  // Idioma (D102): o globo, que se reconhece em qualquer idioma.
  idioma: { ios: 'globe', android: 'language', web: 'language' },
  // Aparência (D121): metade clara, metade escura.
  aparencia: { ios: 'circle.lefthalf.filled', android: 'contrast', web: 'contrast' },
  denuncia: { ios: 'flag.badge.ellipsis', android: 'report', web: 'report' },
  documento: { ios: 'doc.text', android: 'description', web: 'description' },
  ajuda: { ios: 'questionmark.circle', android: 'help', web: 'help' },
  anonimo: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
  celebrar: { ios: 'sparkles', android: 'celebration', web: 'celebration' },
  sincronizar: { ios: 'arrow.triangle.2.circlepath', android: 'sync', web: 'sync' },
  guardadoNoAparelho: { ios: 'externaldrive', android: 'offline_pin', web: 'offline_pin' },
  // Seção 2.10 e componentes da 2.12.
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  erroDeCampo: { ios: 'exclamationmark.circle.fill', android: 'error', web: 'error' },
  avisoInfo: { ios: 'info.circle.fill', android: 'info', web: 'info' },
  avisoSucesso: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  avisoAlerta: { ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' },
  avisoErro: { ios: 'xmark.octagon.fill', android: 'report', web: 'report' },
  maisAcoes: { ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' },
  externo: { ios: 'arrow.up.right', android: 'open_in_new', web: 'open_in_new' },
  faceId: { ios: 'faceid', android: 'face', web: 'face' },
  pessoas: { ios: 'person.2', android: 'group', web: 'group' },
  calendario: { ios: 'calendar', android: 'calendar_today', web: 'calendar_today' },
  limpar: { ios: 'xmark.circle.fill', android: 'cancel', web: 'cancel' },
  // Motivo de um botão desabilitado e campo somente leitura (D64).
  cadeado: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  // Foto de perfil e logotipo (D33): "Tirar foto" e "Escolher da galeria".
  camera: { ios: 'camera', android: 'photo_camera', web: 'photo_camera' },
  galeria: { ios: 'photo.on.rectangle', android: 'photo_library', web: 'photo_library' },
  // "Quais encontros?" da Agenda (D119).
  filtro: { ios: 'line.3.horizontal.decrease', android: 'filter_list', web: 'filter_list' },
  // "Tenho interesse" (D85): a mão levantada ("eu quero ajudar") e um ícone por grupo de áreas.
  tenhoInteresse: { ios: 'hand.raised', android: 'back_hand', web: 'back_hand' },
  criancas: {
    ios: 'figure.and.child.holdinghands',
    android: 'child_care',
    web: 'child_care',
  },
  jovens: { ios: 'figure.2', android: 'diversity_3', web: 'diversity_3' },
  ensino: { ios: 'book', android: 'menu_book', web: 'menu_book' },
  // Ícones da casa (D126): o sol pousado numa linha.
  roteiro: { ios: 'list.bullet', android: 'format_list_bulleted', web: 'format_list_bulleted' },
  espera: { ios: 'hourglass', android: 'hourglass_empty', web: 'hourglass_empty' },
  orar: { ios: 'hands.sparkles', android: 'volunteer_activism', web: 'volunteer_activism' },
  tempo: { ios: 'timer', android: 'timer', web: 'timer' },
  cesta: { ios: 'basket', android: 'shopping_basket', web: 'shopping_basket' },
  bastidores: {
    ios: 'wrench.and.screwdriver',
    android: 'construction',
    web: 'construction',
  },
} as const

export type NomeDoIcone = keyof typeof ICONES

/** Peso do traço: médio por padrão (1,75, o do protótipo aprovado); `forte` na aba ativa e no chevron. */
export type PesoDoIcone = 'medio' | 'semibold' | 'forte'

const PESO_DO_SIMBOLO = { medio: 'medium', semibold: 'semibold', forte: 'bold' } as const
const TRACO = { medio: 1.75, semibold: 2.2, forte: 2.4 } as const

interface PropsDoIcone {
  nome: NomeDoIcone
  cor: ColorValue
  tamanho?: number
  peso?: PesoDoIcone
}

/**
 * No Android o `expo-symbols` desenha o ícone como TEXTO de fonte, e o texto cresce com o tamanho
 * de fonte do sistema: a 200% o glifo ficava do dobro da própria caixa e saía cortado (visto no
 * emulador em 23/11/2026: calendário e lápis viravam rabiscos). Quem usa letra grande é justamente
 * o público idoso. Devolve o `size` a pedir ao símbolo (já descontada a escala da fonte) e o
 * `style` que mantém a caixa no tamanho pedido. No iOS e na web o símbolo não escala: sem ajuste.
 */
export function ajusteDoSimbolo(tamanho: number): {
  size: number
  style: { width: number; height: number }
} {
  const escala = Platform.OS === 'android' ? PixelRatio.getFontScale() : 1
  return {
    size: escala > 1 ? tamanho / escala : tamanho,
    style: { width: tamanho, height: tamanho },
  }
}

/** Tamanhos da 2.10: 22 na barra de abas; 18 em botões, avisos, toast e ladrilho; 16 no status, erro e chip; 14 no chevron. */
export function Icone({ nome, cor, tamanho = 22, peso = 'medio' }: PropsDoIcone) {
  // Os ícones que aparecem no mockup aprovado usam o desenho exato dele.
  if (nome in TRACOS) {
    return (
      <IconeDeTraco nome={nome as NomeDoTraco} cor={cor} tamanho={tamanho} traco={TRACO[peso]} />
    )
  }
  return (
    <SymbolView
      name={ICONES[nome]}
      tintColor={cor}
      {...ajusteDoSimbolo(tamanho)}
      weight={PESO_DO_SIMBOLO[peso]}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  )
}
