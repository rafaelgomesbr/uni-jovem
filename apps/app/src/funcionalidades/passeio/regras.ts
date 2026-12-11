import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { gravarPreferenciaLocal, lerPreferenciaLocal } from '@/estado/preferenciaLocal'
import { useSessao } from '@/estado/sessao'
import { paraTraduzir } from '@/i18n/traduzir'

/**
 * O passeio do primeiro acesso (D119): quatro paradas curtas sobre um Início de exemplo, desenhado
 * com as peças de verdade. Nada ali chama a API: "nada é enviado" é promessa da primeira tela.
 * Abre sozinho uma vez por conta neste aparelho e fica no Perfil para quem quiser rever.
 */

/** Cada lugar do Início de exemplo em que a luz pode parar. */
export type AlvoDoPasseio = 'destaque' | 'experimentar' | 'semana' | 'barra'

export interface PassoDoPasseio {
  alvo: AlvoDoPasseio
  titulo: string
  texto: string
  /** Na parada de experimentar, tocar no botão aceso funciona, e o passeio segue sozinho. */
  experimentar?: true
}

const SEMANA: PassoDoPasseio = {
  alvo: 'semana',
  titulo: paraTraduzir('Sua semana inteira'),
  // O exemplo não recebe toque: o texto não pede um que não responde (bug do painel, 11/12/2026).
  texto: paraTraduzir(
    'Os dias com um ponto têm encontro. No seu Início, é só escolher o dia para ver o que tem nele.',
  ),
}

const BARRA: PassoDoPasseio = {
  alvo: 'barra',
  titulo: paraTraduzir('Quatro lugares, e só'),
  texto: paraTraduzir(
    'Encontros na Agenda. Avisos e pessoas na Comunidade. Seus ajustes no Perfil.',
  ),
}

/** Quem organiza encontros vê o cartão de quem lidera; os demais, a convocação para responder. */
export type PapelNoPasseio = 'lider' | 'membro'

export const PASSOS: Readonly<Record<PapelNoPasseio, readonly PassoDoPasseio[]>> = {
  lider: [
    {
      alvo: 'destaque',
      titulo: paraTraduzir('Comece sempre por aqui'),
      texto: paraTraduzir('O próximo encontro fica no alto, com o que ainda falta resolver.'),
    },
    {
      alvo: 'experimentar',
      titulo: paraTraduzir('Um toque resolve'),
      texto: paraTraduzir('Davi ainda não respondeu. Toque em Lembrar Davi para experimentar.'),
      experimentar: true,
    },
    SEMANA,
    BARRA,
  ],
  membro: [
    {
      alvo: 'destaque',
      titulo: paraTraduzir('Comece sempre por aqui'),
      texto: paraTraduzir('O próximo encontro e a sua parte nele ficam no alto.'),
    },
    {
      alvo: 'experimentar',
      titulo: paraTraduzir('Chamaram você?'),
      texto: paraTraduzir('Responda com um toque. Toque em Aceitar para experimentar.'),
      experimentar: true,
    },
    SEMANA,
    BARRA,
  ],
}

/** Quanto o passeio espera depois de a pessoa experimentar, para ela ver o que aconteceu. */
export const ESPERA_DEPOIS_DE_EXPERIMENTAR = 1700

/** Boas-vindas com o sol baixo; ele sobe a cada parada e termina inteiro. */
export const SOL_DAS_BOAS_VINDAS = 0.25

export function alturaDoSolNaParada(parada: number, total: number): number {
  return 0.35 + (parada / total) * 0.5
}

export interface Retangulo {
  x: number
  y: number
  largura: number
  altura: number
}

/** A folga da luz em volta do que ela acende; na barra é menor, porque ela já flutua sozinha. */
export function folgaDaLuz(alvo: AlvoDoPasseio): number {
  return alvo === 'barra' ? 4 : 8
}

/** Distância entre a luz e o balão. */
const ENTRE_A_LUZ_E_O_BALAO = 18
/** O balão nunca encosta na borda da tela. */
const FOLGA_DA_TELA = 12
/** Onde o topo do alvo gosta de ficar, abaixo da linha da comunidade. */
const TOPO_DO_ALVO = 170

/**
 * Quanto o Início de exemplo sobe para o alvo e o balão caberem juntos. A altura do balão entra na
 * conta: com fonte grande ele cresce, e sem isso cobriria justamente o que está explicando.
 */
export function rolagemParaOAlvo({
  alvo,
  alturaDoBalao,
  alturaDaTela,
  topoSeguro,
}: {
  alvo: Retangulo
  alturaDoBalao: number
  alturaDaTela: number
  topoSeguro: number
}): number {
  const abaixo = alvo.altura + 2 * ENTRE_A_LUZ_E_O_BALAO + alturaDoBalao + FOLGA_DA_TELA
  const topo = Math.max(topoSeguro + FOLGA_DA_TELA, Math.min(TOPO_DO_ALVO, alturaDaTela - abaixo))
  return Math.max(0, alvo.y - topo)
}

/** Topo do balão: abaixo da luz; sem espaço, acima; sem espaço nos dois, o mais alto que der. */
export function topoDoBalao({
  luz,
  alturaDoBalao,
  alturaDaTela,
  topoSeguro,
}: {
  luz: Retangulo
  alturaDoBalao: number
  alturaDaTela: number
  topoSeguro: number
}): number {
  const abaixo = luz.y + luz.altura + ENTRE_A_LUZ_E_O_BALAO
  if (abaixo + alturaDoBalao <= alturaDaTela - FOLGA_DA_TELA) return abaixo
  return Math.max(topoSeguro + FOLGA_DA_TELA, luz.y - alturaDoBalao - ENTRE_A_LUZ_E_O_BALAO)
}

// ------------------------------------------------------------------ uma vez por conta

const chave = (contaId: string) => `uj.passeio.${contaId}`

/**
 * Esta conta já viu (ou dispensou) o passeio neste aparelho? `null` enquanto não se sabe. "Agora
 * não" também conta: quem não quis não é perguntado de novo.
 */
export function usePasseioVisto(): { visto: boolean | null; marcarComoVisto: () => void } {
  const { conta } = useSessao()
  const contaId = conta?.id ?? ''
  const consultas = useQueryClient()
  const chaveDeCache = ['local', 'passeio', contaId] as const
  const guardado = useQuery({
    queryKey: chaveDeCache,
    queryFn: async () => (await lerPreferenciaLocal<boolean>(chave(contaId))) === true,
    enabled: contaId !== '',
    staleTime: Infinity,
  })
  const marcar = useMutation({
    mutationFn: async () => {
      consultas.setQueryData(chaveDeCache, true)
      await gravarPreferenciaLocal(chave(contaId), true)
    },
  })
  return { visto: guardado.data ?? null, marcarComoVisto: () => marcar.mutate() }
}
