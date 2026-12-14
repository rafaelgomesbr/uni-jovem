# Estado das fichas nas lojas

## Leitura em 10/12/2026 (verificação de entrega da F26, sem envio)

- **Apple, lido pela API em 10/12/2026:** a **1.0.1** está `READY_FOR_SALE` (no ar). É o build 23, de 03/12/2026, anterior à F26: ainda mostra "Criar uma comunidade".
- **Google Play:** não lido nesta rodada. O último estado conhecido é o de 03/12/2026: teste interno, AAB 25 à espera de o dono arrastar, teste fechado sem a lista de 12 testadores (PH-12). O app **não está aberto ao público** no Play; por isso a página inicial nova manda o Android para a web.
- **Nenhum build foi gerado depois da F26** e nada foi enviado. Com a API da F26 em produção (PH-22), o app que está nas lojas continua funcionando, mas "Criar uma comunidade" responde com o recado para atualizar.
- **Ficha no ar na Apple, lida pela API em 10/12/2026:** é a versão 1 dos textos (promocional "Entrada só por convite da liderança da sua comunidade" e o bloco "ENTRADA SÓ POR CONVITE" na descrição). Não promete criar comunidade. O bloco está desatualizado desde o app aberto (o cadastro é livre), e sai na 1.0.2.
- **Ficha:** a versão 3 dos textos (acesso por pedido) está pronta em [`metadados.md`](metadados.md), seção 0, com o parágrafo novo para o revisor. As 10 capturas de 30/11/2026 foram abertas uma a uma: nenhuma promete criar comunidade, plano ou preço; continuam valendo.
- **Declaração de dados:** versão 4 pronta ([`declaracao-de-dados.md`](declaracao-de-dados.md)), sem tipo de dado novo.
- **Em 10/12/2026 (noite) a F26 foi para a produção** (PH-22, com o "sim" do dono). O iOS 1.0.1 das lojas continua funcionando; "Criar uma comunidade" responde com o recado para atualizar.
- **Ordem para o dono (PH-30):** implantar a F26, gerar o build 1.0.2 com a F26, conferir em aparelho, colar a ficha da seção 0 e só então enviar à revisão.

## Envio à revisão em 30/11/2026 (tarde, com o "sim" do dono)

- **Apple (PH-18, caminho a1):** a 1.0.0 aprovada com o build 1 (app antigo) foi **rejeitada pelo desenvolvedor** pela API (`DELETE /v1/appStoreVersionSubmissions/{id}`, 204; estado `DEVELOPER_REJECTED`), sem nunca ir ao ar. Build **18** (`6f0a3b1c-…`, VALID, sem criptografia) ligado à 1.0.0; **20 capturas novas** (10 em 6,9" e 10 em 6,3", commit `c14d284`, todas COMPLETE); notas ao revisor reescritas para o app de hoje (cadastro aberto da ADR 0007 com "Comece por aqui", as quatro abas Início, Agenda, Comunidade e Perfil, Ministérios, "Baixar para usar sem internet", denúncia de comunidade). Conta demo, contato e telefone mantidos. Enviada à revisão às 14h55 (Brasília): `WAITING_FOR_REVIEW`, conferido pela API.
- **Google Play:** AAB **21** enviado pela API (SHA-256 `9675cf22…efac` conferido) e publicado no **teste interno**; o teste fechado (`alpha`) tem o 21 em **rascunho**. A ficha pt-BR trocou as 8 capturas pelas novas (`capturas/final/play/01` a `08`) e foi para revisão. **Falta (dono):** a lista de 12 ou mais testadores do teste fechado e o usuário e a senha em "Acesso ao app" (PH-12); sem isso o teste fechado não vai para revisão e os 14 dias não começam.

## Correção do cadastro em 17/11/2026

- iOS 1.0.0 (5) compilado localmente, assinado e enviado à Apple em 17/11/2026 às 10:49:35 (Brasília). `UPLOAD SUCCEEDED with no errors`, entrega `6917d4e1-b732-4c01-bfc6-46c6c6182595`, IPA com 17.175.641 bytes. Confirmado pela API como `VALID` e `IN_BETA_TESTING`, com notificação automática habilitada. Grupo interno Equipe Uni Jovem com acesso automático a todos os builds. Notas pt-BR salvas. O primeiro envio havia sido recusado por número duplicado (4); o reenvio foi assinado com o número 5. Contador remoto EAS em 5.
- Código de origem: `d64494a`. Hashes dos arquivos de cadastro e convite conferem entre a origem local e a usada no archive. Apple acessível desde o início do cadastro e do convite; convite preservado ao usar provedor.
- API e web corrigidas já implantadas. Códigos por e-mail ainda dependem da autenticação SMTP no Gmail do dono. O suporte SMTP está incluído na API; a credencial fica só no servidor e não exige novo binário.
- Android 1.0.0 (9) concluído localmente, sem custo, em `tmp/uni-jovem-1.0.0-9.aab` (112.149.647 bytes). Assinatura conferida, mesma chave de upload anterior; manifesto com `com.solerte.unijovem`, versão 1.0.0 e código 9. SHA-256 `706d1f4cf46bd2a4c7d4431436e00c0363d08f4e69e90dc8923787ccac338af3`. Contador remoto EAS em 9. Nenhum novo upload ao Play foi concluído nesta etapa.

## Atualização dos envios em 16/11/2026

- Pedido do dono: conferir onde o Claude parou e subir os builds.
- Produção atualizada do commit `bc8ec05`: backup anterior à implantação, migrações 0023 a 0025 aplicadas, API saudável e web republicada. A API perdeu o acesso à autoria oculta dos pedidos de oração anônimos, conforme conferência de privilégios no banco.
- TestFlight: iOS 1.0.0 (4), com as abas novas e oração anônima, enviado em 16/11/2026 às 09:18 (Brasília). Entrega/build `6182aa43-1645-44a9-ae17-a7dab629a32b`, `UPLOAD SUCCEEDED with no errors`, processamento `VALID`, distribuição `IN_BETA_TESTING`. Grupo interno "Equipe Uni Jovem" com acesso automático a todos os builds. Nenhum envio à revisão pública da App Store.
- Android: build local 1.0.0 (8) concluído em 16/11/2026 às 09:50 (Brasília), sem custo de nuvem, com a chave de upload existente do EAS. Arquivo `tmp/uni-jovem-1.0.0-8.aab` (112.148.982 bytes), assinatura verificada pelo `jarsigner` e impressão SHA-256 do certificado igual à chave de upload anterior (`55:93:38:...:CB:47`). Pacote `com.solerte.unijovem`, mínimo 24, destino 36. Contador remoto do EAS atualizado para 8. Enviado ao Google Play e disponível no teste interno desde 16/11/2026 às 14:34 (Brasília).
- Google Play: Android 1.0.0 (8) confirmado no Console como "Disponível para testadores internos", faixa ativa, última versão 8 (1.0.0), um código de versão, lançamento em 16/11/2026 às 14:34 (Brasília). App `4972469995880639252`, faixa `4701600075887871933`, registro `/releases/4/details`. O upload foi feito pela interface do Chrome na sessão aberta pelo dono; sem nova credencial de API. As notas pt-BR descrevem as abas novas, oração anônima e melhorias de navegação. A tela Testar e lançar também mostrou "Você não tem alterações não publicadas" antes do novo upload; o estado das antigas mudanças da ficha não foi auditado em detalhe nesta retomada.

- **Data:** 15/11/2026.
- **Quem preencheu:** agente, no Chrome do dono (conta Apple "Rafael Gomes" e conta Google Play "Rafael Gomes", já logadas), a pedido do dono.
- **Fonte do conteúdo:** [`metadados.md`](metadados.md), [`declaracao-de-dados.md`](declaracao-de-dados.md) (versão 2, de 15/11/2026, no que foi preenchido; a versão 3, do app aberto, entra no envio do binário com a ADR 0007), [`revisao-apple.md`](revisao-apple.md), [`docs/privacidade/`](../privacidade/) e `docs/DECISOES.md` (D3, D27, D31, D33).
- **O que não foi feito, de propósito (primeira rodada, 15/11/2026):** nenhum build anexado, nada enviado para revisão, nada publicado, nenhuma versão criada no Google Play, nenhum contrato ou termo novo aceito, nenhuma senha digitada, nenhuma chave de API criada.
- **Segunda rodada no Google Play (15/11/2026, 16:50 a 17:25), a pedido e com autorização do dono:** gráficos da ficha, classificação IARC (termos da IARC aceitos com autorização do dono), lista de testadores e versão 1.0.0 (3) lançada no teste interno. Nada foi enviado para produção nem para teste fechado. Detalhes na seção 7.

## 1. Resumo

| Loja   | Seção                                     | Estado                         | Observação                                                                                                                                                    |
| ------ | ----------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Apple  | Criação do app                            | Preenchida                     | "Uni Jovem", iOS, pt-BR, `com.solerte.unijovem`, SKU `unijovem-ios`, acesso total. Apple ID 6835004481. Nome aceito sem conflito                              |
| Apple  | Informações do app                        | Preenchida                     | Subtítulo, categorias, direitos de conteúdo, classificação etária                                                                                             |
| Apple  | Preço e disponibilidade                   | Preenchida                     | Grátis (R$ 0,00, base Brasil), disponível só no Brasil                                                                                                        |
| Apple  | Privacidade do app                        | Preenchida, **falta publicar** | URL da política e os 10 tipos de dado salvos. O botão "Publish" da página não foi clicado (regra de não publicar)                                             |
| Apple  | Versão 1.0.0: textos e URLs               | Preenchida                     | Texto promocional, descrição, palavras-chave, suporte, marketing, direitos autorais, versão 1.0.0, liberação manual                                           |
| Apple  | Versão 1.0.0: informações para a revisão  | **Pendente (dono)**            | O App Store Connect só salva com nome, sobrenome, **telefone** e e-mail de contato. Sem o telefone, nada da seção ficou salvo; o texto pronto está na seção 5 |
| Apple  | Capturas de tela                          | Pendente                       | Ficam para depois do redesign                                                                                                                                 |
| Apple  | Build                                     | Pendente                       | Não anexado, por regra                                                                                                                                        |
| Google | Ficha principal (padrão, pt-BR)           | Preenchida (rascunho salvo)    | Nome, descrição curta, descrição completa                                                                                                                     |
| Google | Ícone 512, imagem de destaque, capturas   | Preenchida (15/11/2026)        | `arte/icone-play-512.png`, `arte/destaque-play-1024x500.png` e as capturas `capturas/final/play/01` a `08`, nessa ordem. Declaração de IA: "Não rotular"      |
| Google | Configurações da loja: categoria e tags   | Preenchida                     | Categoria Produtividade; tags Agenda, Eventos, Produtividade                                                                                                  |
| Google | Configurações da loja: dados de contato   | Preenchida                     | `contact@solerte.com.br` e `https://unijovem.solerte.com.br/`; telefone vazio                                                                                 |
| Google | Política de privacidade                   | Preenchida                     | `https://unijovem.solerte.com.br/privacidade`                                                                                                                 |
| Google | Anúncios                                  | Preenchida                     | Não tem anúncios                                                                                                                                              |
| Google | Detalhes do login (acesso ao app)         | Preenchida, com marcadores     | Usuário "[a definir]", senha vazia, instruções em inglês                                                                                                      |
| Google | Classificação de conteúdo (IARC)          | Concluída (15/11/2026, 17:08)  | Termos da IARC aceitos com autorização do dono. Resultado: ClassInd 12, ESRB Teen, PEGI e USK 12. Respostas na seção 7.2                                      |
| Google | Público-alvo e conteúdo                   | Preenchida                     | 16 a 17 e 18 ou mais                                                                                                                                          |
| Google | Segurança dos dados                       | Preenchida                     | 10 tipos, nenhum compartilhado                                                                                                                                |
| Google | ID de publicidade                         | Preenchida                     | Não usa                                                                                                                                                       |
| Google | Apps governamentais                       | Preenchida                     | Não                                                                                                                                                           |
| Google | Recursos financeiros                      | Preenchida                     | "Meu app não oferece recursos financeiros"                                                                                                                    |
| Google | Apps de saúde                             | Preenchida                     | "Meu app não tem recursos de saúde"                                                                                                                           |
| Google | Status de comerciante e Termos de Serviço | Preenchida (15/11/2026)        | Status de comerciante herdado da conta; Termos `https://unijovem.solerte.com.br/termos`, aceitos pelo Console                                                 |
| Google | Apps de notícias                          | Não apareceu                   | O Console não pediu essa declaração para este app em 15/11/2026                                                                                               |
| Google | Teste interno                             | **Ativo (15/11/2026, 17:21)**  | Versão 3 (1.0.0), `uni-jovem-1.0.0-3.aab`, notas "Primeira versão de teste". Testador: lista "Uni Jovem - dono" (só o dono). Nome temporário "(unreviewed)"   |
| Google | Assinatura de apps                        | Ativa (Play App Signing)       | SHA-256 da chave de assinatura do app na seção 7.3                                                                                                            |
| Google | Países, versão de produção                | Pendente                       | Não criada. Ao criar a versão de produção, escolher só o Brasil. Antes da produção, o Google exige teste fechado                                              |

