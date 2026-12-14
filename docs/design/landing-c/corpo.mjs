// Corpo da página inicial nova. Recebe as mesmas ferramentas da API (`html`, `tx`, `t`), para
// passar ao repositório sem reescrever.

/** Ícones da casa: em cada um, a meia-lua cheia (o sol nascendo) pousada numa linha. */
const sol = (cx, cy, r) => `<path class="s" d="M${cx - r} ${cy}a${r} ${r} 0 0 1 ${2 * r} 0z"/>`
const TRACOS = {
  inicio: `<path d="M3 17h18M12 5.5v3M5.4 9.4l2 2M18.6 9.4l-2 2M8.5 20.5h7"/>${sol(12, 17, 4.5)}`,
  comunidade: `<path d="M2.5 19.5h19M3.5 19.5a3 3 0 0 1 6 0M14.5 19.5a3 3 0 0 1 6 0"/><circle cx="6.5" cy="12.8" r="1.8"/><circle cx="17.5" cy="12.8" r="1.8"/><circle cx="12" cy="8" r="2.4"/>${sol(12, 19.5, 4)}`,
  sino: `<path d="M4 17h16M12 5v2.5M10.2 20.2a1.900 1.900 0 0 0 3.600 0"/>${sol(12, 17, 6.2)}`,
  musica: `<path d="M9.5 18V6l9.5-2v11.5M3.8 18h6.200M13.3 15.5h6.200"/>${sol(6.9, 18, 2.6)}<path d="M13.8 15.5a2.600 2.600 0 0 1 5.200 0"/>`,
  orar: `<path d="M4 13.5a8 8 0 0 0 16 0M8.2 11.5h7.600M12 4v2"/>${sol(12, 11.5, 3.3)}`,
  espera: `<path d="M3.5 12h17M12 5v2.5M6 7l1.500 1.800M18 7l-1.500 1.800"/><path class="s" d="M7.5 12a4.500 4.500 0 0 0 9 0z"/>`,
  ok: '<path d="M5 12.5l4.500 4.500L19 7"/>',
}

