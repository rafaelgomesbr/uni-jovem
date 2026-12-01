/**
 * Textos traduzíveis que vêm prontos de `@uj/dominio` (o pacote não depende do app, então não
 * usa `paraTraduzir`). O extrator e o teste dos catálogos somam estas chaves às achadas no código.
 */
import { NOME_DO_PAPEL } from '@uj/dominio'

export const CHAVES_FIXAS: readonly string[] = [...Object.values(NOME_DO_PAPEL)]
