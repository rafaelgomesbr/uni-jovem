import type { Config } from '../config.ts'
import {
  correioDesligado,
  correioEmArquivo,
  correioResend,
  correioSmtp,
  type Correio,
} from './correio.ts'

/**
 * O envio de e-mail do ambiente (`EMAIL_MODO`). Fica aqui, fora do `index.ts`, porque as
 * tarefas diárias também enviam (e-mails da assinatura, ADR 0011) e precisam do mesmo envio.
 */
export function criarCorreio(c: Config): Correio {
  switch (c.EMAIL_MODO) {
    case 'smtp':
      return correioSmtp({
        host: c.SMTP_HOST!,
        porta: c.SMTP_PORTA,
        usuario: c.SMTP_USUARIO!,
        senha: c.SMTP_SENHA!,
        remetente: c.EMAIL_REMETENTE!,
      })
    case 'resend':
      return correioResend({ chave: c.RESEND_CHAVE!, remetente: c.EMAIL_REMETENTE! })
    case 'arquivo':
      return correioEmArquivo(c.NOTIFICADOR_ARQUIVO!)
    case 'desligado':
      return correioDesligado()
  }
}
