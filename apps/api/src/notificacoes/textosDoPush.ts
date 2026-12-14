import type { Idioma } from '@uj/dominio'
import { CATALOGOS_DO_SERVIDOR, interpolar } from '../idiomas/traducao.ts'

/**
 * Título e texto do push no idioma de quem recebe (D102, F25-E02).
 *
 * Os gatilhos `uj.notificar_*` (migrações 0011 a 0042) gravam o texto em português em
 * `uj.notificacoes`; o trabalhador traduz na hora do envio, frase inteira, por este catálogo. A
 * chave é a frase gravada; a parte que muda (o primeiro nome de quem pediu a substituição, o nome
 * do ministério) vira `{{nome}}` e `{{ministerio}}` e volta igual na tradução. Frase que não está
 * aqui (gatilho novo sem tradução) segue em português: o teste `textos-do-servidor` lê as
 * migrações e reprova se faltar alguma.
 *
 * Nada de conteúdo novo entra aqui: a tradução só reaproveita o que o gatilho já pôs no texto
 * (genérico, nunca pedido de oração, título de aviso ou de encontro).
 */

const EN = {
  // ------------------------------------------------------------ títulos
  'Novo aviso': 'New announcement',
  'Evento cancelado': 'Event canceled',
  'Evento adiado': 'Event postponed',
  'Encontro cancelado': 'Meeting canceled',
  'Encontro adiado': 'Meeting postponed',
  'Nova escala': 'New serving schedule',
  'Nova convocação': 'New call to serve',
  'Convocação recusada': 'Call to serve declined',
  Convocação: 'Call to serve',
  'Pedido de substituição': 'Replacement request',
  'Substituição aceita': 'Replacement accepted',
  'Vaga confirmada': 'Spot confirmed',
  'Novo pedido de entrada': 'New request to join',
  'Pedido de entrada respondido': 'Request to join answered',
  'Repertório atualizado': 'Song list updated',
  'Falta responder': 'Answer needed',
  'Sua vez está chegando': 'Your turn is coming up',
  'Uma comunidade foi marcada para exclusão': 'A community was marked for deletion',
  'A exclusão foi desfeita': 'The deletion was undone',
  'Sobre o seu interesse': 'About your offer to help',
  'Quem quer ajudar': 'People who want to help',
  Ministérios: 'Ministries',

  // ------------------------------------------------------------ textos
  'Há um aviso novo na sua comunidade. Abra o app para ler.':
    'There is a new announcement in your community. Open the app to read it.',
  'Um evento de que você participa foi cancelado. Abra o app para ver o motivo.':
    'An event you take part in was canceled. Open the app to see why.',
  'Um evento de que você participa foi adiado. Abra o app para ver os detalhes.':
    'An event you take part in was postponed. Open the app to see the details.',
  'Um encontro de que você participa foi cancelado. Abra o app para ver o motivo.':
    'A meeting you take part in was canceled. Open the app to see why.',
  'Um encontro de que você participa foi adiado. Abra o app para ver os detalhes.':
    'A meeting you take part in was postponed. Open the app to see the details.',
  'Você foi escalado para um evento. Abra o app para confirmar.':
    'You are on the serving schedule for an event. Open the app to confirm.',
  'Você foi convocado para servir. Abra o app para responder.':
    'You were called to serve. Open the app to answer.',
  '{{nome}} pediu para você assumir uma escala. Abra o app para responder.':
    '{{nome}} asked you to take their place on the schedule. Open the app to answer.',
  'Alguém pediu para você assumir uma escala. Abra o app para responder.':
    'Someone asked you to take their place on the schedule. Open the app to answer.',
  'Alguém da equipe pediu substituição numa escala. Veja se você pode assumir.':
    'Someone on the team needs a replacement on the schedule. See if you can take their place.',
  'Há um pedido de substituição numa escala sem ninguém para assumir.':
    'A replacement request on the schedule has no one to take it.',
  'Alguém assumiu a escala que você pediu para trocar.':
    'Someone took your place on the schedule, as you asked.',
  'Abriu uma vaga e sua inscrição num evento foi confirmada.':
    'A spot opened up and your sign-up for an event is confirmed.',
  'Abriu uma vaga e sua inscrição num encontro foi confirmada.':
    'A spot opened up and your sign-up for a meeting is confirmed.',
  'Uma pessoa pediu para entrar na comunidade. Abra o app para responder.':
    'Someone asked to join the community. Open the app to answer.',
  'Seu pedido para entrar numa comunidade foi respondido. Abra o app para ver.':
    'Your request to join a community was answered. Open the app to see.',
  'Alguém não pode servir num encontro. Toque para convocar outra pessoa.':
    'Someone cannot serve at a meeting. Tap to call someone else to serve.',
  'O repertório do louvor foi atualizado. Abra o app para ver.':
    'The worship song list was updated. Open the app to see.',
  'Você ainda não respondeu a uma convocação. Abra o app para responder.':
    'You have not answered a call to serve yet. Open the app to answer.',
  'A administração de uma comunidade de que você participa pediu a exclusão. O acesso a ela terminou e os dados serão apagados em 30 dias.':
    'The administrators of a community you are in asked to delete it. Access to it has ended, and its data will be erased in 30 days.',
  'A comunidade que seria excluída continua aberta. Você já pode voltar a usá-la.':
    'The community that was going to be deleted is still open. You can use it again now.',
  'A liderança viu seu interesse em ajudar e vai falar com você.':
    'The leaders saw that you want to help and will talk with you.',
  'Uma pessoa marcou áreas em que quer ajudar. Toque para ver.':
    'Someone marked areas where they want to help. Tap to see.',
  'Você agora é líder do ministério {{ministerio}}.':
    'You are now a leader of the {{ministerio}} ministry.',
  'Você agora faz parte do ministério {{ministerio}}.':
    'You are now part of the {{ministerio}} ministry.',
  'Você não faz mais parte do ministério {{ministerio}}.':
    'You are no longer part of the {{ministerio}} ministry.',
  'O ministério {{ministerio}} ficou sem líder.': 'The {{ministerio}} ministry has no leader now.',
  'Em {{minutos}} min começa a sua parte no encontro. Abra o app para ver o cronômetro.':
    'Your part starts in {{minutos}} min. Open the app to see the timer.',
  'Você não é mais líder do ministério {{ministerio}}.':
    'You are no longer a leader of the {{ministerio}} ministry.',
  'Um encontro com pessoas convocadas passou para o ministério {{ministerio}}.':
    'A meeting with people called to serve moved to the {{ministerio}} ministry.',
  'Um encontro que se repete, com pessoas convocadas, passou para o ministério {{ministerio}}.':
    'A repeating meeting with people called to serve moved to the {{ministerio}} ministry.',
  'Uma pessoa entrou no ministério {{ministerio}} pelo seu convite.':
    'Someone joined the {{ministerio}} ministry with your invitation.',
  'Uma pessoa pediu para entrar na igreja pelo seu convite. A organização vai avaliar.':
    'Someone asked to join the church with your invitation. The organizers will review it.',
  'Uma pessoa entrou no ministério {{ministerio}}.': 'Someone joined the {{ministerio}} ministry.',
  'Uma pessoa pediu para entrar no ministério {{ministerio}}.':
    'Someone asked to join the {{ministerio}} ministry.',
  'A pessoa que você convidou aceitou a convocação. Abra o app para ver.':
    'The person you invited accepted the call to serve. Open the app to see.',
} as const satisfies Record<string, string>

