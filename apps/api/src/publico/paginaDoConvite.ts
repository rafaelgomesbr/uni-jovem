import { NOME_DO_APP } from '@uj/dominio'
import type { FastifyInstance, FastifyReply } from 'fastify'
import type pg from 'pg'
import { hmacDeToken } from '../autenticacao/cripto.ts'
import { Limitador, truncarIp } from '../autenticacao/limitador.ts'
import type { Ambiente, Config } from '../config.ts'
import { CSP_PUBLICA, html, pagina, type Seguro } from './html.ts'

/**
 * Páginas de instalação (ADR 0012, D101): `/convite` (o link do convite, quando o app não abre
 * sozinho) e `/baixar` (fim dos textos compartilhados). Leves, sem framework, renderizadas aqui.
 *
 * O token do convite vem no FRAGMENTO (`#t=...`), que o navegador nunca manda ao servidor: a página
 * é a mesma para qualquer convite, e a prévia do WhatsApp é genérica (sem nome de igreja, encontro
 * ou pessoa). Só no aparelho de quem abriu o link o script lê o token e pede a prévia à API
 * (`POST /api/auth/convite/previa`, token no corpo, nunca na URL), que diz o nome da comunidade, do
 * ministério ou do encontro quando o convite vale (revoga em parte a D58 e o ADR 0004: o dono
 * aceitou em 01/12/2026). Convite que não vale recebe a mesma resposta vazia, qualquer que seja o
 * motivo.
 */

/** Esquema do app por ambiente (o mesmo de `apps/app/app.config.ts`). */
export const ESQUEMA_DO_APP: Record<Ambiente, string> = {
  producao: 'unijovem',
  homologacao: 'unijovem-hml',
  desenvolvimento: 'unijovem-hml',
}

/** App na App Store (o mesmo para os dois ambientes: a homologação usa o TestFlight). */
export const LINK_DA_APP_STORE = 'https://apps.apple.com/app/id6835004481'

/** O pacote do Android por ambiente (o mesmo de `apps/app/app.config.ts`). */
const PACOTE_ANDROID: Record<Ambiente, string> = {
  producao: 'com.solerte.unijovem',
  homologacao: 'com.solerte.unijovem.hml',
  desenvolvimento: 'com.solerte.unijovem.hml',
}

/**
 * O app no Google Play. Com `referrer`, o Play entrega o valor ao app na primeira abertura
 * (Install Referrer): é assim que o convite chega ao app recém-instalado no Android. O Google vê
 * esse valor; por isso a página do convite só o põe quando a prévia diz `podeIrNaLoja` (uma
 * pessoa, papel de membro, sem e-mail de destino e sem liderança de ministério). O link do código
 * da comunidade nunca vai (ele vale para muita gente e não vence).
 */
export function linkDoGooglePlay(ambiente: Ambiente, referrer?: string): string {
  const base = `https://play.google.com/store/apps/details?id=${PACOTE_ANDROID[ambiente]}`
  return referrer ? `${base}&referrer=${encodeURIComponent(referrer)}` : base
}

/** Texto de quando o link foi copiado ao tocar numa loja. */
export const AVISO_DEPOIS_DE_INSTALAR =
  'Copiamos o seu convite. Depois de instalar, abra o app e toque em "Usar o convite".'

function responder(r: FastifyReply, status: number, conteudo: string) {
  return r
    .code(status)
    .header('Content-Type', 'text/html; charset=utf-8')
    .header('Content-Security-Policy', CSP_PUBLICA)
    .header('X-Robots-Tag', 'noindex, nofollow')
    .header('Cache-Control', 'no-store')
    .send(conteudo)
}

/**
 * Os botões das lojas. `copiar` é o que vai para a área de transferência ao tocar (o link do
 * convite ou do código); sem ele, o botão só abre a loja. O `referrer` do Play nunca sai do
 * servidor: só o script do convite o põe, e só quando a prévia permite (`podeIrNaLoja`).
 */
