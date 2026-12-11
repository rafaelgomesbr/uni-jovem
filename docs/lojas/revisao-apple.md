# Revisão da Apple: notas para o revisor e diretrizes de risco

- **Versão:** 1, de 14/11/2026.
- **Decisão de base:** D3 (app **público** na App Store, entrada só por convite, comunidade e conta de demonstração para revisores).
- **Atenção (15/11/2026):** a ADR 0007 abriu o app (cadastro sem convite, criação de comunidade, código, busca e denúncia de comunidade). As notas ao revisor válidas para o binário com o app aberto estão em [`estado-das-lojas.md`](estado-das-lojas.md), seção 5. O texto abaixo é o da entrada só por convite e continua como referência das diretrizes de risco.
- **Diretrizes citadas:** [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/), lidas em 14/11/2026. A página não mostra data de atualização; releia antes de cada envio.

---

## 1. Por que este app é o caso que a Apple mais questiona

Quem baixa o Uni Jovem sem convite vê só a tela de entrada. Para a revisão, isso levanta três perguntas, com palavras diferentes:

1. "Como eu testo, se não posso criar conta?" (diretriz 2.1)
2. "Isso é um app para uma organização só? Então não é para a loja pública." (introdução das diretrizes e distribuição não listada)
3. "Se tem conta, onde a pessoa exclui a conta?" (5.1.1(v))

As notas abaixo respondem as três antes que o revisor pergunte. A resposta à segunda é verdadeira só se a página de suporte disser como uma liderança pede uma comunidade (ver [`metadados.md`](metadados.md), seção 7).

---

## 2. Notas para o revisor (campo "Notes" em App Review Information)

O app é em português. As notas vão **em inglês**, porque é a língua de trabalho da revisão; o Google exige credenciais em inglês pelo mesmo motivo. É a única parte deste projeto escrita em inglês, por imposição do processo de revisão (exceção prevista na regra 6 do `CLAUDE.md`). A versão em português vem logo depois, para o dono conferir o que está assinando.

Campos do formulário:

| Campo            | Valor                                                                                   |
| ---------------- | --------------------------------------------------------------------------------------- |
| Sign-in required | Yes                                                                                     |
| User name        | e-mail da conta demo de admin, digitado à mão no App Store Connect (nunca no git)       |
| Password         | senha da conta demo de admin, digitada à mão no App Store Connect (nunca no git)        |
| Notes            | texto abaixo                                                                            |
| Attachment       | imagem PNG do QR Code de check-in de uma inscrição da comunidade demo (seção 5, item 6) |
| Contact          | Rafael Gomes, `contact@solerte.com.br` e o telefone do dono, digitado à mão             |

### 2.1 Texto em vigor (inglês)

Este é o texto gravado na versão **1.0.2** em 10/12/2026 (3978 de 4000 caracteres), lido de volta pela API do App Store Connect. Mudou em relação à 1.0.1: o segundo parágrafo deixa de citar "Criar comunidade" e passa a explicar o acesso por pedido ("Levar para a minha igreja", ADR 0013); o último bloco diz que nenhuma igreja é cobrada hoje e que um plano pago futuro é contratado pela igreja, fora do app, como organização (diretriz 3.1.3(c)). Para caber no limite, saíram três frases de apoio (edição sem internet, o passo a passo da presença por nome e a frase longa sobre o servidor). Cada caminho citado é conferido no build final, tocando nele, antes de uma nova submissão ([`checklist.md`](checklist.md)).

