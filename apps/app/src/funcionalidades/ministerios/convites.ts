import { permite, type FuncaoNoMinisterio, type Idioma, type Papel } from '@uj/dominio'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { NOME_DO_APP } from '@/constantes'
import { CHAVES } from '@/estado/clienteDeConsulta'
import { traduzirAgora } from '@/i18n/idiomaAtivo'
import { paraTraduzir, type Traduzir } from '@/i18n/traduzir'
import { api } from '@/servicos/api'
import {
  lerConvitesAbertos,
  ROTAS_DOS_CONVITES_DO_MINISTERIO as ROTAS,
  USOS_DE_UMA_PESSOA,
  USOS_DE_VARIAS_PESSOAS,
  type ConviteAbertoDoMinisterio,
  type ConviteDoMinisterioCriado,
  type PedidoDeConviteDoMinisterio,
} from '@/servicos/contratoDosConvites'
import type { DetalheDoMinisterio } from '@/servicos/contratoDosMinisterios'
import { formatarData } from '@/utilidades/formatos'

/** "Para quantas pessoas": uma (1 uso) ou várias, para mandar num grupo (30 usos). O de líder é uma. */
export type Quantas = 'uma' | 'varias'

export const USOS_DE: Readonly<Record<Quantas, number>> = {
  uma: USOS_DE_UMA_PESSOA,
  varias: USOS_DE_VARIAS_PESSOAS,
}

/**
 * Quem vê "Convidar para o ministério" e com que funções, pela matriz de `@uj/dominio`:
 * `ministerio.convidar` (organização ou líder DESTE ministério) e, para prometer liderança,
 * `ministerio.nomear_lider` (só a organização). Ministério arquivado e comunidade só para consulta
 * (ADR 0011) não convidam. Quando a API manda `possoConvidar`, é ela que decide se aparece; a
 * interface só esconde, quem confere de verdade é a API.
 */
export function quemConvidaNoMinisterio({
  papel,
  ministerio: m,
  soConsulta,
}: {
  papel: Papel | null | undefined
  ministerio: Pick<DetalheDoMinisterio, 'id' | 'arquivado' | 'minhaFuncao' | 'possoConvidar'>
  soConsulta: boolean
}): { pode: boolean; funcoes: FuncaoNoMinisterio[] } {
  // A liderança vem do próprio detalhe (`minhaFuncao`), que é mais novo que a lista do `GET /eu`.
  const ator = {
    papel: papel ?? null,
    designacoes: [],
    proprietarioComDoisFatores: false,
    ministeriosQueLidera: m.minhaFuncao === 'lider' ? [m.id] : [],
  }
  const alvo = { proprio: false, ministerioId: m.id }
  const pela = m.possoConvidar ?? permite(ator, 'ministerio', 'convidar', alvo)
  return {
    pode: pela && !m.arquivado && !soConsulta,
    funcoes: permite(ator, 'ministerio', 'nomear_lider', alvo) ? ['membro', 'lider'] : ['membro'],
  }
}
/**
 * O texto que vai junto do link no WhatsApp (e em qualquer app de mensagem), com quem convidou.
 * Frase inteira por caso (D102): com e sem o nome de quem convida, para líder e para membro.
 */
export function mensagemDoConviteDoMinisterio(
  funcao: FuncaoNoMinisterio,
  ministerio: string,
  igreja: string,
  quemConvida?: string | null,
  t: Traduzir = traduzirAgora,
): string {
  const nome = quemConvida?.trim()
  const opcoes = { nome: nome ?? '', ministerio, igreja, app: NOME_DO_APP }
  if (funcao === 'lider') {
    return nome
      ? t(
          '{{nome}} convidou você para ser líder do ministério {{ministerio}}, na igreja {{igreja}}, no app {{app}}. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
          opcoes,
        )
      : t(
          'Você foi convidado ou convidada para ser líder do ministério {{ministerio}}, na igreja {{igreja}}, no app {{app}}. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
          opcoes,
        )
  }
  return nome
    ? t(
        '{{nome}} convidou você para o ministério {{ministerio}}, na igreja {{igreja}}, no app {{app}}. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
        opcoes,
      )
    : t(
        'Você foi convidado ou convidada para o ministério {{ministerio}}, na igreja {{igreja}}, no app {{app}}. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):',
        opcoes,
      )
}

/**
 * Quem entra direto e quem vira pedido, coerente com quem criou: o convite do admin deixa entrar
 * quem ainda não é da igreja; o do organizador ou do líder vira pedido para a organização aprovar.
 */
