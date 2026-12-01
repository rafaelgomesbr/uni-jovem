import { permite, type FuncaoNoMinisterio, type Papel } from '@uj/dominio'
import { useQuery, useQueryClient } from '@tanstack/react-query'

import { NOME_DO_APP } from '@/constantes'
import { CHAVES } from '@/estado/clienteDeConsulta'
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

import { comecoDaMensagem } from '../comunidade/LinkCompartilhavel'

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
/** O texto que vai junto do link no WhatsApp (e em qualquer app de mensagem), com quem convidou. */
export function mensagemDoConviteDoMinisterio(
  funcao: FuncaoNoMinisterio,
  ministerio: string,
  igreja: string,
  quemConvida?: string | null,
): string {
  const para =
    funcao === 'lider'
      ? `para ser líder do ministério ${ministerio}`
      : `para o ministério ${ministerio}`
  return `${comecoDaMensagem(quemConvida)} ${para}, na igreja ${igreja}, no app ${NOME_DO_APP}. Toque no link para entrar (se ainda não tiver o app, o link mostra como baixar):`
}

/**
 * Quem entra direto e quem vira pedido, coerente com quem criou: o convite do admin deixa entrar
 * quem ainda não é da igreja; o do organizador ou do líder vira pedido para a organização aprovar.
 */
export function quemEntraDireto(papelDeQuemCriou: Papel | null | undefined, igreja: string) {
  return papelDeQuemCriou === 'admin'
    ? `Quem abrir o link entra direto no ministério, mesmo quem ainda não é da ${igreja}.`
    : `Quem já é da ${igreja} entra direto no ministério. Quem ainda não é manda um pedido, e a organização aprova.`
}

/** O que o botão Criar vai fazer, em uma frase, com o padrão escrito (nada escondido). */
export function resumoDoConviteDoMinisterio(
  funcao: FuncaoNoMinisterio,
  quantas: Quantas,
  validadeDias: number,
): string {
  const como = funcao === 'lider' ? 'líder do ministério' : 'membro do ministério'
  const dias = validadeDias === 1 ? '1 dia' : `${validadeDias} dias`
  const para = quantas === 'uma' ? 'para uma pessoa' : `para até ${USOS_DE.varias} pessoas`
  return `Entra como ${como}. O link vale ${dias}, ${para}.`
}

/** "Para uma pessoa. Ainda ninguém usou." / "3 de 30 pessoas já usaram." */
export function usosDoConvite(c: Pick<ConviteAbertoDoMinisterio, 'usos' | 'usosMaximos'>) {
  if (c.usosMaximos <= 1) {
    return c.usos > 0 ? 'Para uma pessoa. Já foi usado.' : 'Para uma pessoa. Ainda ninguém usou.'
  }
  if (c.usos === 0) return `Para até ${c.usosMaximos} pessoas. Ainda ninguém usou.`
  if (c.usos === 1) return `1 de ${c.usosMaximos} pessoas já usou.`
  return `${c.usos} de ${c.usosMaximos} pessoas já usaram.`
}

/** A legenda da linha do convite aberto: quantas pessoas usaram, até quando e quem criou. */
export function descreverConviteAberto(c: ConviteAbertoDoMinisterio): string {
  const partes = [usosDoConvite(c), `Vale até ${formatarData(c.expiraEm)}.`]
  if (c.criadoPorMim) partes.push('Criado por você.')
  return partes.join(' ')
}

export const TITULO_DA_FUNCAO_DO_CONVITE: Readonly<Record<FuncaoNoMinisterio, string>> = {
  membro: 'Convite de membro',
  lider: 'Convite de líder',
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
