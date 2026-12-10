# ADR 0013: Acesso por pedido, com demonstração no primeiro acesso

- **Estado:** aceita
- **Data:** 10/12/2026
- **Decisão do dono:** "a landing perfeita pedindo pra falar conosco para solicitar um acesso"; "uma espécie de hard paywall sem ser paywall no primeiro acesso, para mostrar valor ao app"; "esse app não é de assinatura por usuário, é de assinatura por igreja". Substitui a política de comunidade da [ADR 0007](0007-app-aberto.md) ("livre com rodinhas"). O resto da ADR 0007 continua valendo.

## Contexto

Com a assinatura por igreja ([ADR 0011](0011-assinatura-por-igreja.md)), quem compra é a igreja, e a venda é uma conversa com quem decide (pastor, ancião, tesouraria). Comunidade criada por qualquer conta não leva a essa conversa: o dono não sabe quem é, a igreja não sabe o que contratou, e o período grátis começa sem ninguém combinar nada. As lojas não deixam o app falar de preço nem de pagamento ([`../negocio/cobranca.md`](../negocio/cobranca.md), seção 3), então a "parede" do primeiro acesso não pode ser uma tela de planos.

## Decisão

1. **Quem cria comunidade** (`POLITICAS.comunidade`): volta a `somente_criador`. A constante continua única e trocável; as rodinhas da ADR 0007 ficam no código para o caso de a política voltar a `livre_com_limites`.
2. **Quem cria conta** não muda (`cadastro_publico`): membros e líderes continuam entrando por convite, código ou link.
3. **Pedido de acesso.** A igreja pede acesso por dois caminhos, que caem na mesma fila do Criador:
   - **no site**, no formulário da página inicial (nome, e-mail, igreja, cidade, WhatsApp opcional, recado opcional), com verificação humana e limite por IP;
   - **no app**, na tela "Levar para a minha igreja", com a conta que já está aberta (igreja, cidade, WhatsApp opcional, recado opcional).
4. **A fila é da plataforma, não de uma comunidade.** O pedido fica fora de `/c/:comunidadeId`, sem política de leitura para o papel da API: só o Criador lê e muda o estado (`novo`, `em_conversa`, `atendido`, `recusado`). Quem pediu pelo app vê só o próprio pedido e o estado dele em palavras simples.
5. **Atender um pedido** é criar a comunidade no painel do Criador, com quem pediu como administrador (convite de admin por e-mail quando a pessoa ainda não tem conta). A comunidade nasce no período de teste da assinatura.
6. **Demonstração no primeiro acesso.** Quem abre o app sem comunidade continua vendo primeiro "Tenho um código" (é a maioria). O caminho de quem quer o app para a própria igreja passa por uma tela que mostra o app funcionando com exemplos de mentira, no próprio aparelho, e termina em "Pedir acesso". **Nenhum preço, nenhuma palavra de pagamento, nenhum link para o site dentro do app.**
7. **Dado pessoal do pedido:** o mínimo para responder (nome, contato, igreja, cidade e o recado). Base legal: procedimentos preliminares a contrato, a pedido do titular (LGPD, art. 7º, V). Guarda de 12 meses depois de encerrado; some junto com a conta quando a pessoa exclui a conta. Entra na política de privacidade e no mapa de dados.

## Consequências

- **O dono vira a porta de entrada de cada igreja.** É o que a ADR 0007 rejeitou como gargalo; agora é o desenho, porque cada entrada é uma venda. Com volume, a saída é religar `livre_com_limites` com teste automático (a constante troca; o pedido de acesso continua existindo).
- **Comunidades que já existem não mudam.** Quem criou antes continua administrando a sua.
- **Lojas:** a ficha deixa de dizer que qualquer pessoa cria a própria comunidade. A conta de demonstração do revisor continua. A venda à organização, fora do app, é o que sustenta a regra 3.1.3(c) da Apple.
- **Spam:** o formulário público é um alvo novo. Verificação humana (Turnstile), limite por IP e por e-mail, tamanho máximo dos campos, e o recado nunca vai para log, push ou e-mail em texto (só "Novo pedido de acesso").

## Alternativas rejeitadas

- **Continuar aberto, com teste automático de 60 dias:** mais alcance e menos trabalho do dono, mas sem conversa com quem paga e com comunidade falsa entrando no ciclo de cobrança. Fica como caminho futuro (item 1).
- **Tela de planos no app:** proibido pelas lojas sem compra dentro do app.
- **Demonstração numa comunidade de verdade compartilhada:** cada visitante viraria membro e veria os outros visitantes. A demonstração no aparelho não grava nada.
