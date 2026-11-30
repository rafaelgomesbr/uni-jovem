import { MATRIZ, type Alvo } from '@uj/dominio'

import { ACOES_DA_MATRIZ } from '@/servicos/contratoDaFrequencia'
import { participacoesAtivas } from '@/servicos/contratoDasPontas'
import type { Membro } from '@/servicos/contrato'

import { usePode, usePodeEmAlgumMinisterio } from '../comunidade/permissoes'

type ChaveDaAcao = keyof typeof ACOES_DA_MATRIZ

/**
 * O ponto único entre as telas e a matriz para as ações da F23. Usa a ação nova quando o pacote
 * `@uj/dominio` tem (`aniversario.ver`, `frequencia.ver`, `resumo.ver`, D94); senão, a ação de hoje
 * com a mesma regra (`ACOES_DA_MATRIZ`). Nome de ação que mudar se ajusta em `ACOES_DA_MATRIZ`.
 */
function acaoDaMatriz(chave: ChaveDaAcao): readonly [string, string] {
  const { nova, igual } = ACOES_DA_MATRIZ[chave]
  const matriz = MATRIZ as unknown as Record<string, Record<string, unknown> | undefined>
  return matriz[nova[0]]?.[nova[1]] ? nova : igual
}

type Pergunta = (recurso: string, acao: string, alvo?: Alvo) => boolean
type PerguntaSemAlvo = (recurso: string, acao: string) => boolean

/** O que a pessoa vê da F23 na comunidade ativa (a API confere de novo e responde 403 ou 404). */
export function usePermissoesDaFrequencia() {
  const pode = usePode() as unknown as Pergunta
  const podeEmAlgum = usePodeEmAlgumMinisterio() as unknown as PerguntaSemAlvo
  const [recAniv, acaoAniv] = acaoDaMatriz('aniversario')
  const [recFreq, acaoFreq] = acaoDaMatriz('frequencia')
  const [recResumo, acaoResumo] = acaoDaMatriz('resumo')
  return {
    /** "Aniversariantes da semana": qualquer membro ativo. */
    verAniversarios: pode(recAniv, acaoAniv),
    /** "Quem está sumido": a organização ou quem lidera algum ministério. */
    verSumidos: podeEmAlgum(recFreq, acaoFreq),
    /** "Resumo do mês": só a organização. */
    verResumo: pode(recResumo, acaoResumo),
    /**
     * A frequência de UMA pessoa: a organização, quem lidera um ministério dela, ou ela mesma.
     * `ehVoce` vem da tela (a conta da sessão é a da ficha); a própria pessoa vale mesmo com a
     * ação de reserva, que não tem "só o próprio".
     */
    verFrequenciaDe: (membro: Pick<Membro, 'ministerios'>, ehVoce: boolean) =>
      ehVoce ||
      pode(recFreq, acaoFreq, {
        proprio: ehVoce,
        ministerioIds: participacoesAtivas(membro.ministerios).map((m) => m.id),
      }),
  }
}
