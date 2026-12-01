/**
 * Textos traduzíveis que vêm prontos de `@uj/dominio` (o pacote não depende do app, então não
 * usa `paraTraduzir`). O extrator e o teste dos catálogos somam estas chaves às achadas no código.
 */
import {
  AREAS_DE_INTERESSE,
  FUNCOES_DA_BANDA,
  GRUPOS_DE_INTERESSE,
  MENSAGENS_DO_LINK,
  NOME_DO_ACOMPANHAMENTO,
  NOME_DO_ENCONTRO_GERAL,
  NOME_DO_PAPEL,
} from '@uj/dominio'
import { CORES_DO_AVATAR, NOME_DO_ICONE_DO_AVATAR } from '@uj/tokens'

export const CHAVES_FIXAS: readonly string[] = [
  ...Object.values(NOME_DO_PAPEL),
  // "Geral (toda a igreja)": o encontro sem ministério (escolha e etiqueta, `ministerios/textos.ts`).
  NOME_DO_ENCONTRO_GERAL,
  // Os nomes dos ícones e das cores do avatar (`@uj/tokens`), lidos na grade de escolha.
  ...Object.values(NOME_DO_ICONE_DO_AVATAR),
  ...Object.values(CORES_DO_AVATAR).map((c) => c.nome),
  // As funções da banda (pílulas dos instrumentos, grupos da banda) e os motivos de um link de
  // música recusado: o valor gravado fica em português, a tela traduz com `t(funcao)`.
  ...FUNCOES_DA_BANDA,
  ...Object.values(MENSAGENS_DO_LINK),
  // As áreas de "Tenho interesse" (nome, descrição e grupo) e os estados do acompanhamento.
  ...AREAS_DE_INTERESSE.flatMap((a) => [a.nome, a.descricao]),
  ...GRUPOS_DE_INTERESSE.map((g) => g.nome),
  ...Object.values(NOME_DO_ACOMPANHAMENTO),
]