type Frase = keyof typeof EN

const ES: Readonly<Record<Frase, string>> = {
  'Novo aviso': 'Nuevo aviso',
  'Evento cancelado': 'Evento cancelado',
  'Evento adiado': 'Evento aplazado',
  'Encontro cancelado': 'Encuentro cancelado',
  'Encontro adiado': 'Encuentro aplazado',
  'Nova escala': 'Nuevo turno de servicio',
  'Nova convocação': 'Nueva convocatoria',
  'Convocação recusada': 'Convocatoria rechazada',
  Convocação: 'Convocatoria',
  'Pedido de substituição': 'Pedido de reemplazo',
  'Substituição aceita': 'Reemplazo aceptado',
  'Vaga confirmada': 'Lugar confirmado',
  'Novo pedido de entrada': 'Nueva solicitud para entrar',
  'Pedido de entrada respondido': 'Solicitud para entrar respondida',
  'Repertório atualizado': 'Repertorio actualizado',
  'Falta responder': 'Falta responder',
  'Sua vez está chegando': 'Ya casi es tu turno',
  'Uma comunidade foi marcada para exclusão': 'Una comunidad fue marcada para eliminación',
  'A exclusão foi desfeita': 'La eliminación se deshizo',
  'Sobre o seu interesse': 'Sobre tu interés en ayudar',
  'Quem quer ajudar': 'Quién quiere ayudar',
  Ministérios: 'Ministerios',

  'Há um aviso novo na sua comunidade. Abra o app para ler.':
    'Hay un aviso nuevo en tu comunidad. Abre la app para leerlo.',
  'Um evento de que você participa foi cancelado. Abra o app para ver o motivo.':
    'Un evento en el que participas fue cancelado. Abre la app para ver el motivo.',
  'Um evento de que você participa foi adiado. Abra o app para ver os detalhes.':
    'Un evento en el que participas fue aplazado. Abre la app para ver los detalles.',
  'Um encontro de que você participa foi cancelado. Abra o app para ver o motivo.':
    'Un encuentro en el que participas fue cancelado. Abre la app para ver el motivo.',
  'Um encontro de que você participa foi adiado. Abra o app para ver os detalhes.':
    'Un encuentro en el que participas fue aplazado. Abre la app para ver los detalles.',
  'Você foi escalado para um evento. Abra o app para confirmar.':
    'Tienes un turno de servicio en un evento. Abre la app para confirmar.',
  'Você foi convocado para servir. Abra o app para responder.':
    'Te convocaron para servir. Abre la app para responder.',
  '{{nome}} pediu para você assumir uma escala. Abra o app para responder.':
    '{{nome}} te pidió que tomes su turno. Abre la app para responder.',
  'Alguém pediu para você assumir uma escala. Abra o app para responder.':
    'Alguien te pidió que tomes su turno. Abre la app para responder.',
  'Alguém da equipe pediu substituição numa escala. Veja se você pode assumir.':
    'Alguien del equipo pidió un reemplazo en un turno. Mira si puedes tomarlo.',
  'Há um pedido de substituição numa escala sem ninguém para assumir.':
    'Hay un pedido de reemplazo en un turno sin nadie que lo tome.',
  'Alguém assumiu a escala que você pediu para trocar.':
    'Alguien tomó el turno que pediste cambiar.',
  'Abriu uma vaga e sua inscrição num evento foi confirmada.':
    'Se abrió un lugar y tu inscripción en un evento fue confirmada.',
  'Abriu uma vaga e sua inscrição num encontro foi confirmada.':
    'Se abrió un lugar y tu inscripción en un encuentro fue confirmada.',
  'Uma pessoa pediu para entrar na comunidade. Abra o app para responder.':
    'Una persona pidió entrar en la comunidad. Abre la app para responder.',
  'Seu pedido para entrar numa comunidade foi respondido. Abra o app para ver.':
    'Tu solicitud para entrar en una comunidad fue respondida. Abre la app para verla.',
  'Alguém não pode servir num encontro. Toque para convocar outra pessoa.':
    'Alguien no puede servir en un encuentro. Toca para convocar a otra persona.',
  'O repertório do louvor foi atualizado. Abra o app para ver.':
    'El repertorio de alabanza fue actualizado. Abre la app para verlo.',
  'Você ainda não respondeu a uma convocação. Abra o app para responder.':
    'Todavía no respondiste una convocatoria. Abre la app para responder.',
  'A administração de uma comunidade de que você participa pediu a exclusão. O acesso a ela terminou e os dados serão apagados em 30 dias.':
    'La administración de una comunidad en la que participas pidió eliminarla. El acceso terminó y los datos se borrarán en 30 días.',
  'A comunidade que seria excluída continua aberta. Você já pode voltar a usá-la.':
    'La comunidad que iba a ser eliminada sigue abierta. Ya puedes volver a usarla.',
  'A liderança viu seu interesse em ajudar e vai falar com você.':
    'Los líderes vieron que quieres ayudar y van a hablar contigo.',
  'Uma pessoa marcou áreas em que quer ajudar. Toque para ver.':
    'Una persona marcó áreas en las que quiere ayudar. Toca para ver.',
  'Você agora é líder do ministério {{ministerio}}.':
    'Ahora eres líder del ministerio {{ministerio}}.',
  'Você agora faz parte do ministério {{ministerio}}.':
    'Ahora eres parte del ministerio {{ministerio}}.',
  'Você não faz mais parte do ministério {{ministerio}}.':
    'Ya no eres parte del ministerio {{ministerio}}.',
  'Em {{minutos}} min começa a sua parte no encontro. Abra o app para ver o cronômetro.':
    'Tu parte empieza en {{minutos}} min. Abre la app para ver el cronómetro.',
  'O ministério {{ministerio}} ficou sem líder.':
    'El ministerio {{ministerio}} se quedó sin líder.',
  'Você não é mais líder do ministério {{ministerio}}.':
    'Ya no eres líder del ministerio {{ministerio}}.',
  'Um encontro com pessoas convocadas passou para o ministério {{ministerio}}.':
    'Un encuentro con personas convocadas pasó al ministerio {{ministerio}}.',
  'Um encontro que se repete, com pessoas convocadas, passou para o ministério {{ministerio}}.':
    'Un encuentro que se repite, con personas convocadas, pasó al ministerio {{ministerio}}.',
  'Uma pessoa entrou no ministério {{ministerio}} pelo seu convite.':
    'Una persona entró al ministerio {{ministerio}} con tu invitación.',
  'Uma pessoa pediu para entrar na igreja pelo seu convite. A organização vai avaliar.':
    'Una persona pidió entrar en la iglesia con tu invitación. La organización lo va a revisar.',
  'Uma pessoa entrou no ministério {{ministerio}}.':
    'Una persona entró al ministerio {{ministerio}}.',
  'Uma pessoa pediu para entrar no ministério {{ministerio}}.':
    'Una persona pidió entrar al ministerio {{ministerio}}.',
  'A pessoa que você convidou aceitou a convocação. Abra o app para ver.':
    'La persona que invitaste aceptó la convocatoria. Abre la app para verlo.',
}

