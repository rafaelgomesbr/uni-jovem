# Política de Cookies do Uni Jovem

> **Rascunho para publicar em `/cookies`, com revisão jurídica ainda pendente (PH-11).**
> Versão 0.1, de 10/12/2026. Conferida contra o código em 10/12/2026: `apps/api/src/rotas/autenticacao.ts` (cookie de sessão), `apps/app/src/estado/` (armazenamento local) e a CSP das páginas públicas. Resume a seção 14 da Política de Privacidade; se as duas divergirem, a Política de Privacidade é corrigida no mesmo dia.
> `[REVISÃO JURÍDICA: ...]` é dúvida para o advogado e `[IMPLEMENTAÇÃO: ...]` é algo que o texto afirma e o código ainda não faz por completo; os dois saem do texto publicado.

Versão de 10/12/2026.

O Uni Jovem usa **só o que é necessário para funcionar**. Não usamos cookies de publicidade, de redes sociais nem de análise de comportamento. Por isso não há aviso de cookies para aceitar: não existe nada opcional para recusar.

## 1. O que é um cookie

É um pequeno arquivo que o site pede para o navegador guardar. O armazenamento local do navegador é parecido: guarda informações do próprio site no seu aparelho.

## 2. O que usamos na web

| O quê                                        | Para quê                                                               | Por quanto tempo                      |
| -------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------- |
| Cookie de sessão (`__Secure-uj_refresh`)     | Manter você conectado depois de entrar                                 | Até você sair, ou 90 dias sem usar    |
| Armazenamento local do navegador             | Lembrar a última comunidade aberta e algumas preferências de interface | Até você limpar os dados do navegador |
| Verificação anti-robô (Cloudflare Turnstile) | Proteger os formulários públicos contra envio automático               | Só durante o envio do formulário      |

- O cookie de sessão é protegido: o código da página não consegue lê-lo (`HttpOnly`), ele só trafega em conexão segura (`Secure`) e nunca é enviado a partir de outro site (`SameSite=Strict`).
- A verificação anti-robô é um serviço da Cloudflare. Ela aparece só nas páginas com formulário (pedido de acesso, inscrição pública e cadastro, quando ligado) e analisa sinais técnicos do navegador para saber se há uma pessoa ali.

[IMPLEMENTAÇÃO: em 07/12/2026 a produção recebia o script do Cloudflare Web Analytics, injetado pela Cloudflare (PH-20). Em 10/12/2026, depois da implantação, as páginas abertas num navegador não carregaram esse script; o dono confirma no painel e fecha a PH-20.]

[REVISÃO JURÍDICA: confirmar que os três itens se enquadram como estritamente necessários e dispensam consentimento, conforme o Guia Orientativo de Cookies da ANPD.]

## 3. O que usamos no aplicativo

O app do iPhone e do Android não usa cookies. O que mantém você conectado fica no cofre do sistema (Keychain no iPhone, Keystore no Android), e as preferências ficam no próprio aparelho.

## 4. O que não usamos

- Cookies ou identificadores de publicidade.
- Ferramentas de análise de comportamento, mapas de calor ou gravação de tela.
- Botões ou pixels de redes sociais.

## 5. Como apagar

- **Sair da conta** apaga o cookie de sessão naquele navegador.
- Você também pode apagar os cookies e os dados do site nas configurações do navegador. Depois disso, é só entrar de novo.
- Bloquear todos os cookies impede a entrada na versão web. O app continua funcionando normalmente.

## 6. Mudanças e contato

Se passarmos a usar algo além do necessário, esta página muda antes, e pedimos a sua escolha. Dúvidas: [contact@solerte.com.br](mailto:contact@solerte.com.br). Mais detalhes na [Política de Privacidade](/privacidade).
