import { traduzirAgora, type Traduzir } from '@/i18n'
import { BiometriaRecusada } from '@/servicos/armazenamentoDoRefresh'
import { mensagemDoErro } from '@/servicos/erros'

/** Texto humano para falhas da biometria (sem termo técnico). `nome` já vem traduzido. */
export function mensagemDaBiometria(
  erro: unknown,
  nome: string,
  t: Traduzir = traduzirAgora,
): string {
  if (erro instanceof BiometriaRecusada) {
    return t('Não deu para confirmar o {{nome}}. Tente de novo ou deixe para depois.', { nome })
  }
  if (erro instanceof Error && !('mensagem' in erro)) {
    return t('Não foi possível ligar o {{nome}} agora. Tente de novo em instantes.', { nome })
  }
  return mensagemDoErro(erro)
}