## 2. Valores usados: classificação etária e público

### 2.1 Apple

Questionário (versão nova, sete etapas), respostas:

| Etapa                  | Item                                        | Resposta                                                         |
| ---------------------- | ------------------------------------------- | ---------------------------------------------------------------- |
| Recursos               | Controles parentais                         | Não                                                              |
| Recursos               | Verificação de idade (age assurance)        | Não                                                              |
| Recursos               | Acesso irrestrito à web                     | Não                                                              |
| Recursos               | Conteúdo gerado por usuários                | **Sim**                                                          |
| Recursos               | Redes sociais                               | Não                                                              |
| Recursos               | Redes sociais desligadas para menores de 13 | Não (o app não tem rede social nem usa a API Declared Age Range) |
| Recursos               | Mensagens e bate-papo                       | Não                                                              |
| Recursos               | Publicidade                                 | Não                                                              |
| Temas adultos          | Palavrões, terror, álcool, tabaco ou drogas | Nenhum                                                           |
| Médico ou bem-estar    | Informação médica ou de tratamento          | Nenhum                                                           |
| Médico ou bem-estar    | Temas de saúde ou bem-estar                 | Não                                                              |
| Sexualidade ou nudez   | Todos os itens                              | Nenhum                                                           |
| Violência              | Todos os itens, inclusive armas             | Nenhum                                                           |
| Atividades de sorte    | Jogos simulados, concursos                  | Nenhum                                                           |
| Atividades de sorte    | Jogos de azar, caixas de recompensa         | Não                                                              |
| Informações adicionais | Categoria e ajuste                          | **Ajustar para classificação mais alta: 16+**                    |
| Informações adicionais | URL de adequação de idade                   | `https://unijovem.solerte.com.br/termos`                         |

Resultado calculado pelas respostas: 4+. Resultado gravado depois do ajuste: **16+ em 173 países, A16 no Brasil, 15+ na Coreia do Sul**; em sistemas anteriores à versão 26, 17+ com exceções regionais.

Por que 16+: a própria tela da Apple diz que, se o app tem termos de uso com idade mínima, a classificação precisa acompanhar essa idade. Os termos e a política dizem 16 anos ou mais (D27, ECA Digital), e a API recusa menores de 16 (`apps/api/src/autenticacao/servico.ts#MENOR_DE_16`).

Direitos de conteúdo: "contém conteúdo de terceiros e tenho os direitos" (Bíblia Livre sob CC BY 4.0; fontes sob SIL OFL).

### 2.2 Google

- Público-alvo: **16 a 17** e **18 ou mais**. Nenhuma faixa abaixo de 16; a política para famílias não se aplica.
- Classificação IARC: concluída em 15/11/2026; respostas e resultado na seção 7.2.

## 3. Valores usados: privacidade

### 3.1 Apple: Privacidade do app

"Coletamos dados deste app": **sim**. Dez tipos, todos **vinculados à identidade**, todos só para **Funcionalidade do app**, nenhum usado para **rastreamento**:

Nome; Endereço de e-mail; Número de telefone; Informações confidenciais (crença religiosa); Fotos ou vídeos (foto de perfil e logotipo); Outro conteúdo do usuário; ID do usuário (inclui o identificador do Google ou da Apple); ID do dispositivo (token de push, IP truncado); Outros dados de uso; Outros tipos de dados (modelo do aparelho, faixa de idade, consentimentos).

URL da política: `https://unijovem.solerte.com.br/privacidade`. URL de escolhas de privacidade: vazia (opcional).

### 3.2 Google: Segurança dos dados

- Coleta ou compartilha dados obrigatórios: sim. Criptografados em trânsito: sim.
- Criação de conta: "Nome de usuário, senha e outras autenticações". OAuth não marcado, porque entrar com Google ou Apple não criava conta. **No envio do app aberto (ADR 0007):** marcar também OAuth e o tipo "Histórico de pesquisa no app" (opcional, efêmero), conforme [`declaracao-de-dados.md`](declaracao-de-dados.md), versão 3.
- Exclusão de conta: `https://unijovem.solerte.com.br/excluir-conta`. Exclusão de parte dos dados sem excluir a conta: sim, mesmo link.
- Tipos (todos coletados, nenhum compartilhado, nenhum efêmero):

| Tipo                                          | Obrigatório ou opcional | Finalidades                                                                      |
| --------------------------------------------- | ----------------------- | -------------------------------------------------------------------------------- |
| Nome                                          | Obrigatório             | Funcionalidade do app; Gerenciamento de contas                                   |
| Endereço de e-mail                            | Obrigatório             | Funcionalidade do app; Gerenciamento de contas; Segurança e prevenção de fraudes |
| IDs de usuários                               | Obrigatório             | Funcionalidade do app; Gerenciamento de contas                                   |
| Número de telefone                            | Opcional                | Funcionalidade do app                                                            |
| Posicionamento político ou crenças religiosas | Obrigatório             | Funcionalidade do app                                                            |
| Outras informações (faixa de idade)           | Obrigatório             | Funcionalidade do app; Segurança e prevenção de fraudes                          |
| Fotos                                         | Opcional                | Funcionalidade do app                                                            |
| Outro conteúdo gerado pelo usuário            | Opcional                | Funcionalidade do app                                                            |
| Outras ações                                  | Opcional                | Funcionalidade do app                                                            |
| Identificadores do dispositivo e outros IDs   | Obrigatório             | Funcionalidade do app; Gerenciamento de contas; Segurança e prevenção de fraudes |

A prévia do Console mostra "Os dados não são compartilhados com terceiros".

## 4. O que depende do dono

1. **Google, classificação de conteúdo:** feito em 15/11/2026 (seção 7.2).
2. **Apple, Privacidade do app:** clicar em "Publish" na página App Privacy depois de conferir os 10 tipos. As respostas já estão salvas.
3. **Apple, informações para a revisão:** informar telefone de contato (o App Store Connect exige), colar o contato (Rafael Gomes, `contact@solerte.com.br`), marcar "Sign-in required", preencher usuário e senha da conta demo de admin e colar as notas da seção 5 com as credenciais da conta de membro. Anexar o PNG do QR de check-in da comunidade demo.
4. **Credenciais da conta demo** (admin e membro): hoje "[a definir]" no Google; nada salvo na Apple. Gerar no roteiro da comunidade demo (T8 de [`revisao-apple.md`](revisao-apple.md)) e colar à mão; nunca no git.
5. **Produção no ar:** feito. Em 15/11/2026, às 18:32, `/`, `/privacidade`, `/termos` e `/excluir-conta` respondem 200 com o título certo (seção 7.4), e os Termos entraram em "Status de comerciante e Termos de Serviço".
6. **Capturas de tela, ícone 512 e imagem de destaque:** feito no Google Play em 15/11/2026 (seção 7.1).
7. **Build:** o AAB 1.0.0 (3) está no teste interno desde 15/11/2026, e a SHA-256 da chave de assinatura do Google Play está no `.env` de produção desde a mesma data (seção 7.3).
8. **Google, países:** ao criar a versão de produção, escolher só o Brasil (o App Store já está só no Brasil).

## 5. Notas ao revisor da Apple, prontas para colar

Versão de 15/11/2026, para o binário com o **app aberto** (ADR 0007): o revisor pode criar a própria conta, e a conta de demonstração continua, porque uma conta nova começa sem comunidade e a demo mostra o app cheio de dados. A versão anterior (entrada só por convite) está no histórico do git e vale só para um envio sem o app aberto.

Antes de colar, o dono confere no build final, tocando em cada caminho:

1. **Cadastro por e-mail:** se o envio de e-mail ainda estiver desligado em produção (PH-03), o cadastro por e-mail não aparece. Nesse caso, apague o trecho "or with e-mail and password (we send a 6-digit code to that address)".
2. **Google:** "Entrar com Google" está ligado em produção desde 22/11/2026 (4 IDs de cliente no servidor). Só cite o Google se ele estiver ligado no build enviado.
3. **Excluir conta criada com a Apple:** a conta criada só com a Apple não tem senha; a exclusão precisa confirmar entrando de novo com a Apple (`docs/privacidade/exclusao-de-conta.md`, seção 2.1). Se isso não estiver pronto, **não envie**: a diretriz 5.1.1(v) reprova.
4. **Credenciais:** troque os "[a definir]" à mão no App Store Connect; nunca no git.
5. **Nomes de aba e de botão:** "Criar conta", "Criar comunidade", "Tenho um código", "Procurar comunidade" e "Denunciar comunidade" são os nomes das telas em construção em 15/11/2026; ajuste ao texto final.

```
ABOUT THE APP
Uni Jovem helps church youth groups organize their weekly program and special events: schedules with timed steps, volunteer rosters, tasks, sign-ups, attendance check-in, prayer requests and announcements. The interface is in Brazilian Portuguese.

The app serves many independent youth groups ("communities"). Each community only sees its own data. Anyone aged 16 or older can create an account and then join a community with an invitation, with the community's code, or by sending a join request that the community's leaders approve. Any account with a confirmed e-mail can also create a community and becomes its admin, after accepting a community administrator agreement. New communities have limits until our team verifies them: at most 30 members and no public event sign-up page. Accounts are for people aged 16 or older, as stated in our terms of use, so the age rating is set to 16+.

YOU CAN CREATE YOUR OWN ACCOUNT
On the first screen, tap "Criar conta" (Create account) and use Sign in with Apple, or e-mail and password (we send a 6-digit code to that address). You will be asked for your age range and to accept the terms. A new account starts without any community: you can create one ("Criar comunidade", Create community) to see the admin tools of a new community, or use the demo accounts below to see a community already filled with data.

DEMO ACCOUNTS
We also keep an isolated demo community, "Comunidade Demonstração", filled with fictitious data.
1. Admin account (sees every feature): the credentials in the Sign-In fields above.
2. Member account (to see the member view, or to test account deletion): [a definir] / [a definir]
Neither account uses two-factor authentication. Please use the member account (or your own account) to test account deletion, so the admin account stays available for future reviews. If you delete the admin account, it is also fine: the community has a second admin.

HOW TO SIGN IN WITH A DEMO ACCOUNT
Open the app, tap "Entrar" (Sign in), type the e-mail and password, and tap "Entrar".

WHERE THINGS ARE (tab names in Portuguese)
- Início (Home): upcoming events, my rosters, announcements, verse of the day.
- Agenda (Calendar): "Calendário" (month and week) or "Lista" (all gatherings, with search and filters). Open "Sábado padrão" to see the program ("Roteiro"), who serves, tasks, checklists and attendance.
- Escalas (Rosters): my assignments (accept, "Não posso ir" / can't go, ask for a substitute) and availability; organizers also see who has not answered yet.
- Comunidade (Community): announcements, prayer requests, suggestions, content, reports (organizers), members, roles, invitations, join requests and the community code.
- Perfil (Profile): personal data, notification settings, security (two-factor authentication, connected devices), "Privacidade e dados" (privacy and data: export, blocked people, privacy policy, delete account), "Ajuda e sobre" (help, terms) and "Mais opções" (more options: offline use, join or create a community, report a community).
Without a community, the app shows "Tenho um código" (I have a code), "Procurar comunidade" (Find a community) and "Criar comunidade" (Create community).

ACCOUNT DELETION (Guideline 5.1.1(v))
Perfil > "Privacidade e dados" (Privacy and data) > "Excluir conta" (Delete account). Accounts with a password confirm with the password; accounts created with Sign in with Apple confirm by signing in with Apple again. The account and its personal data are deleted; the authorship of shared records becomes "Pessoa removida" (Removed person). The same can be requested on the web at https://unijovem.solerte.com.br/excluir-conta

CAMERA AND PHOTOS
The camera scans the attendance QR code at the event entrance: Agenda > "Lista" > "Sábado padrão" > "Check-in" > "Ler QR com a câmera" (Scan QR with the camera). Without the camera, attendance can also be marked by searching the person's name and tapping "Marcar presença". The camera and the photo library are also used, only when the user chooses, for an optional profile photo or the community logo.

OFFLINE BY DESIGN
On the event page, "Preparar para usar sem internet" downloads the program, roster and attendance list. With the device offline, attendance and live steps still work and are sent when the connection returns. Editing, invitations and administration require a connection on purpose.

USER-GENERATED CONTENT AND SAFETY (Guideline 1.2)
- Terms: every account accepts the terms of use before using the app, and every community admin accepts an administrator agreement covering data use, minimum age and moderation (https://unijovem.solerte.com.br/termos#administrador).
- Report content: prayer requests shared with others, suggestions and announcements have "Denunciar" (Report). Community admins review reports, can remove the content and can remove or deactivate members.
- Block: "Bloquear esta pessoa" (Block this person) hides that person's prayer requests and suggestions from the user.
- Report a community: "Denunciar comunidade" (Report community), from a search result or inside the community, goes to our team, never to the community.
- Our team verifies new communities, reviews community reports and can suspend or remove a community or an account.
- Community search shows only communities that chose to appear, by name and city, and never shows members or member counts. There are no direct messages, no public profiles and no feed.
- Prayer requests have three visibility levels chosen by the author: only me (default), prayer team, or the whole community.
- Contact: contact@solerte.com.br, also on the support page.

NO PURCHASES, NO ADS, NO TRACKING
The app has no in-app purchases, no advertising and no tracking.

The backend is our own server and is online during the review period. If anything does not work as described, please write to us through App Review and we will answer the same day.
```