export function quemEntraDireto(
  papelDeQuemCriou: Papel | null | undefined,
  igreja: string,
  t: Traduzir = traduzirAgora,
) {
  return papelDeQuemCriou === 'admin'
    ? t('Quem abrir o link entra direto no ministério, mesmo quem ainda não é da {{igreja}}.', {
        igreja,
      })
    : t(
        'Quem já é da {{igreja}} entra direto no ministério. Quem ainda não é manda um pedido, e a organização aprova.',
        { igreja },
      )
}

/** O que o botão Criar vai fazer, em uma frase, com o padrão escrito (nada escondido). */
export function resumoDoConviteDoMinisterio(
  funcao: FuncaoNoMinisterio,
  quantas: Quantas,
  validadeDias: number,
  t: Traduzir = traduzirAgora,
): string {
  const como = funcao === 'lider' ? t('líder do ministério') : t('membro do ministério')
  const dias = t('1 dia', { n: validadeDias, plural: '{{n}} dias' })
  const para =
    quantas === 'uma' ? t('para uma pessoa') : t('para até {{n}} pessoas', { n: USOS_DE.varias })
  return t('Entra como {{como}}. O link vale {{dias}}, {{para}}.', { como, dias, para })
}

/** "Para uma pessoa. Ainda ninguém usou." / "3 de 30 pessoas já usaram." */
export function usosDoConvite(
  c: Pick<ConviteAbertoDoMinisterio, 'usos' | 'usosMaximos'>,
  t: Traduzir = traduzirAgora,
) {
  if (c.usosMaximos <= 1) {
    return c.usos > 0
      ? t('Para uma pessoa. Já foi usado.')
      : t('Para uma pessoa. Ainda ninguém usou.')
  }
  if (c.usos === 0) return t('Para até {{n}} pessoas. Ainda ninguém usou.', { n: c.usosMaximos })
  if (c.usos === 1) return t('1 de {{n}} pessoas já usou.', { n: c.usosMaximos })
  return t('{{usos}} de {{n}} pessoas já usaram.', { usos: c.usos, n: c.usosMaximos })
}

/** A legenda da linha do convite aberto: quantas pessoas usaram, até quando e quem criou. */
export function descreverConviteAberto(
  c: ConviteAbertoDoMinisterio,
  t: Traduzir = traduzirAgora,
  idioma?: Idioma,
): string {
  const partes = [
    usosDoConvite(c, t),
    t('Vale até {{data}}.', { data: formatarData(c.expiraEm, idioma) }),
  ]
  if (c.criadoPorMim) partes.push(t('Criado por você.'))
  return partes.join(' ')
}

/** Em português (D102): quem mostra traduz com `t(...)`. */
export const TITULO_DA_FUNCAO_DO_CONVITE: Readonly<Record<FuncaoNoMinisterio, string>> = {
  membro: paraTraduzir('Convite de membro'),
  lider: paraTraduzir('Convite de líder'),
}

/** A chave fica debaixo do detalhe do ministério: mexer no ministério relê os convites também. */
export const chaveDosConvites = (comunidadeId: string, ministerioId: string) =>
  [...CHAVES.ministerio(comunidadeId, ministerioId), 'convites'] as const

/** `GET .../convites`: os convites abertos do ministério (só para quem pode criar). */
export function useConvitesDoMinisterio(
  comunidadeId: string,
  ministerioId: string,
  ativo: boolean,
) {
  return useQuery({
    queryKey: chaveDosConvites(comunidadeId, ministerioId),
    queryFn: async () =>
      lerConvitesAbertos(
        await api.get<Parameters<typeof lerConvitesAbertos>[0]>(
          ROTAS.lista(comunidadeId, ministerioId),
        ),
      ),
    enabled: ativo,
  })
}

export const chamadasDosConvites = {
  criar: (comunidadeId: string, ministerioId: string, pedido: PedidoDeConviteDoMinisterio) =>
    api.post<ConviteDoMinisterioCriado>(ROTAS.lista(comunidadeId, ministerioId), pedido),
  cancelar: (comunidadeId: string, ministerioId: string, conviteId: string) =>
    api.delete<unknown>(ROTAS.um(comunidadeId, ministerioId, conviteId)),
}

export function useInvalidarConvites(comunidadeId: string, ministerioId: string) {
  const consultas = useQueryClient()
  return () =>
    consultas.invalidateQueries({ queryKey: chaveDosConvites(comunidadeId, ministerioId) })
}
