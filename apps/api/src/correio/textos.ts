import { NOME_DO_APP, type Idioma } from '@uj/dominio'
import { criarTradutor, LOCAL_DO_INTL } from '../idiomas/traducao.ts'

/**
 * Assunto e texto de cada e-mail, em português, inglês e espanhol (D102, F25-E02). Quem envia
 * escolhe o idioma: o da conta de quem recebe; sem conta (cadastro, convite por e-mail) ou sem
 * escolha na conta, o do pedido (`Accept-Language`). Texto puro, sem travessão.
 *
 * As chaves com quebra de linha (`\n`) guardam a quebra que o português já tinha: o texto em
 * português sai igual ao de antes.
 */

const EN = {
  // Comum
  'Olá!': 'Hello!',
  'Olá, {{nome}}!': 'Hello, {{nome}}!',
  'Olá,': 'Hello,',
  'Se você não pediu este código, ignore esta mensagem.':
    'If you did not ask for this code, you can ignore this message.',

  // Alerta de segurança (2FA bloqueado)
  'Alerta de segurança do {{app}}': '{{app}} security alert',
  'Houve várias tentativas de código de verificação erradas na sua conta.':
    'There were several tries with a wrong verification code on your account.',
  'Por segurança, o código extra ao entrar ficou bloqueado por {{minutos}} minutos.':
    'To keep you safe, the extra code to sign in is blocked for {{minutos}} minutes.',
  'Se não foi você, alguém pode conhecer a sua senha: troque-a assim que puder,\nem Perfil > Segurança ou pela opção "Esqueci a senha".':
    'If this was not you, someone may know your password. Change it as soon as you can,\nin Profile > Security or with "Forgot password".',

  // Redefinição de senha
  'Redefinição de senha do {{app}}': 'Reset your {{app}} password',
  'Recebemos um pedido para redefinir a senha da sua conta no {{app}}.':
    'We got a request to reset the password of your {{app}} account.',
  'Para criar uma senha nova, abra este link em até {{minutos}} minutos:':
    'To create a new password, open this link within {{minutos}} minutes:',
  'Se não foi você, ignore esta mensagem. Sua senha atual continua valendo.':
    'If this was not you, ignore this message. Your current password still works.',

  // Convite, e-mail que já tem conta
  'Seu convite para o {{app}}': 'Your invitation to {{app}}',
  'Você recebeu um convite, mas este e-mail já tem conta no {{app}}.':
    'You got an invitation, but this email already has a {{app}} account.',
  'Entre com a sua conta e abra o link do convite de novo para aceitar.':
    'Sign in to your account and open the invitation link again to accept it.',
  'Se você não pediu isto, ignore esta mensagem.':
    'If you did not ask for this, ignore this message.',

  // Código de verificação
  'Seu código de verificação do {{app}}': 'Your {{app}} verification code',
  'Seu código de verificação é {{codigo}}.': 'Your verification code is {{codigo}}.',
  'Ele vale por {{minutos}} minutos.': 'It is valid for {{minutos}} minutes.',
  'Este e-mail já tem conta no {{app}}. Se você esqueceu a senha, use\n"Esqueci a senha" na tela Entrar.':
    'This email already has a {{app}} account. If you forgot your password, use\n"Forgot password" on the Sign in screen.',

  // Conta excluída
  'Sua conta no {{app}} foi excluída': 'Your {{app}} account was deleted',
  'Sua conta no {{app}} foi excluída, como você pediu. Seus dados pessoais foram apagados\ne, onde você aparecia, agora aparece "Pessoa removida".':
    'Your {{app}} account was deleted, as you asked. Your personal data was erased,\nand where your name used to be, it now says "Removed person".',
  'Se não foi você, responda a este e-mail o quanto antes.':
    'If this was not you, reply to this email as soon as you can.',

  // Google ou Apple conectado
  '{{provedor}} conectado à sua conta': '{{provedor}} connected to your account',
  'Uma conta {{provedor}} foi conectada à sua conta do {{app}}. A partir de agora, dá para\nentrar também com o {{provedor}}.':
    'A {{provedor}} account was connected to your {{app}} account. From now on, you can\nalso sign in with {{provedor}}.',
  'Se não foi você, troque sua senha pela opção "Esqueci a senha" e desconecte o {{provedor}}\nem Perfil > Segurança.':
    'If this was not you, change your password with "Forgot password" and disconnect {{provedor}}\nin Profile > Security.',

  // Convite por e-mail
  'Você foi convidado para o {{app}}': 'You are invited to {{app}}',
  'Você recebeu um convite para participar de uma comunidade no {{app}}.':
    'You got an invitation to join a community on {{app}}.',
  'Abra o link para aceitar (vale até {{data}}):':
    'Open the link to accept it (valid until {{data}}):',
  'Se você não esperava este convite, pode ignorar esta mensagem.':
    'If you were not expecting this invitation, you can ignore this message.',

  // Cobrança da assinatura
  Igreja: 'Church',
  Congregação: 'Congregation',
  mensal: 'monthly',
  anual: 'yearly',
  'Para pagar (Pix, boleto ou cartão), use este link: {{link}}':
    'To pay (Pix, boleto or card), use this link: {{link}}',
  'O pagamento é feito fora do app. Se a igreja já pagou, desconsidere esta mensagem.':
    'Payment is made outside the app. If the church has already paid, please ignore this message.',
  'Equipe {{app}}': 'The {{app}} team',
  '{{app}}: assinatura de {{comunidade}}': '{{app}}: subscription for {{comunidade}}',
  'A assinatura do {{app}} da comunidade {{comunidade}} (plano {{plano}}, {{ciclo}}) tem uma cobrança de {{valor}}, com vencimento em {{vencimento}}.':
    'The {{app}} subscription of the community {{comunidade}} ({{plano}} plan, {{ciclo}}) has a charge of {{valor}}, due on {{vencimento}}.',
  '{{app}}: {{comunidade}} está só para consulta': '{{app}}: {{comunidade}} is now view only',
  'A comunidade {{comunidade}} ficou só para consulta, porque a cobrança de {{valor}} (vencida em {{vencimento}}) não foi paga.':
    'The community {{comunidade}} is now view only, because the charge of {{valor}} (due on {{vencimento}}) was not paid.',
  'Nada foi apagado: todos continuam vendo encontros, escalas e repertório, e cada pessoa continua podendo exportar ou excluir os próprios dados. Só não dá para criar nem editar.':
    'Nothing was erased: everyone can still see meetings, serving schedules and song lists, and each person can still export or delete their own data. Only creating and editing are off.',
  'Assim que o pagamento for confirmado, tudo volta ao normal na hora.':
    'As soon as the payment is confirmed, everything goes back to normal right away.',
  '{{app}}: cobrança de {{comunidade}} em aberto': '{{app}}: unpaid charge for {{comunidade}}',
  'A cobrança de {{valor}} da comunidade {{comunidade}} venceu em {{vencimento}} e ainda não aparece como paga.':
    'The charge of {{valor}} for the community {{comunidade}} was due on {{vencimento}} and is not showing as paid yet.',
  'Até {{prazo}}, tudo continua funcionando. Depois disso, a comunidade fica só para consulta: ninguém perde dados e todos continuam vendo tudo, mas não dá para criar nem editar.':
    'Until {{prazo}}, everything keeps working. After that, the community becomes view only: no one loses data and everyone can still see everything, but creating and editing are off.',
} as const satisfies Record<string, string>

