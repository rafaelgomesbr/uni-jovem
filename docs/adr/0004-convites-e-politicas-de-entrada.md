# ADR 0004: Entrada só por convite, com três políticas separadas

- **Estado:** aceita
- **Data:** 14/11/2026
- **Decisões relacionadas:** D3, D6, P4, D97 (convites de ministério, 30/11/2026) e D101 (links com página de instalação e convite de convocação, 01/12/2026) em [`../DECISOES.md`](../DECISOES.md); revogado em parte pelo [ADR 0012](0012-links-com-pagina-de-instalacao.md) (ver a seção de 01/12/2026)

## Contexto

O app será público nas lojas, mas só entra quem for convidado (D3). Só o Criador cria comunidades (D6). No futuro pode haver cadastro público, pedido de entrada ou entrada livre, e misturar essas três perguntas numa regra só ("quem pode se cadastrar") tornaria qualquer mudança perigosa. O convite é a porta de entrada: se ele vazar ou puder ser adulterado, alguém ganha acesso a dado sensível de uma comunidade.

## Decisão

**Três decisões separadas, cada uma com seu ponto de política:**

1. **Quem cria conta:** `PoliticaDeConta` global. v1 = `somente_por_convite`. Extensão futura: `cadastro_publico`, que cria só a conta, **sem** vínculo com comunidade.
2. **Quem cria comunidade:** `PoliticaDeComunidade` global. v1 = `somente_criador`.
3. **Como se entra numa comunidade:** `comunidades.modo_entrada`, enum com `convite` (implementado na v1), `solicitacao` e `livre`. O enum e a interface `ServicoDeEntrada` existem; os dois últimos respondem "não habilitado", com teste garantindo isso.

**Convite:**

- Token de 256 bits, guardado só como HMAC; validade de 7 dias (P4); uso único; revogável; pode ser vinculado a um e-mail.
- Papel e comunidade ficam fixos no servidor, nunca vêm do link.
- O link é `/convite#t=...`: o token vai no fragmento, que não aparece em log de servidor nem em `Referer`. A página tem `noindex` e `no-referrer`.
- **Conta nova:** nome, WhatsApp e e-mail, código de 6 dígitos por e-mail (10 min, 5 tentativas), senha; conta e vínculo são criados numa transação que consome o convite.
- **Conta existente:** autentica se preciso, vê "Entrar em _Comunidade X_ como _Organizador_", confirma, e o vínculo é criado. Se o convite foi vinculado a outro e-mail, bloqueia e explica, sem mostrar o e-mail do convite inteiro.
- Criação, uso e revogação são auditados.
- Convite nunca concede o atributo de Criador.

**Revisores das lojas:** comunidade e conta de demonstração em produção, isoladas e com dados fictícios, nunca a conta do dono.

**Inscrição pública não é conta:** o participante externo de um evento vive em `participantes_externos` e nunca ganha conta, vínculo ou acesso.

## Consequências

- Abrir o cadastro no futuro é trocar uma política, sem mexer em convites nem em comunidades.
- Convite vazado expira em 7 dias e vale uma vez; o banco não guarda nada que permita reconstruir o link.
- Quem perde o link precisa de um convite novo; não há "reenviar o mesmo".
- A Apple pode questionar um app público de entrada só por convite (risco R17); a conta demo e as notas de revisão respondem a isso.

## Alternativas rejeitadas

- **Uma regra única de cadastro:** acopla as três decisões.
- **Token do convite na query string:** vaza em log e em `Referer`.
- **Guardar o token em claro ou só com hash simples sem segredo:** quem lê o banco poderia usar ou testar convites.
- **Papel e comunidade dentro do token:** adulteração vira escalada de privilégio.

## Convites de ministério (30/11/2026, D97)

Pedido do dono: convidar pessoas para um ministério por um link que se manda pelo WhatsApp, e convidar para coordenar (organizador) a comunidade pelo mesmo caminho. A regra de entrada acima não muda; o convite ganha um destino a mais. Migração `0041_convites_de_ministerio.sql`.