**Em português, para conferência do dono:** o texto diz que qualquer pessoa com 16 anos ou mais cria conta e entra numa comunidade por convite, código ou pedido aprovado; que qualquer conta com e-mail confirmado cria comunidade e vira admin depois de aceitar o termo; que comunidade nova tem até 30 pessoas e não publica página aberta de evento até a verificação; que o revisor pode criar a própria conta (com a Apple ou, se o e-mail estiver ligado, por e-mail) ou usar as contas de demonstração; onde excluir a conta (com senha, ou entrando de novo com a Apple); e as ferramentas de segurança: termos aceitos, denúncia de conteúdo, bloqueio, denúncia de comunidade, verificação e suspensão pela equipe, busca sem pessoas e o contato.

## 6. Divergências encontradas e recomendações

1. **[`metadados.md`](metadados.md) na idade:** corrigido em 15/11/2026 (16+ na Apple pela idade mínima dos termos; público 16 a 17 e 18 ou mais no Google).
2. **ID de publicidade:** `com.google.android.gms.permission.AD_ID` já está em `apps/app/app.config.ts#blockedPermissions`; conferir o manifesto do AAB final.
3. **Câmera e foto de perfil (D33):** resolvido em 15/11/2026. Os textos de permissão da câmera e da galeria citam o QR de presença, a foto de perfil e o logotipo (TC-11.v2); a nota ao revisor deve mencionar a foto de perfil opcional.
4. **Google, Detalhes do login:** a opção "Permita que o Google use esses detalhes de login para testes em dispositivos do Google e de parceiros" ficou ligada (padrão do Console). Desligar se o dono não quiser testes automáticos mexendo na comunidade demo.
5. **Apple, disponibilidade em Mac com Apple Silicon e Vision Pro:** ficou o padrão do App Store Connect; não foi alterado.
6. **Apple, Acessibilidade do app (rótulos de acessibilidade):** seção opcional nova, não preenchida.

## 7. Google Play, segunda rodada (15/11/2026)

### 7.1 Ficha principal: gráficos

- Ícone: `arte/icone-play-512.png`. Recurso gráfico: `arte/destaque-play-1024x500.png`.
- Capturas de telefone, nesta ordem: `01-inicio`, `02-programacao`, `03-ao-vivo`, `04-escalas`, `05-presenca`, `06-novo-pedido`, `07-agenda`, `08-equipe` (`capturas/final/play/`). As capturas `09` e `10` ficaram de fora porque o limite é 8.
- Declaração de recursos de IA: "Não rotular recursos". A arte foi desenhada em código (commit `7e0b3c9`) e as capturas vêm do app.
- **Descrição completa:** trocada em 15/11/2026, a pedido do dono, pelo texto do app aberto de [`metadados.md`](metadados.md), seção 2.3 (2.569 caracteres). A descrição curta não mudou. A mudança ficou salva sem envio para revisão. Atenção: o AAB 1.0.0 (3) do teste interno é anterior ao app aberto (entrada só por convite); a ficha só fica pública com a versão de produção, que precisa ser o build do app aberto.

### 7.2 Classificação de conteúdo (IARC)

E-mail de contato: `contact@solerte.com.br`. Categoria: "Todos os Outros Tipos de Aplicações". Termos de Uso da IARC aceitos com autorização do dono. Enviada em 15/11/2026, 17:08.

| Pergunta                                                                 | Resposta | Motivo                                                                                        |
| ------------------------------------------------------------------------ | -------- | --------------------------------------------------------------------------------------------- |
| Conteúdo com classificação relevante dentro do pacote                    | Não      |                                                                                               |
| Usuários interagem ou trocam conteúdo                                    | Sim      | Pedidos de oração compartilhados, sugestões, avisos                                           |
| Conteúdo dos usuários é a principal fonte de conteúdo                    | Sim      | Programação, escalas, avisos e pedidos são escritos pelas pessoas da comunidade               |
| Compartilhamento público de nudez                                        | Não      | Imagens só de perfil e logotipo, visíveis só dentro da comunidade                             |
| Compartilhamento público de violência explícita real                     | Não      |                                                                                               |
| Bloquear usuários ou conteúdo                                            | Sim      | "Bloquear esta pessoa" (`funcionalidades/denuncias/TelaPessoasBloqueadas`)                    |
| Denunciar usuários ou conteúdo                                           | Sim      | "Denunciar" em pedidos, sugestões e avisos (`funcionalidades/denuncias/BotaoDenunciar`)       |
| Moderação de conversas por chat                                          | Não      | O app não tem chat                                                                            |
| Interações limitadas a amigos convidados                                 | Sim      | A interação só acontece dentro da comunidade, que admite por convite, código ou pedido aceito |
| Destaca conteúdo de fora do pacote (catálogos, notícias, conteúdo de IA) | Não      | O versículo do dia é texto curto escolhido pelo app, não um catálogo                          |
| Promove produtos ou atividades com restrição de idade                    | Não      |                                                                                               |
| Compartilha a localização exata com outros usuários                      | Não      | O app não lê localização                                                                      |
| Compras de itens digitais                                                | Não      |                                                                                               |
| Recompensas em dinheiro, cripto ou equivalentes                          | Não      |                                                                                               |
| Navegador ou buscador                                                    | Não      |                                                                                               |
| Principalmente notícia ou produto educativo                              | Não      |                                                                                               |

**Resultado:** ClassInd **12 anos** (descritor "Linguagem Imprópria", elemento interativo "Usuários Interagem"), ESRB Teen, PEGI "Supervisão adulta", USK 12. O [`metadados.md`](metadados.md), seção 5.2, esperava Livre. A diferença vem de "conteúdo dos usuários é a principal fonte", que é a resposta verdadeira. Como o app já exige 16 anos (D27), a classificação 12 não conflita com a idade mínima.

### 7.3 Teste interno e assinatura

- **Testadores:** lista de e-mails nova "Uni Jovem - dono", só com o e-mail do dono. As listas "Casal" e "Meus chegados", de outros apps da conta, não foram marcadas.
- **Versão:** `uni-jovem-1.0.0-3.aab` (código de versão 3, nome 1.0.0, API 24 ou superior, SDK de destino 36), notas pt-BR "Primeira versão de teste". Lançada em 15/11/2026, 17:21, status "Disponível para testadores internos", "Não revisado". Até a revisão, o app aparece para o testador como "com.solerte.unijovem (unreviewed)". O link de participação está em Teste interno > Testadores > "Copiar link".
- **Como o AAB subiu:** a extensão do Chrome envia no máximo cerca de 10 MB por vez, e o AAB tem 113 MB. Um servidor local temporário em `127.0.0.1` entregou o arquivo à página do Console, que o colocou no campo de envio. O servidor foi desligado em seguida.
- **SHA-256 da chave de assinatura do app** (Play App Signing, gerada pelo Google; é a que assina o app instalado pela loja):

  `E3:99:6F:07:5D:EC:1A:DF:84:4A:AF:54:00:A3:09:1B:08:C5:92:7C:12:99:41:40:4F:2B:4D:B5:34:89:98:4F`

  Fonte: Console > Proteger com o Google Play > Assinatura de apps, snippet "JSON do protocolo Digital Asset Links". É diferente da SHA-256 da chave de upload (`55:93:38:...:CB:47`), que já estava no `.env` de produção. **Feito em 15/11/2026:** a SHA-256 do Google Play entrou em `ANDROID_SHA256_IMPRESSOES` no `.env` de produção (no Mac, só essa linha editada, cópia anterior em `.env.antes-impressao-play-20261115`, permissão 600 mantida), e a API e as tarefas foram recriadas com `docker compose up -d --no-deps --force-recreate api tarefas`. Evidência: `/api/saude` responde 200, os contêineres ficam `healthy`, e `https://unijovem.solerte.com.br/.well-known/assetlinks.json` lista as duas impressões (upload e Google Play).

### 7.4 "Página não encontrada" na visão geral da publicação (15/11/2026, noite)

Ao pedir o envio para revisão, o Console listou 3 problemas: política de privacidade, exclusão de conta e exclusão de dados com "Página não encontrada". As URLs cadastradas estavam certas (`/privacidade` e `/excluir-conta`). Às 18:32 as páginas respondiam 200 com o título certo, de dentro e de fora do Brasil, com HEAD, HTTP/1.0 e agentes do Google. Mesmo assim, a checagem rápida refeita depois de regravar as mesmas URLs voltou com os 3 problemas: o Google usava uma cópia guardada de antes do domínio público responder (PH-04).

O que resolveu foi cadastrar uma URL que o Google ainda não conhecia, que aponta para a mesma página:

- Política de Privacidade: `https://unijovem.solerte.com.br/privacidade?origem=play`.
- Segurança dos dados, exclusão de conta e exclusão de dados: `https://unijovem.solerte.com.br/excluir-conta?origem=play`.

Com isso, a checagem rápida passou ("As mudanças podem ser enviadas para revisão"). O parâmetro `origem` é ignorado pela API. Pode voltar à URL sem parâmetro mais tarde, quando o Google tiver visitado a página de novo.

**Envio para revisão das 9 mudanças: pendente do dono.** A trava de segurança do agente bloqueou o clique em "Enviar 9 mudanças para revisão"; o dono clica em Visão geral da publicação.

A variante com barra final (`/privacidade/`, `/excluir-conta/`, `/termos/`) responde 404. Não está cadastrada em lugar nenhum, mas fica registrada caso alguém digite assim.

### 7.5 Builds e servidores (15/11/2026, noite, e 16/11/2026)

