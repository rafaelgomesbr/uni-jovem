# Cobrança das comunidades: estudo e recomendação

Escrito em 29/11/2026, a pedido do dono ("uma cobrança mensal por igreja, por comunidade, e não por membros"). Fontes consultadas em 29/11/2026, listadas no fim. **Não é parecer contábil nem jurídico:** os itens da seção 6 precisam de contador antes de qualquer cobrança. Câmbio usado: **US$ 1 = R$ 5,50** (estimativa: o dólar fechou entre R$ 5,05 e R$ 5,21 nas cotações de 2026 achadas, mais IOF e margem do cartão).

Este estudo não muda nada no app: segue valendo a regra de [`../produto/avaliacao-de-usos.md`](../produto/avaliacao-de-usos.md) ("até lá, nenhum código de cobrança") e o teto D4 (R$ 0). Abrir CNPJ e contratar contador são gasto recorrente e precisam do "sim" do dono.

## Recomendação (5 linhas)

1. **Modelo:** assinatura **por comunidade** (uma igreja, ou um grupo dentro dela), sem limite de membros e com todas as funções; o app continua grátis nas lojas e **nada é vendido dentro dele**.
2. **Preço:** **R$ 39 por mês** ou **R$ 390 por ano** (dois meses grátis); **R$ 29 por comunidade** a partir de 3 na mesma fatura (distrito, ou várias comunidades da mesma igreja); associação ou união por convênio anual; R$ 29 travado por 12 meses para as igrejas do piloto que ficarem.
3. **Período grátis:** **60 dias** para toda comunidade nova, sem cartão; as comunidades que já existem recebem aviso de pelo menos 60 dias antes da primeira cobrança.
4. **Como cobrar:** fora do app, por link de pagamento enviado ao admin por e-mail (Pix, boleto e cartão) num gateway como Asaas ou Efí, com NFS-e no nome da igreja; quem não paga cai para **somente leitura**, nunca perde dados de repente.
5. **Antes de cobrar:** piloto grátis com 3 a 5 igrejas de fora do círculo do dono e o "sim" de quem paga; depois CNPJ de ME no Simples (MEI não serve para software), contador, conta PJ, termos de assinatura revisados (PH-11) e só então o código de assinatura e somente leitura.

## 1. Por que por comunidade e não por membro

- O custo real quase não depende do número de membros (seção 2): cobrar por membro castiga a igreja que cresce e obriga a contar gente, o que contradiz "fácil de usar".
- O mercado brasileiro limita por voluntário ou membro (seção 4), e é exatamente aí que o Uni Jovem se diferencia: um preço, sem conta de cabeça. O Breeze, nos Estados Unidos, vende assim ("No pricing tiers or limits based on your church's growth").
- Quem decide e paga é a igreja (tesouraria e comissão), não a pessoa. Isso também é o que sustenta a regra da Apple usada na seção 3.
- Igreja com várias comunidades (jovens, louvor, desbravadores) paga cada uma, com o desconto de 3 ou mais na mesma fatura. Risco aceito: algumas vão juntar tudo numa comunidade só para pagar menos; não vale policiar.

## 2. Custo real por igreja e como ele cresce

### Hoje (Mac mini, planos grátis)