export function botoesDasLojas(
  ambiente: Ambiente,
  o: { copiar?: string; primario?: boolean } = {},
): Seguro {
  const classe = o.primario === false ? 'botao secundario' : 'botao'
  return html`<a
      class="${classe}"
      id="loja-ios"
      data-loja="ios"
      ${o.copiar ? html`data-copiar="${o.copiar}"` : ''}
      href="${LINK_DA_APP_STORE}"
      rel="noopener noreferrer"
      >Baixar na App Store</a
    >
    <a
      class="${classe}"
      id="loja-android"
      data-loja="android"
      ${o.copiar ? html`data-copiar="${o.copiar}"` : ''}
      href="${linkDoGooglePlay(ambiente)}"
      rel="noopener noreferrer"
      >Baixar no Google Play</a
    >`
}

/**
 * Ao tocar numa loja, copia o convite (atributo `data-copiar`, nunca montado de entrada) e avisa
 * o que fazer depois de instalar (texto do atributo `data-aviso` da área de aviso). A navegação
 * segue normal: a loja abre e a página fica onde estava. Também esconde a loja do outro sistema
 * (uma escolha a menos para quem tem dificuldade); no computador, as duas ficam.
 */
export const SCRIPT_LOJAS = `(function(){var ua=navigator.userAgent||'';var ios=/iPhone|iPad|iPod/.test(ua);var android=/Android/.test(ua);var i=document.getElementById('loja-ios');var a=document.getElementById('loja-android');if(ios&&a)a.hidden=true;if(android&&i)i.hidden=true;var s=document.getElementById('copiado');function avisar(){if(s)s.textContent=s.getAttribute('data-aviso')||'';}function plano(c){var t=document.createElement('textarea');t.value=c;t.setAttribute('readonly','');t.style.position='fixed';t.style.opacity='0';document.body.appendChild(t);t.select();var ok=false;try{ok=document.execCommand('copy');}catch(e){}document.body.removeChild(t);return ok;}var ls=document.querySelectorAll('[data-loja]');for(var k=0;k<ls.length;k++){ls[k].addEventListener('click',function(){var c=this.getAttribute('data-copiar');if(!c)return;if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(c).then(avisar,function(){if(plano(c))avisar();});}else if(plano(c)){avisar();}});}})();`

/**
 * A página do convite: lê o token do fragmento e o apaga da barra (não fica no histórico), monta
 * "Já tenho o app: abrir", "Usar sem baixar o app" e a cópia do convite nas lojas, e pede a
 * prévia. Todo texto da API entra por `textContent`, nunca como HTML.
 *
 * - O `referrer` do Google Play só entra quando a prévia diz `podeIrNaLoja`: o Google vê o valor.
 * - "Abrir" no Android vai por `intent://` com o PACOTE do app (`data-pacote`): só o app certo
 *   recebe o token (um esquema próprio, como `unijovem://`, qualquer app pode registrar). O token
 *   vai na consulta (`?t=`), porque o fragmento do `intent://` é da própria sintaxe; sem o app, o
 *   navegador segue para o Google Play (`data-reserva`). No iPhone e no computador continua o
 *   esquema: o link universal (https) do mesmo domínio a Apple mantém no Safari, e é o próprio
 *   link do WhatsApp, tocado de novo, que abre o app (passo 3).
 * - Convite que não vale: some tudo o que leva o convite adiante (abrir, navegador, os passos e a
 *   cópia nas lojas).
 */