```
ABOUT THE APP
Uni Jovem helps church youth groups organize their weekly meetings and special events: agenda with timed steps, volunteer rosters and ministries, sign-ups, attendance check-in, prayer requests and announcements. Languages: Portuguese, English, Spanish (Perfil > Idioma).

The app serves many independent church communities. Each community only sees its own data. Anyone can create an account ("Criar conta"); after that, "Comece por aqui" (Start here) offers three paths: enter a code or invite from a leader ("Tenho um código"), search for a community and ask to join ("Procurar minha comunidade"), or ask us to bring the app to their church ("Levar para a minha igreja", also in Perfil > Comunidades). Communities are created by our team at the request of a church's leadership. The demo account is already in a community: no request is needed to review. Leaders approve join requests and define each role (admin, organizer or member). Accounts are for people aged 16 or older, as stated in our terms of use.

DEMO ACCOUNT
We created an isolated demo community, "Comunidade de Demonstração", filled with fictitious data. Admin account (sees every feature): the credentials in the Sign-In fields above. It does not use two-factor authentication. You may test account deletion with it: the community has a second admin and we recreate the demo account after the review.

HOW TO SIGN IN
Open the app, tap "Entrar" (Sign in), type the e-mail and password, and tap "Entrar". Sign in with Apple and Google are also offered; use the e-mail and password above for the demo community.

WHERE THINGS ARE
- Início (Home): what is happening now, "Sua semana" (your week), my rosters, announcements and verse of the day.
- Agenda: the community's meetings by month, week or list, with "Só o que é meu" (only mine). Open "Sábado Jovem" to see the program, who serves, ministries, preparation and check-in.
- Comunidade (Community): announcements, prayer requests, people and ministries ("Ministérios").
- Perfil (Profile): personal data, notifications, devices, two-factor authentication, "Privacidade e dados" (privacy and data) and help and terms.

ACCOUNT DELETION (Guideline 5.1.1(v))
Perfil > "Privacidade e dados" (Privacy and data) > "Excluir conta" (Delete account). The account and its personal data are deleted; the authorship of shared records becomes "Pessoa removida" (Removed person). The same can be requested on the web at https://unijovem.solerte.com.br/excluir-conta

CAMERA
The camera is used to scan the attendance QR code at the event entrance: Agenda > "Sábado Jovem" > "Check-in" > "Ler QR" (Scan QR). Attendance can also be marked by name search ("Marcar presença").

OFFLINE BY DESIGN
On the event page, "Baixar para usar sem internet" (Download to use offline) saves the program, roster and attendance list. With the device offline, attendance and live steps still work and are sent when the connection returns.

USER CONTENT AND SAFETY
Prayer requests have three visibility levels chosen by the author: only me (default), prayer team, or the whole community. Content shared with others can be reported in the app with "Denunciar" (Report), communities found by search can also be reported, and any user can block another person with "Bloquear esta pessoa" (Block this person), which hides that person's content for them (Perfil > "Pessoas bloqueadas" to undo). Community admins review reports and can remove reported content and remove or deactivate members; we review reported communities. Support: contact@solerte.com.br.

NO PURCHASES, NO ADS, NO TRACKING
The app has no purchases, prices or payment links, no advertising and no tracking. No church is charged today; a future paid plan would be contracted by the church directly with us, outside the app, as an organization (guideline 3.1.3(c)). Members never pay.

Our backend is online during the review. If anything fails, please write to us through App Review and we will answer the same day.
```

### 2.2 O mesmo texto em português (para conferência do dono)

Sobre o app: organiza a programação semanal e os eventos especiais de grupos de jovens de igreja (programação com etapas e horários, escalas, tarefas, inscrições, presença, pedidos de oração e avisos). Interface em português. Atende muitos grupos independentes, cada um vê só os próprios dados. Não há cadastro aberto: a liderança convida cada pessoa e o convite define o papel. Lideranças que querem uma comunidade pedem pela página de suporte.

Contas de demonstração: uma de admin (nos campos de login) e uma de membro (para ver a visão de membro ou testar a exclusão de conta). Nenhuma das duas usa 2FA. Pedimos que a exclusão seja testada com a conta de membro; se o revisor excluir a de admin, a comunidade tem um segundo admin.

Como entrar, onde fica cada coisa, exclusão de conta (Perfil > Excluir conta, e na web), câmera só para o QR de presença (com alternativa por nome), funcionamento sem internet por desenho, privacidade dos pedidos de oração e denúncia de conteúdo, sem compras, sem anúncios, sem rastreamento, servidor no ar durante a revisão.

### 2.3 O que nunca vai nas notas

- A conta do dono, a conta do Criador ou qualquer conta com dado real (D3, PUB-04).
- Senha que expira, conta com 2FA ou com código por e-mail no login: o revisor não tem como receber o código e a Apple reprova por 2.1.
- Promessa de função que o binário não tem. Os trechos marcados [CONFIRMAR] saem se a função não estiver no build.

---

## 3. Diretrizes que reprovam app só por convite, e como o Uni Jovem atende

Ordem: da mais provável de reprovar para a menos. "Estado em 14/11/2026" é o que o repositório mostra hoje.

