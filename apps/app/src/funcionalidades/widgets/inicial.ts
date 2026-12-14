// Caminho relativo de propósito: o build do widget (expo-widgets) só resolve arquivos do projeto,
// e um import de pacote (`@uj/dominio`) viraria um módulo vazio na galeria de widgets.
import { NOME_DO_APP } from '../../../../../packages/dominio/src/produto'

import type { QuadroDoEncontro, QuadroParaResponder } from './conteudo'

/**
 * O que o widget mostra antes de o app mandar o primeiro quadro (na galeria e logo depois de
 * instalar) e depois de sair da conta: nunca um encontro de exemplo, que pareceria de verdade.
 * Em português porque o app ainda não disse o idioma; a primeira abertura troca pelo certo.
 */
export const QUADRO_INICIAL: QuadroDoEncontro = {
  tipo: 'fora',
  rotulo: '',
  hora: '',
  titulo: '',
  lugar: '',
  parte: '',
  parteConfirmada: false,
  linha: `Abra o ${NOME_DO_APP} para ver o próximo encontro`,
  ladoTitulo: '',
  ladoTexto: '',
  fracao: -1,
  acao: '',
  url: '',
  sol: 0.12,
  vazioTitulo: NOME_DO_APP,
  vazioTexto: 'Abra o app para ver o próximo encontro.',
}

export const RESPONDER_INICIAL: QuadroParaResponder = {
  tipo: 'fora',
  rotulo: 'Para responder',
  titulo: '',
  quando: '',
  parte: '',
  mais: '',
  acao: '',
  url: '',
  vazioTitulo: NOME_DO_APP,
  vazioTexto: 'Abra o app para ver o que espera você.',
}