| Item                                                                              | Custo hoje                                                                               | Como cresce                                                            | Fonte ou conta                                                                                                                                                                                  |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Servidor (Mac mini, Docker, túnel Cloudflare)                                     | Energia e internet já pagas; a parte do Mac fica perto de **R$ 10 por mês** (estimativa) | Não cresce por igreja até o limite de disponibilidade do Mac doméstico | Estimativa: 15 W médios x 730 h = 11 kWh x R$ 0,90 por kWh. O Mac é dividido com o dc360, então o custo marginal do Uni Jovem é quase zero                                                      |
| Banco e arquivos (PDFs e fotos no próprio Postgres, D33 e D76)                    | R$ 0                                                                                     | Cerca de **50 MB por igreja por ano** (estimativa)                     | Conta: 40 músicas com PDF de 0,5 MB = 20 MB; 60 fotos de perfil de até 300 KB, reais perto de 100 KB = 6 MB; dados e registros 10 a 30 MB por ano. Teto por PDF: 10 MB                          |
| Cópia externa dos backups (Cloudflare R2)                                         | R$ 0 até 10 GB                                                                           | US$ 0,015 por GB por mês acima disso                                   | [`../custos.md`](../custos.md). Com 100 igrejas (5 GB) e 7 cópias guardadas: (35 GB - 10 GB) x 0,015 = US$ 0,38 por mês, R$ 0,02 por igreja                                                     |
| E-mail (Gmail por SMTP, [`../runbooks/envio-smtp.md`](../runbooks/envio-smtp.md)) | R$ 0                                                                                     | Teto do Gmail: **500 e-mails por dia**                                 | Cerca de 40 e-mails por igreja por mês (códigos e convites; estimativa). O limite aperta em pico de convites a partir de umas 100 igrejas; Resend Pro custa US$ 20 por mês (R$ 110) para 50 mil |
| Push (FCM e APNs)                                                                 | R$ 0                                                                                     | Grátis em qualquer volume                                              | [`../custos.md`](../custos.md)                                                                                                                                                                  |
| Builds (Expo EAS grátis e build iOS local)                                        | R$ 0                                                                                     | Não depende de igreja                                                  | [`../custos.md`](../custos.md)                                                                                                                                                                  |
| Conta Apple Developer                                                             | US$ 99 por ano = **R$ 45 por mês**                                                       | Fixo                                                                   | 99 x 5,50 / 12 = R$ 45,38                                                                                                                                                                       |
| Conta Google Play                                                                 | US$ 25 uma vez, já pago                                                                  | Zero recorrente                                                        |                                                                                                                                                                                                 |
| Domínio                                                                           | R$ 0 (usa `unijovem.solerte.com.br`)                                                     | Domínio próprio `.com.br`: R$ 40 por ano = R$ 3,33 por mês             | Preço do Registro.br citado pelo NIC.br                                                                                                                                                         |

**Custo variável por igreja no Mac:** perto de **R$ 0,10 por mês** (estimativa com folga: backup e energia rateados). O custo é fixo, não por igreja.

### Quando sair do Mac mini

O [`../custos.md`](../custos.md) já diz que, com 5 a 20 mil contas, o Mac doméstico deixa de ser adequado por disponibilidade (queda de luz ou internet derruba todas as igrejas). Com uma média de 60 contas por igreja (estimativa do cenário 1 do mesmo documento), 5 mil contas são **umas 80 igrejas**. Gatilho prático: **80 a 100 igrejas pagantes**, ou a primeira queda que dure mais de algumas horas com cliente pagando.

| Igrejas | Contas (60 por igreja) | Dados novos por ano | Onde roda     | Custo de infraestrutura por mês | Por igreja        |
| ------- | ---------------------- | ------------------- | ------------- | ------------------------------- | ----------------- |
| 10      | 600                    | 0,5 GB              | Mac           | R$ 55 (Apple + energia)         | R$ 5,50           |
| 50      | 3.000                  | 2,5 GB              | Mac           | R$ 55                           | R$ 1,10           |
| 100     | 6.000                  | 5 GB                | Mac no limite | R$ 55 a R$ 165 (com Resend Pro) | R$ 0,55 a R$ 1,65 |
| 200     | 12.000                 | 10 GB               | Nuvem         | **R$ 375** (abaixo)             | R$ 1,88           |

Conta da nuvem (estimativa com preços de 29/11/2026): AWS Lightsail em São Paulo, servidor de 4 GB a US$ 24 por mês (a região de São Paulo tem metade da franquia de tráfego, 2 TB, que sobra) mais banco gerenciado a partir de US$ 15, Resend Pro US$ 20 e R2 cerca de US$ 1: US$ 60 x 5,50 = R$ 330, mais a Apple (R$ 45) = **R$ 375 por mês**. Alternativa mais barata e mais longe: Hetzner a partir de € 5,49 por mês, sem região no Brasil (latência maior e transferência internacional de dados a tratar na política de privacidade). Em qualquer caso, a infraestrutura fica **abaixo de R$ 2 por igreja**: o preço não é definido por ela.

## 3. Regras das lojas

### Apple (App Review Guidelines, acessadas em 29/11/2026)

