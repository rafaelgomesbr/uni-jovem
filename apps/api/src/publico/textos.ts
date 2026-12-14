import { NOME_DO_APP, type Idioma } from '@uj/dominio'
import { criarTradutor, type Variaveis } from '../idiomas/traducao.ts'

/**
 * Textos das páginas públicas (convite, código da comunidade, lojas, evento aberto, documentos e
 * suporte) em português, inglês e espanhol, pelo `Accept-Language` do navegador (D102, F25-E02).
 * Os documentos legais (`docs/privacidade/`) continuam só em português: a página avisa e marca o
 * trecho com `lang="pt-BR"`.
 *
 * Tom das páginas: frases curtas e palavras comuns, para quem tem pouca prática com celular (D98).
 */

const EN = {
  // ------------------------------------------------------------ rodapé e geral
  Privacidade: 'Privacy',
  Termos: 'Terms',
  Suporte: 'Support',
  'Página não encontrada': 'Page not found',
  'O endereço pode ter sido digitado errado ou a página não existe mais. Confira o link com quem compartilhou.':
    'The address may be typed wrong, or the page no longer exists. Check the link with the person who shared it.',
  'Ir para o início do {{app}}': 'Go to the {{app}} home page',
  'Ir para o início': 'Go to the home page',
  'Muitas tentativas': 'Too many tries',
  'Espere alguns minutos.': 'Please wait a few minutes.',
  'Tente de novo': 'Try again',

  // ------------------------------------------------------------ lojas e instalação
  'Baixar na App Store': 'Download on the App Store',
  'Baixar no Google Play': 'Get it on Google Play',
  'Copiamos o seu convite. Depois de instalar, abra o app e toque em "Usar o convite".':
    'We copied your invitation. After you install, open the app and tap "Use the invitation".',
  'Você recebeu um convite para o {{app}}': 'You got an invitation to {{app}}',
  'Abrindo o convite.': 'Opening the invitation.',
  'Para ver o convite, abra este link num navegador com JavaScript ativado. Se já tem o app, abra o app e toque em "Usar o convite".':
    'To see the invitation, open this link in a browser with JavaScript turned on. If you already have the app, open it and tap "Use the invitation".',
  'Não pode ir? É só avisar quem mandou o link. Não precisa baixar o app.':
    'Cannot go? Just tell the person who sent you the link. You do not need to download the app.',
  'Toque em "Baixar na App Store" (ou Google Play) e instale.':
    'Tap "Download on the App Store" (or Google Play) and install it.',
  'Abra o app e toque em "Usar o convite". Se o celular perguntar, toque em "Permitir colar".':
    'Open the app and tap "Use the invitation". If your phone asks, tap "Allow Paste".',
  'Se não der certo, volte ao WhatsApp, toque no link de novo e escolha "Já tenho o app: abrir".':
    'If it does not work, go back to WhatsApp, tap the link again and choose "I have the app: open".',
  'Já tenho o app: abrir': 'I have the app: open',
  'Usar sem baixar o app': 'Use it without downloading the app',
  'Convite para o {{app}}': 'Invitation to {{app}}',
  'Toque para ver o convite e baixar o app.': 'Tap to see the invitation and download the app.',
  'Toque em "Baixar no Google Play" e instale.': 'Tap "Get it on Google Play" and install it.',
  'Toque em "Baixar na App Store" e instale.': 'Tap "Download on the App Store" and install it.',
  'Este link chegou incompleto': 'This link is not complete',
  'Abra de novo o link inteiro que você recebeu, do começo ao fim. Ou baixe o app e peça um convite novo a quem mandou.':
    'Open the whole link you got again, from start to end. Or download the app and ask the sender for a new invitation.',
  'Este convite não vale mais': 'This invitation is no longer valid',
  'Ele venceu, já foi usado ou foi cancelado. Peça um convite novo a quem mandou o link.':
    'It expired, was already used or was canceled. Ask the person who sent the link for a new invitation.',
  'Você foi convocado para {{encontro}}': 'You were called to serve at {{encontro}}',
  'Você foi convidado para o ministério {{ministerio}}':
    'You are invited to the {{ministerio}} ministry',
  'Você foi convidado para a comunidade {{comunidade}}':
    'You are invited to the community {{comunidade}}',
  'Não deu para carregar o convite agora. Você ainda pode baixar o app ou usar sem baixar.':
    'We could not load the invitation right now. You can still download the app or use it without downloading.',
  'Baixe o {{app}}': 'Download {{app}}',
  'O app da sua comunidade: agenda, convocações e avisos.':
    'Your community app: calendar, calls to serve and announcements.',
  'Depois de instalar, abra o app e entre com a sua conta. Para entrar numa comunidade, você precisa de um convite da liderança. Se recebeu um, toque em "Usar o convite".':
    'After you install, open the app and sign in. To join a community, you need an invitation from the leaders. If you got one, tap "Use the invitation".',
  'O {{app}} na App Store e no Google Play.': '{{app}} on the App Store and Google Play.',
  // Prévia do convite (quando e função do encontro)
  '{{dia}}, {{data}}, às {{hora}}': '{{dia}}, {{data}}, at {{hora}}',
  'para conduzir': 'to lead',
  'para ajudar': 'to help',
  'como {{funcao}}': 'as {{funcao}}',

  // ------------------------------------------------------------ código da comunidade
  'Código não reconhecido': 'Code not recognized',
  'Confira o link com quem compartilhou. O código tem 8 letras e números, como ABCD 2345.':
    'Check the link with the person who shared it. The code has 8 letters and numbers, like ABCD 2345.',
  'Você foi convidado(a) para uma comunidade no {{app}}':
    'You are invited to a community on {{app}}',
  'Código da comunidade': 'Community code',
  'Código: {{codigo}}': 'Code: {{codigo}}',
  'Quem tem o código pode entrar ou pedir para entrar, conforme a forma de entrada que a liderança escolheu.':
    'Anyone with the code can join or ask to join, depending on how the leaders set it up.',
  'Abrir no app': 'Open in the app',
  'Continuar no navegador': 'Continue in the browser',
  // ------------------------------------------------------------ QR da parede (D123)
  'QR não reconhecido': 'QR code not recognized',
  'Ministério {{nome}}': '{{nome}} ministry',
  'Quer participar? Aponte a câmera do celular para o código.':
    'Want to take part? Point your phone camera at the code.',
  'Código para pedir para entrar no ministério {{nome}}':
    'Code to ask to join the {{nome}} ministry',
  'Você pede para entrar e a liderança do ministério responde no app.':
    'You ask to join and the ministry leaders answer in the app.',
  'Imprimir o cartaz': 'Print the poster',
  'Cartaz do ministério {{nome}}': 'Poster for the {{nome}} ministry',
  'Confira o cartaz com a liderança do ministério.': 'Check the poster with the ministry leaders.',
  'Pedir para entrar num ministério': 'Ask to join a ministry',
  'Você leu o QR de um ministério da igreja. Abra no app para pedir para entrar. A liderança recebe o seu pedido e responde.':
    'You scanned the QR code of a church ministry. Open it in the app to ask to join. The leaders get your request and answer.',
  'Ainda não tem o app? Baixe pela loja do seu celular e leia o QR de novo. Ou use "Continuar no navegador".':
    'Do not have the app yet? Download it from your phone store and scan the QR code again. Or use "Continue in the browser".',
  'Peça para entrar num ministério da igreja no {{app}}.':
    'Ask to join a church ministry on {{app}}.',
  'Copiar código': 'Copy code',
  'Código copiado.': 'Code copied.',
  'Não deu para copiar. Selecione o código e copie.':
    'Could not copy. Select the code and copy it.',
  'Copiamos o código. Depois de instalar, abra o app e toque em "Usar o convite".':
    'We copied the code. After you install, open the app and tap "Use the invitation".',
  'Com o app instalado, toque em "Abrir no app". Ainda não tem? Baixe pela loja do seu celular e, depois de instalar, toque em "Usar o convite". Se o app não abrir, use "Continuar no navegador".':
    'If you have the app, tap "Open in the app". Do not have it yet? Download it from your phone store and, after you install, tap "Use the invitation". If the app does not open, use "Continue in the browser".',
  'Convite para uma comunidade no {{app}}': 'Invitation to a community on {{app}}',
  'Entre numa comunidade no {{app}} com um código.': 'Join a community on {{app}} with a code.',

  // ------------------------------------------------------------ evento aberto e inscrição
  'Evento não encontrado': 'Event not found',
  'Confira o link com quem compartilhou. Ele pode ter sido digitado errado ou o evento não está mais disponível.':
    'Check the link with the person who shared it. It may be typed wrong, or the event is no longer available.',
  'Inscrição: {{titulo}}': 'Sign-up: {{titulo}}',
  'Código de entrada: {{codigo}}': 'Entry code: {{codigo}}',
  'Para ver o QR de novo, cancelar ou apagar os dados: {{link}}':
    'To see the QR code again, cancel or erase your data: {{link}}',
  'Muita gente se inscrevendo agora. Espere alguns segundos e toque de novo em "Confirmar inscrição".':
    'Many people are signing up right now. Wait a few seconds and tap "Confirm sign-up" again.',
  'Inscrever outra pessoa': 'Sign up another person',
  'Se abrir uma vaga, sua inscrição passa a confirmada automaticamente.':
    'If a spot opens up, your sign-up is confirmed automatically.',
  'Na entrada, mostre este código:': 'At the entrance, show this code:',
  'Código de entrada {{codigo}}': 'Entry code {{codigo}}',
  'Código:': 'Code:',
  'Este evento foi cancelado.': 'This event was canceled.',
  'Este evento foi adiado.': 'This event was postponed.',
  'Quando:': 'When:',
  'Onde:': 'Where:',
  'Ver no mapa': 'See on the map',
  'Vagas:': 'Spots:',
  '{{restantes}} de {{capacidade}}': '{{restantes}} of {{capacidade}}',
  '(lista de espera aberta)': '(waiting list open)',
  'Informações úteis': 'Useful information',
  'As inscrições para este evento estão encerradas.': 'Sign-ups for this event are closed.',
  'As vagas acabaram.': 'There are no spots left.',
  Inscrição: 'Sign-up',
  'Nome de quem vai participar': 'Name of the person who will attend',
  'E-mail': 'Email',
  '(opcional)': '(optional)',
  'Não preencha': 'Do not fill in',
  'Concordo que a {{comunidade}} use meu nome, WhatsApp e e-mail (se eu informar) só para organizar este evento. Sei que me inscrever num evento de igreja mostra que participo de uma comunidade religiosa. Meus dados são apagados {{dias}} dias depois do evento. Posso cancelar e apagar antes pelo link que recebo ao me inscrever.':
    'I agree that {{comunidade}} may use my name, WhatsApp and email (if I give it) only to organize this event. I know that signing up for a church event shows that I take part in a religious community. My data is erased {{dias}} days after the event. I can cancel and erase it sooner with the link I get when I sign up.',
  'Saiba mais sobre a privacidade': 'Learn more about privacy',
  'A pessoa inscrita tem 16 anos ou mais, ou eu sou o pai, a mãe ou o responsável legal dela e informei o meu WhatsApp como contato.':
    'The person signing up is 16 or older, or I am their father, mother or legal guardian and I gave my WhatsApp as the contact.',
  'Entrar na lista de espera': 'Join the waiting list',
  'Confirmar inscrição': 'Confirm sign-up',
  'Muita gente se inscrevendo agora': 'Many people are signing up right now',
  'Espere alguns segundos e tente de novo. Se voltar pelo botão do navegador, o que você preencheu continua lá.':
    'Wait a few seconds and try again. If you go back with the browser button, what you filled in is still there.',
  'Voltar ao evento': 'Back to the event',
  'Muitas inscrições seguidas. Espere alguns minutos e tente de novo.':
    'Too many sign-ups in a row. Wait a few minutes and try again.',
  'Recebemos sua inscrição': 'We got your sign-up',
  'Não conseguimos confirmar que você não é um robô. Tente de novo.':
    'We could not confirm that you are not a robot. Try again.',
  'Informe o nome de quem vai participar.': 'Enter the name of the person who will attend.',
  'O nome passou de 120 letras. Use uma forma mais curta.':
    'The name is longer than 120 letters. Use a shorter form.',
  'Informe o WhatsApp com DDD, por exemplo (11) 91234-5678.':
    'Enter the WhatsApp number with the area code, for example (11) 91234-5678.',
  'O e-mail não parece válido.': 'The email does not look valid.',
  'Para se inscrever, marque a concordância com o uso dos seus dados.':
    'To sign up, check the box agreeing to the use of your data.',
  'Para se inscrever, confirme a idade ou que você é o responsável.':
    'To sign up, confirm the age or that you are the guardian.',
  'As vagas acabaram enquanto você preenchia.': 'The spots ran out while you were filling in.',
  'Este WhatsApp já tem {{n}} inscrições neste evento. Para inscrever mais pessoas, fale com a organização.':
    'This WhatsApp number already has {{n}} sign-ups for this event. To sign up more people, talk to the organizers.',
  'Esta pessoa já está inscrita neste evento': 'This person is already signed up for this event',
  'já tem inscrição com este WhatsApp. Nada foi feito agora: a inscrição de antes continua valendo.':
    'is already signed up with this WhatsApp number. Nothing was changed: the earlier sign-up still counts.',
  'Para ver o código de entrada de novo, use o link de cancelamento que apareceu na primeira inscrição e toque em "Ver meu código de entrada". Se perdeu o link, fale com a organização no dia.':
    'To see the entry code again, use the cancel link that showed up on the first sign-up and tap "See my entry code". If you lost the link, talk to the organizers on the day.',
  'Já inscrito': 'Already signed up',
  'Inscrição na lista de espera': 'On the waiting list',
  'Inscrição confirmada': 'Sign-up confirmed',
  'Tire um print: é a entrada dessa pessoa.': 'Take a screenshot: it is this person’s entry pass.',
  'Mandar para o meu WhatsApp': 'Send to my WhatsApp',
  'Para cancelar ou apagar os dados desta inscrição, use este link:':
    'To cancel or erase the data of this sign-up, use this link:',
  'cancelar esta inscrição': 'cancel this sign-up',
  'Ele só aparece aqui e na mensagem do WhatsApp.':
    'It only shows up here and in the WhatsApp message.',
  'Convidar alguém pelo WhatsApp': 'Invite someone on WhatsApp',
  'Mesmo WhatsApp da inscrição anterior. Agora preencha o nome da outra pessoa.':
    'Same WhatsApp number as the last sign-up. Now fill in the name of the other person.',
  'Cancelar inscrição': 'Cancel sign-up',
  'Abra o link completo que você recebeu ao se inscrever.':
    'Open the full link you got when you signed up.',
  'Para cancelar, abra este link num navegador com JavaScript ativado.':
    'To cancel, open this link in a browser with JavaScript turned on.',
  'Ver meu código de entrada': 'See my entry code',
  'Ao cancelar, sua vaga fica livre para outra pessoa.':
    'When you cancel, your spot opens up for someone else.',
  'Cancelar minha inscrição': 'Cancel my sign-up',
  'Se preferir, cancele e apague agora seu nome, WhatsApp e e-mail, sem esperar o prazo de retenção. Depois disso este link deixa de funcionar.':
    'If you prefer, cancel and erase your name, WhatsApp and email now, without waiting for the storage period. After that, this link stops working.',
  'Cancelar e apagar meus dados agora': 'Cancel and erase my data now',
  Cancelar: 'Cancel',
  'Não encontramos esta inscrição': 'We could not find this sign-up',
  'Ela pode já ter sido cancelada ou apagada.': 'It may have been canceled or erased already.',
  'Você está na lista de espera': 'You are on the waiting list',
  'Inscrição cancelada e dados apagados': 'Sign-up canceled and data erased',
  'Apagamos seu nome, WhatsApp e e-mail desta inscrição. Obrigado por avisar.':
    'We erased your name, WhatsApp and email from this sign-up. Thank you for letting us know.',
  'Inscrição cancelada': 'Sign-up canceled',
  'Obrigado por avisar. A vaga ficou livre para outra pessoa.':
    'Thank you for letting us know. The spot is now open for someone else.',
  'Seus dados serão apagados no prazo informado. Para apagar agora, abra o mesmo link de novo e escolha "Cancelar e apagar meus dados agora".':
    'Your data will be erased within the stated period. To erase it now, open the same link again and choose "Cancel and erase my data now".',

  // ------------------------------------------------------------ início, documentos e suporte
  'Rascunho em revisão jurídica.': 'Draft under legal review.',
  'Este texto ainda pode mudar e não substitui a versão final.':
    'This text may still change and does not replace the final version.',
  'Este documento está disponível só em português.':
    'This document is only available in Portuguese.',
  'Esta página está temporariamente indisponível. Tente de novo em alguns minutos.':
    'This page is not available right now. Try again in a few minutes.',
  'Abrir o {{app}} na web': 'Open {{app}} on the web',
  'Para igrejas e seus ministérios': 'For churches and their ministries',
  '{{app}}': '{{app}}',
  'Pular para o conteúdo': 'Skip to content',
  '{{app}}: página inicial': '{{app}}: home page',
  'Nesta página': 'On this page',
  'Como funciona': 'How it works',
  Entrar: 'Sign in',
  Idioma: 'Language',
  'Chega de escala em planilha e roteiro perdido no WhatsApp':
    'No more rosters on spreadsheets and orders of service lost in WhatsApp',
  'O {{app}} avisa cada pessoa da parte dela no culto. Ela responde com um toque e você vê na hora quem falta.':
    '{{app}} tells each person their part in the service. They answer with one tap and you see right away who is missing.',
  'Tela inicial do {{app}}: Sábado Jovem, amanhã às 16:00, com 8 de 9 pessoas confirmadas.':
    '{{app}} home screen: Youth Saturday, tomorrow at 4:00 PM, with 8 of 9 people confirmed.',
  Notificações: 'Notifications',
  'Boa tarde,': 'Good afternoon,',
  'Amanhã, às 16:00': 'Tomorrow at 4:00 PM',
  'Sábado Jovem': 'Youth Saturday',
  'Salão da igreja': 'Church hall',
  '8 de 9': '8 of 9',
  confirmaram: 'confirmed',
  'Lembrar Davi': 'Remind Davi',
  'Ver a escala': 'See the roster',
  'Sua semana': 'Your week',
  Sex: 'Fri',
  Sáb: 'Sat',
  Dom: 'Sun',
  Seg: 'Mon',
  Ter: 'Tue',
  Qua: 'Wed',
  Qui: 'Thu',
  'Roteiro do Sábado Jovem: seis etapas, das 16:00 às 17:00, cada uma com quem conduz.':
    'Youth Saturday order of service: six parts, from 4:00 to 5:00 PM, each with who leads it.',
  'Boas-vindas': 'Welcome',
  Louvor: 'Worship',
  Oração: 'Prayer',
  Dinâmica: 'Activity',
  'Estudo da lição': 'Lesson study',
  Encerramento: 'Closing',
  '5 min, com Larissa': '5 min, with Larissa',
  '18 min, com Carla, Bruno, Mateus e Thiago': '18 min, with Carla, Bruno, Mateus and Thiago',
  '7 min, com Beatriz': '7 min, with Beatriz',
  '10 min, com Davi': '10 min, with Davi',
  '15 min, com Bruno': '15 min, with Bruno',
  '5 min, com Júlia': '5 min, with Júlia',
  'Convocação com os botões Aceitar e Não posso, e a escala com 8 de 9 confirmados.':
    'A call to serve with the Accept and I cannot buttons, and the roster with 8 of 9 confirmed.',
  'Pede resposta': 'Needs an answer',
  'Júlia chamou você para o vocal': 'Júlia called you to sing',
  'Noite de Louvor. Sexta, 25 de dezembro, às 20:00.':
    'Worship Night. Friday, 25 December, at 8:00 PM.',
  'Não posso': 'I cannot',
  Aceitar: 'Accept',
  '8 de 9 confirmaram': '8 of 9 confirmed',
  Aguardando: 'Waiting',
  Vocal: 'Vocals',
  Confirmou: 'Confirmed',
  'Encontro acontecendo: Louvor, etapa 2 de 6, faltam 6 minutos. Depois vem a Oração.':
    'Gathering in progress: Worship, part 2 of 6, 6 minutes left. Prayer comes next.',
  'Acontecendo agora': 'Happening now',
  'Etapa 2 de 6, com Carla, Bruno, Mateus e Thiago':
    'Part 2 of 6, with Carla, Bruno, Mateus and Thiago',
  'Faltam 6 min': '6 min left',
  'de 18 min': 'of 18 min',
  Depois: 'Next',
  'Oração, às 16:23': 'Prayer, at 4:23 PM',
  'Com Beatriz': 'With Beatriz',
  'Do roteiro pronto ao culto acontecendo': 'From the order of service to the service itself',
  'Ninguém mais pergunta a que horas entra': 'Nobody asks again what time they go on',
  'Você sabe hoje quem vem no sábado': 'You know today who is coming on Saturday',
  'Na hora do culto, todos veem o que vem agora':
    'During the service, everyone sees what comes now',
  'A etapa de agora e a seguinte, no celular de quem serve. Ninguém precisa fazer sinal do fundo do salão.':
    'The part happening now and the next one, on the phone of each person who serves. Nobody needs to wave from the back of the hall.',
  'O resto da semana também fica no lugar': 'The rest of the week stays in order too',
  'Um app só, e cada um vê o que é seu': 'One app, and each person sees what is theirs',
  'Quem lidera': 'Those who lead',
  'O pastor, o ancião do dia e os líderes de ministério.':
    'The pastor, the elder of the day and the ministry leaders.',
  'Monta o roteiro a partir de um modelo pronto':
    'Builds the order of service from a ready template',
  'Convoca por função e vê quem ainda não respondeu':
    'Calls people by role and sees who has not answered yet',
  'Manda avisos que chegam no celular de todos': 'Sends announcements that reach everyone’s phone',
  'Quem serve': 'Those who serve',
  'Cada pessoa escalada, da recepção ao louvor.':
    'Each person on the roster, from welcome team to worship.',
  'Recebe a convocação e responde com um toque': 'Gets the call to serve and answers with one tap',
  'Vê a sua parte, a hora e as músicas': 'Sees their part, the time and the songs',
  'Pede troca quando não pode ir': 'Asks for a swap when they cannot go',
  'Por igreja, nunca por pessoa': 'Per church, never per person',
  'Todos os membros e todas as funções do app estão incluídos.':
    'All members and all app features are included.',
  'por mês': 'per month',
  'Pedir acesso para a minha igreja': 'Ask for access for my church',
  'Sua igreja já usa?': 'Does your church already use it?',
  'Baixar para iPhone': 'Download for iPhone',
  'No Android, por enquanto, use pela web.': 'On Android, use the web version for now.',
  'O que a sua igreja ganha': 'What your church gets',
  'Cada etapa com a hora, quem conduz e as músicas. Vai para o WhatsApp com um toque.':
    'Each part with its time, who leads it and the songs. It goes to WhatsApp with one tap.',
  'Convoque por função. Cada pessoa aceita ou avisa que não pode, e você vê quem falta.':
    'Call people by role. Each person accepts or says they cannot come, and you see who is missing.',
  'Repertório e cifra': 'Song list and chords',
  'As músicas do encontro, com tom e cifra, no celular de quem canta e de quem toca.':
    'The songs of the gathering, with key and chords, on the phone of those who sing and play.',
  'Avisos que chegam': 'Announcements that arrive',
  'O aviso aparece no app e no celular de quem precisa ver.':
    'The announcement shows in the app and on the phone of those who need to see it.',
  'Pedidos de oração com cuidado': 'Prayer requests handled with care',
  'Quem pede escolhe quem vê. Ser da administração não abre o pedido de ninguém.':
    "The person asking chooses who sees it. Being an administrator does not open anyone's request.",
  'Vários ministérios, uma igreja': 'Many ministries, one church',
  'Jovens, louvor, infantil, anciãos: cada ministério com a sua liderança e as suas escalas.':
    'Youth, worship, children, elders: each ministry with its own leaders and schedules.',
  'Para quem é': 'Who it is for',
  'Como começar': 'How to start',
  'Você pede acesso no formulário desta página.': 'You ask for access in the form on this page.',
  'A gente conversa com você e cria a comunidade da sua igreja.':
    'We talk with you and create your church community.',
  'Você convida a liderança pelo WhatsApp e monta o primeiro encontro.':
    'You invite the leaders through WhatsApp and set up the first gathering.',
  'São {{dias}} dias para testar com a igreja inteira, sem cartão.':
    'You get {{dias}} days to try it with the whole church, with no card.',
  Planos: 'Plans',
  Congregação: 'Congregation',
  'Até 5 ministérios': 'Up to 5 ministries',
  Igreja: 'Church',
  'Ministérios sem limite': 'Unlimited ministries',
  'ou {{valor}} por ano': 'or {{valor}} per year',
  'Pagamento por Pix, boleto ou cartão, sempre fora do app. No plano mensal, a igreja cancela quando quiser. Se deixar de pagar, nada é apagado de repente: o app fica só para consulta até regularizar.':
    'Payment by Pix, bank slip or card, always outside the app. On the monthly plan, the church cancels whenever it wants. If payment stops, nothing is erased suddenly: the app stays read-only until it is settled.',
  'Distrito ou associação com várias igrejas? Conte no pedido e combinamos.':
    'A district or association with several churches? Tell us in the request and we will work it out.',
  'Pedir acesso': 'Ask for access',
  'Preencha e nós respondemos em poucos dias, pelo e-mail ou pelo WhatsApp que você informar.':
    'Fill it in and we will answer in a few days, by the email or the WhatsApp number you give us.',
  'Seu nome': 'Your name',
  'Seu e-mail': 'Your email',
  'Nome da igreja': 'Name of the church',
  'Cidade e estado': 'City and state',
  'Quer contar algo sobre a sua igreja?': 'Anything you want to tell us about your church?',
  'Usamos estes dados só para responder ao seu pedido.':
    'We use this information only to answer your request.',
  'Pedir acesso para a sua igreja': 'Ask for access for your church',
  'Recebemos o seu pedido': 'We got your request',
  'Obrigado. Vamos responder em poucos dias, pelo e-mail ou pelo WhatsApp que você informou.':
    'Thank you. We will answer in a few days, by the email or the WhatsApp number you gave us.',
  'Muitos pedidos seguidos. Espere alguns minutos e tente de novo.':
    'Too many requests in a row. Wait a few minutes and try again.',
  'Escreva o seu nome.': 'Write your name.',
  'Escreva o nome da igreja.': 'Write the name of the church.',
  'Escreva a cidade.': 'Write the city.',
  'O recado passou de 500 letras. Encurte um pouco.':
    'The message is over 500 characters. Make it a little shorter.',
  'Recebemos muitos pedidos hoje. Tente de novo amanhã.':
    'We got too many requests today. Try again tomorrow.',
  Informações: 'Information',
  'Política de Privacidade': 'Privacy Policy',
  'Termos de Uso': 'Terms of Use',
  'Contrato de Assinatura': 'Subscription Agreement',
  'Política de Cookies': 'Cookie Policy',
  'Sobre o {{app}}': 'About {{app}}',
  'O que é o {{app}}, para quem ele serve e quem cuida dele.':
    'What {{app}} is, who it is for and who looks after it.',
  'Como excluir sua conta': 'How to delete your account',
  'Ver como o {{app}} funciona': 'See how {{app}} works',
  '{{app}}: ministérios e encontros da igreja': '{{app}}: church ministries and gatherings',
  'Organize ministérios, encontros, escalas, avisos e pedidos de oração da sua igreja no celular.':
    'Organize your church ministries, gatherings, rosters, announcements and prayer requests on your phone.',
  'Termo do Administrador': 'Administrator Terms',
  '{{documento}} do {{app}} (rascunho em revisão).': '{{app}} {{documento}} (draft under review).',
  'Excluir sua conta': 'Delete your account',
  'Precisa de ajuda? Fale com o suporte': 'Need help? Contact support',
  'Excluir sua conta do {{app}}': 'Delete your {{app}} account',
  'Como excluir sua conta do {{app}} e o que acontece com seus dados.':
    'How to delete your {{app}} account and what happens to your data.',
  'Suporte do {{app}}': '{{app}} support',
  'Como pedir ajuda': 'How to ask for help',
  'Para dúvidas sobre eventos, escalas ou convites, fale primeiro com a liderança da sua comunidade: ela administra os convites, os papéis e a programação.':
    'For questions about events, serving schedules or invitations, talk first with the leaders of your community: they manage invitations, roles and the schedule.',
  'Para problemas no aplicativo, na sua conta ou nos seus dados, escreva para {{contato}}. Conte o que aconteceu, em qual aparelho e, se puder, o horário. Nunca envie a sua senha nem o código do autenticador: a equipe do {{app}} não pede essas informações.':
    'For problems with the app, your account or your data, write to {{contato}}. Tell us what happened, on which device and, if you can, the time. Never send your password or the authenticator code: the {{app}} team never asks for them.',
  'Como levar o {{app}} para a sua igreja': 'How to bring {{app}} to your church',
  'A comunidade de cada igreja é criada pela equipe do {{app}}. Peça o acesso na {{pagina}} ou, no app, em "Levar para a minha igreja". Quem vai administrar aceita o {{termo}} ao receber a comunidade.':
    'Each church community is created by the {{app}} team. Ask for access on the {{pagina}} or, in the app, in "Bring it to my church". The person who will administer it accepts the {{termo}} when they receive the community.',
  'página inicial': 'home page',
  'Como denunciar uma comunidade': 'How to report a community',
  'Viu uma comunidade falsa, um golpe, conteúdo ofensivo, alguém com menos de 16 anos ou risco a um menor? No app, abra a comunidade pela busca ou, se você participa dela, vá em Perfil, Mais opções, e toque em "Denunciar comunidade". A denúncia vai para a equipe do {{app}}, não para a liderança da comunidade. Em caso de risco imediato, procure também as autoridades.':
    'Did you see a fake community, a scam, offensive content, someone under 16 or a risk to a child? In the app, open the community through the search or, if you are part of it, go to Profile, More options, and tap "Report community". The report goes to the {{app}} team, not to the community leaders. If there is immediate danger, also contact the authorities.',
  'Esqueceu a senha?': 'Forgot your password?',
  'Na tela de entrada do app, toque em "Esqueci a senha" e siga o link enviado ao seu e-mail.':
    'On the app sign-in screen, tap "Forgot password" and follow the link sent to your email.',
  'Seus dados': 'Your data',
  'No app, em Perfil, você também pode exportar uma cópia dos seus dados e excluir a conta.':
    'In the app, in Profile, you can also export a copy of your data and delete your account.',
  'Como pedir ajuda no {{app}}.': 'How to ask for help in {{app}}.',
} as const satisfies Record<string, string>

