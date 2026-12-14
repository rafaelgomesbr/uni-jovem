import { readFileSync } from 'node:fs'
import type { FastifyInstance } from 'fastify'
import type { Idioma } from '@uj/dominio'
import { PRECOS } from '../cobranca/precos.ts'
import type { Config } from '../config.ts'
import { sufixoDoIdioma } from '../idiomas/traducao.ts'
import { html, pagina, Seguro, tradutoresDaPagina } from './html.ts'
import { LINK_DA_APP_STORE } from './paginaDoConvite.ts'
import type { ChaveDaPagina } from './textos.ts'

/**
 * Página inicial do site (ADR 0013, D127): a vitrine do produto no visual Amanhecer. Abre com a
 * dor que some e o celular com a tela Início; depois três passos, cada um com a peça do app que
 * prova o que a frase diz (roteiro, convocação e escala, ao vivo); o resto do que a igreja ganha;
 * para quem é; os planos e o formulário "Pedir acesso". A comunidade de uma igreja nasce pelo
 * pedido, nunca por um botão de "criar"; por isso a única ação principal da página é pedir acesso.
 *
 * As peças do celular são HTML e CSS (não imagem): ficam nítidas em qualquer tela, mudam com o
 * tema do sistema e são traduzidas com o resto da página. Só mostram o que o app já faz.
 *
 * Preço e forma de pagamento aparecem só aqui, no site: o app nunca mostra preço (regra das
 * lojas, ADR 0011). Os valores vêm de `cobranca/precos.ts`, o único lugar com números.
 */

/** Dias grátis de toda igreja nova. O banco tem o mesmo número (`uj.dias_de_teste`): o teste confere. */
export const DIAS_DE_TESTE_NO_SITE = 60

export const CAMPOS_DO_PEDIDO_DE_ACESSO = [
  'nome',
  'email',
  'igreja',
  'cidade',
  'whatsapp',
  'recado',
] as const
export type CampoDoPedidoDeAcesso = (typeof CAMPOS_DO_PEDIDO_DE_ACESSO)[number]
export type ValoresDoPedidoDeAcesso = Partial<Record<CampoDoPedidoDeAcesso, string>>

export interface OpcoesDoFormularioDeAcesso {
  chaveDoSiteTurnstile?: string
  erro?: string
  valores?: ValoresDoPedidoDeAcesso
}

const SCRIPT_DO_TURNSTILE = 'https://challenges.cloudflare.com/turnstile/v0/api.js'

/** "R$ 149": preço cheio sem centavos, como se fala. */
function reais(centavos: number): string {
  return `R$ ${new Intl.NumberFormat('pt-BR').format(centavos / 100)}`
}

/** O estilo e a fonte da vitrine moram ao lado deste arquivo e vão junto na imagem da API. */
const arquivoDaVitrine = (nome: string) =>
  readFileSync(new URL(`./vitrine/${nome}`, import.meta.url))

export function registrarArquivosDaVitrine(app: FastifyInstance): void {
  const arquivos = [
    ['/publico/inicio.css', 'text/css; charset=utf-8', arquivoDaVitrine('inicio.css'), 3600],
    ['/publico/figtree-400.woff2', 'font/woff2', arquivoDaVitrine('figtree-400.woff2'), 31536000],
    ['/publico/figtree-600.woff2', 'font/woff2', arquivoDaVitrine('figtree-600.woff2'), 31536000],
  ] as const
  for (const [caminho, tipo, conteudo, segundos] of arquivos) {
    app.get(caminho, async (_pedido, resposta) =>
      resposta
        .header('Content-Type', tipo)
        .header('Cache-Control', `public, max-age=${segundos}`)
        .send(conteudo),
    )
  }
}