- **3.1.1:** liberar funções ou conteúdo no app (inclusive assinatura) exige compra dentro do app (IAP).
- **3.1.3(f) "Free Stand-alone Apps" não serve para o Uni Jovem:** vale só para app grátis que acompanha ferramenta paga na web de **VoIP, armazenamento em nuvem, e-mail ou hospedagem**. Gestão de igreja não está na lista.
- **3.1.3(c) "Enterprise Services" é a regra que serve:** "If your app is only sold directly by you to organizations or groups for their employees or students (...), you may allow enterprise users to access previously-purchased content or subscriptions. Consumer, single user, or family sales must use in-app purchase." A igreja é a organização que contrata; quem usa é a sua liderança e os seus voluntários. É o modelo de apps de gestão de igreja que cobram a organização fora da loja (o Planning Center vende por produto à igreja, com app grátis). **Zona cinzenta:** a regra fala em "employees or students"; o revisor pode entender diferente. Por isso a venda tem de ser claramente à organização (contrato e nota no nome da igreja), nunca à pessoa.
- **Introdução da 3.1.3:** apps dessa seção não podem, dentro do app, incentivar outro meio de pagamento (exceto na loja dos Estados Unidos), mas **"Developers can send communications outside of the app to their user base about purchasing methods other than in-app purchase"**. E-mail, WhatsApp e site podem falar de preço e pagamento à vontade.
- **Brasil, acordo com o CADE:** o CADE homologou o acordo com a Apple em dezembro de 2025; desde 18/06/2026 (iOS 26.5) apps na loja brasileira podem usar pagamento alternativo dentro do app ou link para compra fora dele. Custo pela página da Apple: comissão de **21%** em bens e serviços digitais (10% para o Programa de Pequenas Empresas e assinaturas depois do primeiro ano), mais **5%** se o pagamento for pela Apple; link para compra fora: **15%** sobre o que for vendido até 7 dias depois do toque (10% no programa de pequenas empresas). A mesma página exige **mostrar a compra pela Apple junto** quando o app oferece outro meio, folha de aviso dentro do app, relatório mensal das vendas à Apple e nenhuma oferta fora do app para menores de 18 anos. **Conclusão:** para o Uni Jovem, usar o link custaria de 10% a 15%, obrigaria a ter IAP também e não acrescenta nada; o caminho da 3.1.3(c), sem link, não paga comissão.
- Se a Apple recusar a 3.1.3(c) (plano B): IAP no iOS com o mesmo preço líquido (custa 15% a 26% a mais), ou link com o regime brasileiro. Decidir só se acontecer.

### Google Play (política de pagamentos, acessada em 29/11/2026)

- A seção 2 exige o faturamento do Google Play para compras dentro do app; a seção 4 proíbe levar o usuário a outro meio de pagamento por "in-app webviews, buttons, links, messaging, advertisements, or other calls to action", inclusive no cadastro dentro do app.
- **App só de consumo ("consumption-only") é permitido:** nada se compra dentro do app e a pessoa entra e usa o que foi pago em outro lugar ("a user could log in when the app opens and access content paid for somewhere else"). Fora do app, "you are free to communicate with your users about alternative purchase options". Dentro do app de consumo, a central de ajuda do Google aceita informação sem link direto (ex.: "Go to our website to upgrade"), mas nunca o link.
- **Brasil:** não achei, em 29/11/2026, programa de faturamento alternativo ou de ofertas externas do Google para o Brasil. Os programas citados pelo Google são Índia, Coreia do Sul, Espaço Econômico Europeu, Japão e Estados Unidos. Reconferir antes de cobrar.
- Se um dia fosse IAP no Google: a página de tarifas consultada mostra 10% mais 5% de faturamento em assinaturas só para Austrália, EEE, Japão, Reino Unido e EUA; a tarifa do Brasil não foi conferida nesta pesquisa.

### O que o app pode e não pode mostrar (mesma regra nas duas lojas, a da Apple, que é a mais restrita)

| Pode, dentro do app                                                                                                                     | Não pode, dentro do app nem na ficha das lojas                       |
| --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Entrar, criar comunidade e usar o período grátis                                                                                        | Botão "Assinar", "Renovar", "Ver planos"                             |
| Estado da comunidade em palavras neutras: "Esta comunidade está só para leitura. Quem administra já recebeu as orientações por e-mail." | Preço, "R$ 39", "grátis por 60 dias"                                 |
| Exportar os dados e ler tudo no modo somente leitura                                                                                    | Link ou endereço da página de pagamento, "assine no site", QR de Pix |
| A versão web (`/app` no navegador) e o site podem ter a página de assinatura                                                            | Abrir a página de pagamento por WebView ou navegador a partir do app |

