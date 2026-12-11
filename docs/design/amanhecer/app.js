{
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]
  const fone = $('#fone')
  const tl = $('#tela')
  const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches

  const P = {
    sol: 'M3 18h18M7 18a5 5 0 0 1 10 0M12 4v4M4.9 9.9l1.8 1.8M19.1 9.9l-1.8 1.8M8 21.5h8',
    cal: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 10h18M8 3v4M16 3v4',
    gente:
      'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8',
    eu: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5a7.5 7.5 0 0 1 15 0',
    sino: 'M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9zM10 20a2.2 2.2 0 0 0 4 0',
    ir: 'M9 5l7 7-7 7',
    volta: 'M15 5l-7 7 7 7',
    ok: 'M5 12.5l4.5 4.5L19 7',
    rel: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.2 2',
    pino: 'M12 21s7-6.1 7-11.5a7 7 0 0 0-14 0C5 14.9 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    mus: 'M9 18V6l11-2v12M9 18a2.8 2.8 0 1 1-5.6 0A2.8 2.8 0 0 1 9 18zM20 16a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0z',
    env: 'M12 15V3.5M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7',
    cor: 'M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 6.8 4.500 4.500 0 0 1 20.500 9C20.500 15 12 20 12 20z',
    fix: 'M9 3.500h6l-1 6 3.500 4h-11l3.500-4-1-6zM12 13.500V21',
    troca: 'M4 8h15l-4-4M20 16H5l4 4',
    globo: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3.500 3 3.500 15 0 18M12 3c-3.500 3-3.500 15 0 18',
    esc: 'M12 3l7.500 3v5.500c0 4.500-3.200 8-7.500 9.500-4.300-1.500-7.500-5-7.500-9.500V6L12 3z',
  }
  const i = (n, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`
  const CORES = ['#FFB49C', '#C3B8FF', '#FFD892', '#9BE3CB', '#F7B2D4', '#A9CBFF']
  const av = (n, l = 36) => {
    const c = CORES[[...n].reduce((a, x) => a + x.charCodeAt(0), 0) % 6]
    const ini = n.split(' ').map((x) => x[0]).join('').slice(0, 2)
    return `<span class="av" style="--c:${c};width:${l}px;height:${l}px;font-size:${l * 0.36}px">${ini}</span>`
  }
  const lin = (ic, t, s, x = '', a = '') =>
    `<button class="lin" ${a}>${ic}<div><b>${t}</b>${s ? `<span>${s}</span>` : ''}</div>${x}${i('ir')}</button>`

  const FALTA = [
    ['em 5 dias', 'Em 5 dias, às 16:00', 0.12],
    ['em 2 dias', 'Em 2 dias, às 16:00', 0.42],
    ['amanhã', 'Amanhã, às 16:00', 0.74],
    ['acontecendo agora', 'Acontecendo agora', 1],
  ]
  let quem = 'lider', falta = 2, aba = 'inicio', sub = 'resumo', lembrado = false, dia = 0, tAviso

  const topo = () =>
    `<header class="topo"><span class="casa">${av('Jovens Esperança')}Jovens Esperança</span><button class="sino" data-d="Aqui abre a caixa de notificações">${i('sino')}Notificações<span class="n">2</span></button></header>`
  const DIAS = ['Sex 11', 'Sáb 12', 'Dom 13', 'Seg 14', 'Ter 15', 'Qua 16', 'Qui 17']
  const EV = {
    1: ['16:00', 'Sábado Jovem', 'Salão da igreja', 'data-ir="encontro"'],
    4: ['19:30', 'Ensaio do louvor', 'Salão da igreja', 'data-d="Aqui abre o ensaio"'],
  }
  const doDia = () =>
    EV[dia]
      ? lin(`<span class="h">${EV[dia][0]}</span>`, EV[dia][1], EV[dia][2], '', EV[dia][3])
      : `<p class="sub" style="padding:20px 0">Nada marcado para hoje.</p>`.replace('hoje', dia ? 'este dia' : 'hoje')
  const NOMES = ['Carla Menezes', 'Bruno Tavares', 'Beatriz Moraes', 'Larissa Duarte']
  const lembrar = () =>
    lembrado
      ? `<button class="b ok" disabled>${i('ok', 'traco')}Davi foi lembrado</button>`
      : `<button class="b p" data-lembra>${i('sino')}Lembrar Davi</button>`

  const ROT = [
    ['16:00', 'Boas-vindas', '5 min, com Larissa'],
    ['16:05', 'Louvor', '18 min, com Carla, Bruno, Mateus e Thiago'],
    ['16:23', 'Oração', '7 min, com Beatriz'],
    ['16:30', 'Dinâmica', '10 min, com Davi'],
    ['16:40', 'Estudo da lição', '15 min, com Bruno'],
    ['16:55', 'Encerramento', '5 min, com Júlia'],
  ]
  const ESC = [
    ['Davi Monteiro', 'Dinâmica', 0],
    ['Carla Menezes', 'Vocal', 1],
    ['Bruno Tavares', 'Violão e estudo', 1],
    ['Larissa Duarte', 'Boas-vindas', 1],
    ['Beatriz Moraes', 'Oração', 1],
  ]
  const S = {
    resumo: () =>
      `<section class="quieto lista">${lin(i('cal', 'ico'), 'Sábado, 12 de dezembro', '16:00 às 17:00', '', 'data-cal')}${lin(i('pino', 'ico'), 'Salão da igreja', 'Entrada lateral, ao lado da secretaria', '', 'data-d="Aqui abre o mapa até o salão"')}${lin(i('mus', 'ico'), 'Repertório', '4 músicas', '', 'data-d="Aqui abre o repertório"')}${lin(i('gente', 'ico'), 'Escala', '8 de 9 confirmaram', '', 'data-ir="encontro" data-sub="escala"')}</section>`,
    roteiro: () =>
      `<section class="quieto rot">${ROT.map(([h, t, s], k) => {
        const agora = falta == 3 && k == 1
        return `<div class="et ${agora ? 'agora' : ''}"><time>${h}</time><i></i><div><b>${t}</b><span>${agora ? '<em>Agora.</em> ' : ''}${s}</span></div></div>`
      }).join('')}</section>`,
    escala: () =>
      `<section class="quieto cx"><h3 class="medio">8 de 9 confirmaram</h3><div class="trilho"><i></i></div><p class="sub">Falta o Davi, da dinâmica.</p>${quem == 'lider' ? `<div style="margin-top:16px">${lembrar()}</div>` : ''}</section><section class="quieto lista" style="margin-top:14px">${ESC.map(
        ([n, f, o]) =>
          `<div class="lin">${av(n, 42)}<div><b>${n}</b><span>${f}</span></div><span class="est ${o ? 've' : 'ou'}">${i(o ? 'ok' : 'rel')}${o ? 'Confirmou' : 'Aguardando'}</span></div>`,
      ).join('')}</section>`,
  }
  const T = {
    entrar: () =>
      `<h1 class="oi" style="margin-top:48px">Que bom<br>ver você</h1><form class="vidro cx" style="margin-top:106px"><label for="em">E-mail</label><input class="campo" id="em" type="email" value="ana@exemplo.com"><label for="se">Senha</label><input class="campo" id="se" type="password" value="demonstracao"><button class="b p">Entrar</button></form><div style="text-align:center;margin-top:8px"><button class="lk" data-d="Aqui a pessoa recebe um link no e-mail">Esqueci a senha</button></div>`,
    inicio: () => {
      const l = quem == 'lider'
      const acao = falta == 3
        ? `<button class="b p" data-ir="encontro" data-sub="roteiro">Acompanhar o roteiro</button>`
        : l ? lembrar() : `<button class="b p" data-d="Aqui abre o mapa até o salão">${i('pino')}Como chegar</button>`
      const meio = l
        ? `<div class="resp"><span class="pilha">${NOMES.map((n) => av(n)).join('')}</span><span><b style="font-weight:600">8 de 9</b> confirmaram</span></div>`
        : `<p class="est ve" style="margin:18px 0">${i('ok')}Você canta no louvor</p>`
      const responder = l
        ? ''
        : `<div class="some" id="conv"><div><h2 class="sec">Para responder</h2><section class="quieto cx"><h3 class="medio">Noite de Louvor</h3><p class="sub" style="margin:3px 0 16px">Sexta, 25 de dezembro, 20:00. Você no vocal.</p><div class="par"><button class="b s" data-nao>Não posso</button><button class="b p" data-aceita>Aceitar</button></div></section></div></div>`
      return `${topo()}<h1 class="oi">Boa tarde,<br>${l ? 'Ana' : 'Carla'}</h1><section class="vidro heroi"><p class="quando">${FALTA[falta][1]}</p><h2>Sábado Jovem</h2><p class="sub">Salão da igreja</p>${meio}${acao}<button class="b s mt" data-ir="encontro" ${l ? 'data-sub="escala"' : ''}>${l ? 'Ver a escala' : 'Ver o encontro'}</button></section>${responder}<h2 class="sec">Sua semana</h2><div class="vidro sem" data-lente>${DIAS.map(
        (d, k) =>
          `<button class="dia ${k == dia ? 'on' : ''} ${EV[k] ? 'ev' : ''}" data-dia="${k}" aria-pressed="${k == dia}">${d.slice(0, 3)}<b>${d.slice(4)}</b></button>`,
      ).join('')}</div><section class="quieto lista mt" id="doDia">${doDia()}</section>`
    },
    agenda: () =>
      `${topo()}<div style="display:flex;justify-content:space-between;align-items:end"><h1 class="oi">Agenda</h1><button class="red vidro" data-cal>${i('cal')}Calendário</button></div><div class="seg vidro" data-lente><button class="on" data-seg>Todos</button><button data-seg>Só o que é meu</button></div><section class="vidro cx"><p class="est ou">${i('troca')}Pede ajuda</p><h3 class="medio" style="margin-top:6px">Projeção, no Sábado Jovem</h3><p class="sub" style="margin:3px 0 16px">Sábado, 19 de dezembro. Thiago vai viajar com a família.</p><button class="b p" data-assume>Eu posso ajudar</button></section>${[
        ['Amanhã', 'sábado, 12', [EV[1]]],
        ['Terça', '15 de dezembro', [EV[4]]],
        ['Sábado', '19 de dezembro', [['16:00', 'Sábado Jovem', 'Salão da igreja', 'data-d="Aqui abre o encontro do dia 19"'], ['19:30', 'Noite de jogos', 'Sítio Recanto Verde', 'data-d="Aqui abre a Noite de jogos"']]],
      ].map(([a, b, e]) => `<h2 class="sec">${a}<small>${b}</small></h2><section class="quieto lista">${e.map((x) => lin(`<span class="h">${x[0]}</span>`, x[1], x[2], '', x[3])).join('')}</section>`).join('')}`,
    encontro: () =>
      `<div class="volta"><button class="red vidro" data-ir="inicio">${i('volta')}Voltar</button><button class="red vidro" data-d="Aqui abre o compartilhar do celular">${i('env')}Compartilhar</button></div><h1 class="oi">Sábado Jovem</h1><p class="sub">${FALTA[falta][1]}</p><div class="seg vidro" data-lente>${['resumo', 'roteiro', 'escala'].map((s) => `<button data-sub2="${s}" class="${s == sub ? 'on' : ''}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div><div id="sub">${S[sub]()}</div>`,
    comunidade: () =>
      `${topo()}<h1 class="oi">Comunidade</h1><p class="sub">15 pessoas servindo juntas</p><section class="vidro cx" style="margin-top:22px"><p class="est" style="color:var(--link)">${i('fix')}Aviso fixado</p><h2 class="grande" style="font-size:23px;margin-top:8px">Ensaio do louvor às 15:00</h2><p class="sub">Amanhã, antes do Sábado Jovem. Tragam as partituras.</p></section><h2 class="sec">Vamos orar</h2><section class="quieto cx"><p style="font-size:18px">Por sabedoria para escolher o curso da faculdade.</p><div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:16px"><span style="display:flex;align-items:center;gap:10px">${av('Thiago Azevedo', 32)}Thiago</span><button class="b s" style="width:auto;min-height:48px" data-ora>${i('cor')}<span>Estou orando</span></button></div></section><h2 class="sec">Pessoas e grupos</h2><section class="quieto lista">${lin(i('gente', 'ico'), 'Pessoas', '', `<span class="pilha">${NOMES.slice(0, 3).map((n) => av(n, 30)).join('')}</span>`, 'data-d="Aqui abre a lista de pessoas"')}${lin(i('mus', 'ico'), 'Música', 'Júlia Ramos lidera 4 pessoas', '', 'data-d="Aqui abre a Música"')}${lin(i('cor', 'ico'), 'Recepção', 'Beatriz Moraes lidera 3 pessoas', '', 'data-d="Aqui abre a Recepção"')}</section>`,
    perfil: () => {
      const n = quem == 'lider' ? 'Ana Ribeiro' : 'Carla Menezes'
      return `${topo()}<section style="display:grid;justify-items:center;margin:34px 0 26px">${av(n, 92)}<h1 class="oi" style="margin-top:14px">${n}</h1><p class="sub">${quem == 'lider' ? 'Administração' : 'Música, vocal'}</p></section><section class="quieto lista">${lin(i('sino', 'ico'), 'Quando o app me avisa', 'Encontros, convocações e avisos', '', 'data-d="Aqui abrem os ajustes de aviso"')}${lin(i('globo', 'ico'), 'Idioma', 'Português', '', 'data-d="Aqui troca o idioma"')}${lin(i('esc', 'ico'), 'Segurança', 'Código extra e aparelhos', '', 'data-d="Aqui abre a segurança"')}</section><section class="quieto lista" style="margin-top:14px">${lin(i('sol', 'ico'), 'Rever o passeio', 'Conheça o app em um minuto', '', 'data-tour')}${lin(i('volta', 'ico'), 'Sair da conta', '', '', 'data-ir="entrar"')}</section>`
    },
  }
  const ABAS = [['inicio', 'sol', 'Início'], ['agenda', 'cal', 'Agenda'], ['comunidade', 'gente', 'Comunidade'], ['perfil', 'eu', 'Perfil']]

  // A lente estica no caminho e assenta no destino, como uma gota.
  const lente = (cx, anima) => {
    const a = $(':scope>.on', cx)
    if (!a || !a.offsetWidth) return
    let l = $(':scope>.lente', cx)
    const n = { l: a.offsetLeft, w: a.offsetWidth }
    if (!l) { l = document.createElement('i'); l.className = 'lente'; cx.prepend(l) }
    const o = l._p
    Object.assign(l.style, { left: n.l + 'px', width: n.w + 'px', top: a.offsetTop + 'px', height: a.offsetHeight + 'px' })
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
  const sol = () => fone.style.setProperty('--sol', FALTA[falta][2])
  const entra = (c) => {
    c.classList.remove('entra'); void c.offsetWidth
    ;[...c.children].forEach((x, k) => x.style.setProperty('--k', k)); c.classList.add('entra')
  }
  const rola = () => {
    const y = tl.scrollTop
    $('.topo', tl)?.classList.toggle('vidro', y > 16)
    $('#ceu').style.transform = `translateY(${-Math.min(y * 0.35, 150)}px)`
  }
  function mostra(n, s) {
    const antes = aba
    aba = n; if (s) sub = s
    tl.innerHTML = T[n](); entra(tl); tl.scrollTop = 0; rola()
    fone.dataset.ceu = n == 'inicio' || n == 'entrar' ? '' : 'baixo'
    const b = $('#barra'); b.style.display = n == 'entrar' ? 'none' : ''
    const alvo = n == 'encontro' ? (antes == 'agenda' ? 'agenda' : $('.on', b)?.dataset.aba ?? 'inicio') : n
    const x = $(`[data-aba="${alvo}"]`, b); if (x) marca(b, x)
    $$('[data-lente]', tl).forEach((c) => lente(c))
  }
  const avisa = (t, desf) => {
    clearTimeout(tAviso)
    const a = $('#aviso')
    a.innerHTML = `<span>${t}</span>${desf ? '<button class="lk" data-desf>Desfazer</button>' : ''}`
    a.classList.add('on')
    if (desf) $('button', a).onclick = () => { a.classList.remove('on'); desf() }
    tAviso = setTimeout(() => a.classList.remove('on'), desf ? 6000 : 2600)
  }
  const folha = (on) => fone.classList.toggle('aberta', on)
  const pulsa = () => { const s = $('#sol'); s.classList.remove('pulsa'); void s.offsetWidth; s.classList.add('pulsa') }

  const COM = [12, 15, 19, 25]
  $('#folha').innerHTML = `<div class="punho"></div><div style="display:flex;justify-content:space-between;align-items:center;padding-left:8px"><h2 class="grande" style="font-size:23px;margin:0">Dezembro</h2><button class="lk" data-fecha style="padding:0 10px">Fechar</button></div><div class="mes">${[...'DSTQQSS'].map((x) => `<span>${x}</span>`).join('')}<i></i><i></i>${Array.from({ length: 31 }, (_, k) => {
    const d = k + 1
    return `<button data-mes="${d}" class="${d == 11 ? 'hoje' : d < 11 ? 'passou' : ''} ${COM.includes(d) ? 'ev' : ''}" aria-label="${d} de dezembro${COM.includes(d) ? ', tem encontro' : ''}">${d}</button>`
  }).join('')}</div>`
  $('#barra').innerHTML = ABAS.map(([k, c, t]) => `<button data-aba="${k}">${i(c)}${t}</button>`).join('')

  tl.addEventListener('scroll', rola, { passive: true })
  fone.addEventListener('submit', (e) => { e.preventDefault(); boasVindas() })
  fone.addEventListener('click', (e) => {
    if (e.target.id == 'veu') return folha(false)
    const b = e.target.closest('button')
    if (!b) return
    const d = b.dataset
    if (d.aba) return mostra(d.aba)
    if (d.ir) return mostra(d.ir, d.sub || (d.ir == 'encontro' ? 'resumo' : ''))
    if ('tour' in d) return boasVindas()
    if ('cal' in d) return folha(true)
    if ('fecha' in d) return folha(false)
    if (d.mes) { folha(false); return d.mes == 12 ? mostra('encontro', 'resumo') : avisa(COM.includes(+d.mes) ? `Aqui abre o encontro do dia ${d.mes}` : `Nada marcado no dia ${d.mes}`) }
    if (d.dia) {
      dia = +d.dia; marca(b.parentNode, b)
      $$('.dia').forEach((x) => x.setAttribute('aria-pressed', x == b))
      const c = $('#doDia'); c.innerHTML = doDia()
      if (!calmo) c.firstChild.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' })
      return
    }
    if (d.sub2) { sub = d.sub2; marca(b.parentNode, b); const c = $('#sub'); c.innerHTML = S[sub](); entra(c); return }
    if ('seg' in d) return marca(b.parentNode, b)
    if ('lembra' in d) { b.classList.add('balanca'); setTimeout(() => { lembrado = true; b.outerHTML = lembrar() }, calmo ? 0 : 620); return avisa('Davi recebeu o lembrete') }
    if ('aceita' in d) {
      b.className = 'b ok'; b.innerHTML = i('ok', 'traco') + 'Aceito'; pulsa()
      const c = $('#conv')
      setTimeout(() => { c.classList.add('foi'); avisa('Que bom ter você no Louvor', () => { c.classList.remove('foi'); b.className = 'b p'; b.textContent = 'Aceitar' }) }, calmo ? 0 : 900)
      return
    }
    if ('nao' in d) { const c = $('#conv'); c.classList.add('foi'); return avisa('A liderança foi avisada', () => c.classList.remove('foi')) }
    if ('assume' in d) { b.className = 'b ok'; b.innerHTML = i('ok', 'traco') + 'A projeção é sua'; return avisa('Thiago foi avisado', () => { b.className = 'b p'; b.textContent = 'Eu posso ajudar' }) }
    if ('ora' in d) { $('span', b).textContent = b.classList.toggle('ok') ? 'Orando' : 'Estou orando'; return }
    if (d.d) avisa(d.d)
  })
  // Primeiro acesso: o passeio acontece no app de verdade, e o sol sobe a cada passo.
  const PASSOS = {
    lider: [
      ['.heroi', 'Comece sempre por aqui', 'O próximo encontro fica no alto, com o que ainda falta resolver.'],
      ['[data-lembra]', 'Um toque resolve', 'Davi ainda não respondeu. Toque em Lembrar Davi para experimentar.', true],
      ['.sem', 'Sua semana inteira', 'Os dias com um ponto têm encontro. Toque no dia para ver.'],
      ['#barra', 'Quatro lugares, e só', 'Encontros na Agenda. Avisos e pessoas na Comunidade. Seus ajustes no Perfil.'],
    ],
    membro: [
      ['.heroi', 'Comece sempre por aqui', 'O próximo encontro e a sua parte nele ficam no alto.'],
      ['#conv .par', 'Chamaram você?', 'Responda com um toque. Toque em Aceitar para experimentar.', true],
      ['.sem', 'Sua semana inteira', 'Os dias com um ponto têm encontro. Toque no dia para ver.'],
      ['#barra', 'Quatro lugares, e só', 'Encontros na Agenda. Avisos e pessoas na Comunidade. Seus ajustes no Perfil.'],
    ],
  }
  let passo = -1, tPasso
  const nome = () => (quem == 'lider' ? 'Ana' : 'Carla')
  const boasVindas = (fim) => {
    $('#tour').classList.remove('on'); passo = -1
    fone.dataset.fase = fim ? 'fim' : 'comeco'; fone.dataset.ceu = ''
    fone.style.setProperty('--sol', fim ? 1 : 0.25)
    const c = $('#boas')
    c.innerHTML = fim
      ? `<h2>Pronto, ${nome()}</h2><p>O app é seu. Se quiser rever o passeio, ele fica no Perfil.</p><button class="b p" data-fim>Ir para o Início</button>`
      : `<h2>Olá, ${nome()}</h2><p>Em um minuto você conhece o app. É só um passeio: nada é enviado.</p><button class="b p" data-comeca>Começar</button><button class="b s" data-fim>Agora não</button>`
    c.classList.add('on'); entra(c); $('button', c).focus({ preventScroll: true })
    if (fim) pulsa()
  }
  const encerra = () => {
    clearTimeout(tPasso); passo = -1; lembrado = false
    $('#boas').classList.remove('on'); $('#tour').classList.remove('on'); delete fone.dataset.fase
    $('#aviso').classList.remove('on'); sol(); mostra('inicio')
  }
  const foca = () => {
    const [alvo, , , acao] = PASSOS[quem][passo]
    const f = fone.getBoundingClientRect(), x = $(alvo, fone), g = $('#guia')
    if (!x) return
    if (alvo != '#barra') tl.scrollTop += x.getBoundingClientRect().top - f.top - (alvo == '.heroi' ? 190 : 170)
    const r = x.getBoundingClientRect(), m = alvo == '#barra' ? 4 : 8
    const top = r.top - f.top - m, h = r.height + 2 * m
    Object.assign($('#foco').style, { left: r.left - f.left - m + 'px', top: top + 'px', width: r.width + 2 * m + 'px', height: h + 'px', borderRadius: (acao ? 34 : 36) + 'px' })
    const alt = g.offsetHeight
    g.style.top = (top + h + 18 + alt < f.height - 12 ? top + h + 18 : Math.max(16, top - alt - 18)) + 'px'
  }
  const vai = (n) => {
    clearTimeout(tPasso)
    const lista = PASSOS[quem]
    if (n >= lista.length) return boasVindas(true)
    if (n == 0 && passo < 0) { lembrado = false; $('#boas').classList.remove('on'); delete fone.dataset.fase; mostra('inicio'); tl.classList.remove('entra') }
    passo = n
    const [, titulo, texto] = lista[n]
    fone.style.setProperty('--sol', 0.35 + (n / lista.length) * 0.5)
    const pos = ((n + 1) / lista.length) * 100
    const antes = $('#guia .via i')?.style.left ?? '0%'
    $('#guia').innerHTML = `<div class="passo"><div class="via"><u style="width:${antes}"></u><i style="left:${antes}"></i></div>${n + 1} de ${lista.length}</div><div aria-live="polite"><h3>${titulo}</h3><p>${texto}</p></div><div class="pe"><button class="lk" data-fim>Pular</button><button class="b p" data-prox>${n == lista.length - 1 ? 'Concluir' : 'Próximo'}</button></div>`
    $('#tour').classList.add('on')
    requestAnimationFrame(() => { $('#guia .via u').style.width = pos + '%'; $('#guia .via i').style.left = `calc(${pos}% - ${n == lista.length - 1 ? 10 : 0}px)`; foca(); $('[data-prox]').focus({ preventScroll: true }) })
  }
  fone.addEventListener('click', (e) => {
    const b = e.target.closest('button')
    if (b && 'comeca' in b.dataset) return vai(0)
    if (b && 'prox' in b.dataset) return vai(passo + 1)
    if (b && 'fim' in b.dataset) return encerra()
    if (passo < 0 || !e.target.closest('#tour') || e.target.closest('#guia')) return
    // No passo de experimentar, o toque no alvo vale como toque no botão de verdade.
    const [alvo, , , acao] = PASSOS[quem][passo]
    const x = acao && (quem == 'lider' ? $(alvo, fone) : $('[data-aceita]', fone)), r = x && x.getBoundingClientRect()
    if (r && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) { x.click(); tPasso = setTimeout(() => vai(passo + 1), 1700) }
  })
  addEventListener('keydown', (e) => { if (e.key == 'Escape') { if (passo >= 0 || fone.dataset.fase) encerra(); else folha(false) } })
  $('#verTour').onclick = () => { boasVindas(); if (innerWidth < 861) fone.scrollIntoView({ behavior: calmo ? 'auto' : 'smooth' }) }
  const grupo = (id, ops, ini, f) => {
    const c = $(id)
    c.innerHTML = ops.map(([k, t]) => `<button data-k="${k}" class="${k == ini ? 'on' : ''}">${t}</button>`).join('')
    c.onclick = (e) => { const b = e.target.closest('button'); if (b) { marca(c, b); f(b.dataset.k) } }
  }
  const raiz = document.documentElement
  grupo('#quem', [['lider', 'Líder'], ['membro', 'Membro']], quem, (k) => { quem = k; if (fone.dataset.fase || passo >= 0) boasVindas(); else mostra('inicio') })
  grupo('#tema', [['escuro', 'Noite'], ['claro', 'Manhã']], raiz.classList.contains('claro') ? 'claro' : 'escuro', (k) => raiz.classList.toggle('claro', k == 'claro'))
  $('#falta').oninput = (e) => {
    falta = +e.target.value; $('#faltaT').textContent = FALTA[falta][0]; sol()
    const y = tl.scrollTop
    tl.classList.remove('entra'); tl.innerHTML = T[aba](); tl.scrollTop = y; lentes()
  }
  mostra('inicio'); lentes()
  setTimeout(sol, 160)
  document.fonts?.ready.then(lentes)
  addEventListener('resize', () => { lentes(); if (passo >= 0) foca() })
  Object.assign(window, { mostraTela: mostra, boasVindas, vai })
}
