# Verificação de entrega da F26, em 10/12/2026

- **Pedido do dono:** "quero avaliação para dar o app como entregue" (10/12/2026), depois de pedir o fechamento comercial: acesso por pedido, cobrança por igreja, textos legais, segurança, desempenho, acessibilidade e página inicial.
- **O que foi avaliado:** a branch `release` no commit da F26-E08, com `npm run verificar` verde. Nada desta fase foi implantado, enviado às lojas nem enviado ao repositório remoto.
- **Regra da avaliação:** cada área termina em **verificado** (com a prova vista nesta rodada), **falhou** ou **não verificável aqui** (com o motivo e quem verifica).

## 1. Resposta curta

**O código está pronto para entregar. O produto ainda não está no ar com este código, e não pode cobrar.**

- Pronto e provado aqui: acesso por pedido, página inicial nova, cobrança pelo Asaas (com um Asaas falso), contrato, cookies, sobre, Termos e Política 0.4, teto por IP, robôs de IA fora, telas novas vistas nos dois temas.
- Para **mostrar a uma igreja e começar o piloto**: faltam 3 ações do dono (seção 3, grupo A). Nenhuma custa dinheiro.
- Para **anunciar**: faltam mais 4 (grupo B), entre elas o build novo nas lojas e o Android, que hoje não está aberto ao público no Google Play.
- Para **cobrar**: faltam 5 (grupo C), entre elas CNPJ ou decisão fiscal, conta no Asaas e revisão jurídica do contrato. A cobrança continua desligada.

## 1.1 Atualização de 11/12/2026, depois do "sim" do dono

A tabela abaixo é a fotografia de 10/12/2026, antes da autorização. O que mudou desde então:

| Área             | Estado em 11/12/2026                                               | Prova                                                                                                                                                                                                                                                                                                           |
| ---------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 7. Site          | **verificado em produção**                                         | F26 implantada em 10/12/2026: as 10 páginas públicas com 200, página inicial nova, `robots.txt` com os robôs de treino de IA barrados, cabeçalhos de segurança em `/app`, entrada e cadastro sem erro no navegador (`STATUS.md`, F26-E09). Web republicada com a variante `producao` e a versão 1.0.2 (F26-E12) |
| 8. Lojas         | **Apple: enviada à revisão; Google: AAB pronto, não enviado**      | iOS 1.0.2 (25) `VALID` e versão 1.0.2 `WAITING_FOR_REVIEW` com a ficha versão 3 e liberação manual, lidos pela API; Android `tmp/uni-jovem-1.0.2-26.aab` conferido (`lojas/estado-das-lojas.md`, seção 7.23)                                                                                                    |
| 3. Telas e fluxo | uma falha achada e corrigida; **aparelho continua não verificado** | O Perfil prometia "criar" comunidade a quem não cria: corrigido com teste (commit `fdc728c`). A web de produção mostrava "1.0.0 (desenvolvimento)": corrigido nos scripts de publicação (D111)                                                                                                                  |
| 2. Testes        | verificado                                                         | `npm run verificar` em 10/12/2026, 23:47: 1608 testes da API e do domínio, 2117 do app e `fumaca:web`                                                                                                                                                                                                           |

Da lista do dono (seção 3): a PH-22 foi feita e a PH-31 teve a demonstração renovada. Continuam com o dono: testar o build 25 no iPhone, arrastar o AAB 26 no Play e liberar a 1.0.2 quando aprovada (PH-30); ligar o e-mail de produção (PH-03), sem o qual nenhum aviso sai por e-mail; conferir a caixa `contact@solerte.com.br` (PH-23). O Search Console (PH-21) foi cadastrado e verificado em 11/12/2026, com o mapa do site enviado; falta só conferir a leitura do mapa em um ou dois dias. O grupo C (cobrar) não mudou: a cobrança segue desligada.

## 2. Tabela por área