- **O mesmo convite, com ministério.** `uj.convites` ganha `ministerio_id` e `funcao_no_ministerio` (`membro` ou `lider`). O link tem o mesmo formato (`/convite#t=...`, token só como HMAC, aparece uma vez); validade de 1 a 7 dias e de 1 a 50 usos. Convite de ministério nunca dá papel acima de membro na comunidade (CHECK no banco).
- **Convite de líder vale para uma pessoa** (revisão de 30/11/2026): `usos_maximos = 1` (CHECK `convites_lider_uma_pessoa` e validação da rota) e validade padrão de 2 dias (o corpo ainda pode pedir de 1 a 7). O de membro continua com 7 dias de padrão e até 50 usos.
- **Quem cria.** Admin e organizador: para qualquer ministério ativo, como membro ou como líder. Líder do ministério: só para o dele, só como membro. Na matriz, `ministerio.convidar` (organizador ou líder do ministério do registro); prometer a liderança exige `ministerio.nomear_lider`. A RLS de `uj.convites` confere o mesmo (o líder só cria, vê e revoga os que ele mesmo criou).
- **Ao aceitar** (`uj.aceitar_convite_de_ministerio`, SECURITY DEFINER, chamada pelo `uj_auth` no mesmo caminho do aceite de sempre, inclusive na conta nova):
  - quem já tem vínculo ativo entra no ministério com a função do convite; quem já estava fica como está, e o membro com convite de líder vira líder (o convite não gasta uso quando nada muda);
  - quem ainda não é da comunidade entra direto, como membro, **só se quem criou o convite é admin**; se foi organizador ou líder, o aceite vira **pedido de entrada** (origem `convite`), que leva o ministério e a função e, aprovado pela liderança, já põe a pessoa no ministério. Assim continua valendo que só a administração põe gente direto na comunidade;
  - as rodinhas (30 pessoas na comunidade nova) valem pelo gatilho de vínculos, no aceite direto e na aprovação do pedido;
  - vínculo desativado não volta por link de ministério.
- **Ninguém se nomeia líder.** O gatilho de 0037 confere quem grava; no aceite, quem nomeia é quem criou o convite, e a auditoria guarda `nomeado_por`. O link só vale enquanto quem criou ainda pode dar o que ele promete (organização ativa; no convite de membro, ainda liderar o ministério); quem criou um convite de líder não o usa em si mesmo; ninguém aprova o próprio pedido que traz liderança.
- **Pedido com liderança prometida** (revisão de 30/11/2026): na aprovação (`uj.decidir_pedido`), a pessoa só entra como líder se o convite de origem não foi revogado e quem o criou ainda pode nomear (`uj.convite_de_ministerio_vale`); senão entra como membro. Revogar o convite de líder rebaixa para membro, na hora, a promessa dos pedidos pendentes que vieram dele (gatilho `convites_revogado_rebaixa_pedidos`). Um link de líder vazado e cancelado não nomeia ninguém. A resposta da aprovação diz o que aconteceu com o ministério, e a auditoria `pedido_entrada.aceito` guarda `{ ministerioId, funcao, nomeadoPor }` (quem criou o convite).
- **Ministério arquivado** depois de criado o convite: o convite deixa de valer (a prévia mostra `indisponivel`, sem os nomes; o aceite explica em linguagem de gente). Arquivado entre o pedido e a aprovação: a pessoa entra só na igreja.
- **Igreja só para consulta ou suspensa** (revisão de 30/11/2026): com a assinatura em só consulta (ADR 0011, `uj.so_leitura_por_cobranca`) ou a comunidade suspensa, o convite de ministério fica `indisponivel` na prévia e o aceite recusa (UJ001): não cria vínculo, participação nem pedido. O detalhe do ministério devolve `possoConvidar: false`.
- **Quem criou o convite fica sabendo** (revisão de 30/11/2026), pela fila de notificações de sempre, tipo `ministerios` (respeita a preferência "Ministérios", o vínculo ativo, a cota e a deduplicação). No aparelho, o texto não leva o nome da pessoa (NOT-02): "Uma pessoa entrou no ministério X pelo seu convite.", "Uma pessoa pediu para entrar na igreja pelo seu convite. A organização vai avaliar." e, na aprovação, "Uma pessoa entrou no ministério X.". No sino, o assunto (lido na hora por `uj.assunto_da_notificacao`, só para a própria conta) traz o nome: "{nome} entrou no ministério X pelo seu convite.", "{nome} pediu para entrar na igreja pelo seu convite. A organização vai avaliar." e "{nome} entrou no ministério X.".
- **Prévia sem nomes quando não vale:** o nome da igreja e o do ministério só aparecem com `situacao: 'valido'`; nos demais casos vêm nulos, para o link velho ou vazado não contar de onde ele é.
- **Conta travada no aceite:** os aceites (`uj.aceitar_convite` e `uj.aceitar_convite_de_ministerio`) travam a conta antes de procurar o vínculo; dois links abertos ao mesmo tempo pela mesma conta não tentam criar dois vínculos. Se ainda assim o banco acusar duplicidade (23505), a API responde 409 `conflito` com frase de gente, nunca 500. `uj.criar_conta_por_convite` confere que o convite vale antes de criar a conta (UJ001).
- **O aceite antigo** (`uj.aceitar_convite`) recusa convite de ministério, para ele não virar atalho de entrada direta.
- **Convite de coordenador da comunidade** (papel organizador): continua só do admin, pelo convite de comunidade de sempre; a prévia diz o papel. Revisão de 30/11/2026: o convite comum de organizador ou admin também morre quando quem criou deixa de ser admin ativo da comunidade (`uj.convite_comum_vale`; prévia `indisponivel`, aceite UJ001), como o de ministério. O do Criador da plataforma (comunidade nova, intervenção) continua valendo; o de membro não muda.
- **Compatibilidade com o app antigo das lojas** (build 18 e a web `/app` antiga, que não conhecem convite de ministério): a prévia, o aceite e os cadastros por convite (`/criar`, `/concluir`) aceitam `entendeMinisterio?: boolean` no corpo, e o app novo manda `true`. Sem ele, o convite de ministério aparece como `indisponivel` na prévia (valor que o app antigo já trata) e o aceite e os cadastros respondem 409 `atualize_o_app` ("Atualize o Uni Jovem para entrar no ministério."), sem criar conta, vínculo, participação nem pedido. Convite comum não muda nada.