type Chave = keyof typeof EN

const ES: Readonly<Record<Chave, string>> = {
  'Olá!': '¡Hola!',
  'Olá, {{nome}}!': '¡Hola, {{nome}}!',
  'Olá,': 'Hola:',
  'Se você não pediu este código, ignore esta mensagem.':
    'Si no pediste este código, puedes ignorar este mensaje.',

  'Alerta de segurança do {{app}}': 'Alerta de seguridad de {{app}}',
  'Houve várias tentativas de código de verificação erradas na sua conta.':
    'Hubo varios intentos con un código de verificación equivocado en tu cuenta.',
  'Por segurança, o código extra ao entrar ficou bloqueado por {{minutos}} minutos.':
    'Por seguridad, el código extra para entrar quedó bloqueado por {{minutos}} minutos.',
  'Se não foi você, alguém pode conhecer a sua senha: troque-a assim que puder,\nem Perfil > Segurança ou pela opção "Esqueci a senha".':
    'Si no fuiste tú, alguien puede conocer tu contraseña: cámbiala lo antes posible,\nen Perfil > Seguridad o con la opción "Olvidé la contraseña".',

  'Redefinição de senha do {{app}}': 'Cambio de contraseña de {{app}}',
  'Recebemos um pedido para redefinir a senha da sua conta no {{app}}.':
    'Recibimos un pedido para cambiar la contraseña de tu cuenta en {{app}}.',
  'Para criar uma senha nova, abra este link em até {{minutos}} minutos:':
    'Para crear una contraseña nueva, abre este enlace en los próximos {{minutos}} minutos:',
  'Se não foi você, ignore esta mensagem. Sua senha atual continua valendo.':
    'Si no fuiste tú, ignora este mensaje. Tu contraseña actual sigue funcionando.',

  'Seu convite para o {{app}}': 'Tu invitación a {{app}}',
  'Você recebeu um convite, mas este e-mail já tem conta no {{app}}.':
    'Recibiste una invitación, pero este correo ya tiene cuenta en {{app}}.',
  'Entre com a sua conta e abra o link do convite de novo para aceitar.':
    'Entra con tu cuenta y abre de nuevo el enlace de la invitación para aceptarla.',
  'Se você não pediu isto, ignore esta mensagem.': 'Si no pediste esto, ignora este mensaje.',

  'Seu código de verificação do {{app}}': 'Tu código de verificación de {{app}}',
  'Seu código de verificação é {{codigo}}.': 'Tu código de verificación es {{codigo}}.',
  'Ele vale por {{minutos}} minutos.': 'Vale por {{minutos}} minutos.',
  'Este e-mail já tem conta no {{app}}. Se você esqueceu a senha, use\n"Esqueci a senha" na tela Entrar.':
    'Este correo ya tiene cuenta en {{app}}. Si olvidaste la contraseña, usa\n"Olvidé la contraseña" en la pantalla Entrar.',

  'Sua conta no {{app}} foi excluída': 'Tu cuenta en {{app}} fue eliminada',
  'Sua conta no {{app}} foi excluída, como você pediu. Seus dados pessoais foram apagados\ne, onde você aparecia, agora aparece "Pessoa removida".':
    'Tu cuenta en {{app}} fue eliminada, como pediste. Tus datos personales fueron borrados\ny, donde aparecías, ahora aparece "Persona eliminada".',
  'Se não foi você, responda a este e-mail o quanto antes.':
    'Si no fuiste tú, responde a este correo lo antes posible.',

  '{{provedor}} conectado à sua conta': '{{provedor}} conectado a tu cuenta',
  'Uma conta {{provedor}} foi conectada à sua conta do {{app}}. A partir de agora, dá para\nentrar também com o {{provedor}}.':
    'Una cuenta de {{provedor}} fue conectada a tu cuenta de {{app}}. Desde ahora, también\npuedes entrar con {{provedor}}.',
  'Se não foi você, troque sua senha pela opção "Esqueci a senha" e desconecte o {{provedor}}\nem Perfil > Segurança.':
    'Si no fuiste tú, cambia tu contraseña con la opción "Olvidé la contraseña" y desconecta {{provedor}}\nen Perfil > Seguridad.',

  'Você foi convidado para o {{app}}': 'Te invitaron a {{app}}',
  'Você recebeu um convite para participar de uma comunidade no {{app}}.':
    'Recibiste una invitación para participar en una comunidad en {{app}}.',
  'Abra o link para aceitar (vale até {{data}}):':
    'Abre el enlace para aceptarla (vale hasta el {{data}}):',
  'Se você não esperava este convite, pode ignorar esta mensagem.':
    'Si no esperabas esta invitación, puedes ignorar este mensaje.',

  Igreja: 'Iglesia',
  Congregação: 'Congregación',
  mensal: 'mensual',
  anual: 'anual',
  'Para pagar (Pix, boleto ou cartão), use este link: {{link}}':
    'Para pagar (Pix, boleto o tarjeta), usa este enlace: {{link}}',
  'O pagamento é feito fora do app. Se a igreja já pagou, desconsidere esta mensagem.':
    'El pago se hace fuera de la app. Si la iglesia ya pagó, ignora este mensaje.',
  'Equipe {{app}}': 'Equipo de {{app}}',
  '{{app}}: assinatura de {{comunidade}}': '{{app}}: suscripción de {{comunidade}}',
  'A assinatura do {{app}} da comunidade {{comunidade}} (plano {{plano}}, {{ciclo}}) tem uma cobrança de {{valor}}, com vencimento em {{vencimento}}.':
    'La suscripción de {{app}} de la comunidad {{comunidade}} (plan {{plano}}, {{ciclo}}) tiene un cobro de {{valor}}, con vencimiento el {{vencimento}}.',
  '{{app}}: {{comunidade}} está só para consulta':
    '{{app}}: {{comunidade}} quedó solo para consulta',
  'A comunidade {{comunidade}} ficou só para consulta, porque a cobrança de {{valor}} (vencida em {{vencimento}}) não foi paga.':
    'La comunidad {{comunidade}} quedó solo para consulta, porque el cobro de {{valor}} (vencido el {{vencimento}}) no fue pagado.',
  'Nada foi apagado: todos continuam vendo encontros, escalas e repertório, e cada pessoa continua podendo exportar ou excluir os próprios dados. Só não dá para criar nem editar.':
    'No se borró nada: todos siguen viendo encuentros, turnos y repertorio, y cada persona puede seguir exportando o eliminando sus propios datos. Solo no se puede crear ni editar.',
  'Assim que o pagamento for confirmado, tudo volta ao normal na hora.':
    'En cuanto se confirme el pago, todo vuelve a la normalidad al instante.',
  '{{app}}: cobrança de {{comunidade}} em aberto': '{{app}}: cobro pendiente de {{comunidade}}',
  'A cobrança de {{valor}} da comunidade {{comunidade}} venceu em {{vencimento}} e ainda não aparece como paga.':
    'El cobro de {{valor}} de la comunidad {{comunidade}} venció el {{vencimento}} y todavía no aparece como pagado.',
  'Até {{prazo}}, tudo continua funcionando. Depois disso, a comunidade fica só para consulta: ninguém perde dados e todos continuam vendo tudo, mas não dá para criar nem editar.':
    'Hasta el {{prazo}}, todo sigue funcionando. Después, la comunidad queda solo para consulta: nadie pierde datos y todos siguen viendo todo, pero no se puede crear ni editar.',
}

