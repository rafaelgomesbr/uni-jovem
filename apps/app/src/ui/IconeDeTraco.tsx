import type { ReactNode } from 'react'
import { Platform, type ColorValue } from 'react-native'
import Svg, { Circle, Path, Rect } from 'react-native-svg'

/**
 * Ícones de traço do protótipo aprovado (D119, `docs/design/amanhecer`): grade de 24, traço de 1,75,
 * pontas e junções redondas. O app fica igual ao desenho, sem depender da fonte de símbolos do
 * sistema.
 */
/**
 * A gramática da casa (D126, versão C): em cada ícone, uma meia-lua cheia (o sol nascendo) pousada
 * numa linha. Na aba aberta o sol acende (`corDoSol`); no resto, tem a cor do traço. Desde D145 o
 * objeto vem primeiro e o sol é parte dele: o calendário com a folha do mês, o sino inteiro com o
 * sol na boca, as duas pessoas com o corpo da da frente feito de sol. Sozinho, o sol não diz o que
 * o ícone é.
 */
function meiaLua(cx: number, cy: number, r: number, cor: ColorValue) {
  return <Path d={`M${cx - r} ${cy}a${r} ${r} 0 0 1 ${2 * r} 0z`} fill={cor} stroke="none" />
}

export const TRACOS = {
  pessoa: (c: ColorValue) => (
    <>
      <Circle cx={12} cy={8} r={4} stroke={c} />
      <Path d="M4 21c0-4 4-6 8-6s8 2 8 6" stroke={c} />
    </>
  ),
  abrirLista: (c: ColorValue) => <Path d="M6 9l6 6 6-6" stroke={c} />,
  confirmado: (c: ColorValue) => <Path d="M5 12l5 5L20 7" stroke={c} strokeWidth={2.5} />,
  check: (c: ColorValue) => <Path d="M5 12l5 5L20 7" stroke={c} strokeWidth={2.5} />,
  /* Daqui para baixo, os nomes são os de `ICONES` (quem chama `Icone` recebe estes desenhos). */
  sol: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path d="M3 17h18M12 5.5v3M5.4 9.4l2 2M18.6 9.4l-2 2M8.5 20.5h7" stroke={c} />
      {meiaLua(12, 17, 4.5, s)}
    </>
  ),
  agenda: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path
        d="M5.5 4.5h13a2.5 2.5 0 0 1 2.5 2.5v11.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 18.5V7a2.5 2.5 0 0 1 2.5-2.5zM3 9.5h18M8 2.8v3.4M16 2.8v3.4M7.5 17h9"
        stroke={c}
      />
      {meiaLua(12, 17, 3.4, s)}
    </>
  ),
  pessoas: (c: ColorValue, s: ColorValue = c) => (
    <>
      {/* A de trás vem primeiro: o corpo cheio da da frente cobre o ombro dela. */}
      <Path d="M2.5 20.5h19M11.9 20.5a4.8 4.8 0 0 1 9.6 0" stroke={c} />
      <Circle cx={16.7} cy={9.8} r={2.4} stroke={c} />
      <Circle cx={8.6} cy={9.2} r={2.9} stroke={c} />
      {meiaLua(8.6, 20.5, 5.4, s)}
    </>
  ),
  perfil: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path d="M3.5 20.5h17" stroke={c} />
      <Circle cx={12} cy={8.2} r={3.4} stroke={c} />
      {meiaLua(12, 20.5, 6.2, s)}
    </>
  ),
  sino: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path
        d="M6 17V11.2a6 6 0 0 1 12 0V17M4 17h16M12 3.3v1.9M10.2 20a1.9 1.9 0 0 0 3.6 0"
        stroke={c}
      />
      {meiaLua(12, 17, 2.8, s)}
    </>
  ),
  voltar: (c: ColorValue) => <Path d="M15 5l-7 7 7 7" stroke={c} />,
  avancar: (c: ColorValue) => <Path d="M9 5l7 7-7 7" stroke={c} />,
  confirmadoCirculo: (c: ColorValue) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} />
      <Path d="M8 12.5l3 3 5-6" stroke={c} />
    </>
  ),
  fechar: (c: ColorValue) => <Path d="M6 6l12 12M18 6L6 18" stroke={c} />,
  maisAcoes: (c: ColorValue) => (
    <>
      <Circle cx={5.5} cy={12} r={1.4} fill={c} stroke={c} />
      <Circle cx={12} cy={12} r={1.4} fill={c} stroke={c} />
      <Circle cx={18.5} cy={12} r={1.4} fill={c} stroke={c} />
    </>
  ),
  relogio: (c: ColorValue) => (
    <Path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.2 2" stroke={c} />
  ),
  local: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path
        d="M12 21.5s6.5-5.7 6.5-11.2a6.5 6.5 0 0 0-13 0c0 5.5 6.5 11.2 6.5 11.2zM9 11.5h6"
        stroke={c}
      />
      {meiaLua(12, 11.5, 2.5, s)}
    </>
  ),
  avisoAlerta: (c: ColorValue) => <Path d="M12 4l9 16H3zM12 10v4.5M12 17.3v.1" stroke={c} />,
  musica: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path
        d="M9.5 18V6l9.5-2v11.5M3.8 18h6.2M13.3 15.5h6.2M13.8 15.5a2.6 2.6 0 0 1 5.2 0"
        stroke={c}
      />
      {meiaLua(6.9, 18, 2.6, s)}
    </>
  ),
  /** Roteiro: as etapas em linhas, com o sol na de agora. */
  roteiro: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path d="M11 7h9.5M11 12.5h9.5M11 18h9.5M2.8 12.5h6.4M5 7h2M5 18h2" stroke={c} />
      {meiaLua(6, 12.5, 2.7, s)}
    </>
  ),
  /** Aguardando: o sol ainda debaixo da linha. */
  espera: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path d="M3.5 12h17M12 5v2.5M6 7l1.5 1.8M18 7l-1.5 1.8" stroke={c} />
      <Path d="M7.5 12a4.5 4.5 0 0 0 9 0z" fill={s} stroke="none" />
    </>
  ),
  /** Oração: as mãos em concha segurando o sol. */
  orar: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path d="M4 13.5a8 8 0 0 0 16 0M8.2 11.5h7.6M12 4v2" stroke={c} />
      {meiaLua(12, 11.5, 3.3, s)}
    </>
  ),
  /** Cronômetro de quem conduz: o arco do dia com o ponteiro. */
  tempo: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path d="M3 18h18M5 18a7 7 0 0 1 14 0M12 18l4-5M12 7.5V9" stroke={c} />
      {meiaLua(12, 18, 2.6, s)}
    </>
  ),
  /** Ação social: a cesta com o sol dentro. */
  cesta: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path d="M3 11h18M5.5 11l1.4 9h10.2l1.4-9M9.5 15v2M14.5 15v2" stroke={c} />
      {meiaLua(12, 11, 3.6, s)}
    </>
  ),
  compartilhar: (c: ColorValue) => (
    <Path d="M12 15V3.5M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" stroke={c} />
  ),
  qr: (c: ColorValue) => (
    <>
      <Rect x={4} y={4} width={6} height={6} rx={1} stroke={c} />
      <Rect x={14} y={4} width={6} height={6} rx={1} stroke={c} />
      <Rect x={4} y={14} width={6} height={6} rx={1} stroke={c} />
      <Path d="M14 14h3v3M20 14v.1M14 20h6v-3" stroke={c} />
    </>
  ),
  buscar: (c: ColorValue) => (
    <>
      <Circle cx={11} cy={11} r={6.5} stroke={c} />
      <Path d="M16 16l4.5 4.5" stroke={c} />
    </>
  ),
  semConexao: (c: ColorValue) => (
    <Path
      d="M3 9a14 14 0 0 1 18 0M6 12.5a9.5 9.5 0 0 1 12 0M9 16a5 5 0 0 1 6 0M12 19.5v.1M4 4l16 16"
      stroke={c}
    />
  ),
  cadeado: (c: ColorValue) => (
    <>
      <Rect x={5} y={10.5} width={14} height={10} rx={3} stroke={c} />
      <Path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" stroke={c} />
    </>
  ),
  pausar: (c: ColorValue) => <Path d="M8 5v14M16 5v14" stroke={c} />,
  iniciar: (c: ColorValue) => <Path d="M7 4.5l12 7.5-12 7.5z" stroke={c} />,
  etapaAnterior: (c: ColorValue) => <Path d="M19 5L9 12l10 7zM5 5v14" stroke={c} />,
  aviso: (c: ColorValue) => <Path d="M4 10v4h3l8 4V6L7 10zM18 9.5c1 .8 1 4.2 0 5" stroke={c} />,
  versiculo: (c: ColorValue) => (
    <Path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10" stroke={c} />
  ),
  sugestao: (c: ColorValue) => (
    <Path
      d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"
      stroke={c}
    />
  ),
  seguranca: (c: ColorValue) => (
    <Path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6L12 3z" stroke={c} />
  ),
  ajuda: (c: ColorValue) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} />
      <Path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17v.1" stroke={c} />
    </>
  ),
  sair: (c: ColorValue) => (
    <Path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9" stroke={c} />
  ),
  coracao: (c: ColorValue) => (
    <Path
      d="M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 6.8 4.5 4.5 0 0 1 20.5 9C20.5 15 12 20 12 20z"
      stroke={c}
    />
  ),
  convidar: (c: ColorValue) => (
    <>
      <Circle cx={10} cy={8} r={3.5} stroke={c} />
      <Path d="M3.5 20c.5-3.6 3.2-5.5 6.5-5.5M17 14v6M14 17h6" stroke={c} />
    </>
  ),
  ajustes: (c: ColorValue) => (
    <>
      <Path d="M4 7h10M18 7h2M4 17h2M10 17h10" stroke={c} />
      <Circle cx={16} cy={7} r={2} stroke={c} />
      <Circle cx={8} cy={17} r={2} stroke={c} />
    </>
  ),
  fixar: (c: ColorValue) => <Path d="M9 3.5h6l-1 6 3.5 4h-11l3.5-4-1-6zM12 13.5V21" stroke={c} />,
  /** Troca de lugar na escala ("Pede ajuda"). */
  trocar: (c: ColorValue) => <Path d="M4 8h15l-4-4M20 16H5l4 4" stroke={c} />,
  idioma: (c: ColorValue) => (
    <Path
      d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3.5 3 3.5 15 0 18M12 3c-3.5 3-3.5 15 0 18"
      stroke={c}
    />
  ),
  aparencia: (c: ColorValue) => (
    <>
      <Circle cx={12} cy={12} r={9} stroke={c} />
      <Path d="M12 3a9 9 0 0 1 0 18z" fill={c} stroke={c} />
    </>
  ),
  /* Os que a demo não mostra, no mesmo traço (D119): nenhum ícone do app vem mais da fonte do sistema. */
  adicionar: (c: ColorValue) => <Path d="M12 5v14M5 12h14" stroke={c} />,
  excluir: (c: ColorValue) => (
    <Path
      d="M4 7h16M9.5 7V4.5h5V7M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.5h6.4a1.5 1.5 0 0 0 1.5-1.5l.8-12M10 11v5.5M14 11v5.5"
      stroke={c}
    />
  ),
  editar: (c: ColorValue) => (
    <Path
      d="M4.5 19.5l1-4.2L16 4.8a2.1 2.1 0 0 1 3 0l.2.2a2.1 2.1 0 0 1 0 3L8.7 18.5zM14 6.8l3.2 3.2"
      stroke={c}
    />
  ),
  link: (c: ColorValue) => (
    <Path
      d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"
      stroke={c}
    />
  ),
  copiar: (c: ColorValue) => (
    <Path
      d="M10 8.5h8.5A1.5 1.5 0 0 1 20 10v8.5a1.5 1.5 0 0 1-1.5 1.5H10a1.5 1.5 0 0 1-1.5-1.5V10A1.5 1.5 0 0 1 10 8.5zM5.5 15.5A1.5 1.5 0 0 1 4 14V5.5A1.5 1.5 0 0 1 5.5 4H14a1.5 1.5 0 0 1 1.5 1.5"
      stroke={c}
    />
  ),
  documento: (c: ColorValue) => (
    <Path
      d="M7 3.5h7l4.5 4.5v11a1.5 1.5 0 0 1-1.5 1.5H7A1.5 1.5 0 0 1 5.5 19V5A1.5 1.5 0 0 1 7 3.5zM14 3.5V8h4.5M9 12.5h6M9 16h4"
      stroke={c}
    />
  ),
  modelo: (c: ColorValue) => (
    <Path
      d="M9 5H6.5A1.5 1.5 0 0 0 5 6.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19V6.5A1.5 1.5 0 0 0 17.5 5H15M9.5 3.5h5v3h-5zM9 12h6M9 16h4"
      stroke={c}
    />
  ),
  tenhoInteresse: (c: ColorValue) => (
    <Path
      d="M7.5 12.5V6.2a1.5 1.5 0 0 1 3 0V11M10.5 11V4.7a1.5 1.5 0 0 1 3 0V11M13.5 11V6.2a1.5 1.5 0 0 1 3 0v7.3c0 4.2-2.4 7-6 7-2.6 0-4-1.2-5.2-3.3l-2-3.4a1.5 1.5 0 0 1 2.5-1.6l1.7 2"
      stroke={c}
    />
  ),
  cancelar: (c: ColorValue) => (
    <Path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6" stroke={c} />
  ),
  limpar: (c: ColorValue) => (
    <Path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9 9l6 6M15 9l-6 6" stroke={c} />
  ),
  repetir: (c: ColorValue) => (
    <Path
      d="M17 3l3 3-3 3M4 11.5V9.5A3.5 3.5 0 0 1 7.5 6H20M7 21l-3-3 3-3M20 12.5v2a3.5 3.5 0 0 1-3.5 3.5H4"
      stroke={c}
    />
  ),
  sincronizar: (c: ColorValue) => (
    <Path
      d="M20 5v4.5h-4.5M4 19v-4.5h4.5M5.2 9.5A7.5 7.5 0 0 1 18 7l2 2.5M18.8 14.5A7.5 7.5 0 0 1 6 17l-2-2.5"
      stroke={c}
    />
  ),
  externo: (c: ColorValue) => <Path d="M8 16L17 7M9.5 7H17v7.5" stroke={c} />,
  denuncia: (c: ColorValue) => (
    <Path d="M6 21V4M6 4.8c4-2.2 7 1.8 12 0v8.7c-5 1.8-8-2.2-12 0" stroke={c} />
  ),
  missao: (c: ColorValue) => (
    <Path d="M6 21V4M6 4.8c4-2.2 7 1.8 12 0v8.7c-5 1.8-8-2.2-12 0" stroke={c} />
  ),
  plataforma: (c: ColorValue) => (
    <Path
      d="M5 20.5v-15A1.5 1.5 0 0 1 6.5 4h6A1.5 1.5 0 0 1 14 5.5v15M14 10h3.5a1.5 1.5 0 0 1 1.5 1.5v9M3.5 20.5h17M8 8h3M8 12h3M8 16h3"
      stroke={c}
    />
  ),
  oracao: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path d="M4 13.5a8 8 0 0 0 16 0M8.2 11.5h7.6M12 4v2" stroke={c} />
      {meiaLua(12, 11.5, 3.3, s)}
    </>
  ),
  escalas: (c: ColorValue) => (
    <Path
      d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M15.5 10.5l2 2 4-4.5"
      stroke={c}
    />
  ),
  inscricoes: (c: ColorValue) => (
    <Path
      d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M15.5 10.5l2 2 4-4.5"
      stroke={c}
    />
  ),
  erro: (c: ColorValue) => <Path d="M12 4l9 16H3zM12 10v4.5M12 17.3v.1" stroke={c} />,
  erroDeCampo: (c: ColorValue) => (
    <Path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5v5.5M12 16.4v.1" stroke={c} />
  ),
  avisoErro: (c: ColorValue) => (
    <Path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5v5.5M12 16.4v.1" stroke={c} />
  ),
  info: (c: ColorValue) => (
    <Path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.6v.1" stroke={c} />
  ),
  avisoInfo: (c: ColorValue) => (
    <Path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.6v.1" stroke={c} />
  ),
  avisoSucesso: (c: ColorValue) => (
    <Path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l3 3 5-6" stroke={c} />
  ),
  subir: (c: ColorValue) => <Path d="M12 20V4.5M5.5 11L12 4.5l6.5 6.5" stroke={c} />,
  descer: (c: ColorValue) => <Path d="M12 4v15.5M5.5 13l6.5 6.5 6.5-6.5" stroke={c} />,
  reordenar: (c: ColorValue) => (
    <Path d="M8 20V4.5M4.5 8L8 4.5 11.5 8M16 4v15.5M12.5 16l3.5 3.5 3.5-3.5" stroke={c} />
  ),
  guardadoNoAparelho: (c: ColorValue) => (
    <Path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12.5l3 3 5-6" stroke={c} />
  ),
  baixar: (c: ColorValue) => <Path d="M12 4v11.5M7.5 11l4.5 4.5 4.5-4.5M5 20h14" stroke={c} />,
  chave: (c: ColorValue) => (
    <Path
      d="M8 19.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM11.2 11.8L20 3M16.5 6.5l3 3M14 9l2 2"
      stroke={c}
    />
  ),
  calendario: (c: ColorValue) => (
    <Path
      d="M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4"
      stroke={c}
    />
  ),
  eventos: (c: ColorValue) => (
    <Path
      d="M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4M8.5 15.5l2.3 2.3 4.2-4.5"
      stroke={c}
    />
  ),
  programacoes: (c: ColorValue) => (
    <Path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.5 6.5v.1M4.5 12v.1M4.5 17.5v.1" stroke={c} />
  ),
  etapas: (c: ColorValue) => (
    <Path d="M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.5 6.5v.1M4.5 12v.1M4.5 17.5v.1" stroke={c} />
  ),
  relatorio: (c: ColorValue) => <Path d="M5 20V12M12 20V4.5M19 20V9M3 20.5h18" stroke={c} />,
  duplicar: (c: ColorValue) => (
    <Path
      d="M9.5 7.5h9A1.5 1.5 0 0 1 20 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 8 18.5V9a1.5 1.5 0 0 1 1.5-1.5zM5 16V5.5A1.5 1.5 0 0 1 6.5 4H16M14 11v5.5M11.2 13.8h5.6"
      stroke={c}
    />
  ),
  conteudo: (c: ColorValue) => (
    <Path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10" stroke={c} />
  ),
  ensino: (c: ColorValue) => (
    <Path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10" stroke={c} />
  ),
  celebrar: (c: ColorValue) => (
    <Path
      d="M11 4l1.7 5.3L18 11l-5.3 1.7L11 18l-1.7-5.3L4 11l5.3-1.7zM18.5 15.5v4M16.5 17.5h4M18.5 3.5v3M17 5h3"
      stroke={c}
    />
  ),
  tarefas: (c: ColorValue) => (
    <Path
      d="M4 6.5l1.5 1.5L8 5M4 12.5L5.5 14 8 11M4 18.5L5.5 20 8 17M11.5 6.5H20M11.5 12.5H20M11.5 18.5H20"
      stroke={c}
    />
  ),
  proximaEtapa: (c: ColorValue) => <Path d="M5 5l10 7-10 7zM19 5v14" stroke={c} />,
  encerrar: (c: ColorValue) => (
    <Path
      d="M7.5 6h9A1.5 1.5 0 0 1 18 7.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 16.5v-9A1.5 1.5 0 0 1 7.5 6z"
      stroke={c}
    />
  ),
  email: (c: ColorValue) => (
    <Path
      d="M5 5.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2zM3.5 7l8.5 6.5L20.5 7"
      stroke={c}
    />
  ),
  aparelho: (c: ColorValue) => (
    <Path
      d="M8.5 3h7A1.5 1.5 0 0 1 17 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 7 19.5v-15A1.5 1.5 0 0 1 8.5 3zM11 18h2"
      stroke={c}
    />
  ),
  computador: (c: ColorValue) => (
    <Path d="M6 5h12a1.5 1.5 0 0 1 1.5 1.5V15h-15V6.5A1.5 1.5 0 0 1 6 5zM2.5 18.5h19" stroke={c} />
  ),
  mostrar: (c: ColorValue) => (
    <Path
      d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"
      stroke={c}
    />
  ),
  ocultar: (c: ColorValue) => (
    <Path
      d="M6.5 7C4 8.8 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.4-.6 4.8-1.4M10 5.7c.7-.1 1.3-.2 2-.2 6 0 9.5 6.5 9.5 6.5s-.8 1.5-2.3 3.1M10 10a3 3 0 0 0 4 4M4 4l16 16"
      stroke={c}
    />
  ),
  anonimo: (c: ColorValue) => (
    <Path
      d="M6.5 7C4 8.8 2.5 12 2.5 12S6 18.5 12 18.5c1.8 0 3.4-.6 4.8-1.4M10 5.7c.7-.1 1.3-.2 2-.2 6 0 9.5 6.5 9.5 6.5s-.8 1.5-2.3 3.1M10 10a3 3 0 0 0 4 4M4 4l16 16"
      stroke={c}
    />
  ),
  aoVivo: (c: ColorValue) => (
    <Path
      d="M12 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8"
      stroke={c}
    />
  ),
  publicar: (c: ColorValue) => (
    <Path d="M20.5 3.5L10 14M20.5 3.5L14 20.5 10 14 3.5 10z" stroke={c} />
  ),
  pendente: (c: ColorValue) => (
    <Path d="M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17z" stroke={c} />
  ),
  galeria: (c: ColorValue) => (
    <Path
      d="M6 4.5h12A1.5 1.5 0 0 1 19.5 6v12a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V6A1.5 1.5 0 0 1 6 4.5zM4.5 16l4.5-4.5 8 8M15 10a1.2 1.2 0 1 0 0-2.4 1.2 1.2 0 0 0 0 2.4z"
      stroke={c}
    />
  ),
  camera: (c: ColorValue) => (
    <Path
      d="M5 7.5h3L9.5 5h5L16 7.5h3A1.5 1.5 0 0 1 20.5 9v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18V9A1.5 1.5 0 0 1 5 7.5zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z"
      stroke={c}
    />
  ),
  faceId: (c: ColorValue) => (
    <Path
      d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M9 9.5v1M15 9.5v1M12 9.5v3.5h-1M9 16c1.8 1.3 4.2 1.3 6 0"
      stroke={c}
    />
  ),
  comunidade: (c: ColorValue, s: ColorValue = c) => (
    <>
      {/* A de trás vem primeiro: o corpo cheio da da frente cobre o ombro dela. */}
      <Path d="M2.5 20.5h19M11.9 20.5a4.8 4.8 0 0 1 9.6 0" stroke={c} />
      <Circle cx={16.7} cy={9.8} r={2.4} stroke={c} />
      <Circle cx={8.6} cy={9.2} r={2.9} stroke={c} />
      {meiaLua(8.6, 20.5, 5.4, s)}
    </>
  ),
  jovens: (c: ColorValue) => (
    <Path
      d="M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8"
      stroke={c}
    />
  ),
  criancas: (c: ColorValue) => (
    <Path
      d="M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM9 10v.1M15 10v.1M8.5 14.5c1.8 2.3 5.2 2.3 7 0M12 3.5c-1.5 1.2-1 3 .8 3"
      stroke={c}
    />
  ),
  material: (c: ColorValue) => (
    <Path d="M4 8l8-4.5L20 8v8l-8 4.5L4 16zM4 8l8 4.5L20 8M12 12.5v8" stroke={c} />
  ),
  nota: (c: ColorValue) => (
    <Path
      d="M6 4.5h12A1.5 1.5 0 0 1 19.5 6v8.5l-5 5H6A1.5 1.5 0 0 1 4.5 18V6A1.5 1.5 0 0 1 6 4.5zM19.5 14.5h-5v5M8.5 9h7M8.5 12.5h4"
      stroke={c}
    />
  ),
  mapa: (c: ColorValue) => (
    <Path d="M9 4.5L3.5 6.5v13L9 17.5l6 2 5.5-2v-13L15 6.5zM9 4.5v13M15 6.5v13" stroke={c} />
  ),
  sinoDesligado: (c: ColorValue) => (
    <Path
      d="M8 5A6 6 0 0 1 18 9c0 2.6.5 4.4 1 5.6M6 9c0 6-2.5 7.5-2.5 7.5H16M10 20a2.2 2.2 0 0 0 4 0M4 4l16 16"
      stroke={c}
    />
  ),
  bastidores: (c: ColorValue) => (
    <Path
      d="M14.5 6.5a4 4 0 0 1 5-2.8l-2.6 2.6.8 2 2 .8 2.1-2.1a4 4 0 0 1-5.5 4.2L8 19.5a2.1 2.1 0 0 1-3-3l8.3-8.3c-.1-.6 0-1.2.2-1.7z"
      stroke={c}
    />
  ),
  filtro: (c: ColorValue) => <Path d="M4 7h16M7.5 12h9M10.5 17h3" stroke={c} />,
  inicio: (c: ColorValue, s: ColorValue = c) => (
    <>
      <Path d="M3 17h18M12 5.5v3M5.4 9.4l2 2M18.6 9.4l-2 2M8.5 20.5h7" stroke={c} />
      {meiaLua(12, 17, 4.5, s)}
    </>
  ),
  mais: (c: ColorValue) => (
    <>
      <Circle cx={5.5} cy={12} r={1.4} fill={c} stroke={c} />
      <Circle cx={12} cy={12} r={1.4} fill={c} stroke={c} />
      <Circle cx={18.5} cy={12} r={1.4} fill={c} stroke={c} />
    </>
  ),
} as const

export type NomeDoTraco = keyof typeof TRACOS

const ESCONDIDO_DO_LEITOR =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({
        accessible: false,
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
        'aria-hidden': true,
      } as const)

export function IconeDeTraco({
  nome,
  cor,
  tamanho = 22,
  traco = 1.75,
  corDoSol,
}: {
  nome: NomeDoTraco
  cor: ColorValue
  /** Cor da meia-lua dos ícones da casa (a aba aberta acende o sol); sem ela, a do traço. */
  corDoSol?: ColorValue
  tamanho?: number
  /** Espessura do traço (1,75; 2,1 na aba ativa, o sinal de peso além da cor). */
  traco?: number
}) {
  return (
    <Svg
      width={tamanho}
      height={tamanho}
      viewBox="0 0 24 24"
      fill="none"
      strokeWidth={traco}
      strokeLinecap="round"
      strokeLinejoin="round"
      // Decorativo: na web só `aria-hidden` (as props do celular viram atributos soltos no DOM).
      {...ESCONDIDO_DO_LEITOR}
    >
      {(TRACOS[nome] as (c: ColorValue, s?: ColorValue) => ReactNode)(cor, corDoSol ?? cor)}
    </Svg>
  )
}