- **Produção:** app aberto implantado em 15/11/2026, com a migração 0022, a pedido do dono ("SIM"). A 0023 (convocação) está **só na homologação**: a trava do agente barrou a implantação na produção em 16/11/2026. Falta o dono rodar `UJ_CONFIRMO_PRODUCAO=sim bash infra/prod/implantar.sh`.
- **TestFlight:** 1.0.0 (2), do commit `876fdcc` (app aberto), enviado em 15/11/2026 às 23:04 (entrega `f084cb98-24e4-4d6c-b1c7-922e30bb2e18`), com "Entrar com a Apple" assinado. O grupo interno "Equipe Uni Jovem" recebe todos os builds.
- **Google Play, teste interno:** 1.0.0 (4), do EAS `160c5226`, publicado em 15/11/2026 às 23:35, com as notas "Nova versão de teste...".
- **Login:** a produção aceita Apple (padrão `com.solerte.unijovem`); Google está ligado desde 22/11/2026 (4 IDs de cliente no servidor, provado em `docs/qa/v3/verificacao-convite-login-push.md`) e o e-mail está desligado (`EMAIL_MODO=desligado`, PH-03). No Android, o cadastro de quem não tem conta passa pelo Google.
- **Builds com a convocação (commit `ba85cef`):** iOS 1.0.0 (3) no TestFlight em 16/11/2026 às 00:45 (entrega `bda36734-0efc-4b6e-80af-cd462326e236`) e Android 1.0.0 (5) no teste interno às 00:50 (EAS `72859858`). Os dois têm o seletor de data e hora em folha no iPhone, o aceite do Termo do Administrador corrigido e a convocação. O aviso de recusa e a ordem do Início dependem da 0023 na produção.

### 7.6 Builds de 22/11/2026 (commit `14debdd`)

- **Produção:** implantada em 22/11/2026 (00:01, com backup `diario-2026-11-22.dump`), com as migrações 0026 (cadastro sem confirmação de e-mail) e 0027 (repertório e cifra). Saúde 200; rotas novas respondem 401 sem sessão. `GOOGLE_CLIENT_IDS` com os 4 clientes (iOS, Web e Android assinatura e upload).
- **TestFlight:** 1.0.0 (7), entrega `b0b6d818-b4a0-45cc-a9c4-ad8026591dc2`, processado (`VALID`). Traz o login novo, o Início novo, a simplificação e o modo músico.
- **Android 1.0.0 (11):** compilado localmente, assinado com a chave de upload (SHA-256 do certificado `55:93:38:...:CB:47` conferido), em `tmp/uni-jovem-1.0.0-11.aab`. **Não está no Play:** o Chrome bloqueia o acesso da página do Console à rede local, então o envio fica com o dono (arrastar o arquivo em Teste interno > Criar nova versão, ou liberar "Acesso à rede local" para o Play Console). O teste interno segue na versão 8, com um rascunho vazio.
- **Clientes do Google (PH-14):** criados em 21/11/2026 (Web de produção, Android assinatura e Android upload); tela de consentimento publicada.

### 7.7 Build Android de 22/11/2026 (commit `d73220d`, app v3 Direção A)

- **Android 1.0.0 (13):** compilado localmente em 22/11/2026 (`BUILD SUCCESSFUL in 4m 36s`, Gradle `:app:bundleRelease`, Java 21 do Android Studio, sem custo de nuvem), a partir do commit `d73220d` (app v3 Direção A, ondas 1 e 2 mais as pendências de QA), com a fonte copiada de `git archive HEAD` para `C:/ujb` e o ambiente nativo já gerado (sem mudança de `app.config.ts`, `package.json` nem de assets desde o (11)). Variante de produção, API `https://unijovem.solerte.com.br`.
- **Arquivo:** `tmp/uni-jovem-1.0.0-13.aab`, 112.961.137 bytes, SHA-256 `b99565a4cb8df49dd0a89254797b86eba37fa2a0a8f392e82ab95d5b7248a9c2`.
- **Conferências:** `jarsigner -verify` devolve `jar verified`; certificado SHA-256 `55:93:38:FC:BF:34:77:2A:7B:D4:D7:57:95:68:63:DF:EF:29:5F:A1:DC:D7:55:78:42:D1:F8:B7:DB:C0:CB:47`, igual ao da chave de upload; manifesto do módulo base com `com.solerte.unijovem`, versão 1.0.0, código 13. Daemons do Gradle encerrados ao fim.
- **Não enviado ao Play:** o envio ao teste interno continua com o dono (arrastar o arquivo em Teste interno > Criar nova versão). Nenhum envio ao Play foi feito nesta etapa. A conferência no aparelho Android continua pendente.

### 7.8 Build Android de 22/11/2026 (commit `d18f290`, app v3 com simplificação e PDF por música)

