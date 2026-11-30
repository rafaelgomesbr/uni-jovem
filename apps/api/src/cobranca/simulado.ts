import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { gerarToken, hashDeToken } from '../autenticacao/cripto.ts'
import type { Ambiente } from '../config.ts'
import type { AvisoConferido, GatewayDePagamento } from './gateway.ts'

/**
 * Gateway simulado do protótipo (ADR 0011). Não fala com ninguém de fora: a cobrança ganha um
 * identificador local e um link para a página `/pagar/:token` da própria API, que tem o botão
 * "Simular pagamento" e só existe fora da produção.
 *
 * O aviso tem o mesmo formato que o adaptador real vai produzir depois de conferir o do gateway:
 * `{ id, tipo, cobranca }` com o segredo no cabeçalho `x-uj-aviso-segredo`.
 */

export const CABECALHO_DO_SEGREDO = 'x-uj-aviso-segredo'

/** Compara em tempo constante, inclusive no tamanho: os dois lados viram SHA-256 antes. */
export function segredoConfere(
  recebido: string | undefined,
  esperado: string | undefined,
): boolean {
  if (!recebido || !esperado) return false
  const a = createHash('sha256').update(recebido, 'utf8').digest()
  const b = createHash('sha256').update(esperado, 'utf8').digest()
  return timingSafeEqual(a, b)
}

const corpoDoAviso = z.object({
  id: z.string().trim().min(1).max(120),
  tipo: z.string().trim().min(1).max(60),
  cobranca: z.string().trim().min(1).max(120),
})

export function gatewaySimulado(opcoes: {
  urlPublica: string
  segredoDoAviso: string | undefined
  ambiente: Ambiente
}): GatewayDePagamento {
  return {
    nome: 'simulado',
    async criarCobranca() {
      // 128 bits: o link não é o id da cobrança e não dá para adivinhar.
      const token = gerarToken(16)
      return {
        idExterno: `sim_${randomBytes(12).toString('hex')}`,
        link: `${opcoes.urlPublica.replace(/\/$/, '')}/pagar/${token}`,
        tokenHash: hashDeToken(token),
      }
    },
    conferirAviso(cabecalhos, corpo): AvisoConferido | null {
      // Em produção o simulado não aceita aviso nenhum: lá só vale o gateway real.
      if (opcoes.ambiente === 'producao') return null
      const bruto = cabecalhos[CABECALHO_DO_SEGREDO]
      const recebido = Array.isArray(bruto) ? bruto[0] : bruto
      if (!segredoConfere(recebido, opcoes.segredoDoAviso)) return null
      const r = corpoDoAviso.safeParse(corpo)
      if (!r.success) return null
      return { idExterno: r.data.id, tipo: r.data.tipo, cobrancaIdExterno: r.data.cobranca }
    },
  }
}