| #   | Área            | Estado                                          | Prova desta rodada                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | --------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Bugs abertos    | verificado                                      | Painel sem bug aberto em 10/12/2026. Achados e corrigidos na fase: token de pagamento que ia para o registro de acesso (E04), descrição cortada, promessa de WhatsApp sem WhatsApp e texto preso em 16 px nas páginas públicas (E06). Fica aberto, de 03/12/2026: `momento-do-inicio.test.ts` falha se rodar entre 23:50 e 00:10.                                                                                                                           |
| 2   | Testes          | verificado                                      | `npm run verificar` depois da última mudança: formato, lint, tipos, API e domínio, app e `fumaca:web` (números na seção F26-E08 do `STATUS.md`). Catálogos en e es: 0 chaves faltando, 0 sobrando, 0 mensagens da API sem tradução (E06).                                                                                                                                                                                                                   |
| 3   | Telas e fluxo   | verificado na web; **aparelho não**             | Prévia local com dados fictícios, claro e escuro: 8 páginas públicas em 3 idiomas (320 e 390 px), Início com o aviso dos termos, "Levar para a minha igreja", "Pedir acesso" (vazio, erro, enviado), fila e pedido no painel do Criador, página de pagamento em 7 estados. Sem erro de página, sem rolagem lateral. Não visto: iPhone e Android de verdade (precisa do build novo).                                                                         |
| 4   | Cobrança        | verificado com Asaas falso; **real não**        | `cobranca-asaas.test.ts` (20), `checkout-da-assinatura.test.ts` (21), `assinatura.test.ts`. A página mostra plano, valor, vencimento, quem paga, contrato, termos e política antes de levar ao pagamento. O app não fala de preço (`SemCobrancaNoApp.test.ts`). Nenhuma chamada ao Asaas de verdade; nada implantado; interruptor desligado.                                                                                                                |
| 5   | Segurança       | verificado no código; **produção não**          | Sessão e cookies, CSRF, aviso do gateway com segredo em tempo constante, teto geral por IP (`teto-geral.test.ts`), isolamento por comunidade gerado do inventário de rotas, `git ls-files` sem arquivo nem padrão de segredo (10/12), `npm audit --omit=dev`: 0 críticas, 0 altas, 21 moderadas (ferramenta de teste e leitor de CSS que o app não usa). Não verificado: sintaxe do `caddy-extras.conf` novo e os cabeçalhos de `/app` em produção (PH-29). |
| 6   | LGPD e jurídico | textos coerentes com o código; **revisão não**  | Política e Termos 0.4, contrato, cookies, mapa de dados, subprocessadores (Asaas), exclusão de conta e declaração das lojas v4 acompanham o que o código coleta (E04). Aceite versionado (TC-02 v3) com aviso no Início. Só cookie essencial, sem banner. Produção em 10/12/2026: nenhuma página pública carrega script de terceiros (ver PH-20). Falta: revisão jurídica (PH-11, PH-28); os textos saem com o aviso de rascunho.                           |
| 7   | Site            | verificado local; **produção ainda é a antiga** | Página inicial nova: o que a igreja ganha, para quem é, planos, formulário de pedido, link da App Store, web e recado do Android (`paginas-publicas.test.ts`, 40). Produção hoje (lido em 10/12): `/` é a página antiga (título "Uni Jovem"), indexável, sem `X-Robots-Tag`, com imagem de compartilhamento; `/contrato`, `/cookies` e `/sobre` dão 404 até a implantação; `robots.txt` ainda sem a lista de robôs de IA.                                   |
| 8   | Lojas           | preparado; **nada enviado**                     | Apple, lido pela API em 10/12: 1.0.1 `READY_FOR_SALE` (build 23, anterior à F26). Google Play: não lido; último estado conhecido é teste interno, sem abertura ao público. Ficha versão 3 pronta ([`lojas/metadados.md`](../lojas/metadados.md), seção 0); 10 capturas abertas uma a uma, sem promessa do modelo antigo; declaração de dados v4. Sem build da F26.                                                                                          |
| 9   | Desempenho      | verificado local; **produção não**              | Páginas públicas de 4 a 30 ms; 20 rotas da API do Início, Agenda, Pessoas, Avisos e Mais, a pior com 165 ms; consultas novas com índice; fundo animado com repetição finita; consulta periódica só a documentada. Pacote da web interna: 1,35 MB comprimido, grande para rede lenta, não reduzido.                                                                                                                                                          |
| 10  | Acessibilidade  | verificado na web; **leitor de tela não**       | 28 pares de cor das páginas públicas em AA; alvos de 44 ou mais e campos com rótulo nas telas novas; páginas públicas a 200% de fonte sem rolagem lateral; movimento reduzido respeitado. Não verificado: VoiceOver, TalkBack e fonte grande do sistema nas telas novas do app (aparelho).                                                                                                                                                                  |
| 11  | Métricas        | **falhou: não há medição**                      | O app não tem ferramenta de análise (por decisão de privacidade) e o painel do Criador só mostra cotas, pedidos, comunidades e assinaturas, sem funil. Mínimo proposto, lido do banco e sem rastrear ninguém: pedidos recebidos, comunidades criadas, admins que aceitaram, comunidades com o primeiro encontro publicado, comunidades ativas na semana, assinaturas pagas. Sem isso, não dá para saber se o anúncio funcionou.                             |

## 3. O que só o dono faz, e o que cada item destrava

### A. Para mostrar a uma igreja e começar o piloto

| Item  | O que fazer                                                                                                                                                | Destrava                                                           |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| PH-22 | Dizer "sim" para implantar a F26 em produção (migrações `0046` e `0047`, API, web, página inicial). Antes de recarregar o Caddy, `caddy validate` (PH-29). | Tudo desta fase no ar: página nova, pedido de acesso, textos novos |
| PH-23 | Conferir que `SUPORTE_EMAIL` é a caixa que você lê todo dia.                                                                                               | Saber que uma igreja pediu acesso                                  |
| PH-31 | Depois da implantação, renovar a comunidade de demonstração de produção e entrar com a conta demo de administrador (senhas no Mac, `contas-revisao.txt`).  | A conta demo para apresentar o app                                 |