Fora do app (e-mail ao admin, WhatsApp, site, conversa com o pastor ou o distrito): preço, link e Pix, sem restrição de loja. A ficha das lojas já segue "sem preço, sem grátis" ([`../lojas/capturas.md`](../lojas/capturas.md)). Na nota para o revisor da Apple, quando a cobrança existir, explicar em uma frase: o serviço é contratado pela igreja (organização) fora do app, nos termos da 3.1.3(c), e o app não vende nada.

## 4. Preço

### Referências de mercado (páginas oficiais, 29/11/2026)

| Produto               | Preço                                                                                              | O que limita                                   | Fonte                           |
| --------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------- |
| Escala (Brasil)       | Grátis até 10 voluntários; R$ 49 (30), R$ 69 (60), R$ 169 (150) por mês                            | Voluntários                                    | myscale.com.br                  |
| Escalas X (Brasil)    | R$ 47 (30 voluntários), R$ 77 (50), R$ 147 (100) por mês; 14 dias grátis                           | Voluntários                                    | escalasx.com.br                 |
| Sistema IIGD (Brasil) | R$ 97 (até 200 membros), R$ 147 (até 2.000) por mês; 15 dias grátis                                | Membros por igreja                             | sistemaigreja.com.br            |
| Fluxus (Brasil)       | R$ 49,99 (1 templo), R$ 99,99 (até 5), R$ 199 (até 10) por mês; usuários ilimitados; 7 dias grátis | **Templos** (o mais parecido com "por igreja") | igrejas.fluxustecnologia.com.br |
| Breeze (EUA)          | US$ 72 por mês, preço único, contatos ilimitados; 30 dias grátis                                   | Nada                                           | breezechms.com/pricing          |
| Planning Center (EUA) | Por produto; Services grátis até 5 membros de equipe; preços pagos não aparecem na página          | Membros de equipe                              | planningcenter.com/pricing      |

Nenhum dos brasileiros mostra desconto anual na página. Há concorrência grátis (planos grátis do Escala e do Planning Center, apps grátis como o Servus).

### Disposição de pagar da igreja pequena

**Sem dado primário.** O que se sabe: a entrada do mercado brasileiro fica entre R$ 47 e R$ 49,99 por mês, e nela o limite (10 a 30 voluntários) já aperta a igreja pequena. Estimativa: R$ 39 por mês (R$ 468 por ano) cabe no orçamento de um departamento e é aprovável numa reunião da comissão da igreja; acima de R$ 50 vira discussão. **Isto só vale depois do piloto** com a pergunta de compromisso de [`../produto/avaliacao-de-usos.md`](../produto/avaliacao-de-usos.md): "vocês pagariam isto, hoje, e quem assinaria?".

### Opções

| Opção                                                     | Preço                                                                                              | A favor                                                                                   | Contra                                                                                                                                        |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| **A. Plano único (recomendada)**                          | R$ 39 por mês ou R$ 390 por ano por comunidade; R$ 29 por comunidade a partir de 3 na mesma fatura | Simples de explicar e de cobrar; mais barato que a entrada do mercado sem limite de gente | A igreja grande paga o mesmo que a pequena (aceitável: o custo dela também é quase o mesmo)                                                   |
| B. Pequena e grande                                       | R$ 29 e R$ 59                                                                                      | Captura mais da igreja grande                                                             | Para separar é preciso contar membros: volta ao "por membro" que o dono não quer                                                              |
| C. Grátis para a igreja, pago pela associação ou distrito | Convênio anual, piso de R$ 20 por igreja por mês                                                   | Uma venda cobre muitas igrejas; nenhuma tesouraria local decide                           | Ciclo de venda longo; depende de alguém na associação; ideia original de [`../produto/avaliacao-de-usos.md`](../produto/avaliacao-de-usos.md) |