export function formularioDoPedidoDeAcesso(
  idioma: Idioma,
  o: OpcoesDoFormularioDeAcesso,
  vitrine = false,
): Seguro {
  const { t, tx } = tradutoresDaPagina(idioma)
  const v = o.valores ?? {}
  const opcional = html`<span class="suave">${tx('(opcional)')}</span>`
  return html`${o.erro ? html`<p class="erro" role="alert">${o.erro}</p>` : ''}
    <form
      method="post"
      action="/pedir-acesso${sufixoDoIdioma(idioma)}"
      class="${vitrine ? 'vidro caixa' : 'cartao estreita'}"
      novalidate
    >
      <label for="nome">${tx('Seu nome')}</label>
      <input
        id="nome"
        name="nome"
        autocomplete="name"
        required
        maxlength="120"
        value="${v.nome ?? ''}"
      />
      <label for="email">${tx('Seu e-mail')}</label>
      <input
        id="email"
        name="email"
        type="email"
        autocomplete="email"
        required
        maxlength="254"
        value="${v.email ?? ''}"
      />
      <label for="igreja">${tx('Nome da igreja')}</label>
      <input id="igreja" name="igreja" required maxlength="120" value="${v.igreja ?? ''}" />
      <label for="cidade">${tx('Cidade e estado')}</label>
      <input
        id="cidade"
        name="cidade"
        autocomplete="address-level2"
        required
        maxlength="80"
        value="${v.cidade ?? ''}"
      />
      <label for="whatsapp">WhatsApp ${opcional}</label>
      <input
        id="whatsapp"
        name="whatsapp"
        type="tel"
        autocomplete="tel"
        inputmode="tel"
        placeholder="(11) 91234-5678"
        maxlength="30"
        value="${v.whatsapp ?? ''}"
      />
      <label for="recado">${tx('Quer contar algo sobre a sua igreja?')} ${opcional}</label>
      <textarea id="recado" name="recado" rows="3" maxlength="500">${v.recado ?? ''}</textarea>
      <div class="isca" aria-hidden="true">
        <label for="site">${tx('Não preencha')}</label
        ><input id="site" name="site" tabindex="-1" autocomplete="off" />
      </div>
      <p class="suave pequeno">
        ${tx('Usamos estes dados só para responder ao seu pedido.')}
        <a class="lk" href="/privacidade">${tx('Política de Privacidade')}</a>.
      </p>
      ${o.chaveDoSiteTurnstile ? html`<div class="cf-turnstile" data-sitekey="${o.chaveDoSiteTurnstile}"></div>` : ''}
      <p>
        <button type="submit" class="${vitrine ? 'b p cheio' : ''}">${t('Pedir acesso')}</button>
      </p>
    </form>`
}

/**
 * Ícones da casa (os mesmos do app): em cada um, a meia-lua cheia do sol nascendo pousada numa
 * linha. Desenho fixo, sem dado de ninguém.
 */
const meiaLua = (cx: number, cy: number, r: number) =>
  `<path class="s" d="M${cx - r} ${cy}a${r} ${r} 0 0 1 ${2 * r} 0z"/>`
const TRACOS = {
  inicio: `<path d="M3 17h18M12 5.5v3M5.4 9.4l2 2M18.6 9.4l-2 2M8.5 20.5h7"/>${meiaLua(12, 17, 4.5)}`,
  comunidade: `<path d="M2.5 19.5h19M3.5 19.5a3 3 0 0 1 6 0M14.5 19.5a3 3 0 0 1 6 0"/><circle cx="6.5" cy="12.8" r="1.8"/><circle cx="17.5" cy="12.8" r="1.8"/><circle cx="12" cy="8" r="2.4"/>${meiaLua(12, 19.5, 4)}`,
  sino: `<path d="M4 17h16M12 5v2.5M10.2 20.2a1.9 1.9 0 0 0 3.6 0"/>${meiaLua(12, 17, 6.2)}`,
  musica: `<path d="M9.5 18V6l9.5-2v11.5M3.8 18h6.2M13.3 15.5h6.2"/>${meiaLua(6.9, 18, 2.6)}<path d="M13.8 15.5a2.6 2.6 0 0 1 5.2 0"/>`,
  orar: `<path d="M4 13.5a8 8 0 0 0 16 0M8.2 11.5h7.6M12 4v2"/>${meiaLua(12, 11.5, 3.3)}`,
  espera: `<path d="M3.5 12h17M12 5v2.5M6 7l1.5 1.8M18 7l-1.5 1.8"/><path class="s" d="M7.5 12a4.5 4.5 0 0 0 9 0z"/>`,
  ok: '<path d="M5 12.5l4.5 4.5L19 7"/>',
} as const