export const SCRIPT_CONVITE = `(function(){function el(i){return document.getElementById(i);}var m=(location.hash||'').match(/[#&]t=([\\w-]{20,200})/);var token=m?m[1]:null;if(m)history.replaceState(null,'',location.pathname);var ua=navigator.userAgent||'';var android=/Android/.test(ua);var ios=/iPhone|iPad|iPod/.test(ua);var titulo=el('convite-titulo');var detalhe=el('convite-detalhe');var abrir=el('abrir');var nav=el('navegador');var passos=el('passos');var naoPode=el('nao-pode-ir');var passoDaLoja=el('passo-loja');var play=el('loja-android');var ls=document.querySelectorAll('[data-loja]');if(passoDaLoja){if(android)passoDaLoja.textContent='Toque em "Baixar no Google Play" e instale.';else if(ios)passoDaLoja.textContent='Toque em "Baixar na App Store" e instale.';}function semAcesso(){if(abrir)abrir.hidden=true;if(nav)nav.hidden=true;if(passos)passos.hidden=true;if(naoPode)naoPode.hidden=true;for(var k=0;k<ls.length;k++){ls[k].removeAttribute('data-copiar');}}if(!token){titulo.textContent='Este link chegou incompleto';detalhe.textContent='Abra de novo o link inteiro que você recebeu, do começo ao fim. Ou baixe o app e peça um convite novo a quem mandou.';semAcesso();return;}var link=location.origin+'/convite#t='+token;if(abrir){var pacote=abrir.getAttribute('data-pacote');if(android&&pacote){abrir.setAttribute('href','intent://convite?t='+token+'#Intent;scheme='+abrir.getAttribute('data-esquema')+';package='+pacote+';S.browser_fallback_url='+encodeURIComponent(abrir.getAttribute('data-reserva')||'')+';end');}else{abrir.setAttribute('href',abrir.getAttribute('href')+'#t='+token);}}if(nav)nav.setAttribute('href','/app/convite#t='+token);for(var k=0;k<ls.length;k++){ls[k].setAttribute('data-copiar',link);}fetch('/api/auth/convite/previa',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token:token}),credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'}).then(function(r){return r.ok?r.json():null;}).then(function(p){if(!p||!p.tipo){titulo.textContent='Este convite não vale mais';detalhe.textContent='Ele venceu, já foi usado ou foi cancelado. Peça um convite novo a quem mandou o link.';semAcesso();return;}if(p.podeIrNaLoja===true&&play)play.setAttribute('href',play.getAttribute('href')+'&referrer='+encodeURIComponent(link));if(p.tipo==='convocacao'&&p.encontro){titulo.textContent='Você foi convocado para '+p.encontro.titulo;detalhe.textContent=p.encontro.quando+', '+p.funcao+'. '+p.comunidade+'.';if(naoPode)naoPode.hidden=false;}else if(p.tipo==='ministerio'){titulo.textContent='Você foi convidado para o ministério '+p.ministerio;detalhe.textContent=p.comunidade+'.';}else{titulo.textContent='Você foi convidado para a comunidade '+p.comunidade;detalhe.textContent='';}}).catch(function(){detalhe.textContent='Não deu para carregar o convite agora. Você ainda pode baixar o app ou usar sem baixar.';});})();`