- **Android 1.0.0 (14):** compilado localmente em 22/11/2026 (`BUILD SUCCESSFUL in 22m 19s`, Gradle `:app:bundleRelease`, Java 21 do Android Studio, CMake 3.31.1 e Ninja em `C:/ujcmake`, sem custo de nuvem), a partir do commit `d18f290`. Variante de produção, API `https://unijovem.solerte.com.br`, clientes do Google de produção (os mesmos do perfil `producao` do `eas.json`).
- **O que mudou desde o (13):** o código do app (E24 e E25: convocar sem bloqueio indevido, repertório e banda visíveis a todos, faixa do Início coerente, "Quem vai", Desfazer confiável, Início de uma ação, passada do vovô e PDF por música, D73 a D76) e **uma dependência nativa nova, `expo-document-picker`** (`apps/app/package.json` e `package-lock.json`). Por isso, ao contrário do (13), a fonte foi recopiada de `git archive HEAD` para `C:/ujb`, `npm ci` foi refeito e o ambiente nativo foi regenerado com `npx expo prebuild --platform android --clean` (o build levou 22 min porque o Gradle recompilou as quatro arquiteturas nativas do zero).
- **Arquivo:** `tmp/uni-jovem-1.0.0-14.aab`, 113.009.875 bytes, SHA-256 `808395d93cbad8a93ce307091576e88763e227cb201e79fe51e44d3f7cd9eb1e`.
- **Conferências:** `jarsigner -verify` devolve `jar verified`; certificado SHA-256 `55:93:38:FC:BF:34:77:2A:7B:D4:D7:57:95:68:63:DF:EF:29:5F:A1:DC:D7:55:78:42:D1:F8:B7:DB:C0:CB:47`, igual ao da chave de upload; manifesto mesclado com `com.solerte.unijovem`, versão 1.0.0, código 14 (SDK mínimo 24, alvo 36). As classes do `expo-document-picker` estão no `classes.dex`.
- **Permissões:** a lista do manifesto do módulo base é idêntica à do (13). Nenhuma das bloqueadas pelo projeto entrou (`RECORD_AUDIO`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW`, `AD_ID`, `USE_EXACT_ALARM`, `SCHEDULE_EXACT_ALARM`). O seletor de documentos usa o seletor do sistema e não pede permissão de armazenamento.
- **Não enviado ao Play:** o envio ao teste interno continua com o dono (arrastar o arquivo em Teste interno > Criar nova versão). Nenhum envio ao Play foi feito nesta etapa. A conferência no aparelho Android continua pendente (o seletor de arquivos do PDF por música só foi provado em teste, não no aparelho). Daemons do Gradle encerrados ao fim.

### 7.9 Build Android de 22/11/2026 (commit `55d8ed2`, com Firebase para push)

- **Android 1.0.0 (15):** compilado localmente em 22/11/2026 (`BUILD SUCCESSFUL in 14m 26s`, Gradle `:app:bundleRelease`, Java 21 do Android Studio, CMake 3.31.1 e Ninja em `C:/ujcmake`, sem custo de nuvem), a partir do commit `55d8ed2` (E26 a E28). Variante de produção, API `https://unijovem.solerte.com.br`, clientes do Google de produção (os mesmos do perfil `producao` do `eas.json`).
- **O que mudou desde o (14):** o app agora usa o Firebase para push no Android. O `google-services.json` (fora do git, só na máquina de build) foi copiado para `C:/ujb/apps/app/credentials/android/` e o build rodou com `UJ_COM_FIREBASE=sim` (o `app.config.ts` só inclui `googleServicesFile` na variante de produção com essa variável). Entraram também o canal de notificação `avisos` do `expo-notifications` e o código das etapas E26 a E28. O `package-lock.json` não mudou desde o (14), então não houve `npm ci`; a fonte foi recopiada de `git archive HEAD` para `C:/ujb` (com `src` do app e `src/test` dos pacotes limpos antes) e o ambiente nativo foi regenerado com `npx expo prebuild --platform android --clean`.
- **Arquivo:** `tmp/uni-jovem-1.0.0-15.aab`, 113.050.604 bytes, SHA-256 `7acd0e118c32871d23ef4c103776db2379a5ede5bd650b1564c9bd216bde4302`.
- **Conferências:** `jarsigner -verify` devolve `jar verified`; certificado SHA-256 `55:93:38:FC:BF:34:77:2A:7B:D4:D7:57:95:68:63:DF:EF:29:5F:A1:DC:D7:55:78:42:D1:F8:B7:DB:C0:CB:47`, igual ao da chave de upload; manifesto mesclado com `com.solerte.unijovem`, versão 1.0.0, código 15 (SDK mínimo 24, alvo 36).
- **Firebase:** a tarefa `:app:processReleaseGoogleServices` rodou; o `resources.pb` do módulo base traz `google_app_id`, `gcm_defaultSenderId`, `project_id` e `google_api_key` (valores não registrados aqui); o `classes.dex` contém `FirebaseMessagingService`; o manifesto ganhou o `meta-data` `com.google.firebase.messaging.default_notification_channel_id` com `avisos`.
- **Permissões:** a lista do manifesto do módulo base é idêntica à do (14) (32 entradas, nenhuma a mais nem a menos). Nenhuma das bloqueadas pelo projeto entrou (`RECORD_AUDIO`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `SYSTEM_ALERT_WINDOW`, `AD_ID`, `USE_EXACT_ALARM`, `SCHEDULE_EXACT_ALARM`). A única diferença de manifesto em relação ao (14) é o canal `avisos`.
- **Não enviado ao Play:** o envio ao teste interno continua com o dono (arrastar o arquivo em Teste interno > Criar nova versão). Nenhum envio ao Play foi feito nesta etapa. A conferência de push no aparelho Android continua pendente (o token FCM e o recebimento da notificação só serão provados num aparelho real). Daemons do Gradle encerrados ao fim.

### 7.10 iOS 1.0.0 (12) no TestFlight e API de produção (22/11/2026)

- **API em produção:** implantada em 22/11/2026 com `implantar.sh` (aprovação do dono no chat). A migração `0031_links_da_musica.sql` foi aplicada (1 nova, 30 já existentes) e a coluna `links` de `uj.musicas` existe. As rotas novas (`eventos/em-lote`, `repertorio/nova-musica`, `momento.doDia` em `GET /inicio`, limpar encontros, excluir comunidade e PDF por música) vão no mesmo pacote. `api` saudável (`/api/saude` 200) e `tarefas` ativo, sem erro no log. O contêiner `tarefas` travou na troca (`removal already in progress`) e foi recriado com `docker rm -f` e `compose up --force-recreate`.
- **iOS 1.0.0 (12):** archive sem assinatura no Mac mini (CFBundleVersion 12, mesmo commit `432392b`), assinado com o chaveiro de build e enviado pelo `altool`: `UPLOAD SUCCEEDED` (Delivery UUID `31ebcdc4-c362-46ce-8a21-11ee089e0ac0`, 18.378.677 bytes). O App Store Connect marcou o build como `VALID` e o grupo interno "Equipe Uni Jovem" tem acesso a todos os builds. Aviso 90725 da Apple: a partir de abril de 2027 o upload exigirá o SDK do iOS 27 (hoje 26.5); não bloqueia agora.
- **Pendente:** conferir no iPhone a folha de Comunidades, o PDF, os links e o push (PH-16).

### 7.11 Build Android 1.0.0 (16) e archive iOS 13 de 22/11/2026 (commit `f6d03eb`, E31)

- **Android 1.0.0 (16):** compilado localmente (`BUILD SUCCESSFUL in 7m 32s`, `:app:bundleRelease`, mesma receita do (15), com Firebase). Sem mudança nativa desde o (15) (`package.json`, `app.config.ts` e assets idênticos), então só o JS foi recompilado. Arquivo `tmp/uni-jovem-1.0.0-16.aab`, 113.055.489 bytes, SHA-256 `68771a8285a2e8c2af51c103a958694d1d0f0d2673b7678a843186d41243ed26`.
- **Conferências:** `jarsigner -verify` devolve `jar verified`; certificado SHA-256 `55:93:38:FC:...:C0:CB:47`, igual ao da chave de upload; 32 permissões, nenhuma das bloqueadas; pacote `com.solerte.unijovem`, canal `avisos` e `FirebaseMessagingService` presentes. O código de versão 16 vem do script de assinatura do Gradle; não foi relido do manifesto do pacote.
- **iOS 13:** archive sem assinatura gerado no Mac mini (CFBundleVersion 13), assinado com o chaveiro de build e enviado pelo `altool` após o "sim" do dono no chat: `UPLOAD SUCCEEDED` (Delivery UUID `8ec1644d-8744-465c-8de2-4a12615af91c`, 18.384.684 bytes). O App Store Connect marcou o build como `VALID`; o grupo interno "Equipe Uni Jovem" recebe todos os builds. Mesmo aviso 90725 do SDK (sem bloqueio agora).
- **API em produção (22/11/2026, segunda implantação):** `implantar.sh` com o "sim" do dono. Migrações: 0 novas, 31 já aplicadas. O contêiner `tarefas` travou de novo na troca e foi recriado (`docker rm -f` e `compose up --force-recreate api tarefas`). `/api/saude` devolve `ok` em `producao` e a rota nova `POST .../eventos/:id/etapas/modelo` responde 401 sem login (existe; antes seria 404).
- **O que muda no app:** publicar na hora, roteiro que nasce vazio com modelos, cifra que transpõe e acordes em âmbar, hierarquia de texto e Desfazer de 5 s (D81 a D83).
- **Não enviado ao Play:** o envio é do dono (Teste interno > Criar nova versão).

### 7.12 Build Android 1.0.0 (17) e iOS 14 de 23/11/2026 (commit `b9608b4`, E35)

- **O que muda no app (D84 e E35):** "Marcar o próximo encontro" começa do zero, o cartão do Início tem chamada visível, "Editar" vira a seção "Dados do encontro" dentro do encontro, ícones que não quebram com fonte grande no Android, data curta e Data/Hora empilhadas com fonte a partir de 150%, e a barra Publicar fora da edição. Sem mudança nativa, de API ou de migração (nada a implantar no servidor).
- **iOS 14:** archive sem assinatura no Mac mini (CFBundleVersion 14, commit `b9608b4`), assinado com o chaveiro de build e enviado pelo `altool` após o "sim" do dono no chat (23/11/2026): `UPLOAD SUCCEEDED` (Delivery UUID `b5c582b0-302e-4a17-91b5-46360100b671`, 18.392.501 bytes). O App Store Connect marcou o build 14 como `VALID`; o grupo interno "Equipe Uni Jovem" recebe todos os builds. Mesmo aviso 90725 do SDK (sem bloqueio agora). Não foi enviado à revisão da Apple.
- **Android 1.0.0 (17):** compilado localmente (`BUILD SUCCESSFUL`, `:app:bundleRelease`, Java 21 do Android Studio, Firebase ligado, assinado pelo init de assinatura com a chave de upload). Arquivo `tmp/uni-jovem-1.0.0-17.aab`, 113.062.496 bytes, SHA-256 `03c7d5e3b440fbeb3aa26b51c274e45ccb20ba6d115051b98816bf79ff8fe723`. Fonte de `C:/ujb/apps/app/src` idêntica à do commit (`diff -rq` sem diferenças).
- **Conferências do AAB 17:** `jarsigner -verify` devolve `jar verified`; certificado SHA-256 `55:93:38:FC:...:C0:CB:47`, igual ao da chave de upload; o pacote JS embutido tem a API `https://unijovem.solerte.com.br` e nenhum `10.0.2.2` nem endereço de homologação; o manifesto não tem `usesCleartextTraffic`. O código de versão 17 vem do init de assinatura do Gradle; não foi relido do manifesto do pacote.
- **Armadilha achada nesta rodada (não repetir):** antes do build de loja, `C:/ujb` tinha sido usado para um APK de teste do emulador (API em `http://10.0.2.2:8090`, `usesCleartextTraffic` ligado no manifesto). O Gradle reaproveitou o pacote JS antigo (`app/build/generated/assets/react/release`), e o primeiro AAB "17" saiu com o endereço do emulador. Foi apagado e refeito; antes de aceitar um AAB, conferir o endereço da API dentro do `index.android.bundle`.
- **Não enviado ao Play:** o envio é do dono (Teste interno > Criar nova versão com o arquivo acima).

### 7.13 Capturas refeitas e correção do estado da Apple (23/11/2026)

- **Correção importante:** as seções acima dizem "nada enviado para revisão" na Apple. Isso deixou de ser verdade. Lido pela API do App Store Connect em 23/11/2026 (somente leitura): a versão 1.0.0 (id `a672d0a1-c28f-4450-9154-3a3fccdc2837`) está em `PENDING_DEVELOPER_RELEASE`, isto é, aprovada pela Apple e aguardando a liberação manual (`releaseType` MANUAL). O envio à revisão (`reviewSubmissions`) consta como `COMPLETE`, submetido em 16/11/2026 às 14:30 UTC. O build anexado é o **1** (enviado em 15/11/2026, `VALID`), anterior ao redesign Direção A. Nenhum registro deste envio foi feito nos docs na época: ficou sem evidência local.
- **Consequência:** liberar essa versão publicaria o app antigo. O build 14, que está no TestFlight, não pode ser anexado a uma versão já aprovada. Para publicar o app atual é preciso uma nova versão (1.0.1) com o build novo e uma nova revisão. Decisão do dono: PH-18 em `docs/PENDENCIAS-HUMANAS.md`.
- **Capturas das lojas refeitas** com o app atual (Direção A), nos três tamanhos: `docs/lojas/capturas/final/apple-6.3` (1206 x 2622), `apple-6.9` (1320 x 2868) e `play` (1080 x 1920), 10 telas cada, dados fictícios da comunidade "Jovens Esperança". As anteriores (15/11/2026) eram do app antigo. Roteiro `scripts/lojas/capturas.ts` atualizado para a Agenda em lista, o "Quando?" da cópia, "Publicar e avisar" sem diálogo, o ao vivo novo e o aceite do Termo do Administrador na base recém-criada.
- **Google Play:** as 8 capturas novas (`capturas/final/play/01` a `08`, nessa ordem) substituíram as antigas no rascunho da ficha principal (Páginas de detalhes do app, padrão pt-BR), salvas como rascunho em 23/11/2026 ("Suas alterações foram salvas"). O Console mostra "Mudanças que ainda não foram enviadas para revisão": nada foi enviado nem publicado, e a ficha só vai ao ar com o seu "sim".
- **Apple:** a versão aprovada não aceita troca de capturas. Os JPEGs em `capturas/final/apple-6.3` e `apple-6.9` ficam prontos para a versão 1.0.1 (`infra/prod/asc/prints.mjs`, depois de criar essa versão).

### 7.14 API com a 0032, iOS 15 e Android 18 de 29/11/2026 (commit `7e41de1`, E41)

- **Autorização:** "sim" do dono no chat em 29/11/2026, para implantar a API e gerar os builds novos. Nada foi enviado à revisão nem publicado.
- **API em produção:** backup `backups/diario-2026-11-29.dump` (844 KB) antes; `implantar.sh` aplicou a migração `0032_interesses.sql` (1 nova, 31 já aplicadas). `api` saudável, `tarefas` ativo, sem erro no log; `/api/saude` devolve `ok` em `producao`; `GET .../interesses/meus` e `GET .../interesses` respondem 401 sem login (existem).
- **Web interna (`/app`) não republicada:** o `publicar-web.sh` foi barrado pela permissão do ambiente; a web de produção segue com o app anterior até o dono rodar `UJ_CONFIRMO_PRODUCAO=sim bash infra/prod/publicar-web.sh`.
- **iOS 1.0.0 (15):** fonte limpa do commit no Mac, archive sem assinatura (CFBundleVersion 15), assinado com o chaveiro de build e enviado pelo `altool`: `UPLOAD SUCCEEDED` (Delivery UUID `d8a185ce-cfa8-440e-a9ea-a6b3ba354dc5`, 18.407.800 bytes). O App Store Connect marcou o build 15 como `VALID`; o grupo interno "Equipe Uni Jovem" recebe todos os builds. O `main.jsbundle` tem a API `https://unijovem.solerte.com.br`, as telas novas ("Sua semana", "Tenho interesse", "Quem quer ajudar", rota `interesses/meus`) e nenhum `10.0.2.2`. Mesmo aviso 90725 do SDK.
- **Android 1.0.0 (18):** sem mudança nativa desde o (17), só o JS (fonte de `C:/ujb/apps/app/src` idêntica à do commit, caches do bundle apagados antes). `BUILD SUCCESSFUL in 5m 43s`. Arquivo `tmp/uni-jovem-1.0.0-18.aab`, 113.076.480 bytes, SHA-256 `b9a029963c4ecf7f665cff6e9a7c2a0ea490bc1d98171df23294431c493f9a08`. `jarsigner -verify`: `jar verified`; certificado SHA-256 `55:93:38:FC:...:C0:CB:47` (chave de upload); `index.android.bundle` com a API de produção e as telas novas, sem `10.0.2.2` (o único `localhost:8081` é o padrão de biblioteca, igual ao do 17); manifesto sem `usesCleartextTraffic`.
- **Apple, PH-18:** lido pela API em 29/11/2026: a 1.0.0 continua `PENDING_DEVELOPER_RELEASE` com o build 1. Com uma versão nesse estado a Apple não deixa criar a 1.0.1, então a versão nova não foi criada. O caminho depende do dono (ver PH-18).
- **Não enviado ao Play:** o envio do AAB 18 é do dono (Teste interno > Criar nova versão).

### 7.15 API com a 0033, iOS 16 e Android 19 de 29/11/2026 (commit `be2a77c`, E43)

- **Autorização:** "sim" do dono no chat em 29/11/2026 ("Implantar e gerar builds sim"). Nada foi enviado à revisão nem publicado.
- **API em produção:** backup `backups/diario-2026-11-29.dump` (852 KB) antes; `implantar.sh` aplicou `0033_acompanhamento_e_autoconvocacao.sql` (1 nova, 32 já aplicadas). `/api/saude` devolve `ok` em `producao`; `GET .../sync/ponto` e `POST .../interesses/limpar` respondem 401 sem login (existem); `api` e `tarefas` de pé.
- **iOS 1.0.0 (16):** fonte limpa do commit no Mac, archive sem assinatura (CFBundleVersion 16), assinado e enviado pelo `altool`: `UPLOAD SUCCEEDED` (Delivery UUID `8573211e-739e-4038-9a14-d6c695151ec8`, 18.425.322 bytes); App Store Connect marcou o build 16 como `VALID`. O `main.jsbundle` tem a API de produção, a rota `/ponto` da atualização automática, "Ligar os avisos", "Chamar no WhatsApp" e "Colocar meu WhatsApp", e nenhum `10.0.2.2`.
- **Android 1.0.0 (19):** sem mudança nativa desde o (17), só o JS (fonte idêntica à do commit, caches do bundle apagados antes). `BUILD SUCCESSFUL in 6m 27s`. Arquivo `tmp/uni-jovem-1.0.0-19.aab`, 113.093.021 bytes, SHA-256 `b25b59f0a2e187ae6ae004cfc8ec538df81521829312cdd38bfa40dd34b64ba7`; `jar verified`; certificado `55:93:38:FC:...:C0:CB:47` (chave de upload); API de produção e telas novas no `index.android.bundle`, sem `10.0.2.2`; manifesto sem `usesCleartextTraffic`.
- **Web interna `/app`:** continua sem republicar (o `publicar-web.sh` foi barrado pela permissão do ambiente em 29/11/2026).
- **Não enviado ao Play:** o envio do AAB 19 é do dono (Teste interno > Criar nova versão).

### 7.16 API com a 0034 e a 0035, iOS 17 e Android 20 de 29/11/2026 (commit `c856aac`, F22-E02)

- **Autorização:** "sim" do dono no chat em 29/11/2026 ("sim filho", em resposta ao pedido de implantar a 0034 e a 0035 e gerar o iOS 17 e o Android 20). Nada foi enviado à revisão nem publicado.
- **API em produção:** backup `backups/diario-2026-11-29.dump` (864 KB) antes; `implantar.sh` aplicou `0034_ministerios.sql` e `0035_correcoes_dos_ministerios.sql` (conferidas em `public.migracoes_aplicadas`). `/api/saude` devolve `ok` em `producao`; `GET .../ministerios` responde 401 sem login (existe); `api` saudável e `tarefas` de pé.
- **iOS 1.0.0 (17):** fonte limpa do commit no Mac, archive (CFBundleVersion 17), assinado e enviado pelo `altool`: `UPLOAD SUCCEEDED` (Delivery UUID `1e410f00-ecc4-48c5-913f-2b77d886a2b7`, 18.466.350 bytes); App Store Connect marcou o build 17 como `VALID`. O `main.jsbundle` tem a API de produção e as rotas dos Ministérios, sem `10.0.2.2`; o único `localhost:3000` é o valor padrão do `head` do expo-router, não a API. Aviso da Apple: a partir de abril de 2027, só com o SDK do iOS 27.
- **Android 1.0.0 (20):** só o JS mudou desde o (19) (fonte idêntica à do commit, caches do bundle apagados antes). `BUILD SUCCESSFUL in 6m 9s`. Arquivo `tmp/uni-jovem-1.0.0-20.aab`, 113.124.120 bytes, SHA-256 `975ab32795216c120c055c3f97279b7b39b87677d84c5fabcf93a18b1dbffd16`; `jar verified`; certificado `55:93:38:FC:...` (chave de upload); API de produção e rotas dos Ministérios no `index.android.bundle`, sem `10.0.2.2`; manifesto sem `usesCleartextTraffic`.
- **Atenção:** estes dois builds são do commit `c856aac`, anterior às correções das pontas dos Ministérios (D92, migrações 0036 e 0037). As correções precisam de implantação e builds novos (iOS 18, Android 21), com um "sim" novo do dono.
- **Não enviado ao Play:** o envio do AAB 20 é do dono (Teste interno > Criar nova versão).

### 7.17 API com a 0036, a 0037 e a 0038, iOS 18 e Android 21 de 30/11/2026 (commit `536f2d0`, F22-E05)

- **Autorização:** "sim" do dono no chat em 30/11/2026 ("sim filho", em resposta ao pedido de fazer o backup, implantar a API com as migrações 0036 a 0038, gerar o iOS 18 para o TestFlight interno e o Android 21). Nada foi enviado à revisão nem publicado.
- **API em produção:** backup `backups/diario-2026-11-30.dump` (904 KB) antes; `implantar.sh` aplicou `0036_ministerio_da_repeticao.sql`, `0037_pontas_dos_ministerios.sql` e `0038_revisao_dos_ministerios.sql` (conferidas em `public.migracoes_aplicadas`). `/api/saude` devolve `ok` em `producao`; `api` saudável, sem reinício e sem linha de erro no log depois da subida; `tarefas` de pé.
- **iOS 1.0.0 (18):** fonte limpa do commit no Mac, archive (CFBundleVersion 18), assinado e enviado pelo `altool`: `UPLOAD SUCCEEDED` (Delivery UUID `6f0a3b1c-6489-4d64-b4db-61ae79b13931`, 18.496.693 bytes); App Store Connect marcou o build 18 como `VALID`. O `main.jsbundle` do `.ipa` tem a API de produção e as telas da revisão final, sem `10.0.2.2`. Aviso da Apple: a partir de abril de 2027, só com o SDK do iOS 27.
- **Android 1.0.0 (21):** só o JS mudou desde o (20) (dependências iguais; fonte do commit em `C:/ujb`, caches do bundle apagados antes). `BUILD SUCCESSFUL in 6m 21s`. Arquivo `tmp/uni-jovem-1.0.0-21.aab`, 113.149.615 bytes, SHA-256 `9675cf22df4ea079fcba5aeb213d602e009034df010d3ac895ba0c4d5c42efac`; `jar verified`; certificado `55:93:38:FC:...` (chave de upload); API de produção, "Os avisos estão desligados", "Avisar os líderes de novo" e "Desativados, guardados aqui" no `index.android.bundle`, sem `10.0.2.2` (o único `localhost:8081` é texto de desenvolvimento do expo-router). versionCode 21 pelo script de assinatura.
- **Não enviado ao Play:** o envio do AAB 21 é do dono (Teste interno > Criar nova versão); ele substitui o 20.

### 7.18 API com a 0039, a 0040 (cobrança desligada) e a 0041, iOS 19 e Android 22 de 30/11/2026 (commit `5910d4b`, F23-E03)

- **Autorização:** "sim" do dono no chat em 30/11/2026 ("o sim vc ja tem", "sim mas termina tudo"), para implantar e gerar os builds depois de terminar e revisar tudo. Nada foi enviado à revisão nem publicado.
- **API em produção:** backup `backups/diario-2026-11-30.dump` (940 KB) antes; `implantar.sh` aplicou `0039_frequencia_aniversarios_resumo.sql`, `0040_assinatura_por_igreja.sql` e `0041_convites_de_ministerio.sql`. `uj.configuracao_da_cobranca.ativa = false` conferido no banco (cobrança desligada). `/api/saude` devolve `ok` em `producao`; `api` saudável, sem reinício e sem linha de erro no log; `GET /c/:id/aniversariantes` responde 401 sem login (existe).
- **iOS 1.0.0 (19):** fonte limpa do commit no Mac, archive (CFBundleVersion 19), assinado e enviado pelo `altool`: `UPLOAD SUCCEEDED` (Delivery UUID `c773daf5-403b-42ac-b8c6-1ee0c8087bc9`, 18.566.341 bytes); App Store Connect marcou o build 19 como `VALID`. O `main.jsbundle` tem a API de produção e as telas novas, sem `10.0.2.2`.
- **Android 1.0.0 (22):** só o JS mudou desde o (21). `BUILD SUCCESSFUL in 7m 14s`. Arquivo `tmp/uni-jovem-1.0.0-22.aab`, 113.206.789 bytes, SHA-256 `4a3d9be783a8be6676c31eb9b04be8218d786b6f31d8d21a010b15dd82da4d98`; `jar verified`; certificado `55:93:38:FC:...` (chave de upload); API de produção e as telas novas (aniversariantes, quem está sumido, resumo do mês, convidar para o ministério, só para consulta, avisos desligados) no `index.android.bundle`, sem `10.0.2.2`.
- **Não enviado ao Play:** o envio do AAB 22 é do dono (Teste interno > Criar nova versão); ele substitui o 21.

### 7.19 iOS 20 e Android 23 de 01/12/2026, sem redundância no app (commit `8bd068a`, F23-E05)

- **Autorização:** "sim" do dono no chat em 01/12/2026 ("sobe filho vamos testar"). Só o app mudou (D98); a API não foi implantada. Nada foi enviado à revisão nem publicado.
- **iOS 1.0.0 (20):** fonte limpa do commit no Mac, archive (CFBundleVersion 20), assinado e enviado pelo `altool`: `UPLOAD SUCCEEDED` (Delivery UUID `f7bce1ee-feeb-478c-9fa5-a284ba691fcc`, 18.566.566 bytes); a API do App Store Connect devolve o build 20 como `VALID`. O `main.jsbundle` tem a API de produção e o aviso novo do 190, sem `10.0.2.2`. Aviso da Apple: a partir de abril de 2027 o envio exige o SDK do iOS 27 (Xcode 27).
- **Android 1.0.0 (23):** `BUILD SUCCESSFUL in 8m 4s`. Arquivo `tmp/uni-jovem-1.0.0-23.aab`, 113.207.133 bytes, SHA-256 `0a17a3d665dc0dd5c06a896a20df2cec3a89f29e88309f59126c0f6bf8b357aa`; `jar verified`; certificado `55:93:38:FC:...` (chave de upload); manifesto `com.solerte.unijovem`, `versionCode` 23, alvo 36; bundle com a API de produção e o aviso novo, sem `10.0.2.2`. Gradle parado.
- **Não enviado ao Play:** o envio do AAB 23 é do dono (Teste interno > Criar nova versão); ele substitui o 22.

### 7.20 API com a 0042, página de convite, web, iOS 21 e Android 24 de 01/12/2026 (commit `6ad32d5`, F24-E02)

- **Autorização:** "sim" do dono no chat em 01/12/2026 ("sim filho, pode ligar o e-mail e subir tudo"). Nada foi enviado à revisão nem publicado nas lojas.
- **API em produção:** backup `backups/diario-2026-12-01.dump` (1,0 MB) antes; `implantar.sh` aplicou `0042_convites_de_convocacao.sql`. `/api/saude` devolve `ok` em `producao`; `api` saudável, sem reinício e sem linha de erro no log. O Caddy compartilhado foi validado e recarregado (`caddy validate` e `caddy reload`) para valer a regra nova: `/convite` responde 200 com a página "Convite para o Uni Jovem", `/app/convite` continua 200, `/baixar` 200; os outros sites do servidor continuaram respondendo.
- **Web `/app`:** `publicar-web.sh` publicou a web; os textos novos ("Rolar sozinho", "Recebeu um convite") estão nos arquivos servidos.
- **iOS 1.0.0 (21):** archive (CFBundleVersion 21), `UPLOAD SUCCEEDED` (Delivery UUID `5ac02fad-0dff-4b84-87b0-175328cc8cd4`, 18.600.053 bytes); a API do App Store Connect devolve o build 21 como `VALID`. O `main.jsbundle` tem a API de produção e as telas novas, sem `10.0.2.2`; o módulo nativo `expo-application` está no binário.
- **Android 1.0.0 (24):** `BUILD SUCCESSFUL in 4m 54s`. Arquivo `tmp/uni-jovem-1.0.0-24.aab`, 113.235.307 bytes, SHA-256 `59ed03855284edac9c0598b0306b84c55d77f0e1952784aab23a4255c78b9a62`; `jar verified`; certificado `55:93:38:FC:...`; manifesto `com.solerte.unijovem`, `versionCode` 24, alvo 36; bundle com a API de produção e as telas novas, sem `10.0.2.2`; `expo.modules.application` no dex (lê o referenciador do Play). Gradle parado.
- **Não enviado ao Play:** o envio do AAB 24 é do dono (Teste interno > Criar nova versão); ele substitui o 23.
- **Links das lojas na página de convite:** a App Store (`id6835004481`) e o Google Play só abrem a ficha depois que o app for publicado; antes disso, quem testa usa o TestFlight e o teste interno.

### 7.21 API com a 0043, a 0044 e a 0045, web, iOS 22 e Android 25 de 01/12/2026 (commit `b2740d6`, F25-E05)

- **Autorização:** "sim" do dono no chat em 01/12/2026 ("sobe filho"). Nada foi enviado à revisão nem publicado nas lojas.
- **API em produção:** backup `backups/diario-2026-12-01.dump` (1,0 MB) antes; `implantar.sh` aplicou `0043_idioma_da_conta.sql`, `0044_idioma_do_push.sql` e `0045_lembrete_sem_derrubar_o_inicio.sql` (as funções `uj.lembraveis_do_encontro` e `uj.antes_do_fim_marcado` conferidas no banco). `/api/saude` devolve `ok`; `api` saudável, sem reinício e sem linha de erro. `/baixar` responde com `<html lang>` en, es e pt-BR conforme o `Accept-Language`.
- **Web `/app`:** publicada com as traduções ("Month view" nos arquivos servidos).
- **iOS 1.0.0 (22):** archive (CFBundleVersion 22, `CFBundleLocalizations` pt-BR, en, es, com `en.lproj`, `es.lproj` e `pt-BR.lproj`), `UPLOAD SUCCEEDED` (Delivery UUID `6e9e7dc7-7d21-4c98-9c65-379f98065142`, 19.003.817 bytes); a API do App Store Connect devolve o build 22 como `VALID`. `main.jsbundle` com a API de produção e as traduções, sem `10.0.2.2`; módulo `expo-localization` no binário.
- **Android 1.0.0 (25):** `BUILD SUCCESSFUL in 7m 45s`. Arquivo `tmp/uni-jovem-1.0.0-25.aab`, 113.569.164 bytes, SHA-256 `634b353ca853bc7f4e731279d4f03670aacf5dc194a74ed223884d9bb64cb477`; `jar verified`; certificado `55:93:38:FC:...`; `com.solerte.unijovem`, `versionCode` 25, alvo 36; bundle com a API de produção e as traduções, sem `10.0.2.2`; `expo.modules.localization` e `expo.modules.application` no dex. Gradle parado.
- **Não enviado ao Play:** o envio do AAB 25 é do dono (Teste interno > Criar nova versão); ele substitui o 24.

### 7.22 Versão 1.0.1 enviada à revisão da Apple com o build 23 (03/12/2026)

- **Pedido do dono:** subir o build mais atual e enviar a revisão. Autorização no chat em 02/12/2026 ("submeta o review pra mim quando tiver disponível"). A liberação segue manual: nada vai ao ar sem o dono.
- **Apple, lido pela API:** a 1.0.0 (build 18) foi aprovada, liberada pelo dono e está `READY_FOR_SALE`. Criei a 1.0.1 ao lado dela. A primeira tentativa, com o build 22, foi **rejeitada** (`INVALID_BINARY`, ITMS-90062): o `CFBundleShortVersionString` do binário era 1.0.0 e a Apple exige um valor maior que o da versão aprovada. Erro meu: criei a 1.0.1 sem subir a versão do app. O motivo veio por e-mail, não pelo Centro de Resolução.
- **Correção (commit `9b7dbd4`):** `VERSAO = '1.0.1'` em `apps/app/app.config.ts`; iOS 1.0.1 (23) com `UPLOAD SUCCEEDED` (Delivery UUID `83431042-2d9b-48dc-92d7-66c753425f15`) e `VALID`. A submissão rejeitada foi cancelada, a versão entrou numa submissão nova e a 1.0.1 está `WAITING_FOR_REVIEW` (03/12/2026, 00:10 em Brasília), conferida pela API. As notas ao revisor agora dizem "Languages: Portuguese, English, Spanish (Perfil > Idioma)" (limite de 4000 caracteres: 3866).
- **Regra para não repetir:** versão nova na loja exige antes subir `VERSAO` em `app.config.ts` e gerar o build já com ela.
- **Teste frágil:** `momento-do-inicio.test.ts` ("longe, véspera e no dia") falha se rodar entre 23:50 e 00:10 no horário de Brasília (cria um encontro daqui a 10 minutos e ele cai no dia seguinte). Passou às 00:11 (28 de 28). Corrigir depois fixando o relógio do teste.
- **Google Play:** a conta de desenvolvedor do Uni Jovem é a "Rafael Gomes" (`rafael.sgomesbr`), não a `rafael.noisdois` (encerrada em 2021). O AAB 25 (`tmp/uni-jovem-1.0.0-25.aab`) continua à espera de o dono arrastar em Teste interno > Criar nova versão. O nome de versão 1.0.0 não conflita no Play.

### 7.23 Versão 1.0.2: iOS 25 enviado à revisão e Android 26 pronto (10 e 11/12/2026, commit `fdc728c`, F26-E12)

- **Autorização:** "sim" do dono no chat em 10/12/2026 à PH-30 (build 1.0.2 com a F26, teste no aparelho e envio à revisão com a ficha nova). A API da F26 já estava em produção (PH-22, seção F26-E09 do `STATUS.md`).
- **iOS 1.0.2 (24), não usar:** archive do commit `39d066f`, `UPLOAD SUCCEEDED` (Delivery UUID `2e391d3e-5452-4e22-bc4b-68cfcddee651`), `VALID`. Na conferência do pacote apareceu o texto antigo do Perfil ("trocar, entrar, criar, sair"); corrigido no commit `fdc728c` e substituído pelo 25.
- **iOS 1.0.2 (25):** archive do commit `fdc728c` (`CFBundleShortVersionString` 1.0.2, `CFBundleVersion` 25, `com.solerte.unijovem`); `main.jsbundle` com a API `https://unijovem.solerte.com.br`, sem `10.0.2.2`, `localhost` nem homologação, com "Levar para a minha igreja" e o texto novo do Perfil. `UPLOAD SUCCEEDED` (Delivery UUID `9c57f54e-8b8c-4daa-91cd-04f760b8fded`, 19.026.356 bytes); a API do App Store Connect devolve `VALID`. Mesmo aviso 90725 do SDK (sem bloqueio até abril de 2027).
- **Versão 1.0.2 na Apple:** criada com liberação manual. Ficha pt-BR versão 3 gravada e lida de volta (texto promocional, descrição de 2.621 caracteres e novidades iguais aos de [`metadados.md`](metadados.md), seção 0); palavras-chave e endereços herdados; 10 capturas em cada tamanho herdadas (abertas uma a uma em 10/12/2026: nenhuma promete criar comunidade, plano ou preço). Notas ao revisor reescritas (3.978 de 4.000 caracteres, [`revisao-apple.md`](revisao-apple.md), seção 2.1); conta de demonstração e contato herdados da 1.0.1, sem passar por tela nem por log. Build 25 anexado.
- **Envio à revisão:** em 11/12/2026, 00:00 (Brasília), a 1.0.2 entrou numa submissão nova e está `WAITING_FOR_REVIEW`, conferido pela API. A 1.0.1 segue `READY_FOR_SALE`. Nada vai ao ar sem o dono liberar.
- **Demonstração para o revisor:** a comunidade de demonstração de produção foi renovada em 10/12/2026 e tem "Sábado Jovem" em 19/12/2026, 26/12/2026 e 02/01/2027, que é o encontro citado nas notas.
- **Android 1.0.2 (26):** `BUILD SUCCESSFUL` (`:app:bundleRelease`, Java 21 do Android Studio, CMake 3.31.1 em `C:/ujcmake`, Firebase ligado), fonte do commit `fdc728c` em `C:/ujb`. O projeto nativo não foi regenerado (nenhuma mudança nativa desde o 25; só ferramentas de teste e de empacotamento mudaram no `package-lock.json`); o nome de versão 1.0.2 e o código 26 entram pelo script de assinatura do Gradle. Arquivo `tmp/uni-jovem-1.0.2-26.aab`, 113.588.111 bytes, SHA-256 `3280f21f104c31e777c55b603025d43579296447f083981fe88c3ccc067f03e0`.
- **Conferências do AAB 26:** `jar verified`; certificado SHA-256 `55:93:38:FC:...:C0:CB:47`, igual ao da chave de upload; manifesto com `com.solerte.unijovem`, `versionCode` 26, versão 1.0.2, canal `avisos`, sem `usesCleartextTraffic` e sem nenhuma das permissões bloqueadas; `app.config` embutido com a variante `producao` e a versão 1.0.2; `index.android.bundle` com a API de produção, os clientes do Google de produção e o texto novo do Perfil, sem `10.0.2.2`, `localhost` nem homologação. Gradle parado ao fim.
- **Enviado ao Play em 11/12/2026, 09:06 (Brasília), a pedido do dono ("faz vc isso"):** pela API do Google Play, com o login do gcloud do dono, em partes de 8 MB (o envio direto passa do limite de 5 minutos do Node e o Chrome só aceita 10 MB). O Play devolveu o mesmo SHA-256. Está em **rascunho** no teste interno, "26 (1.0.2)", com as novidades da seção 0.3 de `metadados.md`; ocupou um rascunho vazio que havia lá. O 21 segue publicado no teste interno. **Falta (dono):** autorizar o lançamento no teste interno.
- **Cota da API:** a Android Publisher API está desligada no projeto `uni-jovem` do Google Cloud; as chamadas usam o projeto padrão do gcloud do dono no cabeçalho `x-goog-user-project`, como no envio do 21.
- **Onde ficam os scripts do build Android:** o script de assinatura (`-I`) e o de build ficam na pasta temporária da sessão e somem com ela. Receita para refazer: copiar `C:/uj-android-20261116/assinar-local.gradle`, apontar a pasta das credenciais para `apps/app` do repositório e ajustar `versionCode` e `versionName`.

### 7.24 Versão 1.0.3 com o Amanhecer: iOS 27 no TestFlight e Android 28 no teste interno (11/12/2026, commits `4f8d88b` e `2395890`, F26-E19 e E20)

- **Autorização:** "sim" do dono no chat em 11/12/2026 ao plano: API em homologação e produção e a 1.0.3 no TestFlight e no teste interno do Play, **sem enviar à revisão**. A 1.0.2 continua `WAITING_FOR_REVIEW` na Apple; a API nova é compatível com ela (só acrescenta campos com valor padrão).
- **O que muda:** design system Amanhecer (D119), passeio de primeiro acesso, agradecimentos no mural de oração (D121) e a tela de abertura no fundo novo (`#0F0C26`). Fonte nova (Figtree) no `package-lock.json`, por isso `npm ci` e projeto nativo regenerado nos dois sistemas.
- **iOS 1.0.3 (26), não usar:** archive no Mac a partir de `git archive` do commit `4f8d88b` (`CFBundleShortVersionString` 1.0.3, `CFBundleVersion` 26, `com.solerte.unijovem`). `main.jsbundle` com a API `https://unijovem.solerte.com.br`, sem `10.0.2.2` nem homologação, com o passeio (`uj.passeio`) e o lembrete novo ("Lembrete enviado a"); o único `localhost:3000` é o padrão do expo-router. `UPLOAD SUCCEEDED` (Delivery UUID `fee16b84-661a-49fb-b7e4-0d95af036392`, 18.611.064 bytes); a API do App Store Connect devolveu `VALID` às 19:58 (Brasília). O grupo interno "Equipe Uni Jovem" tem acesso a todos os builds.
- **Android 1.0.3 (27), não enviado:** `BUILD SUCCESSFUL in 24m 33s` (`:app:bundleRelease`, Java 21 do Android Studio, CMake 3.31.1 em `C:/ujcmake`, Firebase ligado, projeto nativo regenerado com `expo prebuild --clean`), fonte do commit `4f8d88b` em `C:/ujb`. Arquivo `tmp/uni-jovem-1.0.3-27.aab`, 113.166.343 bytes, SHA-256 `4c837ec1c46204dacd5597d2bd239bc71b7cc23d3949bd17c2080ba4bfd0bd6b`. `jar verified`; certificado `55:93:38:FC:BF:34:...` (chave de upload); manifesto `com.solerte.unijovem`, versão 1.0.3, código 27, sem `usesCleartextTraffic`; `index.android.bundle` com a API de produção, sem `10.0.2.2` nem homologação, com o passeio e o lembrete novo (o único `localhost:8081` é texto do expo-router).
- **Por que 27 e 28:** com o 26 já na Apple, o painel trouxe um bug do passeio ("Toque no dia para ver." numa tela de exemplo que não recebe toque), corrigido no commit `2395890` (F26-E20). O primeiro envio do AAB 27 ao Play parou em 64 MB ("This Edit has been deleted"), sem deixar nada pela metade; em vez de reenviar o 27 com o bug, saíram o iOS 27 e o Android 28 com a correção. O AAB 27 foi apagado de `tmp/`.
- **iOS 1.0.3 (27):** archive do commit `2395890` (1.0.3, `CFBundleVersion` 27); `main.jsbundle` com a API de produção, sem `10.0.2.2` nem homologação, com o texto novo do passeio e sem o antigo (procurado também em UTF-16, como o Hermes guarda texto acentuado). `UPLOAD SUCCEEDED` (Delivery UUID `fe7f51cc-0cc0-408f-a448-6673efc68819`); `VALID` às 20:50 (Brasília), conferido pela API do App Store Connect.
- **Android 1.0.3 (28):** `BUILD SUCCESSFUL` (só o JS mudou desde o 27; caches do pacote JS apagados antes), fonte do commit `2395890` em `C:/ujb`. Arquivo `tmp/uni-jovem-1.0.3-28.aab`, 113.166.348 bytes, SHA-256 `7e87d6dbb301fd115dddddaa0182f1fa31bd0ed2a1ade9d9cab2cffe34474bcb`; `jar verified`; certificado `55:93:38:FC:BF:34:...` (chave de upload); código 28, versão 1.0.3; sem `usesCleartextTraffic`; `index.android.bundle` com a API de produção, o texto novo do passeio e sem o antigo.
- **Android 28 no Play (11/12/2026, 21:02 de Brasília):** enviado pela API do Google Play em partes de 8 MB (cota no projeto padrão do gcloud do dono); o Play devolveu o mesmo SHA-256. Lido de volta: **rascunho** "28 (1.0.3)" no teste interno, com as novidades "Visual novo: céu com o sol, letras mais fáceis de ler e telas mais simples..."; substituiu o rascunho do 26, que nunca foi liberado. O 21 segue publicado no teste interno. **Falta (dono):** liberar o rascunho do 28 no teste interno.

### 7.25 QR da parede e quem conduz de fora: iOS 28 no TestFlight e Android 29 pronto (12/12/2026, commit `175ed37`, F26-E22)

- **Autorização:** o dono pediu no chat em 12/12/2026 para ir direto a produção, sem homologação ("foca em prod"), e respondeu "bora" e "faz filho" à pergunta sobre os builds. Nada foi enviado à revisão.
- **Produção antes dos builds:** backup `backups/antes-da-e22.dump` (1,1 MB, 75 tabelas com dados no `pg_restore -l`); migrações `0053` e `0054` aplicadas; saúde 200; web publicada; `/entrar/m/<codigo>` 200, cartaz e prévia de código inexistente 404, rota de comunidade sem sessão 401; nenhum erro no registro da API nos 3 minutos seguintes.
- **iOS 1.0.3 (28):** archive do commit `175ed37` (`CFBundleVersion` 28); `main.jsbundle` com a API de produção e a tela "QR para colar na parede". Entregue pelo `altool` sem erros (Delivery UUID `b091af91-92a3-4658-9eca-3f162e13071d`, 18.631.108 bytes, 8,9 min a 35 KB/s; aviso 90725 sobre o SDK do iOS 27 a partir de abril de 2027); `VALID` conferido pela API do App Store Connect.
- **Android 1.0.3 (29):** `BUILD SUCCESSFUL in 6m 7s` (só o JS mudou; caches do pacote JS apagados antes), fonte do commit `175ed37` em `C:/ujb`. Arquivo `tmp/uni-jovem-1.0.3-29.aab`, 113.181.410 bytes, SHA-256 `953a27328d08502a8fce46e24194b5a354d91f3af33da7e7fd2c27d6a2b98f27`; `jar verified`; `index.android.bundle` com a API de produção e a tela do QR, sem `10.0.2.2`; sem `usesCleartextTraffic`.
- **Android 29 no Play: não subiu.** Três envios pela API pararam em 104 de 108 MB com "This Edit has been deleted"; nada ficou pela metade (lido de volta: o rascunho do 28 continua no teste interno). **Falta (dono):** arrastar o AAB 29 no Play Console (Teste interno, Criar nova versão), substituindo o rascunho do 28, e liberar.

### 7.26 Nome Blesseven e domínio próprio: iOS 30 no TestFlight (13/12/2026, commit `76262de`, F26-E25)

- **Autorização:** o dono pediu no chat em 13/12/2026 o build para a App Store Connect depois da troca de domínio e respondeu "vai fi" à pergunta sobre a produção. Nada foi enviado à revisão.
- **Produção antes do build:** backup `backups/diario-2026-12-13.dump` (1,2 MB); `URL_PUBLICA` em `https://blesseven.com.br`; API, web e `/como-funciona` publicadas; saúde 200 e arquivos de link idênticos nos dois endereços.
- **iOS 1.0.3 (30):** archive do commit `76262de`, o primeiro com o nome "Blesseven" no aparelho e a API em `https://blesseven.com.br`; `applinks` dos dois endereços. Assinado e enviado pelo `altool` às 21:12 sem erros (Delivery UUID `046e09ea-f441-462c-b969-bd7383006458`, 18.632.795 bytes), com um aviso (90725): a partir de abril de 2027 a Apple só aceita envio feito com o SDK do iOS 27 (Xcode 27). Conferido na API da App Store Connect às 21:18: build 30 da versão 1.0.3 com processamento `VALID`, estado interno `IN_BETA_TESTING` (disponível ao grupo interno do TestFlight) e externo `READY_FOR_BETA_SUBMISSION` (nada enviado à revisão).
- **Android:** nenhum build novo. O AAB 29 (`tmp/uni-jovem-1.0.3-29.aab`) ainda traz o nome e o endereço antigos; antes de publicar no Play vale gerar o 31 com o nome novo.
- **Fichas:** continuam "Uni Jovem" nas duas lojas (PH-33). O nome no aparelho já muda com este build; o nome na loja só muda com versão nova enviada à revisão.

### 7.27 Versão C com os widgets: iOS 32 no TestFlight e Android 31 pronto (14/12/2026, commit `c67b945`, F27-E17 e E18)

- **Autorização:** "se sim prossiga filho / sobe tudo" e, sobre o widget, "isso tem que entrar no build [...] agora faz" (dono, 14/12/2026). Nada foi enviado à revisão.
- **Produção antes dos builds:** backup `backups/antes-da-f27.dump` (1,2 MB, 77 tabelas com dados); migrações `0055` a `0059`; web publicada; saúde 200 (ver `STATUS.md`, F27-E18).
- **Apple, o que mudou na conta:** App ID `com.solerte.unijovem.widgets` (`WS724Q2QL7`, "Blesseven Widgets"); App Group `group.com.solerte.unijovem` ("Blesseven"), criado no portal pelo Chrome do Windows com a sessão do dono e ligado aos App IDs do app (`JMDR33883T`) e do widget. A Apple não cria grupo pela API (`/v1/appGroups` devolve 404) nem pelo Xcode com chave de API (os perfis saem sem o grupo). Perfis novos da App Store, com o certificado do chaveiro de build (`MAF69F2LVM`, "iPhone Distribution", SHA-1 `4F743474...`), válidos até 04/11/2027: "Blesseven App Store 3" (`3G5J98Z3AM`) e "Blesseven Widgets App Store" (`P4SMBWXKW9`). O perfil antigo do app ficou inválido ao ligar o App Group; uma cópia dele está em `~/srv/builds/assinatura/loja-ate-30.mobileprovision`. Dois perfis criados por engano com o certificado `62VM5BKWA6` (que não está no chaveiro) foram apagados na mesma hora.
- **Assinatura:** `infra/prod/assinar-ios-loja.sh` agora embute o perfil de cada extensão (`~/srv/builds/assinatura/perfis/<bundle id>.mobileprovision`), assina o `.appex` com as permissões dele (App Group) e iguala o número de build da extensão ao do app.
- **iOS 1.0.3 (31), não usar:** `UPLOAD SUCCEEDED` e `VALID`, mas **fecha ao abrir**. O registro do iPhone (aberto pelo Mac com `devicectl ... --console`) mostrou `Found conflicting screens with the same pattern. The pattern '(autenticado)/notificacoes' resolves to both ... notificacoes/index and ... notificacoes`: a pasta de build do Mac tinha recebido o código por cima do antigo, e a rota `(autenticado)/notificacoes.tsx`, apagada no projeto (F27-E12), continuava lá.
- **Armadilha (não repetir):** antes de cada build, a pasta de build recebe o código numa pasta **vazia** (`rm -rf ~/srv/builds/uni-jovem-loja` e `git archive HEAD | tar -x`); em `C:/ujb`, apagar `apps/*/src` e `packages/*/src` antes de copiar. Copiar por cima deixa arquivos que já saíram do projeto, e o expo-router transforma qualquer arquivo velho em rota.
- **iOS 1.0.3 (32):** archive de uma pasta limpa do commit `c67b945`; o `main.jsbundle` não tem mais `(autenticado)/notificacoes.tsx`, tem `notificacoes/index.tsx`, a API `blesseven.com.br` e nenhum `10.0.2.2`. Extensão `ExpoWidgetsTarget.appex` com os dois quadros. `UPLOAD SUCCEEDED` (Delivery UUID `3f48534e-cd9c-437d-8fbf-74d5c7445057`, 20.048.577 bytes; aviso 90725 do SDK); conferido pela API: `VALID`, interno `IN_BETA_TESTING`, externo `READY_FOR_BETA_SUBMISSION`.
- **Android 1.0.3 (31):** `BUILD SUCCESSFUL in 31m 58s` (`:app:bundleRelease`, projeto nativo regenerado, Firebase ligado), fonte do commit `c67b945` em `C:/ujb` com as pastas `src` limpas antes. Arquivo `tmp/uni-jovem-1.0.3-31.aab`, 115.147.903 bytes, SHA-256 `37c25c990e9d5aa7bb7e2828862369ade0282e32b592a69f081b75c0e3a2d1a6`; `jar verified`; certificado `55:93:38:FC:BF:34:...` (chave de upload); `versionCode` 31, versão 1.0.3, variante `producao`; manifesto com `ProximoEncontroProvider` e `ParaResponderProvider`, sem `usesCleartextTraffic`; `index.android.bundle` com a API de produção, sem `10.0.2.2` nem homologação.
- **Android no emulador:** um APK do mesmo código (só x86_64) abriu na tela de entrada do Blesseven sem erro, e o sistema listou os dois widgets (`dumpsys appwidget`). O quadro desenhado na tela inicial não foi visto: o emulador caiu três vezes no hipervisor do Windows (`WHPX: Unexpected VP exit code 4`).
- **Falta (dono):** abrir o 32 no iPhone e pôr o widget na tela de início; arrastar o AAB 31 no Play Console (teste interno) e liberar. A revisão das lojas continua sem envio.

### 7.28 Ícones novos e o sol sem palavra: iOS 33 no TestFlight e Android 32 pronto (14/12/2026, commit `5be6aec`, F27-E19)

- **Autorização:** "sobe filho", "sobe o build no testflight filho" e "no android também versão pra teste interno" (dono, 14/12/2026). Nada vai à revisão das lojas.
- **Produção antes dos builds:** backup `backups/antes-da-f27-e19.dump` (1,2 MB, 78 tabelas com dados no `pg_restore -l`); `implantar.sh` sem migração nova (59 já aplicadas); web publicada. Conferido: `/api/saude` 200 em `producao`, `/app`, `/app/entrar`, `/como-funciona`, AASA e `assetlinks.json` 200; API saudável e nenhum erro no registro; o pacote web de `/app` já traz o sino novo.
- **iOS 1.0.3 (33):** archive de uma pasta vazia; `main.jsbundle` com o sino novo, a API de produção, sem a rota velha de notificações, e a extensão `ExpoWidgetsTarget.appex`. Entregue pelo `altool` sem erros (Delivery UUID `1d969c3c-7724-4f8b-82a3-dbfd83cf093f`, 20.047.311 bytes); `VALID`, `IN_BETA_TESTING` no grupo interno (lido pela API do App Store Connect). Aviso 90725: a partir de abril de 2027 a Apple exige o SDK do iOS 27 (Xcode 27).
- **Android 1.0.3 (32):** `BUILD SUCCESSFUL in 34m 12s`, fonte do commit `5be6aec` em `C:/ujb` com as pastas `src` limpas. Arquivo `tmp/uni-jovem-1.0.3-32.aab`, 115.149.033 bytes, SHA-256 `5e8ec9d0c6b1c0d867037973a8322a18393b7d7a586c747c1af439166b879454`; `jar verified` com a chave de upload (SHA-256 `55:93:38:FC...`); `index.android.bundle` com o sino novo, o texto "Toque no sol" (o Hermes guarda em UTF-16 o texto com acento), a API de produção, sem `10.0.2.2` nem `hml`; sem `usesCleartextTraffic`; widgets no manifesto.
- **Android 32 no Play: não subiu pela API.** A API do Play funciona com a credencial do gcloud usando a cota do projeto `alinhamento-do-casal` (o `uni-jovem` não tem a API ligada). Duas tentativas: em partes de 8 MB, a sessão foi apagada aos 14% ("This Edit has been deleted"); num envio só, o servidor parou de receber no meio. Lido de volta: as trilhas não mudaram (interno liberado 1.0.0 (21), rascunho 28). O script fica em `scratchpad/play-interno.py` desta sessão.
- **Falta (dono):** atualizar pelo TestFlight para o 33; arrastar `tmp/uni-jovem-1.0.3-32.aab` no Play Console (Teste interno, Criar nova versão, no lugar do rascunho 28) e liberar. O 31 não precisa mais subir.