**Desconto anual:** 2 meses grátis (R$ 390). Além de reter, reduz a taxa do gateway (uma cobrança em vez de doze) e a inadimplência.
**Distritos e associações:** R$ 29 por comunidade a partir de 3 na mesma fatura; associação ou união por convênio anual, com piso de R$ 20 por igreja (a R$ 20 a margem ainda passa de R$ 16 por igreja, conta da seção 7). A opção C pode conviver com a A.

## 5. Como cobrar no Brasil

### Gateways (páginas oficiais, 29/11/2026)

| Gateway | Pix                                            | Pix Automático                | Boleto                        | Cartão de crédito                                                     | Mensalidade                                |
| ------- | ---------------------------------------------- | ----------------------------- | ----------------------------- | --------------------------------------------------------------------- | ------------------------------------------ |
| Asaas   | R$ 1,99 por Pix recebido (R$ 0,99 em promoção) | Não achei a tarifa            | R$ 1,99 (R$ 0,99 em promoção) | 2,99% + R$ 0,49 à vista (fonte: busca na página de preços; confirmar) | Sem mensalidade                            |
| Efí     | 1,19%                                          | **R$ 3,50** por Pix liquidado | R$ 3,45                       | 3,49% à vista                                                         | Conta grátis; recorrência grátis           |
| Stripe  | 1,19%                                          | Não informado                 | R$ 3,45                       | 3,99% + R$ 0,39                                                       | Assinaturas (Billing): mais 0,7% do volume |

Conta para R$ 39 por mês: Pix na Efí custa R$ 0,46; no Asaas, R$ 1,99. No plano anual (R$ 390): Efí R$ 4,64; Asaas R$ 1,99. **Escolha:** Asaas ou Efí, a que tiver o melhor conjunto de NFS-e integrada e lembretes automáticos no dia de abrir a conta; nas contas deste estudo uso o Asaas (R$ 1,99), o mais caro no mensal, para não superestimar a margem. Stripe só se cartão internacional importar.

**Pix Automático** (Banco Central, desde 16/06/2025): uma autorização e o débito recorrente sai sozinho, com valor máximo definido pelo pagador e cancelável a qualquer momento. Pelas notícias do lançamento, o **recebedor tem de ser empresa**, ou seja, depende de CNPJ. Não confirmei se a igreja como pessoa jurídica consegue autorizar pelo banco dela: perguntar no piloto. A R$ 3,50 por cobrança na Efí, pesa 9% no mensal; o Pix comum com lembrete por e-mail sai mais barato.

**Quem paga:** em muitas igrejas quem paga é a tesouraria, que precisa de nota no CNPJ certo (em igrejas adventistas, o CNPJ costuma ser de filial da associação: **confirmar com um tesoureiro no piloto**). Por isso boleto e Pix com nota fiscal importam mais que cartão.

### Inadimplência: somente leitura, nunca apagar de repente

| Quando                                             | O que acontece                                                                                                                                                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3 dias antes, no dia e 3 dias depois do vencimento | Lembrete por e-mail ao admin (o gateway faz)                                                                                                                                                                     |
| 10 dias depois                                     | E-mail: "em 20 dias a comunidade fica só para leitura"                                                                                                                                                           |
| **30 dias depois**                                 | **Somente leitura:** todos continuam vendo encontros, escalas, repertório e PDFs, e a exportação continua disponível; ninguém cria nem edita encontro, convocação ou aviso. No app, só a frase neutra da seção 3 |
| Pagou                                              | Volta na hora (aviso do gateway para a API)                                                                                                                                                                      |
| 12 meses só para leitura                           | Avisos com 60 e 30 dias de antecedência e, só então, o fluxo de exclusão que já existe (carência da D37). Nunca exclusão automática por atraso                                                                   |

Isso precisa entrar nos Termos e na política de privacidade (a igreja é controladora; o prazo de guarda muda): parte da PH-11.

### Nota fiscal

Uma **NFS-e por pagamento**, no nome da igreja. A partir de 01/01/2026 os municípios são obrigados a aceitar a NFS-e de padrão nacional (LC 214/2025); para ME e EPP do Simples, a obrigação do padrão nacional foi marcada para 01/09/2026 (Resolução CGSN 189/2026) e, por fonte mais recente, 01/11/2026 (Resolução CGSN 191/2026): fontes secundárias divergem, o contador confirma. ISS e retenções dependem do município: contador.

## 6. Formalização (contador obrigatório)