type Chave = keyof typeof EN

const ES: Readonly<Record<Chave, string>> = {
  Privacidade: 'Privacidad',
  Termos: 'Términos',
  Suporte: 'Soporte',
  'Página não encontrada': 'Página no encontrada',
  'O endereço pode ter sido digitado errado ou a página não existe mais. Confira o link com quem compartilhou.':
    'La dirección puede estar mal escrita o la página ya no existe. Revisa el enlace con quien lo compartió.',
  'Ir para o início do {{app}}': 'Ir al inicio de {{app}}',
  'Ir para o início': 'Ir al inicio',
  'Muitas tentativas': 'Demasiados intentos',
  'Espere alguns minutos.': 'Espera unos minutos.',
  'Tente de novo': 'Intenta de nuevo',

  'Baixar na App Store': 'Descargar en la App Store',
  'Baixar no Google Play': 'Descargar en Google Play',
  'Copiamos o seu convite. Depois de instalar, abra o app e toque em "Usar o convite".':
    'Copiamos tu invitación. Después de instalar, abre la app y toca "Usar la invitación".',
  'Você recebeu um convite para o {{app}}': 'Recibiste una invitación a {{app}}',
  'Abrindo o convite.': 'Abriendo la invitación.',
  'Para ver o convite, abra este link num navegador com JavaScript ativado. Se já tem o app, abra o app e toque em "Usar o convite".':
    'Para ver la invitación, abre este enlace en un navegador con JavaScript activado. Si ya tienes la app, ábrela y toca "Usar la invitación".',
  'Não pode ir? É só avisar quem mandou o link. Não precisa baixar o app.':
    '¿No puedes ir? Solo avisa a quien te mandó el enlace. No necesitas descargar la app.',
  'Toque em "Baixar na App Store" (ou Google Play) e instale.':
    'Toca "Descargar en la App Store" (o Google Play) e instala.',
  'Abra o app e toque em "Usar o convite". Se o celular perguntar, toque em "Permitir colar".':
    'Abre la app y toca "Usar la invitación". Si el celular pregunta, toca "Permitir pegar".',
  'Se não der certo, volte ao WhatsApp, toque no link de novo e escolha "Já tenho o app: abrir".':
    'Si no funciona, vuelve a WhatsApp, toca el enlace otra vez y elige "Ya tengo la app: abrir".',
  'Já tenho o app: abrir': 'Ya tengo la app: abrir',
  'Usar sem baixar o app': 'Usar sin descargar la app',
  'Convite para o {{app}}': 'Invitación a {{app}}',
  'Toque para ver o convite e baixar o app.': 'Toca para ver la invitación y descargar la app.',
  'Toque em "Baixar no Google Play" e instale.': 'Toca "Descargar en Google Play" e instala.',
  'Toque em "Baixar na App Store" e instale.': 'Toca "Descargar en la App Store" e instala.',
  'Este link chegou incompleto': 'Este enlace llegó incompleto',
  'Abra de novo o link inteiro que você recebeu, do começo ao fim. Ou baixe o app e peça um convite novo a quem mandou.':
    'Abre otra vez el enlace completo que recibiste, de principio a fin. O descarga la app y pide una invitación nueva a quien te la mandó.',
  'Este convite não vale mais': 'Esta invitación ya no vale',
  'Ele venceu, já foi usado ou foi cancelado. Peça um convite novo a quem mandou o link.':
    'Venció, ya se usó o fue cancelada. Pide una invitación nueva a quien te mandó el enlace.',
  'Você foi convocado para {{encontro}}': 'Te convocaron para {{encontro}}',
  'Você foi convidado para o ministério {{ministerio}}':
    'Te invitaron al ministerio {{ministerio}}',
  'Você foi convidado para a comunidade {{comunidade}}':
    'Te invitaron a la comunidad {{comunidade}}',
  'Não deu para carregar o convite agora. Você ainda pode baixar o app ou usar sem baixar.':
    'No se pudo cargar la invitación ahora. Todavía puedes descargar la app o usarla sin descargar.',
  'Baixe o {{app}}': 'Descarga {{app}}',
  'O app da sua comunidade: agenda, convocações e avisos.':
    'La app de tu comunidad: agenda, convocatorias y avisos.',
  'Depois de instalar, abra o app e entre com a sua conta. Para entrar numa comunidade, você precisa de um convite da liderança. Se recebeu um, toque em "Usar o convite".':
    'Después de instalar, abre la app y entra con tu cuenta. Para entrar en una comunidad, necesitas una invitación de los líderes. Si recibiste una, toca "Usar la invitación".',
  'O {{app}} na App Store e no Google Play.': '{{app}} en la App Store y en Google Play.',
  '{{dia}}, {{data}}, às {{hora}}': '{{dia}}, {{data}}, a las {{hora}}',
  'para conduzir': 'para dirigir',
  'para ajudar': 'para ayudar',
  'como {{funcao}}': 'como {{funcao}}',

  'Código não reconhecido': 'Código no reconocido',
  'Confira o link com quem compartilhou. O código tem 8 letras e números, como ABCD 2345.':
    'Revisa el enlace con quien lo compartió. El código tiene 8 letras y números, como ABCD 2345.',
  'Você foi convidado(a) para uma comunidade no {{app}}': 'Te invitaron a una comunidad en {{app}}',
  'Código da comunidade': 'Código de la comunidad',
  'Código: {{codigo}}': 'Código: {{codigo}}',
  'Quem tem o código pode entrar ou pedir para entrar, conforme a forma de entrada que a liderança escolheu.':
    'Quien tiene el código puede entrar o pedir entrar, según la forma de entrada que eligieron los líderes.',
  'Abrir no app': 'Abrir en la app',
  'Continuar no navegador': 'Seguir en el navegador',
  'QR não reconhecido': 'QR no reconocido',
  'Ministério {{nome}}': 'Ministerio {{nome}}',
  'Quer participar? Aponte a câmera do celular para o código.':
    '¿Quieres participar? Apunta la cámara del celular al código.',
  'Código para pedir para entrar no ministério {{nome}}':
    'Código para pedir entrar al ministerio {{nome}}',
  'Você pede para entrar e a liderança do ministério responde no app.':
    'Pides entrar y los líderes del ministerio responden en la app.',
  'Imprimir o cartaz': 'Imprimir el cartel',
  'Cartaz do ministério {{nome}}': 'Cartel del ministerio {{nome}}',
  'Confira o cartaz com a liderança do ministério.':
    'Revisa el cartel con los líderes del ministerio.',
  'Pedir para entrar num ministério': 'Pedir entrar a un ministerio',
  'Você leu o QR de um ministério da igreja. Abra no app para pedir para entrar. A liderança recebe o seu pedido e responde.':
    'Leíste el QR de un ministerio de la iglesia. Ábrelo en la app para pedir entrar. Los líderes reciben tu pedido y responden.',
  'Ainda não tem o app? Baixe pela loja do seu celular e leia o QR de novo. Ou use "Continuar no navegador".':
    '¿Todavía no tienes la app? Descárgala en la tienda de tu celular y lee el QR otra vez. O usa "Seguir en el navegador".',
  'Peça para entrar num ministério da igreja no {{app}}.':
    'Pide entrar a un ministerio de la iglesia en {{app}}.',
  'Copiar código': 'Copiar código',
  'Código copiado.': 'Código copiado.',
  'Não deu para copiar. Selecione o código e copie.':
    'No se pudo copiar. Selecciona el código y cópialo.',
  'Copiamos o código. Depois de instalar, abra o app e toque em "Usar o convite".':
    'Copiamos el código. Después de instalar, abre la app y toca "Usar la invitación".',
  'Com o app instalado, toque em "Abrir no app". Ainda não tem? Baixe pela loja do seu celular e, depois de instalar, toque em "Usar o convite". Se o app não abrir, use "Continuar no navegador".':
    'Con la app instalada, toca "Abrir en la app". ¿Todavía no la tienes? Descárgala en la tienda de tu celular y, después de instalar, toca "Usar la invitación". Si la app no abre, usa "Seguir en el navegador".',
  'Convite para uma comunidade no {{app}}': 'Invitación a una comunidad en {{app}}',
  'Entre numa comunidade no {{app}} com um código.':
    'Entra en una comunidad en {{app}} con un código.',

  'Evento não encontrado': 'Evento no encontrado',
  'Confira o link com quem compartilhou. Ele pode ter sido digitado errado ou o evento não está mais disponível.':
    'Revisa el enlace con quien lo compartió. Puede estar mal escrito o el evento ya no está disponible.',
  'Inscrição: {{titulo}}': 'Inscripción: {{titulo}}',
  'Código de entrada: {{codigo}}': 'Código de entrada: {{codigo}}',
  'Para ver o QR de novo, cancelar ou apagar os dados: {{link}}':
    'Para ver el QR otra vez, cancelar o borrar los datos: {{link}}',
  'Muita gente se inscrevendo agora. Espere alguns segundos e toque de novo em "Confirmar inscrição".':
    'Mucha gente se está inscribiendo ahora. Espera unos segundos y toca otra vez "Confirmar inscripción".',
  'Inscrever outra pessoa': 'Inscribir a otra persona',
  'Se abrir uma vaga, sua inscrição passa a confirmada automaticamente.':
    'Si se abre un lugar, tu inscripción queda confirmada automáticamente.',
  'Na entrada, mostre este código:': 'En la entrada, muestra este código:',
  'Código de entrada {{codigo}}': 'Código de entrada {{codigo}}',
  'Código:': 'Código:',
  'Este evento foi cancelado.': 'Este evento fue cancelado.',
  'Este evento foi adiado.': 'Este evento fue aplazado.',
  'Quando:': 'Cuándo:',
  'Onde:': 'Dónde:',
  'Ver no mapa': 'Ver en el mapa',
  'Vagas:': 'Lugares:',
  '{{restantes}} de {{capacidade}}': '{{restantes}} de {{capacidade}}',
  '(lista de espera aberta)': '(lista de espera abierta)',
  'Informações úteis': 'Información útil',
  'As inscrições para este evento estão encerradas.':
    'Las inscripciones para este evento están cerradas.',
  'As vagas acabaram.': 'Ya no hay lugares.',
  Inscrição: 'Inscripción',
  'Nome de quem vai participar': 'Nombre de quien va a participar',
  'E-mail': 'Correo',
  '(opcional)': '(opcional)',
  'Não preencha': 'No completes',
  'Concordo que a {{comunidade}} use meu nome, WhatsApp e e-mail (se eu informar) só para organizar este evento. Sei que me inscrever num evento de igreja mostra que participo de uma comunidade religiosa. Meus dados são apagados {{dias}} dias depois do evento. Posso cancelar e apagar antes pelo link que recebo ao me inscrever.':
    'Acepto que {{comunidade}} use mi nombre, WhatsApp y correo (si lo doy) solo para organizar este evento. Sé que inscribirme en un evento de iglesia muestra que participo en una comunidad religiosa. Mis datos se borran {{dias}} días después del evento. Puedo cancelar y borrarlos antes con el enlace que recibo al inscribirme.',
  'Saiba mais sobre a privacidade': 'Más información sobre la privacidad',
  'A pessoa inscrita tem 16 anos ou mais, ou eu sou o pai, a mãe ou o responsável legal dela e informei o meu WhatsApp como contato.':
    'La persona inscrita tiene 16 años o más, o yo soy su padre, su madre o su responsable legal y di mi WhatsApp como contacto.',
  'Entrar na lista de espera': 'Entrar en la lista de espera',
  'Confirmar inscrição': 'Confirmar inscripción',
  'Muita gente se inscrevendo agora': 'Mucha gente se está inscribiendo ahora',
  'Espere alguns segundos e tente de novo. Se voltar pelo botão do navegador, o que você preencheu continua lá.':
    'Espera unos segundos e intenta de nuevo. Si vuelves con el botón del navegador, lo que completaste sigue ahí.',
  'Voltar ao evento': 'Volver al evento',
  'Muitas inscrições seguidas. Espere alguns minutos e tente de novo.':
    'Demasiadas inscripciones seguidas. Espera unos minutos e intenta de nuevo.',
  'Recebemos sua inscrição': 'Recibimos tu inscripción',
  'Não conseguimos confirmar que você não é um robô. Tente de novo.':
    'No pudimos confirmar que no eres un robot. Intenta de nuevo.',
  'Informe o nome de quem vai participar.': 'Escribe el nombre de quien va a participar.',
  'O nome passou de 120 letras. Use uma forma mais curta.':
    'El nombre pasa de 120 letras. Usa una forma más corta.',
  'Informe o WhatsApp com DDD, por exemplo (11) 91234-5678.':
    'Escribe el WhatsApp con el código de área, por ejemplo (11) 91234-5678.',
  'O e-mail não parece válido.': 'El correo no parece válido.',
  'Para se inscrever, marque a concordância com o uso dos seus dados.':
    'Para inscribirte, marca que aceptas el uso de tus datos.',
  'Para se inscrever, confirme a idade ou que você é o responsável.':
    'Para inscribirte, confirma la edad o que eres el responsable.',
  'As vagas acabaram enquanto você preenchia.': 'Los lugares se acabaron mientras completabas.',
  'Este WhatsApp já tem {{n}} inscrições neste evento. Para inscrever mais pessoas, fale com a organização.':
    'Este WhatsApp ya tiene {{n}} inscripciones en este evento. Para inscribir a más personas, habla con la organización.',
  'Esta pessoa já está inscrita neste evento': 'Esta persona ya está inscrita en este evento',
  'já tem inscrição com este WhatsApp. Nada foi feito agora: a inscrição de antes continua valendo.':
    'ya tiene una inscripción con este WhatsApp. No se cambió nada: la inscripción de antes sigue valiendo.',
  'Para ver o código de entrada de novo, use o link de cancelamento que apareceu na primeira inscrição e toque em "Ver meu código de entrada". Se perdeu o link, fale com a organização no dia.':
    'Para ver el código de entrada otra vez, usa el enlace para cancelar que apareció en la primera inscripción y toca "Ver mi código de entrada". Si perdiste el enlace, habla con la organización ese día.',
  'Já inscrito': 'Ya inscrito',
  'Inscrição na lista de espera': 'Inscripción en la lista de espera',
  'Inscrição confirmada': 'Inscripción confirmada',
  'Tire um print: é a entrada dessa pessoa.':
    'Toma una captura de pantalla: es la entrada de esta persona.',
  'Mandar para o meu WhatsApp': 'Enviar a mi WhatsApp',
  'Para cancelar ou apagar os dados desta inscrição, use este link:':
    'Para cancelar o borrar los datos de esta inscripción, usa este enlace:',
  'cancelar esta inscrição': 'cancelar esta inscripción',
  'Ele só aparece aqui e na mensagem do WhatsApp.':
    'Solo aparece aquí y en el mensaje de WhatsApp.',
  'Convidar alguém pelo WhatsApp': 'Invitar a alguien por WhatsApp',
  'Mesmo WhatsApp da inscrição anterior. Agora preencha o nome da outra pessoa.':
    'Mismo WhatsApp de la inscripción anterior. Ahora completa el nombre de la otra persona.',
  'Cancelar inscrição': 'Cancelar inscripción',
  'Abra o link completo que você recebeu ao se inscrever.':
    'Abre el enlace completo que recibiste al inscribirte.',
  'Para cancelar, abra este link num navegador com JavaScript ativado.':
    'Para cancelar, abre este enlace en un navegador con JavaScript activado.',
  'Ver meu código de entrada': 'Ver mi código de entrada',
  'Ao cancelar, sua vaga fica livre para outra pessoa.':
    'Al cancelar, tu lugar queda libre para otra persona.',
  'Cancelar minha inscrição': 'Cancelar mi inscripción',
  'Se preferir, cancele e apague agora seu nome, WhatsApp e e-mail, sem esperar o prazo de retenção. Depois disso este link deixa de funcionar.':
    'Si prefieres, cancela y borra ahora tu nombre, WhatsApp y correo, sin esperar el plazo de conservación. Después de eso, este enlace deja de funcionar.',
  'Cancelar e apagar meus dados agora': 'Cancelar y borrar mis datos ahora',
  Cancelar: 'Cancelar',
  'Não encontramos esta inscrição': 'No encontramos esta inscripción',
  'Ela pode já ter sido cancelada ou apagada.': 'Puede que ya haya sido cancelada o borrada.',
  'Você está na lista de espera': 'Estás en la lista de espera',
  'Inscrição cancelada e dados apagados': 'Inscripción cancelada y datos borrados',
  'Apagamos seu nome, WhatsApp e e-mail desta inscrição. Obrigado por avisar.':
    'Borramos tu nombre, WhatsApp y correo de esta inscripción. Gracias por avisar.',
  'Inscrição cancelada': 'Inscripción cancelada',
  'Obrigado por avisar. A vaga ficou livre para outra pessoa.':
    'Gracias por avisar. El lugar quedó libre para otra persona.',
  'Seus dados serão apagados no prazo informado. Para apagar agora, abra o mesmo link de novo e escolha "Cancelar e apagar meus dados agora".':
    'Tus datos se borrarán en el plazo informado. Para borrarlos ahora, abre el mismo enlace otra vez y elige "Cancelar y borrar mis datos ahora".',

  'Rascunho em revisão jurídica.': 'Borrador en revisión jurídica.',
  'Este texto ainda pode mudar e não substitui a versão final.':
    'Este texto todavía puede cambiar y no reemplaza la versión final.',
  'Este documento está disponível só em português.':
    'Este documento solo está disponible en portugués.',
  'Esta página está temporariamente indisponível. Tente de novo em alguns minutos.':
    'Esta página no está disponible por ahora. Intenta de nuevo en unos minutos.',
  'Abrir o {{app}} na web': 'Abrir {{app}} en la web',
  'Para igrejas e seus ministérios': 'Para iglesias y sus ministerios',
  '{{app}}': '{{app}}',
  'Pular para o conteúdo': 'Saltar al contenido',
  '{{app}}: página inicial': '{{app}}: página de inicio',
  'Nesta página': 'En esta página',
  'Como funciona': 'Cómo funciona',
  Entrar: 'Entrar',
  Idioma: 'Idioma',
  'Chega de escala em planilha e roteiro perdido no WhatsApp':
    'Basta de turnos en planillas y programas perdidos en WhatsApp',
  'O {{app}} avisa cada pessoa da parte dela no culto. Ela responde com um toque e você vê na hora quem falta.':
    '{{app}} avisa a cada persona de su parte en el culto. Responde con un toque y usted ve en el momento quién falta.',
  'Tela inicial do {{app}}: Sábado Jovem, amanhã às 16:00, com 8 de 9 pessoas confirmadas.':
    'Pantalla de inicio de {{app}}: Sábado Joven, mañana a las 16:00, con 8 de 9 personas confirmadas.',
  Notificações: 'Notificaciones',
  'Boa tarde,': 'Buenas tardes,',
  'Amanhã, às 16:00': 'Mañana, a las 16:00',
  'Sábado Jovem': 'Sábado Joven',
  'Salão da igreja': 'Salón de la iglesia',
  '8 de 9': '8 de 9',
  confirmaram: 'confirmaron',
  'Lembrar Davi': 'Recordar a Davi',
  'Ver a escala': 'Ver los turnos',
  'Sua semana': 'Tu semana',
  Sex: 'Vie',
  Sáb: 'Sáb',
  Dom: 'Dom',
  Seg: 'Lun',
  Ter: 'Mar',
  Qua: 'Mié',
  Qui: 'Jue',
  'Roteiro do Sábado Jovem: seis etapas, das 16:00 às 17:00, cada uma com quem conduz.':
    'Programa del Sábado Joven: seis etapas, de 16:00 a 17:00, cada una con quién la dirige.',
  'Boas-vindas': 'Bienvenida',
  Louvor: 'Alabanza',
  Oração: 'Oración',
  Dinâmica: 'Dinámica',
  'Estudo da lição': 'Estudio de la lección',
  Encerramento: 'Cierre',
  '5 min, com Larissa': '5 min, con Larissa',
  '18 min, com Carla, Bruno, Mateus e Thiago': '18 min, con Carla, Bruno, Mateus y Thiago',
  '7 min, com Beatriz': '7 min, con Beatriz',
  '10 min, com Davi': '10 min, con Davi',
  '15 min, com Bruno': '15 min, con Bruno',
  '5 min, com Júlia': '5 min, con Júlia',
  'Convocação com os botões Aceitar e Não posso, e a escala com 8 de 9 confirmados.':
    'Una convocatoria con los botones Aceptar y No puedo, y los turnos con 8 de 9 confirmados.',
  'Pede resposta': 'Pide respuesta',
  'Júlia chamou você para o vocal': 'Júlia te llamó para el canto',
  'Noite de Louvor. Sexta, 25 de dezembro, às 20:00.':
    'Noche de Alabanza. Viernes, 25 de diciembre, a las 20:00.',
  'Não posso': 'No puedo',
  Aceitar: 'Aceptar',
  '8 de 9 confirmaram': '8 de 9 confirmaron',
  Aguardando: 'Esperando',
  Vocal: 'Canto',
  Confirmou: 'Confirmó',
  'Encontro acontecendo: Louvor, etapa 2 de 6, faltam 6 minutos. Depois vem a Oração.':
    'Encuentro en curso: Alabanza, etapa 2 de 6, faltan 6 minutos. Después viene la Oración.',
  'Acontecendo agora': 'En curso',
  'Etapa 2 de 6, com Carla, Bruno, Mateus e Thiago':
    'Etapa 2 de 6, con Carla, Bruno, Mateus y Thiago',
  'Faltam 6 min': 'Faltan 6 min',
  'de 18 min': 'de 18 min',
  Depois: 'Después',
  'Oração, às 16:23': 'Oración, a las 16:23',
  'Com Beatriz': 'Con Beatriz',
  'Do roteiro pronto ao culto acontecendo': 'Del programa listo al culto en curso',
  'Ninguém mais pergunta a que horas entra': 'Nadie más pregunta a qué hora entra',
  'Você sabe hoje quem vem no sábado': 'Hoy ya sabe quién viene el sábado',
  'Na hora do culto, todos veem o que vem agora': 'En el culto, todos ven lo que viene ahora',
  'A etapa de agora e a seguinte, no celular de quem serve. Ninguém precisa fazer sinal do fundo do salão.':
    'La etapa de ahora y la siguiente, en el celular de quien sirve. Nadie necesita hacer señas desde el fondo del salón.',
  'O resto da semana também fica no lugar': 'El resto de la semana también queda en orden',
  'Um app só, e cada um vê o que é seu': 'Una sola app, y cada uno ve lo suyo',
  'Quem lidera': 'Quien lidera',
  'O pastor, o ancião do dia e os líderes de ministério.':
    'El pastor, el anciano del día y los líderes de ministerio.',
  'Monta o roteiro a partir de um modelo pronto': 'Arma el programa a partir de un modelo listo',
  'Convoca por função e vê quem ainda não respondeu':
    'Convoca por función y ve quién todavía no respondió',
  'Manda avisos que chegam no celular de todos': 'Manda avisos que llegan al celular de todos',
  'Quem serve': 'Quien sirve',
  'Cada pessoa escalada, da recepção ao louvor.':
    'Cada persona en los turnos, de la recepción a la alabanza.',
  'Recebe a convocação e responde com um toque': 'Recibe la convocatoria y responde con un toque',
  'Vê a sua parte, a hora e as músicas': 'Ve su parte, la hora y las canciones',
  'Pede troca quando não pode ir': 'Pide un cambio cuando no puede ir',
  'Por igreja, nunca por pessoa': 'Por iglesia, nunca por persona',
  'Todos os membros e todas as funções do app estão incluídos.':
    'Todos los miembros y todas las funciones de la app están incluidos.',
  'por mês': 'por mes',
  'Pedir acesso para a minha igreja': 'Pedir acceso para mi iglesia',
  'Sua igreja já usa?': '¿Tu iglesia ya la usa?',
  'Baixar para iPhone': 'Descargar para iPhone',
  'No Android, por enquanto, use pela web.': 'En Android, por ahora, úsala desde la web.',
  'O que a sua igreja ganha': 'Lo que gana tu iglesia',
  'Cada etapa com a hora, quem conduz e as músicas. Vai para o WhatsApp com um toque.':
    'Cada etapa con la hora, quién la conduce y las canciones. Va a WhatsApp con un toque.',
  'Convoque por função. Cada pessoa aceita ou avisa que não pode, e você vê quem falta.':
    'Convoca por función. Cada persona acepta o avisa que no puede, y ves quién falta.',
  'Repertório e cifra': 'Repertorio y acordes',
  'As músicas do encontro, com tom e cifra, no celular de quem canta e de quem toca.':
    'Las canciones del encuentro, con tono y acordes, en el celular de quien canta y de quien toca.',
  'Avisos que chegam': 'Avisos que llegan',
  'O aviso aparece no app e no celular de quem precisa ver.':
    'El aviso aparece en la app y en el celular de quien necesita verlo.',
  'Pedidos de oração com cuidado': 'Pedidos de oración con cuidado',
  'Quem pede escolhe quem vê. Ser da administração não abre o pedido de ninguém.':
    'Quien pide elige quién lo ve. Ser de la administración no abre el pedido de nadie.',
  'Vários ministérios, uma igreja': 'Varios ministerios, una iglesia',
  'Jovens, louvor, infantil, anciãos: cada ministério com a sua liderança e as suas escalas.':
    'Jóvenes, alabanza, niños, ancianos: cada ministerio con sus líderes y sus turnos.',
  'Para quem é': 'Para quién es',
  'Como começar': 'Cómo empezar',
  'Você pede acesso no formulário desta página.': 'Pides acceso en el formulario de esta página.',
  'A gente conversa com você e cria a comunidade da sua igreja.':
    'Hablamos contigo y creamos la comunidad de tu iglesia.',
  'Você convida a liderança pelo WhatsApp e monta o primeiro encontro.':
    'Invitas a los líderes por WhatsApp y armas el primer encuentro.',
  'São {{dias}} dias para testar com a igreja inteira, sem cartão.':
    'Son {{dias}} días para probar con toda la iglesia, sin tarjeta.',
  Planos: 'Planes',
  Congregação: 'Congregación',
  'Até 5 ministérios': 'Hasta 5 ministerios',
  Igreja: 'Iglesia',
  'Ministérios sem limite': 'Ministerios sin límite',
  'ou {{valor}} por ano': 'o {{valor}} por año',
  'Pagamento por Pix, boleto ou cartão, sempre fora do app. No plano mensal, a igreja cancela quando quiser. Se deixar de pagar, nada é apagado de repente: o app fica só para consulta até regularizar.':
    'Pago por Pix, boleto o tarjeta, siempre fuera de la app. En el plan mensual, la iglesia cancela cuando quiera. Si deja de pagar, nada se borra de repente: la app queda solo para consulta hasta regularizar.',
  'Distrito ou associação com várias igrejas? Conte no pedido e combinamos.':
    '¿Distrito o asociación con varias iglesias? Cuéntalo en el pedido y lo acordamos.',
  'Pedir acesso': 'Pedir acceso',
  'Preencha e nós respondemos em poucos dias, pelo e-mail ou pelo WhatsApp que você informar.':
    'Complétalo y respondemos en pocos días, por el correo o el WhatsApp que nos indiques.',
  'Seu nome': 'Tu nombre',
  'Seu e-mail': 'Tu correo',
  'Nome da igreja': 'Nombre de la iglesia',
  'Cidade e estado': 'Ciudad y estado',
  'Quer contar algo sobre a sua igreja?': '¿Quieres contarnos algo sobre tu iglesia?',
  'Usamos estes dados só para responder ao seu pedido.':
    'Usamos estos datos solo para responder a tu pedido.',
  'Pedir acesso para a sua igreja': 'Pedir acceso para tu iglesia',
  'Recebemos o seu pedido': 'Recibimos tu pedido',
  'Obrigado. Vamos responder em poucos dias, pelo e-mail ou pelo WhatsApp que você informou.':
    'Gracias. Vamos a responder en pocos días, por el correo o el WhatsApp que nos indicaste.',
  'Muitos pedidos seguidos. Espere alguns minutos e tente de novo.':
    'Muchos pedidos seguidos. Espera unos minutos e intenta de nuevo.',
  'Escreva o seu nome.': 'Escribe tu nombre.',
  'Escreva o nome da igreja.': 'Escribe el nombre de la iglesia.',
  'Escreva a cidade.': 'Escribe la ciudad.',
  'O recado passou de 500 letras. Encurte um pouco.':
    'El mensaje pasó de 500 letras. Acórtalo un poco.',
  'Recebemos muitos pedidos hoje. Tente de novo amanhã.':
    'Recibimos muchos pedidos hoy. Intenta de nuevo mañana.',
  Informações: 'Información',
  'Política de Privacidade': 'Política de Privacidad',
  'Termos de Uso': 'Términos de Uso',
  'Contrato de Assinatura': 'Contrato de Suscripción',
  'Política de Cookies': 'Política de Cookies',
  'Sobre o {{app}}': 'Acerca de {{app}}',
  'O que é o {{app}}, para quem ele serve e quem cuida dele.':
    'Qué es {{app}}, para quién sirve y quién lo cuida.',
  'Como excluir sua conta': 'Cómo eliminar tu cuenta',
  'Ver como o {{app}} funciona': 'Vea cómo funciona {{app}}',
  '{{app}}: ministérios e encontros da igreja': '{{app}}: ministerios y encuentros de la iglesia',
  'Organize ministérios, encontros, escalas, avisos e pedidos de oração da sua igreja no celular.':
    'Organice los ministerios, encuentros, turnos, avisos y pedidos de oración de su iglesia en el celular.',
  'Termo do Administrador': 'Términos del Administrador',
  '{{documento}} do {{app}} (rascunho em revisão).':
    '{{documento}} de {{app}} (borrador en revisión).',
  'Excluir sua conta': 'Eliminar tu cuenta',
  'Precisa de ajuda? Fale com o suporte': '¿Necesitas ayuda? Habla con soporte',
  'Excluir sua conta do {{app}}': 'Eliminar tu cuenta de {{app}}',
  'Como excluir sua conta do {{app}} e o que acontece com seus dados.':
    'Cómo eliminar tu cuenta de {{app}} y qué pasa con tus datos.',
  'Suporte do {{app}}': 'Soporte de {{app}}',
  'Como pedir ajuda': 'Cómo pedir ayuda',
  'Para dúvidas sobre eventos, escalas ou convites, fale primeiro com a liderança da sua comunidade: ela administra os convites, os papéis e a programação.':
    'Para dudas sobre eventos, turnos o invitaciones, habla primero con los líderes de tu comunidad: ellos manejan las invitaciones, los roles y la programación.',
  'Para problemas no aplicativo, na sua conta ou nos seus dados, escreva para {{contato}}. Conte o que aconteceu, em qual aparelho e, se puder, o horário. Nunca envie a sua senha nem o código do autenticador: a equipe do {{app}} não pede essas informações.':
    'Para problemas con la app, tu cuenta o tus datos, escribe a {{contato}}. Cuenta qué pasó, en qué dispositivo y, si puedes, la hora. Nunca envíes tu contraseña ni el código del autenticador: el equipo de {{app}} no pide esa información.',
  'Como levar o {{app}} para a sua igreja': 'Cómo llevar {{app}} a tu iglesia',
  'A comunidade de cada igreja é criada pela equipe do {{app}}. Peça o acesso na {{pagina}} ou, no app, em "Levar para a minha igreja". Quem vai administrar aceita o {{termo}} ao receber a comunidade.':
    'La comunidad de cada iglesia la crea el equipo de {{app}}. Pide el acceso en la {{pagina}} o, en la app, en "Llevar a mi iglesia". Quien va a administrar acepta los {{termo}} al recibir la comunidad.',
  'página inicial': 'página de inicio',
  'Como denunciar uma comunidade': 'Cómo denunciar una comunidad',
  'Viu uma comunidade falsa, um golpe, conteúdo ofensivo, alguém com menos de 16 anos ou risco a um menor? No app, abra a comunidade pela busca ou, se você participa dela, vá em Perfil, Mais opções, e toque em "Denunciar comunidade". A denúncia vai para a equipe do {{app}}, não para a liderança da comunidade. Em caso de risco imediato, procure também as autoridades.':
    '¿Viste una comunidad falsa, una estafa, contenido ofensivo, a alguien con menos de 16 años o un riesgo para un menor? En la app, abre la comunidad por la búsqueda o, si participas en ella, ve a Perfil, Más opciones, y toca "Denunciar comunidad". La denuncia va al equipo de {{app}}, no a los líderes de la comunidad. Si hay un riesgo inmediato, busca también a las autoridades.',
  'Esqueceu a senha?': '¿Olvidaste la contraseña?',
  'Na tela de entrada do app, toque em "Esqueci a senha" e siga o link enviado ao seu e-mail.':
    'En la pantalla de entrada de la app, toca "Olvidé la contraseña" y sigue el enlace enviado a tu correo.',
  'Seus dados': 'Tus datos',
  'No app, em Perfil, você também pode exportar uma cópia dos seus dados e excluir a conta.':
    'En la app, en Perfil, también puedes exportar una copia de tus datos y eliminar la cuenta.',
  'Como pedir ajuda no {{app}}.': 'Cómo pedir ayuda en {{app}}.',
}

const traduzir = criarTradutor<Chave>('páginas públicas', { en: EN, es: ES })

export type ChaveDaPagina = Chave

/** O texto da página no idioma pedido (para atributos e para o `html`, que escapa). */
export function textoDaPagina(idioma: Idioma, chave: Chave, variaveis: Variaveis = {}): string {
  return traduzir(idioma, chave, { app: NOME_DO_APP, ...variaveis })
}