const icone = (nome: keyof typeof TRACOS, classe = '') =>
  new Seguro(
    `<svg class="i ${classe}" viewBox="0 0 24 24" aria-hidden="true">${TRACOS[nome]}</svg>`,
  )

/** Iniciais num círculo de cor, como os avatares do app. Só pessoas fictícias. */
const avatar = (nome: string, cor: number, classe = '') =>
  html`<span class="av c${cor} ${classe}"
    >${nome
      .split(' ')
      .map((x) => x[0])
      .join('')
      .slice(0, 2)}</span
  >`

const ROTEIRO: readonly (readonly [string, ChaveDaPagina, ChaveDaPagina])[] = [
  ['16:00', 'Boas-vindas', '5 min, com Larissa'],
  ['16:05', 'Louvor', '18 min, com Carla, Bruno, Mateus e Thiago'],
  ['16:23', 'Oração', '7 min, com Beatriz'],
  ['16:30', 'Dinâmica', '10 min, com Davi'],
  ['16:40', 'Estudo da lição', '15 min, com Bruno'],
  ['16:55', 'Encerramento', '5 min, com Júlia'],
]

const SEMANA: readonly (readonly [ChaveDaPagina, string, string])[] = [
  ['Sex', '11', 'on'],
  ['Sáb', '12', 'ev'],
  ['Dom', '13', ''],
  ['Seg', '14', ''],
  ['Ter', '15', 'ev'],
  ['Qua', '16', ''],
  ['Qui', '17', ''],
]

const CUIDA: readonly (readonly [keyof typeof TRACOS, ChaveDaPagina, ChaveDaPagina])[] = [
  [
    'musica',
    'Repertório e cifra',
    'As músicas do encontro, com tom e cifra, no celular de quem canta e de quem toca.',
  ],
  ['sino', 'Avisos que chegam', 'O aviso aparece no app e no celular de quem precisa ver.'],
  [
    'orar',
    'Pedidos de oração com cuidado',
    'Quem pede escolhe quem vê. Ser da administração não abre o pedido de ninguém.',
  ],
  [
    'comunidade',
    'Vários ministérios, uma igreja',
    'Jovens, louvor, infantil, anciãos: cada ministério com a sua liderança e as suas escalas.',
  ],
]

const NOMES_DOS_IDIOMAS: Readonly<Record<Idioma, string>> = {
  'pt-BR': 'Português',
  en: 'English',
  es: 'Español',
}

