{
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]
  const fone = $('#fone')
  const tl = $('#tela')
  const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches

  // Ícones da casa: em cada um, uma meia-lua cheia (o sol nascendo) pousada numa linha.
  const sol = (cx, cy, r) => `<path class="s" d="M${cx - r} ${cy}a${r} ${r} 0 0 1 ${2 * r} 0z"/>`
  const I = {
    inicio: `<path d="M3 17h18M12 5.500v3M5.400 9.400l2 2M18.600 9.400l-2 2M8.500 20.500h7"/>${sol(12, 17, 4.5)}`,
    agenda: `<path d="M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 3v4M16 3v4M7 16.500h10"/>${sol(12, 16.5, 3.3)}`,
    comunidade: `<path d="M2.500 19.500h19M3.500 19.500a3 3 0 0 1 6 0M14.500 19.500a3 3 0 0 1 6 0"/><circle cx="6.500" cy="12.800" r="1.800"/><circle cx="17.500" cy="12.800" r="1.800"/><circle cx="12" cy="8" r="2.400"/>${sol(12, 19.5, 4)}`,
    perfil: `<path d="M3.500 20.500h17"/><circle cx="12" cy="8" r="3.600"/>${sol(12, 20.5, 6.5)}`,
    sino: `<path d="M4 17h16M12 5v2.500M10.200 20.200a1.900 1.900 0 0 0 3.600 0"/>${sol(12, 17, 6.2)}`,
    lugar: `<path d="M12 21.500s6.500-5.700 6.500-11.200a6.500 6.500 0 0 0-13 0c0 5.500 6.500 11.200 6.500 11.200zM9 11.500h6"/>${sol(12, 11.5, 2.5)}`,
    musica: `<path d="M9.500 18V6l9.500-2v11.500M3.800 18h6.200M13.300 15.500h6.200"/>${sol(6.9, 18, 2.6)}<path d="M13.800 15.500a2.600 2.600 0 0 1 5.200 0"/>`,
    roteiro: `<path d="M11 7h9.500M11 12.500h9.500M11 18h9.500M2.800 12.500h6.400"/>${sol(6, 12.5, 2.700)}<path d="M5 7h2M5 18h2"/>`,
    espera: `<path d="M3.500 12h17M12 5v2.500M6 7l1.500 1.800M18 7l-1.500 1.800"/><path class="s" d="M7.500 12a4.500 4.500 0 0 0 9 0z"/>`,
    orar: `<path d="M4 13.500a8 8 0 0 0 16 0M8.200 11.500h7.600M12 4v2"/>${sol(12, 11.5, 3.300)}`,
    ir: '<path d="M9 5l7 7-7 7"/>',
    volta: '<path d="M15 5l-7 7 7 7"/>',
    ok: '<path d="M5 12.500l4.500 4.500L19 7"/>',
    troca: '<path d="M4 8h15l-4-4M20 16H5l4 4"/>',
    env: '<path d="M12 15V3.500M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>',
  }
  const i = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`
  const CORES = ['#FFB49C', '#C3B8FF', '#FFD892', '#9BE3CB', '#F7B2D4', '#A9CBFF']
  const av = (n, l = 36) => {
    const c = CORES[[...n].reduce((a, x) => a + x.charCodeAt(0), 0) % 6]
    const ini = n.split(' ').map((x) => x[0]).join('').slice(0, 2)
    return `<span class="av" style="--c:${c};width:${l}px;height:${l}px;font-size:${l * 0.36}px">${ini}</span>`
  }
  const lin = (ic, t, s, x = '', a = '') =>
    `<button class="lin" ${a}>${ic}<div><b>${t}</b>${s ? `<span>${s}</span>` : ''}</div>${x}${i('ir')}</button>`
  const est = (cor, texto) => `<span class="est ${cor}">${i(cor == 've' ? 'ok' : cor == 'ou' ? 'espera' : 'sino')}${texto}</span>`
  let NOME = 'Blesseven'

  const FALTA = [
    ['em 5 dias', 'Em 5 dias, às 16:00', 0.12],
    ['em 2 dias', 'Em 2 dias, às 16:00', 0.42],
    ['amanhã', 'Amanhã, às 16:00', 0.74],
    ['acontecendo agora', 'Acontecendo agora', 1],
  ]
  let quem = 'lider', falta = 2, tela = 'inicio', ultAba = 'inicio', lembrado = false, dia = 0, diaAg = -1, soMeu = false
  let lado = 'mural', etapa = 1, respondeu = '', lidas = false, tAviso
  const st = { tipo: 0, quando: 0, hora: 0, nivel: 1 }
  const fora = new Set()
  const lider = () => quem == 'lider'

  const topo = () =>
    `<header class="topo"><span class="casa">${av('Jovens Esperança')}Jovens Esperança</span><button class="sino" data-ir="caixa">${i('sino')}Notificações${lidas ? '' : '<span class="n">2</span>'}</button></header>`
  const volta = (para, texto = 'Voltar', extra = '') =>
    `<div class="volta"><button class="red vidro" data-ir="${para}">${texto == 'Voltar' ? i('volta') : ''}${texto}</button>${extra}</div>`
  const DIAS = ['Sex 11', 'Sáb 12', 'Dom 13', 'Seg 14', 'Ter 15', 'Qua 16', 'Qui 17']
  const EV = {
    1: ['16:00', 'Sábado Jovem', 'Salão da igreja', 'data-ir="encontro"'],
    4: ['19:30', 'Ensaio do louvor', 'Salão da igreja', 'data-d="Aqui abre o ensaio"'],
  }
  const doDia = () =>
    EV[dia]
      ? lin(`<span class="h">${EV[dia][0]}</span>`, EV[dia][1], EV[dia][2], '', EV[dia][3])
      : `<p class="sub" style="padding:20px 0">Nada marcado para ${dia ? 'este dia' : 'hoje'}.</p>`
  const NOMES = ['Carla Menezes', 'Bruno Tavares', 'Beatriz Moraes', 'Larissa Duarte']
  const lembrar = () =>
    lembrado
      ? `<button class="b ok" disabled>${i('ok', 'traco')}Davi foi lembrado</button>`
      : `<button class="b p" data-lembra>${i('sino')}Lembrar Davi</button>`
  const semana = (escolhido, attr) =>
    `<div class="vidro sem" data-lente>${DIAS.map(
      (d, k) =>
        `<button class="dia ${k == escolhido ? 'on' : ''} ${EV[k] ? 'ev' : ''}" ${attr}="${k}" aria-pressed="${k == escolhido}">${d.slice(0, 3)}<b>${d.slice(4)}</b></button>`,
    ).join('')}</div>`

  const ROT = [
    ['16:00', 'Boas-vindas', '5 min', 'Larissa'],
    ['16:05', 'Louvor', '18 min', 'Carla, Bruno, Mateus e Thiago'],
    ['16:23', 'Oração', '7 min', 'Beatriz'],
    ['16:30', 'Dinâmica', '10 min', 'Davi'],
    ['16:40', 'Estudo da lição', '15 min', 'Bruno'],
    ['16:55', 'Encerramento', '5 min', 'Júlia'],
  ]
  const GENTE = [
    ['Larissa Duarte', 'Boas-vindas'],
    ['Carla Menezes', 'Vocal'],
    ['Bruno Tavares', 'Violão e estudo'],
    ['Mateus Lima', 'Teclado'],
    ['Thiago Azevedo', 'Bateria'],
    ['Beatriz Moraes', 'Oração'],
    ['Davi Monteiro', 'Dinâmica'],
    ['Júlia Ramos', 'Encerramento'],
    ['Camila Souza', 'Projeção'],
  ]
  const MUSICAS = [['Castelo forte', 'Ré'], ['Grandioso és tu', 'Sol'], ['Tu és fiel, Senhor', 'Dó'], ['Mais perto quero estar', 'Mi']]
  // Agenda: [dia da faixa, título do dia, data, hora, nome, lugar, estado do líder, estado do membro, tem a minha parte, destino]
  const AG = [
    [1, 'Amanhã', 'sábado, 12', '16:00', 'Sábado Jovem', 'Salão da igreja', ['ou', '8 de 9 confirmaram'], ['ve', 'Você no vocal'], 1, 'data-ir="encontro"'],
    [4, 'Terça', '15 de dezembro', '19:30', 'Ensaio do louvor', 'Salão da igreja', ['ve', 'Todos confirmaram'], ['ve', 'Você no vocal'], 1, 'data-d="Aqui abre o ensaio"'],
    [8, 'Sábado', '19 de dezembro', '16:00', 'Sábado Jovem', 'Salão da igreja', ['ou', 'Falta montar a escala'], 0, 0, 'data-d="Aqui abre o encontro do dia 19"'],
    [8, 'Sábado', '19 de dezembro', '19:30', 'Noite de jogos', 'Sítio Recanto Verde', ['ve', 'Sem escala, é só chegar'], 0, 0, 'data-d="Aqui abre a Noite de jogos"'],
    [9, 'Domingo', '20 de dezembro', '9:00', 'Ação social: cestas de Natal', 'Praça do bairro Esperança', ['ou', '6 de 10 vão ajudar'], ['li', 'Aberto a quem quiser ajudar'], 0, 'data-ir="acao"'],
    [14, 'Sexta', '25 de dezembro', '20:00', 'Noite de Louvor', 'Templo', ['ou', '5 de 7 confirmaram'], ['co', 'Espera a sua resposta'], 1, 'data-d="Aqui abre a Noite de Louvor"'],
  ]
  const listaAgenda = () => {
    const itens = AG.filter((e) => !soMeu || e[8])
    if (!itens.length) return `<p class="sub" style="padding:28px 4px">Nenhum encontro com a sua parte.</p>`
    let h = '', ant = ''
    itens.forEach((e, k) => {
      const chave = e[1] + e[2]
      if (chave != ant) h += `${ant ? '</section>' : ''}<h2 class="sec" id="g${e[0]}">${e[1]}<small>${e[2]}</small></h2><section class="quieto lista">`
      ant = chave
      const s = lider() ? e[6] : e[7]
      h += `<button class="lin" ${e[9]}><span class="h">${e[3]}</span><div><b>${e[4]}</b><span>${e[5]}</span>${s ? est(s[0], s[1]) : ''}</div>${i('ir')}</button>`
      if (k == itens.length - 1) h += '</section>'
    })
    return h
  }
  const passo = (n) =>
    `<div class="passo"><div class="via"><u style="width:${(n / 3) * 100}%"></u><i style="left:calc(${(n / 3) * 100}% - ${n == 3 ? 10 : 0}px)"></i></div>${n} de 3</div>`
  const op = (grupo, k, t, s) =>
    `<button class="op ${st[grupo] == k ? 'on' : ''}" role="radio" aria-checked="${st[grupo] == k}" data-op="${grupo}" data-v="${k}"><div><b>${t}</b><span>${s}</span></div><span class="rd">${i('ok')}</span></button>`
  const chip = (grupo, k, t) =>
    `<button class="chip ${st[grupo] == k ? 'on' : ''}" role="radio" aria-checked="${st[grupo] == k}" data-op="${grupo}" data-v="${k}">${i('ok')}${t}</button>`
  const chave = (t, s, ligado, attr = 'data-sw') =>
    `<div class="chave"><span><b>${t}</b><span>${s}</span></span><button class="sw" role="switch" aria-checked="${ligado}" aria-label="${t}" ${attr}></button></div>`
  const QUANDO = ['Sáb 26', 'Dom 27', 'Qua 30', 'Sáb 2 jan']
  const HORAS = ['16:00', '19:30']
  const vao = () => GENTE.length - fora.size
  const nt = (cor, especie, hora, titulo, texto, extra = '', nova = false) =>
    `<article class="nt ${nova && !lidas ? 'nova' : ''}"><header>${est(cor, especie)}<time>${hora}</time></header><b>${titulo}</b><p>${texto}</p>${extra}</article>`
  const resposta = () =>
    respondeu
      ? `<p class="est ${respondeu == 'sim' ? 've' : 'li'}" style="margin-top:12px">${i('ok')}${respondeu == 'sim' ? 'Você aceitou' : 'Você avisou que não pode'}</p>`
      : `<div class="par"><button class="b s" data-resp="nao">Não posso</button><button class="b p" data-resp="sim">Aceitar</button></div>`

  const T = {
    inicio: () => {
      const l = lider()
      const acao = falta == 3
        ? `<button class="b p" data-ir="aovivo">Acompanhar ao vivo</button>`
        : l ? lembrar() : `<button class="b p" data-d="Aqui abre o mapa até o salão">${i('lugar')}Como chegar</button>`
      const meio = l
        ? `<div class="resp"><span class="pilha">${NOMES.map((n) => av(n)).join('')}</span><span><b style="font-weight:600">8 de 9</b> confirmaram</span></div>`
        : `<p class="est ve" style="margin:18px 0">${i('ok')}Você canta no louvor</p>`
      const responder = l || respondeu
        ? ''
        : `<div class="some" id="conv"><div><h2 class="sec">Para responder</h2><section class="quieto cx"><h3 class="medio">Noite de Louvor</h3><p class="sub" style="margin:3px 0 16px">Sexta, 25 de dezembro, 20:00. Você no vocal.</p><div class="par"><button class="b s" data-nao>Não posso</button><button class="b p" data-aceita>Aceitar</button></div></section></div></div>`
      return `${topo()}<h1 class="oi">Boa tarde,<br>${l ? 'Ana' : 'Carla'}</h1><section class="vidro heroi"><p class="quando">${FALTA[falta][1]}</p><h2>Sábado Jovem</h2><p class="sub">Salão da igreja</p>${meio}${acao}<button class="b s mt" data-ir="${l ? 'escala' : 'encontro'}">${l ? 'Ver a escala' : 'Ver o encontro'}</button></section>${responder}<h2 class="sec">Sua semana</h2>${semana(dia, 'data-dia')}<section class="quieto lista mt" id="doDia">${doDia()}</section>`
    },
    agenda: () =>
      `${topo()}<div class="tit"><h1 class="oi">Agenda</h1><button class="red so vidro" data-abre="cal">Dezembro</button></div><div style="margin-top:18px">${semana(diaAg, 'data-dia2')}</div>${chave('Só o que é meu', 'Esconde os encontros sem a minha parte', soMeu, 'data-someu')}${
        lider() ? '' : `<section class="vidro cx" style="margin-top:8px"><p class="est ou">${i('troca')}Pede ajuda</p><h3 class="medio" style="margin-top:6px">Projeção, no Sábado Jovem</h3><p class="sub" style="margin:3px 0 16px">Sábado, 19 de dezembro. Thiago vai viajar com a família.</p><button class="b p" data-assume>Eu posso ajudar</button></section>`
      }<div id="lag">${listaAgenda()}</div><div style="text-align:center;margin-top:14px"><button class="lk" data-d="Aqui aparecem os encontros que já passaram">Ver encontros passados</button></div>`,
    encontro: () => {
      const l = lider(), hoje = falta == 3
      const linha = (ok, ic, t, s, a, extra = '') =>
        `<button class="lin" ${a}>${i(ic, 'ico')}<div><b>${t}</b><span>${s}</span>${ok ? '' : est('ou', extra)}</div>${ok ? `<span class="est ve">${i('ok')}Pronto</span>` : ''}${i('ir')}</button>`
      const pronto = l
        ? `<section class="vidro cx" style="margin-top:22px"><h2 class="medio">${lembrado ? 'Davi foi lembrado. O resto está pronto.' : 'Falta 1 coisa para ficar pronto'}</h2><div style="margin:6px 0 4px">${linha(1, 'roteiro', 'Roteiro', '6 etapas, 1 hora', 'data-rola="rot"')}${linha(1, 'musica', 'Repertório', '4 músicas', 'data-ir="repertorio"')}${linha(0, 'comunidade', 'Escala', '8 de 9 confirmaram', 'data-ir="escala"', 'Falta o Davi, da dinâmica')}</div>${hoje ? '' : lembrar()}</section>`
        : `<section class="vidro cx" style="margin-top:22px"><p class="est ve">${i('ok')}Você confirmou</p><h2 class="grande" style="font-size:25px;margin-top:8px">Você canta no louvor</h2><p class="sub">Às 16:05, por 18 minutos, com Bruno, Mateus e Thiago. O ensaio é às 15:00.</p><button class="b p" style="margin-top:18px" data-ir="repertorio">${i('musica')}Ver as 4 músicas</button><div style="text-align:center"><button class="lk" data-ir="troca">Não vou poder</button></div></section>`
      return `${volta(ultAba, 'Voltar', `<button class="red vidro" data-d="Aqui abre o compartilhar do celular">${i('env')}Compartilhar</button>`)}<h1 class="oi">Sábado Jovem</h1><p class="sub">${FALTA[falta][1]}</p>${hoje ? `<button class="b p" style="margin-top:20px" data-ir="aovivo">Acompanhar ao vivo</button>` : ''}${pronto}<h2 class="sec" id="rot">Roteiro<small>1 hora</small></h2><section class="quieto rot">${ROT.map(([h, t, d, q], k) => {
        const agora = hoje && k == etapa
        return `<div class="et ${agora ? 'agora' : ''}"><time>${h}</time><i></i><div><b>${t}</b><span>${agora ? '<em>Agora.</em> ' : ''}${d}, com ${q}</span></div></div>`
      }).join('')}</section>${l ? `<div style="text-align:center;margin-top:6px"><button class="lk" data-ir="roteiroEd">Mudar o roteiro</button></div>` : ''}<h2 class="sec">Quando e onde</h2><section class="quieto lista">${lin(i('agenda', 'ico'), 'Sábado, 12 de dezembro', '16:00 às 17:00', '', 'data-abre="cal"')}${lin(i('lugar', 'ico'), 'Salão da igreja', 'Entrada lateral, ao lado da secretaria', '', 'data-d="Aqui abre o mapa até o salão"')}${l ? '' : lin(i('comunidade', 'ico'), 'Quem serve', '9 pessoas', '', 'data-ir="escala"')}</section>${l ? `<h2 class="sec">Organizar</h2><section class="quieto lista">${lin(i('agenda', 'ico'), 'Dados do encontro', 'Nome, dia, lugar e quem pode ver', '', 'data-ir="dados"')}${lin(i('comunidade', 'ico'), 'Presença', 'Marcar quem chegou', '', 'data-ir="presenca"')}${lin(i('roteiro', 'ico'), 'Repete todo sábado', 'Ver as próximas datas', '', 'data-ir="serie"')}</section>` : ''}`
    },
    escala: () => {
      const pessoa = ([n, f], ok) =>
        `<div class="lin">${av(n, 42)}<div><b>${n}</b><span>${f}</span></div>${ok ? est('ve', 'Confirmou') : est('ou', 'Aguardando')}</div>`
      return `${volta('encontro')}<h1 class="oi">Escala</h1><p class="sub">Sábado Jovem. ${FALTA[falta][1]}</p><section class="vidro cx" style="margin-top:22px"><h2 class="medio">8 de 9 confirmaram</h2><div class="trilho"><i></i></div><p class="sub">Falta o Davi, da dinâmica.</p>${lider() ? `<div style="margin-top:16px">${lembrar()}</div>` : ''}</section><h2 class="sec">Falta responder<small>1</small></h2><section class="quieto lista">${pessoa(GENTE[6], 0)}</section><h2 class="sec">Confirmaram<small>8</small></h2><section class="quieto lista">${GENTE.filter((_, k) => k != 6).map((g) => pessoa(g, 1)).join('')}</section>${lider() ? `<div style="text-align:center;margin-top:8px"><button class="lk" data-ir="chamar">Chamar mais alguém</button></div>` : ''}`
    },
    repertorio: () =>
      `${volta('encontro')}<h1 class="oi">Repertório</h1><p class="sub">Sábado Jovem. Banda: Carla, Bruno, Mateus e Thiago.</p><section class="quieto lista" style="margin-top:22px">${MUSICAS.map(([m, tom], k) => lin(`<span class="h" style="width:22px;align-self:center;padding:0">${k + 1}</span>`, m, `Tom: ${tom}`, '', 'data-ir="musica"')).join('')}</section>${lider() ? `<div style="text-align:center;margin-top:8px"><button class="lk" data-d="Aqui a banda recebe as músicas e os tons">Avisar a banda</button></div>` : ''}`,
    aovivo: () => {
      const [h, t, d, q] = ROT[etapa], prox = ROT[etapa + 1]
      return `${volta('encontro', 'Sair do ao vivo')}<p class="quando" style="margin-top:22px">Acontecendo agora</p><section class="vidro aovivo"><p class="sub">Etapa ${etapa + 1} de 6, desde as ${h}</p><h2>${t}</h2><p class="sub">Com ${q}</p><div class="trilho" style="margin-top:22px"><i style="width:66%"></i></div><p class="resta">Faltam 6 min <span class="sub" style="font-weight:400">de ${d}</span></p>${lider() && prox ? `<button class="b p" style="margin-top:20px" data-prox>Passar para ${prox[1]}</button>` : ''}</section>${prox ? `<section class="quieto depois"><span class="est li">Depois</span><div><b>${prox[1]}, às ${prox[0]}</b><span>Com ${prox[3]}</span></div></section>` : `<section class="quieto depois"><div><b>É a última etapa</b><span>O encontro termina às 17:00</span></div></section>`}`
    },
    novo1: () =>
      `${volta(ultAba, 'Cancelar')}${passo(1)}<h1 class="oi">O que vai ser?</h1><div class="ops" role="radiogroup" aria-label="O que vai ser">${op('tipo', 0, 'Igual ao último Sábado Jovem', 'O mesmo roteiro e as mesmas 9 pessoas')}${op('tipo', 1, 'Culto', '7 etapas, 1 hora e 25 minutos')}${op('tipo', 2, 'Ensaio', 'Sem roteiro, só a banda')}${op('tipo', 3, 'Ação social', 'Ponto de encontro, o que levar e quem ajuda')}${op('tipo', 4, 'Em branco', 'Você monta as etapas depois')}</div><button class="b p" data-ir="novo2">Continuar</button>`,
    novo2: () =>
      `${volta('novo1')}${passo(2)}<h1 class="oi">Quando?</h1><span class="rotulo2" style="margin-top:22px" id="rd">Dia</span><div class="chips" role="radiogroup" aria-labelledby="rd">${QUANDO.map((q, k) => chip('quando', k, q)).join('')}<button class="chip" data-abre="cal">Outro dia</button></div><span class="rotulo2" id="rh">Hora</span><div class="chips" role="radiogroup" aria-labelledby="rh">${HORAS.map((q, k) => chip('hora', k, q)).join('')}<button class="chip" data-d="Aqui abre o relógio do celular">Outra hora</button></div>${chave('Repetir toda semana', 'Cria os próximos sábados de uma vez', false)}<button class="b p" style="margin-top:16px" data-ir="novo3">Continuar</button>`,
    novo3: () =>
      `${volta('novo2')}${passo(3)}<h1 class="oi">Quem serve?</h1><p class="sub">As mesmas 9 pessoas do último Sábado Jovem. Toque em quem não vai desta vez.</p><section class="quieto lista" style="margin-top:18px">${GENTE.map(
        ([n, f], k) =>
          `<button class="lin risca" data-pes="${k}" aria-pressed="${!fora.has(k)}">${av(n, 42)}<div><b>${n}</b><span>${f}</span></div><span class="marca">${i('ok')}</span></button>`,
      ).join('')}</section><div style="text-align:center"><button class="lk" data-d="Aqui você escolhe alguém do app, que já é avisado, ou escreve o nome de quem é de fora">Chamar mais alguém</button></div><button class="b p" id="pub" data-publica>Publicar e avisar ${vao()} pessoas</button>`,
    novoFim: () =>
      `<h1 class="oi" style="margin-top:74px">Marcado</h1><section class="vidro heroi" style="margin-top:118px"><p class="quando">${QUANDO[st.quando] == 'Sáb 26' ? 'Sábado, 26 de dezembro' : QUANDO[st.quando]}, às ${HORAS[st.hora]}</p><h2>${['Sábado Jovem', 'Culto', 'Ensaio', 'Ação social', 'Novo encontro'][st.tipo]}</h2><p class="sub">${vao()} pessoas foram avisadas. Quem aceitar aparece na escala.</p><button class="b p" style="margin-top:20px" data-aba="agenda">Ver na Agenda</button><button class="b s mt" data-ir="novo1">Marcar outro</button></section>`,
    comunidade: () => {
      const l = lider()
      const mural = `<section class="vidro cx"><p class="est co">${i('sino')}Aviso fixado</p><h2 class="grande" style="font-size:23px;margin-top:8px">Ensaio do louvor às 15:00</h2><p class="sub">Amanhã, antes do Sábado Jovem. Tragam as partituras.</p></section><h2 class="sec">Vamos orar</h2><section class="quieto cx"><p style="font-size:18px">Por sabedoria para escolher o curso da faculdade.</p><div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px"><span style="display:flex;align-items:center;gap:10px">${av('Thiago Azevedo', 32)}Thiago, hoje</span><button class="b s cur" data-ora>${i('orar')}<span>Estou orando</span></button></div></section><section class="quieto cx mt"><p class="est ve">${i('ok')}Agradecimento</p><p style="font-size:18px;margin-top:8px">Minha mãe voltou para casa. Obrigada por cada oração.</p><span style="display:flex;align-items:center;gap:10px;margin-top:14px">${av('Larissa Duarte', 32)}Larissa, ontem</span></section><div style="text-align:center;margin-top:8px"><button class="lk" data-ir="avisosL">Ver avisos anteriores</button></div>`
      const pessoas = `<label for="busca" class="sub">Procurar pelo nome</label><input class="campo" id="busca" type="search" placeholder="Nome da pessoa">${l ? `<section class="quieto lista">${lin(i('perfil', 'ico'), 'Convidar uma pessoa', 'Por link ou pelo QR da parede', '', 'data-ir="convidar"')}</section>` : ''}<h2 class="sec">Ministérios<small>2</small></h2><section class="quieto lista">${lin(i('musica', 'ico'), 'Música', 'Júlia Ramos lidera 4 pessoas', '', 'data-ir="ministerio"')}${lin(i('comunidade', 'ico'), 'Recepção', 'Beatriz Moraes lidera 3 pessoas', '', 'data-d="Aqui abre a Recepção"')}</section><h2 class="sec">Organização<small>2</small></h2><section class="quieto lista">${lin(av('Ana Ribeiro', 42), 'Ana Ribeiro', 'Administração', '', 'data-ir="pessoa"')}${lin(av('Júlia Ramos', 42), 'Júlia Ramos', 'Organização, Música', '', 'data-ir="pessoa"')}</section><h2 class="sec">Membros<small>13</small></h2><section class="quieto lista">${GENTE.slice(0, 4).map(([n, f]) => lin(av(n, 42), n, f, '', 'data-ir="pessoa"')).join('')}</section><div style="text-align:center;margin-top:8px"><button class="lk" data-d="Aqui a lista continua">Ver as 13 pessoas</button></div>`
      return `${topo()}<h1 class="oi">Comunidade</h1><p class="sub">15 pessoas servindo juntas</p>${l ? `<section class="vidro lista" style="margin-top:20px">${lin(`<span class="n" style="min-width:30px;height:30px;line-height:30px;border-radius:15px;font-size:15px">2</span>`, 'Pediram para entrar', 'Marina e João Pedro, pelo QR da parede', '', 'data-ir="pedidos"')}</section>` : ''}<div class="seg vidro" data-lente role="tablist"><button class="${lado == 'mural' ? 'on' : ''}" data-lado="mural">Mural</button><button class="${lado == 'pessoas' ? 'on' : ''}" data-lado="pessoas">Pessoas</button></div><div id="lado">${lado == 'mural' ? mural : pessoas}</div>`
    },
    caixa: () => {
      const l = lider()
      const pede = l
        ? nt('co', 'Pede resposta', '9:12', 'Thiago pediu troca na projeção', 'Sábado Jovem, sábado, 19. Ele vai viajar com a família.', `<div class="par"><button class="b s" data-d="Thiago continua na escala e é avisado">Agora não</button><button class="b p" data-d="Aqui você escolhe quem entra no lugar">Achar alguém</button></div>`, true)
        : nt('co', 'Pede resposta', '9:12', 'Júlia chamou você para o vocal', 'Noite de Louvor. Sexta, 25 de dezembro, às 20:00.', resposta(), true)
      return `${volta(ultAba, 'Voltar', `<button class="red so vidro" data-ir="avisos">Ajustes</button>`)}<h1 class="oi">Notificações</h1><p class="sub">${lidas ? 'Tudo lido.' : '2 novas.'} Ficam aqui por 30 dias.</p>${lidas ? '' : `<button class="lk" data-lidas>Marcar todas como lidas</button>`}<p class="grupo">HOJE</p><section class="quieto lista">${pede}${nt('ou', 'Lembrete', '8:00', 'Sábado Jovem é amanhã, às 16:00', l ? 'Falta o Davi responder.' : 'Você canta no louvor. O ensaio é às 15:00.', '', true)}</section><p class="grupo">ONTEM</p><section class="quieto lista">${nt('li', 'Novidade', '18:40', 'Ensaio do louvor às 15:00', 'Júlia fixou um aviso no Mural.')}${nt('li', 'Novidade', '14:05', 'Thiago pediu oração', 'Por sabedoria para escolher o curso da faculdade.')}</section><p class="grupo">ESTA SEMANA</p><section class="quieto lista">${l ? nt('li', 'Novidade', 'Qua', 'Carla aceitou o vocal', 'Sábado Jovem, sábado, 12.') : nt('li', 'Novidade', 'Qua', 'Bruno entrou no seu lugar', 'Ensaio de quarta, 9. Você não precisa ir.')}</section>`
    },
    avisos: () =>
      `${volta('caixa')}<h1 class="oi">Quando o app me avisa</h1><div class="ops" role="radiogroup" aria-label="Quanto avisar">${op('nivel', 0, 'Só o que pede a minha resposta', 'Convocações e pedidos de troca')}${op('nivel', 1, 'O essencial', 'O que pede resposta e o lembrete da véspera')}${op('nivel', 2, 'Tudo', 'Também avisos, oração e o versículo do dia')}</div><section class="quieto" style="padding:4px 20px 8px">${chave('Silêncio à noite', 'Das 22:00 às 7:00, nada toca', true)}${chave('Durante o encontro', 'Sem som enquanto ele acontece', true)}${chave('Versículo do dia', 'Às 7:00', false)}</section><h2 class="sec">Na tela do celular</h2><section class="quieto lista">${lin(i('inicio', 'ico'), 'Pôr o próximo encontro na tela de início', 'Um quadro que mostra a sua parte sem abrir o app', '', 'data-abre="widget"')}</section><div style="text-align:center;margin-top:8px"><button class="lk" data-d="Aqui você liga e desliga cada tipo, por comunidade">Escolher um por um</button></div>`,
    perfil: () => {
      const n = lider() ? 'Ana Ribeiro' : 'Carla Menezes'
      const l = (t, s, a) => `<button class="lin" ${a}><div><b>${t}</b>${s ? `<span>${s}</span>` : ''}</div>${i('ir')}</button>`
      return `${topo()}<section style="display:grid;justify-items:center;margin:30px 0 6px">${av(n, 92)}<h1 class="oi" style="margin-top:14px">${n}</h1><p class="sub">${lider() ? 'Administração' : 'Música, vocal'}</p><button class="lk" data-ir="editarPerfil">Editar</button></section><p class="grupo">VOCÊ</p><section class="quieto lista">${l('Minha escala e dias em que não posso', 'A liderança vê antes de montar a escala', 'data-ir="minhas"')}${l('Jovens Esperança', 'Trocar de comunidade, entrar em outra ou sair', 'data-ir="comunidades"')}</section><p class="grupo">AJUSTES</p><section class="quieto lista">${l('Quando o app me avisa', 'O essencial', 'data-ir="avisos"')}${l('Aparência', 'Noite', 'data-d="Aqui você escolhe noite, manhã ou igual ao celular"')}${l('Idioma', 'Português', 'data-d="Aqui troca o idioma"')}${l('Segurança', 'Código extra e aparelhos', 'data-ir="seguranca"')}${l('Sem internet', 'O que está guardado neste aparelho', 'data-ir="offline"')}</section><p class="grupo">AJUDA</p><section class="quieto lista">${l('Rever o passeio', 'Conheça o app em um minuto', 'data-d="Aqui abre o passeio que você já aprovou"')}${l('Dúvidas e contato', 'Como fazer, termos e versão', 'data-ir="ajuda"')}${l('Privacidade e dados', 'Exportar, bloquear, excluir a conta', 'data-ir="privacidade"')}</section>${lider() ? `<p class="grupo">SÓ PARA VOCÊ, CRIADOR</p><section class="quieto lista">${l('Plataforma', '3 igrejas, 1 pedido de acesso', 'data-ir="plataforma"')}</section>` : ''}<div style="text-align:center;margin-top:10px"><button class="lk" data-ir="entrar">Sair da conta</button></div>`
    },
  }
  const ABAS = [['inicio', 'inicio', 'Início'], ['agenda', 'agenda', 'Agenda'], ['comunidade', 'comunidade', 'Comunidade'], ['perfil', 'perfil', 'Perfil']]
  const SEM_BARRA = ['novo1', 'novo2', 'novo3', 'novoFim', 'aovivo']
  const COM_CEU = ['inicio', 'novoFim', 'aovivo']
  const SOL = { novoFim: 1, aovivo: 1 }
  const FAZER = {
    lider: [
      ['agenda', 'Marcar um encontro', 'Culto, ensaio, ação social', 'data-ir="novo1"'],
      ['comunidade', 'Chamar alguém para servir', 'Num encontro que já está marcado', 'data-ir="chamar"'],
      ['sino', 'Mandar um aviso', 'Para a comunidade ou para um ministério', 'data-ir="novoAviso"'],
      ['perfil', 'Convidar uma pessoa', 'Por link ou pelo QR da parede', 'data-ir="convidar"'],
    ],
    membro: [
      ['orar', 'Pedir oração', 'A comunidade ora com você', 'data-ir="pedirOracao"'],
      ['inicio', 'Agradecer', 'Conte o que deu certo', 'data-ir="pedirOracao"'],
      ['agenda', 'Avisar que não posso num dia', 'A liderança vê antes de montar a escala', 'data-ir="minhas"'],
      ['musica', 'Sugerir uma música', 'Para os próximos encontros', 'data-ir="musicas"'],
    ],
  }
  const COM = [12, 15, 19, 20, 25]
  const cab = (t) => `<div class="punho"></div><div class="fcab"><h2>${t}</h2><button class="lk" data-fecha style="padding:0 10px">Fechar</button></div>`
  const FOLHAS = {
    cal: () =>
      `${cab('Dezembro')}<div class="mes">${[...'DSTQQSS'].map((x) => `<span>${x}</span>`).join('')}<i></i><i></i>${Array.from({ length: 31 }, (_, k) => {
        const d = k + 1
        return `<button data-mes="${d}" class="${d == 11 ? 'hoje' : d < 11 ? 'passou' : ''} ${COM.includes(d) ? 'ev' : ''}" aria-label="${d} de dezembro${COM.includes(d) ? ', tem encontro' : ''}">${d}</button>`
      }).join('')}</div>`,
    fazer: () => `${cab('O que você quer fazer?')}<div style="margin-top:6px">${FAZER[quem].map(([ic, t, s, a]) => lin(i(ic, 'ico'), t, s, '', a)).join('')}</div>`,
    widget: () =>
      `${cab('O encontro na tela de início')}<p class="sub" style="padding:6px 8px 0">Segure o dedo num espaço vazio da tela do celular, toque em Editar e escolha ${NOME}. O quadro mostra o próximo encontro e a sua parte, e o sol sobe conforme o dia chega.</p><div class="wds" style="margin:18px 8px 6px"><div class="wd"><i class="ws"></i><span class="wq">Amanhã</span><b class="wh">16:00</b><span class="wt">Sábado Jovem</span><span class="est ve">${i('ok')}Você no vocal</span></div></div>`,
  }

  // A lente estica no caminho e assenta no destino, como uma gota.
  const lente = (cx, anima) => {
    const a = $(':scope>.on', cx)
    let l = $(':scope>.lente', cx)
    if (!a || !a.offsetWidth) { if (l) l.style.opacity = 0; return }
    const n = { l: a.offsetLeft, w: a.offsetWidth }
    if (!l) { l = document.createElement('i'); l.className = 'lente'; cx.prepend(l) }
    const o = l._p
    Object.assign(l.style, { left: n.l + 'px', width: n.w + 'px', top: a.offsetTop + 'px', height: a.offsetHeight + 'px', opacity: 1 })
    l._p = n
    if (!o || !anima || calmo || o.l == n.l) return
    const e = Math.min(o.l, n.l), d = Math.max(o.l + o.w, n.l + n.w) - e
    l.animate([
      { left: o.l + 'px', width: o.w + 'px' },
      { left: e + d * 0.06 + 'px', width: d * 0.88 + 'px', transform: 'scaleY(.9)', offset: 0.38 },
      { left: n.l + 'px', width: n.w + 'px', transform: 'scaleY(1.03)', offset: 0.78 },
      { left: n.l + 'px', width: n.w + 'px', transform: 'none' },
    ], { duration: 480, easing: 'cubic-bezier(.3,.7,.2,1)' })
  }
  const lentes = () => $$('[data-lente],#barra,#quem,#tema').forEach((c) => lente(c))
  const marca = (cx, b) => { $$(':scope>button', cx).forEach((x) => x.classList.toggle('on', x == b)); lente(cx, true) }
  const ceuSol = () => fone.style.setProperty('--sol', SOL[tela] ?? FALTA[falta][2])
  const entra = (c) => {
    c.classList.remove('entra'); void c.offsetWidth
    ;[...c.children].forEach((x, k) => x.style.setProperty('--k', k)); c.classList.add('entra')
  }
  const rola = () => {
    const y = tl.scrollTop
    $('.topo', tl)?.classList.toggle('vidro', y > 16)
    $('#ceu').style.transform = `translateY(${-Math.min(y * 0.35, 150)}px)`
  }
  function mostra(n) {
    if (ABAS.some((a) => a[0] == n)) ultAba = n
    tela = n
    folha(false)
    tl.innerHTML = T[n](); entra(tl); tl.scrollTop = 0; rola()
    fone.dataset.ceu = COM_CEU.includes(n) ? '' : 'baixo'
    ceuSol()
    const b = $('#barra'); b.style.display = SEM_BARRA.includes(n) ? 'none' : ''
    const x = $(`[data-aba="${ultAba}"]`, b); if (x) marca(b, x)
    $$('[data-lente]', tl).forEach((c) => lente(c))
    UJ.depois.forEach((f) => f(n))
  }
  const avisa = (t, desf) => {
    clearTimeout(tAviso)
    const a = $('#aviso')
    a.innerHTML = `<span>${t}</span>${desf ? '<button class="lk" data-desf>Desfazer</button>' : ''}`
    a.classList.add('on')
    if (desf) $('button', a).onclick = () => { a.classList.remove('on'); desf() }
    tAviso = setTimeout(() => a.classList.remove('on'), desf ? 6000 : 3200)
  }
  const folha = (qual) => {
    if (qual) $('#folha').innerHTML = FOLHAS[qual]()
    fone.classList.toggle('aberta', !!qual)
  }
  const pulsa = () => { const s = $('#sol'); s.classList.remove('pulsa'); void s.offsetWidth; s.classList.add('pulsa') }
  const refaz = () => { const y = tl.scrollTop; tl.classList.remove('entra'); tl.innerHTML = T[tela](); tl.scrollTop = y; $$('[data-lente]', tl).forEach((c) => lente(c)); rola() }

  $('#barra').innerHTML =
    ABAS.slice(0, 2).map(([k, c, t]) => `<button data-aba="${k}">${i(c)}${t}</button>`).join('') +
    `<button class="nv" data-abre="fazer" aria-label="Novo: o que você quer fazer?"><svg viewBox="0 0 60 18" aria-hidden="true"><path d="M30 2v6M14 6l3.500 5M46 6l-3.500 5"/></svg><b>Novo</b></button>` +
    ABAS.slice(2).map(([k, c, t]) => `<button data-aba="${k}">${i(c)}${t}</button>`).join('')

  tl.addEventListener('scroll', rola, { passive: true })
  fone.addEventListener('click', (e) => {
    if (e.target.id == 'veu') return folha(false)
    const b = e.target.closest('button')
    if (!b) return
    const d = b.dataset
    for (const f of UJ.cliques) if (f(b, d)) return
    if (d.aba) return mostra(d.aba)
    if (d.ir) { if (d.ir == 'novo1' && tela != 'novo2') { fora.clear() } return mostra(d.ir) }
    if (d.abre) return folha(d.abre)
    if ('fecha' in d) return folha(false)
    if (d.mes) { folha(false); return d.mes == 12 ? mostra('encontro') : d.mes == 20 ? mostra('acao') : avisa(COM.includes(+d.mes) ? `Aqui abre o encontro do dia ${d.mes}` : `Nada marcado no dia ${d.mes}`) }
    if (d.dia) {
      dia = +d.dia; marca(b.parentNode, b)
      $$('.dia', tl).forEach((x) => x.setAttribute('aria-pressed', x == b))
      const c = $('#doDia'); c.innerHTML = doDia()
      if (!calmo) c.firstChild.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' })
      return
    }
    if (d.dia2) {
      diaAg = +d.dia2; marca(b.parentNode, b)
      $$('.dia', tl).forEach((x) => x.setAttribute('aria-pressed', x == b))
      const g = $('#g' + diaAg)
      if (!g) return avisa(`Nada marcado ${diaAg ? 'neste dia' : 'hoje'}`)
      return tl.scrollTo({ top: g.offsetTop - 90, behavior: calmo ? 'auto' : 'smooth' })
    }
    if (d.rola) return tl.scrollTo({ top: $('#' + d.rola).offsetTop - 80, behavior: calmo ? 'auto' : 'smooth' })
    if ('someu' in d) { soMeu = !soMeu; b.setAttribute('aria-checked', soMeu); $('#lag').innerHTML = listaAgenda(); return }
    if ('sw' in d) return b.setAttribute('aria-checked', b.getAttribute('aria-checked') != 'true')
    if (d.op) {
      st[d.op] = +d.v
      $$(`[data-op="${d.op}"]`, tl).forEach((x) => { x.classList.toggle('on', x == b); x.setAttribute('aria-checked', x == b) })
      if (d.op == 'nivel') avisa(['Só o que pede a sua resposta vai tocar', 'Respostas e lembretes da véspera', 'Tudo vai tocar'][st.nivel])
      return
    }
    if (d.pes) {
      const k = +d.pes
      fora.has(k) ? fora.delete(k) : fora.add(k)
      b.setAttribute('aria-pressed', !fora.has(k))
      $('#pub').textContent = `Publicar e avisar ${vao()} pessoas`
      return
    }
    if ('publica' in d) { mostra('novoFim'); setTimeout(pulsa, 500); return avisa('Encontro publicado', () => mostra('novo3')) }
    if (d.lado) { lado = d.lado; marca(b.parentNode, b); const c = $('#lado'); c.innerHTML = T.comunidade().split('<div id="lado">')[1].slice(0, -6); entra(c); return }
    if ('prox' in d) { etapa = Math.min(etapa + 1, ROT.length - 1); refaz(); pulsa(); return avisa(`Agora: ${ROT[etapa][1]}`) }
    if (d.resp) { respondeu = d.resp; refaz(); return avisa(d.resp == 'sim' ? 'Que bom ter você no Louvor' : 'A liderança foi avisada', () => { respondeu = ''; refaz() }) }
    if ('lidas' in d) { lidas = true; refaz(); return avisa('Tudo marcado como lido', () => { lidas = false; refaz() }) }
    if ('lembra' in d) { b.classList.add('balanca'); setTimeout(() => { lembrado = true; refaz() }, calmo ? 0 : 620); return avisa('Davi recebeu o lembrete') }
    if ('aceita' in d) {
      b.className = 'b ok'; b.innerHTML = i('ok', 'traco') + 'Aceito'; pulsa()
      const c = $('#conv')
      setTimeout(() => { c.classList.add('foi'); respondeu = 'sim'; avisa('Que bom ter você no Louvor', () => { respondeu = ''; c.classList.remove('foi'); b.className = 'b p'; b.textContent = 'Aceitar' }) }, calmo ? 0 : 900)
      return
    }
    if ('nao' in d) { const c = $('#conv'); c.classList.add('foi'); respondeu = 'nao'; return avisa('A liderança foi avisada', () => { respondeu = ''; c.classList.remove('foi') }) }
    if ('assume' in d) { b.className = 'b ok'; b.innerHTML = i('ok', 'traco') + 'A projeção é sua'; return avisa('Thiago foi avisado', () => { b.className = 'b p'; b.textContent = 'Eu posso ajudar' }) }
    if ('ora' in d) { $('span', b).textContent = b.classList.toggle('ok') ? 'Orando' : 'Estou orando'; return }
    if ('marca' in d) return b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') != 'true')
    if (d.feito) { b.closest('.par').outerHTML = `<p class="est ve" style="margin-top:12px">${i('ok')}${d.feito}</p>`; return avisa(d.feito) }
    if (d.d) { folha(false); avisa(d.d) }
  })
  addEventListener('keydown', (e) => { if (e.key == 'Escape') folha(false) })
  const grupo = (id, ops, ini, f) => {
    const c = $(id)
    c.innerHTML = ops.map(([k, t]) => `<button data-k="${k}" class="${k == ini ? 'on' : ''}">${t}</button>`).join('')
    c.onclick = (e) => { const b = e.target.closest('button'); if (b) { marca(c, b); f(b.dataset.k) } }
  }
  const raiz = document.documentElement
  grupo('#quem', [['lider', 'Líder'], ['membro', 'Membro']], quem, (k) => { quem = k; respondeu = ''; mostra(SEM_BARRA.includes(tela) && tela != 'aovivo' ? 'inicio' : tela) })
  grupo('#tema', [['escuro', 'Noite'], ['claro', 'Manhã']], raiz.classList.contains('claro') ? 'claro' : 'escuro', (k) => raiz.classList.toggle('claro', k == 'claro'))
  $('#falta').oninput = (e) => { falta = +e.target.value; $('#faltaT').textContent = FALTA[falta][0]; refaz(); ceuSol() }
  $('#atalhos').innerHTML = [['agenda', 'Agenda'], ['encontro', 'Encontro'], ['novo1', 'Novo encontro'], ['caixa', 'Notificações'], ['avisos', 'Ajustes de aviso'], ['aovivo', 'Ao vivo'], ['comunidade', 'Comunidade'], ['perfil', 'Perfil']]
    .map(([k, t]) => `<button class="chip" data-vai="${k}">${t}</button>`).join('')
  $('#atalhos').onclick = (e) => {
    const b = e.target.closest('button')
    if (!b) return
    if (b.dataset.vai == 'novo1') fora.clear()
    mostra(b.dataset.vai)
    if (innerWidth < 861) fone.scrollIntoView({ behavior: calmo ? 'auto' : 'smooth' })
  }
  $$('[data-i]').forEach((s) => { s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.innerHTML = I[s.dataset.i] })
  // O nome ainda está por escolher: a página deixa ver cada proposta debaixo do widget e no aviso.
  const nomeia = () => $$('[data-nome]').forEach((s) => (s.textContent = NOME))
  $('#nomes').innerHTML = ['Blesseven', 'Uni Jovem']
    .map((n) => `<button class="chip ${n == NOME ? 'on' : ''}" role="radio" aria-checked="${n == NOME}" data-n="${n}">${i('ok')}${n}</button>`).join('')
  $('#nomes').onclick = (e) => {
    const b = e.target.closest('button')
    if (!b) return
    NOME = b.dataset.n
    $$('#nomes button').forEach((x) => { x.classList.toggle('on', x == b); x.setAttribute('aria-checked', x == b) })
    nomeia()
  }
  nomeia()
  $('#fam').innerHTML = [['inicio', 'Início'], ['agenda', 'Agenda'], ['comunidade', 'Comunidade'], ['perfil', 'Perfil'], ['sino', 'Notificações'], ['roteiro', 'Roteiro'], ['musica', 'Repertório'], ['lugar', 'Lugar'], ['orar', 'Oração'], ['espera', 'Aguardando']]
    .map(([k, t]) => `<div>${i(k, 'aceso')}${t}</div>`).join('')
  // O segundo arquivo (telas.js) acrescenta as outras telas por aqui.
  const UJ = (window.UJ = {
    T, I, FOLHAS, FAZER, SEM_BARRA, COM_CEU, SOL, ROT, GENTE, st, i, av, lin, est, op, chip, chave, volta, topo, nt, passo, lider, mostra, avisa, folha, refaz, lente, pulsa,
    cliques: [], depois: [],
    get quem() { return quem }, get ultAba() { return ultAba }, get tela() { return tela }, get nome() { return NOME },
    get etapa() { return etapa }, set etapa(v) { etapa = v },
  })
  mostra('inicio'); lentes()
  setTimeout(ceuSol, 160)
  document.fonts?.ready.then(lentes)
  addEventListener('resize', lentes)
  Object.assign(window, { mostraTela: mostra, abreFolha: folha, quemUsa: (k) => { quem = k; mostra(tela) } })
}