/** O tradutor dos e-mails; `{{app}}` já vem preenchido. */
const traduzir = criarTradutor<Chave>('e-mail', { en: EN, es: ES })

export function textoDoEmail(
  idioma: Idioma,
  chave: Chave,
  variaveis: Record<string, string | number> = {},
): string {
  return traduzir(idioma, chave, { app: NOME_DO_APP, ...variaveis })
}

export interface TextoDeEmail {
  assunto: string
  corpo: string
}

/** Data curta (14/11/2026) no fuso de São Paulo, na ordem dia, mês e ano nos três idiomas. */
export function dataDoEmail(d: Date, idioma: Idioma): string {
  return new Intl.DateTimeFormat(LOCAL_DO_INTL[idioma], {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d)
}

const t = textoDoEmail

export function emailAlertaDeSeguranca(idioma: Idioma, minutos: number): TextoDeEmail {
  return {
    assunto: t(idioma, 'Alerta de segurança do {{app}}'),
    corpo: [
      t(idioma, 'Houve várias tentativas de código de verificação erradas na sua conta.'),
      t(
        idioma,
        'Por segurança, o código extra ao entrar ficou bloqueado por {{minutos}} minutos.',
        {
          minutos,
        },
      ),
      '',
      t(
        idioma,
        'Se não foi você, alguém pode conhecer a sua senha: troque-a assim que puder,\nem Perfil > Segurança ou pela opção "Esqueci a senha".',
      ),
    ].join('\n'),
  }
}

export function emailRedefinicaoDeSenha(
  idioma: Idioma,
  o: { link: string; minutos: number },
): TextoDeEmail {
  return {
    assunto: t(idioma, 'Redefinição de senha do {{app}}'),
    corpo: [
      t(idioma, 'Recebemos um pedido para redefinir a senha da sua conta no {{app}}.'),
      '',
      t(idioma, 'Para criar uma senha nova, abra este link em até {{minutos}} minutos:', {
        minutos: o.minutos,
      }),
      o.link,
      '',
      t(idioma, 'Se não foi você, ignore esta mensagem. Sua senha atual continua valendo.'),
    ].join('\n'),
  }
}

export function emailConviteJaTemConta(
  idioma: Idioma,
  primeiroNome: string | undefined,
): TextoDeEmail {
  return {
    assunto: t(idioma, 'Seu convite para o {{app}}'),
    corpo: [
      t(idioma, 'Olá, {{nome}}!', { nome: primeiroNome ?? '' }),
      '',
      t(idioma, 'Você recebeu um convite, mas este e-mail já tem conta no {{app}}.'),
      t(idioma, 'Entre com a sua conta e abra o link do convite de novo para aceitar.'),
      '',
      t(idioma, 'Se você não pediu isto, ignore esta mensagem.'),
    ].join('\n'),
  }
}

/** O código não vai no assunto: ele apareceria na notificação da tela bloqueada. */
export function emailCodigoDeVerificacao(
  idioma: Idioma,
  o: { primeiroNome: string | undefined; codigo: string; minutos: number; jaTemConta?: boolean },
): TextoDeEmail {
  return {
    assunto: t(idioma, 'Seu código de verificação do {{app}}'),
    corpo: [
      t(idioma, 'Olá, {{nome}}!', { nome: o.primeiroNome ?? '' }),
      '',
      t(idioma, 'Seu código de verificação é {{codigo}}.', { codigo: o.codigo }),
      t(idioma, 'Ele vale por {{minutos}} minutos.', { minutos: o.minutos }),
      ...(o.jaTemConta
        ? [
            '',
            t(
              idioma,
              'Este e-mail já tem conta no {{app}}. Se você esqueceu a senha, use\n"Esqueci a senha" na tela Entrar.',
            ),
          ]
        : []),
      '',
      t(idioma, 'Se você não pediu este código, ignore esta mensagem.'),
    ].join('\n'),
  }
}

export function emailContaExcluida(idioma: Idioma): TextoDeEmail {
  return {
    assunto: t(idioma, 'Sua conta no {{app}} foi excluída'),
    corpo: [
      t(idioma, 'Olá!'),
      '',
      t(
        idioma,
        'Sua conta no {{app}} foi excluída, como você pediu. Seus dados pessoais foram apagados\ne, onde você aparecia, agora aparece "Pessoa removida".',
      ),
      '',
      t(idioma, 'Se não foi você, responda a este e-mail o quanto antes.'),
    ].join('\n'),
  }
}

export function emailProvedorConectado(idioma: Idioma, provedor: string): TextoDeEmail {
  return {
    assunto: t(idioma, '{{provedor}} conectado à sua conta', { provedor }),
    corpo: [
      t(idioma, 'Olá!'),
      '',
      t(
        idioma,
        'Uma conta {{provedor}} foi conectada à sua conta do {{app}}. A partir de agora, dá para\nentrar também com o {{provedor}}.',
        { provedor },
      ),
      '',
      t(
        idioma,
        'Se não foi você, troque sua senha pela opção "Esqueci a senha" e desconecte o {{provedor}}\nem Perfil > Segurança.',
        { provedor },
      ),
    ].join('\n'),
  }
}

export function emailConviteParaComunidade(
  idioma: Idioma,
  o: { link: string; expiraEm: Date },
): TextoDeEmail {
  return {
    assunto: t(idioma, 'Você foi convidado para o {{app}}'),
    corpo: [
      t(idioma, 'Olá!'),
      '',
      t(idioma, 'Você recebeu um convite para participar de uma comunidade no {{app}}.'),
      t(idioma, 'Abra o link para aceitar (vale até {{data}}):', {
        data: dataDoEmail(o.expiraEm, idioma),
      }),
      o.link,
      '',
      t(idioma, 'Se você não esperava este convite, pode ignorar esta mensagem.'),
    ].join('\n'),
  }
}

/**
 * Aviso ao dono de que chegou um pedido de acesso (ADR 0013). Vai só para o e-mail de suporte,
 * em português, e não leva dado de quem pediu: a fila fica no app, em Plataforma.
 */
/**
 * Aviso ao dono de que o gateway mandou algo que pede conferência (D107): pagamento com valor
 * menor que o da cobrança, estorno ou contestação. Sem nome de igreja, valor ou dado de quem
 * pagou: o detalhe fica no painel do gateway.
 */
export function emailAvisoDoGateway(motivo: 'valor_divergente' | 'estorno'): TextoDeEmail {
  const oQue =
    motivo === 'valor_divergente'
      ? 'Um pagamento chegou com valor menor que o da cobrança e NÃO foi confirmado.'
      : 'O gateway avisou um estorno ou uma contestação de pagamento. A assinatura NÃO mudou.'
  return {
    assunto: `${NOME_DO_APP}: confira um pagamento no gateway`,
    corpo: [
      oQue,
      '',
      'Abra o painel do gateway de pagamento para ver o que houve e decidir o que fazer.',
    ].join('\n'),
  }
}

export function emailNovoPedidoDeAcesso(origem: 'site' | 'app'): TextoDeEmail {
  return {
    assunto: `${NOME_DO_APP}: novo pedido de acesso`,
    corpo: [
      `Chegou um pedido de acesso pelo ${origem}.`,
      '',
      'Para ver e responder, abra o app, entre em Plataforma e toque em "Pedidos de acesso".',
    ].join('\n'),
  }
}