| Pergunta                           | Resposta                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Fonte e certeza                                                                                                       |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| Dá para cobrar como pessoa física? | Dá para receber, mas sem nota para a igreja, com carnê-leão e IR de até 27,5%. Não recomendado além do piloto grátis                                                                                                                                                                                                                                                                                                                                         | Prática comum; contador                                                                                               |
| MEI serve?                         | **Não.** Desenvolvimento e licenciamento de software (CNAE 6203-1/00) e serviços de aplicação na internet (6311-9/00) não estão na lista de ocupações do MEI                                                                                                                                                                                                                                                                                                 | Fontes secundárias (Agilize, Conta Azul); confirmar no Anexo XI da Resolução CGSN 140/2018, no Portal do Empreendedor |
| Que empresa?                       | ME (empresário individual ou sociedade limitada unipessoal) no Simples Nacional; CNAE definido pelo contador (6203-1/00 e, de secundário, 6311-9/00 é o par mais citado para SaaS)                                                                                                                                                                                                                                                                           | Contador                                                                                                              |
| Anexo III ou V?                    | Software está no art. 18, § 5º-D, incisos IV e V, da LC 123/2006; pelo § 5º-M, vai para o **Anexo V** se o fator R (folha e pró-labore dos últimos 12 meses sobre a receita) ficar **abaixo de 28%**, e para o **Anexo III** se for 28% ou mais                                                                                                                                                                                                              | LC 123/2006 (Planalto)                                                                                                |
| Alíquota inicial                   | **Anexo III: 6%**; **Anexo V: 15,5%** (primeira faixa, até R$ 180 mil por ano)                                                                                                                                                                                                                                                                                                                                                                               | Agilize; conferir nas tabelas da LC 123                                                                               |
| Qual compensa?                     | Pró-labore de 1 salário mínimo (R$ 1.621 em 2026, Decreto 12.797/2025) gera INSS de 11% = R$ 178,31 por mês. O Anexo III só economiza quando 9,5% da receita passa disso: receita acima de **R$ 1.877 por mês (49 igrejas a R$ 39)**. Abaixo disso, o Anexo V sem pró-labore tende a sair mais barato, **se** o contador aceitar não ter pró-labore. Acima de R$ 5.789 por mês (149 igrejas), 1 salário mínimo deixa de dar 28% e o pró-labore precisa subir | Conta deste estudo; decisão do contador                                                                               |
| Reforma tributária                 | CBS e IBS entram no Simples a partir de 01/01/2027 (Resolução CGSN 191/2026, por fonte secundária)                                                                                                                                                                                                                                                                                                                                                           | Contador                                                                                                              |
| Custo da formalização              | Contabilidade de ME de serviços: R$ 250 a R$ 600 por mês (faixa publicada por uma contabilidade online); conta PJ e gateway sem mensalidade                                                                                                                                                                                                                                                                                                                  | Agilize; pedir 3 orçamentos                                                                                           |
| E as contas das lojas?             | As duas são de pessoa física. Para cobrar fora do app não precisa mudar; migrar para organização é opcional (o nome da empresa aparece como desenvolvedor)                                                                                                                                                                                                                                                                                                   | [`../lojas/checklist.md`](../lojas/checklist.md)                                                                      |

Se já existir ou vier a existir uma empresa do dono (o domínio é `solerte.com.br`), o contador avalia incluir o CNAE nela em vez de abrir outra.

## 7. Ponto de equilíbrio

Premissas (todas da seção 2, 5 e 6): preço R$ 39 por mês; gateway R$ 1,99 por cobrança (Asaas, o pior caso no mensal); infraestrutura variável R$ 0,10 por igreja; custos fixos com CNPJ: Apple R$ 45,38 + energia R$ 10 + contador R$ 250 (ponta baixa) = **R$ 305,38 por mês**.