/** As páginas sem banco: `/convite`, `/baixar` e os scripts delas. */
export function registrarPaginasDeInstalacao(app: FastifyInstance, o: { config: Config }): void {
  const ambiente = o.config.UJ_AMBIENTE
  const esquema = ESQUEMA_DO_APP[ambiente]
  const pacote = PACOTE_ANDROID[ambiente]
  const script = (corpo: string) => (_p: unknown, r: FastifyReply) =>
    r
      .header('Content-Type', 'text/javascript; charset=utf-8')
      .header('Cache-Control', 'public, max-age=3600')
      .send(corpo)

  app.get('/publico/lojas.js', script(SCRIPT_LOJAS))
  app.get('/publico/convite.js', script(SCRIPT_CONVITE))

  // Uma página só, igual para todo convite: o servidor nunca vê o token (fica no fragmento).
  app.get('/convite', async (_pedido, resposta) =>
    responder(
      resposta,
      200,
      pagina(
        html`<h1 id="convite-titulo">Você recebeu um convite para o ${NOME_DO_APP}</h1>
          <p id="convite-detalhe" class="suave" aria-live="polite">Abrindo o convite.</p>
          <noscript
            ><p class="erro">
              Para ver o convite, abra este link num navegador com JavaScript ativado. Se já tem o
              app, abra o app e toque em "Usar o convite".
            </p></noscript
          >
          <p id="nao-pode-ir" hidden>
            Não pode ir? É só avisar quem mandou o link. Não precisa baixar o app.
          </p>
          <ol id="passos">
            <li id="passo-loja">Toque em "Baixar na App Store" (ou Google Play) e instale.</li>
            <li>
              Abra o app e toque em "Usar o convite". Se o celular perguntar, toque em "Permitir
              colar".
            </li>
            <li>
              Se não der certo, volte ao WhatsApp, toque no link de novo e escolha "Já tenho o app:
              abrir".
            </li>
          </ol>
          <div class="acoes">
            ${botoesDasLojas(ambiente)}
            <a
              class="botao secundario"
              id="abrir"
              href="${esquema}://convite"
              data-esquema="${esquema}"
              data-pacote="${pacote}"
              data-reserva="${linkDoGooglePlay(ambiente)}"
              >Já tenho o app: abrir</a
            >
            <a class="botao secundario" id="navegador" href="/app/convite">Usar sem baixar o app</a>
          </div>
          <p id="copiado" class="ok" role="status" data-aviso="${AVISO_DEPOIS_DE_INSTALAR}"></p>`,
        {
          // Prévia do WhatsApp genérica: nada de nome de igreja, encontro ou pessoa.
          titulo: `Convite para o ${NOME_DO_APP}`,
          descricao: 'Toque para ver o convite e baixar o app.',
          scripts: ['/publico/lojas.js', '/publico/convite.js'],
        },
      ),
    ),
  )

  app.get('/baixar', async (_pedido, resposta) =>
    responder(
      resposta,
      200,
      pagina(
        html`<h1>Baixe o ${NOME_DO_APP}</h1>
          <p>O app da sua comunidade: agenda, convocações e avisos.</p>
          <div class="acoes">${botoesDasLojas(ambiente)}</div>
          <p class="suave">
            Depois de instalar, abra o app e entre com a sua conta. Para entrar numa comunidade,
            você precisa de um convite da liderança. Se recebeu um, toque em "Usar o convite".
          </p>`,
        {
          titulo: `Baixe o ${NOME_DO_APP}`,
          descricao: `O ${NOME_DO_APP} na App Store e no Google Play.`,
          urlCanonica: new URL('/baixar', o.config.URL_PUBLICA).toString(),
          scripts: ['/publico/lojas.js'],
        },
      ),
    ),
  )
}

// ---------------------------------------------------------------- prévia (com banco)

interface LinhaDaPrevia {
  situacao: string
  papel: string
  email_destino: string | null
  usos_maximos: number
  funcao_no_ministerio: string | null
  comunidade_nome: string | null
  ministerio_id: string | null
  ministerio_nome: string | null
  evento_id: string | null
  evento_titulo: string | null
  evento_inicio: Date | null
  evento_fuso: string | null
  funcao: string | null
}

export type PreviaPublica =
  | { tipo: null }
  | {
      tipo: 'comunidade' | 'ministerio' | 'convocacao'
      comunidade: string
      ministerio?: string
      encontro?: { titulo: string; quando: string }
      /** Já em frase: "como Violão", "para ajudar". */
      funcao?: string
      /**
       * O link pode ir no `referrer` do Google Play (o Google vê esse valor)? Só o convite de UMA
       * pessoa, de membro, sem e-mail de destino e sem liderança de ministério: o que vaza por ali
       * não leva um grupo, um admin nem um líder para dentro da comunidade.
       */
      podeIrNaLoja: boolean
    }

