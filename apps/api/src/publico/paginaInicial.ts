import type { Idioma } from '@uj/dominio'
import { PRECOS } from '../cobranca/precos.ts'
import type { Config } from '../config.ts'
import { html, pagina, tradutoresDaPagina, type Seguro } from './html.ts'
import { LINK_DA_APP_STORE } from './paginaDoConvite.ts'
import type { ChaveDaPagina } from './textos.ts'

/**
 * Página inicial do site (ADR 0013): o que a igreja ganha, para quem é, como começar, os planos e
 * o formulário "Pedir acesso". A comunidade de uma igreja nasce pelo pedido, nunca por um botão
 * de "criar"; por isso a única ação principal da página é pedir acesso.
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

export function formularioDoPedidoDeAcesso(idioma: Idioma, o: OpcoesDoFormularioDeAcesso): Seguro {
  const { t, tx } = tradutoresDaPagina(idioma)
  const v = o.valores ?? {}
  const opcional = html`<span class="suave">${tx('(opcional)')}</span>`
  return html`${o.erro ? html`<p class="erro" role="alert">${o.erro}</p>` : ''}
    <form method="post" action="/pedir-acesso" class="cartao estreita" novalidate>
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
      <p class="suave">
        ${tx('Usamos estes dados só para responder ao seu pedido.')}
        <a href="/privacidade">${tx('Política de Privacidade')}</a>.
      </p>
      ${o.chaveDoSiteTurnstile ? html`<div class="cf-turnstile" data-sitekey="${o.chaveDoSiteTurnstile}"></div>` : ''}
      <p><button type="submit">${t('Pedir acesso')}</button></p>
    </form>`
}

export function paginaInicial(
  idioma: Idioma,
  config: Config,
  o: OpcoesDoFormularioDeAcesso = {},
): string {
  const { t, tx } = tradutoresDaPagina(idioma)
  const ganhos: readonly (readonly [ChaveDaPagina, ChaveDaPagina])[] = [
    [
      'Roteiro do culto pronto',
      'Cada etapa com a hora, quem conduz e as músicas. Vai para o WhatsApp com um toque.',
    ],
    [
      'Escala sem planilha',
      'Convoque por função. Cada pessoa aceita ou avisa que não pode, e você vê quem falta.',
    ],
    [
      'Repertório e cifra',
      'As músicas do encontro, com tom e cifra, no celular de quem canta e de quem toca.',
    ],
    ['Avisos que chegam', 'O aviso aparece no app e no celular de quem precisa ver.'],
    [
      'Pedidos de oração com cuidado',
      'Quem pede escolhe quem vê. Ser da administração não abre o pedido de ninguém.',
    ],
    [
      'Vários ministérios, uma igreja',
      'Jovens, louvor, infantil, anciãos: cada ministério com a sua liderança e as suas escalas.',
    ],
  ]
  const planos: readonly {
    nome: ChaveDaPagina
    para: ChaveDaPagina
    preco: (typeof PRECOS)['igreja']
  }[] = [
    { nome: 'Congregação', para: 'Até 5 ministérios', preco: PRECOS.congregacao },
    { nome: 'Igreja', para: 'Ministérios sem limite', preco: PRECOS.igreja },
  ]
  return pagina(
    html`<section class="heroi">
        <p><span class="selo">${tx('Para igrejas e seus ministérios')}</span></p>
        <h1>${tx('A liderança da sua igreja, organizada no celular')}</h1>
        <p class="chamada">
          ${tx(
            'Roteiro do culto, escalas, repertório, avisos e pedidos de oração num só lugar. Cada pessoa recebe a sua convocação e responde com um toque.',
          )}
        </p>
        <div class="acoes estreita">
          <a class="botao" href="#pedir-acesso">${tx('Pedir acesso para a minha igreja')}</a>
          ${
            // A página é estática e só existe na produção (`publicar-como-funciona.sh`).
            config.UJ_AMBIENTE === 'producao'
              ? html`<a class="botao secundario" href="/como-funciona"
                  >${tx('Ver como o {{app}} funciona')}</a
                >`
              : ''
          }
        </div>
        <p class="suave">
          ${tx('Sua igreja já usa?')}
          ${
            // O link é o do app de produção; o Google Play ainda não tem o app aberto ao público.
            config.UJ_AMBIENTE === 'producao'
              ? html`<a href="${LINK_DA_APP_STORE}">${tx('Baixar para iPhone')}</a> ·`
              : ''
          }
          <a href="/app">${tx('Abrir o {{app}} na web')}</a>.
          ${tx('No Android, por enquanto, use pela web.')}
        </p>
      </section>

      <h2>${tx('O que a sua igreja ganha')}</h2>
      <div class="grade">
        ${ganhos.map(
          ([titulo, texto]) =>
            html`<div class="cartao">
              <h3>${tx(titulo)}</h3>
              <p>${tx(texto)}</p>
            </div>`,
        )}
      </div>

      <h2>${tx('Para quem é')}</h2>
      <p>
        ${tx(
          'Para a liderança da igreja e para quem deseja servir. O pastor, o ancião do dia, os líderes de ministério e cada pessoa escalada usam o mesmo app, e cada um vê o que é seu.',
        )}
      </p>

      <h2>${tx('Como começar')}</h2>
      <ol class="passos">
        <li>${tx('Você pede acesso no formulário desta página.')}</li>
        <li>${tx('A gente conversa com você e cria a comunidade da sua igreja.')}</li>
        <li>${tx('Você convida a liderança pelo WhatsApp e monta o primeiro encontro.')}</li>
      </ol>
      <p>
        <strong
          >${tx('São {{dias}} dias para testar com a igreja inteira, sem cartão.', {
            dias: DIAS_DE_TESTE_NO_SITE,
          })}</strong
        >
      </p>

      <h2>${tx('Planos')}</h2>
      <p>
        ${tx(
          'A assinatura é por igreja, nunca por pessoa. Todos os membros e todas as funções do app estão incluídos.',
        )}
      </p>
      <div class="grade">
        ${planos.map(
          (p) =>
            html`<div class="cartao">
              <h3>${tx(p.nome)}</h3>
              <p class="suave">${tx(p.para)}</p>
              <p class="preco">${tx('{{valor}} por mês', { valor: reais(p.preco.mensal) })}</p>
              <p>${tx('ou {{valor}} por ano', { valor: reais(p.preco.anual) })}</p>
            </div>`,
        )}
      </div>
      <p class="suave">
        ${tx(
          'Pagamento por Pix, boleto ou cartão, sempre fora do app. No plano mensal, a igreja cancela quando quiser. Se deixar de pagar, nada é apagado de repente: o app fica só para consulta até regularizar.',
        )}
      </p>
      <p class="suave">
        ${tx('Distrito ou associação com várias igrejas? Conte no pedido e combinamos.')}
      </p>

      <h2 id="pedir-acesso">${tx('Pedir acesso')}</h2>
      <p>
        ${tx(
          'Preencha e nós respondemos em poucos dias, pelo e-mail ou pelo WhatsApp que você informar.',
        )}
      </p>
      ${formularioDoPedidoDeAcesso(idioma, o)}

      <h2>${tx('Informações')}</h2>
      <ul>
        <li><a href="/sobre">${tx('Sobre o {{app}}')}</a></li>
        <li><a href="/privacidade">${tx('Política de Privacidade')}</a></li>
        <li><a href="/termos">${tx('Termos de Uso')}</a></li>
        <li><a href="/contrato">${tx('Contrato de Assinatura')}</a></li>
        <li><a href="/cookies">${tx('Política de Cookies')}</a></li>
        <li><a href="/suporte">${tx('Suporte')}</a></li>
        <li><a href="/excluir-conta">${tx('Como excluir sua conta')}</a></li>
      </ul>`,
    {
      titulo: t('{{app}}: ministérios e encontros da igreja'),
      descricao: t(
        'Organize ministérios, encontros, escalas, avisos e pedidos de oração da sua igreja no celular.',
      ),
      urlCanonica: new URL('/', config.URL_PUBLICA).toString(),
      indexavel: true,
      larga: true,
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
      <p><a href="/">${tx('Ir para o início do {{app}}')}</a></p>`,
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
      <p><a class="botao" href="/">${tx('Ir para o início')}</a></p>`,
    { titulo: t('Recebemos o seu pedido'), indexavel: false, idioma },
  )
}