| Diretriz                                                                                                                                     | O que a Apple exige (resumo da redação vigente)                                                                                                                                                                                                                                                                                                                                                                                                               | Como o Uni Jovem atende                                                                                                                                    | Estado em 14/11/2026                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **5.1.1(v) Exclusão de conta**                                                                                                               | App que permite criar conta precisa permitir **iniciar a exclusão dentro do app**, fácil de achar (em geral nos ajustes da conta). Desativar a conta não basta. Pode haver confirmação e verificação de identidade, mas não pode exigir ligação, e-mail ou atendimento. Se demorar, dizer quanto tempo leva e confirmar quando terminar ([Offering account deletion in your app](https://developer.apple.com/support/offering-account-deletion-in-your-app/)) | Perfil > Excluir conta, com confirmação; anonimiza a autoria ("Pessoa removida") e apaga o dado pessoal (PAP-05, PRIV-03); a mesma ação pela web           | **Não existe.** Sem isto a reprovação é certa. Requisito: a exclusão não pode ser barrada pela regra "a comunidade nunca fica sem admin" sem oferecer saída na mesma tela (por exemplo, indicar outro admin ou, sendo o último, explicar e permitir excluir mesmo assim com a intervenção prevista do Criador). Uma exclusão que o app recusa é lida como "exclusão inexistente" |
| **2.1 Completude do app**                                                                                                                    | Incluir conta de demonstração e **manter o servidor ligado**; app que trava ou mostra erro óbvio é recusado. Modo demo embutido só com aprovação prévia da Apple                                                                                                                                                                                                                                                                                              | Duas contas demo numa comunidade demo de produção, isolada, com dados fictícios (seção 5)                                                                  | **Não existe** a comunidade demo nem o roteiro que a cria. O servidor é doméstico (L06): a revisão pode acontecer de madrugada, e servidor fora do ar é reprovação por 2.1                                                                                                                                                                                                       |
| **1.2 Conteúdo gerado por usuário**                                                                                                          | App com conteúdo de usuário precisa de: filtro de material ofensivo antes da publicação; **mecanismo de denúncia** com resposta rápida; **bloquear** usuários abusivos; contato publicado                                                                                                                                                                                                                                                                     | Hoje: sugestões são moderadas por organizadores (`0009_oracao_sugestoes_conteudos_avisos.sql#sugestoes_moderar`); admin desativa ou remove membro (PAP-05) | **Lacuna.** Não há denúncia em lugar nenhum do código; pedido de oração "Comunidade" só pode ser excluído pelo autor (`0009_oracao_sugestoes_conteudos_avisos.sql#pedidos_oracao_excluir`), então ninguém da liderança consegue tirar do ar um pedido ofensivo; não há filtro. Ver "Tarefas de produto" abaixo                                                                   |
| **Público limitado** (introdução das diretrizes; [distribuição não listada](https://developer.apple.com/support/unlisted-app-distribution/)) | App feito para uma organização específica tende a ser direcionado para distribuição não listada ou privada                                                                                                                                                                                                                                                                                                                                                    | O Uni Jovem é plataforma para várias comunidades (D6), cada uma isolada; qualquer liderança pode pedir uma comunidade                                      | Depende da página de suporte dizer isso (hoje não existe). **Plano B** abaixo                                                                                                                                                                                                                                                                                                    |
| **5.1.1(i) Política de privacidade**                                                                                                         | Link na ficha **e dentro do app**, de fácil acesso; a política diz o que coleta, como, para quê, com quem compartilha, retenção, exclusão e como revogar consentimento                                                                                                                                                                                                                                                                                        | Link em Perfil e na tela de entrada; texto a partir de [`declaracao-de-dados.md`](declaracao-de-dados.md)                                                  | **Não existe** a rota `/privacidade` nem o link no app                                                                                                                                                                                                                                                                                                                           |
| **4.2 Funcionalidade mínima**                                                                                                                | O app precisa ir além de um site empacotado, com utilidade duradoura                                                                                                                                                                                                                                                                                                                                                                                          | App nativo (Expo, não WebView), câmera para QR, uso sem internet no dia do evento, ao vivo, notificações nativas, cofre do sistema para a sessão           | Baixo risco quando F12 a F14 estiverem no binário. Se o build enviado tiver só a casca (entrar, comunidade, perfil), o risco sobe: o revisor vê pouco além de login e listas                                                                                                                                                                                                     |
| **2.3.3 Capturas**                                                                                                                           | Capturas mostram o app em uso, não só a tela de entrada ou a abertura                                                                                                                                                                                                                                                                                                                                                                                         | Roteiro em [`capturas.md`](capturas.md), só telas com dados                                                                                                | Depende das telas existirem                                                                                                                                                                                                                                                                                                                                                      |
| **2.2 Beta**                                                                                                                                 | Demo, beta e versão de teste vão para o TestFlight, não para a loja                                                                                                                                                                                                                                                                                                                                                                                           | Versão de loja 1.0.0                                                                                                                                       | `apps/app/app.config.ts#VERSAO` é `0.1.0`; trocar antes do build de loja ([`metadados.md`](metadados.md), seção 8)                                                                                                                                                                                                                                                               |
| **5.1.1 Permissões (texto de uso)**                                                                                                          | Texto de permissão claro sobre o uso real; pedir só o necessário                                                                                                                                                                                                                                                                                                                                                                                              | `apps/app/app.config.ts#TEXTO_CAMERA`: "A câmera é usada só para ler o QR Code de presença na entrada de um evento. Nenhuma foto é tirada nem guardada."   | Texto bom. **Permissão sem tela que a use**: se o build for sem a tela de QR, tirar a permissão                                                                                                                                                                                                                                                                                  |
| **2.4.1 iPad**                                                                                                                               | App de iPhone deve funcionar no iPad sempre que possível; a revisão abre apps de iPhone no iPad em modo de compatibilidade                                                                                                                                                                                                                                                                                                                                    | `supportsTablet: false`; o app roda ampliado no iPad                                                                                                       | Testar no simulador de iPad antes de enviar ([`checklist.md`](checklist.md))                                                                                                                                                                                                                                                                                                     |
| **4.8 Serviços de login**                                                                                                                    | Login social exige uma opção equivalente                                                                                                                                                                                                                                                                                                                                                                                                                      | Não se aplica: só conta própria (e-mail e senha)                                                                                                           | Atende                                                                                                                                                                                                                                                                                                                                                                           |
| **3.1.1 Compras**                                                                                                                            | Bem digital dentro do app passa pela compra da Apple                                                                                                                                                                                                                                                                                                                                                                                                          | Não se aplica: sem cobrança na v1                                                                                                                          | Atende                                                                                                                                                                                                                                                                                                                                                                           |

### 3.1 Tarefas de produto que estas diretrizes criam (para o roadmap, não para a véspera)

Conformidade é requisito de lançamento. Estas tarefas entram nas fases que já existem, e o envio à revisão espera por elas:

| #   | Tarefa                                                                                                                                                                                           | Fase sugerida | Diretriz                                      |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | --------------------------------------------- |
| T1  | Excluir conta no Perfil, com confirmação, prazo informado e confirmação ao terminar; página web `/excluir-conta` com o mesmo efeito; regra do último admin com saída na própria tela             | F18           | 5.1.1(v); Google                              |
| T2  | "Denunciar" em pedido de oração visível a outros, em aviso e em sugestão respondida; denúncia chega à liderança da comunidade com prazo de resposta; registro na auditoria sem o texto do pedido | F15           | 1.2; Google UGC                               |
| T3  | Liderança (organizador ou acima) pode **ocultar** pedido de oração com visibilidade "Comunidade" ou "Equipe" que foi denunciado, sem passar a ler pedidos "Somente eu" (PAP-04 continua valendo) | F15           | 1.2                                           |
| T4  | "Ocultar pessoa" para cada membro (bloqueio do ponto de vista de quem bloqueia) além da remoção pelo admin                                                                                       | F15           | 1.2; Google exige bloqueio de usuários no app |
| T5  | Filtro simples de termos ofensivos no servidor antes de gravar pedido, sugestão e aviso (o texto do pedido é filtrado em memória antes de cifrar, e nunca vai para log)                          | F15           | 1.2                                           |
| T6  | Aceite dos termos de uso antes de publicar conteúdo (no cadastro por convite), com o que é proibido                                                                                              | F18           | Google UGC; 1.2                               |
| T7  | Link da política de privacidade e da página de suporte no Perfil e na tela de entrada                                                                                                            | F18           | 5.1.1(i); 1.2 (contato publicado)             |
| T8  | Roteiro idempotente que cria ou restaura a comunidade demo e as contas de revisão em produção (seção 5)                                                                                          | F19           | 2.1                                           |

### 3.2 Plano B: distribuição não listada

Se a Apple responder que o app é para público limitado, a saída prevista pela própria Apple é a **distribuição não listada**: o app continua na App Store, passa pela mesma revisão, mas só é encontrado por link direto, fora de busca, categorias e rankings. Pede-se com uma nota na revisão e um formulário; um app já publicado pode mudar para não listado e mantém o link ([Unlisted app distribution](https://developer.apple.com/support/unlisted-app-distribution/), consultada em 14/11/2026). Para o Uni Jovem, que entra só por convite com link, o efeito prático é pequeno.

Isto **muda a D3** (de "público" para "não listado"), então é decisão do dono, tomada só se a Apple pedir. O Google não tem equivalente para a ficha pública; lá o plano B seria manter o app num teste fechado permanente.

---

## 4. Conformidade de exportação (criptografia)

`apps/app/app.config.ts` declara `ITSAppUsesNonExemptEncryption: false`. Com o SQLCipher ligado (`apps/app/app.config.ts#useSQLCipher`), a pergunta é se o app usa criptografia fora da do sistema da Apple, o que mudaria a resposta.

- No iOS, o `expo-sqlite` compila o SQLCipher com `-DSQLCIPHER_CRYPTO_CC` (`node_modules/expo-sqlite/ios/ExpoSQLite.podspec`, conferido em 14/11/2026), ou seja, a cifra usa o **CommonCrypto da Apple**. O cofre de sessão é o Keychain. O transporte é HTTPS do sistema.
- A tabela da Apple diz: app com criptografia **limitada à do sistema operacional da Apple** não precisa de documentação no App Store Connect; algoritmo padrão **não** fornecido pelo sistema exige a declaração francesa, e só se o app for distribuído na França ([Export compliance documentation for encryption](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption/), consultada em 14/11/2026).
- **Conclusão:** `false` se sustenta. Reconfirmar a cada atualização do `expo-sqlite` (se o podspec deixar de usar `SQLCIPHER_CRYPTO_CC`, a resposta muda) e manter a distribuição só no Brasil ([`metadados.md`](metadados.md), seção 8), o que tira a França da conta de qualquer forma.

---

## 5. Comunidade e contas de demonstração (especificação)

Vive em **produção** (a revisão usa o build de produção), isolada como qualquer comunidade (ISO-01), só com dados fictícios, nunca com a conta do dono (D3, PUB-04). A criação é por roteiro idempotente (T8), rodado pelo agente com aprovação do dono, porque escreve em produção.

1. Comunidade "Comunidade Demonstração", fuso `America/Sao_Paulo`.
2. **Dois admins**: a conta de revisão de admin e um segundo admin fictício que ninguém usa. Assim, excluir a conta de revisão não esbarra na regra do último admin (PAP-02).
3. Uma conta de revisão de membro, para a visão de membro e para o teste de exclusão.
4. Nenhuma das contas de revisão com 2FA; senhas longas, geradas, guardadas só no cofre de senhas do dono e coladas no App Store Connect e no Play Console (nunca no git, regra 5 do `CLAUDE.md`).
5. Dados do roteiro de [`capturas.md`](capturas.md), seção 4: série "Sábado padrão" semanal (sempre há evento futuro, porque a recorrência materializa 183 dias, D18), escalas com uma substituição pendente, tarefas, inscrições com lista de espera, avisos, pedidos de oração "Comunidade" fictícios, músicas de domínio público.
6. Uma inscrição confirmada no próximo "Sábado padrão", cujo QR Code é exportado como PNG e anexado à revisão (o código é aleatório e não tem dado pessoal, PRE-03).
7. **Antes de cada envio:** rodar o roteiro de novo (recria o que o revisor anterior excluiu) e entrar com as duas contas num aparelho real. Conta demo que não entra é reprovação por 2.1.
8. Limite de tentativas de login: a conta de revisão está sujeita ao limitador por e-mail e rede (D14). O roteiro confere que não há bloqueio ativo antes do envio.

---

## 6. Fontes (consultadas em 14/11/2026)

- Apple, [App Store Review Guidelines](https://developer.apple.com/app-store/review/guidelines/): 1.2, 2.1, 2.2, 2.3, 2.3.3, 2.4.1, 3.1.1, 4.2, 4.8, 5.1.1(i), 5.1.1(v).
- Apple, [Offering account deletion in your app](https://developer.apple.com/support/offering-account-deletion-in-your-app/).
- Apple, [Unlisted app distribution](https://developer.apple.com/support/unlisted-app-distribution/).
- Apple, [Export compliance documentation for encryption](https://developer.apple.com/help/app-store-connect/reference/app-information/export-compliance-documentation-for-encryption/) e [Overview of export compliance](https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance/).
- Google, [User Generated Content policy](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en): aceite de termos, moderação, denúncia e bloqueio no app, inclusive em grupos fechados.
- Google, [Requirements for providing sign in details for review](https://support.google.com/googleplay/android-developer/answer/15748846?hl=en): credenciais reutilizáveis, sem 2FA, em inglês.
- Referência de estrutura: `C:\Projetos\city-hall\dc360\apps\campo\LOJAS.md` (conta de revisão, nota "funciona sem conexão por desenho") e `C:\Projetos\brother-system\docs\08-compliance-lojas.md` (diretrizes que mais reprovam).
