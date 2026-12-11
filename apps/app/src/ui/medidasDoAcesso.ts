import { ESPACO } from '@uj/tokens'

/**
 * Medidas da entrada (D63, D119) numa função pura: quanto céu fica entre a saudação e o cartão de
 * vidro, onde o sol nasce. O céu cede antes de qualquer ação: em aparelho baixo, com fonte grande ou
 * com o teclado aberto, o cartão sobe, e o botão "Entrar" continua à vista.
 */
export interface EntradaDasMedidas {
  /** Altura da janela e área segura de cima, em pt. */
  altura: number
  topo: number
  /** Escala da fonte do sistema (1 = padrão). */
  fonte: number
  tecladoAberto: boolean
}

export interface MedidasDoAcesso {
  /** Da saudação ao cartão. */
  folgaDoSol: number
  saudacaoEmUmaLinha: boolean
  /** Com o teclado aberto em aparelho baixo, a saudação sai para os dois campos caberem. */
  tituloVisivel: boolean
}

/** O céu do protótipo aprovado, entre a saudação e o cartão. */
export const CEU_CHEIO = 106
const CEU_MEDIO = 64

export function calcularMedidasDoAcesso({
  altura,
  topo,
  fonte,
  tecladoAberto,
}: EntradaDasMedidas): MedidasDoAcesso {
  const livre = altura - topo
  if (tecladoAberto) {
    return {
      folgaDoSol: ESPACO.e12,
      saudacaoEmUmaLinha: true,
      tituloVisivel: livre >= 740 && fonte < 1.2,
    }
  }
  const folgaDoSol =
    fonte >= 1.3 ? ESPACO.e24 : livre >= 740 ? CEU_CHEIO : livre >= 620 ? CEU_MEDIO : ESPACO.e24
  return { folgaDoSol, saudacaoEmUmaLinha: false, tituloVisivel: true }
}