### B. Para anunciar

| Item  | O que fazer                                                                                                                                                                                    | Destrava                                                   |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| PH-30 | Autorizar o build 1.0.2 com a F26 (iOS e Android), testar no aparelho e autorizar o envio à revisão com a ficha versão 3.                                                                      | App das lojas igual ao que o site promete                  |
| PH-12 | Google Play: lista de 12 testadores do teste fechado (o Google exige 14 dias de teste fechado antes da produção em conta pessoal nova).                                                        | Android na loja; hoje o Android só usa pela web            |
| PH-03 | Ligar o envio de e-mail em produção (senha de app do Gmail no arquivo protegido). Último registro: desligado em 22/11/2026. Sem ele, o convite da igreja sai como link para você mandar à mão. | Convite, recuperação de senha e aviso de pedido por e-mail |
| PH-21 | Cadastrar o site no Google Search Console e enviar o mapa do site.                                                                                                                             | Aparecer na busca                                          |

### C. Para cobrar

| Item         | O que fazer                                                                                          | Destrava                                    |
| ------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| PH-26        | CNPJ (ou decisão de cobrar como pessoa física), contador, nota fiscal e regra de devolução do anual. | Poder emitir cobrança de verdade            |
| PH-24, PH-25 | Conta no Asaas (sandbox, depois real), chave só no servidor, e o "sim" para o ensaio em homologação. | Provar a cobrança com o Asaas de verdade    |
| PH-11, PH-28 | Revisão jurídica do contrato, cookies, Termos e Política.                                            | Tirar o aviso de rascunho e vender          |
| PH-27        | Ligar a cobrança em produção, com a igreja-modelo isenta.                                            | Primeira cobrança                           |
| PH-13        | Trocar as chaves de teste do Turnstile pelas de produção.                                            | Formulário de pedido protegido contra robôs |

Observação sobre a **PH-20** (medidor da Cloudflare): em 10/12/2026 abri `/`, `/privacidade` e `/como-funciona` de produção num navegador e nenhuma carregou script de terceiros. Parece resolvido; só o dono confirma no painel da Cloudflare e fecha o item.

## 4. O que ficou de fora

- **Por regra (precisa do "sim" do dono):** implantar em homologação e produção, gerar e enviar build, mexer no console das lojas, enviar a branch ao repositório remoto, criar conta no Asaas, ligar a cobrança.
- **Negado pelo ambiente:** baixar o Caddy para validar o `caddy-extras.conf`. Não contornei; virou a PH-29.
- **Não construído nesta rodada:** a **escala do período** (F26-E07 do plano, D105: propor o rodízio de várias datas de uma vez). Para sair como foi decidida, com um aviso só por pessoa, ela pede uma rota nova no servidor, além da tela; é uma etapa inteira, e ficou fora para não entrar na entrega sem verificação (D110). Hoje a escala de anciãos entra data por data: em cada encontro, "Convocar" já sugere quem serviu menos e quem está disponível no dia. Para as 66 datas da escala real isso é trabalhoso, mas funciona. É o próximo passo de código.
- **Não reduzido:** o pacote da web interna (1,35 MB comprimido).
- **Não lido:** o estado do Google Play e se o e-mail de produção está ligado (ficam no console e no servidor).

## 5. Riscos que o dono deve conhecer antes de anunciar

1. **Ordem da implantação.** Com a F26 em produção, o app 1.0.1 que está na App Store continua funcionando, mas "Criar uma comunidade" passa a responder com o recado para atualizar. **Correção de 10/12/2026, à noite:** eu tinha escrito que a ficha da loja dizia "crie a comunidade de vocês"; lida pela API, a ficha no ar é a versão 1 ("Entrada só por convite da liderança") e não promete isso. O texto com "crie a comunidade" está só no `metadados.md` (versão 2), que nunca foi colado na Apple.
2. **Android.** Sem o teste fechado de 14 dias, não há app Android público. A web cobre, mas sem notificação no celular.
3. **Notificações em aparelho.** Os testes do servidor passam; a chegada do aviso no iPhone e no Android não foi conferida nesta fase.
4. **Limites em memória.** O teto por IP e os limites por rota vivem na memória de um processo só (L12): reiniciar a API zera a contagem. Serve para o porte atual.
5. **Uma falha sem explicação.** `paginas-publicas.test.ts` falhou uma vez (1 de 40) numa execução lenta, logo depois de uma compilação, e passou nas 4 seguintes e na verificação completa. Não reproduzi nem achei a causa.