export function paginaInicial(
  idioma: Idioma,
  config: Config,
  o: OpcoesDoFormularioDeAcesso = {},
): string {
  const { t, tx } = tradutoresDaPagina(idioma)
  const emProducao = config.UJ_AMBIENTE === 'producao'
  const estado = (cor: string, nome: keyof typeof TRACOS, texto: ChaveDaPagina) =>
    html`<span class="est ${cor}">${icone(nome)}${tx(texto)}</span>`
  const feito = (texto: ChaveDaPagina) => html`<li>${icone('ok')}<span>${tx(texto)}</span></li>`
  const planos: readonly {
    nome: ChaveDaPagina
    para: ChaveDaPagina
    preco: (typeof PRECOS)['igreja']
  }[] = [
    { nome: 'Congregação', para: 'Até 5 ministérios', preco: PRECOS.congregacao },
    { nome: 'Igreja', para: 'Ministérios sem limite', preco: PRECOS.igreja },
  ]
  const idiomas = (Object.keys(NOMES_DOS_IDIOMAS) as Idioma[]).map((i) =>
    i === idioma
      ? html`<span aria-current="true" lang="${i}">${NOMES_DOS_IDIOMAS[i]}</span>`
      : html`<a href="/${sufixoDoIdioma(i) || '?idioma=pt-BR'}" lang="${i}" hreflang="${i}"
          >${NOMES_DOS_IDIOMAS[i]}</a
        >`,
  )

  const celular = html`<div
    class="fone"
    role="img"
    aria-label="${t(
      'Tela inicial do {{app}}: Sábado Jovem, amanhã às 16:00, com 8 de 9 pessoas confirmadas.',
    )}"
  >
    <div class="ceu"><i class="lua"></i><i class="aurora"></i><i class="sol"></i></div>
    <div class="topo">
      <span class="casa">${avatar('Jovens Esperança', 1)}Jovens Esperança</span>
      <span class="sino">${icone('sino')}${tx('Notificações')}<span class="n">2</span></span>
    </div>
    <p class="oi">${tx('Boa tarde,')}<br />Ana</p>
    <div class="vidro cartao-do-momento">
      <p class="quando">${tx('Amanhã, às 16:00')}</p>
      <p class="grande">${tx('Sábado Jovem')}</p>
      <p class="suave">${tx('Salão da igreja')}</p>
      <div class="resp">
        <span class="pilha"
          >${avatar('Carla Menezes', 0)}${avatar('Bruno Tavares', 2)}${avatar('Beatriz Moraes', 3)}${avatar('Larissa Duarte', 4)}</span
        >
        <span><span class="forte">${tx('8 de 9')}</span> ${tx('confirmaram')}</span>
      </div>
      <span class="falso p">${icone('sino')}${tx('Lembrar Davi')}</span>
      <span class="falso s mt">${tx('Ver a escala')}</span>
    </div>
    <p class="sec">${tx('Sua semana')}</p>
    <div class="vidro sem">
      ${SEMANA.map(([d, n, c]) => html`<span class="dia ${c}">${tx(d)}<b>${n}</b></span>`)}
    </div>
  </div>`

  const provaDoRoteiro = html`<div
    class="prova fria"
    role="img"
    aria-label="${t(
      'Roteiro do Sábado Jovem: seis etapas, das 16:00 às 17:00, cada uma com quem conduz.',
    )}"
  >
    <div class="quieto rot">
      ${ROTEIRO.map(
        ([hora, etapa, quem], k) =>
          html`<div class="et ${k === 1 ? 'agora' : ''}">
            <time>${hora}</time><i></i>
            <div><b>${tx(etapa)}</b><span>${tx(quem)}</span></div>
          </div>`,
      )}
    </div>
  </div>`

  const provaDaEscala = html`<div
    class="prova pilha-de-cartoes"
    role="img"
    aria-label="${t(
      'Convocação com os botões Aceitar e Não posso, e a escala com 8 de 9 confirmados.',
    )}"
  >
    <div class="vidro caixa">
      <div class="nt-topo">${estado('co', 'sino', 'Pede resposta')}<span>9:12</span></div>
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
        ${avatar('Davi Monteiro', 5, 'g')}
        <div><b>Davi Monteiro</b><span>${tx('Dinâmica')}</span></div>
        ${estado('ou', 'espera', 'Aguardando')}
      </div>
      <div class="lin">
        ${avatar('Carla Menezes', 0, 'g')}
        <div><b>Carla Menezes</b><span>${tx('Vocal')}</span></div>
        ${estado('ve', 'ok', 'Confirmou')}
      </div>
    </div>
  </div>`

  const provaDoAoVivo = html`<div
    class="prova pilha-de-cartoes"
    role="img"
    aria-label="${t(
      'Encontro acontecendo: Louvor, etapa 2 de 6, faltam 6 minutos. Depois vem a Oração.',
    )}"
  >
    <div class="vidro aovivo">
      <p class="quando">${tx('Acontecendo agora')}</p>
      <p class="titulo">${tx('Louvor')}</p>
      <p class="suave">${tx('Etapa 2 de 6, com Carla, Bruno, Mateus e Thiago')}</p>
      <div class="trilho dois"><i></i></div>
      <p class="resta">${tx('Faltam 6 min')} <span>${tx('de 18 min')}</span></p>
    </div>
    <div class="quieto depois">
      ${estado('li', 'espera', 'Depois')}
      <span><b>${tx('Oração, às 16:23')}</b><span>${tx('Com Beatriz')}</span></span>
    </div>
  </div>`

  const passo = (numero: number, titulo: ChaveDaPagina, texto: ChaveDaPagina, prova: Seguro) =>
    html`<div class="passo ${numero === 2 ? 'inv' : ''}">
      <div class="fala">
        <span class="numero" aria-hidden="true">${numero}</span>
        <h3>${tx(titulo)}</h3>
        <p>${tx(texto)}</p>
      </div>
      ${prova}
    </div>`

  return pagina(
    html`<a class="pular" href="#conteudo">${tx('Pular para o conteúdo')}</a>
      <div class="capa">
        <div class="ceu" aria-hidden="true">
          <i class="lua"></i><i class="aurora"></i><i class="sol"></i>
        </div>
        <header class="alto vidro largura">
          <a
            class="marca"
            href="/${sufixoDoIdioma(idioma)}"
            aria-label="${t('{{app}}: página inicial')}"
            >${icone('inicio')}${tx('{{app}}')}</a
          >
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
              ${
                // A página é estática e só existe na produção (`publicar-como-funciona.sh`).
                emProducao
                  ? html`<a class="b s" href="/como-funciona"
                      >${tx('Ver como o {{app}} funciona')}</a
                    >`
                  : ''
              }
            </div>
            <p class="suave pequeno">
              ${tx('São {{dias}} dias para testar com a igreja inteira, sem cartão.', {
                dias: DIAS_DE_TESTE_NO_SITE,
              })}
            </p>
            <p class="suave pequeno">
              ${tx('Sua igreja já usa?')}
              ${
                // O link é o do app de produção; o Google Play ainda não tem o app aberto ao público.
                emProducao
                  ? html`<a class="lk" href="${LINK_DA_APP_STORE}">${tx('Baixar para iPhone')}</a>
                      ·`
                  : ''
              }
              <a class="lk" href="/app">${tx('Abrir o {{app}} na web')}</a>.
              ${tx('No Android, por enquanto, use pela web.')}
            </p>
          </div>
          ${celular}
        </section>
      </div>

      <main id="conteudo" class="largura">
        <section class="bloco" id="como-funciona" aria-labelledby="t-como">
          <p class="olho">${tx('Como funciona')}</p>
          <h2 id="t-como" class="intro">${tx('Do roteiro pronto ao culto acontecendo')}</h2>
          ${passo(
            1,
            'Ninguém mais pergunta a que horas entra',
            'Cada etapa com a hora, quem conduz e as músicas. Vai para o WhatsApp com um toque.',
            provaDoRoteiro,
          )}
          ${passo(
            2,
            'Você sabe hoje quem vem no sábado',
            'Convoque por função. Cada pessoa aceita ou avisa que não pode, e você vê quem falta.',
            provaDaEscala,
          )}
          ${passo(
            3,
            'Na hora do culto, todos veem o que vem agora',
            'A etapa de agora e a seguinte, no celular de quem serve. Ninguém precisa fazer sinal do fundo do salão.',
            provaDoAoVivo,
          )}
        </section>

        <section class="bloco" aria-labelledby="t-ganha">
          <p class="olho">${tx('O que a sua igreja ganha')}</p>
          <h2 id="t-ganha">${tx('O resto da semana também fica no lugar')}</h2>
          <ul class="cuida">
            ${CUIDA.map(
              ([nome, titulo, texto]) =>
                html`<li>
                  ${icone(nome, 'ico')}
                  <h3>${tx(titulo)}</h3>
                  <p>${tx(texto)}</p>
                </li>`,
            )}
          </ul>
        </section>

        <section class="bloco" aria-labelledby="t-quem">
          <p class="olho">${tx('Para quem é')}</p>
          <h2 id="t-quem">${tx('Um app só, e cada um vê o que é seu')}</h2>
          <div class="quem">
            <div class="vidro caixa">
              <h3>${tx('Quem lidera')}</h3>
              <p class="suave">${tx('O pastor, o ancião do dia e os líderes de ministério.')}</p>
              <ul class="feitos">
                ${feito('Monta o roteiro a partir de um modelo pronto')}
                ${feito('Convoca por função e vê quem ainda não respondeu')}
                ${feito('Manda avisos que chegam no celular de todos')}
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

        <section class="bloco" id="planos" aria-labelledby="t-planos">
          <p class="olho">${tx('Planos')}</p>
          <h2 id="t-planos">${tx('Por igreja, nunca por pessoa')}</h2>
          <p class="chamada">
            ${tx('Todos os membros e todas as funções do app estão incluídos.')}
          </p>
          <div class="planos">
            ${planos.map(
              (p, k) =>
                html`<div class="${k === 1 ? 'vidro' : 'quieto'} plano">
                  <h3>${tx(p.nome)}</h3>
                  <p class="suave">${tx(p.para)}</p>
                  <p class="preco">${reais(p.preco.mensal)} <small>${tx('por mês')}</small></p>
                  <p class="suave">
                    ${tx('ou {{valor}} por ano', { valor: reais(p.preco.anual) })}
                  </p>
                </div>`,
            )}
          </div>
          <p class="destaque">
            ${icone('inicio')}${tx(
              'São {{dias}} dias para testar com a igreja inteira, sem cartão.',
              {
                dias: DIAS_DE_TESTE_NO_SITE,
              },
            )}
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

        <section class="bloco" id="pedir-acesso" aria-labelledby="t-pedir">
          <div class="pedir">
            <div>
              <p class="olho">${tx('Como começar')}</p>
              <h2 id="t-pedir">${tx('Pedir acesso')}</h2>
              <p class="chamada">
                ${tx(
                  'Preencha e nós respondemos em poucos dias, pelo e-mail ou pelo WhatsApp que você informar.',
                )}
              </p>
              <ol class="passos">
                <li>${tx('Você pede acesso no formulário desta página.')}</li>
                <li>${tx('A gente conversa com você e cria a comunidade da sua igreja.')}</li>
                <li>
                  ${tx('Você convida a liderança pelo WhatsApp e monta o primeiro encontro.')}
                </li>
              </ol>
            </div>
            <div>${formularioDoPedidoDeAcesso(idioma, o, true)}</div>
          </div>
        </section>

        <footer class="rodape">
          <a class="marca" href="/${sufixoDoIdioma(idioma)}">${icone('inicio')}${tx('{{app}}')}</a>
          <a href="/sobre">${tx('Sobre o {{app}}')}</a>
          <a href="/privacidade">${tx('Política de Privacidade')}</a>
          <a href="/termos">${tx('Termos de Uso')}</a>
          <a href="/contrato">${tx('Contrato de Assinatura')}</a>
          <a href="/cookies">${tx('Política de Cookies')}</a>
          <a href="/suporte">${tx('Suporte')}</a>
          <a href="/excluir-conta">${tx('Como excluir sua conta')}</a>
          <nav class="idiomas" aria-label="${t('Idioma')}">${idiomas}</nav>
        </footer>
      </main>`,
    {
      titulo: t('{{app}}: ministérios e encontros da igreja'),
      descricao: t(
        'Organize ministérios, encontros, escalas, avisos e pedidos de oração da sua igreja no celular.',
      ),
      urlCanonica: new URL(`/${sufixoDoIdioma(idioma)}`, config.URL_PUBLICA).toString(),
      indexavel: true,
      vitrine: true,
      scripts: o.chaveDoSiteTurnstile ? [SCRIPT_DO_TURNSTILE] : [],
      idioma,
    },
  )
}