export function corpoDaLanding({ html, tx, t, seguro, emProducao, linkDaAppStore, dias, planos, formulario, idiomas }) {
  const i = (nome, classe = '') =>
    seguro(`<svg class="i ${classe}" viewBox="0 0 24 24" aria-hidden="true">${TRACOS[nome]}</svg>`)
  const av = (nome, cor, classe = '') => {
    const iniciais = nome
      .split(' ')
      .map((x) => x[0])
      .join('')
      .slice(0, 2)
    return html`<span class="av c${cor} ${classe}">${iniciais}</span>`
  }
  const est = (cor, icone, texto) => html`<span class="est ${cor}">${i(icone)}${texto}</span>`

  const roteiro = [
    ['16:00', 'Boas-vindas', '5 min, com Larissa'],
    ['16:05', 'Louvor', '18 min, com Carla, Bruno, Mateus e Thiago'],
    ['16:23', 'Oração', '7 min, com Beatriz'],
    ['16:30', 'Dinâmica', '10 min, com Davi'],
    ['16:40', 'Estudo da lição', '15 min, com Bruno'],
    ['16:55', 'Encerramento', '5 min, com Júlia'],
  ]
  const semana = [
    ['Sex', '11', 'on'],
    ['Sáb', '12', 'ev'],
    ['Dom', '13', ''],
    ['Seg', '14', ''],
    ['Ter', '15', 'ev'],
    ['Qua', '16', ''],
    ['Qui', '17', ''],
  ]
  const cuida = [
    ['musica', 'Repertório e cifra', 'As músicas do encontro, com tom e cifra, no celular de quem canta e de quem toca.'],
    ['sino', 'Avisos que chegam', 'O aviso aparece no app e no celular de quem precisa ver.'],
    ['orar', 'Pedidos de oração com cuidado', 'Quem pede escolhe quem vê. Ser da administração não abre o pedido de ninguém.'],
    ['comunidade', 'Vários ministérios, uma igreja', 'Jovens, louvor, infantil, anciãos: cada ministério com a sua liderança e as suas escalas.'],
  ]

  const celular = html`<div
    class="fone"
    role="img"
    aria-label="${t('Tela inicial do {{app}}: Sábado Jovem, amanhã às 16:00, com 8 de 9 pessoas confirmadas.')}"
  >
    <div class="ceu"><i class="lua"></i><i class="aurora"></i><i class="sol"></i></div>
    <div class="topo">
      <span class="casa">${av('Jovens Esperança', 1)}Jovens Esperança</span>
      <span class="sino">${i('sino')}${tx('Notificações')}<span class="n">2</span></span>
    </div>
    <p class="oi">${tx('Boa tarde,')}<br />Ana</p>
    <div class="vidro cartao-do-momento">
      <p class="quando">${tx('Amanhã, às 16:00')}</p>
      <p class="grande">Sábado Jovem</p>
      <p class="suave">${tx('Salão da igreja')}</p>
      <div class="resp">
        <span class="pilha"
          >${av('Carla Menezes', 0)}${av('Bruno Tavares', 2)}${av('Beatriz Moraes', 3)}${av('Larissa Duarte', 4)}</span
        >
        <span><span class="forte">${tx('8 de 9')}</span> ${tx('confirmaram')}</span>
      </div>
      <span class="falso p">${i('sino')}${tx('Lembrar Davi')}</span>
      <span class="falso s mt">${tx('Ver a escala')}</span>
    </div>
    <p class="sec">${tx('Sua semana')}</p>
    <div class="vidro sem">
      ${semana.map(([d, n, c]) => html`<span class="dia ${c}">${tx(d)}<b>${n}</b></span>`)}
    </div>
  </div>`

  const provaDoRoteiro = html`<div class="prova fria" role="img" aria-label="${t('Roteiro do Sábado Jovem: seis etapas, das 16:00 às 17:00, cada uma com quem conduz.')}">
    <div class="quieto rot">
      ${roteiro.map(
        ([h, etapa, quem], k) =>
          html`<div class="et ${k === 1 ? 'agora' : ''}">
            <time>${h}</time><i></i>
            <div><b>${tx(etapa)}</b><span>${tx(quem)}</span></div>
          </div>`,
      )}
    </div>
  </div>`

  const provaDaEscala = html`<div class="prova pilha-de-cartoes" role="img" aria-label="${t('Convocação com os botões Aceitar e Não posso, e a escala com 8 de 9 confirmados.')}">
    <div class="vidro caixa">
      <div class="nt-topo">${est('co', 'sino', tx('Pede resposta'))}<span>9:12</span></div>
      <p class="medio">${tx('Júlia chamou você para o vocal')}</p>
      <p class="suave pequeno">${tx('Noite de Louvor. Sexta, 25 de dezembro, às 20:00.')}</p>
      <div class="par">
        <span class="falso s baixo">${tx('Não posso')}</span>
        <span class="falso p baixo">${tx('Aceitar')}</span>
      </div>
    </div>
    <div class="quieto caixa">
      <p class="medio">${tx('8 de 9 confirmaram')}</p>
      <div class="trilho"><i></i></div>
      <div class="lin">
        ${av('Davi Monteiro', 5, 'g')}
        <div><b>Davi Monteiro</b><span>${tx('Dinâmica')}</span></div>
        ${est('ou', 'espera', tx('Aguardando'))}
      </div>
      <div class="lin">
        ${av('Carla Menezes', 0, 'g')}
        <div><b>Carla Menezes</b><span>${tx('Vocal')}</span></div>
        ${est('ve', 'ok', tx('Confirmou'))}
      </div>
    </div>
  </div>`

  const provaDoAoVivo = html`<div class="prova pilha-de-cartoes" role="img" aria-label="${t('Encontro acontecendo: Louvor, etapa 2 de 6, faltam 6 minutos. Depois vem a Oração.')}">
    <div class="vidro aovivo">
      <p class="quando">${tx('Acontecendo agora')}</p>
      <p class="titulo">${tx('Louvor')}</p>
      <p class="suave">${tx('Etapa 2 de 6, com Carla, Bruno, Mateus e Thiago')}</p>
      <div class="trilho dois"><i></i></div>
      <p class="resta">${tx('Faltam 6 min')} <span>${tx('de 18 min')}</span></p>
    </div>
    <div class="quieto depois">
      ${est('li', 'espera', tx('Depois'))}
      <span><b>${tx('Oração, às 16:23')}</b><span>${tx('Com Beatriz')}</span></span>
    </div>
  </div>`

  const feito = (texto) => html`<li>${i('ok')}<span>${tx(texto)}</span></li>`

  return html`<a class="pular" href="#conteudo">${tx('Pular para o conteúdo')}</a>
    <div class="capa">
      <div class="ceu" aria-hidden="true"><i class="lua"></i><i class="aurora"></i><i class="sol"></i></div>
      <header class="alto vidro largura">
        <a class="marca" href="/" aria-label="${t('{{app}}: página inicial')}">${i('inicio')}${tx('{{app}}')}</a>
        <nav aria-label="${t('Nesta página')}">
          <a href="#como-funciona">${tx('Como funciona')}</a>
          <a href="#planos">${tx('Planos')}</a>
          <a href="/app">${tx('Entrar')}</a>
        </nav>
        <a class="b p cur" href="#pedir-acesso">${tx('Pedir acesso')}</a>
      </header>
      <section class="abre largura">
        <div class="abre-texto">
          <p><span class="selo">${tx('Para igrejas e seus ministérios')}</span></p>
          <h1>${tx('Chega de escala em planilha e roteiro perdido no WhatsApp')}</h1>
          <p class="chamada">
            ${tx(
              'O {{app}} avisa cada pessoa da parte dela no culto. Ela responde com um toque e você vê na hora quem falta.',
            )}
          </p>
          <div class="acoes">
            <a class="b p" href="#pedir-acesso">${tx('Pedir acesso para a minha igreja')}</a>
            ${emProducao
              ? html`<a class="b s" href="/como-funciona">${tx('Ver como o {{app}} funciona')}</a>`
              : ''}
          </div>
          <p class="suave pequeno">
            ${tx('São {{dias}} dias para testar com a igreja inteira, sem cartão.', { dias })}
          </p>
          <p class="suave pequeno">
            ${tx('Sua igreja já usa?')}
            ${emProducao
              ? html`<a class="lk" href="${linkDaAppStore}">${tx('Baixar para iPhone')}</a> ·`
              : ''}
            <a class="lk" href="/app">${tx('Abrir o {{app}} na web')}</a>.
            ${tx('No Android, por enquanto, use pela web.')}
          </p>
        </div>
        ${celular}
      </section>
    </div>

    <main id="conteudo" class="largura">
      <section class="bloco" id="como-funciona">
        <p class="olho">${tx('Como funciona')}</p>
        <h2 class="intro">${tx('Do roteiro pronto ao culto acontecendo')}</h2>

        <div class="passo">
          <div class="fala">
            <span class="numero">1</span>
            <h3>${tx('Ninguém mais pergunta a que horas entra')}</h3>
            <p>
              ${tx(
                'O roteiro mostra cada etapa com a hora, quem conduz e as músicas. Vai para o WhatsApp com um toque.',
              )}
            </p>
          </div>
          ${provaDoRoteiro}
        </div>

        <div class="passo inv">
          <div class="fala">
            <span class="numero">2</span>
            <h3>${tx('Você sabe hoje quem vem no sábado')}</h3>
            <p>
              ${tx(
                'Convoque por função. Cada pessoa aceita ou avisa que não pode, e você vê quem falta.',
              )}
            </p>
          </div>
          ${provaDaEscala}
        </div>

        <div class="passo">
          <div class="fala">
            <span class="numero">3</span>
            <h3>${tx('Na hora do culto, todos veem o que vem agora')}</h3>
            <p>
              ${tx(
                'A etapa de agora e a seguinte, no celular de quem serve. Ninguém precisa fazer sinal do fundo do salão.',
              )}
            </p>
          </div>
          ${provaDoAoVivo}
        </div>
      </section>

      <section class="bloco">
        <p class="olho">${tx('O que a sua igreja ganha')}</p>
        <h2>${tx('O resto da semana também fica no lugar')}</h2>
        <ul class="cuida">
          ${cuida.map(
            ([icone, titulo, texto]) =>
              html`<li>
                ${i(icone, 'ico')}
                <h3>${tx(titulo)}</h3>
                <p>${tx(texto)}</p>
              </li>`,
          )}
        </ul>
      </section>

      <section class="bloco">
        <p class="olho">${tx('Para quem é')}</p>
        <h2>${tx('Um app só, e cada um vê o que é seu')}</h2>
        <div class="quem">
          <div class="vidro caixa">
            <h3>${tx('Quem lidera')}</h3>
            <p class="suave">${tx('O pastor, o ancião do dia e os líderes de ministério.')}</p>
            <ul class="feitos">
              ${feito('Monta o roteiro a partir de um modelo pronto')}
              ${feito('Convoca por função e vê quem ainda não respondeu')}
              ${feito('Manda aviso para a igreja toda ou para um ministério')}
            </ul>
          </div>
          <div class="quieto caixa">
            <h3>${tx('Quem serve')}</h3>
            <p class="suave">${tx('Cada pessoa escalada, da recepção ao louvor.')}</p>
            <ul class="feitos">
              ${feito('Recebe a convocação e responde com um toque')}
              ${feito('Vê a sua parte, a hora e as músicas')}
              ${feito('Pede troca quando não pode ir')}
            </ul>
          </div>
        </div>
      </section>

      <section class="bloco" id="planos">
        <p class="olho">${tx('Planos')}</p>
        <h2>${tx('Por igreja, nunca por pessoa')}</h2>
        <p class="chamada">
          ${tx('Todos os membros e todas as funções do app estão incluídos.')}
        </p>
        <div class="planos">
          ${planos.map(
            (p, k) =>
              html`<div class="${k === 1 ? 'vidro' : 'quieto'} plano">
                <h3>${tx(p.nome)}</h3>
                <p class="suave">${tx(p.para)}</p>
                <p class="preco">${p.mensal} <small>${tx('por mês')}</small></p>
                <p class="suave">${tx('ou {{valor}} por ano', { valor: p.anual })}</p>
              </div>`,
          )}
        </div>
        <p class="destaque">
          ${i('inicio')}${tx('São {{dias}} dias para testar com a igreja inteira, sem cartão.', { dias })}
        </p>
        <div class="notas suave pequeno">
          <p>
            ${tx(
              'Pagamento por Pix, boleto ou cartão, sempre fora do app. No plano mensal, a igreja cancela quando quiser. Se deixar de pagar, nada é apagado de repente: o app fica só para consulta até regularizar.',
            )}
          </p>
          <p>${tx('Distrito ou associação com várias igrejas? Conte no pedido e combinamos.')}</p>
        </div>
      </section>

      <section class="bloco" id="pedir-acesso">
        <div class="pedir">
          <div>
            <p class="olho">${tx('Como começar')}</p>
            <h2>${tx('Pedir acesso')}</h2>
            <p class="chamada">
              ${tx(
                'Preencha e nós respondemos em poucos dias, pelo e-mail ou pelo WhatsApp que você informar.',
              )}
            </p>
            <ol class="passos">
              <li>${tx('Você pede acesso no formulário desta página.')}</li>
              <li>${tx('A gente conversa com você e cria a comunidade da sua igreja.')}</li>
              <li>${tx('Você convida a liderança pelo WhatsApp e monta o primeiro encontro.')}</li>
            </ol>
          </div>
          ${formulario}
        </div>
      </section>

      <footer class="rodape">
        <a class="marca" href="/">${i('inicio')}${tx('{{app}}')}</a>
        <a href="/sobre">${tx('Sobre o {{app}}')}</a>
        <a href="/privacidade">${tx('Política de Privacidade')}</a>
        <a href="/termos">${tx('Termos de Uso')}</a>
        <a href="/contrato">${tx('Contrato de Assinatura')}</a>
        <a href="/cookies">${tx('Política de Cookies')}</a>
        <a href="/suporte">${tx('Suporte')}</a>
        <a href="/excluir-conta">${tx('Como excluir sua conta')}</a>
        <span class="idiomas">${idiomas}</span>
      </footer>
    </main>`
}