Rotas: `POST`, `GET` e `DELETE /api/v1/c/:comunidadeId/ministerios/:ministerioId/convites[/:conviteId]`. A prévia (`POST /api/auth/convite/consultar`) ganha `ministerio: { nome, funcao } | null` (nomes nulos quando não vale); o aceite (`POST /api/auth/convite/aceitar`) responde `{ resultado: 'entrou' | 'pedido_enviado' | 'ja_participava', comunidadeId, ministerioId, vinculoId }`, e os cadastros por convite devolvem o mesmo em `convite`. A aprovação (`POST /api/v1/c/:comunidadeId/pedidos/:id/aceitar`) responde `{ estado, vinculoId, ministerio: { id, nome, funcao } | null }`; a lista de pedidos dá `convidadoPor: { nome } | null`; o detalhe do ministério dá `possoConvidar`.

## Página de instalação e convite de convocação (01/12/2026, D101, ADR 0012)

Nota de 01/12/2026: o [ADR 0012](0012-links-com-pagina-de-instalacao.md) revoga em parte este ADR. O que muda aqui:

- **A página do convite** (`/convite`) passa a ser servida pela API, não mais redirecionada para a web interna. Continua `noindex` e `no-referrer`, e o token continua no fragmento, mas a página mostra, no aparelho de quem abriu, o nome da comunidade, do ministério e do encontro quando o convite vale (prévia `POST /api/auth/convite/previa`). A prévia do WhatsApp continua genérica. Aceito pelo dono em 01/12/2026.
- **O link do convite pode ir ao Google** no referenciador da instalação do Play (para o app recém-instalado no Android abrir o convite sozinho), só quando o convite é de uma pessoa, de membro, sem e-mail de destino e sem liderança de ministério (`podeIrNaLoja`, revisão de 01/12/2026). Aceitável pelo uso único, pelos 7 dias e pelo HMAC. O link do código da comunidade nunca vai.
- **Convite de convocação:** o convite ganha encontro e função (migração 0042). É exceção à regra da D97 acima: pelo convite de convocação, organizador e líder também põem a pessoa direto como membro (uma pessoa, um encontro, poucos dias, e o link morre se quem criou perde o poder de convocar). A convocação nasce confirmada.

## Inspiração

- `C:\Projetos\brother-system\docs\adr\0016-convite-de-membro-com-aceite.md`.
- `C:\Projetos\brother-system\docs\adr\0032-convite-de-conta-guardado-como-hmac.md` (convite de uso único como HMAC, `noindex` e `no-referrer`).