/** Só o formulário (`/pedir-acesso`): o endereço direto e a volta com o erro de um envio. */
export function paginaDoPedidoDeAcesso(idioma: Idioma, o: OpcoesDoFormularioDeAcesso = {}): string {
  const { t, tx } = tradutoresDaPagina(idioma)
  return pagina(
    html`<h1>${tx('Pedir acesso para a sua igreja')}</h1>
      <p>
        ${tx(
          'Preencha e nós respondemos em poucos dias, pelo e-mail ou pelo WhatsApp que você informar.',
        )}
      </p>
      ${formularioDoPedidoDeAcesso(idioma, o)}
      <p><a href="/${sufixoDoIdioma(idioma)}">${tx('Ir para o início do {{app}}')}</a></p>`,
    {
      titulo: t('Pedir acesso para a sua igreja'),
      indexavel: false,
      scripts: o.chaveDoSiteTurnstile ? [SCRIPT_DO_TURNSTILE] : [],
      idioma,
    },
  )
}

export function paginaDoPedidoRecebido(idioma: Idioma): string {
  const { t, tx } = tradutoresDaPagina(idioma)
  return pagina(
    html`<h1>${tx('Recebemos o seu pedido')}</h1>
      <p>
        ${tx(
          'Obrigado. Vamos responder em poucos dias, pelo e-mail ou pelo WhatsApp que você informou.',
        )}
      </p>
      <p><a class="botao" href="/${sufixoDoIdioma(idioma)}">${tx('Ir para o início')}</a></p>`,
    { titulo: t('Recebemos o seu pedido'), indexavel: false, idioma },
  )
}