| Cenário                                         | Margem por igreja por mês                      | Fixo por mês                                                                   | Ponto de equilíbrio                                                                     |
| ----------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| 1. Anexo V, sem pró-labore                      | 39 - 1,99 - 6,05 (15,5%) - 0,10 = **R$ 30,86** | R$ 305,38                                                                      | 305,38 / 30,86 = **10 igrejas**                                                         |
| 1a. Igual, todas no plano anual (R$ 390)        | 32,50 - 0,17 - 5,04 - 0,10 = R$ 27,19          | R$ 305,38                                                                      | **12 igrejas**                                                                          |
| 2. Anexo III, pró-labore de 1 salário mínimo    | 39 - 1,99 - 2,34 (6%) - 0,10 = **R$ 34,57**    | 305,38 + 178,31 (INSS) = R$ 483,69, mais o pró-labore de R$ 1.621 pago ao dono | Sem contar o pró-labore: 14 igrejas; pagando o pró-labore com a receita: **61 igrejas** |
| 3. Remunerar o tempo do dono a preço de mercado | R$ 34,57                                       | R$ 483,69 + R$ 3.464 (estimativa: 8 h por semana x R$ 100 por hora x 4,33)     | **115 igrejas**; com a nuvem (R$ 330 a mais), **124 igrejas**                           |

Leitura: **com 10 a 12 igrejas pagando, o Uni Jovem para de custar dinheiro ao dono; com umas 120, paga também o tempo dele.** A infraestrutura nunca é o problema; o fixo da empresa (contador) é. Por isso não abrir CNPJ antes de ter as primeiras igrejas dispostas a pagar.

Caixa de 12 meses (estimativa, um caminho possível): o mês mais apertado é o **mês da abertura do CNPJ**, com contador correndo (R$ 250 a R$ 600) e as igrejas ainda nos 60 dias grátis: reservar **3 meses de fixo, cerca de R$ 920**, antes de abrir. Reservar o imposto no dia em que cada pagamento entra, em conta separada.

## 8. Riscos e o que fazer primeiro

### Riscos

| Risco                                                         | Tamanho                               | O que fazer                                                                                          |
| ------------------------------------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Igrejas esperam app grátis e não pagam                        | Alto                                  | Piloto antes de cobrar; pergunta de compromisso com nome de quem paga; preço de fundador             |
| Apple entender que não é "Enterprise" (3.1.3(c)) e exigir IAP | Médio                                 | Venda e nota sempre no nome da igreja; nada de pagamento no app; nota ao revisor; plano B da seção 3 |
| Concorrência grátis (Escala, Planning Center, Servus)         | Médio                                 | Vender o que eles não têm: sem limite de gente, fácil para idosos, Ao vivo, repertório com cifra     |
| Mac doméstico cair com cliente pagando                        | Médio, cresce com o número de igrejas | Monitor externo (já previsto); gatilho de nuvem em 80 a 100 igrejas                                  |
| Regime ou nota errados                                        | Médio                                 | Contador antes do primeiro real; nada de cobrar como pessoa física                                   |
| Suporte de uma pessoa só                                      | Médio                                 | Ajuda no app, e-mail com prazo de resposta escrito nos termos                                        |
| Apagar dados de quem não pagou                                | Baixo, se seguir a seção 5            | Somente leitura e exclusão só pelo fluxo da D37, com avisos                                          |

### Ordem

1. **Agora, R$ 0:** escolher 3 a 5 igrejas fora do círculo do dono (ao menos uma de outro distrito) e usar o app de graça por 60 a 90 dias. Medir a métrica principal de [`../produto/avaliacao-de-usos.md`](../produto/avaliacao-de-usos.md) (encontro com presença ou convocação respondida nos últimos 28 dias). No fim, a pergunta de compromisso e o nome de quem assinaria; perguntar também qual CNPJ recebe a nota e se a igreja paga por Pix Automático.
2. **Se 3 de 5 disserem sim com nome e data:** o dono autoriza o gasto (D4), contrata contador, abre a ME, conta PJ e gateway. Revisão jurídica dos termos de assinatura (PH-11).
3. **Só então, código:** estado da assinatura por comunidade (teste, ativa, em atraso, só leitura), somente leitura na API com teste de isolamento, aviso do gateway para a API, página de assinatura na web, frase neutra no app. Uma etapa com ADR (é decisão de produto difícil de desfazer).
4. Primeira cobrança com 60 dias de aviso às comunidades que já existem, com o preço de fundador.

**Não fazer:** cobrar antes do piloto; abrir CNPJ antes de ter quem pague; botão, preço ou link de pagamento dentro do app; planilha de 5 anos.

## Fontes (todas acessadas em 29/11/2026)

**Lojas**

