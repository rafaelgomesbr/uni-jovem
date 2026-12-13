// Versão C: as outras telas do app, o cronômetro de quem conduz e a parede com todas as telas.
// Entra depois do app.js e acrescenta tudo pelo objeto UJ, sem mexer no que já estava aprovado.
{
  const U = window.UJ
  const { T, I, FAZER, SEM_BARRA, COM_CEU, SOL, ROT, GENTE, st, i, av, lin, est, op, chip, chave, volta, nt, lider, mostra, avisa, folha, refaz, pulsa } = U
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]
  const tl = $('#tela')
  const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches

  // Dois ícones novos da casa, com o mesmo sol pousado numa linha, e duas setas (pontuação).
  const sol = (cx, cy, r) => `<path class="s" d="M${cx - r} ${cy}a${r} ${r} 0 0 1 ${2 * r} 0z"/>`
  I.tempo = `<path d="M3 18h18M5 18a7 7 0 0 1 14 0M12 18l4-5M12 7.500V9"/>${sol(12, 18, 2.6)}`
  I.cesta = `<path d="M3 11h18M5.500 11l1.400 9h10.200l1.400-9M9.500 15v2M14.500 15v2"/>${sol(12, 11, 3.6)}`
  I.sobe = '<path d="M5 14l7-7 7 7"/>'
  I.desce = '<path d="M5 10l7 7 7-7"/>'

  // De onde a pessoa veio: o Voltar leva para lá, qualquer que tenha sido o caminho.
  let pilha = ['inicio']
  const ABAS = ['inicio', 'agenda', 'comunidade', 'perfil']
  const pai = (n) => {
    const k = pilha.lastIndexOf(n)
    return k > 0 ? pilha[k - 1] : k == 0 ? U.ultAba : pilha.at(-1) || U.ultAba
  }
  U.depois.push((n) => {
    const k = pilha.indexOf(n)
    if (ABAS.includes(n)) pilha = [n]
    else if (k >= 0) pilha.length = k + 1
    else pilha.push(n)
  })
  const vt = (n, extra = '') => volta(pai(n), 'Voltar', extra)

  Object.assign(st, { antes: 1, ver: 0, adiar: 0, dur: 1, func: 0, troca: 0, tom: 1, para: 0, ora: 0, quemve: 0, papel: 1, vers: 0, com: 0, faz: 0 })
  const campo = (rot, val = '', ph = '', tipo = 'text', cls = '') =>
    `<label class="rotulo2">${rot}<input class="campo ${cls}" type="${tipo}" value="${val}" placeholder="${ph}"></label>`
  const texto = (rot, ph) => `<label class="rotulo2">${rot}<textarea class="campo txt" placeholder="${ph}"></textarea></label>`
  const l = (t, s, a) => `<button class="lin" ${a}><div><b>${t}</b>${s ? `<span>${s}</span>` : ''}</div>${i('ir')}</button>`
  const fato = (rot, v) => `<div class="lin"><div><span>${rot}</span><b>${v}</b></div></div>`
  const marcavel = (ic, t, s, ligado, a = 'data-marca') =>
    `<button class="lin" ${a} aria-pressed="${ligado}">${ic}<div><b>${t}</b><span>${s}</span></div><span class="marca">${i('ok')}</span></button>`
  const multi = (t, ligado) => `<button class="chip mk" data-marca aria-pressed="${ligado}">${i('ok')}${t}</button>`
  const cta = (t, a, ic = '') => `<button class="b p" style="margin-top:22px" ${a}>${ic}${t}</button>`
  const fim = (t, a) => `<div style="text-align:center;margin-top:8px"><button class="lk" ${a}>${t}</button></div>`
  const vira = (t, depois, aviso) => `<button class="b p" style="margin-top:16px" data-vira="${depois}" data-toast="${aviso}">${t}</button>`
  const grupo = (id, rot, itens, estilo = '') =>
    `<span class="rotulo2" id="${id}" style="${estilo}">${rot}</span><div class="chips" role="radiogroup" aria-labelledby="${id}">${itens}</div>`
  const pn = (s) => s.split(/[ ,]/)[0]

  // Um QR de mentira, só para a tela ter a forma certa: não leva a lugar nenhum.
  const qr = (lado) => {
    let s = 7, r = ''
    const canto = (x, y) => (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)
    for (let y = 0; y < 21; y++)
      for (let x = 0; x < 21; x++) {
        s = (s * 16807) % 2147483647
        const meio = Math.abs(x - 10) < 3 && Math.abs(y - 10) < 3
        if (!canto(x, y) && !meio && s % 5 < 2) r += `<rect x="${x}" y="${y}" width="1" height="1"/>`
      }
    const olho = (x, y) => `<path fill-rule="evenodd" d="M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5z"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`
    return `<svg class="qr" viewBox="-2 -2 25 25" width="${lado}" height="${lado}" role="img" aria-label="Código QR de exemplo"><rect x="-2" y="-2" width="25" height="25" rx="2.500" fill="#fff"/><g fill="#1C1740">${r}${olho(0, 0)}${olho(14, 0)}${olho(0, 14)}</g><path d="M8 11.600h5" stroke="#1C1740" stroke-width=".500" stroke-linecap="round"/><path d="M8.700 11.600a1.800 1.800 0 0 1 3.600 0z" fill="#FF7B5E"/></svg>`
  }

  // Cronômetro do encontro: anda de verdade, um segundo por segundo.
  const ANT = ['1 minuto', '2 minutos', '5 minutos']
  const lim = () => [60, 120, 300][st.antes]
  const DUR = ROT.map((r) => parseInt(r[2]) * 60)
  const MINHA = 1 // No exemplo, quem usa como membro é a Carla, que canta no Louvor.
  let resta = 132, avisou = false, vou = false
  const mmss = (s) => `${s < 0 ? '+' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`
  const larg = () => Math.max(0, Math.min(100, 100 - (resta / DUR[U.etapa]) * 100))
  const recomeca = () => { U.etapa = lider() ? 1 : 0; resta = 132; avisou = false }

  // A degustação de hoje ("Levar para a minha igreja", D106), igual à do app: três exemplos que
  // rodam só no aparelho e uma ação. Mesmos textos e mesma ordem; nada sai dela nesta proposta.
  const ETD = ['Boas-vindas', 'Louvor', 'Estudo da lição', 'Encerramento']
  const dg = { ordem: [0, 1, 2, 3], resp: '', atual: 0, pediu: false }
  const FALA = {
    '': 'Aguardando a sua resposta.',
    sim: 'Você aceitou. Na vida real, a organização vê na hora.',
    nao: 'Você avisou que não pode ir. Na vida real, a organização recebe o aviso para chamar outra pessoa.',
  }
  const exemplo = (titulo, frase, corpo) =>
    `<section class="quieto cx ex"><header><p class="grupo">${titulo}</p><span class="tag">Exemplo</span></header><p class="sub">${frase}</p>${corpo}</section>`
  const degusta = () => {
    const roteiro = `<h3 class="medio">Sábado de exemplo, às 16:00</h3>${dg.ordem.map((k, p) => `<div class="ed"><span class="edn"><b>${p + 1}. ${ETD[k]}</b></span><button class="mv" data-dsobe="${p}" aria-label="Subir ${ETD[k]}" ${p ? '' : 'disabled'}>${i('sobe')}</button><button class="mv" data-ddesce="${p}" aria-label="Descer ${ETD[k]}" ${p == 3 ? 'disabled' : ''}>${i('desce')}</button></div>`).join('')}`
    const escala = `<p><b style="font-weight:600">Louvor · integrante · Sábado de exemplo</b></p><p aria-live="polite" style="margin:6px 0 14px">${FALA[dg.resp]}</p><button class="b s" data-dresp="sim">Aceitar a convocação de exemplo</button>${fim('Não posso ir (exemplo)', 'data-dresp="nao"')}`
    const ult = dg.atual == 3
    const aovivo = `<p class="grupo" style="margin:0">AGORA</p><h3 class="grande" aria-live="polite">${ETD[dg.atual]}</h3><p style="margin:4px 0 14px">${ult ? 'Etapa 4 de 4. É a última.' : `Etapa ${dg.atual + 1} de 4. Depois: ${ETD[dg.atual + 1]}`}</p><button class="b s" data-davanca ${ult ? 'disabled' : ''}>Avançar etapa (exemplo)${i('ir')}</button>${ult ? '<p class="sub" style="margin-top:8px">Esta já é a última etapa do exemplo.</p>' : ''}`
    const pedido = dg.pediu
      ? `<section class="vidro cx" style="margin-top:22px"><p class="est ou">${i('espera')}Aguardando resposta</p><h2 class="medio" style="margin-top:6px">Seu pedido foi enviado</h2><p class="sub">Feito hoje, às 9:41. A resposta chega aqui no app.</p></section>`
      : ''
    return `${vt('levar')}<h1 class="oi">Levar para a minha igreja</h1><p class="sub">Veja três exemplos e peça o acesso para a sua igreja.</p>${pedido}${exemplo('O ROTEIRO DO CULTO', 'Cada etapa na ordem, com quem conduz. Mude a ordem para ver.', roteiro)}${exemplo('A ESCALA', 'Cada pessoa recebe a convocação e responde com um toque.', escala)}${exemplo('NA HORA DO CULTO', 'Todos acompanham a etapa de agora e a que vem depois.', aovivo)}${dg.pediu ? '' : `<div class="pe"><button class="b p" data-ir="pedirAcesso">Pedir acesso para a minha igreja</button></div>`}`
  }

  let ordem = ROT.map((_, k) => k)
  const hhmm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
  const presentes = new Set([0, 1, 2, 3, 5, 7])
  const nao = new Set([20, 21, 27])
  const resumoNao = () => {
    const d = [...nao].sort((a, b) => a - b)
    if (!d.length) return 'Nenhum dia marcado. A liderança pode chamar você em qualquer dia.'
    return `Você marcou ${d.length == 1 ? '1 dia' : d.length + ' dias'}: ${d.length == 1 ? d[0] : d.slice(0, -1).join(', ') + ' e ' + d.at(-1)}.`
  }
  const MUS = [['Castelo forte', 'Ré', '1 semana'], ['Grandioso és tu', 'Sol', '1 semana'], ['Tu és fiel, Senhor', 'Dó', '3 semanas'], ['Mais perto quero estar', 'Mi', '2 meses']]
  const TONS = [['Dó', 'Sol', 'Lá m', 'Fá'], ['Ré', 'Lá', 'Si m', 'Sol'], ['Mi', 'Si', 'Dó# m', 'Lá'], ['Fá', 'Dó', 'Ré m', 'Si b']]
  const quando = (dia, t, s, a) => `<button class="lin" ${a}><span class="h" style="width:60px">${dia}</span><div><b>${t}</b>${s}</div>${i('ir')}</button>`
  const cabeca = (n, sub) => `<section class="centro" style="margin:22px 0 6px">${av(n, 92)}<h1 class="oi" style="margin-top:14px">${n}</h1><p class="sub">${sub}</p></section>`

  const novo3 = T.novo3, novoFim = T.novoFim
  Object.assign(T, {
    // Entrar no app
    entrar: () =>
      `<h1 class="oi" style="margin-top:120px;font-size:40px">${U.nome}</h1><p class="sub" style="max-width:24ch;font-size:18px">A programação da sua igreja e a sua parte nela.</p><section class="vidro cx" style="margin-top:112px"><button class="b s" data-ir="inicio">Continuar com a Apple</button><button class="b s mt" data-ir="inicio">Continuar com o Google</button><button class="b p mt" data-ir="entrarEmail">Entrar com e-mail</button></section>${fim('Primeira vez aqui? Criar conta', 'data-ir="criarConta"')}`,
    entrarEmail: () =>
      `${volta('entrar')}<h1 class="oi">Entrar com e-mail</h1><div style="margin-top:22px">${campo('E-mail', 'ana@exemplo.com', '', 'email')}${campo('Senha', '', 'Sua senha', 'password')}</div>${cta('Entrar', 'data-ir="inicio"')}${fim('Esqueci a senha', 'data-d="Aqui você recebe um e-mail para criar outra senha"')}`,
    criarConta: () =>
      `${volta('entrar')}<h1 class="oi">Criar conta</h1><p class="sub">Leva um minuto.</p><div style="margin-top:22px">${campo('Como você se chama', '', 'Nome e sobrenome')}${campo('E-mail', '', 'O e-mail que você mais usa', 'email')}${campo('Crie uma senha', '', 'Pelo menos 8 letras ou números', 'password')}</div><section class="quieto lista">${marcavel('', 'Li e aceito', 'Os termos de uso e a política de privacidade', false)}</section>${cta('Criar conta', 'data-ir="semCasa"')}`,
    semCasa: () =>
      `<h1 class="oi" style="margin-top:64px">Falta só a sua igreja</h1><p class="sub">Sua conta está pronta. Agora diga onde você serve.</p><section class="quieto lista" style="margin-top:26px">${lin(i('sino', 'ico'), 'Tenho um convite', 'Um código ou o QR da parede', '', 'data-ir="codigo"')}${lin(i('lugar', 'ico'), 'Procurar a minha igreja', 'Pelo nome ou pela cidade', '', 'data-ir="procurar"')}${lin(i('inicio', 'ico'), 'Levar para a minha igreja', 'Veja três exemplos antes de pedir o acesso', '', 'data-ir="levar"')}</section>${fim('Sair da conta', 'data-ir="entrar"')}`,
    codigo: () =>
      `${vt('codigo')}<h1 class="oi">Qual é o código?</h1><p class="sub">Ele vem no convite e também está escrito debaixo do QR da parede.</p><div style="margin-top:22px">${campo('Código do convite', 'SOL-4827', '', 'text', 'cod')}</div>${cta('Continuar', 'data-ir="achou"')}${fim('Ler o QR com a câmera', 'data-d="Aqui abre a câmera do celular"')}`,
    procurar: () =>
      `${vt('procurar')}<h1 class="oi">Procurar a minha igreja</h1><div style="margin-top:22px">${campo('Nome ou cidade', 'Esperança', '', 'search')}</div><h2 class="sec" style="margin-top:14px">Encontradas<small>2</small></h2><section class="quieto lista">${lin(av('Jovens Esperança', 42), 'Jovens Esperança', 'Igreja do bairro Esperança, Campinas', '', 'data-ir="achou"')}${lin(av('Coral Viva', 42), 'Coral Esperança Viva', 'Igreja Central, Sorocaba', '', 'data-d="Aqui abre esta comunidade"')}</section>${fim('Não achei a minha igreja', 'data-d="Aqui o app explica como pedir o convite a quem lidera"')}`,
    achou: () =>
      `${vt('achou')}<h1 class="oi">É esta a sua igreja?</h1><section class="vidro cx centro" style="margin-top:22px">${av('Jovens Esperança', 76)}<h2 class="grande" style="margin-top:14px">Jovens Esperança</h2><p class="sub">Igreja do bairro Esperança, Campinas</p><p class="sub" style="margin-top:10px">15 pessoas servindo. Quem lidera: Ana Ribeiro.</p></section>${cta('Pedir para entrar', 'data-ir="esperando"')}${fim('Não é esta', `data-ir="${pai('achou')}"`)}`,
    esperando: () =>
      `<h1 class="oi" style="margin-top:120px">Pedido enviado</h1><p class="sub" style="max-width:28ch">A liderança vai aprovar a sua entrada. O app avisa você na hora.</p><section class="vidro heroi" style="margin-top:96px"><p class="est ou">${i('espera')}Aguardando a liderança</p><h2>Jovens Esperança</h2><p class="sub">Pedido feito hoje, às 9:41</p><button class="b s" style="margin-top:20px" data-d="Aqui abre o passeio que você já aprovou">Conhecer o app enquanto espera</button></section>${fim('Cancelar o pedido', 'data-ir="semCasa"')}${fim('Exemplo: a liderança aprovou', 'data-salva="Você entrou em Jovens Esperança" data-para="inicio"')}`,
    levar: () => degusta(),
    pedirAcesso: () =>
      `${vt('pedirAcesso')}<h1 class="oi">Pedir acesso para a minha igreja</h1><p class="sub">Conte quem é você. A resposta chega aqui no app.</p><div style="margin-top:22px">${campo('Nome da igreja ou do grupo', '', 'Ex.: Jovens da Igreja Central')}${campo('Cidade', '', 'Cidade e estado')}</div>${grupo('rf', 'O que você faz lá', chip('faz', 0, 'Lidero os jovens') + chip('faz', 1, 'Lidero o louvor') + chip('faz', 2, 'Sou pastor ou ancião') + chip('faz', 3, 'Outra coisa'))}${texto('Quer contar mais? (se quiser)', 'Quantas pessoas servem, o que vocês organizam hoje')}${cta('Pedir acesso', 'data-pediu')}`,

    // Encontros
    novo3: () =>
      st.tipo != 3
        ? novo3()
        : `${volta('novo2')}${U.passo(3)}<h1 class="oi">Quem ajuda?</h1><div class="ops" role="radiogroup" aria-label="Quem ajuda">${op('ver', 0, 'Quem quiser', 'A comunidade é avisada e cada um diz se vai')}${op('ver', 1, 'Eu escolho as pessoas', 'Só quem você chamar recebe o convite')}</div>${grupo('rq', 'De quantas pessoas precisa', chip('dur', 0, '5') + chip('dur', 1, '10') + chip('dur', 2, '20') + chip('dur', 3, 'Quantas vierem'))}<section class="quieto lista">${l('O que levar', 'Você monta a lista e cada um marca o que leva', 'data-d="Aqui você escreve os itens: arroz, feijão, caixas"')}</section><button class="b p" style="margin-top:22px" data-publica>Publicar e avisar a comunidade</button>`,
    novoFim: () => (st.tipo != 3 ? novoFim() : novoFim().replace(/<p class="sub">[^<]*<\/p>/, '<p class="sub">A comunidade foi avisada. Quem disser que vai aparece na lista.</p>')),
    acao: () => {
      const lv = lider()
      const levar = [['Arroz, 10 kg', 'Carla leva', 1], ['Feijão, 10 kg', 'Bruno leva', 1], ['Óleo, 10 garrafas', 'Falta quem leve', 0], ['Caixas de papelão', 'Falta quem leve', 0]]
      const botao = lv
        ? `${vira('Chamar a comunidade', 'A comunidade foi avisada', 'Todos receberam: faltam 4 pessoas para as cestas')}<button class="b s mt" data-ir="inscricoes">Ver quem vai</button>`
        : vou
          ? `<button class="b ok" style="margin-top:16px" disabled>${i('ok', 'traco')}Você vai ajudar</button>`
          : `<button class="b p" style="margin-top:16px" data-vou>Eu vou ajudar</button>`
      return `${vt('acao', `<button class="red vidro" data-d="Aqui abre o compartilhar do celular">${i('env')}Compartilhar</button>`)}<p class="est li" style="margin-top:24px">${i('cesta')}Ação social</p><h1 class="oi" style="margin-top:4px">Cestas de Natal</h1><p class="sub">Domingo, 20 de dezembro, às 9:00</p><section class="vidro cx" style="margin-top:22px"><h2 class="medio">${vou ? 7 : 6} de 10 pessoas vão ajudar</h2><div class="trilho"><i style="width:${vou ? 70 : 60}%"></i></div><p class="sub">Faltam ${vou ? 3 : 4}. Qualquer pessoa da comunidade pode ir.</p>${botao}</section><h2 class="sec">O que levar<small>2 de 4</small></h2><section class="quieto lista">${levar.map(([t, s, ok]) => (ok ? `<div class="lin"><div><b>${t}</b><span>${s}</span></div>${est('ve', 'Garantido')}</div>` : `<div class="lin"><div><b>${t}</b>${est('ou', s)}</div><button class="b s cur" data-levo>Eu levo</button></div>`)).join('')}</section><h2 class="sec">Como vai ser<small>3 horas</small></h2><section class="quieto rot">${[['9:00', 'Montar as cestas', '1 hora, no salão'], ['10:00', 'Sair para entregar', '1 hora e meia, em 3 carros'], ['11:30', 'Oração de encerramento', '15 min, com Beatriz']].map(([h, t, s]) => `<div class="et"><time>${h}</time><i></i><div><b>${t}</b><span>${s}</span></div></div>`).join('')}</section><h2 class="sec">Onde</h2><section class="quieto lista">${lin(i('lugar', 'ico'), 'Praça do bairro Esperança', 'Ponto de encontro: em frente à padaria', '', 'data-d="Aqui abre o mapa até a praça"')}</section>`
    },
    inscricoes: () =>
      `${vt('inscricoes')}<h1 class="oi">6 de 10 vão ajudar</h1><p class="sub">Cestas de Natal. Domingo, 20 de dezembro.</p><div class="trilho" style="margin-top:20px"><i style="width:60%"></i></div><h2 class="sec">Vão ajudar<small>6</small></h2><section class="quieto lista">${[['Carla Menezes', 'Leva arroz'], ['Bruno Tavares', 'Leva feijão'], ['Beatriz Moraes', 'Conduz a oração'], ['Mateus Lima', 'Vai de carro'], ['Larissa Duarte', ''], ['Camila Souza', '']].map(([n, s]) => `<div class="lin">${av(n, 42)}<div><b>${n}</b>${s ? `<span>${s}</span>` : ''}</div></div>`).join('')}</section>${vira('Chamar mais gente', 'A comunidade foi avisada', 'Todos receberam: faltam 4 pessoas para as cestas')}${fim('Fechar a lista', 'data-d="Aqui a lista fecha e ninguém mais entra"')}`,
    dados: () =>
      `${vt('dados')}<h1 class="oi">Dados do encontro</h1><div style="margin-top:22px">${campo('Nome', 'Sábado Jovem')}</div><section class="quieto lista">${l('Dia e hora', 'Sábado, 12 de dezembro, das 16:00 às 17:00', 'data-abre="cal"')}${l('Lugar', 'Salão da igreja', 'data-ir="locais"')}</section>${grupo('rv', 'Quem pode ver', chip('ver', 0, 'A comunidade toda') + chip('ver', 1, 'Só quem serve'), 'margin-top:24px')}${cta('Guardar', 'data-salva="Encontro guardado"')}${fim('Cancelar ou adiar o encontro', 'data-ir="adiar"')}`,
    adiar: () =>
      `${vt('adiar')}<h1 class="oi">O que aconteceu?</h1><p class="sub">Sábado Jovem, sábado, 12 de dezembro.</p><div class="ops" role="radiogroup" aria-label="O que aconteceu">${op('adiar', 0, 'Mudou o dia ou a hora', 'As 9 pessoas são avisadas e confirmam de novo')}${op('adiar', 1, 'Não vai acontecer', 'Sai da agenda de todos')}</div>${texto('Recado para quem ia servir (se quiser)', 'Ex.: o salão está em reforma')}${cta('Continuar', 'data-adiar')}`,
    roteiroEd: () => {
      let m = 16 * 60
      const linhas = ordem.map((k, p) => {
        const [, t, d, q] = ROT[k], h = hhmm(m)
        m += parseInt(d)
        return `<div class="ed"><span class="h">${h}</span><button class="edn" data-ir="etapa"><b>${t}</b><span>${d}, com ${q}</span></button><button class="mv" data-sobe="${p}" aria-label="Subir ${t}" ${p ? '' : 'disabled'}>${i('sobe')}</button><button class="mv" data-desce="${p}" aria-label="Descer ${t}" ${p == ordem.length - 1 ? 'disabled' : ''}>${i('desce')}</button></div>`
      }).join('')
      return `${vt('roteiroEd')}<h1 class="oi">Mudar o roteiro</h1><p class="sub">6 etapas, 1 hora. Termina às ${hhmm(m)}.</p><section class="quieto" style="padding:6px 8px 6px 20px;margin-top:22px">${linhas}</section>${fim('Pôr mais uma etapa', 'data-ir="etapa"')}<h2 class="sec">Durante o encontro</h2>${grupo('ra', 'Avisar quem conduz a próxima etapa', chip('antes', 0, '1 minuto antes') + chip('antes', 1, '2 minutos antes') + chip('antes', 2, '5 minutos antes'))}<p class="sub" style="margin-top:-12px">A pessoa recebe o aviso e vê o cronômetro correr no celular, mesmo com a tela bloqueada.</p>${cta('Guardar', 'data-salva="Roteiro guardado"')}${fim('Usar um modelo pronto', 'data-ir="modelos"')}`
    },
    etapa: () =>
      `${vt('etapa')}<h1 class="oi">Oração</h1><p class="sub">Etapa 3 de 6, às 16:23.</p><div style="margin-top:22px">${campo('Nome da etapa', 'Oração')}</div>${grupo('rt', 'Quanto tempo', chip('dur', 0, '5 min') + chip('dur', 1, '7 min') + chip('dur', 2, '10 min') + chip('dur', 3, '15 min'))}${campo('Quem conduz', 'Bea', 'Comece a escrever o nome', 'search')}<section class="quieto lista" style="margin-top:-6px">${marcavel(av('Beatriz Moraes', 42), 'Beatriz Moraes', 'Da comunidade. Recebe o aviso da vez dela', true, 'data-um')}${marcavel(av('Beatriz Lopes', 42), 'Beatriz Lopes', 'Da comunidade. Recebe o aviso da vez dela', false, 'data-um')}${marcavel(i('perfil', 'ico'), 'Só o nome: Bea', 'Alguém de fora do app. Ninguém é avisado', false, 'data-um')}</section>${cta('Guardar etapa', 'data-salva="Etapa guardada"')}${fim('Tirar esta etapa', 'data-salva="Etapa tirada do roteiro"')}`,
    modelos: () =>
      `${vt('modelos')}<h1 class="oi">Modelos de roteiro</h1><p class="sub">Um modelo já traz as etapas e os tempos. Você só troca as pessoas.</p><section class="quieto lista" style="margin-top:22px">${l('Sábado Jovem', '6 etapas, 1 hora', 'data-salva="O roteiro agora segue o modelo Sábado Jovem"')}${l('Culto', '7 etapas, 1 hora e 25 minutos', 'data-salva="O roteiro agora segue o modelo Culto"')}${l('Vigília', '4 etapas, 2 horas', 'data-salva="O roteiro agora segue o modelo Vigília"')}${l('Ação social', 'Ponto de encontro, tarefas e oração final', 'data-salva="O roteiro agora segue o modelo Ação social"')}</section>${fim('Guardar o roteiro de hoje como modelo', 'data-d="Aqui você dá um nome ao modelo"')}`,
    serie: () =>
      `${vt('serie')}<h1 class="oi">Repete todo sábado</h1><p class="sub">Às 16:00, no Salão da igreja.</p><h2 class="sec">Próximos<small>4</small></h2><section class="quieto lista">${quando('12 dez', 'Sábado Jovem', est('ou', '8 de 9 confirmaram'), 'data-ir="encontro"')}${quando('19 dez', 'Sábado Jovem', est('ou', 'Falta montar a escala'), 'data-d="Aqui abre o encontro do dia 19"')}${quando('26 dez', 'Sábado Jovem', est('li', 'Sem escala ainda'), 'data-d="Aqui abre o encontro do dia 26"')}${quando('2 jan', 'Sábado Jovem', est('li', 'Sem escala ainda'), 'data-d="Aqui abre o encontro do dia 2"')}</section><section class="quieto" style="padding:4px 20px 8px;margin-top:14px">${chave('Mesma escala em todos', 'Cada sábado chama as mesmas 9 pessoas', false)}</section>${fim('Mudar o dia ou a hora de todos', 'data-d="Aqui você escolhe o novo dia e a nova hora"')}${fim('Parar de repetir', 'data-d="Aqui você confirma. Os sábados já marcados continuam"')}`,
    presenca: () =>
      `${vt('presenca')}<h1 class="oi"><span data-pc>${presentes.size}</span> de 9 chegaram</h1><p class="sub">Toque em quem está presente.</p><section class="quieto lista" style="margin-top:22px">${GENTE.map(([n, f], k) => marcavel(av(n, 42), n, f, presentes.has(k), `data-pre="${k}"`)).join('')}</section>${fim('Veio visita? Anotar o nome', 'data-d="Aqui você escreve o nome de quem veio visitar"')}${cta('Guardar presença', 'data-salva="Presença guardada"')}`,
    locais: () =>
      `${vt('locais')}<h1 class="oi">Lugares</h1><p class="sub">Onde a comunidade se encontra.</p><section class="quieto lista" style="margin-top:22px">${[['Salão da igreja', 'Entrada lateral, ao lado da secretaria'], ['Templo', 'Entrada principal'], ['Sítio Recanto Verde', 'Estrada do Recanto, km 4']].map(([t, s]) => lin(i('lugar', 'ico'), t, s, '', 'data-d="Aqui você muda o nome, o endereço e a dica de como chegar"')).join('')}</section>${fim('Pôr um lugar novo', 'data-d="Aqui você escreve o nome e o endereço"')}`,

    // Durante o encontro
    aovivo: () => {
      const e = U.etapa, [h, t, d, q] = ROT[e], prox = ROT[e + 1], lv = lider()
      const minhaProx = !lv && e + 1 == MINHA, minhaAgora = !lv && e == MINHA
      const passou = resta < 0, varios = prox && prox[3].includes(' e ')
      const relogio = `<p class="crono ${passou ? 'passou' : ''}" data-crono>${mmss(resta)}</p>`
      const barra = `<div class="trilho"><i data-cronob style="width:${larg()}%"></i></div>`
      const aviso = !prox
        ? ''
        : avisou
          ? `<p class="est ve" style="margin-top:10px">${i('ok')}${prox[3]} ${varios ? 'receberam' : 'recebeu'} o aviso</p>`
          : `<p class="est li" style="margin-top:10px">${i('tempo')}${prox[3]} ${varios ? 'recebem' : 'recebe'} o aviso ${ANT[st.antes]} antes</p>`
      const depois = prox
        ? `<section class="quieto depois"><span class="est li">Depois</span><div><b>${prox[1]}, às ${prox[0]}</b><span>Com ${prox[3]}</span></div></section>`
        : `<section class="quieto depois"><div><b>É a última etapa</b><span>O encontro termina às 17:00</span></div></section>`
      let cartao
      if (minhaProx)
        cartao = `<p class="est ${passou ? 'ou' : 'co'}">${i('tempo')}${passou ? 'Já é a sua vez' : avisou ? 'Prepare-se' : 'A próxima etapa é sua'}</p><h2>${prox[1]}</h2>${relogio}<p class="sub">${passou ? 'A etapa anterior passou do tempo' : `para a sua vez, às ${prox[0]}`}</p>${barra}<button class="b p" style="margin-top:18px" data-comecei>Comecei agora</button>`
      else if (minhaAgora)
        cartao = `<p class="est ${passou ? 'ou' : 've'}">${i(passou ? 'tempo' : 'ok')}${passou ? 'Passou do tempo' : 'Você conduz agora'}</p><h2>${t}</h2>${relogio}<p class="sub">${passou ? `além dos ${d}` : `do seu tempo, de ${d}`}</p>${barra}${prox ? `<button class="b p" style="margin-top:18px" data-prox2>Terminei</button>` : ''}`
      else
        cartao = `<p class="sub">Etapa ${e + 1} de 6, com ${q}</p><h2>${t}</h2>${relogio}<p class="${passou ? 'est ou' : 'sub'}">${passou ? `${i('tempo')}Passou do tempo, de ${d}` : `para acabar, de ${d}`}</p>${barra}${lv ? aviso : ''}${lv ? (prox ? `<button class="b p" style="margin-top:18px" data-prox2>Passar para ${prox[1]}</button>` : `<button class="b p" style="margin-top:18px" data-encerra>Encerrar o encontro</button>`) : ''}`
      const agora = minhaProx ? `<section class="quieto depois"><span class="est li">Agora</span><div><b>${t}, desde as ${h}</b><span>Com ${q}</span></div></section>` : depois
      return `${volta('encontro', 'Sair do ao vivo')}<p class="quando" style="margin-top:22px">Acontecendo agora</p><section class="vidro aovivo" style="margin-top:104px">${cartao}</section>${agora}`
    },

    // Escala e música
    chamar: () =>
      `${vt('chamar')}<h1 class="oi">Quem você quer chamar?</h1><p class="sub">Sábado Jovem, sábado, 12 de dezembro.</p>${grupo('rc', 'Para fazer o quê', chip('func', 0, 'Projeção') + chip('func', 1, 'Vocal') + chip('func', 2, 'Violão') + chip('func', 3, 'Recepção'), 'margin-top:22px')}<h2 class="sec" style="margin-top:6px">Livres neste dia<small>3</small></h2><section class="quieto lista">${marcavel(av('Camila Souza', 42), 'Camila Souza', 'Serviu há 3 semanas', true, 'data-um data-n="Camila"')}${marcavel(av('Rafael Nunes', 42), 'Rafael Nunes', 'Serviu há 1 semana', false, 'data-um data-n="Rafael"')}${marcavel(av('Lívia Prado', 42), 'Lívia Prado', 'Ainda não serviu nisto', false, 'data-um data-n="Lívia"')}</section><h2 class="sec">Não podem<small>1</small></h2><section class="quieto lista"><div class="lin">${av('Thiago Azevedo', 42)}<div><b>Thiago Azevedo</b>${est('ou', 'Avisou que não pode neste dia')}</div></div></section><button class="b p" style="margin-top:22px" data-ctan="Chamar %" data-salva="Convite enviado. A resposta chega nas Notificações">Chamar Camila</button>`,
    troca: () =>
      `${vt('troca')}<h1 class="oi">Não vai poder?</h1><p class="sub">Sábado Jovem, sábado, 12. Você no vocal.</p><div class="ops" role="radiogroup" aria-label="Como resolver">${op('troca', 0, 'Pedir a alguém do vocal', 'Quem canta recebe o pedido e pode assumir')}${op('troca', 1, 'Deixar com a liderança', 'Júlia escolhe quem entra')}</div>${texto('Quer dizer o motivo? (se quiser)', 'Só a liderança vê')}<p class="sub">Você continua na escala até alguém assumir.</p>${cta('Enviar pedido', 'data-salva="Pedido enviado. O app avisa quando alguém assumir" data-para="encontro"')}`,
    minhas: () => {
      const f = `<span>${lider() ? 'Coordenação' : 'Vocal'}</span>`
      return `${vt('minhas')}<h1 class="oi">Minha escala</h1><section class="quieto lista" style="margin-top:22px">${quando('Sáb 12', 'Sábado Jovem', f + est('ve', 'Você confirmou'), 'data-ir="encontro"')}${quando('Ter 15', 'Ensaio do louvor', f + est('ve', 'Você confirmou'), 'data-d="Aqui abre o ensaio"')}${lider() ? quando('Dom 20', 'Cestas de Natal', '<span>Ação social</span>' + est('ve', 'Você vai ajudar'), 'data-ir="acao"') : quando('Sex 25', 'Noite de Louvor', f + est('co', 'Espera a sua resposta'), 'data-ir="caixa"')}</section><h2 class="sec">Dias em que não posso<small>Dezembro</small></h2><p class="sub">Toque nos dias. A liderança vê antes de chamar você.</p><section class="quieto" style="padding:8px 12px 14px;margin-top:14px"><div class="mes">${[...'DSTQQSS'].map((x) => `<span>${x}</span>`).join('')}<i></i><i></i>${Array.from({ length: 31 }, (_, k) => {
        const d = k + 1
        return d < 11 ? `<button class="passou" disabled>${d}</button>` : `<button data-naop="${d}" aria-pressed="${nao.has(d)}" aria-label="${d} de dezembro${nao.has(d) ? ', não posso' : ''}">${d}</button>`
      }).join('')}</div><p class="sub" style="padding:10px 8px 0" data-nres>${resumoNao()}</p></section><section class="quieto" style="padding:4px 20px 8px;margin-top:14px">${chave('Todo domingo de manhã', 'Para quem tem um compromisso que se repete', false)}</section>`
    },
    musica: () => {
      const a = TONS[st.tom]
      const verso = (c, t) => `<p><b>${c}</b>${t}</p>`
      return `${vt('musica')}<h1 class="oi">Castelo forte</h1><p class="sub">1ª do repertório. A banda toca em Ré.</p>${grupo('rm', 'Ver em outro tom', TONS.map((x, k) => chip('tom', k, x[0])).join(''), 'margin-top:22px')}<section class="quieto cx cifra" data-cifra>${verso(`${a[0]}          ${a[1]}       ${a[2]}`, 'Primeira linha da letra')}${verso(`${a[3]}         ${a[0]}        ${a[1]}`, 'Segunda linha da letra')}${verso(`${a[0]}          ${a[1]}       ${a[2]}`, 'Terceira linha da letra')}${verso(`${a[3]}         ${a[1]}        ${a[0]}`, 'Última linha da estrofe')}</section><p class="sub" style="margin-top:10px">Exemplo. No app aparece a letra que a sua igreja cadastrou.</p><section class="quieto" style="padding:4px 20px 8px;margin-top:14px">${chave('Letra grande', 'Para ler de longe, no palco', false, 'data-grande')}</section>${fim('Abrir o vídeo de referência', 'data-d="Aqui abre o vídeo que a banda escolheu"')}${lider() ? fim('Trocar esta música', 'data-ir="musicas"') : ''}`
    },
    musicas: () => {
      const sug = (quem, m) =>
        `<article class="nt"><b>${m}</b><p>${quem} sugeriu, ontem</p><div class="par"><button class="b s" data-res="Sugestão deixada para depois" data-cor="li">Agora não</button><button class="b p" data-res="Guardada nas músicas da comunidade">Guardar</button></div></article>`
      const topo2 = lider()
        ? `<h2 class="sec" style="margin-top:8px">Sugestões<small>2</small></h2><section class="quieto lista">${sug('Bruno', 'Vencendo vem Jesus')}${sug('Carla', 'Sou feliz com Jesus')}</section>`
        : `<section class="vidro cx"><h2 class="medio" style="margin-bottom:12px">Quer sugerir uma música?</h2>${campo('Nome da música', '', 'Ex.: Vencendo vem Jesus')}<button class="b p" data-vira="Sugestão enviada" data-toast="A liderança da Música recebeu a sua sugestão">Sugerir</button></section>`
      return `${vt('musicas')}<h1 class="oi">Músicas</h1><div style="margin-top:22px">${campo('Procurar pelo nome', '', 'Nome da música', 'search')}</div>${topo2}<h2 class="sec">Da comunidade<small>24</small></h2><section class="quieto lista">${MUS.map(([m, tom, ha]) => lin(i('musica', 'ico'), m, `Tom: ${tom}. Cantada há ${ha}`, '', 'data-ir="musica"')).join('')}</section>${fim('Ver as 24 músicas', 'data-d="Aqui a lista continua"')}`
    },

    // Comunidade
    avisosL: () =>
      `${vt('avisosL')}<h1 class="oi">Avisos</h1><p class="grupo">DEZEMBRO</p><section class="quieto lista">${nt('co', 'Fixado', 'Ontem', 'Ensaio do louvor às 15:00', 'Amanhã, antes do Sábado Jovem. Tragam as partituras. De Júlia Ramos.')}${nt('li', 'Para todos', '2 dez', 'Cestas de Natal: precisamos de 10 pessoas', 'Domingo, 20, às 9:00, na praça. De Ana Ribeiro.')}</section><p class="grupo">NOVEMBRO</p><section class="quieto lista">${nt('li', 'Só para a Música', '24 nov', 'Novo horário do ensaio', 'Passa a ser na terça, às 19:30. De Júlia Ramos.')}${nt('li', 'Para todos', '10 nov', 'Retiro de verão: inscrições abertas', 'Vagas para 30 pessoas. De Ana Ribeiro.')}</section>`,
    novoAviso: () =>
      `${vt('novoAviso')}<h1 class="oi">Novo aviso</h1>${grupo('rp', 'Para quem', chip('para', 0, 'Toda a comunidade') + chip('para', 1, 'Música') + chip('para', 2, 'Recepção'), 'margin-top:22px')}${campo('Título', '', 'Ex.: Ensaio às 15:00')}${texto('Recado', 'Escreva em poucas palavras')}<section class="quieto" style="padding:4px 20px 8px">${chave('Fixar no alto do Mural', 'Fica lá até você tirar', false)}${chave('Tocar no celular', 'Desligado, o aviso chega em silêncio', false)}</section><button class="b p" style="margin-top:22px" data-npara data-salva="Aviso mandado" data-para="comunidade">Mandar para ${[15, 5, 4][st.para]} pessoas</button>`,
    pedirOracao: () =>
      `${vt('pedirOracao')}<h1 class="oi">O que você quer contar?</h1><div class="chips" role="radiogroup" aria-label="Tipo" style="margin-top:20px">${chip('ora', 0, 'Pedir oração')}${chip('ora', 1, 'Agradecer')}</div>${texto('Com as suas palavras', 'Conte em poucas palavras')}${grupo('rw', 'Quem vê', chip('quemve', 0, 'A comunidade toda') + chip('quemve', 1, 'Só a liderança'))}<section class="quieto" style="padding:4px 20px 8px">${chave('Sem mostrar o meu nome', 'Aparece como alguém da comunidade', false)}</section><p class="sub" style="margin-top:14px">O que você escreve nunca aparece no aviso do celular. Só dentro do app.</p>${cta('Publicar no Mural', 'data-salva="Publicado no Mural" data-para="comunidade"')}`,
    pessoa: () => {
      const lv = lider()
      return `${vt('pessoa')}${cabeca('Júlia Ramos', 'Organização. Lidera a Música.')}${lv ? `<button class="b p" style="margin-top:14px" data-ir="chamar">Chamar para servir</button>` : ''}<h2 class="sec">Serve em<small>2</small></h2><section class="quieto lista">${quando('Sáb 12', 'Sábado Jovem', '<span>Encerramento</span>', 'data-ir="encontro"')}${quando('Ter 15', 'Ensaio do louvor', '<span>Vocal</span>', 'data-d="Aqui abre o ensaio"')}</section><h2 class="sec">Sabe fazer</h2><div class="tags"><span class="tag">Vocal</span><span class="tag">Encerramento</span><span class="tag">Coordenar o louvor</span></div>${
        lv
          ? `<h2 class="sec">Dias em que não pode</h2><section class="quieto cx"><b style="font-weight:600">20 e 21 de dezembro</b><p class="sub">Ela avisou no dia 5.</p></section><h2 class="sec">O que Júlia pode fazer no app</h2><div class="ops" role="radiogroup" aria-label="Papel" style="margin-top:0">${op('papel', 0, 'Membro', 'Vê a agenda e responde aos convites')}${op('papel', 1, 'Organização', 'Também marca encontros e monta escalas')}${op('papel', 2, 'Administração', 'Também aceita pessoas e muda os ajustes')}</div>${fim('Tirar da comunidade', 'data-d="Aqui você confirma antes de tirar"')}`
          : fim('Bloquear esta pessoa', 'data-d="Aqui você confirma. Ela não é avisada"')
      }`
    },
    ministerio: () =>
      `${vt('ministerio')}<p class="est li" style="margin-top:24px">${i('musica')}Ministério</p><h1 class="oi" style="margin-top:4px">Música</h1><p class="sub">Júlia Ramos lidera 4 pessoas.</p><section class="vidro cx" style="margin-top:22px"><p class="quando">Terça, às 19:30</p><h2 class="medio" style="margin-top:4px">Ensaio do louvor</h2><p class="sub">Salão da igreja. Todos confirmaram.</p></section><h2 class="sec">Pessoas<small>5</small></h2><section class="quieto lista">${[['Júlia Ramos', 'Lidera'], ['Carla Menezes', 'Vocal'], ['Bruno Tavares', 'Violão'], ['Mateus Lima', 'Teclado'], ['Thiago Azevedo', 'Bateria']].map(([n, f]) => lin(av(n, 42), n, f, '', 'data-ir="pessoa"')).join('')}</section><section class="quieto lista" style="margin-top:14px">${lin(i('musica', 'ico'), 'Músicas', '24 músicas e 2 sugestões', '', 'data-ir="musicas"')}${lider() ? lin(i('perfil', 'ico'), 'Convidar para a Música', 'Link e QR só deste ministério', '', 'data-ir="convidar"') : ''}</section>`,
    convidar: () =>
      `${vt('convidar')}<h1 class="oi">Convidar para Jovens Esperança</h1><section class="vidro cx centro" style="margin-top:22px">${qr(196)}<p class="sub" style="margin-top:14px">Código</p><b style="font-weight:700;font-size:26px;letter-spacing:.08em">SOL-4827</b><p class="sub" style="margin-top:8px">Quem entra por aqui espera a sua aprovação.</p></section>${cta('Mandar o link', 'data-d="Aqui abre o compartilhar do celular"', i('env'))}<section class="quieto lista" style="margin-top:14px">${l('Folha para a parede', 'Para imprimir e colar no salão', 'data-ir="qr"')}${l('Convite para uma pessoa só', 'Ela entra direto, sem esperar', 'data-d="Aqui você escreve o nome e manda o convite"')}</section>`,
    qr: () =>
      `${vt('qr')}<h1 class="oi">Folha para a parede</h1><p class="sub">Quem apontar a câmera pede para entrar.</p><section class="papel"><b style="font-size:24px;font-weight:700;letter-spacing:-.02em">Jovens Esperança</b><span>Aponte a câmera do celular e veja a nossa programação</span>${qr(176)}<span>ou use o código <b>SOL-4827</b></span><small>${U.nome}</small></section>${cta('Imprimir ou guardar', 'data-d="Aqui abre a impressão do celular"')}`,
    pedidos: () => {
      const p = (n, s) =>
        `<section class="quieto cx mt"><div style="display:flex;align-items:center;gap:14px">${av(n, 48)}<div><b style="font-weight:600;font-size:17px;display:block">${n}</b><span class="sub" style="font-size:15px">${s}</span></div></div><div class="par" style="margin-top:16px"><button class="b s" data-res="${pn(n)} não entrou" data-cor="li">Agora não</button><button class="b p" data-res="${pn(n)} entrou na comunidade">Aceitar</button></div></section>`
      return `${vt('pedidos')}<h1 class="oi">2 pessoas querem entrar</h1><p class="sub">As duas pediram pelo QR da parede.</p><div style="margin-top:12px">${p('Marina Castro', 'Hoje, às 10:12')}${p('João Pedro Alves', 'Ontem, às 19:40')}</div>`
    },
    ajustesCom: () =>
      `${vt('ajustesCom')}<h1 class="oi">Ajustes de Jovens Esperança</h1><div style="margin-top:22px">${campo('Nome da comunidade', 'Jovens Esperança')}</div><section class="quieto" style="padding:4px 20px 8px">${chave('Quem entra espera aprovação', 'A liderança aceita cada pedido', true)}</section><section class="quieto lista" style="margin-top:14px">${l('Lugares', '3 lugares', 'data-ir="locais"')}${l('Modelos de roteiro', '4 modelos', 'data-ir="modelos"')}${l('Versículo do dia', 'Aparece no Início', 'data-ir="versiculo"')}${l('Resumo do mês', 'Novembro está pronto', 'data-ir="relatorio"')}</section>${fim('Excluir a comunidade', 'data-d="Aqui você confirma com a sua senha. Só a administração pode"')}`,
    relatorio: () =>
      `${vt('relatorio')}<h1 class="oi">Novembro</h1><p class="sub">Jovens Esperança</p><section class="nums"><div><b>5</b><span>encontros aconteceram</span></div><div><b>14</b><span>pessoas serviram</span></div><div><b>9 em 10</b><span>convites foram aceitos</span></div></section><h2 class="sec">Para olhar com carinho</h2><section class="quieto lista">${lin(i('espera', 'ico'), '3 pessoas sem servir há mais de um mês', 'Davi, Lívia e Rafael', '', 'data-d="Aqui abre a lista, com o botão de chamar cada um"')}${lin(i('comunidade', 'ico'), '2 pedidos de troca', 'Os dois foram resolvidos', '', 'data-d="Aqui abrem as trocas do mês"')}</section>${fim('Ver outubro', 'data-d="Aqui abre o resumo de outubro"')}`,
    versiculo: () =>
      `${vt('versiculo')}<h1 class="oi">Versículo do dia</h1><section class="vidro cx" style="margin-top:22px"><p style="font-size:23px;line-height:1.3;font-weight:500;letter-spacing:-.01em">Lâmpada para os meus pés é a tua palavra, e luz para o meu caminho.</p><p class="sub" style="margin-top:10px">Salmos 119:105</p></section><div class="ops" role="radiogroup" aria-label="De onde vem">${op('vers', 0, 'Um por dia, sorteado', 'De uma lista pronta')}${op('vers', 1, 'A liderança escolhe', 'Você escreve o da semana')}</div><section class="quieto" style="padding:4px 20px 8px">${chave('Mostrar no Início', 'Para toda a comunidade', true)}${chave('Avisar às 7:00', 'Só para quem escolheu receber tudo', false)}</section>`,

    // Você
    editarPerfil: () => {
      const n = lider() ? 'Ana Ribeiro' : 'Carla Menezes'
      return `${vt('editarPerfil')}<section class="centro" style="margin:22px 0 6px">${av(n, 92)}<button class="lk" data-d="Aqui abre a câmera ou as fotos do celular">Trocar a foto</button></section>${campo('Nome', n)}${campo('Telefone (só a liderança vê)', '(19) 90000-0000', '', 'tel')}<span class="rotulo2">O que você sabe fazer</span><div class="chips">${multi('Vocal', !lider())}${multi('Violão', false)}${multi('Teclado', false)}${multi('Projeção', false)}${multi('Recepção', lider())}${multi('Oração', true)}</div>${cta('Guardar', 'data-salva="Perfil guardado"')}`
    },
    seguranca: () =>
      `${vt('seguranca')}<h1 class="oi">Segurança</h1><section class="vidro cx" style="margin-top:22px"><p class="est ve">${i('ok')}Sua conta está protegida</p><p class="sub" style="margin-top:4px">Senha e código extra ligados.</p></section><section class="quieto" style="padding:4px 20px 8px;margin-top:14px">${chave('Entrar com Face ID', 'Sem digitar a senha neste aparelho', true)}${chave('Código extra ao entrar', 'Além da senha, um código do seu app de códigos', true)}</section><section class="quieto lista" style="margin-top:14px">${l('Trocar a senha', 'Trocada em março de 2026', 'data-d="Aqui você escreve a senha de hoje e a nova"')}</section><h2 class="sec">Aparelhos com a sua conta<small>2</small></h2><section class="quieto lista"><div class="lin"><div><b>iPhone 15</b>${est('ve', 'Este aparelho')}</div></div><div class="lin"><div><b>Chrome, no Windows</b><span>Usado ontem</span></div><button class="b s cur" data-res="Saiu do Chrome, no Windows">Sair</button></div></section>`,
    privacidade: () =>
      `${vt('privacidade')}<h1 class="oi">Privacidade e dados</h1><h2 class="sec" style="margin-top:22px">O que os outros veem</h2><section class="quieto" style="padding:4px 20px 8px">${chave('Mostrar o meu telefone', 'Só para a liderança', true)}${chave('Mostrar que estou orando', 'No Mural, junto do pedido', true)}</section><h2 class="sec">Seus dados</h2><section class="quieto lista">${l('Baixar os meus dados', 'Um arquivo com tudo que o app guarda sobre você', 'data-d="Aqui o app prepara o arquivo e avisa quando ficar pronto"')}${l('Pessoas bloqueadas', 'Nenhuma', 'data-d="Aqui aparece quem você bloqueou"')}${l('Política de privacidade', '', 'data-d="Aqui abre a política"')}</section>${fim('Excluir a minha conta', 'data-d="Aqui o app explica o que é apagado e pede a sua senha"')}`,
    comunidades: () =>
      `${vt('comunidades')}<h1 class="oi">Suas comunidades</h1><div class="ops" role="radiogroup" aria-label="Comunidade em uso">${op('com', 0, 'Jovens Esperança', lider() ? 'Você administra' : 'Você canta no louvor')}${op('com', 1, 'Louvor Central', 'Você serve no vocal')}</div><section class="quieto lista">${l('Entrar em outra', 'Com um código ou o QR da parede', 'data-ir="codigo"')}${lider() ? l('Ajustes de Jovens Esperança', 'Nome, lugares, modelos e resumo do mês', 'data-ir="ajustesCom"') : ''}</section>${fim('Sair de Jovens Esperança', `data-d="${lider() ? 'Antes de sair, passe a administração para outra pessoa' : 'Aqui você confirma antes de sair'}"`)}`,
    ajuda: () =>
      `${vt('ajuda')}<h1 class="oi">Dúvidas e contato</h1><h2 class="sec" style="margin-top:22px">Como fazer</h2><section class="quieto lista">${l('Marcar um encontro', 'Três perguntas, pelo botão Novo', 'data-d="Aqui abre a explicação, com as telas"')}${l('Chamar alguém para servir', '', 'data-d="Aqui abre a explicação, com as telas"')}${l('Pôr o encontro na tela do celular', '', 'data-abre="widget"')}${l('Entrar em outra comunidade', '', 'data-d="Aqui abre a explicação, com as telas"')}</section><h2 class="sec">Falar com a gente</h2><section class="quieto lista">${l('Escrever para o suporte', '', 'data-d="Aqui abre uma mensagem para o suporte"')}${l('Termos de uso', '', 'data-d="Aqui abrem os termos"')}</section><p class="sub" style="text-align:center;margin-top:18px">Versão 1.0.3</p>`,
    offline: () =>
      `${vt('offline')}<h1 class="oi">Sem internet</h1><section class="vidro cx" style="margin-top:22px"><p class="est ve">${i('ok')}Tudo em dia</p><p class="sub" style="margin-top:4px">Atualizado hoje, às 9:40. Nada esperando para enviar.</p></section><h2 class="sec">Fica guardado neste aparelho</h2><section class="quieto lista"><div class="lin"><div><b>Os próximos encontros</b><span>Com a sua parte em cada um</span></div></div><div class="lin"><div><b>O roteiro e as músicas</b><span>Do próximo encontro</span></div></div><div class="lin"><div><b>As pessoas da comunidade</b><span>Nome e função</span></div></div></section><h2 class="sec">Não fica guardado</h2><section class="quieto lista"><div class="lin"><div><b>Pedidos de oração</b><span>Só aparecem com internet, por cuidado com quem pediu</span></div></div></section>${fim('Apagar o que está guardado', 'data-d="Aqui você confirma. Nada se perde: volta quando houver internet"')}`,

    // Plataforma (só o Criador)
    plataforma: () =>
      `${vt('plataforma')}<h1 class="oi">Plataforma</h1><p class="sub">3 igrejas usam o app.</p><section class="vidro lista" style="margin-top:20px">${lin(`<span class="n" style="min-width:30px;height:30px;line-height:30px;border-radius:15px;font-size:15px">1</span>`, 'Mocidade Betel pediu acesso', 'Rute Almeida, há 2 dias', '', 'data-ir="pedidoAcesso"')}</section><h2 class="sec">Igrejas<small>3</small></h2><section class="quieto lista">${[['Jovens Esperança', '15 pessoas', 've', 'Encontro amanhã'], ['Louvor Central', '22 pessoas', 've', 'Encontro na quarta'], ['Mocidade do Vale', '8 pessoas', 'ou', 'Sem encontro há 3 semanas']].map(([n, s, c, e]) => `<button class="lin" data-d="Aqui abre a igreja, com as pessoas e os encontros">${av(n, 42)}<div><b>${n}</b><span>${s}</span>${est(c, e)}</div>${i('ir')}</button>`).join('')}</section>${fim('Criar uma igreja agora', 'data-d="Aqui você cria a igreja e manda o convite a quem lidera"')}`,
    pedidoAcesso: () =>
      `${vt('pedidoAcesso')}<h1 class="oi">Mocidade Betel pediu acesso</h1><section class="quieto lista" style="margin-top:22px">${fato('Quem pede', 'Rute Almeida, lidera os jovens')}${fato('Cidade', 'Campinas, SP')}${fato('Tamanho', 'Cerca de 40 jovens')}</section><section class="quieto cx mt"><p class="sub">Recado de Rute</p><p style="font-size:18px;margin-top:4px">Queremos organizar a escala do louvor e avisar quem serve.</p></section><div class="par" style="margin-top:22px"><button class="b s" data-res="Pedido recusado. Rute foi avisada" data-cor="li">Recusar</button><button class="b p" data-res="Acesso liberado. Rute recebeu o convite">Liberar</button></div>`,
  })

  SEM_BARRA.push('entrar', 'entrarEmail', 'criarConta', 'semCasa', 'codigo', 'procurar', 'achou', 'esperando', 'levar', 'pedirAcesso')
  COM_CEU.push('entrar', 'esperando')
  Object.assign(SOL, { entrar: 0.42, esperando: 0.12 })
  FAZER.membro[0][3] = 'data-ir="pedirOracao" data-ora="0"'
  FAZER.membro[1][3] = 'data-ir="pedirOracao" data-ora="1"'

  // Toques das telas novas. Quem devolve true já resolveu o toque.
  U.cliques.push((b, d) => {
    if (d.ora) st.ora = +d.ora
    if (d.salva) { const p = d.para || pai(U.tela); mostra(p); avisa(d.salva); return true }
    if (d.vira) { b.className = 'b ok'; b.disabled = true; b.innerHTML = i('ok', 'traco') + d.vira; avisa(d.toast || d.vira); return true }
    if (d.res) { (b.closest('.par') || b).outerHTML = `<p class="est ${d.cor || 've'}" style="margin-top:12px">${i('ok')}${d.res}</p>`; avisa(d.res); return true }
    if ('um' in d) {
      $$('[data-um]', b.parentNode).forEach((x) => x.setAttribute('aria-pressed', x == b))
      const c = $('[data-ctan]', tl)
      if (c && d.n) c.textContent = c.dataset.ctan.replace('%', d.n)
      return true
    }
    if (d.dsobe || d.ddesce) {
      const p = +(d.dsobe || d.ddesce), q = d.dsobe ? p - 1 : p + 1
      ;[dg.ordem[p], dg.ordem[q]] = [dg.ordem[q], dg.ordem[p]]
      refaz()
      $(`[data-${d.dsobe ? 'dsobe' : 'ddesce'}="${q}"]`, tl)?.focus()
      return true
    }
    if (d.dresp) { dg.resp = d.dresp; refaz(); return true }
    if ('davanca' in d) { dg.atual = Math.min(dg.atual + 1, 3); refaz(); return true }
    if ('pediu' in d) { dg.pediu = true; mostra('levar'); avisa('Pedido enviado. A resposta chega aqui no app'); return true }
    if (d.sobe || d.desce) {
      const p = +(d.sobe || d.desce), q = d.sobe ? p - 1 : p + 1
      ;[ordem[p], ordem[q]] = [ordem[q], ordem[p]]
      refaz()
      $(`[data-${d.sobe ? 'sobe' : 'desce'}="${q}"]`, tl)?.focus()
      avisa(`${ROT[ordem[q]][1]} agora é a ${q + 1}ª etapa`)
      return true
    }
    if (d.pre) {
      const k = +d.pre
      presentes.has(k) ? presentes.delete(k) : presentes.add(k)
      b.setAttribute('aria-pressed', presentes.has(k))
      $('[data-pc]', tl).textContent = presentes.size
      return true
    }
    if (d.naop) {
      const k = +d.naop
      nao.has(k) ? nao.delete(k) : nao.add(k)
      b.setAttribute('aria-pressed', nao.has(k))
      b.setAttribute('aria-label', `${k} de dezembro${nao.has(k) ? ', não posso' : ''}`)
      $('[data-nres]', tl).textContent = resumoNao()
      return true
    }
    if ('vou' in d) { vou = true; refaz(); pulsa(); avisa('A liderança foi avisada: você vai ajudar', () => { vou = false; refaz() }); return true }
    if ('levo' in d) { b.outerHTML = est('ve', 'Você leva'); avisa('Anotado. A liderança foi avisada'); return true }
    if (d.op == 'tom') { st.tom = +d.v; refaz(); return true }
    if (d.op == 'para') { $('[data-npara]', tl).textContent = `Mandar para ${[15, 5, 4][+d.v]} pessoas`; return false }
    if ('grande' in d) { const g = b.getAttribute('aria-checked') != 'true'; b.setAttribute('aria-checked', g); $('[data-cifra]', tl).classList.toggle('gr', g); return true }
    if ('adiar' in d) {
      if (st.adiar == 0) { folha('cal'); return true }
      mostra('agenda'); avisa('Sábado Jovem foi cancelado. As 9 pessoas foram avisadas', () => mostra('encontro'))
      return true
    }
    if ('prox2' in d || 'comecei' in d) {
      U.etapa = Math.min(U.etapa + 1, ROT.length - 1); resta = DUR[U.etapa]; avisou = false
      refaz(); pulsa(); avisa('comecei' in d ? 'Todos veem que você começou' : `Agora: ${ROT[U.etapa][1]}`)
      return true
    }
    if ('encerra' in d) { mostra('encontro'); avisa('Encontro encerrado'); return true }
    return false
  })

  // Ao entrar no ao vivo, o exemplo recomeça perto do aviso, para dar para ver ele chegar.
  let antes = '', papel = U.quem
  U.depois.push((n) => {
    if (n == 'aovivo' && (antes != 'aovivo' || papel != U.quem)) { recomeca(); antes = n; papel = U.quem; refaz(); return }
    antes = n; papel = U.quem
  })
  // Relógios: o arco da borda é o caminho do sol, e ele anda com o mesmo segundo do cronômetro.
  let palco = 372
  const arco = (sel, p) =>
    $$(sel).forEach((g) => {
      const a = ((150 + 240 * p) * Math.PI) / 180
      $('.ar2', g).setAttribute('stroke-dasharray', `${p * 100} 100`)
      const s = $('.ars', g)
      s.setAttribute('cx', (112 + 102 * Math.cos(a)).toFixed(1))
      s.setAttribute('cy', (112 + 102 * Math.sin(a)).toFixed(1))
    })
  const pulso = () => {
    $$('[data-crono4]').forEach((x) => (x.textContent = mmss(palco)))
    $$('[data-barra2]').forEach((x) => (x.style.width = 100 - (fo / 120) * 100 + '%'))
    $$('[data-barra4]').forEach((x) => (x.style.width = 100 - (palco / 420) * 100 + '%'))
    arco('[data-arco2]', 1 - fo / 120)
    arco('[data-arco4]', 1 - palco / 420)
  }
  $('#pulso')?.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rel]')
    if (b) b.closest('.ra').innerHTML = `<p class="rok" role="status">${i('ok')}${b.dataset.rel}</p>`
  })

  let fo = 118
  pulso()
  setInterval(() => {
    fo = fo > 0 ? fo - 1 : 120
    palco = palco > 0 ? palco - 1 : 420
    pulso()
    $$('[data-crono2]').forEach((x) => (x.textContent = mmss(fo)))
    if (U.tela != 'aovivo') return
    resta--
    const prox = ROT[U.etapa + 1]
    if (prox && !avisou && resta <= lim()) {
      avisou = true; refaz(); pulsa()
      return avisa(lider() ? `${pn(prox[3])} recebeu o aviso: ${prox[1]} em ${ANT[st.antes]}` : U.etapa + 1 == MINHA ? `Sua vez em ${ANT[st.antes]}: ${prox[1]}` : `${prox[1]} em ${ANT[st.antes]}`)
    }
    if (resta == -1) return refaz()
    $$('[data-crono]', tl).forEach((x) => (x.textContent = mmss(resta)))
    $$('[data-cronob]', tl).forEach((x) => (x.style.width = larg() + '%'))
  }, 1000)

  // A parede: todas as telas, pequenas, na mesma página. Tocar numa abre ela no celular grande.
  const GRUPOS = [
    ['As quatro abas', [['inicio', 'Início'], ['agenda', 'Agenda'], ['comunidade', 'Comunidade'], ['perfil', 'Perfil']]],
    ['Entrar no app', [['entrar', 'Entrar'], ['entrarEmail', 'Entrar com e-mail'], ['criarConta', 'Criar conta'], ['semCasa', 'Falta só a sua igreja'], ['codigo', 'Código do convite'], ['procurar', 'Procurar a igreja'], ['achou', 'É esta a sua igreja?'], ['esperando', 'Pedido enviado'], ['levar', 'Levar para a minha igreja'], ['pedirAcesso', 'Pedir acesso']]],
    ['Encontros', [['encontro', 'Encontro'], ['acao', 'Ação social'], ['novo1', 'Novo: o que vai ser'], ['novo2', 'Novo: quando'], ['novo3', 'Novo: quem serve'], ['novoFim', 'Novo: marcado'], ['dados', 'Dados do encontro'], ['adiar', 'Cancelar ou adiar'], ['roteiroEd', 'Mudar o roteiro'], ['etapa', 'Uma etapa'], ['modelos', 'Modelos de roteiro'], ['serie', 'Encontro que se repete'], ['presenca', 'Presença'], ['inscricoes', 'Quem vai ajudar'], ['locais', 'Lugares']]],
    ['Durante o encontro', [['aovivo', 'Ao vivo, com o cronômetro']]],
    ['Escala e música', [['escala', 'Escala'], ['chamar', 'Chamar alguém'], ['troca', 'Não vou poder'], ['minhas', 'Minha escala e dias em que não posso'], ['repertorio', 'Repertório'], ['musica', 'Uma música'], ['musicas', 'Músicas']]],
    ['Comunidade', [['avisosL', 'Avisos'], ['novoAviso', 'Novo aviso'], ['pedirOracao', 'Pedir oração ou agradecer'], ['pessoa', 'Uma pessoa'], ['ministerio', 'Um ministério'], ['convidar', 'Convidar'], ['qr', 'Folha para a parede'], ['pedidos', 'Pedidos de entrada'], ['ajustesCom', 'Ajustes da comunidade'], ['relatorio', 'Resumo do mês'], ['versiculo', 'Versículo do dia']]],
    ['Avisos do app', [['caixa', 'Notificações'], ['avisos', 'Quando o app me avisa']]],
    ['Você', [['editarPerfil', 'Editar perfil'], ['seguranca', 'Segurança'], ['privacidade', 'Privacidade e dados'], ['comunidades', 'Suas comunidades'], ['ajuda', 'Dúvidas e contato'], ['offline', 'Sem internet']]],
    ['Plataforma, só para o Criador', [['plataforma', 'Plataforma'], ['pedidoAcesso', 'Pedido de acesso']]],
  ]
  const mini = ([n, t]) => {
    const h = T[n]().replace(/ (id|for|aria-labelledby)="[^"]*"/g, '')
    return `<div class="mn" data-vai="${n}"><div class="mj"><div class="mf" inert ${COM_CEU.includes(n) ? '' : 'data-ceu="baixo"'} style="--sol:${SOL[n] ?? 0.74}"><div class="ceu"><i class="lua"></i><i class="aurora"></i><i class="sol"></i></div><div class="tela on">${h}</div></div></div><button class="lk" data-vai="${n}">${t}</button></div>`
  }
  const parede = () => {
    const c = $('#parede')
    if (!c) return
    const g = U.etapa
    c.innerHTML = GRUPOS.map(([t, telas]) => `<h3>${t}<small>${telas.length}</small></h3><div class="parede">${telas.map(mini).join('')}</div>`).join('')
    U.etapa = g
    $('#quantas').textContent = GRUPOS.reduce((a, [, x]) => a + x.length, 0)
  }
  $('#telas')?.addEventListener('click', (e) => {
    const p = e.target.closest('[data-papel]')
    if (p) return $(`#quem [data-k="${p.dataset.papel}"]`).click()
    const m = e.target.closest('[data-vai]')
    if (!m) return
    pilha = [U.ultAba]
    mostra(m.dataset.vai)
    $('#fone').scrollIntoView({ behavior: calmo ? 'auto' : 'smooth', block: 'center' })
  })
  $('#quem').addEventListener('click', () => setTimeout(() => {
    $$('[data-papel]').forEach((x) => { const on = x.dataset.papel == U.quem; x.classList.toggle('on', on); x.setAttribute('aria-checked', on) })
    parede()
  }))
  $('#atalhos').insertAdjacentHTML('beforeend', `<a class="chip" href="#telas">Todas as telas</a><a class="chip" href="#pulso">No relógio</a>`)
  // Na página publicada, seguir um "#" recarrega o quadro e a tela fica vazia: rolar à mão.
  $('#atalhos').addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]')
    if (!a) return
    e.preventDefault()
    $(a.getAttribute('href')).scrollIntoView({ behavior: calmo ? 'auto' : 'smooth' })
  })
  $$('[data-i="tempo"],[data-i="cesta"]').forEach((s) => (s.innerHTML = I[s.dataset.i]))
  $('#fam')?.insertAdjacentHTML('beforeend', [['tempo', 'Cronômetro'], ['cesta', 'Ação social']].map(([k, t]) => `<div>${i(k, 'aceso')}${t}</div>`).join(''))
  parede()
}