/** "sábado, 5/12, às 19h" (ou "às 19h30"), no fuso do encontro. */
export function quandoDoEncontro(instante: Date, fuso: string): string {
  const partes = new Intl.DateTimeFormat('pt-BR', {
    timeZone: fuso,
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(instante)
  const p = (tipo: string) => partes.find((x) => x.type === tipo)?.value ?? ''
  const minuto = p('minute')
  const hora = `${Number(p('hour'))}h${minuto === '00' ? '' : minuto}`
  return `${p('weekday')}, ${Number(p('day'))}/${Number(p('month'))}, às ${hora}`
}

/** As duas funções padrão viram verbo; as outras vão pelo nome (o mesmo do app). */
export function frasesDaFuncao(funcao: string): string {
  if (funcao === 'responsável') return 'para conduzir'
  if (funcao === 'integrante') return 'para ajudar'
  return `como ${funcao}`
}

const TOKEN_DE_CONVITE = /^[\w-]{20,200}$/

/**
 * A prévia que a página do convite mostra. Só o necessário para a pessoa saber do que se trata;
 * convite inexistente, vencido, usado, cancelado ou que não vale mais: `{ tipo: null }`, sem dizer
 * qual (o link vazado não revela de onde é).
 */
export async function previaPublica(
  auth: pg.Pool,
  config: Config,
  token: string,
): Promise<PreviaPublica> {
  if (!TOKEN_DE_CONVITE.test(token)) return { tipo: null }
  const c = (
    await auth.query<LinhaDaPrevia>(
      `select situacao, papel, email_destino, usos_maximos, funcao_no_ministerio, comunidade_nome,
              ministerio_id, ministerio_nome, evento_id, evento_titulo, evento_inicio, evento_fuso,
              funcao
         from uj.consultar_convite($1)`,
      [hmacDeToken(token, config.CONVITE_SEGREDO)],
    )
  ).rows[0]
  if (!c || c.situacao !== 'valido' || !c.comunidade_nome) return { tipo: null }
  const podeIrNaLoja =
    c.usos_maximos === 1 &&
    c.papel === 'membro' &&
    c.email_destino === null &&
    c.funcao_no_ministerio !== 'lider'
  if (c.evento_id) {
    if (!c.evento_titulo || !c.evento_inicio || !c.evento_fuso || !c.funcao) return { tipo: null }
    return {
      tipo: 'convocacao',
      comunidade: c.comunidade_nome,
      encontro: {
        titulo: c.evento_titulo,
        quando: quandoDoEncontro(c.evento_inicio, c.evento_fuso),
      },
      funcao: frasesDaFuncao(c.funcao),
      podeIrNaLoja,
    }
  }
  if (c.ministerio_id) {
    if (!c.ministerio_nome) return { tipo: null }
    return {
      tipo: 'ministerio',
      comunidade: c.comunidade_nome,
      ministerio: c.ministerio_nome,
      podeIrNaLoja,
    }
  }
  return { tipo: 'comunidade', comunidade: c.comunidade_nome, podeIrNaLoja }
}

/**
 * `POST /api/auth/convite/previa`: pública, com limite por rede (como as outras públicas). O token
 * vem no corpo, nunca na URL (que vai para log e histórico), e nunca é registrado. Fica fora de
 * `/api/v1/` porque lá toda rota exige sessão (a suíte de isolamento confere).
 */
export function registrarPreviaDoConvite(
  app: FastifyInstance,
  o: { config: Config; auth: pg.Pool; fatorDeLimitePorIp?: number },
): void {
  const limite = new Limitador(120 * (o.fatorDeLimitePorIp ?? 1), 60 * 60_000)
  app.post('/api/auth/convite/previa', async (pedido, resposta) => {
    const ip = truncarIp(pedido.ip)
    if (!limite.tentar(ip)) {
      return resposta
        .code(429)
        .header('Retry-After', String(limite.segundosParaLiberar(ip)))
        .send({
          erro: 'muitas_tentativas',
          mensagem: 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.',
        })
    }
    const corpo = (pedido.body ?? {}) as { token?: unknown }
    const token = typeof corpo.token === 'string' ? corpo.token.trim() : ''
    resposta.header('Cache-Control', 'no-store')
    return previaPublica(o.auth, o.config, token)
  })
}