const CATALOGO = { en: EN, es: ES } as const
CATALOGOS_DO_SERVIDOR['push'] = CATALOGO

/** As frases do catálogo (em português), para o teste comparar com as migrações. */
export const FRASES_DO_PUSH: readonly string[] = Object.keys(EN)

interface Modelo {
  frase: Frase
  regex: RegExp
  nomes: string[]
}

const escaparRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * As frases com variável viram expressões (`{{nome}}` casa qualquer trecho). A mais longa (em
 * texto fixo) é tentada primeiro: "Uma pessoa entrou no ministério X pelo seu convite." não pode
 * cair em "Uma pessoa entrou no ministério {{ministerio}}." com o ministério "X pelo seu convite".
 */
const MODELOS: readonly Modelo[] = (Object.keys(EN) as Frase[])
  .filter((f) => f.includes('{{'))
  .map((frase) => {
    const nomes: string[] = []
    const partes = frase.split(/\{\{(\w+)\}\}/)
    const fonte = partes
      .map((p, i) => {
        if (i % 2 === 0) return escaparRegex(p)
        nomes.push(p)
        return '(.+)'
      })
      .join('')
    return { frase, regex: new RegExp(`^${fonte}$`, 's'), nomes }
  })
  .sort(
    (a, b) =>
      b.frase.replace(/\{\{\w+\}\}/g, '').length - a.frase.replace(/\{\{\w+\}\}/g, '').length,
  )

/** Uma frase gravada pelos gatilhos, no idioma pedido; desconhecida, volta como veio. */
export function traduzirFraseDoPush(idioma: Idioma, frase: string): string {
  if (idioma === 'pt-BR') return frase
  const catalogo = CATALOGO[idioma]
  if (Object.hasOwn(catalogo, frase)) return catalogo[frase as Frase]
  for (const m of MODELOS) {
    const achado = m.regex.exec(frase)
    if (!achado) continue
    const variaveis = Object.fromEntries(m.nomes.map((nome, i) => [nome, achado[i + 1]!]))
    return interpolar(catalogo[m.frase], variaveis)
  }
  return frase
}

/** Título e texto de uma notificação no idioma de quem recebe (push e caixa do sino). */
export function textoDaNotificacao(
  idioma: Idioma,
  titulo: string,
  corpo: string,
): { titulo: string; corpo: string } {
  return { titulo: traduzirFraseDoPush(idioma, titulo), corpo: traduzirFraseDoPush(idioma, corpo) }
}
