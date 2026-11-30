import type { GatewayDePagamento } from './gateway.ts'

/**
 * Adaptador do Asaas: SÓ O ESQUELETO (ADR 0011). Nada aqui chama a rede. Entra depois do
 * piloto, com CNPJ, contador e a conta no Asaas criados pelo dono (docs/runbooks/cobranca.md).
 *
 * O que falta, na ordem:
 *  1. Configuração: `ASAAS_CHAVE` (chave da API, só no .env do servidor) e `ASAAS_URL`
 *     (sandbox em homologação, produção só em produção). O segredo do aviso continua em
 *     `GATEWAY_AVISO_SEGREDO`, cadastrado também no painel do Asaas como "token de autenticação"
 *     do webhook (o Asaas o devolve no cabeçalho `asaas-access-token`).
 *  2. Cliente por igreja: `POST /v3/customers` com o nome e o CNPJ da igreja (a nota sai no nome
 *     dela) e o e-mail do admin; guardar o id do cliente numa coluna nova de `uj.assinaturas`.
 *  3. `criarCobranca`: `POST /v3/payments` com `customer`, `billingType: 'UNDEFINED'` (a igreja
 *     escolhe Pix, boleto ou cartão na página do Asaas), `value` em reais, `dueDate` (data do
 *     vencimento em America/Sao_Paulo), `description` com o nome da igreja e o período, e
 *     `externalReference` = `chaveDeIdempotencia` (antes de criar, buscar por ela em
 *     `GET /v3/payments?externalReference=` para não duplicar). Devolver `id` como `idExterno`,
 *     `invoiceUrl` como `link` e `tokenHash: null` (o link é do Asaas).
 *  4. `conferirAviso`: comparar `asaas-access-token` com o segredo em tempo constante
 *     (`segredoConfere` de `simulado.ts`); ler só `id` (do evento), `event` e `payment.id`;
 *     mapear `PAYMENT_RECEIVED` e `PAYMENT_CONFIRMED` para `pagamento_confirmado` e os demais
 *     (`PAYMENT_OVERDUE`, `PAYMENT_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED`...) para o próprio
 *     nome em minúsculas. NUNCA guardar o corpo: ele traz dados do pagador e do cartão. Antes
 *     de mapear para `pagamento_confirmado`, conferir `payment.value` e a moeda contra o valor da
 *     cobrança (pago a menos ou em outra moeda não confirma).
 *  4b. A chave de idempotência não leva o vencimento (`<comunidade>:<sequência>`): ele muda se a
 *     tarefa atrasar. Cobrança cancelada aqui (isenção, exclusão, mudança de plano, substituída)
 *     precisa ser cancelada também no Asaas (`DELETE /v3/payments/{id}`).
 *  4c. Aviso `desconhecida` (sem `processado_em`): pode ter chegado antes de a cobrança ser
 *     gravada. O banco aceita o mesmo aviso de novo depois; uma rotina na tarefa diária pede o
 *     reenvio (ou consulta o pagamento) dos que ficaram sem processar.
 *  5. Estorno e chargeback: hoje são registrados e ignorados. Decidir com o dono (e o contador)
 *     se voltam a assinatura para `em_atraso`.
 *  6. NFS-e: pelo próprio Asaas, configurada no painel (decisão do contador).
 *  7. Testes com o sandbox do Asaas em homologação, com o "sim" do dono.
 */
export function gatewayAsaas(): GatewayDePagamento {
  const naoImplementado = () =>
    new Error('O gateway Asaas ainda não foi implementado (ver docs/runbooks/cobranca.md).')
  return {
    nome: 'asaas',
    async criarCobranca() {
      throw naoImplementado()
    },
    conferirAviso() {
      // Sem implementação, nenhum aviso é aceito.
      return null
    },
  }
}