- [App Review Guidelines (3.1.1, 3.1.1(a), 3.1.3, 3.1.3(c), 3.1.3(f))](https://developer.apple.com/app-store/review/guidelines/)
- [Apple: Changes to iOS in Brazil (18/06/2026)](https://developer.apple.com/news/?id=dhwadr2x)
- [Apple: App distribution in Brazil (comissões e regras)](https://developer.apple.com/support/app-distribution-in-brazil/)
- [Apple Newsroom: mudanças no iOS no Brasil](https://www.apple.com/br/newsroom/2026/06/apple-announces-changes-to-ios-in-brazil/)
- [MacMagazine: acordo com o CADE (23/12/2025)](https://macmagazine.com.br/post/2025/12/23/apple-permitira-compras-externas-e-lojas-alternativas-a-app-store-no-brasil/)
- [Google Play: política de pagamentos](https://support.google.com/googleplay/android-developer/answer/9858738?hl=en)
- [Google Play: entender a política de pagamentos (apps só de consumo)](https://support.google.com/googleplay/android-developer/answer/10281818?hl=en)
- [Google Play: programa de links externos (somente EUA)](https://support.google.com/googleplay/android-developer/answer/15582165?hl=en)
- [Google Play: tarifas de serviço](https://support.google.com/googleplay/android-developer/answer/112622?hl=en)

**Mercado**

- [Escala](https://myscale.com.br/), [Escalas X](https://escalasx.com.br/), [Sistema IIGD](https://sistemaigreja.com.br/), [Fluxus](https://igrejas.fluxustecnologia.com.br/)
- [Breeze ChMS pricing](https://www.breezechms.com/pricing), [Planning Center pricing](https://www.planningcenter.com/pricing)
- [Servus na App Store](https://apps.apple.com/br/app/servus/id6761031713)

**Pagamentos**

- [Asaas: preços e taxas](https://www.asaas.com/precos-e-taxas), [Efí: tarifas](https://sejaefi.com.br/tarifas), [Stripe Brasil: preços](https://stripe.com/br/pricing)
- [Agência Brasil: Banco Central anuncia o Pix Automático](https://agenciabrasil.ebc.com.br/economia/noticia/2025-06/banco-central-anuncia-o-pix-automatico), [Tecnoblog: Pix Automático estreia](https://tecnoblog.net/noticias/pix-automatico-estreia-no-brasil-streamings-ja-testam-a-funcao/)

**Formalização**

- [Lei Complementar 123/2006 (art. 18, §§ 5º-D, 5º-J e 5º-M)](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp123.htm)
- [Agilize: Anexo III ou V e fator R](https://agilize.com.br/artigos/impostos-programador-simples-nacional), [Agilize: CNAEs de software e MEI](https://agilize.com.br/artigos/lista-cnaes-desenvolvimento-software), [Conta Azul: CNAE 6203-1/00](https://contaazul.com/para-negocios/software/cnae-6203-1-00-desenvolvimento-e-licenciamento-de-programas-de-computador-nao-customizaveis/)
- [Agilize: preço de contabilidade para ME em 2026](https://agilize.com.br/artigos/custo-contador-mensal-simples-nacional)
- [Decreto 12.797/2025 (salário mínimo de 2026)](https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2025/decreto/d12797.htm)
- [LegisWeb: NFS-e nacional para ME e EPP (CGSN 191/2026)](https://www.legisweb.com.br/noticia/?id=34185), [Contábeis: NFS-e nacional no Simples](https://www.contabeis.com.br/artigos/76428/nfs-e-nacional-o-que-muda-para-me-e-epp-do-simples-nacional/)

**Infraestrutura**

- [AWS Lightsail pricing](https://aws.amazon.com/lightsail/pricing/), [Hetzner Cloud](https://www.hetzner.com/cloud/)
- [Limites de envio do Gmail](https://support.google.com/mail/answer/22839?hl=en)
- [Teletime: .br com 6 milhões de domínios (preço de R$ 40 por ano)](https://teletime.com.br/14/10/2026/br-6-milhoes/)
- [Brasil 61: cotação do dólar em 2026](https://brasil61.com/n/dolar-hoje-moeda-fecha-a-r-5-21-em-meio-a-cautela-com-eleicoes-bras2616935.amp)
